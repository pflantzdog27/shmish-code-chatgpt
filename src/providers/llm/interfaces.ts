export interface ILLMProvider {
  name: string;
  initialize(): Promise<void>;
  chat(messages: ChatMessage[], options?: ChatOptions): Promise<ChatResponse>;
  stream(messages: ChatMessage[], options?: ChatOptions): AsyncGenerator<ChatChunk>;
  getModels(): Promise<Model[]>;
  validateConfig(): boolean;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  tools?: Tool[];
  stream?: boolean;
}

export interface Tool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, any>;
  };
}

export interface ChatResponse {
  id: string;
  model: string;
  content: string;
  toolCalls?: ToolCall[];
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface ChatChunk {
  id: string;
  delta: {
    content?: string;
    toolCalls?: ToolCall[];
  };
  finishReason?: string;
}

export interface Model {
  id: string;
  name: string;
  contextWindow: number;
  maxTokens: number;
  supportsFunctions: boolean;
  supportsVision: boolean;
}

export type LLMProviderType = 'anthropic' | 'openai';