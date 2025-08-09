import Anthropic from '@anthropic-ai/sdk';
import { 
  LLMClient, 
  LLMConfig, 
  LLMRequest, 
  LLMResponse, 
  Message, 
  StreamChunk, 
  Tool, 
  ToolCall,
  Usage,
  UsageStats,
  LLMError,
  AuthenticationError,
  RateLimitError,
  ValidationError,
  LLMRequestSchema,
  MessageSchema,
} from '../types/index.js';
import { UsageMeter } from '../utils/usage-meter.js';

export class AnthropicClient implements LLMClient {
  readonly provider = 'anthropic' as const;
  readonly config: LLMConfig;
  
  private client: Anthropic;
  private usageMeter: UsageMeter;

  constructor(config: LLMConfig) {
    this.config = config;
    this.client = new Anthropic({
      apiKey: config.apiKey,
      baseURL: config.baseURL,
    });
    this.usageMeter = new UsageMeter();
  }

  async complete(request: LLMRequest): Promise<LLMResponse> {
    try {
      // Validate request
      const validatedRequest = LLMRequestSchema.parse(request);

      if (validatedRequest.stream) {
        throw new ValidationError('Use stream() method for streaming requests', 'anthropic');
      }

      const anthropicRequest = this.convertRequest(validatedRequest);
      const response = await this.client.messages.create(anthropicRequest);

      const llmResponse = this.convertResponse(response);
      this.usageMeter.recordUsage(llmResponse.usage);

      return llmResponse;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  async chat(messages: Message[], options: Partial<LLMRequest> = {}): Promise<LLMResponse> {
    // Validate messages
    const validatedMessages = messages.map(msg => MessageSchema.parse(msg));

    const request: LLMRequest = {
      messages: validatedMessages,
      model: options.model || this.config.model,
      maxTokens: options.maxTokens || this.config.maxTokens,
      temperature: options.temperature || this.config.temperature,
      tools: options.tools,
      stream: false,
    };

    return this.complete(request);
  }

  async toolCall(messages: Message[], tools: Tool[], options: Partial<LLMRequest> = {}): Promise<LLMResponse> {
    const request: LLMRequest = {
      messages,
      model: options.model || this.config.model,
      maxTokens: options.maxTokens || this.config.maxTokens,
      temperature: options.temperature || this.config.temperature,
      tools,
      stream: false,
    };

    return this.complete(request);
  }

  async *stream(request: LLMRequest): AsyncGenerator<StreamChunk, void, unknown> {
    try {
      // Validate request
      const validatedRequest = LLMRequestSchema.parse({
        ...request,
        stream: true,
      });

      const anthropicRequest = {
        ...this.convertRequest(validatedRequest),
        stream: true,
      };

      const stream = await this.client.messages.create(anthropicRequest) as unknown as AsyncIterable<any>;
      let totalUsage: Usage = {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      };

      let currentId = '';
      let contentBuffer = '';

      for await (const event of stream) {
        switch (event.type) {
          case 'message_start':
            currentId = event.message.id;
            if (event.message.usage) {
              totalUsage.promptTokens = event.message.usage.input_tokens;
            }
            break;

          case 'content_block_delta':
            if (event.delta.type === 'text_delta') {
              contentBuffer += event.delta.text;
              yield {
                id: currentId,
                delta: {
                  content: event.delta.text,
                },
              };
            }
            break;

          case 'message_delta':
            if (event.usage) {
              totalUsage.completionTokens = event.usage.output_tokens;
              totalUsage.totalTokens = totalUsage.promptTokens + totalUsage.completionTokens;
            }
            if (event.delta.stop_reason) {
              yield {
                id: currentId,
                delta: {},
                finishReason: this.mapStopReason(event.delta.stop_reason),
                usage: totalUsage,
              };
            }
            break;

          case 'message_stop':
            // Record final usage
            this.usageMeter.recordUsage(totalUsage);
            break;

          case 'error':
            throw new LLMError(event.error.message, 'STREAM_ERROR', undefined, 'anthropic');
        }
      }
    } catch (error) {
      throw this.handleError(error);
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await this.client.messages.create({
        model: this.config.model,
        max_tokens: 10,
        messages: [{ role: 'user', content: 'ping' }],
      });
      return !!response.id;
    } catch {
      return false;
    }
  }

  getUsageStats(): UsageStats {
    return this.usageMeter.getStats();
  }

  resetUsageStats(): void {
    this.usageMeter.reset();
  }

  private convertRequest(request: LLMRequest): any {
    const systemMessage = request.messages.find(m => m.role === 'system');
    const nonSystemMessages = request.messages.filter(m => m.role !== 'system');

    return {
      model: request.model || this.config.model,
      max_tokens: request.maxTokens || this.config.maxTokens,
      temperature: request.temperature || this.config.temperature,
      messages: nonSystemMessages.map(msg => this.convertMessage(msg)),
      system: systemMessage?.content,
      tools: request.tools ? request.tools.map(tool => this.convertTool(tool)) : undefined,
    };
  }

  private convertMessage(message: Message): any {
    const converted: any = {
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: message.content,
    };

    if (message.toolCalls) {
      converted.content = [
        ...(message.content ? [{ type: 'text', text: message.content }] : []),
        ...message.toolCalls.map(call => ({
          type: 'tool_use',
          id: call.id,
          name: call.function.name,
          input: JSON.parse(call.function.arguments),
        })),
      ];
    }

    return converted;
  }

  private convertTool(tool: Tool): any {
    return {
      name: tool.function.name,
      description: tool.function.description,
      input_schema: tool.function.parameters,
    };
  }

  private convertResponse(response: any): LLMResponse {
    const content = response.content
      .filter((c: any) => c.type === 'text')
      .map((c: any) => c.text)
      .join('');

    const toolCalls = response.content
      .filter((c: any) => c.type === 'tool_use')
      .map((c: any): ToolCall => ({
        id: c.id,
        type: 'function',
        function: {
          name: c.name,
          arguments: JSON.stringify(c.input),
        },
      }));

    const usage: Usage = {
      promptTokens: response.usage?.input_tokens || 0,
      completionTokens: response.usage?.output_tokens || 0,
      totalTokens: (response.usage?.input_tokens || 0) + (response.usage?.output_tokens || 0),
    };

    return {
      id: response.id,
      model: response.model,
      content,
      finishReason: this.mapStopReason(response.stop_reason),
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      usage,
      metadata: {
        stopSequence: response.stop_sequence,
        type: response.type,
      },
    };
  }

  private mapStopReason(stopReason?: string): LLMResponse['finishReason'] {
    switch (stopReason) {
      case 'end_turn':
      case 'stop_sequence':
        return 'stop';
      case 'max_tokens':
        return 'length';
      case 'tool_use':
        return 'tool_calls';
      default:
        return 'stop';
    }
  }

  private handleError(error: any): LLMError {
    if (error instanceof LLMError) {
      return error;
    }

    // Anthropic specific errors
    if (error.status) {
      switch (error.status) {
        case 401:
          return new AuthenticationError(error.message || 'Invalid API key', 'anthropic');
        case 429:
          return new RateLimitError(error.message || 'Rate limit exceeded', 'anthropic');
        case 400:
          return new ValidationError(error.message || 'Invalid request', 'anthropic');
        default:
          return new LLMError(
            error.message || 'Unknown error',
            'API_ERROR',
            error.status,
            'anthropic'
          );
      }
    }

    return new LLMError(error.message || 'Unknown error', 'UNKNOWN_ERROR', undefined, 'anthropic');
  }
}