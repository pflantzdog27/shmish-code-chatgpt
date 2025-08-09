import { z } from 'zod';

// Base configuration schema
export const LLMConfigSchema = z.object({
  model: z.string(),
  apiKey: z.string(),
  baseURL: z.string().url().optional(),
  maxTokens: z.number().int().positive().default(4096),
  temperature: z.number().min(0).max(2).default(0.7),
});

export type LLMConfig = z.infer<typeof LLMConfigSchema>;

// Message types
export const MessageRoleSchema = z.enum(['system', 'user', 'assistant', 'tool']);
export type MessageRole = z.infer<typeof MessageRoleSchema>;

export const ToolCallSchema = z.object({
  id: z.string(),
  type: z.literal('function'),
  function: z.object({
    name: z.string(),
    arguments: z.string(), // JSON string
  }),
});

export type ToolCall = z.infer<typeof ToolCallSchema>;

export const MessageSchema = z.object({
  role: MessageRoleSchema,
  content: z.string(),
  name: z.string().optional(),
  toolCalls: z.array(ToolCallSchema).optional(),
  toolCallId: z.string().optional(),
});

export type Message = z.infer<typeof MessageSchema>;

// Tool definition
export const ToolFunctionParameterSchema = z.object({
  type: z.string(),
  properties: z.record(z.any()),
  required: z.array(z.string()).optional(),
});

export const ToolFunctionSchema = z.object({
  name: z.string(),
  description: z.string(),
  parameters: ToolFunctionParameterSchema,
});

export const ToolSchema = z.object({
  type: z.literal('function'),
  function: ToolFunctionSchema,
});

export type Tool = z.infer<typeof ToolSchema>;

// Request/Response types
export const LLMRequestSchema = z.object({
  messages: z.array(MessageSchema),
  model: z.string().optional(),
  maxTokens: z.number().int().positive().optional(),
  temperature: z.number().min(0).max(2).optional(),
  tools: z.array(ToolSchema).optional(),
  stream: z.boolean().default(false),
});

export type LLMRequest = z.infer<typeof LLMRequestSchema>;

export const UsageSchema = z.object({
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
});

export type Usage = z.infer<typeof UsageSchema>;

export const LLMResponseSchema = z.object({
  id: z.string(),
  model: z.string(),
  content: z.string(),
  finishReason: z.enum(['stop', 'length', 'tool_calls', 'content_filter']).optional(),
  toolCalls: z.array(ToolCallSchema).optional(),
  usage: UsageSchema,
  metadata: z.record(z.any()).optional(),
});

export type LLMResponse = z.infer<typeof LLMResponseSchema>;

// Streaming types
export const StreamChunkSchema = z.object({
  id: z.string(),
  delta: z.object({
    content: z.string().optional(),
    toolCalls: z.array(ToolCallSchema).optional(),
  }),
  finishReason: z.enum(['stop', 'length', 'tool_calls', 'content_filter']).optional(),
  usage: UsageSchema.optional(),
});

export type StreamChunk = z.infer<typeof StreamChunkSchema>;

// Usage metering types
export const UsageStatsSchema = z.object({
  requestCount: z.number().int().nonnegative(),
  totalPromptTokens: z.number().int().nonnegative(),
  totalCompletionTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
  sessionStart: z.date(),
  lastRequest: z.date(),
});

export type UsageStats = z.infer<typeof UsageStatsSchema>;

// Provider types
export type ProviderType = 'anthropic' | 'openai';

// LLM Client interface
export interface LLMClient {
  readonly provider: ProviderType;
  readonly config: LLMConfig;

  // Core methods
  complete(request: LLMRequest): Promise<LLMResponse>;
  chat(messages: Message[], options?: Partial<LLMRequest>): Promise<LLMResponse>;
  toolCall(messages: Message[], tools: Tool[], options?: Partial<LLMRequest>): Promise<LLMResponse>;
  stream(request: LLMRequest): AsyncGenerator<StreamChunk, void, unknown>;

  // Usage metering
  getUsageStats(): UsageStats;
  resetUsageStats(): void;

  // Health check
  healthCheck(): Promise<boolean>;
}

// Server-sent events types
export interface SSEOptions {
  retry?: number;
  headers?: Record<string, string>;
}

export interface SSEData {
  event?: string | undefined;
  data: string;
  id?: string | undefined;
  retry?: number | undefined;
}

// Error types
export class LLMError extends Error {
  constructor(
    message: string,
    public code: string,
    public status?: number,
    public provider?: ProviderType
  ) {
    super(message);
    this.name = 'LLMError';
  }
}

export class ValidationError extends LLMError {
  constructor(message: string, provider?: ProviderType) {
    super(message, 'VALIDATION_ERROR', 400, provider);
    this.name = 'ValidationError';
  }
}

export class RateLimitError extends LLMError {
  constructor(message: string, provider?: ProviderType) {
    super(message, 'RATE_LIMIT_ERROR', 429, provider);
    this.name = 'RateLimitError';
  }
}

export class AuthenticationError extends LLMError {
  constructor(message: string, provider?: ProviderType) {
    super(message, 'AUTH_ERROR', 401, provider);
    this.name = 'AuthenticationError';
  }
}