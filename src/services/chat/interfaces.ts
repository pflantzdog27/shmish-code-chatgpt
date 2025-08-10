import { ChatMessage, ChatResponse, Tool } from '../../providers/llm/interfaces.js';
import { ContextResult, CodeSelection, OpenFile, RAGSnippet, Diagnostic } from '../context/interfaces.js';

export interface IChatService {
  sendMessage(message: string, context?: ChatContext): Promise<ChatResponse>;
  streamMessage(message: string, context?: ChatContext): AsyncGenerator<string>;
  buildContext(context?: ChatContext): Promise<ContextResult>;
  updateContextSources(sources: {
    selection?: CodeSelection;
    openFiles?: OpenFile[];
    ragSnippets?: RAGSnippet[];
    diagnostics?: Diagnostic[];
  }): void;
  getLastContextResult(): ContextResult | null;
  registerTool(tool: ChatTool): void;
  executeTool(name: string, args: any): Promise<any>;
  getHistory(): ChatMessage[];
  clearHistory(): void;
}

export interface ChatContext {
  files?: string[];
  currentFile?: string;
  selection?: TextSelection;
  provider?: 'anthropic' | 'openai';
  model?: string;
  maxTokens?: number;
  includeSelection?: boolean;
  includeOpenFiles?: boolean;
  includeChatHistory?: boolean;
  includeRAG?: boolean;
  includeDiagnostics?: boolean;
}

export interface TextSelection {
  start: { line: number; column: number };
  end: { line: number; column: number };
  text: string;
}

export interface ChatTool extends Tool {
  execute: (args: any) => Promise<any>;
}

export interface ChatSession {
  id: string;
  messages: ChatMessage[];
  context: ChatContext;
  createdAt: Date;
  updatedAt: Date;
}