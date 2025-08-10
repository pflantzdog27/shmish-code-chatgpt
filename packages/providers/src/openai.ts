import OpenAI from 'openai'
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

export class OpenAIProvider implements Provider {
  name = 'openai'
  models = [
    'gpt-4-turbo-preview',
    'gpt-4',
    'gpt-4-32k',
    'gpt-3.5-turbo',
    'gpt-3.5-turbo-16k'
  ]

  private client: OpenAI
  private config: ProviderConfig

  constructor(config: ProviderConfig) {
    this.config = config
    this.client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseURL,
      dangerouslyAllowBrowser: true, // Allow browser usage (for demo purposes)
      organization: config.organization,
    })
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    const messages = this.formatMessages(request.messages, request.systemPrompt)
    
    const response = await this.client.chat.completions.create({
      model: request.model || this.config.model || 'gpt-4-turbo-preview',
      messages,
      max_tokens: request.maxTokens || this.config.maxTokens || 2000,
      temperature: request.temperature ?? this.config.temperature ?? 0.7,
    })

    const choice = response.choices[0]
    const usage: TokenUsage = {
      input: response.usage?.prompt_tokens || 0,
      output: response.usage?.completion_tokens || 0,
      total: response.usage?.total_tokens || 0,
      cost: this.calculateCost(
        {
          input: response.usage?.prompt_tokens || 0,
          output: response.usage?.completion_tokens || 0,
          total: response.usage?.total_tokens || 0,
        },
        response.model
      )
    }

    return {
      message: {
        id: response.id,
        role: 'assistant',
        content: choice.message.content || '',
        timestamp: new Date(),
        metadata: {
          model: response.model,
          finishReason: choice.finish_reason,
        }
      },
      usage,
      model: response.model,
      timestamp: new Date(),
    }
  }

  async stream(request: ChatRequest): Promise<StreamResponse> {
    const messages = this.formatMessages(request.messages, request.systemPrompt)
    
    let controller: ReadableStreamDefaultController<StreamChunk>
    let totalTokens = { input: 0, output: 0 }
    let content = ''

    const stream = new ReadableStream<StreamChunk>({
      start(ctrl) {
        controller = ctrl
      },
      async pull() {
        try {
          const openaiStream = await this.client.chat.completions.create({
            model: request.model || this.config.model || 'gpt-4-turbo-preview',
            messages,
            max_tokens: request.maxTokens || this.config.maxTokens || 2000,
            temperature: request.temperature ?? this.config.temperature ?? 0.7,
            stream: true,
          })

          // Estimate input tokens (OpenAI doesn't provide them in streaming)
          const inputText = messages.map(m => m.content).join(' ')
          totalTokens.input = this.estimateTokens(inputText)

          controller.enqueue({
            type: 'tokens',
            tokens: {
              input: totalTokens.input,
              output: 0,
              total: totalTokens.input,
              cost: this.calculateCost(
                { input: totalTokens.input, output: 0, total: totalTokens.input },
                request.model || this.config.model || 'gpt-4-turbo-preview'
              )
            },
            timestamp: new Date(),
          })

          for await (const chunk of openaiStream) {
            const delta = chunk.choices[0]?.delta
            
            if (delta?.content) {
              content += delta.content
              totalTokens.output = this.estimateTokens(content)
              
              controller.enqueue({
                type: 'content',
                content: delta.content,
                timestamp: new Date(),
              })

              // Update token count periodically
              if (content.length % 50 === 0) { // Every ~50 characters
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
                    request.model || this.config.model || 'gpt-4-turbo-preview'
                  )
                }

                controller.enqueue({
                  type: 'tokens',
                  tokens: usage,
                  timestamp: new Date(),
                })
              }
            }

            if (chunk.choices[0]?.finish_reason) {
              // Final token count
              const finalUsage: TokenUsage = {
                input: totalTokens.input,
                output: totalTokens.output,
                total: totalTokens.input + totalTokens.output,
                cost: this.calculateCost(
                  {
                    input: totalTokens.input,
                    output: totalTokens.output,
                    total: totalTokens.input + totalTokens.output,
                  },
                  request.model || this.config.model || 'gpt-4-turbo-preview'
                )
              }

              controller.enqueue({
                type: 'tokens',
                tokens: finalUsage,
                timestamp: new Date(),
              })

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
    // Rough estimation: ~3.5 characters per token for GPT models
    return Math.ceil(text.length / 3.5)
  }

  calculateCost(usage: TokenUsage, model: string): { input: number; output: number; total: number } {
    // Pricing per 1M tokens (as of 2024)
    const pricing: Record<string, { input: number; output: number }> = {
      'gpt-4-turbo-preview': { input: 10.00, output: 30.00 },
      'gpt-4': { input: 30.00, output: 60.00 },
      'gpt-4-32k': { input: 60.00, output: 120.00 },
      'gpt-3.5-turbo': { input: 0.50, output: 1.50 },
      'gpt-3.5-turbo-16k': { input: 3.00, output: 4.00 },
    }

    const modelPricing = pricing[model] || pricing['gpt-4-turbo-preview']
    
    const inputCost = (usage.input / 1_000_000) * modelPricing.input
    const outputCost = (usage.output / 1_000_000) * modelPricing.output
    
    return {
      input: inputCost,
      output: outputCost,
      total: inputCost + outputCost,
    }
  }

  private formatMessages(messages: Message[], systemPrompt?: string): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
    const formatted: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = []
    
    if (systemPrompt) {
      formatted.push({
        role: 'system',
        content: systemPrompt,
      })
    }

    messages.forEach(msg => {
      if (msg.role === 'system' && !systemPrompt) {
        formatted.push({
          role: 'system',
          content: msg.content,
        })
      } else if (msg.role !== 'system') {
        formatted.push({
          role: msg.role,
          content: msg.content,
        })
      }
    })

    return formatted
  }
}