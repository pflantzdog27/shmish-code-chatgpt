export interface ISecureStorageService {
  setItem(key: string, value: string): Promise<void>;
  getItem(key: string): Promise<string | null>;
  removeItem(key: string): Promise<void>;
  clear(): Promise<void>;
  hasItem(key: string): Promise<boolean>;
}

export interface ISettingsService {
  getProviderSettings(): Promise<ProviderSettings>;
  setProviderSettings(settings: ProviderSettings): Promise<void>;
  getEmbeddingSettings(): Promise<EmbeddingSettings>;
  setEmbeddingSettings(settings: EmbeddingSettings): Promise<void>;
  getIndexingSettings(): Promise<IndexingSettings>;
  setIndexingSettings(settings: IndexingSettings): Promise<void>;
  getShortcutSettings(): Promise<ShortcutSettings>;
  setShortcutSettings(settings: ShortcutSettings): Promise<void>;
  getTelemetrySettings(): Promise<TelemetrySettings>;
  setTelemetrySettings(settings: TelemetrySettings): Promise<void>;
  getPromptPresetSettings(): Promise<PromptPresetSettings>;
  setPromptPresetSettings(settings: PromptPresetSettings): Promise<void>;
  isDryRunMode(): Promise<boolean>;
  setDryRunMode(enabled: boolean): Promise<void>;
  validateProviderConnection(provider: string, apiKey: string, model: string): Promise<ValidationResult>;
}

export interface ProviderSettings {
  anthropic?: {
    apiKey?: string;
    model?: string;
    maxTokens?: number;
    temperature?: number;
    promptPresetId?: string;
  };
  openai?: {
    apiKey?: string;
    model?: string;
    maxTokens?: number;
    temperature?: number;
    organization?: string;
    promptPresetId?: string;
  };
  defaultProvider?: 'anthropic' | 'openai';
  globalPromptPresetId?: string;
}

export interface PromptPresetSettings {
  activePresetId: string;
  customPresets?: Array<{
    id: string;
    name: string;
    description: string;
    systemPrompt: string;
    temperature?: number;
    maxTokens?: number;
  }>;
}

export interface EmbeddingSettings {
  provider: 'openai' | 'local';
  model?: string;
  dimensions?: number;
  batchSize?: number;
}

export interface IndexingSettings {
  enabled: boolean;
  excludePatterns: string[];
  includePatterns: string[];
  maxFileSize: number;
  autoIndex: boolean;
  indexOnSave: boolean;
}

export interface ShortcutSettings {
  toggleChat: string;
  newChat: string;
  clearChat: string;
  toggleSettings: string;
  toggleTerminal: string;
  toggleGitSidebar: string;
  quickCommand: string;
  searchFiles: string;
}

export interface TelemetrySettings {
  enabled: boolean;
  shareUsageData: boolean;
  shareErrorReports: boolean;
  sharePerformanceMetrics: boolean;
  anonymousId?: string;
}

export interface ValidationResult {
  success: boolean;
  message: string;
  latency?: number;
  model?: string;
  error?: string;
}