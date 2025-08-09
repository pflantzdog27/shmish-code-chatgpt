import OpenAI from 'openai';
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

export class OpenAIClient implements LLMClient {
  readonly provider = 'openai' as const;
  readonly config: LLMConfig;
  
  private client: OpenAI;
  private usageMeter: UsageMeter;

  constructor(config: LLMConfig) {
    this.config = config;
    this.client = new OpenAI({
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
        throw new ValidationError('Use stream() method for streaming requests', 'openai');
      }

      const openaiRequest = this.convertRequest(validatedRequest);
      const response = await this.client.chat.completions.create(openaiRequest);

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

      const openaiRequest = {
        ...this.convertRequest(validatedRequest),
        stream: true,
      };

      const stream = await this.client.chat.completions.create(openaiRequest) as unknown as AsyncIterable<any>;
      let totalUsage: Usage = {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      };

      let currentId = '';
      let currentToolCalls: ToolCall[] = [];

      for await (const chunk of stream) {
        const choice = chunk.choices[0];
        if (!choice) continue;

        currentId = chunk.id;

        // Handle content delta
        if (choice.delta.content) {
          yield {
            id: currentId,
            delta: {
              content: choice.delta.content,
            },
          };
        }

        // Handle tool calls
        if (choice.delta.tool_calls) {
          for (const toolCallDelta of choice.delta.tool_calls) {
            const index = toolCallDelta.index || 0;
            
            // Initialize tool call if it doesn't exist
            if (!currentToolCalls[index]) {
              currentToolCalls[index] = {
                id: toolCallDelta.id || '',
                type: 'function',
                function: {
                  name: '',
                  arguments: '',
                },
              };
            }

            // Update tool call
            if (toolCallDelta.id) {
              currentToolCalls[index].id = toolCallDelta.id;
            }
            if (toolCallDelta.function?.name) {
              currentToolCalls[index].function.name = toolCallDelta.function.name;
            }
            if (toolCallDelta.function?.arguments) {
              currentToolCalls[index].function.arguments += toolCallDelta.function.arguments;
            }

            yield {
              id: currentId,
              delta: {
                toolCalls: [currentToolCalls[index]],
              },
            };
          }
        }

        // Handle finish reason and usage
        if (choice.finish_reason) {
          // Get usage from the final chunk if available
          if (chunk.usage) {
            totalUsage = {
              promptTokens: chunk.usage.prompt_tokens,
              completionTokens: chunk.usage.completion_tokens,
              totalTokens: chunk.usage.total_tokens,
            };
          }

          yield {
            id: currentId,
            delta: {},
            finishReason: this.mapFinishReason(choice.finish_reason),
            usage: totalUsage,
          };

          // Record usage
          this.usageMeter.recordUsage(totalUsage);
          break;
        }
      }
    } catch (error) {
      throw this.handleError(error);
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await this.client.chat.completions.create({
        model: this.config.model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 10,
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
    return {
      model: request.model || this.config.model,
      messages: request.messages.map(msg => this.convertMessage(msg)),
      max_tokens: request.maxTokens || this.config.maxTokens,
      temperature: request.temperature || this.config.temperature,
      tools: request.tools?.map(tool => this.convertTool(tool)),
      tool_choice: request.tools ? 'auto' : undefined,
    };
  }

  private convertMessage(message: Message): any {
    const converted: any = {
      role: message.role,
      content: message.content,
    };

    if (message.name) {
      converted.name = message.name;
    }

    if (message.toolCalls) {
      converted.tool_calls = message.toolCalls.map(call => ({
        id: call.id,
        type: call.type,
        function: {
          name: call.function.name,
          arguments: call.function.arguments,
        },
      }));
    }

    if (message.toolCallId) {
      converted.tool_call_id = message.toolCallId;
    }

    return converted;
  }

  private convertTool(tool: Tool): any {
    return {
      type: 'function',
      function: {
        name: tool.function.name,
        description: tool.function.description,
        parameters: tool.function.parameters,
      },
    };
  }

  private convertResponse(response: any): LLMResponse {
    const choice = response.choices[0];
    const message = choice.message;

    let toolCalls: ToolCall[] | undefined;
    if (message.tool_calls) {
      toolCalls = message.tool_calls.map((call: any): ToolCall => ({
        id: call.id,
        type: call.type,
        function: {
          name: call.function.name,
          arguments: call.function.arguments,
        },
      }));
    }

    const usage: Usage = {
      promptTokens: response.usage?.prompt_tokens || 0,
      completionTokens: response.usage?.completion_tokens || 0,
      totalTokens: response.usage?.total_tokens || 0,
    };

    return {
      id: response.id,
      model: response.model,
      content: message.content || '',
      finishReason: this.mapFinishReason(choice.finish_reason),
      toolCalls,
      usage,
      metadata: {
        created: response.created,
        object: response.object,
        systemFingerprint: response.system_fingerprint,
      },
    };
  }

  private mapFinishReason(finishReason?: string): LLMResponse['finishReason'] {
    switch (finishReason) {
      case 'stop':
        return 'stop';
      case 'length':
        return 'length';
      case 'tool_calls':
      case 'function_call':
        return 'tool_calls';
      case 'content_filter':
        return 'content_filter';
      default:
        return 'stop';
    }
  }

  private handleError(error: any): LLMError {
    if (error instanceof LLMError) {
      return error;
    }

    // OpenAI specific errors
    if (error.status) {
      switch (error.status) {
        case 401:
          return new AuthenticationError(error.message || 'Invalid API key', 'openai');
        case 429:
          return new RateLimitError(error.message || 'Rate limit exceeded', 'openai');
        case 400:
          return new ValidationError(error.message || 'Invalid request', 'openai');
        default:
          return new LLMError(
            error.message || 'Unknown error',
            'API_ERROR',
            error.status,
            'openai'
          );
      }
    }

    return new LLMError(error.message || 'Unknown error', 'UNKNOWN_ERROR', undefined, 'openai');
  }
}