import { injectable } from 'inversify';
import Anthropic from '@anthropic-ai/sdk';
import { ILLMProvider, ChatMessage, ChatOptions, ChatResponse, ChatChunk, Model } from './interfaces.js';

@injectable()
export class AnthropicProvider implements ILLMProvider {
  public name = 'anthropic';
  private client: Anthropic | null = null;

  async initialize(): Promise<void> {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY not found in environment variables');
    }
    
    this.client = new Anthropic({ apiKey });
  }

  validateConfig(): boolean {
    return !!process.env.ANTHROPIC_API_KEY;
  }

  async chat(messages: ChatMessage[], options?: ChatOptions): Promise<ChatResponse> {
    if (!this.client) {
      await this.initialize();
    }

    const anthropicMessages = this.convertMessages(messages);
    const systemMessage = messages.find(m => m.role === 'system')?.content;

    const response = await this.client!.messages.create({
      model: options?.model || 'claude-3-5-sonnet-20241022',
      messages: anthropicMessages,
      system: systemMessage,
      max_tokens: options?.maxTokens || 4096,
      temperature: options?.temperature || 0.7,
      top_p: options?.topP || 1,
      tools: options?.tools ? this.convertTools(options.tools) : undefined,
    });

    return this.formatResponse(response);
  }

  async *stream(messages: ChatMessage[], options?: ChatOptions): AsyncGenerator<ChatChunk> {
    if (!this.client) {
      await this.initialize();
    }

    const anthropicMessages = this.convertMessages(messages);
    const systemMessage = messages.find(m => m.role === 'system')?.content;

    const stream = await this.client!.messages.create({
      model: options?.model || 'claude-3-5-sonnet-20241022',
      messages: anthropicMessages,
      system: systemMessage,
      max_tokens: options?.maxTokens || 4096,
      temperature: options?.temperature || 0.7,
      stream: true,
      tools: options?.tools ? this.convertTools(options.tools) : undefined,
    });

    for await (const chunk of stream) {
      if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
        yield {
          id: 'stream',
          delta: { content: chunk.delta.text },
        };
      }
    }
  }

  async getModels(): Promise<Model[]> {
    return [
      {
        id: 'claude-3-5-sonnet-20241022',
        name: 'Claude 3.5 Sonnet',
        contextWindow: 200000,
        maxTokens: 8192,
        supportsFunctions: true,
        supportsVision: true,
      },
      {
        id: 'claude-3-5-haiku-20241022',
        name: 'Claude 3.5 Haiku',
        contextWindow: 200000,
        maxTokens: 8192,
        supportsFunctions: true,
        supportsVision: true,
      },
      {
        id: 'claude-3-opus-20240229',
        name: 'Claude 3 Opus',
        contextWindow: 200000,
        maxTokens: 4096,
        supportsFunctions: true,
        supportsVision: true,
      },
    ];
  }

  private convertMessages(messages: ChatMessage[]): any[] {
    return messages
      .filter(m => m.role !== 'system')
      .map(msg => ({
        role: msg.role === 'assistant' ? 'assistant' : 'user',
        content: msg.content,
      }));
  }

  private convertTools(tools: any[]): any[] {
    return tools.map(tool => ({
      name: tool.function.name,
      description: tool.function.description,
      input_schema: tool.function.parameters,
    }));
  }

  private formatResponse(response: any): ChatResponse {
    const content = response.content
      .filter((c: any) => c.type === 'text')
      .map((c: any) => c.text)
      .join('');

    const toolCalls = response.content
      .filter((c: any) => c.type === 'tool_use')
      .map((c: any) => ({
        id: c.id,
        type: 'function' as const,
        function: {
          name: c.name,
          arguments: JSON.stringify(c.input),
        },
      }));

    return {
      id: response.id,
      model: response.model,
      content,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      usage: response.usage ? {
        promptTokens: response.usage.input_tokens,
        completionTokens: response.usage.output_tokens,
        totalTokens: response.usage.input_tokens + response.usage.output_tokens,
      } : undefined,
    };
  }
}