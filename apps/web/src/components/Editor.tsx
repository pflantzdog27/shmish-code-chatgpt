'use client'

import { useState, useEffect } from 'react'
import { ArrowLeft, Save, Copy, FileText, Code2 } from 'lucide-react'
import clsx from 'clsx'

interface EditorProps {
  filePath: string | null
  onBack: () => void
}

const MOCK_FILES: Record<string, string> = {
  '/src/components/Button.tsx': `import React from 'react'
import clsx from 'clsx'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
}

export function Button({ 
  children, 
  variant = 'primary', 
  size = 'md', 
  loading = false,
  className,
  disabled,
  ...props 
}: ButtonProps) {
  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center rounded-md font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        {
          'bg-primary-600 text-white hover:bg-primary-700': variant === 'primary',
          'bg-gray-200 text-gray-900 hover:bg-gray-300': variant === 'secondary',
          'hover:bg-gray-100 text-gray-700': variant === 'ghost',
          'px-2 py-1 text-sm': size === 'sm',
          'px-4 py-2': size === 'md',
          'px-6 py-3 text-lg': size === 'lg',
          'opacity-50 cursor-not-allowed': disabled || loading,
        },
        className
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-transparent border-t-current" />
      )}
      {children}
    </button>
  )
}`,
  '/src/services/api.ts': `const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'

export class ApiClient {
  private baseURL: string
  private defaultHeaders: Record<string, string>

  constructor(baseURL = API_BASE_URL) {
    this.baseURL = baseURL
    this.defaultHeaders = {
      'Content-Type': 'application/json',
    }
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = \`\${this.baseURL}\${endpoint}\`
    
    const response = await fetch(url, {
      ...options,
      headers: {
        ...this.defaultHeaders,
        ...options.headers,
      },
    })

    if (!response.ok) {
      throw new Error(\`API request failed: \${response.status}\`)
    }

    return response.json()
  }

  async get<T>(endpoint: string, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, { method: 'GET', ...options })
  }

  async post<T>(endpoint: string, data?: any, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
      ...options,
    })
  }

  async put<T>(endpoint: string, data?: any, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
      ...options,
    })
  }

  async delete<T>(endpoint: string, options?: RequestInit): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE', ...options })
  }
}

export const apiClient = new ApiClient()`,
  '/package.json': `{
  "name": "shmish-code-workspace",
  "version": "1.0.0",
  "description": "AI-powered code assistant with Turborepo architecture",
  "private": true,
  "workspaces": [
    "apps/*",
    "packages/*"
  ],
  "engines": {
    "node": ">=18.0.0",
    "pnpm": ">=8.0.0"
  },
  "packageManager": "pnpm@8.15.0",
  "scripts": {
    "build": "turbo run build",
    "dev": "turbo run dev",
    "lint": "turbo run lint",
    "test": "turbo run test",
    "typecheck": "turbo run typecheck",
    "clean": "turbo run clean",
    "format": "prettier --write \\"**/*.{ts,tsx,js,jsx,json,md}\\"",
    "acceptance-suite": "node scripts/acceptance-suite.js"
  },
  "devDependencies": {
    "@turbo/gen": "^1.12.0",
    "turbo": "^1.12.0",
    "prettier": "^3.0.0",
    "typescript": "^5.3.0"
  }
}`
}

export function Editor({ filePath, onBack }: EditorProps) {
  const [content, setContent] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isDirty, setIsDirty] = useState(false)

  useEffect(() => {
    if (filePath) {
      loadFile(filePath)
    }
  }, [filePath])

  const loadFile = async (path: string) => {
    setIsLoading(true)
    
    // Simulate loading delay
    await new Promise(resolve => setTimeout(resolve, 200))
    
    const fileContent = MOCK_FILES[path] || `// File: ${path}
// This is a mock file for demonstration purposes

console.log('Hello from ${path}')

export default function ${path.split('/').pop()?.replace(/\.(ts|tsx|js|jsx)$/, '')}() {
  return {
    message: 'File loaded successfully',
    path: '${path}',
    timestamp: new Date().toISOString()
  }
}`

    setContent(fileContent)
    setIsDirty(false)
    setIsLoading(false)
  }

  const handleSave = async () => {
    if (!filePath) return
    
    // Simulate save operation
    await new Promise(resolve => setTimeout(resolve, 300))
    setIsDirty(false)
    
    // In a real app, this would make an API call to save the file
    console.log('Saved file:', filePath)
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(content)
    // In a real app, you'd show a toast notification
    console.log('Content copied to clipboard')
  }

  const getFileLanguage = (path: string) => {
    const ext = path.split('.').pop()
    switch (ext) {
      case 'ts':
      case 'tsx':
        return 'typescript'
      case 'js':
      case 'jsx':
        return 'javascript'
      case 'json':
        return 'json'
      case 'md':
        return 'markdown'
      default:
        return 'text'
    }
  }

  const getLineCount = () => content.split('\n').length

  if (!filePath) {
    return (
      <div className="h-full flex items-center justify-center text-gray-500">
        <div className="text-center">
          <FileText className="w-12 h-12 mx-auto mb-4 text-gray-300" />
          <p className="text-lg font-medium">No file selected</p>
          <p className="text-sm">Choose a file from the explorer to start editing</p>
        </div>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-gray-200 bg-white">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            title="Back to explorer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          
          <Code2 className="w-5 h-5 text-gray-600" />
          
          <div className="flex-1">
            <h2 className="font-semibold text-gray-900 truncate">
              {filePath.split('/').pop()}
            </h2>
            <p className="text-xs text-gray-500 truncate">{filePath}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="btn-ghost px-3 py-1.5 text-sm"
              title="Copy to clipboard"
            >
              <Copy className="w-4 h-4 mr-1" />
              Copy
            </button>
            
            <button
              onClick={handleSave}
              disabled={!isDirty || isLoading}
              className={clsx(
                'btn text-sm px-3 py-1.5',
                isDirty 
                  ? 'btn-primary' 
                  : 'btn-secondary opacity-50 cursor-not-allowed'
              )}
            >
              <Save className="w-4 h-4 mr-1" />
              {isDirty ? 'Save' : 'Saved'}
            </button>
          </div>
        </div>
      </div>

      {/* Editor */}
      <div className="flex-1 flex">
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
          </div>
        ) : (
          <div className="flex-1 flex">
            {/* Line numbers */}
            <div className="w-16 bg-gray-50 border-r border-gray-200 py-4 px-2 text-right">
              <div className="text-xs text-gray-400 font-mono leading-6">
                {Array.from({ length: getLineCount() }, (_, i) => (
                  <div key={i + 1} className="h-6">
                    {i + 1}
                  </div>
                ))}
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 relative">
              <textarea
                value={content}
                onChange={(e) => {
                  setContent(e.target.value)
                  setIsDirty(true)
                }}
                className="w-full h-full p-4 font-mono text-sm leading-6 resize-none border-none outline-none focus:ring-0 bg-white"
                style={{ tabSize: 2 }}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-2 border-t border-gray-200 bg-gray-50">
        <div className="flex items-center justify-between text-xs text-gray-500">
          <div className="flex items-center gap-4">
            <span>Language: {getFileLanguage(filePath)}</span>
            <span>Lines: {getLineCount()}</span>
            <span>Characters: {content.length.toLocaleString()}</span>
          </div>
          
          <div className="flex items-center gap-4">
            {isDirty && (
              <span className="text-orange-600 font-medium">● Unsaved changes</span>
            )}
            <span>Ready</span>
          </div>
        </div>
      </div>
    </div>
  )
}