import { z } from 'zod';
import type { SearchResult, SearchFilter } from '@shmish/agent-indexer';

// RAG-specific types
export const RetrievalConfigSchema = z.object({
  k: z.number().min(1).max(100).default(10),
  scoreThreshold: z.number().min(0).max(1).default(0.7),
  rerankResults: z.boolean().default(true),
  includeContext: z.boolean().default(true),
  contextLines: z.number().min(0).max(50).default(5),
  maxCharsPerResult: z.number().min(100).max(10000).default(2000),
  deduplicate: z.boolean().default(true),
  hybridSearch: z.boolean().default(true), // Combine semantic + keyword
});

export type RetrievalConfig = z.infer<typeof RetrievalConfigSchema>;

export const RetrievalQuerySchema = z.object({
  query: z.string().min(1),
  config: RetrievalConfigSchema.optional(),
  filter: z.any().optional(), // SearchFilter from indexer
  context: z.object({
    currentFile: z.string().optional(),
    currentSelection: z.object({
      startLine: z.number(),
      endLine: z.number(),
    }).optional(),
    recentFiles: z.array(z.string()).optional(),
  }).optional(),
});

export type RetrievalQuery = z.infer<typeof RetrievalQuerySchema>;

// Results with enhanced context
export const CodeSnippetSchema = z.object({
  id: z.string(),
  content: z.string(),
  language: z.string(),
  filePath: z.string(),
  lineSpan: z.object({
    start: z.number(),
    end: z.number(),
  }),
  score: z.number(),
  relevance: z.enum(['high', 'medium', 'low']),
  chunkType: z.string(),
  context: z.object({
    beforeLines: z.array(z.string()).optional(),
    afterLines: z.array(z.string()).optional(),
    functionName: z.string().optional(),
    className: z.string().optional(),
    parentScope: z.string().optional(),
  }).optional(),
  metadata: z.record(z.any()).optional(),
});

export type CodeSnippet = z.infer<typeof CodeSnippetSchema>;

export const RetrievalResultSchema = z.object({
  snippets: z.array(CodeSnippetSchema),
  totalMatches: z.number(),
  executionTime: z.number(), // milliseconds
  query: z.string(),
  config: RetrievalConfigSchema,
  stats: z.object({
    semanticMatches: z.number(),
    keywordMatches: z.number(),
    reranked: z.boolean(),
    deduplicated: z.number(), // number of duplicates removed
  }),
});

export type RetrievalResult = z.infer<typeof RetrievalResultSchema>;

// Context building types
export interface ContextBuilder {
  buildContext(snippets: CodeSnippet[], query: string): Promise<string>;
  extractKeywords(query: string): string[];
  expandSnippets(snippets: CodeSnippet[]): Promise<CodeSnippet[]>;
}

export interface Reranker {
  rerank(query: string, results: SearchResult[]): Promise<SearchResult[]>;
  calculateRelevance(query: string, snippet: string): number;
}

// Query enhancement types
export const QueryExpansionSchema = z.object({
  originalQuery: z.string(),
  expandedQueries: z.array(z.string()),
  keywords: z.array(z.string()),
  synonyms: z.array(z.string()),
  relatedTerms: z.array(z.string()),
});

export type QueryExpansion = z.infer<typeof QueryExpansionSchema>;

export interface QueryEnhancer {
  expandQuery(query: string, context?: any): Promise<QueryExpansion>;
  extractCodeTerms(query: string): string[];
  suggestRelatedQueries(query: string): Promise<string[]>;
}

// Caching types
export const CacheEntrySchema = z.object({
  key: z.string(),
  query: z.string(),
  result: RetrievalResultSchema,
  timestamp: z.date(),
  ttl: z.number().optional(), // Time to live in seconds
  accessCount: z.number().default(1),
});

export type CacheEntry = z.infer<typeof CacheEntrySchema>;

export interface RetrievalCache {
  get(key: string): Promise<RetrievalResult | null>;
  set(key: string, result: RetrievalResult, ttl?: number): Promise<void>;
  invalidate(pattern?: string): Promise<void>;
  clear(): Promise<void>;
  getStats(): Promise<{ hits: number; misses: number; size: number }>;
}

// Analytics types
export const QueryAnalyticsSchema = z.object({
  query: z.string(),
  timestamp: z.date(),
  resultCount: z.number(),
  executionTime: z.number(),
  satisfaction: z.enum(['high', 'medium', 'low']).optional(),
  clickedResults: z.array(z.string()).optional(), // snippet IDs
  context: z.record(z.any()).optional(),
});

export type QueryAnalytics = z.infer<typeof QueryAnalyticsSchema>;

export interface AnalyticsCollector {
  recordQuery(analytics: QueryAnalytics): Promise<void>;
  getQueryStats(timeRange?: { from: Date; to: Date }): Promise<{
    totalQueries: number;
    avgExecutionTime: number;
    topQueries: string[];
    avgResultCount: number;
  }>;
  getPopularSnippets(): Promise<Array<{ snippetId: string; accessCount: number }>>;
}