import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ProjectIndexer } from '../indexer.js';
import { MockEmbeddingProvider } from '../embeddings/openai-provider.js';
import { SQLiteStorage } from '../storage/sqlite-storage.js';
import { tmpdir } from 'os';
import { join } from 'path';
import { mkdirSync, writeFileSync, rmSync } from 'fs';

describe('ProjectIndexer', () => {
  let indexer: ProjectIndexer;
  let storage: SQLiteStorage;
  let embeddingProvider: MockEmbeddingProvider;
  let testDir: string;
  let dbPath: string;

  beforeEach(async () => {
    // Create temporary test directory
    testDir = join(tmpdir(), `indexer-test-${Date.now()}`);
    dbPath = join(testDir, 'test.db');
    mkdirSync(testDir, { recursive: true });

    // Initialize storage with test database
    storage = new SQLiteStorage({
      dbPath,
      vectorDimensions: 1536,
    });
    await storage.initialize();

    // Initialize mock embedding provider
    embeddingProvider = new MockEmbeddingProvider();

    // Create indexer
    indexer = new ProjectIndexer(storage, embeddingProvider, {
      excludePaths: ['node_modules/**', '.git/**'],
      includePaths: ['**/*.{js,ts,py}'],
      maxFileSize: 1024 * 1024,
      batchSize: 10,
    });
  });

  afterEach(async () => {
    // Clean up
    await storage.close();
    rmSync(testDir, { recursive: true, force: true });
  });

  describe('indexProject', () => {
    it('should index a simple TypeScript project', async () => {
      // Create test files
      const srcDir = join(testDir, 'src');
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(join(srcDir, 'index.ts'), `
export function hello(name: string): string {
  return \`Hello, \${name}!\`;
}

export class Calculator {
  add(a: number, b: number): number {
    return a + b;
  }

  multiply(a: number, b: number): number {
    return a * b;
  }
}
`);

      writeFileSync(join(srcDir, 'utils.ts'), `
export function isEven(n: number): boolean {
  return n % 2 === 0;
}

export const PI = 3.14159;
`);

      // Index the project
      const stats = await indexer.indexProject({
        rootPath: testDir,
        excludePaths: [],
        includePaths: ['**/*.ts'],
        maxFileSize: 1024 * 1024,
        batchSize: 10,
      });

      expect(stats.filesProcessed).toBe(2);
      expect(stats.chunksCreated).toBeGreaterThan(0);
      expect(stats.languages).toContain('typescript');
      expect(stats.errors).toHaveLength(0);
    });

    it('should handle mixed language projects', async () => {
      // Create test files in different languages
      writeFileSync(join(testDir, 'app.js'), `
function greet(name) {
  console.log('Hello, ' + name);
}

const users = ['Alice', 'Bob', 'Charlie'];
`);

      writeFileSync(join(testDir, 'math.py'), `
def fibonacci(n):
    if n <= 1:
        return n
    return fibonacci(n-1) + fibonacci(n-2)

class Point:
    def __init__(self, x, y):
        self.x = x
        self.y = y
`);

      const stats = await indexer.indexProject({
        rootPath: testDir,
        excludePaths: [],
        includePaths: ['**/*.{js,py}'],
        maxFileSize: 1024 * 1024,
        batchSize: 10,
      });

      expect(stats.filesProcessed).toBe(2);
      expect(stats.languages).toContain('javascript');
      expect(stats.languages).toContain('python');
    });

    it('should respect exclusion patterns', async () => {
      // Create files that should be excluded
      const nodeModulesDir = join(testDir, 'node_modules');
      mkdirSync(nodeModulesDir, { recursive: true });
      writeFileSync(join(nodeModulesDir, 'library.js'), 'module.exports = {};');

      // Create files that should be included
      writeFileSync(join(testDir, 'app.js'), 'console.log("Hello");');

      const stats = await indexer.indexProject({
        rootPath: testDir,
        excludePaths: ['node_modules/**'],
        includePaths: ['**/*.js'],
        maxFileSize: 1024 * 1024,
        batchSize: 10,
      });

      expect(stats.filesProcessed).toBe(1);
    });

    it('should handle file size limits', async () => {
      // Create a large file
      const largeContent = 'x'.repeat(2000);
      writeFileSync(join(testDir, 'large.js'), largeContent);

      const stats = await indexer.indexProject({
        rootPath: testDir,
        excludePaths: [],
        includePaths: ['**/*.js'],
        maxFileSize: 1000, // 1KB limit
        batchSize: 10,
      });

      expect(stats.filesProcessed).toBe(0);
      expect(stats.errors).toHaveLength(1);
      expect(stats.errors[0].message).toContain('too large');
    });
  });

  describe('search', () => {
    beforeEach(async () => {
      // Set up test data
      const srcDir = join(testDir, 'src');
      mkdirSync(srcDir, { recursive: true });

      writeFileSync(join(srcDir, 'auth.ts'), `
export class AuthService {
  async login(username: string, password: string): Promise<User> {
    const user = await this.validateCredentials(username, password);
    if (!user) {
      throw new Error('Invalid credentials');
    }
    return user;
  }

  private async validateCredentials(username: string, password: string): Promise<User | null> {
    // Implementation here
    return null;
  }
}
`);

      writeFileSync(join(srcDir, 'user.ts'), `
export interface User {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'user';
}

export function createUser(data: Partial<User>): User {
  return {
    id: generateId(),
    username: data.username || '',
    email: data.email || '',
    role: data.role || 'user',
  };
}
`);

      await indexer.indexProject({
        rootPath: testDir,
        excludePaths: [],
        includePaths: ['**/*.ts'],
        maxFileSize: 1024 * 1024,
        batchSize: 10,
      });
    });

    it('should find relevant code for authentication query', async () => {
      const results = await indexer.search({
        query: 'user authentication login',
        k: 5,
        scoreThreshold: 0.5,
      });

      expect(results.length).toBeGreaterThan(0);
      
      const hasAuthService = results.some(result => 
        result.chunk.content.includes('AuthService')
      );
      expect(hasAuthService).toBe(true);
    });

    it('should find user-related code', async () => {
      const results = await indexer.search({
        query: 'User interface createUser',
        k: 5,
        scoreThreshold: 0.5,
      });

      expect(results.length).toBeGreaterThan(0);
      
      const hasUserCode = results.some(result => 
        result.chunk.content.includes('User') || 
        result.chunk.content.includes('createUser')
      );
      expect(hasUserCode).toBe(true);
    });

    it('should respect score threshold', async () => {
      const highThresholdResults = await indexer.search({
        query: 'completely unrelated random text',
        k: 10,
        scoreThreshold: 0.9,
      });

      const lowThresholdResults = await indexer.search({
        query: 'completely unrelated random text',
        k: 10,
        scoreThreshold: 0.1,
      });

      expect(highThresholdResults.length).toBeLessThanOrEqual(lowThresholdResults.length);
    });

    it('should limit results by k parameter', async () => {
      const results = await indexer.search({
        query: 'function method class',
        k: 3,
        scoreThreshold: 0.1,
      });

      expect(results.length).toBeLessThanOrEqual(3);
    });
  });

  describe('getStats', () => {
    it('should return accurate statistics', async () => {
      // Create test files
      writeFileSync(join(testDir, 'app.js'), 'console.log("hello");');
      writeFileSync(join(testDir, 'utils.ts'), 'export const PI = 3.14;');

      await indexer.indexProject({
        rootPath: testDir,
        excludePaths: [],
        includePaths: ['**/*.{js,ts}'],
        maxFileSize: 1024 * 1024,
        batchSize: 10,
      });

      const stats = await indexer.getStats();

      expect(stats.totalFiles).toBe(2);
      expect(stats.totalChunks).toBeGreaterThan(0);
      expect(stats.languages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ language: 'javascript' }),
          expect.objectContaining({ language: 'typescript' }),
        ])
      );
    });
  });

  describe('clear', () => {
    it('should clear all indexed data', async () => {
      // Index some data
      writeFileSync(join(testDir, 'test.js'), 'console.log("test");');
      
      await indexer.indexProject({
        rootPath: testDir,
        excludePaths: [],
        includePaths: ['**/*.js'],
        maxFileSize: 1024 * 1024,
        batchSize: 10,
      });

      let stats = await indexer.getStats();
      expect(stats.totalFiles).toBe(1);

      // Clear the index
      await indexer.clear();

      stats = await indexer.getStats();
      expect(stats.totalFiles).toBe(0);
      expect(stats.totalChunks).toBe(0);
    });
  });

  describe('error handling', () => {
    it('should handle embedding provider failures gracefully', async () => {
      // Mock embedding provider to fail
      vi.spyOn(embeddingProvider, 'embedBatch').mockRejectedValue(
        new Error('API rate limit exceeded')
      );

      writeFileSync(join(testDir, 'test.js'), 'console.log("test");');

      const stats = await indexer.indexProject({
        rootPath: testDir,
        excludePaths: [],
        includePaths: ['**/*.js'],
        maxFileSize: 1024 * 1024,
        batchSize: 10,
      });

      expect(stats.errors.length).toBeGreaterThan(0);
      expect(stats.errors[0].message).toContain('API rate limit exceeded');
    });

    it('should handle file parsing errors', async () => {
      // Create a file with invalid content
      writeFileSync(join(testDir, 'invalid.js'), String.fromCharCode(0, 1, 2, 3));

      const stats = await indexer.indexProject({
        rootPath: testDir,
        excludePaths: [],
        includePaths: ['**/*.js'],
        maxFileSize: 1024 * 1024,
        batchSize: 10,
      });

      // Should not crash, might have errors
      expect(stats.filesProcessed).toBeGreaterThanOrEqual(0);
    });
  });
});