import { z } from 'zod'

export const ConfigSchema = z.object({
  apiKeys: z.object({
    anthropic: z.string().optional(),
    openai: z.string().optional(),
  }),
  providers: z.object({
    default: z.enum(['anthropic', 'openai', 'mock']),
    anthropic: z.object({
      model: z.string().default('claude-3-5-sonnet-20241022'),
      temperature: z.number().min(0).max(2).default(0.7),
      maxTokens: z.number().positive().default(2000),
    }).optional(),
    openai: z.object({
      model: z.string().default('gpt-4-turbo-preview'),
      temperature: z.number().min(0).max(2).default(0.7),
      maxTokens: z.number().positive().default(2000),
    }).optional(),
  }),
  indexer: z.object({
    enabled: z.boolean().default(true),
    chunkSize: z.number().positive().default(1000),
    chunkOverlap: z.number().min(0).default(100),
    maxFileSize: z.number().positive().default(1024 * 1024), // 1MB
    excludePatterns: z.array(z.string()).default([
      'node_modules/**',
      '.git/**',
      'dist/**',
      'build/**',
      '.next/**',
      '.turbo/**'
    ]),
  }),
  ui: z.object({
    theme: z.enum(['light', 'dark', 'system']).default('system'),
    showTokenCounts: z.boolean().default(true),
    autoSave: z.boolean().default(true),
  }),
})

export type Config = z.infer<typeof ConfigSchema>

export interface AppState {
  currentView: 'explorer' | 'editor' | 'chat'
  selectedFile: string | null
  isLoading: boolean
  config: Config
}