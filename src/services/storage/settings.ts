import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { 
  ISettingsService, 
  ISecureStorageService,
  ProviderSettings, 
  EmbeddingSettings, 
  IndexingSettings, 
  ShortcutSettings, 
  TelemetrySettings,
  PromptPresetSettings,
  ValidationResult 
} from './interfaces.js';

@injectable()
export class SettingsService implements ISettingsService {
  private readonly KEYS = {
    PROVIDER_SETTINGS: 'provider_settings',
    EMBEDDING_SETTINGS: 'embedding_settings',
    INDEXING_SETTINGS: 'indexing_settings',
    SHORTCUT_SETTINGS: 'shortcut_settings',
    TELEMETRY_SETTINGS: 'telemetry_settings',
    PROMPT_PRESET_SETTINGS: 'prompt_preset_settings',
    DRY_RUN_MODE: 'dry_run_mode',
    ANTHROPIC_API_KEY: 'anthropic_api_key',
    OPENAI_API_KEY: 'openai_api_key',
  };

  constructor(
    @inject(TYPES.SecureStorage) private secureStorage: ISecureStorageService
  ) {}

  async getProviderSettings(): Promise<ProviderSettings> {
    const settingsJson = localStorage.getItem(this.KEYS.PROVIDER_SETTINGS);
    const settings: ProviderSettings = settingsJson ? JSON.parse(settingsJson) : {};
    
    // Load API keys from secure storage
    const anthropicKey = await this.secureStorage.getItem(this.KEYS.ANTHROPIC_API_KEY);
    const openaiKey = await this.secureStorage.getItem(this.KEYS.OPENAI_API_KEY);
    
    if (anthropicKey && settings.anthropic) {
      settings.anthropic.apiKey = anthropicKey;
    }
    if (openaiKey && settings.openai) {
      settings.openai.apiKey = openaiKey;
    }
    
    return settings;
  }

  async setProviderSettings(settings: ProviderSettings): Promise<void> {
    // Store API keys in secure storage
    if (settings.anthropic?.apiKey) {
      await this.secureStorage.setItem(this.KEYS.ANTHROPIC_API_KEY, settings.anthropic.apiKey);
    }
    if (settings.openai?.apiKey) {
      await this.secureStorage.setItem(this.KEYS.OPENAI_API_KEY, settings.openai.apiKey);
    }
    
    // Store other settings in regular localStorage (without API keys)
    const settingsToStore = { ...settings };
    if (settingsToStore.anthropic) {
      settingsToStore.anthropic = { ...settingsToStore.anthropic };
      delete settingsToStore.anthropic.apiKey;
    }
    if (settingsToStore.openai) {
      settingsToStore.openai = { ...settingsToStore.openai };
      delete settingsToStore.openai.apiKey;
    }
    
    localStorage.setItem(this.KEYS.PROVIDER_SETTINGS, JSON.stringify(settingsToStore));
  }

  async getEmbeddingSettings(): Promise<EmbeddingSettings> {
    const settingsJson = localStorage.getItem(this.KEYS.EMBEDDING_SETTINGS);
    return settingsJson ? JSON.parse(settingsJson) : {
      provider: 'openai',
      model: 'text-embedding-ada-002',
      dimensions: 1536,
      batchSize: 100
    };
  }

  async setEmbeddingSettings(settings: EmbeddingSettings): Promise<void> {
    localStorage.setItem(this.KEYS.EMBEDDING_SETTINGS, JSON.stringify(settings));
  }

  async getIndexingSettings(): Promise<IndexingSettings> {
    const settingsJson = localStorage.getItem(this.KEYS.INDEXING_SETTINGS);
    return settingsJson ? JSON.parse(settingsJson) : {
      enabled: true,
      excludePatterns: ['node_modules/**', '.git/**', 'dist/**', '*.log'],
      includePatterns: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
      maxFileSize: 1048576, // 1MB
      autoIndex: true,
      indexOnSave: true
    };
  }

  async setIndexingSettings(settings: IndexingSettings): Promise<void> {
    localStorage.setItem(this.KEYS.INDEXING_SETTINGS, JSON.stringify(settings));
  }

  async getShortcutSettings(): Promise<ShortcutSettings> {
    const settingsJson = localStorage.getItem(this.KEYS.SHORTCUT_SETTINGS);
    return settingsJson ? JSON.parse(settingsJson) : {
      toggleChat: 'Ctrl+Shift+C',
      newChat: 'Ctrl+N',
      clearChat: 'Ctrl+L',
      toggleSettings: 'Ctrl+,',
      toggleTerminal: 'Ctrl+`',
      toggleGitSidebar: 'Ctrl+G',
      quickCommand: 'Ctrl+Shift+P',
      searchFiles: 'Ctrl+P'
    };
  }

  async setShortcutSettings(settings: ShortcutSettings): Promise<void> {
    localStorage.setItem(this.KEYS.SHORTCUT_SETTINGS, JSON.stringify(settings));
  }

  async getTelemetrySettings(): Promise<TelemetrySettings> {
    const settingsJson = localStorage.getItem(this.KEYS.TELEMETRY_SETTINGS);
    return settingsJson ? JSON.parse(settingsJson) : {
      enabled: false,
      shareUsageData: false,
      shareErrorReports: false,
      sharePerformanceMetrics: false,
      anonymousId: this.generateAnonymousId()
    };
  }

  async setTelemetrySettings(settings: TelemetrySettings): Promise<void> {
    if (!settings.anonymousId) {
      settings.anonymousId = this.generateAnonymousId();
    }
    localStorage.setItem(this.KEYS.TELEMETRY_SETTINGS, JSON.stringify(settings));
  }

  async getPromptPresetSettings(): Promise<PromptPresetSettings> {
    const settingsJson = localStorage.getItem(this.KEYS.PROMPT_PRESET_SETTINGS);
    if (!settingsJson) {
      // Return default preset settings
      return {
        activePresetId: 'conservative-patcher',
        customPresets: []
      };
    }
    return JSON.parse(settingsJson);
  }

  async setPromptPresetSettings(settings: PromptPresetSettings): Promise<void> {
    localStorage.setItem(this.KEYS.PROMPT_PRESET_SETTINGS, JSON.stringify(settings));
  }

  async isDryRunMode(): Promise<boolean> {
    const value = localStorage.getItem(this.KEYS.DRY_RUN_MODE);
    return value === 'true';
  }

  async setDryRunMode(enabled: boolean): Promise<void> {
    localStorage.setItem(this.KEYS.DRY_RUN_MODE, enabled.toString());
  }

  async validateProviderConnection(provider: string, apiKey: string, model: string): Promise<ValidationResult> {
    const startTime = Date.now();
    
    try {
      if (provider === 'anthropic') {
        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01'
          },
          body: JSON.stringify({
            model: model || 'claude-3-opus-20240229',
            messages: [{ role: 'user', content: 'Hi' }],
            max_tokens: 1
          })
        });
        
        if (response.ok) {
          return {
            success: true,
            message: 'Successfully connected to Anthropic API',
            latency: Date.now() - startTime,
            model: model || 'claude-3-opus-20240229'
          };
        } else {
          const error = await response.text();
          return {
            success: false,
            message: 'Failed to connect to Anthropic API',
            error,
            latency: Date.now() - startTime
          };
        }
      } else if (provider === 'openai') {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model: model || 'gpt-4',
            messages: [{ role: 'user', content: 'Hi' }],
            max_tokens: 1
          })
        });
        
        if (response.ok) {
          return {
            success: true,
            message: 'Successfully connected to OpenAI API',
            latency: Date.now() - startTime,
            model: model || 'gpt-4'
          };
        } else {
          const error = await response.text();
          return {
            success: false,
            message: 'Failed to connect to OpenAI API',
            error,
            latency: Date.now() - startTime
          };
        }
      } else {
        return {
          success: false,
          message: `Unknown provider: ${provider}`,
          latency: Date.now() - startTime
        };
      }
    } catch (error) {
      return {
        success: false,
        message: 'Connection failed',
        error: error instanceof Error ? error.message : String(error),
        latency: Date.now() - startTime
      };
    }
  }

  private generateAnonymousId(): string {
    return 'anon_' + Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
  }
}