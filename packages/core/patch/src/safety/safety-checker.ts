import { promises as fs } from 'fs';
import * as path from 'path';
import { 
  SafetyCheckResult, 
  SafetyWarning, 
  UnifiedPatch, 
  PatchOptions 
} from '../types/index.js';

export class SafetyChecker {
  private static readonly LARGE_FILE_THRESHOLD = 50000; // 50KB
  private static readonly LARGE_CHANGE_THRESHOLD = 100; // lines
  private static readonly BINARY_FILE_PATTERNS = /\.(png|jpg|jpeg|gif|bmp|pdf|zip|tar|gz|exe|dll|so)$/i;

  /**
   * Performs comprehensive safety checks before applying a patch
   */
  static async checkPatch(
    patch: UnifiedPatch,
    options: PatchOptions = {}
  ): Promise<SafetyCheckResult> {
    const warnings: SafetyWarning[] = [];
    let destructive = false;
    let requiresConfirmation = false;

    // Check file existence and permissions
    try {
      const fileStats = await fs.stat(patch.filePath);
      
      // Check if file is writable
      try {
        await fs.access(patch.filePath, fs.constants.W_OK);
      } catch {
        warnings.push({
          type: 'permission-change',
          message: `File ${patch.filePath} is not writable`,
          severity: 'high'
        });
        destructive = true;
      }

      // Check file size
      if (fileStats.size > this.LARGE_FILE_THRESHOLD) {
        warnings.push({
          type: 'large-change',
          message: `Large file detected (${Math.round(fileStats.size / 1024)}KB)`,
          severity: 'medium'
        });
        requiresConfirmation = true;
      }

    } catch (error) {
      // File doesn't exist - this might be a new file creation
      if (patch.originalContent === '') {
        warnings.push({
          type: 'destructive',
          message: `Creating new file: ${patch.filePath}`,
          severity: 'low'
        });
      } else {
        warnings.push({
          type: 'destructive',
          message: `File not found: ${patch.filePath}`,
          severity: 'high'
        });
        destructive = true;
      }
    }

    // Check for binary file
    if (this.isBinaryFile(patch.filePath) || 
        this.containsBinaryData(patch.originalContent) ||
        this.containsBinaryData(patch.modifiedContent)) {
      warnings.push({
        type: 'binary-file',
        message: 'Binary file detected - patch may corrupt data',
        severity: 'high'
      });
      destructive = true;
    }

    // Check change size - use total additions/deletions instead of changes count
    const totalChanges = patch.stats.additions + patch.stats.deletions;
    if (totalChanges > this.LARGE_CHANGE_THRESHOLD) {
      warnings.push({
        type: 'large-change',
        message: `Large change: ${totalChanges} lines modified`,
        severity: 'medium'
      });
      requiresConfirmation = true;
    }

    // Check for destructive patterns
    const destructiveWarnings = this.checkDestructivePatterns(patch);
    warnings.push(...destructiveWarnings);
    
    if (destructiveWarnings.some(w => w.severity === 'high')) {
      destructive = true;
    }

    // Check for suspicious changes
    const suspiciousWarnings = this.checkSuspiciousChanges(patch);
    warnings.push(...suspiciousWarnings);

    if (suspiciousWarnings.length > 0) {
      requiresConfirmation = true;
    }

    // Override with options
    if (options.requireConfirmation) {
      requiresConfirmation = true;
    }

    return {
      safe: warnings.length === 0 && !destructive,
      warnings,
      destructive,
      requiresConfirmation: requiresConfirmation || destructive
    };
  }

  /**
   * Checks if applying the patch would be safe given current file state
   */
  static async validateApply(
    filePath: string,
    expectedOriginalContent: string
  ): Promise<{ valid: boolean; reason?: string; actualContent?: string }> {
    try {
      const actualContent = await fs.readFile(filePath, 'utf8');
      
      // Normalize line endings for comparison
      const normalizedExpected = expectedOriginalContent.replace(/\r\n/g, '\n');
      const normalizedActual = actualContent.replace(/\r\n/g, '\n');
      
      if (normalizedExpected !== normalizedActual) {
        return {
          valid: false,
          reason: 'File content has changed since patch was created',
          actualContent
        };
      }
      
      return { valid: true };
    } catch (error) {
      return {
        valid: false,
        reason: `Unable to read file: ${error}`,
        actualContent: ''
      };
    }
  }

  /**
   * Creates a backup of the original file before applying patch
   */
  static async createBackup(filePath: string): Promise<string> {
    const backupPath = `${filePath}.backup.${Date.now()}`;
    
    try {
      await fs.copyFile(filePath, backupPath);
      return backupPath;
    } catch (error) {
      throw new Error(`Failed to create backup: ${error}`);
    }
  }

  /**
   * Restores file from backup
   */
  static async restoreFromBackup(filePath: string, backupPath: string): Promise<void> {
    try {
      await fs.copyFile(backupPath, filePath);
      await fs.unlink(backupPath); // Clean up backup
    } catch (error) {
      throw new Error(`Failed to restore from backup: ${error}`);
    }
  }

  private static isBinaryFile(filePath: string): boolean {
    return this.BINARY_FILE_PATTERNS.test(path.extname(filePath));
  }

  private static containsBinaryData(content: string): boolean {
    // Check for null bytes or other binary indicators
    return content.includes('\0') || 
           content.includes('\uFFFD') || // Replacement character
           /[\x00-\x08\x0E-\x1F\x7F-\x9F]/.test(content);
  }

  private static checkDestructivePatterns(patch: UnifiedPatch): SafetyWarning[] {
    const warnings: SafetyWarning[] = [];
    
    // Check for complete file deletion
    if (patch.modifiedContent === '' && patch.originalContent !== '') {
      warnings.push({
        type: 'destructive',
        message: 'Patch will delete entire file content',
        severity: 'high'
      });
    }

    // Check for massive additions (potential code injection)
    const additionRatio = patch.stats.additions / Math.max(1, patch.stats.totalLines - patch.stats.additions);
    if (additionRatio > 2.0 && patch.stats.additions > 50) {
      warnings.push({
        type: 'destructive',
        message: `Patch adds significantly more code than exists (${patch.stats.additions} additions)`,
        severity: 'medium'
      });
    }

    // Check for removal of critical patterns (exports, main functions)
    const removedLines = patch.hunks
      .flatMap(h => h.lines)
      .filter(l => l.type === 'remove')
      .map(l => l.content);

    const criticalPatterns = [
      /export\s+(default\s+)?/,
      /module\.exports\s*=/,
      /function\s+main/,
      /class\s+\w+/,
      /__init__/,
      /^package\./
    ];

    for (const line of removedLines) {
      for (const pattern of criticalPatterns) {
        if (pattern.test(line)) {
          warnings.push({
            type: 'destructive',
            message: `Removing critical code: ${line.trim()}`,
            severity: 'high'
          });
          break;
        }
      }
    }

    return warnings;
  }

  private static checkSuspiciousChanges(patch: UnifiedPatch): SafetyWarning[] {
    const warnings: SafetyWarning[] = [];

    // Check all changed lines for suspicious patterns
    const changedLines = patch.hunks
      .flatMap(h => h.lines)
      .filter(l => l.type === 'add')
      .map(l => l.content);

    const suspiciousPatterns = [
      { pattern: /eval\s*\(/, message: 'Contains eval() call' },
      { pattern: /exec\s*\(/, message: 'Contains exec() call' },
      { pattern: /setTimeout\s*\(.*?,\s*0\s*\)/, message: 'Contains setTimeout with 0 delay' },
      { pattern: /document\.write/, message: 'Contains document.write' },
      { pattern: /innerHTML\s*=/, message: 'Contains innerHTML assignment' },
      { pattern: /dangerouslySetInnerHTML/, message: 'Contains dangerouslySetInnerHTML' },
      { pattern: /process\.env\.\w+\s*=/, message: 'Modifying environment variables' },
      { pattern: /__proto__/, message: 'Modifying __proto__' },
      { pattern: /delete\s+\w+\.\w+/, message: 'Deleting object properties' }
    ];

    for (const line of changedLines) {
      for (const { pattern, message } of suspiciousPatterns) {
        if (pattern.test(line)) {
          warnings.push({
            type: 'destructive',
            message: `Suspicious code pattern: ${message}`,
            severity: 'medium'
          });
          break;
        }
      }
    }

    // Check for secrets or sensitive data
    const sensitivePatterns = [
      /password\s*[=:]\s*['"][^'"]+['"]/i,
      /api[_-]?key\s*[=:]\s*['"][^'"]+['"]/i,
      /secret\s*[=:]\s*['"][^'"]+['"]/i,
      /token\s*[=:]\s*['"][^'"]+['"]/i,
      /[a-zA-Z0-9]{32,}/  // Long hex strings that might be keys
    ];

    for (const line of changedLines) {
      for (const pattern of sensitivePatterns) {
        if (pattern.test(line)) {
          warnings.push({
            type: 'destructive',
            message: 'Potential secret or sensitive data in patch',
            severity: 'high'
          });
          break;
        }
      }
    }

    return warnings;
  }

  /**
   * Validates that the patch doesn't contain any malicious content
   */
  static validatePatchContent(patch: UnifiedPatch): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Check for shell injection patterns in file paths
    if (/[;&|`$()]/.test(patch.filePath)) {
      errors.push('File path contains potentially dangerous characters');
    }

    // Check for path traversal
    if (patch.filePath.includes('..') || path.isAbsolute(patch.filePath)) {
      errors.push('File path contains path traversal or absolute path');
    }

    // Validate patch format
    if (!patch.hunks || patch.hunks.length === 0) {
      errors.push('Patch contains no hunks');
    }

    // Check for malformed hunks
    for (const hunk of patch.hunks) {
      if (!hunk.lines || hunk.lines.length === 0) {
        errors.push(`Hunk ${hunk.id} contains no lines`);
      }
      
      if (hunk.oldStart < 0 || hunk.newStart < 0) {
        errors.push(`Hunk ${hunk.id} has invalid line numbers`);
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}