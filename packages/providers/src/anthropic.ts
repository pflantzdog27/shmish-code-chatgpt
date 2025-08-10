import Anthropic from '@anthropic-ai/sdk'
import { createParser } from 'eventsource-parser'
import { 
  Provider, 
  ChatRequest, 
  ChatResponse, 
  StreamResponse, 
  StreamChunk, 
  TokenUsage,
  Message,
  ProviderConfig
} from './types'

export class AnthropicProvider implements Provider {
  name = 'anthropic'
  models = [
    'claude-3-5-sonnet-20241022',
    'claude-3-opus-20240229',
    'claude-3-sonnet-20240229',
    'claude-3-haiku-20240307'
  ]

  private client: Anthropic
  private config: ProviderConfig

  constructor(config: ProviderConfig) {
    this.config = config
    this.client = new Anthropic({
      apiKey: config.apiKey,
      baseURL: config.baseURL,
      // Note: Anthropic SDK may have different browser requirements
    })
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    const messages = this.formatMessages(request.messages)
    
    const response = await this.client.messages.create({
      model: request.model || this.config.model || 'claude-3-5-sonnet-20241022',
      messages,
      max_tokens: request.maxTokens || this.config.maxTokens || 2000,
      temperature: request.temperature ?? this.config.temperature ?? 0.7,
      system: request.systemPrompt,
    })

    const usage: TokenUsage = {
      input: response.usage.input_tokens,
      output: response.usage.output_tokens,
      total: response.usage.input_tokens + response.usage.output_tokens,
      cost: this.calculateCost(
        {
          input: response.usage.input_tokens,
          output: response.usage.output_tokens,
          total: response.usage.input_tokens + response.usage.output_tokens,
        },
        response.model
      )
    }

    const content = response.content
      .map(block => block.type === 'text' ? block.text : '')
      .join('')

    return {
      message: {
        id: response.id,
        role: 'assistant',
        content,
        timestamp: new Date(),
        metadata: {
          model: response.model,
          stopReason: response.stop_reason,
        }
      },
      usage,
      model: response.model,
      timestamp: new Date(),
    }
  }

  async stream(request: ChatRequest): Promise<StreamResponse> {
    const messages = this.formatMessages(request.messages)
    
    let controller: ReadableStreamDefaultController<StreamChunk>
    let totalTokens = { input: 0, output: 0 }
    let content = ''

    const stream = new ReadableStream<StreamChunk>({
      start(ctrl) {
        controller = ctrl
      },
      async pull() {
        try {
          const anthropicStream = await this.client.messages.create({
            model: request.model || this.config.model || 'claude-3-5-sonnet-20241022',
            messages,
            max_tokens: request.maxTokens || this.config.maxTokens || 2000,
            temperature: request.temperature ?? this.config.temperature ?? 0.7,
            system: request.systemPrompt,
            stream: true,
          })

          for await (const event of anthropicStream) {
            if (event.type === 'message_start') {
              totalTokens.input = event.message.usage.input_tokens
              
              controller.enqueue({
                type: 'tokens',
                tokens: {
                  input: event.message.usage.input_tokens,
                  output: 0,
                  total: event.message.usage.input_tokens,
                  cost: this.calculateCost(
                    { input: event.message.usage.input_tokens, output: 0, total: event.message.usage.input_tokens },
                    event.message.model
                  )
                },
                timestamp: new Date(),
              })
            }

            if (event.type === 'content_block_delta') {
              if (event.delta.type === 'text_delta') {
                content += event.delta.text
                controller.enqueue({
                  type: 'content',
                  content: event.delta.text,
                  timestamp: new Date(),
                })
              }
            }

            if (event.type === 'message_delta') {
              if (event.usage) {
                totalTokens.output = event.usage.output_tokens
                
                const usage: TokenUsage = {
                  input: totalTokens.input,
                  output: totalTokens.output,
                  total: totalTokens.input + totalTokens.output,
                  cost: this.calculateCost(
                    {
                      input: totalTokens.input,
                      output: totalTokens.output,
                      total: totalTokens.input + totalTokens.output,
                    },
                    request.model || this.config.model || 'claude-3-5-sonnet-20241022'
                  )
                }

                controller.enqueue({
                  type: 'tokens',
                  tokens: usage,
                  timestamp: new Date(),
                })
              }
            }

            if (event.type === 'message_stop') {
              controller.enqueue({
                type: 'done',
                timestamp: new Date(),
              })
              controller.close()
              break
            }
          }
        } catch (error) {
          controller.enqueue({
            type: 'error',
            error: error instanceof Error ? error.message : 'Unknown error',
            timestamp: new Date(),
          })
          controller.close()
        }
      }
    })

    return { stream, controller: controller! }
  }

  estimateTokens(text: string): number {
    // Rough estimation: ~4 characters per token for Claude
    return Math.ceil(text.length / 4)
  }

  calculateCost(usage: TokenUsage, model: string): { input: number; output: number; total: number } {
    // Pricing per 1M tokens (as of 2024)
    const pricing: Record<string, { input: number; output: number }> = {
      'claude-3-5-sonnet-20241022': { input: 3.00, output: 15.00 },
      'claude-3-opus-20240229': { input: 15.00, output: 75.00 },
      'claude-3-sonnet-20240229': { input: 3.00, output: 15.00 },
      'claude-3-haiku-20240307': { input: 0.25, output: 1.25 },
    }

    const modelPricing = pricing[model] || pricing['claude-3-5-sonnet-20241022']
    
    const inputCost = (usage.input / 1_000_000) * modelPricing.input
    const outputCost = (usage.output / 1_000_000) * modelPricing.output
    
    return {
      input: inputCost,
      output: outputCost,
      total: inputCost + outputCost,
    }
  }

  private formatMessages(messages: Message[]): Anthropic.Messages.MessageParam[] {
    return messages
      .filter(msg => msg.role !== 'system')
      .map(msg => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
      }))
  }
}