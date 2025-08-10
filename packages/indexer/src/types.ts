export interface FileChunk {
  id: string
  filePath: string
  content: string
  startLine: number
  endLine: number
  chunkIndex: number
  tokenCount: number
  embedding?: number[]
  metadata: {
    language: string
    fileSize: number
    lastModified: Date
    hash: string
  }
}

export interface IndexStats {
  filesIndexed: number
  chunksCreated: number
  totalTokens: number
  lastUpdated: Date
  isHealthy: boolean
  totalSize: number
  averageChunkSize: number
  indexingSpeed: number // chunks per second
}

export interface SearchResult {
  chunk: FileChunk
  score: number
  highlights: string[]
}

export interface SearchOptions {
  limit?: number
  threshold?: number
  includeMetadata?: boolean
  fileExtensions?: string[]
  excludePaths?: string[]
}

export interface IndexingOptions {
  maxFileSize?: number
  chunkSize?: number
  chunkOverlap?: number
  excludePatterns?: string[]
  includePatterns?: string[]
  batchSize?: number
  parallel?: boolean
}

export interface MockIndexerConfig {
  totalFiles: number
  avgChunksPerFile: number
  indexingDelay: number
  searchDelay: number
  mockEmbeddings: boolean
}