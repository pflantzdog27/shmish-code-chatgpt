import OpenAI from 'openai';
import { EmbeddingProvider, Embedding } from '../types/index.js';

export class OpenAIEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'openai';
  readonly model: string;
  readonly dimensions: number;
  
  private client: OpenAI;
  private batchSize: number;

  constructor(
    apiKey: string, 
    model: string = 'text-embedding-3-large',
    options: {
      batchSize?: number;
      baseURL?: string;
    } = {}
  ) {
    this.model = model;
    this.dimensions = this.getModelDimensions(model);
    this.batchSize = options.batchSize || 100;
    
    this.client = new OpenAI({
      apiKey,
      baseURL: options.baseURL,
    });
  }

  async embed(texts: string[]): Promise<Embedding[]> {
    if (texts.length === 0) {
      return [];
    }

    const embeddings: Embedding[] = [];
    
    // Process in batches to avoid rate limits
    for (let i = 0; i < texts.length; i += this.batchSize) {
      const batch = texts.slice(i, i + this.batchSize);
      const batchEmbeddings = await this.embedBatch(batch);
      embeddings.push(...batchEmbeddings);
    }

    return embeddings;
  }

  async embedSingle(text: string): Promise<Embedding> {
    const embeddings = await this.embed([text]);
    return embeddings[0];
  }

  validateConfig(): boolean {
    return !!this.client.apiKey;
  }

  private async embedBatch(texts: string[]): Promise<Embedding[]> {
    try {
      const response = await this.client.embeddings.create({
        model: this.model,
        input: texts,
        encoding_format: 'float',
      });

      return response.data.map((embedding, index) => ({
        vector: embedding.embedding,
        model: this.model,
        dimensions: this.dimensions,
        usage: {
          promptTokens: response.usage?.prompt_tokens || 0,
          totalTokens: response.usage?.total_tokens || 0,
        },
      }));
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`OpenAI embedding failed: ${error.message}`);
      }
      throw new Error('OpenAI embedding failed: Unknown error');
    }
  }

  private getModelDimensions(model: string): number {
    const dimensionsMap: Record<string, number> = {
      'text-embedding-3-large': 3072,
      'text-embedding-3-small': 1536,
      'text-embedding-ada-002': 1536,
    };

    return dimensionsMap[model] || 1536;
  }
}

export class MockEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'mock';
  readonly model = 'mock-model';
  readonly dimensions = 1536;

  async embed(texts: string[]): Promise<Embedding[]> {
    return texts.map((text, index) => ({
      vector: this.generateMockVector(text, index),
      model: this.model,
      dimensions: this.dimensions,
      usage: {
        promptTokens: text.length / 4, // Rough token estimation
        totalTokens: text.length / 4,
      },
    }));
  }

  async embedSingle(text: string): Promise<Embedding> {
    const embeddings = await this.embed([text]);
    return embeddings[0];
  }

  validateConfig(): boolean {
    return true;
  }

  private generateMockVector(text: string, seed: number = 0): number[] {
    // Generate deterministic but realistic-looking embeddings
    const vector: number[] = [];
    const textHash = this.hashString(text + seed.toString());
    
    for (let i = 0; i < this.dimensions; i++) {
      // Use seeded random to generate consistent vectors
      const randomValue = this.seededRandom(textHash + i);
      // Scale to approximate real embedding range (-1 to 1, mostly around 0)
      vector.push((randomValue - 0.5) * 0.5);
    }

    return vector;
  }

  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash);
  }

  private seededRandom(seed: number): number {
    // Simple linear congruential generator
    const a = 1664525;
    const c = 1013904223;
    const m = Math.pow(2, 32);
    
    return ((a * seed + c) % m) / m;
  }
}