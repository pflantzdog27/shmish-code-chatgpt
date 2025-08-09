// Main exports
export { CodeIndexer } from './indexer.js';

// Walker exports
export { ProjectWalker } from './walker/project-walker.js';

// Chunker exports
export { SyntaxAwareChunker } from './chunker/syntax-chunker.js';

// Embedding provider exports
export { 
  OpenAIEmbeddingProvider, 
  MockEmbeddingProvider 
} from './embeddings/openai-provider.js';
export { 
  EmbeddingProviderFactory,
  HuggingFaceEmbeddingProvider,
  LocalEmbeddingProvider
} from './embeddings/provider-factory.js';

// Storage exports
export { SQLiteVectorStorage } from './storage/sqlite-storage.js';

// Type exports
export * from './types/index.js';

// Utility functions
export { createDefaultConfig, validateConfig, mergeConfigs } from './utils/config.js';