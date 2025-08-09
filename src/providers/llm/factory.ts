import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { ILLMProvider, LLMProviderType } from './interfaces.js';

@injectable()
export class LLMProviderFactory {
  constructor(
    @inject(TYPES.AnthropicProvider) private anthropicProvider: ILLMProvider,
    @inject(TYPES.OpenAIProvider) private openaiProvider: ILLMProvider
  ) {}

  getProvider(type: LLMProviderType): ILLMProvider {
    switch (type) {
      case 'anthropic':
        return this.anthropicProvider;
      case 'openai':
        return this.openaiProvider;
      default:
        throw new Error(`Unknown provider type: ${type}`);
    }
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