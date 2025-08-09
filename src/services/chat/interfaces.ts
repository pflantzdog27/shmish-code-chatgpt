import { ChatMessage, ChatResponse, Tool } from '../../providers/llm/interfaces.js';

export interface IChatService {
  sendMessage(message: string, context?: ChatContext): Promise<ChatResponse>;
  streamMessage(message: string, context?: ChatContext): AsyncGenerator<string>;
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