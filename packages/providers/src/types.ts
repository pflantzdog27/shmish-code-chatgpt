export interface Message {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  metadata?: Record<string, any>
}

export interface StreamChunk {
  type: 'content' | 'tokens' | 'done' | 'error'
  content?: string
  tokens?: TokenUsage
  error?: string
  timestamp: Date
}

export interface TokenUsage {
  input: number
  output: number
  total: number
  cost?: {
    input: number
    output: number
    total: number
  }
}

export interface ChatRequest {
  messages: Message[]
  model?: string
  temperature?: number
  maxTokens?: number
  stream?: boolean
  systemPrompt?: string
}

export interface ChatResponse {
  message: Message
  usage: TokenUsage
  model: string
  timestamp: Date
}

export interface StreamResponse {
  stream: ReadableStream<StreamChunk>
  controller: ReadableStreamDefaultController<StreamChunk>
}

export interface ProviderConfig {
  apiKey: string
  baseURL?: string
  organization?: string
  model?: string
  temperature?: number
  maxTokens?: number
}

export interface Provider {
  name: string
  models: string[]
  chat(request: ChatRequest): Promise<ChatResponse>
  stream(request: ChatRequest): Promise<StreamResponse>
  estimateTokens(text: string): number
  calculateCost(usage: TokenUsage, model: string): { input: number; output: number; total: number }
}

export type ProviderType = 'anthropic' | 'openai' | 'mock'