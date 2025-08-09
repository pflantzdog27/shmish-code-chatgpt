import { injectable } from 'inversify';
import OpenAI from 'openai';
import { ILLMProvider, ChatMessage, ChatOptions, ChatResponse, ChatChunk, Model } from './interfaces.js';

@injectable()
export class OpenAIProvider implements ILLMProvider {
  public name = 'openai';
  private client: OpenAI | null = null;

  async initialize(): Promise<void> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY not found in environment variables');
    }
    
    this.client = new OpenAI({ apiKey });
  }

  validateConfig(): boolean {
    return !!process.env.OPENAI_API_KEY;
  }

  async chat(messages: ChatMessage[], options?: ChatOptions): Promise<ChatResponse> {
    if (!this.client) {
      await this.initialize();
    }

    const response = await this.client!.chat.completions.create({
      model: options?.model || 'gpt-4-turbo-preview',
      messages: this.convertMessages(messages),
      temperature: options?.temperature || 0.7,
      max_tokens: options?.maxTokens || 4096,
      top_p: options?.topP || 1,
      tools: options?.tools,
      stream: false,
    });

    return this.formatResponse(response);
  }

  async *stream(messages: ChatMessage[], options?: ChatOptions): AsyncGenerator<ChatChunk> {
    if (!this.client) {
      await this.initialize();
    }

    const stream = await this.client!.chat.completions.create({
      model: options?.model || 'gpt-4-turbo-preview',
      messages: this.convertMessages(messages),
      temperature: options?.temperature || 0.7,
      max_tokens: options?.maxTokens || 4096,
      tools: options?.tools,
      stream: true,
    });

    for await (const chunk of stream) {
      if (chunk.choices[0]?.delta?.content) {
        yield {
          id: chunk.id,
          delta: { content: chunk.choices[0].delta.content },
          finishReason: chunk.choices[0].finish_reason || undefined,
        };
      }
    }
  }

  async getModels(): Promise<Model[]> {
    return [
      {
        id: 'gpt-4-turbo-preview',
        name: 'GPT-4 Turbo',
        contextWindow: 128000,
        maxTokens: 4096,
        supportsFunctions: true,
        supportsVision: true,
      },
      {
        id: 'gpt-4',
        name: 'GPT-4',
        contextWindow: 8192,
        maxTokens: 4096,
        supportsFunctions: true,
        supportsVision: false,
      },
      {
        id: 'gpt-3.5-turbo',
        name: 'GPT-3.5 Turbo',
        contextWindow: 16385,
        maxTokens: 4096,
        supportsFunctions: true,
        supportsVision: false,
      },
    ];
  }

  private convertMessages(messages: ChatMessage[]): any[] {
    return messages.map(msg => ({
      role: msg.role,
      content: msg.content,
      tool_calls: msg.toolCalls,
      tool_call_id: msg.toolCallId,
    }));
  }

  private formatResponse(response: any): ChatResponse {
    const choice = response.choices[0];
    
    return {
      id: response.id,
      model: response.model,
      content: choice.message.content || '',
      toolCalls: choice.message.tool_calls,
      usage: response.usage ? {
        promptTokens: response.usage.prompt_tokens,
        completionTokens: response.usage.completion_tokens,
        totalTokens: response.usage.total_tokens,
      } : undefined,
    };
  }
}