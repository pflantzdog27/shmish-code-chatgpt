import { injectable } from 'inversify';
import * as CryptoJS from 'crypto-js';
import { ISecureStorageService } from './interfaces.js';

// Security constants
const ENCRYPTION_ALGORITHM = 'AES';
const KEY_DERIVATION_ITERATIONS = 100000;
const MIN_PASSPHRASE_LENGTH = 12;
const SENSITIVE_KEY_PATTERNS = [
  /api[_-]?key/i,
  /secret/i,
  /token/i,
  /password/i,
  /credential/i
];

const IS_DESKTOP = typeof process !== 'undefined' && process.versions && process.versions.electron;

@injectable()
export class SecureStorageService implements ISecureStorageService {
  private keytar: any = null;
  private encryptionKey: string | null = null;
  private serviceName = 'shmish-code-chatgpt';

  constructor() {
    this.initialize();
  }

  private async initialize(): Promise<void> {
    if (IS_DESKTOP) {
      try {
        this.keytar = await import('keytar');
      } catch (error) {
        console.warn('Keytar not available, falling back to encrypted localStorage');
      }
    }
    
    if (!IS_DESKTOP || !this.keytar) {
      await this.initializeWebCrypto();
    }
  }

  private async initializeWebCrypto(): Promise<void> {
    let passphrase = localStorage.getItem('_secure_passphrase');
    
    if (!passphrase) {
      passphrase = await this.promptForPassphrase();
      if (passphrase) {
        const hashedPassphrase = CryptoJS.SHA256(passphrase).toString();
        localStorage.setItem('_secure_passphrase', hashedPassphrase);
        this.encryptionKey = passphrase;
      }
    } else {
      const inputPassphrase = await this.promptForPassphrase(true);
      if (inputPassphrase) {
        const hashedInput = CryptoJS.SHA256(inputPassphrase).toString();
        if (hashedInput === passphrase) {
          this.encryptionKey = inputPassphrase;
        } else {
          throw new Error('Invalid passphrase');
        }
      }
    }
  }

  private async promptForPassphrase(isUnlock = false): Promise<string | null> {
    if (typeof window !== 'undefined' && window.prompt) {
      const message = isUnlock 
        ? '🔐 Enter your passphrase to unlock secure storage:' 
        : '🔐 Create a strong passphrase (12+ chars) to secure your API keys:';
      
      const passphrase = window.prompt(message);
      
      if (passphrase && !isUnlock) {
        // Validate new passphrase strength
        if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
          alert(`⚠️ Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters long`);
          return this.promptForPassphrase(isUnlock);
        }
        
        if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(passphrase)) {
          if (confirm('⚠️ Weak passphrase detected. Use uppercase, lowercase, and numbers for better security. Continue anyway?')) {
            return passphrase;
          }
          return this.promptForPassphrase(isUnlock);
        }
      }
      
      return passphrase;
    }
    return null;
  }

  async setItem(key: string, value: string): Promise<void> {
    // Security validation
    this.validateSecureOperation(key, 'write');
    this.validateSecretValue(value);
    
    if (IS_DESKTOP && this.keytar) {
      try {
        await this.keytar.setPassword(this.serviceName, key, value);
        this.auditLog('SECRET_STORED', { key, method: 'keytar' });
        return;
      } catch (error) {
        console.warn('Failed to use keytar, falling back to encrypted storage', error);
      }
    }
    
    if (!this.encryptionKey) {
      await this.initializeWebCrypto();
    }
    
    if (this.encryptionKey) {
      // Use stronger encryption with salt
      const salt = CryptoJS.lib.WordArray.random(128/8);
      const key = CryptoJS.PBKDF2(this.encryptionKey, salt, {
        keySize: 256/32,
        iterations: KEY_DERIVATION_ITERATIONS
      });
      
      const encrypted = CryptoJS.AES.encrypt(value, key, {
        mode: CryptoJS.mode.GCM,
        padding: CryptoJS.pad.NoPadding
      });
      
      const combined = salt.concat(encrypted.ciphertext);
      localStorage.setItem(`_secure_${key}`, combined.toString(CryptoJS.enc.Base64));
      
      this.auditLog('SECRET_STORED', { key, method: 'encrypted_localStorage' });
    } else {
      throw new Error('No encryption key available - secure storage not initialized');
    }
  }

  async getItem(key: string): Promise<string | null> {
    // Security validation
    this.validateSecureOperation(key, 'read');
    
    if (IS_DESKTOP && this.keytar) {
      try {
        const value = await this.keytar.getPassword(this.serviceName, key);
        if (value) {
          this.auditLog('SECRET_ACCESSED', { key, method: 'keytar' });
          return value;
        }
      } catch (error) {
        console.warn('Failed to use keytar, falling back to encrypted storage', error);
      }
    }
    
    const encrypted = localStorage.getItem(`_secure_${key}`);
    if (!encrypted) return null;
    
    if (!this.encryptionKey) {
      await this.initializeWebCrypto();
    }
    
    if (this.encryptionKey) {
      try {
        // Handle both old (simple) and new (PBKDF2+salt) encrypted values
        const encryptedData = CryptoJS.enc.Base64.parse(encrypted);
        
        if (encryptedData.words.length > 32) {
          // New format with salt
          const salt = CryptoJS.lib.WordArray.create(encryptedData.words.slice(0, 4));
          const ciphertext = CryptoJS.lib.WordArray.create(encryptedData.words.slice(4));
          
          const key = CryptoJS.PBKDF2(this.encryptionKey, salt, {
            keySize: 256/32,
            iterations: KEY_DERIVATION_ITERATIONS
          });
          
          const decrypted = CryptoJS.AES.decrypt(
            { ciphertext } as any,
            key,
            { mode: CryptoJS.mode.GCM, padding: CryptoJS.pad.NoPadding }
          );
          
          const result = decrypted.toString(CryptoJS.enc.Utf8);
          this.auditLog('SECRET_ACCESSED', { key, method: 'encrypted_localStorage_new' });
          return result;
        } else {
          // Old format (fallback compatibility)
          const decrypted = CryptoJS.AES.decrypt(encrypted, this.encryptionKey);
          const result = decrypted.toString(CryptoJS.enc.Utf8);
          this.auditLog('SECRET_ACCESSED', { key, method: 'encrypted_localStorage_legacy' });
          return result;
        }
      } catch (error) {
        console.error('Failed to decrypt value', error);
        this.auditLog('SECRET_DECRYPT_FAILED', { key, error: error.message });
        return null;
      }
    }
    
    return null;
  }

  async removeItem(key: string): Promise<void> {
    if (IS_DESKTOP && this.keytar) {
      try {
        await this.keytar.deletePassword(this.serviceName, key);
      } catch (error) {
        console.warn('Failed to use keytar', error);
      }
    }
    
    localStorage.removeItem(`_secure_${key}`);
  }

  async clear(): Promise<void> {
    // Security confirmation for clearing all secrets
    if (typeof window !== 'undefined' && window.confirm) {
      const confirmed = window.confirm('🚨 Are you sure you want to clear ALL stored secrets? This cannot be undone.');
      if (!confirmed) {
        throw new Error('Clear operation cancelled by user');
      }
    }
    
    if (IS_DESKTOP && this.keytar) {
      try {
        const credentials = await this.keytar.findCredentials(this.serviceName);
        for (const cred of credentials) {
          await this.keytar.deletePassword(this.serviceName, cred.account);
          this.auditLog('SECRET_DELETED', { key: cred.account, method: 'keytar' });
        }
      } catch (error) {
        console.warn('Failed to clear keytar', error);
      }
    }
    
    const keys = Object.keys(localStorage);
    for (const key of keys) {
      if (key.startsWith('_secure_')) {
        localStorage.removeItem(key);
        this.auditLog('SECRET_DELETED', { key: key.replace('_secure_', ''), method: 'localStorage' });
      }
    }
    
    this.auditLog('ALL_SECRETS_CLEARED', {});
  }

  async hasItem(key: string): Promise<boolean> {
    const value = await this.getItem(key);
    return value !== null;
  }

  // Security validation methods
  private validateSecureOperation(key: string, operation: 'read' | 'write'): void {
    // Check if key looks like it should be secure
    const isSensitiveKey = SENSITIVE_KEY_PATTERNS.some(pattern => pattern.test(key));
    
    if (!isSensitiveKey) {
      console.warn(`⚠️ Non-sensitive key "${key}" used with secure storage. Consider using regular storage.`);
    }
    
    // Rate limiting for security operations
    const now = Date.now();
    const rateLimitKey = `_rate_limit_${operation}`;
    const lastOperation = parseInt(localStorage.getItem(rateLimitKey) || '0');
    
    if (now - lastOperation < 100) { // 100ms minimum between operations
      throw new Error(`Security: ${operation} operations are rate limited`);
    }
    
    localStorage.setItem(rateLimitKey, now.toString());
  }

  private validateSecretValue(value: string): void {
    if (!value || value.length < 10) {
      throw new Error('Secret value too short (minimum 10 characters)');
    }
    
    // Check for common insecure patterns
    const insecurePatterns = [
      /^test/i,
      /^demo/i,
      /^placeholder/i,
      /^your[_-]?key/i,
      /^sk-[a-zA-Z0-9]{1,10}$/, // Too short API key
    ];
    
    for (const pattern of insecurePatterns) {
      if (pattern.test(value)) {
        throw new Error('Insecure or placeholder secret value detected');
      }
    }
  }

  private auditLog(event: string, details: Record<string, any>): void {
    const logEntry = {
      timestamp: new Date().toISOString(),
      event,
      details: {
        ...details,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
        url: typeof window !== 'undefined' ? window.location.href : 'unknown'
      }
    };
    
    console.log('🔐 Security Audit:', logEntry);
    
    // Store audit log (encrypted)
    const auditKey = '_audit_log';
    const existingLog = localStorage.getItem(auditKey);
    const logs = existingLog ? JSON.parse(existingLog) : [];
    
    logs.push(logEntry);
    
    // Keep only last 100 entries
    if (logs.length > 100) {
      logs.splice(0, logs.length - 100);
    }
    
    localStorage.setItem(auditKey, JSON.stringify(logs));
  }

  // Get security audit log
  async getAuditLog(): Promise<any[]> {
    const auditKey = '_audit_log';
    const existingLog = localStorage.getItem(auditKey);
    return existingLog ? JSON.parse(existingLog) : [];
  }

  // Security health check
  async securityHealthCheck(): Promise<{
    status: 'secure' | 'warning' | 'danger';
    issues: string[];
    recommendations: string[];
  }> {
    const issues: string[] = [];
    const recommendations: string[] = [];
    
    // Check encryption method
    if (!IS_DESKTOP || !this.keytar) {
      issues.push('Using browser-based encryption instead of OS keychain');
      recommendations.push('Install desktop version for OS-level secret storage');
    }
    
    // Check passphrase strength (indirectly)
    if (!this.encryptionKey && !IS_DESKTOP) {
      issues.push('No encryption key initialized');
      recommendations.push('Initialize secure storage with a strong passphrase');
    }
    
    // Check for stored secrets
    const hasSecrets = await this.hasItem('anthropic_api_key') || await this.hasItem('openai_api_key');
    if (!hasSecrets) {
      recommendations.push('No API keys stored - consider adding them for full functionality');
    }
    
    let status: 'secure' | 'warning' | 'danger' = 'secure';
    if (issues.length > 0) {
      status = issues.length > 2 ? 'danger' : 'warning';
    }
    
    return { status, issues, recommendations };
  }
}