import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IChatService, ChatContext, ChatTool } from './interfaces.js';
import { ChatMessage, ChatResponse } from '../../providers/llm/interfaces.js';
import { LLMProviderFactory } from '../../providers/llm/factory.js';

@injectable()
export class ChatService implements IChatService {
  private messages: ChatMessage[] = [];
  private tools: Map<string, ChatTool> = new Map();
  
  constructor(
    @inject(TYPES.LLMProviderFactory) private providerFactory: LLMProviderFactory
  ) {
    this.registerBuiltInTools();
  }

  async sendMessage(message: string, context?: ChatContext): Promise<ChatResponse> {
    const provider = this.providerFactory.getProvider(context?.provider || 'anthropic');
    
    const systemMessage = this.buildSystemMessage(context);
    const userMessage: ChatMessage = { role: 'user', content: message };
    
    this.messages.push(userMessage);
    
    const allMessages = [
      { role: 'system' as const, content: systemMessage },
      ...this.messages
    ];

    const tools = Array.from(this.tools.values());
    
    const response = await provider.chat(allMessages, {
      model: context?.model,
      tools: tools.length > 0 ? tools : undefined,
    });

    if (response.toolCalls && response.toolCalls.length > 0) {
      const assistantMessage: ChatMessage = {
        role: 'assistant',
        content: response.content,
        toolCalls: response.toolCalls,
      };
      this.messages.push(assistantMessage);

      for (const toolCall of response.toolCalls) {
        const result = await this.executeTool(
          toolCall.function.name,
          JSON.parse(toolCall.function.arguments)
        );
        
        const toolMessage: ChatMessage = {
          role: 'tool',
          content: JSON.stringify(result),
          toolCallId: toolCall.id,
        };
        this.messages.push(toolMessage);
      }

      return this.sendMessage('', context);
    }

    const assistantMessage: ChatMessage = {
      role: 'assistant',
      content: response.content,
    };
    this.messages.push(assistantMessage);

    return response;
  }

  async *streamMessage(message: string, context?: ChatContext): AsyncGenerator<string> {
    const provider = this.providerFactory.getProvider(context?.provider || 'anthropic');
    
    const systemMessage = this.buildSystemMessage(context);
    const userMessage: ChatMessage = { role: 'user', content: message };
    
    this.messages.push(userMessage);
    
    const allMessages = [
      { role: 'system' as const, content: systemMessage },
      ...this.messages
    ];

    const stream = provider.stream(allMessages, {
      model: context?.model,
      tools: Array.from(this.tools.values()),
    });

    let fullContent = '';
    for await (const chunk of stream) {
      if (chunk.delta.content) {
        fullContent += chunk.delta.content;
        yield chunk.delta.content;
      }
    }

    const assistantMessage: ChatMessage = {
      role: 'assistant',
      content: fullContent,
    };
    this.messages.push(assistantMessage);
  }

  registerTool(tool: ChatTool): void {
    this.tools.set(tool.function.name, tool);
  }

  async executeTool(name: string, args: any): Promise<any> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Tool ${name} not found`);
    }
    return tool.execute(args);
  }

  getHistory(): ChatMessage[] {
    return [...this.messages];
  }

  clearHistory(): void {
    this.messages = [];
  }

  private buildSystemMessage(context?: ChatContext): string {
    let message = 'You are a helpful coding assistant with access to tools for editing code, running commands, and managing files.';
    
    if (context?.currentFile) {
      message += `\nCurrent file: ${context.currentFile}`;
    }
    
    if (context?.selection) {
      message += `\nSelected text (lines ${context.selection.start.line}-${context.selection.end.line}):\n${context.selection.text}`;
    }
    
    return message;
  }

  private registerBuiltInTools(): void {
    this.registerTool({
      type: 'function',
      function: {
        name: 'read_file',
        description: 'Read the contents of a file',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Path to the file' }
          },
          required: ['path']
        }
      },
      execute: async (args) => {
        const fs = await import('fs/promises');
        return fs.readFile(args.path, 'utf-8');
      }
    });

    this.registerTool({
      type: 'function',
      function: {
        name: 'write_file',
        description: 'Write content to a file',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Path to the file' },
            content: { type: 'string', description: 'Content to write' }
          },
          required: ['path', 'content']
        }
      },
      execute: async (args) => {
        const fs = await import('fs/promises');
        await fs.writeFile(args.path, args.content, 'utf-8');
        return { success: true };
      }
    });

    this.registerTool({
      type: 'function',
      function: {
        name: 'run_command',
        description: 'Execute a shell command',
        parameters: {
          type: 'object',
          properties: {
            command: { type: 'string', description: 'Command to execute' }
          },
          required: ['command']
        }
      },
      execute: async (args) => {
        const { exec } = await import('child_process');
        const { promisify } = await import('util');
        const execAsync = promisify(exec);
        const result = await execAsync(args.command);
        return { stdout: result.stdout, stderr: result.stderr };
      }
    });
  }
}