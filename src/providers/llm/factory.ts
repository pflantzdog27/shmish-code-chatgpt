import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { ILLMProvider, LLMProviderType } from './interfaces.js';
import { DryRunProvider } from './dry-run-provider.js';
import { ISettingsService } from '../../services/storage/interfaces.js';

@injectable()
export class LLMProviderFactory {
  private dryRunProvider: DryRunProvider;

  constructor(
    @inject(TYPES.AnthropicProvider) private anthropicProvider: ILLMProvider,
    @inject(TYPES.OpenAIProvider) private openaiProvider: ILLMProvider,
    @inject(TYPES.SettingsService) private settingsService: ISettingsService
  ) {
    this.dryRunProvider = new DryRunProvider(this.settingsService);
  }

  async getProvider(type: LLMProviderType): Promise<ILLMProvider> {
    const isDryRun = await this.settingsService.isDryRunMode();
    
    let provider: ILLMProvider;
    switch (type) {
      case 'anthropic':
        provider = this.anthropicProvider;
        break;
      case 'openai':
        provider = this.openaiProvider;
        break;
      default:
        throw new Error(`Unknown provider type: ${type}`);
    }
    
    if (isDryRun) {
      this.dryRunProvider.setWrappedProvider(provider);
      return this.dryRunProvider;
    }
    
    return provider;
  }

  async getAvailableProviders(): Promise<LLMProviderType[]> {
    const available: LLMProviderType[] = [];
    
    if (this.anthropicProvider.validateConfig()) {
      available.push('anthropic');
    }
    
    if (this.openaiProvider.validateConfig()) {
      available.push('openai');
    }
    
    return available;
  }
}