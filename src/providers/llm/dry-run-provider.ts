import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { ILLMProvider, ChatMessage, ChatOptions, ChatResponse, ChatChunk, Model } from './interfaces.js';
import { ISettingsService } from '../../services/storage/interfaces.js';

@injectable()
export class DryRunProvider implements ILLMProvider {
  public name = 'dry-run';
  private wrappedProvider: ILLMProvider | null = null;

  constructor(
    @inject(TYPES.SettingsService) private settingsService: ISettingsService
  ) {}

  setWrappedProvider(provider: ILLMProvider): void {
    this.wrappedProvider = provider;
  }

  async initialize(): Promise<void> {
    if (this.wrappedProvider) {
      await this.wrappedProvider.initialize();
    }
  }

  async chat(messages: ChatMessage[], options?: ChatOptions): Promise<ChatResponse> {
    const isDryRun = await this.settingsService.isDryRunMode();
    
    if (isDryRun) {
      return this.generateDryRunResponse(messages, options);
    }
    
    if (!this.wrappedProvider) {
      throw new Error('No provider configured');
    }
    
    return this.wrappedProvider.chat(messages, options);
  }

  async *stream(messages: ChatMessage[], options?: ChatOptions): AsyncGenerator<ChatChunk> {
    const isDryRun = await this.settingsService.isDryRunMode();
    
    if (isDryRun) {
      yield* this.generateDryRunStream(messages, options);
      return;
    }
    
    if (!this.wrappedProvider) {
      throw new Error('No provider configured');
    }
    
    yield* this.wrappedProvider.stream(messages, options);
  }

  async getModels(): Promise<Model[]> {
    if (this.wrappedProvider) {
      return this.wrappedProvider.getModels();
    }
    
    return [{
      id: 'dry-run-model',
      name: 'Dry Run Model',
      contextWindow: 100000,
      maxTokens: 4096,
      supportsFunctions: true,
      supportsVision: true
    }];
  }

  validateConfig(): boolean {
    if (this.wrappedProvider) {
      return this.wrappedProvider.validateConfig();
    }
    return true;
  }

  private generateDryRunResponse(messages: ChatMessage[], options?: ChatOptions): ChatResponse {
    const prompt = this.formatPrompt(messages, options);
    
    return {
      id: `dry-run-${Date.now()}`,
      model: options?.model || 'dry-run-model',
      content: `[DRY RUN MODE]\n\n` +
               `**Prompt Details:**\n` +
               `- Model: ${options?.model || 'default'}\n` +
               `- Temperature: ${options?.temperature || 0.7}\n` +
               `- Max Tokens: ${options?.maxTokens || 'default'}\n` +
               `- Messages: ${messages.length}\n` +
               `- Tools: ${options?.tools?.length || 0}\n\n` +
               `**Full Prompt:**\n\`\`\`\n${prompt}\n\`\`\`\n\n` +
               `**Estimated Cost:**\n` +
               `- Input tokens: ~${this.estimateTokens(prompt)}\n` +
               `- Max output tokens: ${options?.maxTokens || 4096}\n` +
               `- Estimated cost: $${this.estimateCost(prompt, options)}\n\n` +
               `*This is a dry run. No API call was made.*`,
      usage: {
        promptTokens: this.estimateTokens(prompt),
        completionTokens: 0,
        totalTokens: this.estimateTokens(prompt)
      }
    };
  }

  private async *generateDryRunStream(messages: ChatMessage[], options?: ChatOptions): AsyncGenerator<ChatChunk> {
    const response = this.generateDryRunResponse(messages, options);
    const chunks = response.content.split(' ');
    
    for (const chunk of chunks) {
      yield {
        id: response.id,
        delta: {
          content: chunk + ' '
        }
      };
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    
    yield {
      id: response.id,
      delta: {},
      finishReason: 'stop'
    };
  }

  private formatPrompt(messages: ChatMessage[], options?: ChatOptions): string {
    let prompt = '';
    
    for (const message of messages) {
      prompt += `[${message.role.toUpperCase()}]: ${message.content}\n`;
      
      if (message.toolCalls) {
        prompt += `Tool Calls: ${JSON.stringify(message.toolCalls, null, 2)}\n`;
      }
    }
    
    if (options?.tools) {
      prompt += `\nAvailable Tools:\n`;
      for (const tool of options.tools) {
        prompt += `- ${tool.function.name}: ${tool.function.description}\n`;
      }
    }
    
    return prompt;
  }

  private estimateTokens(text: string): number {
    // Rough estimation: ~4 characters per token
    return Math.ceil(text.length / 4);
  }

  private estimateCost(prompt: string, options?: ChatOptions): string {
    const inputTokens = this.estimateTokens(prompt);
    const outputTokens = options?.maxTokens || 4096;
    
    // Rough cost estimation based on typical pricing
    const model = options?.model || 'gpt-4';
    let inputCostPer1k = 0.03;
    let outputCostPer1k = 0.06;
    
    if (model.includes('gpt-3.5')) {
      inputCostPer1k = 0.0015;
      outputCostPer1k = 0.002;
    } else if (model.includes('claude')) {
      inputCostPer1k = 0.015;
      outputCostPer1k = 0.075;
    }
    
    const inputCost = (inputTokens / 1000) * inputCostPer1k;
    const outputCost = (outputTokens / 1000) * outputCostPer1k;
    
    return (inputCost + outputCost).toFixed(4);
  }
}