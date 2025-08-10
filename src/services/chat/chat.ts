import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IChatService, ChatContext, ChatTool } from './interfaces.js';
import { ChatMessage, ChatResponse } from '../../providers/llm/interfaces.js';
import { LLMProviderFactory } from '../../providers/llm/factory.js';
import { IContextBuilder, ContextResult, CodeSelection, OpenFile, RAGSnippet, Diagnostic } from '../context/interfaces.js';
import { ISettingsService } from '../storage/interfaces.js';
import { PromptPresetsService } from '../prompt-presets/prompt-presets.js';

@injectable()
export class ChatService implements IChatService {
  private messages: ChatMessage[] = [];
  private tools: Map<string, ChatTool> = new Map();
  private lastContextResult: ContextResult | null = null;
  
  constructor(
    @inject(TYPES.LLMProviderFactory) private providerFactory: LLMProviderFactory,
    @inject(TYPES.ContextBuilder) private contextBuilder: IContextBuilder,
    @inject(TYPES.SettingsService) private settingsService: ISettingsService
  ) {
    this.registerBuiltInTools();
  }

  async sendMessage(message: string, context?: ChatContext): Promise<ChatResponse> {
    const provider = await this.providerFactory.getProvider(context?.provider || 'anthropic');
    
    // Get prompt preset settings
    const promptPresetSettings = await this.settingsService.getPromptPresetSettings();
    const promptPresetsService = new PromptPresetsService();
    promptPresetsService.setActivePreset(promptPresetSettings.activePresetId);
    
    // Apply preset to message
    const enhancedMessage = promptPresetsService.applyPresetToPrompt(message);
    const presetSettings = promptPresetsService.getPresetSettings();
    
    // Build context using ContextBuilder
    const contextResult = await this.buildContext(context);
    this.lastContextResult = contextResult;
    
    const userMessage: ChatMessage = { role: 'user', content: message };
    this.messages.push(userMessage);
    
    // Use the built context as system message, combined with preset system prompt
    const allMessages = [
      { role: 'system' as const, content: contextResult.prompt },
      { role: 'user' as const, content: enhancedMessage }
    ];

    const tools = Array.from(this.tools.values());
    
    const response = await provider.chat(allMessages, {
      model: context?.model,
      temperature: presetSettings.temperature ?? context?.temperature,
      maxTokens: presetSettings.maxTokens ?? context?.maxTokens,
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
    const provider = await this.providerFactory.getProvider(context?.provider || 'anthropic');
    
    // Build context using ContextBuilder
    const contextResult = await this.buildContext(context);
    this.lastContextResult = contextResult;
    
    const userMessage: ChatMessage = { role: 'user', content: message };
    this.messages.push(userMessage);
    
    const allMessages = [
      { role: 'system' as const, content: contextResult.prompt },
      { role: 'user' as const, content: message }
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

  async buildContext(context?: ChatContext): Promise<ContextResult> {
    // Add recent chat turns to context
    const recentTurns = this.messages.slice(-6); // Last 6 messages
    for (const message of recentTurns) {
      this.contextBuilder.addChatTurn({
        id: `msg_${Date.now()}_${Math.random()}`,
        role: message.role as 'user' | 'assistant',
        content: message.content,
        timestamp: new Date(),
        toolCalls: message.toolCalls
      });
    }
    
    return this.contextBuilder.buildContext({
      maxTokens: context?.maxTokens || 8000,
      includeSelection: context?.includeSelection !== false,
      includeOpenFiles: context?.includeOpenFiles !== false,
      includeChatHistory: context?.includeChatHistory !== false,
      includeRAG: context?.includeRAG !== false,
      includeDiagnostics: context?.includeDiagnostics !== false,
      currentFile: context?.currentFile
    });
  }

  updateContextSources(sources: {
    selection?: CodeSelection;
    openFiles?: OpenFile[];
    ragSnippets?: RAGSnippet[];
    diagnostics?: Diagnostic[];
  }): void {
    // Clear existing sources to avoid duplication
    this.contextBuilder.clearSources();
    
    if (sources.selection) {
      this.contextBuilder.addSelection(sources.selection);
    }
    
    if (sources.openFiles) {
      sources.openFiles.forEach(file => this.contextBuilder.addOpenFile(file));
    }
    
    if (sources.ragSnippets) {
      sources.ragSnippets.forEach(snippet => this.contextBuilder.addRAGSnippet(snippet));
    }
    
    if (sources.diagnostics) {
      sources.diagnostics.forEach(diagnostic => this.contextBuilder.addDiagnostic(diagnostic));
    }
  }

  getLastContextResult(): ContextResult | null {
    return this.lastContextResult;
  }

  clearHistory(): void {
    this.messages = [];
    this.lastContextResult = null;
    this.contextBuilder.clearSources();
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