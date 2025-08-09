import { z } from 'zod';

export const IndexStatsSchema = z.object({
  totalFiles: z.number(),
  totalChunks: z.number(),
  indexSize: z.number(), // in bytes
  lastIndexed: z.date(),
  languages: z.array(z.object({
    language: z.string(),
    files: z.number(),
    chunks: z.number(),
  })),
  directories: z.array(z.object({
    path: z.string(),
    files: z.number(),
    lastModified: z.date(),
  })),
  processingTime: z.number().optional(), // milliseconds for last index
  errors: z.array(z.object({
    file: z.string(),
    error: z.string(),
    timestamp: z.date(),
  })).optional(),
});

export type IndexStats = z.infer<typeof IndexStatsSchema>;

export type IndexStatus = 'idle' | 'indexing' | 'complete' | 'error';

export const IndexProgressSchema = z.object({
  status: z.enum(['idle', 'indexing', 'complete', 'error']),
  progress: z.number().min(0).max(100), // percentage
  currentFile: z.string().optional(),
  processedFiles: z.number(),
  totalFiles: z.number(),
  startTime: z.date().optional(),
  estimatedTimeRemaining: z.number().optional(), // seconds
  message: z.string().optional(),
});

export type IndexProgress = z.infer<typeof IndexProgressSchema>;

export interface IndexStatusAPI {
  getStats(): Promise<IndexStats>;
  getProgress(): Promise<IndexProgress>;
  startReindex(options?: ReindexOptions): Promise<void>;
  stopReindex(): Promise<void>;
  subscribe(callback: (progress: IndexProgress) => void): () => void;
}

export const ReindexOptionsSchema = z.object({
  fullReindex: z.boolean().default(false),
  directories: z.array(z.string()).optional(),
  languages: z.array(z.string()).optional(),
  force: z.boolean().default(false), // Skip file modification checks
  batchSize: z.number().min(1).max(1000).default(50),
});

export type ReindexOptions = z.infer<typeof ReindexOptionsSchema>;

// Hook types for React integration
export interface UseIndexStatusOptions {
  refreshInterval?: number;
  autoRefresh?: boolean;
  onStatusChange?: (status: IndexStatus) => void;
  onError?: (error: Error) => void;
}

export interface UseIndexStatusReturn {
  stats: IndexStats | null;
  progress: IndexProgress | null;
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
  startReindex: (options?: ReindexOptions) => Promise<void>;
  stopReindex: () => Promise<void>;
}