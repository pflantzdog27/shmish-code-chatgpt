'use client'

import { useState, useEffect } from 'react'
import { File, Folder, FolderOpen, Search, RefreshCw } from 'lucide-react'
import { useIndexer } from '@/hooks/useIndexer'
import clsx from 'clsx'

interface ExplorerProps {
  onFileSelect: (filePath: string) => void
}

interface FileNode {
  name: string
  path: string
  type: 'file' | 'directory'
  children?: FileNode[]
  isOpen?: boolean
}

export function Explorer({ onFileSelect }: ExplorerProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [fileTree, setFileTree] = useState<FileNode[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const { indexStats, reindex, isIndexing } = useIndexer()

  useEffect(() => {
    // Load mock file tree
    loadFileTree()
  }, [])

  const loadFileTree = async () => {
    setIsLoading(true)
    
    // Simulate API call with mock data
    await new Promise(resolve => setTimeout(resolve, 500))
    
    const mockTree: FileNode[] = [
      {
        name: 'src',
        path: '/src',
        type: 'directory',
        isOpen: true,
        children: [
          {
            name: 'components',
            path: '/src/components',
            type: 'directory',
            isOpen: false,
            children: [
              { name: 'Button.tsx', path: '/src/components/Button.tsx', type: 'file' },
              { name: 'Modal.tsx', path: '/src/components/Modal.tsx', type: 'file' },
              { name: 'Input.tsx', path: '/src/components/Input.tsx', type: 'file' },
            ]
          },
          {
            name: 'services',
            path: '/src/services',
            type: 'directory',
            isOpen: false,
            children: [
              { name: 'api.ts', path: '/src/services/api.ts', type: 'file' },
              { name: 'auth.ts', path: '/src/services/auth.ts', type: 'file' },
              { name: 'storage.ts', path: '/src/services/storage.ts', type: 'file' },
            ]
          },
          {
            name: 'hooks',
            path: '/src/hooks',
            type: 'directory',
            isOpen: false,
            children: [
              { name: 'useAuth.ts', path: '/src/hooks/useAuth.ts', type: 'file' },
              { name: 'useLocalStorage.ts', path: '/src/hooks/useLocalStorage.ts', type: 'file' },
            ]
          },
          { name: 'App.tsx', path: '/src/App.tsx', type: 'file' },
          { name: 'index.tsx', path: '/src/index.tsx', type: 'file' },
        ]
      },
      {
        name: 'packages',
        path: '/packages',
        type: 'directory',
        isOpen: false,
        children: [
          {
            name: 'ui',
            path: '/packages/ui',
            type: 'directory',
            isOpen: false,
            children: [
              { name: 'Button.tsx', path: '/packages/ui/Button.tsx', type: 'file' },
              { name: 'Card.tsx', path: '/packages/ui/Card.tsx', type: 'file' },
            ]
          },
          {
            name: 'core',
            path: '/packages/core',
            type: 'directory',
            isOpen: false,
            children: [
              { name: 'types.ts', path: '/packages/core/types.ts', type: 'file' },
              { name: 'utils.ts', path: '/packages/core/utils.ts', type: 'file' },
            ]
          },
        ]
      },
      { name: 'package.json', path: '/package.json', type: 'file' },
      { name: 'README.md', path: '/README.md', type: 'file' },
      { name: 'tsconfig.json', path: '/tsconfig.json', type: 'file' },
    ]
    
    setFileTree(mockTree)
    setIsLoading(false)
  }

  const toggleDirectory = (path: string) => {
    const updateTree = (nodes: FileNode[]): FileNode[] => {
      return nodes.map(node => {
        if (node.path === path && node.type === 'directory') {
          return { ...node, isOpen: !node.isOpen }
        }
        if (node.children) {
          return { ...node, children: updateTree(node.children) }
        }
        return node
      })
    }
    setFileTree(updateTree(fileTree))
  }

  const renderFileNode = (node: FileNode, depth: number = 0) => {
    const Icon = node.type === 'directory' 
      ? node.isOpen ? FolderOpen : Folder 
      : File

    const isMatch = searchQuery && node.name.toLowerCase().includes(searchQuery.toLowerCase())

    return (
      <div key={node.path}>
        <div
          className={clsx(
            'flex items-center gap-2 px-2 py-1 rounded cursor-pointer transition-colors',
            'hover:bg-gray-100',
            isMatch && 'bg-yellow-50 border border-yellow-200'
          )}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
          onClick={() => {
            if (node.type === 'directory') {
              toggleDirectory(node.path)
            } else {
              onFileSelect(node.path)
            }
          }}
        >
          <Icon className={clsx(
            'w-4 h-4 flex-shrink-0',
            node.type === 'directory' ? 'text-blue-500' : 'text-gray-500'
          )} />
          <span className={clsx(
            'text-sm truncate',
            isMatch && 'font-medium text-yellow-800'
          )}>
            {node.name}
          </span>
        </div>
        
        {node.type === 'directory' && node.isOpen && node.children && (
          <div>
            {node.children.map(child => renderFileNode(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  const filteredTree = searchQuery
    ? fileTree.filter(node => 
        node.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (node.children && node.children.some(child => 
          child.name.toLowerCase().includes(searchQuery.toLowerCase())
        ))
      )
    : fileTree

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center gap-2 mb-3">
          <Folder className="w-5 h-5 text-gray-600" />
          <h2 className="font-semibold text-gray-900">Explorer</h2>
          <button
            onClick={reindex}
            disabled={isIndexing}
            className={clsx(
              'ml-auto p-1.5 rounded text-gray-500 hover:bg-gray-100 transition-colors',
              isIndexing && 'animate-spin'
            )}
            title="Reindex files"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search files..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input pl-10 text-sm"
          />
        </div>

        {/* Index Stats */}
        {indexStats && (
          <div className="mt-3 p-2 bg-gray-50 rounded-lg">
            <div className="text-xs text-gray-600">
              <div className="flex justify-between">
                <span>Files indexed:</span>
                <span className="font-medium">{indexStats.filesIndexed.toLocaleString()}</span>
              </div>
              <div className="flex justify-between mt-1">
                <span>Code chunks:</span>
                <span className="font-medium">{indexStats.chunksCreated.toLocaleString()}</span>
              </div>
              <div className="flex justify-between mt-1">
                <span>Last updated:</span>
                <span className="font-medium">{indexStats.lastUpdated}</span>
              </div>
            </div>
            {isIndexing && (
              <div className="mt-2">
                <div className="w-full bg-gray-200 rounded-full h-1">
                  <div className="bg-primary-500 h-1 rounded-full animate-pulse" style={{ width: '60%' }} />
                </div>
                <p className="text-xs text-gray-500 mt-1">Indexing files...</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* File Tree */}
      <div className="flex-1 overflow-auto scrollbar-thin p-2">
        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
          </div>
        ) : (
          <div className="space-y-1">
            {filteredTree.map(node => renderFileNode(node))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-gray-200 text-xs text-gray-500">
        <div className="flex justify-between">
          <span>{fileTree.length} items</span>
          <span>{searchQuery ? `Filtering: "${searchQuery}"` : 'All files'}</span>
        </div>
      </div>
    </div>
  )
}