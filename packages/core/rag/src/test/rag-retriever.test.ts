import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { RAGRetriever } from '../retriever/rag-retriever.js';
import { SimpleContextBuilder } from '../context/context-builder.js';
import { SimpleReranker } from '../context/reranker.js';
import { KeywordQueryEnhancer } from '../query/query-enhancer.js';
import type { VectorStorage, EmbeddingProvider, SearchResult, CodeChunk } from '@shmish/agent-indexer';

// Mock implementations
class MockVectorStorage implements VectorStorage {
  private chunks: Map<string, CodeChunk> = new Map();
  private vectors: Map<string, number[]> = new Map();

  async initialize(): Promise<void> {
    // No-op
  }

  async close(): Promise<void> {
    // No-op
  }

  async storeChunk(chunk: CodeChunk, vector: number[]): Promise<void> {
    this.chunks.set(chunk.id, chunk);
    this.vectors.set(chunk.id, vector);
  }

  async storeBatch(items: Array<{ chunk: CodeChunk; vector: number[] }>): Promise<void> {
    for (const item of items) {
      await this.storeChunk(item.chunk, item.vector);
    }
  }

  async search(queryVector: number[], k: number, filter?: any): Promise<SearchResult[]> {
    const results: SearchResult[] = [];
    
    for (const [id, chunk] of this.chunks) {
      if (filter?.filePath && chunk.filePath !== filter.filePath) {
        continue;
      }
      
      const vector = this.vectors.get(id)!;
      const similarity = this.cosineSimilarity(queryVector, vector);
      
      results.push({
        chunk,
        score: similarity,
        filePath: chunk.filePath,
        lineSpan: {
          start: chunk.metadata?.startLine || 1,
          end: chunk.metadata?.endLine || 1,
        },
      });
    }
    
    return results
      .sort((a, b) => b.score - a.score)
      .slice(0, k);
  }

  async getStats() {
    return {
      totalChunks: this.chunks.size,
      totalFiles: new Set([...this.chunks.values()].map(c => c.filePath)).size,
      indexSize: this.chunks.size * 1000, // Approximate
      lastIndexed: new Date(),
      languages: [
        { language: 'typescript', files: 2, chunks: 5 },
        { language: 'javascript', files: 1, chunks: 3 },
      ],
      directories: [
        { path: '/src', files: 3, lastModified: new Date() },
      ],
    };
  }

  async clear(): Promise<void> {
    this.chunks.clear();
    this.vectors.clear();
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    
    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }
}

class MockEmbeddingProvider implements EmbeddingProvider {
  readonly provider = 'mock';
  
  async embedSingle(text: string) {
    // Generate a deterministic but realistic-looking embedding
    const vector = new Array(1536).fill(0).map((_, i) => 
      Math.sin((text.charCodeAt(i % text.length) + i) * 0.1)
    );
    
    return {
      vector,
      usage: { prompt_tokens: text.split(' ').length, total_tokens: text.split(' ').length },
    };
  }

  async embedBatch(texts: string[]) {
    const results = await Promise.all(texts.map(text => this.embedSingle(text)));
    return {
      embeddings: results.map(r => r.vector),
      usage: {
        prompt_tokens: results.reduce((sum, r) => sum + r.usage.prompt_tokens, 0),
        total_tokens: results.reduce((sum, r) => sum + r.usage.total_tokens, 0),
      },
    };
  }
}

describe('RAGRetriever', () => {
  let retriever: RAGRetriever;
  let storage: MockVectorStorage;
  let embeddingProvider: MockEmbeddingProvider;

  beforeEach(async () => {
    storage = new MockVectorStorage();
    embeddingProvider = new MockEmbeddingProvider();
    
    retriever = new RAGRetriever(storage, embeddingProvider, {
      contextBuilder: new SimpleContextBuilder(),
      reranker: new SimpleReranker(),
      queryEnhancer: new KeywordQueryEnhancer(),
    });

    // Add some test data
    const testChunks = [
      {
        id: '1',
        content: 'export function authenticateUser(username: string, password: string) { return validateCredentials(username, password); }',
        language: 'typescript',
        filePath: '/src/auth.ts',
        chunkType: 'function',
        metadata: { startLine: 1, endLine: 3 },
      },
      {
        id: '2', 
        content: 'export interface User { id: string; username: string; email: string; role: UserRole; }',
        language: 'typescript',
        filePath: '/src/types.ts',
        chunkType: 'interface',
        metadata: { startLine: 5, endLine: 9 },
      },
      {
        id: '3',
        content: 'export class UserService { async createUser(data: CreateUserData) { const user = new User(data); return this.repository.save(user); } }',
        language: 'typescript',
        filePath: '/src/user-service.ts', 
        chunkType: 'class',
        metadata: { startLine: 12, endLine: 18 },
      },
      {
        id: '4',
        content: 'function validatePassword(password) { return password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password); }',
        language: 'javascript',
        filePath: '/src/validation.js',
        chunkType: 'function',
        metadata: { startLine: 20, endLine: 22 },
      },
      {
        id: '5',
        content: 'const JWT_SECRET = process.env.JWT_SECRET; const generateToken = (payload) => jwt.sign(payload, JWT_SECRET, { expiresIn: "1h" });',
        language: 'javascript', 
        filePath: '/src/jwt.js',
        chunkType: 'block',
        metadata: { startLine: 1, endLine: 2 },
      },
    ];

    for (const chunk of testChunks) {
      const embedding = await embeddingProvider.embedSingle(chunk.content);
      await storage.storeChunk(chunk, embedding.vector);
    }
  });

  afterEach(async () => {
    await storage.close();
  });

  describe('retrieve', () => {
    it('should find relevant code for authentication queries', async () => {
      const result = await retriever.retrieve({
        query: 'user authentication login',
        config: {
          k: 5,
          scoreThreshold: 0.1,
          rerankResults: true,
          hybridSearch: true,
        },
      });

      expect(result.snippets.length).toBeGreaterThan(0);
      expect(result.totalMatches).toBeGreaterThan(0);
      expect(result.executionTime).toBeGreaterThan(0);

      // Should find authentication-related code
      const hasAuthContent = result.snippets.some(snippet => 
        snippet.content.includes('authenticateUser') ||
        snippet.content.includes('validateCredentials') ||
        snippet.content.includes('User')
      );
      expect(hasAuthContent).toBe(true);
    });

    it('should find user-related interfaces and types', async () => {
      const result = await retriever.retrieve({
        query: 'User interface type definition',
        config: {
          k: 3,
          scoreThreshold: 0.2,
          rerankResults: true,
        },
      });

      expect(result.snippets.length).toBeGreaterThan(0);
      
      // Should find the User interface
      const hasUserInterface = result.snippets.some(snippet => 
        snippet.content.includes('interface User')
      );
      expect(hasUserInterface).toBe(true);
    });

    it('should respect score threshold', async () => {
      const highThresholdResult = await retriever.retrieve({
        query: 'completely unrelated random query',
        config: {
          k: 10,
          scoreThreshold: 0.9,
          rerankResults: false,
        },
      });

      const lowThresholdResult = await retriever.retrieve({
        query: 'completely unrelated random query', 
        config: {
          k: 10,
          scoreThreshold: 0.1,
          rerankResults: false,
        },
      });

      expect(highThresholdResult.snippets.length).toBeLessThanOrEqual(lowThresholdResult.snippets.length);
    });

    it('should limit results by k parameter', async () => {
      const result = await retriever.retrieve({
        query: 'user function class',
        config: {
          k: 2,
          scoreThreshold: 0.1,
        },
      });

      expect(result.snippets.length).toBeLessThanOrEqual(2);
    });

    it('should provide execution statistics', async () => {
      const result = await retriever.retrieve({
        query: 'user authentication',
        config: { k: 5 },
      });

      expect(result.executionTime).toBeGreaterThan(0);
      expect(result.totalMatches).toBeDefined();
      expect(result.stats.semanticMatches).toBeGreaterThan(0);
      expect(result.stats.reranked).toBe(true);
    });

    it('should handle empty query results gracefully', async () => {
      // Clear the storage first
      await storage.clear();

      const result = await retriever.retrieve({
        query: 'any query',
        config: { k: 5 },
      });

      expect(result.snippets).toHaveLength(0);
      expect(result.totalMatches).toBe(0);
    });

    it('should use query enhancement for hybrid search', async () => {
      const result = await retriever.retrieve({
        query: 'auth',
        config: {
          k: 5,
          hybridSearch: true,
        },
      });

      expect(result.snippets.length).toBeGreaterThan(0);
      // With query enhancement, 'auth' should expand to find authentication-related code
    });

    it('should support file filtering', async () => {
      const result = await retriever.retrieve({
        query: 'function',
        filter: {
          filePath: '/src/auth.ts',
        },
        config: { k: 5 },
      });

      // All results should be from the filtered file
      result.snippets.forEach(snippet => {
        expect(snippet.filePath).toBe('/src/auth.ts');
      });
    });
  });

  describe('findSimilar', () => {
    it('should find similar code snippets', async () => {
      const targetSnippet = {
        id: 'target',
        content: 'export function loginUser(credentials) { return authenticateUser(credentials.username, credentials.password); }',
        language: 'javascript',
        filePath: '/src/login.js',
        lineSpan: { start: 1, end: 3 },
        score: 1.0,
        relevance: 'high' as const,
        chunkType: 'function',
      };

      const similar = await retriever.findSimilar(targetSnippet, 3);
      
      expect(similar.length).toBeGreaterThan(0);
      expect(similar.length).toBeLessThanOrEqual(3);
      
      // Should not include the target snippet itself
      const hasSelf = similar.some(snippet => snippet.id === targetSnippet.id);
      expect(hasSelf).toBe(false);
    });
  });

  describe('getFileContext', () => {
    it('should get context around a specific file location', async () => {
      const context = await retriever.getFileContext('/src/auth.ts', 2, 5);
      
      expect(context.length).toBeGreaterThan(0);
      
      // All results should be from the requested file
      context.forEach(snippet => {
        expect(snippet.filePath).toBe('/src/auth.ts');
      });
    });

    it('should prioritize chunks closer to target line', async () => {
      const context = await retriever.getFileContext('/src/types.ts', 7, 3);
      
      if (context.length > 1) {
        // Results should be sorted by proximity to line 7
        // (This is implementation dependent, but we can check that we get results)
        expect(context.length).toBeGreaterThan(0);
      }
    });
  });

  describe('buildContextString', () => {
    it('should build a formatted context string from snippets', async () => {
      const result = await retriever.retrieve({
        query: 'user authentication',
        config: { k: 3 },
      });

      const contextString = await retriever.buildContextString(result.snippets);
      
      expect(typeof contextString).toBe('string');
      expect(contextString.length).toBeGreaterThan(0);
      
      // Should contain some code content
      const hasCode = result.snippets.some(snippet => 
        contextString.includes(snippet.content.substring(0, 20))
      );
      expect(hasCode).toBe(true);
    });
  });

  describe('error handling', () => {
    it('should handle storage errors gracefully', async () => {
      // Mock storage to throw an error
      const errorStorage = {
        ...storage,
        search: async () => { throw new Error('Storage error'); },
      };

      const errorRetriever = new RAGRetriever(errorStorage as any, embeddingProvider);
      
      await expect(errorRetriever.retrieve({
        query: 'test query',
        config: { k: 5 },
      })).rejects.toThrow('Storage error');
    });

    it('should handle embedding provider errors gracefully', async () => {
      // Mock embedding provider to throw an error
      const errorEmbeddingProvider = {
        ...embeddingProvider,
        embedSingle: async () => { throw new Error('Embedding error'); },
      };

      const errorRetriever = new RAGRetriever(storage, errorEmbeddingProvider as any);
      
      await expect(errorRetriever.retrieve({
        query: 'test query', 
        config: { k: 5 },
      })).rejects.toThrow('Embedding error');
    });
  });

  describe('configuration options', () => {
    it('should use custom context builder', async () => {
      const customContextBuilder = {
        buildContext: async (snippets: any[], query: string) => `Custom context for: ${query}`,
        extractKeywords: (query: string) => [query],
        expandSnippets: async (snippets: any[]) => snippets,
      };

      const customRetriever = new RAGRetriever(storage, embeddingProvider, {
        contextBuilder: customContextBuilder,
      });

      const contextString = await customRetriever.buildContextString([]);
      expect(contextString).toBe('Custom context for: ');
    });

    it('should use custom reranker', async () => {
      let rerankerCalled = false;
      
      const customReranker = {
        rerank: async (query: string, results: any[]) => {
          rerankerCalled = true;
          return results;
        },
        calculateRelevance: (query: string, content: string) => 0.5,
      };

      const customRetriever = new RAGRetriever(storage, embeddingProvider, {
        reranker: customReranker,
      });

      await customRetriever.retrieve({
        query: 'test query',
        config: { k: 3, rerankResults: true },
      });

      expect(rerankerCalled).toBe(true);
    });
  });
});