'use client'

import { useState, useEffect } from 'react'

export interface IndexStats {
  filesIndexed: number
  chunksCreated: number
  lastUpdated: string
  isHealthy: boolean
  totalSize: string
  indexingSpeed: string
}

export function useIndexer() {
  const [indexStats, setIndexStats] = useState<IndexStats | null>(null)
  const [isIndexing, setIsIndexing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Mock indexer data
  const mockStats: IndexStats = {
    filesIndexed: 12847,
    chunksCreated: 45293,
    lastUpdated: new Date().toLocaleTimeString(),
    isHealthy: true,
    totalSize: '2.3 MB',
    indexingSpeed: '1,250 files/min'
  }

  useEffect(() => {
    // Simulate initial load
    const timer = setTimeout(() => {
      setIndexStats(mockStats)
    }, 1000)

    return () => clearTimeout(timer)
  }, [])

  const reindex = async () => {
    setIsIndexing(true)
    setError(null)

    try {
      // Simulate reindexing process
      await new Promise(resolve => setTimeout(resolve, 3000))
      
      // Update stats with new numbers
      const newStats: IndexStats = {
        ...mockStats,
        filesIndexed: mockStats.filesIndexed + Math.floor(Math.random() * 100),
        chunksCreated: mockStats.chunksCreated + Math.floor(Math.random() * 500),
        lastUpdated: new Date().toLocaleTimeString(),
      }
      
      setIndexStats(newStats)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reindex')
    } finally {
      setIsIndexing(false)
    }
  }

  const searchFiles = async (query: string) => {
    // Mock search results
    await new Promise(resolve => setTimeout(resolve, 200))
    
    const mockResults = [
      {
        path: '/src/components/Button.tsx',
        snippet: 'export function Button({ children, variant = "primary", ... }',
        score: 0.95,
        lineNumber: 8
      },
      {
        path: '/src/hooks/useAuth.ts',
        snippet: 'const useAuth = () => { const [user, setUser] = useState(null)',
        score: 0.87,
        lineNumber: 15
      },
      {
        path: '/src/services/api.ts',
        snippet: 'export class ApiClient { private baseURL: string',
        score: 0.76,
        lineNumber: 3
      }
    ].filter(result => 
      result.path.toLowerCase().includes(query.toLowerCase()) ||
      result.snippet.toLowerCase().includes(query.toLowerCase())
    )

    return mockResults
  }

  return {
    indexStats,
    isIndexing,
    error,
    reindex,
    searchFiles,
  }
}