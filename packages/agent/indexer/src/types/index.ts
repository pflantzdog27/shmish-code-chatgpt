import { z } from 'zod';

// File system types
export const FileInfoSchema = z.object({
  path: z.string(),
  relativePath: z.string(),
  size: z.number(),
  lastModified: z.date(),
  language: z.string(),
  mimeType: z.string().optional(),
  encoding: z.string().default('utf-8'),
});

export type FileInfo = z.infer<typeof FileInfoSchema>;

// Chunk types
export const ChunkSchema = z.object({
  id: z.string(),
  content: z.string(),
  startLine: z.number(),
  endLine: z.number(),
  startChar: z.number(),
  endChar: z.number(),
  language: z.string(),
  chunkType: z.enum(['function', 'class', 'method', 'interface', 'type', 'module', 'comment', 'block']),
  metadata: z.record(z.any()).optional(),
});

export type Chunk = z.infer<typeof ChunkSchema>;

export const IndexedChunkSchema = ChunkSchema.extend({
  fileId: z.string(),
  filePath: z.string(),
  embedding: z.array(z.number()),
  embeddingModel: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type IndexedChunk = z.infer<typeof IndexedChunkSchema>;

// Embedding types
export const EmbeddingSchema = z.object({
  vector: z.array(z.number()),
  model: z.string(),
  dimensions: z.number(),
  usage: z.object({
    promptTokens: z.number(),
    totalTokens: z.number(),
  }).optional(),
});

export type Embedding = z.infer<typeof EmbeddingSchema>;

export interface EmbeddingProvider {
  readonly name: string;
  readonly model: string;
  readonly dimensions: number;
  
  embed(texts: string[]): Promise<Embedding[]>;
  embedSingle(text: string): Promise<Embedding>;
  validateConfig(): boolean;
}

// Indexing configuration
export const IndexConfigSchema = z.object({
  rootPath: z.string(),
  includePaths: z.array(z.string()).default(['**/*']),
  excludePaths: z.array(z.string()).default([]),
  respectGitignore: z.boolean().default(true),
  maxFileSize: z.number().default(1024 * 1024), // 1MB
  chunkSize: z.number().default(1000),
  chunkOverlap: z.number().default(200),
  supportedLanguages: z.array(z.string()).default([
    'typescript', 'javascript', 'python', 'go', 'rust', 'java', 'cpp', 'c', 'csharp'
  ]),
  embeddingProvider: z.string().default('openai'),
  embeddingModel: z.string().default('text-embedding-3-large'),
});

export type IndexConfig = z.infer<typeof IndexConfigSchema>;

// Storage types
export const IndexStatsSchema = z.object({
  totalFiles: z.number(),
  totalChunks: z.number(),
  indexedFiles: z.number(),
  indexedChunks: z.number(),
  lastIndexed: z.date().optional(),
  indexingDuration: z.number().optional(), // milliseconds
  storageSize: z.number().optional(), // bytes
  embeddingModel: z.string(),
  languages: z.record(z.number()), // language -> chunk count
});

export type IndexStats = z.infer<typeof IndexStatsSchema>;

export interface VectorStorage {
  initialize(): Promise<void>;
  store(chunks: IndexedChunk[]): Promise<void>;
  search(vector: number[], k: number, filter?: SearchFilter): Promise<SearchResult[]>;
  getStats(): Promise<IndexStats>;
  clear(): Promise<void>;
  close(): Promise<void>;
}

export const SearchFilterSchema = z.object({
  filePath: z.string().optional(),
  language: z.string().optional(),
  chunkType: z.string().optional(),
  dateRange: z.object({
    from: z.date(),
    to: z.date(),
  }).optional(),
}).optional();

export type SearchFilter = z.infer<typeof SearchFilterSchema>;

export const SearchResultSchema = z.object({
  chunk: IndexedChunkSchema,
  score: z.number(),
  filePath: z.string(),
  lineSpan: z.object({
    start: z.number(),
    end: z.number(),
  }),
});

export type SearchResult = z.infer<typeof SearchResultSchema>;

// Language detection
export interface LanguageDetector {
  detectLanguage(filePath: string, content?: string): string;
  getSupportedExtensions(): string[];
  isSupported(language: string): boolean;
}

// Progress tracking
export interface IndexingProgress {
  phase: 'scanning' | 'parsing' | 'chunking' | 'embedding' | 'storing' | 'complete';
  filesProcessed: number;
  totalFiles: number;
  chunksCreated: number;
  chunksEmbedded: number;
  currentFile?: string;
  errors: IndexingError[];
  startTime: Date;
  estimatedTimeRemaining?: number;
}

export const IndexingErrorSchema = z.object({
  type: z.enum(['file_read', 'parse_error', 'chunk_error', 'embed_error', 'storage_error']),
  message: z.string(),
  filePath: z.string().optional(),
  details: z.record(z.any()).optional(),
  timestamp: z.date(),
});

export type IndexingError = z.infer<typeof IndexingErrorSchema>;

// Events
export interface IndexingEvents {
  progress: (progress: IndexingProgress) => void;
  fileProcessed: (file: FileInfo, chunks: Chunk[]) => void;
  chunksEmbedded: (chunks: IndexedChunk[]) => void;
  error: (error: IndexingError) => void;
  complete: (stats: IndexStats) => void;
}

// Tree-sitter types
export interface TreeSitterParser {
  parse(content: string, language: string): SyntaxNode[];
}

export interface SyntaxNode {
  type: string;
  startPosition: { row: number; column: number };
  endPosition: { row: number; column: number };
  text: string;
  children: SyntaxNode[];
  parent?: SyntaxNode;
}