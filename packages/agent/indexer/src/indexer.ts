import { EventEmitter } from 'events';
import * as crypto from 'crypto';
import { ProjectWalker } from './walker/project-walker.js';
import { SyntaxAwareChunker } from './chunker/syntax-chunker.js';
import { EmbeddingProviderFactory } from './embeddings/provider-factory.js';
import { SQLiteVectorStorage } from './storage/sqlite-storage.js';
import {
  IndexConfig,
  FileInfo,
  Chunk,
  IndexedChunk,
  IndexingProgress,
  IndexingError,
  IndexStats,
  EmbeddingProvider,
  VectorStorage,
  IndexingEvents,
} from './types/index.js';

export class CodeIndexer extends EventEmitter {
  private config: IndexConfig;
  private walker: ProjectWalker;
  private chunker: SyntaxAwareChunker;
  private embeddingProvider: EmbeddingProvider;
  private storage: VectorStorage;
  private isIndexing = false;

  constructor(config: IndexConfig) {
    super();
    this.config = config;
    this.walker = new ProjectWalker(config);
    this.chunker = new SyntaxAwareChunker(config.chunkSize, config.chunkOverlap);
    
    // Initialize embedding provider
    this.embeddingProvider = EmbeddingProviderFactory.create({
      provider: config.embeddingProvider,
      model: config.embeddingModel,
      apiKey: process.env.OPENAI_API_KEY, // Could be configurable
    });

    // Initialize storage
    this.storage = new SQLiteVectorStorage();
  }

  /**
   * Initialize the indexer
   */
  async initialize(): Promise<void> {
    await this.walker.initialize();
    await this.storage.initialize();
  }

  /**
   * Index the entire project
   */
  async indexProject(): Promise<IndexStats> {
    if (this.isIndexing) {
      throw new Error('Indexing is already in progress');
    }

    this.isIndexing = true;
    const startTime = new Date();

    try {
      // Initialize progress tracking
      const progress: IndexingProgress = {
        phase: 'scanning',
        filesProcessed: 0,
        totalFiles: 0,
        chunksCreated: 0,
        chunksEmbedded: 0,
        errors: [],
        startTime,
      };

      this.emit('progress', progress);

      // Phase 1: Scan files
      progress.phase = 'scanning';
      progress.totalFiles = await this.walker.estimateFileCount();
      this.emit('progress', progress);

      const files = await this.walker.walk();
      progress.totalFiles = files.length;
      this.emit('progress', progress);

      // Phase 2: Process files in batches
      progress.phase = 'parsing';
      const batchSize = 10; // Process files in batches to avoid memory issues
      
      for (let i = 0; i < files.length; i += batchSize) {
        const batch = files.slice(i, i + batchSize);
        await this.processBatch(batch, progress);
        
        progress.filesProcessed = Math.min(i + batchSize, files.length);
        this.updateETA(progress);
        this.emit('progress', progress);
      }

      progress.phase = 'complete';
      progress.estimatedTimeRemaining = 0;
      this.emit('progress', progress);

      const stats = await this.storage.getStats();
      this.emit('complete', stats);

      return stats;
    } catch (error) {
      const indexingError: IndexingError = {
        type: 'storage_error',
        message: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date(),
      };
      
      this.emit('error', indexingError);
      throw error;
    } finally {
      this.isIndexing = false;
    }
  }

  /**
   * Index specific files (for incremental updates)
   */
  async indexFiles(filePaths: string[]): Promise<void> {
    const files: FileInfo[] = [];
    
    for (const filePath of filePaths) {
      try {
        // This would need to be implemented to create FileInfo from path
        const fileInfo = await this.createFileInfoFromPath(filePath);
        files.push(fileInfo);
      } catch (error) {
        const indexingError: IndexingError = {
          type: 'file_read',
          message: `Failed to read file: ${error}`,
          filePath,
          timestamp: new Date(),
        };
        this.emit('error', indexingError);
      }
    }

    if (files.length > 0) {
      const progress: IndexingProgress = {
        phase: 'parsing',
        filesProcessed: 0,
        totalFiles: files.length,
        chunksCreated: 0,
        chunksEmbedded: 0,
        errors: [],
        startTime: new Date(),
      };

      await this.processBatch(files, progress);
    }
  }

  /**
   * Get current index statistics
   */
  async getStats(): Promise<IndexStats> {
    return this.storage.getStats();
  }

  /**
   * Clear the entire index
   */
  async clearIndex(): Promise<void> {
    await this.storage.clear();
  }

  /**
   * Close the indexer and cleanup resources
   */
  async close(): Promise<void> {
    await this.storage.close();
  }

  /**
   * Check if indexing is currently in progress
   */
  get indexing(): boolean {
    return this.isIndexing;
  }

  /**
   * Process a batch of files
   */
  private async processBatch(files: FileInfo[], progress: IndexingProgress): Promise<void> {
    for (const file of files) {
      try {
        progress.currentFile = file.relativePath;
        progress.phase = 'parsing';
        this.emit('progress', progress);

        // Read file content
        const content = await this.walker.readFile(file);

        // Chunk the file
        progress.phase = 'chunking';
        const chunks = await this.chunker.chunkFile(file, content);
        progress.chunksCreated += chunks.length;

        this.emit('fileProcessed', file, chunks);

        if (chunks.length === 0) {
          continue; // Skip files with no chunks
        }

        // Create embeddings
        progress.phase = 'embedding';
        const texts = chunks.map(chunk => chunk.content);
        const embeddings = await this.embeddingProvider.embed(texts);

        // Create indexed chunks
        const indexedChunks: IndexedChunk[] = chunks.map((chunk, index) => ({
          ...chunk,
          fileId: this.generateFileId(file),
          filePath: file.relativePath,
          embedding: embeddings[index].vector,
          embeddingModel: embeddings[index].model,
          createdAt: new Date(),
          updatedAt: new Date(),
        }));

        progress.chunksEmbedded += indexedChunks.length;
        this.emit('chunksEmbedded', indexedChunks);

        // Store in database
        progress.phase = 'storing';
        await this.storage.store(indexedChunks);

      } catch (error) {
        const indexingError: IndexingError = {
          type: this.categorizeError(error),
          message: error instanceof Error ? error.message : 'Unknown error',
          filePath: file.relativePath,
          details: { file },
          timestamp: new Date(),
        };

        progress.errors.push(indexingError);
        this.emit('error', indexingError);
      }
    }
  }

  /**
   * Generate a unique file ID
   */
  private generateFileId(file: FileInfo): string {
    return crypto
      .createHash('sha256')
      .update(file.relativePath)
      .digest('hex');
  }

  /**
   * Update estimated time remaining
   */
  private updateETA(progress: IndexingProgress): void {
    const elapsed = Date.now() - progress.startTime.getTime();
    const rate = progress.filesProcessed / elapsed; // files per ms
    const remaining = progress.totalFiles - progress.filesProcessed;
    
    if (rate > 0) {
      progress.estimatedTimeRemaining = remaining / rate;
    }
  }

  /**
   * Categorize error type
   */
  private categorizeError(error: unknown): IndexingError['type'] {
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      
      if (message.includes('embedding') || message.includes('api')) {
        return 'embed_error';
      }
      if (message.includes('parse') || message.includes('syntax')) {
        return 'parse_error';
      }
      if (message.includes('chunk')) {
        return 'chunk_error';
      }
      if (message.includes('file') || message.includes('read')) {
        return 'file_read';
      }
      if (message.includes('storage') || message.includes('database')) {
        return 'storage_error';
      }
    }
    
    return 'file_read';
  }

  /**
   * Create FileInfo from file path (helper method)
   */
  private async createFileInfoFromPath(filePath: string): Promise<FileInfo> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    const stats = await fs.stat(filePath);
    const relativePath = path.relative(this.config.rootPath, filePath);
    
    // Simple language detection based on extension
    const ext = path.extname(filePath);
    const language = this.detectLanguageFromExtension(ext);

    return {
      path: filePath,
      relativePath,
      size: stats.size,
      lastModified: stats.mtime,
      language,
      encoding: 'utf-8',
    };
  }

  /**
   * Simple language detection from file extension
   */
  private detectLanguageFromExtension(ext: string): string {
    const mapping: Record<string, string> = {
      '.ts': 'typescript',
      '.tsx': 'typescript',
      '.js': 'javascript',
      '.jsx': 'javascript',
      '.py': 'python',
      '.go': 'go',
      '.rs': 'rust',
      '.java': 'java',
      '.cpp': 'cpp',
      '.c': 'c',
      '.cs': 'csharp',
    };

    return mapping[ext] || 'text';
  }
}

// Type-safe event emitter interface
export interface CodeIndexer {
  on<K extends keyof IndexingEvents>(event: K, listener: IndexingEvents[K]): this;
  emit<K extends keyof IndexingEvents>(event: K, ...args: Parameters<IndexingEvents[K]>): boolean;
}