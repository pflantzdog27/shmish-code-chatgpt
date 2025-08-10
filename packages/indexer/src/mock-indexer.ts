import { glob } from 'glob'
import { readFileSync, statSync } from 'fs'
import { createHash } from 'crypto'
import { 
  FileChunk, 
  IndexStats, 
  SearchResult, 
  SearchOptions, 
  IndexingOptions,
  MockIndexerConfig 
} from './types'

export class MockIndexer {
  private chunks: Map<string, FileChunk> = new Map()
  private config: MockIndexerConfig
  private stats: IndexStats
  private isIndexing = false

  constructor(config: Partial<MockIndexerConfig> = {}) {
    this.config = {
      totalFiles: 10000,
      avgChunksPerFile: 4,
      indexingDelay: 50, // ms per file
      searchDelay: 100, // ms per search
      mockEmbeddings: true,
      ...config
    }

    this.stats = {
      filesIndexed: 0,
      chunksCreated: 0,
      totalTokens: 0,
      lastUpdated: new Date(),
      isHealthy: true,
      totalSize: 0,
      averageChunkSize: 0,
      indexingSpeed: 0
    }

    this.generateMockData()
  }

  private generateMockData() {
    const mockFiles = [
      '/src/components/Button.tsx',
      '/src/components/Modal.tsx',
      '/src/components/Input.tsx',
      '/src/hooks/useAuth.ts',
      '/src/hooks/useLocalStorage.ts',
      '/src/services/api.ts',
      '/src/services/auth.ts',
      '/src/services/storage.ts',
      '/src/utils/helpers.ts',
      '/src/utils/validation.ts',
      '/packages/ui/Button.tsx',
      '/packages/ui/Card.tsx',
      '/packages/core/types.ts',
      '/packages/core/utils.ts',
      '/README.md',
      '/package.json',
      '/tsconfig.json'
    ]

    const mockContents = {
      '/src/components/Button.tsx': `import React from 'react'
import clsx from 'clsx'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
}

export function Button({ children, variant = 'primary', className, ...props }: ButtonProps) {
  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center rounded-md font-medium transition-colors',
        {
          'bg-primary-600 text-white': variant === 'primary',
          'bg-gray-200 text-gray-900': variant === 'secondary',
          'hover:bg-gray-100': variant === 'ghost',
        },
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}`,
      '/src/hooks/useAuth.ts': `import { useState, useEffect } from 'react'

export interface User {
  id: string
  name: string
  email: string
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Check for existing session
    const checkAuth = async () => {
      try {
        const token = localStorage.getItem('auth-token')
        if (token) {
          const userData = await validateToken(token)
          setUser(userData)
        }
      } catch (error) {
        console.error('Auth check failed:', error)
      } finally {
        setIsLoading(false)
      }
    }

    checkAuth()
  }, [])

  const login = async (email: string, password: string) => {
    // Login implementation
  }

  const logout = () => {
    localStorage.removeItem('auth-token')
    setUser(null)
  }

  return { user, isLoading, login, logout }
}`,
      '/src/services/api.ts': `const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'

export class ApiClient {
  private baseURL: string

  constructor(baseURL = API_BASE_URL) {
    this.baseURL = baseURL
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = \`\${this.baseURL}\${endpoint}\`
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    })

    if (!response.ok) {
      throw new Error(\`API request failed: \${response.status}\`)
    }

    return response.json()
  }

  async get<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'GET' })
  }

  async post<T>(endpoint: string, data?: any): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    })
  }
}`
    }

    // Generate chunks for mock files
    mockFiles.forEach((filePath, index) => {
      const content = mockContents[filePath as keyof typeof mockContents] || 
        `// Mock content for ${filePath}\nexport default function() {\n  return 'Hello from ${filePath}'\n}`
      
      const chunks = this.chunkContent(content, filePath)
      chunks.forEach(chunk => {
        this.chunks.set(chunk.id, chunk)
      })
    })

    // Update stats
    this.stats.filesIndexed = mockFiles.length
    this.stats.chunksCreated = this.chunks.size
    this.stats.totalTokens = Array.from(this.chunks.values()).reduce((sum, chunk) => sum + chunk.tokenCount, 0)
    this.stats.totalSize = Array.from(this.chunks.values()).reduce((sum, chunk) => sum + chunk.content.length, 0)
    this.stats.averageChunkSize = this.stats.totalSize / this.stats.chunksCreated
    this.stats.lastUpdated = new Date()
  }

  private chunkContent(content: string, filePath: string): FileChunk[] {
    const lines = content.split('\n')
    const chunkSize = 50 // lines per chunk
    const chunks: FileChunk[] = []

    for (let i = 0; i < lines.length; i += chunkSize) {
      const chunkLines = lines.slice(i, i + chunkSize)
      const chunkContent = chunkLines.join('\n')
      
      const chunk: FileChunk = {
        id: `${filePath}-${i}`,
        filePath,
        content: chunkContent,
        startLine: i + 1,
        endLine: Math.min(i + chunkSize, lines.length),
        chunkIndex: Math.floor(i / chunkSize),
        tokenCount: this.estimateTokens(chunkContent),
        embedding: this.config.mockEmbeddings ? this.generateMockEmbedding() : undefined,
        metadata: {
          language: this.detectLanguage(filePath),
          fileSize: content.length,
          lastModified: new Date(),
          hash: this.hashContent(chunkContent)
        }
      }

      chunks.push(chunk)
    }

    return chunks
  }

  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4) // Rough estimate
  }

  private detectLanguage(filePath: string): string {
    const ext = filePath.split('.').pop()?.toLowerCase()
    switch (ext) {
      case 'ts': return 'typescript'
      case 'tsx': return 'typescript'
      case 'js': return 'javascript'
      case 'jsx': return 'javascript'
      case 'py': return 'python'
      case 'md': return 'markdown'
      case 'json': return 'json'
      default: return 'text'
    }
  }

  private hashContent(content: string): string {
    return createHash('sha256').update(content).digest('hex').slice(0, 16)
  }

  private generateMockEmbedding(): number[] {
    // Generate a 384-dimensional mock embedding
    return Array.from({ length: 384 }, () => Math.random() * 2 - 1)
  }

  async indexDirectory(
    rootPath: string, 
    options: IndexingOptions = {}
  ): Promise<IndexStats> {
    if (this.isIndexing) {
      throw new Error('Indexing already in progress')
    }

    this.isIndexing = true
    const startTime = Date.now()

    try {
      // Simulate indexing with progress
      const totalSteps = 100
      for (let i = 0; i < totalSteps; i++) {
        await new Promise(resolve => setTimeout(resolve, this.config.indexingDelay))
        
        // Update progress
        const filesProcessed = Math.floor((i + 1) * this.config.totalFiles / totalSteps)
        this.stats.filesIndexed = filesProcessed
        this.stats.chunksCreated = filesProcessed * this.config.avgChunksPerFile
        this.stats.indexingSpeed = filesProcessed / ((Date.now() - startTime) / 1000)
      }

      this.stats.lastUpdated = new Date()
      this.stats.isHealthy = true

      return { ...this.stats }
    } finally {
      this.isIndexing = false
    }
  }

  async search(
    query: string, 
    options: SearchOptions = {}
  ): Promise<SearchResult[]> {
    await new Promise(resolve => setTimeout(resolve, this.config.searchDelay))

    const {
      limit = 10,
      threshold = 0.7,
      includeMetadata = true,
      fileExtensions,
      excludePaths
    } = options

    const results: SearchResult[] = []
    const queryLower = query.toLowerCase()

    for (const chunk of this.chunks.values()) {
      // Filter by file extension
      if (fileExtensions && !fileExtensions.some(ext => chunk.filePath.endsWith(ext))) {
        continue
      }

      // Filter by excluded paths
      if (excludePaths && excludePaths.some(path => chunk.filePath.includes(path))) {
        continue
      }

      // Simple text search with scoring
      const contentLower = chunk.content.toLowerCase()
      const pathLower = chunk.filePath.toLowerCase()
      
      let score = 0
      const highlights: string[] = []

      // Exact phrase match
      if (contentLower.includes(queryLower)) {
        score += 0.8
        const index = contentLower.indexOf(queryLower)
        const start = Math.max(0, index - 20)
        const end = Math.min(chunk.content.length, index + queryLower.length + 20)
        highlights.push(chunk.content.slice(start, end))
      }

      // Path match
      if (pathLower.includes(queryLower)) {
        score += 0.6
      }

      // Word matches
      const queryWords = query.split(/\s+/)
      queryWords.forEach(word => {
        if (word.length < 3) return
        const wordLower = word.toLowerCase()
        if (contentLower.includes(wordLower)) {
          score += 0.3
        }
      })

      if (score >= threshold) {
        results.push({
          chunk: includeMetadata ? chunk : { ...chunk, embedding: undefined },
          score,
          highlights: highlights.length > 0 ? highlights : [
            chunk.content.slice(0, 100) + (chunk.content.length > 100 ? '...' : '')
          ]
        })
      }
    }

    return results
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
  }

  async getStats(): Promise<IndexStats> {
    return { ...this.stats }
  }

  async getChunk(chunkId: string): Promise<FileChunk | null> {
    return this.chunks.get(chunkId) || null
  }

  async getFileChunks(filePath: string): Promise<FileChunk[]> {
    const chunks: FileChunk[] = []
    for (const chunk of this.chunks.values()) {
      if (chunk.filePath === filePath) {
        chunks.push(chunk)
      }
    }
    return chunks.sort((a, b) => a.chunkIndex - b.chunkIndex)
  }

  async deleteFile(filePath: string): Promise<void> {
    const toDelete = Array.from(this.chunks.entries())
      .filter(([_, chunk]) => chunk.filePath === filePath)
      .map(([id]) => id)

    toDelete.forEach(id => this.chunks.delete(id))
    
    // Update stats
    this.stats.chunksCreated = this.chunks.size
    this.stats.lastUpdated = new Date()
  }

  async clear(): Promise<void> {
    this.chunks.clear()
    this.stats = {
      filesIndexed: 0,
      chunksCreated: 0,
      totalTokens: 0,
      lastUpdated: new Date(),
      isHealthy: true,
      totalSize: 0,
      averageChunkSize: 0,
      indexingSpeed: 0
    }
  }

  isIndexingInProgress(): boolean {
    return this.isIndexing
  }
}