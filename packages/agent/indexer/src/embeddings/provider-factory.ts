import { EmbeddingProvider } from '../types/index.js';
import { OpenAIEmbeddingProvider, MockEmbeddingProvider } from './openai-provider.js';

export interface EmbeddingProviderConfig {
  provider: string;
  model?: string;
  apiKey?: string;
  baseURL?: string;
  batchSize?: number;
  dimensions?: number;
}

export class EmbeddingProviderFactory {
  /**
   * Create an embedding provider based on configuration
   */
  static create(config: EmbeddingProviderConfig): EmbeddingProvider {
    switch (config.provider) {
      case 'openai':
        if (!config.apiKey) {
          throw new Error('OpenAI API key is required');
        }
        return new OpenAIEmbeddingProvider(config.apiKey, config.model, {
          batchSize: config.batchSize,
          baseURL: config.baseURL,
        });
        
      case 'mock':
        return new MockEmbeddingProvider();
        
      default:
        throw new Error(`Unsupported embedding provider: ${config.provider}`);
    }
  }

  /**
   * Get default configuration for a provider
   */
  static getDefaultConfig(provider: string): Partial<EmbeddingProviderConfig> {
    switch (provider) {
      case 'openai':
        return {
          model: 'text-embedding-3-large',
          batchSize: 100,
          dimensions: 3072,
        };
        
      case 'mock':
        return {
          model: 'mock-model',
          dimensions: 1536,
        };
        
      default:
        return {};
    }
  }

  /**
   * Get supported providers
   */
  static getSupportedProviders(): string[] {
    return ['openai', 'mock'];
  }

  /**
   * Get supported models for a provider
   */
  static getSupportedModels(provider: string): string[] {
    switch (provider) {
      case 'openai':
        return [
          'text-embedding-3-large',
          'text-embedding-3-small',
          'text-embedding-ada-002',
        ];
        
      case 'mock':
        return ['mock-model'];
        
      default:
        return [];
    }
  }

  /**
   * Validate provider configuration
   */
  static validateConfig(config: EmbeddingProviderConfig): string[] {
    const errors: string[] = [];

    if (!config.provider) {
      errors.push('Provider is required');
      return errors;
    }

    if (!this.getSupportedProviders().includes(config.provider)) {
      errors.push(`Unsupported provider: ${config.provider}`);
    }

    switch (config.provider) {
      case 'openai':
        if (!config.apiKey) {
          errors.push('OpenAI API key is required');
        }
        
        if (config.model && !this.getSupportedModels('openai').includes(config.model)) {
          errors.push(`Unsupported OpenAI model: ${config.model}`);
        }
        
        if (config.batchSize && (config.batchSize < 1 || config.batchSize > 2048)) {
          errors.push('Batch size must be between 1 and 2048');
        }
        break;
        
      case 'mock':
        // Mock provider has no required configuration
        break;
    }

    return errors;
  }

  /**
   * Test provider connection and configuration
   */
  static async testProvider(config: EmbeddingProviderConfig): Promise<{
    success: boolean;
    error?: string;
    dimensions?: number;
    latency?: number;
  }> {
    const errors = this.validateConfig(config);
    if (errors.length > 0) {
      return {
        success: false,
        error: errors.join(', '),
      };
    }

    try {
      const provider = this.create(config);
      const startTime = Date.now();
      
      // Test with a simple embedding
      const testEmbedding = await provider.embedSingle('test embedding');
      const latency = Date.now() - startTime;

      return {
        success: true,
        dimensions: testEmbedding.dimensions,
        latency,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}

// Additional provider implementations can be added here

export class HuggingFaceEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'huggingface';
  readonly model: string;
  readonly dimensions: number;
  
  private apiKey: string;
  private baseURL: string;

  constructor(apiKey: string, model: string = 'sentence-transformers/all-MiniLM-L6-v2') {
    this.apiKey = apiKey;
    this.model = model;
    this.dimensions = this.getModelDimensions(model);
    this.baseURL = 'https://api-inference.huggingface.co';
  }

  async embed(texts: string[]): Promise<import('../types/index.js').Embedding[]> {
    // Placeholder implementation for HuggingFace embeddings
    // In production, this would make actual API calls
    return texts.map(text => ({
      vector: new Array(this.dimensions).fill(0).map(() => Math.random() * 2 - 1),
      model: this.model,
      dimensions: this.dimensions,
      usage: {
        promptTokens: text.length / 4,
        totalTokens: text.length / 4,
      },
    }));
  }

  async embedSingle(text: string): Promise<import('../types/index.js').Embedding> {
    const embeddings = await this.embed([text]);
    return embeddings[0];
  }

  validateConfig(): boolean {
    return !!this.apiKey;
  }

  private getModelDimensions(model: string): number {
    const dimensionsMap: Record<string, number> = {
      'sentence-transformers/all-MiniLM-L6-v2': 384,
      'sentence-transformers/all-mpnet-base-v2': 768,
      'sentence-transformers/multi-qa-MiniLM-L6-cos-v1': 384,
    };

    return dimensionsMap[model] || 384;
  }
}

// Local embedding provider using ONNX models
export class LocalEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'local';
  readonly model: string;
  readonly dimensions: number;

  constructor(modelPath: string, modelName: string = 'local-model') {
    this.model = modelName;
    this.dimensions = 384; // Default for most sentence transformer models
    // In production, this would load an ONNX model from the path
  }

  async embed(texts: string[]): Promise<import('../types/index.js').Embedding[]> {
    // Placeholder - would use ONNX.js or similar for local inference
    return texts.map(text => ({
      vector: new Array(this.dimensions).fill(0).map(() => Math.random() * 2 - 1),
      model: this.model,
      dimensions: this.dimensions,
      usage: {
        promptTokens: 0, // Local models don't have token costs
        totalTokens: 0,
      },
    }));
  }

  async embedSingle(text: string): Promise<import('../types/index.js').Embedding> {
    const embeddings = await this.embed([text]);
    return embeddings[0];
  }

  validateConfig(): boolean {
    return true; // Local models don't need external validation
  }
}