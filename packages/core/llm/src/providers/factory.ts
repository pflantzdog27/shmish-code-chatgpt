import { LLMClient, LLMConfig, ProviderType, LLMConfigSchema } from '../types/index.js';
import { AnthropicClient } from './anthropic.js';
import { OpenAIClient } from './openai.js';

export class LLMClientFactory {
  /**
   * Create an LLM client for the specified provider
   */
  static create(provider: ProviderType, config: LLMConfig): LLMClient {
    // Validate config
    const validatedConfig = LLMConfigSchema.parse(config);

    switch (provider) {
      case 'anthropic':
        return new AnthropicClient(validatedConfig);
      case 'openai':
        return new OpenAIClient(validatedConfig);
      default:
        throw new Error(`Unsupported provider: ${provider}`);
    }
  }

  /**
   * Create an Anthropic client
   */
  static createAnthropic(config: LLMConfig): AnthropicClient {
    return new AnthropicClient(LLMConfigSchema.parse(config));
  }

  /**
   * Create an OpenAI client
   */
  static createOpenAI(config: LLMConfig): OpenAIClient {
    return new OpenAIClient(LLMConfigSchema.parse(config));
  }

  /**
   * Auto-detect provider from model name
   */
  static createFromModel(model: string, config: Omit<LLMConfig, 'model'>): LLMClient {
    const fullConfig = { ...config, model };
    
    if (model.startsWith('claude-')) {
      return LLMClientFactory.create('anthropic', fullConfig);
    } else if (model.startsWith('gpt-') || model.startsWith('o1-')) {
      return LLMClientFactory.create('openai', fullConfig);
    } else {
      throw new Error(`Cannot auto-detect provider for model: ${model}`);
    }
  }

  /**
   * Get supported models for a provider
   */
  static getSupportedModels(provider: ProviderType): string[] {
    switch (provider) {
      case 'anthropic':
        return [
          'claude-3-5-sonnet-20241022',
          'claude-3-5-haiku-20241022',
          'claude-3-opus-20240229',
          'claude-3-sonnet-20240229',
          'claude-3-haiku-20240307',
        ];
      case 'openai':
        return [
          'gpt-4-turbo-preview',
          'gpt-4-turbo',
          'gpt-4',
          'gpt-4-32k',
          'gpt-3.5-turbo',
          'gpt-3.5-turbo-16k',
          'o1-preview',
          'o1-mini',
        ];
      default:
        return [];
    }
  }

  /**
   * Get default configuration for a provider
   */
  static getDefaultConfig(provider: ProviderType): Partial<LLMConfig> {
    switch (provider) {
      case 'anthropic':
        return {
          model: 'claude-3-5-sonnet-20241022',
          maxTokens: 4096,
          temperature: 0.7,
        };
      case 'openai':
        return {
          model: 'gpt-4-turbo-preview',
          maxTokens: 4096,
          temperature: 0.7,
        };
      default:
        return {};
    }
  }
}