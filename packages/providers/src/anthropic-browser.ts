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

export class AnthropicBrowserProvider implements Provider {
  name = 'anthropic'
  models = [
    'claude-3-5-sonnet-20241022',
    'claude-3-opus-20240229',
    'claude-3-sonnet-20240229',
    'claude-3-haiku-20240307'
  ]

  private config: ProviderConfig

  constructor(config: ProviderConfig) {
    this.config = config
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.config.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: request.model || 'claude-3-5-sonnet-20241022',
          max_tokens: request.maxTokens || 2000,
          temperature: request.temperature || 0.7,
          messages: this.formatMessages(request.messages),
        }),
      })

      if (!response.ok) {
        const error = await response.text()
        throw new Error(`Anthropic API error: ${response.status} - ${error}`)
      }

      const data = await response.json()
      const content = data.content?.[0]?.text || 'No response'
      
      const usage: TokenUsage = {
        input: data.usage?.input_tokens || 0,
        output: data.usage?.output_tokens || 0,
        total: (data.usage?.input_tokens || 0) + (data.usage?.output_tokens || 0),
        cost: this.calculateCost({
          input: data.usage?.input_tokens || 0,
          output: data.usage?.output_tokens || 0,
          total: (data.usage?.input_tokens || 0) + (data.usage?.output_tokens || 0),
        }, request.model || 'claude-3-5-sonnet-20241022')
      }

      return {
        message: {
          id: data.id || `anthropic-${Date.now()}`,
          role: 'assistant',
          content,
          timestamp: new Date(),
          metadata: {
            model: request.model || 'claude-3-5-sonnet-20241022',
            provider: 'anthropic',
          }
        },
        usage,
        model: request.model || 'claude-3-5-sonnet-20241022',
        timestamp: new Date(),
      }
    } catch (error) {
      console.error('Anthropic API error:', error)
      throw error
    }
  }

  async stream(request: ChatRequest): Promise<StreamResponse> {
    let controller: ReadableStreamDefaultController<StreamChunk>
    
    // Bind methods and config to preserve context
    const config = this.config
    const formatMessages = this.formatMessages.bind(this)
    const calculateCost = this.calculateCost.bind(this)
    
    const stream = new ReadableStream<StreamChunk>({
      start(ctrl) {
        controller = ctrl
      },
      async pull() {
        try {
          const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': config.apiKey,
              'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
              model: request.model || 'claude-3-5-sonnet-20241022',
              max_tokens: request.maxTokens || 2000,
              temperature: request.temperature || 0.7,
              messages: formatMessages(request.messages),
              stream: true,
            }),
          })

          if (!response.ok) {
            const error = await response.text()
            controller.enqueue({
              type: 'error',
              error: `Anthropic API error: ${response.status} - ${error}`,
              timestamp: new Date(),
            })
            controller.close()
            return
          }

          const reader = response.body?.getReader()
          if (!reader) {
            controller.enqueue({
              type: 'error',
              error: 'No response stream available',
              timestamp: new Date(),
            })
            controller.close()
            return
          }

          const decoder = new TextDecoder()
          let buffer = ''
          let inputTokens = 0
          let outputTokens = 0

          try {
            while (true) {
              const { done, value } = await reader.read()
              if (done) break

              buffer += decoder.decode(value, { stream: true })
              const lines = buffer.split('\n')
              buffer = lines.pop() || ''

              for (const line of lines) {
                if (line.trim() === '' || !line.startsWith('data: ')) continue

                const data = line.slice(6)
                if (data === '[DONE]') {
                  controller.enqueue({
                    type: 'done',
                    timestamp: new Date(),
                  })
                  controller.close()
                  return
                }

                try {
                  const parsed = JSON.parse(data)
                  
                  if (parsed.type === 'message_start') {
                    inputTokens = parsed.message?.usage?.input_tokens || 0
                    controller.enqueue({
                      type: 'tokens',
                      tokens: {
                        input: inputTokens,
                        output: 0,
                        total: inputTokens,
                        cost: calculateCost({ input: inputTokens, output: 0, total: inputTokens }, request.model || 'claude-3-5-sonnet-20241022')
                      },
                      timestamp: new Date(),
                    })
                  }

                  if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                    controller.enqueue({
                      type: 'content',
                      content: parsed.delta.text,
                      timestamp: new Date(),
                    })
                  }

                  if (parsed.type === 'message_delta' && parsed.usage) {
                    outputTokens = parsed.usage.output_tokens || 0
                    const totalTokens = inputTokens + outputTokens
                    controller.enqueue({
                      type: 'tokens',
                      tokens: {
                        input: inputTokens,
                        output: outputTokens,
                        total: totalTokens,
                        cost: calculateCost({ input: inputTokens, output: outputTokens, total: totalTokens }, request.model || 'claude-3-5-sonnet-20241022')
                      },
                      timestamp: new Date(),
                    })
                  }

                  if (parsed.type === 'message_stop') {
                    controller.enqueue({
                      type: 'done',
                      timestamp: new Date(),
                    })
                    controller.close()
                    return
                  }
                } catch (parseError) {
                  console.warn('Failed to parse SSE data:', data, parseError)
                }
              }
            }
          } finally {
            reader.releaseLock()
          }

          controller.enqueue({
            type: 'done',
            timestamp: new Date(),
          })
          controller.close()
        } catch (error) {
          controller.enqueue({
            type: 'error',
            error: error instanceof Error ? error.message : 'Streaming error',
            timestamp: new Date(),
          })
          controller.close()
        }
      }
    })

    return { stream, controller: controller! }
  }

  estimateTokens(text: string): number {
    // Rough estimation - Claude uses ~3.5 characters per token
    return Math.ceil(text.length / 3.5)
  }

  calculateCost(usage: TokenUsage, model: string): { input: number; output: number; total: number } {
    // Claude 3.5 Sonnet pricing (as of 2024)
    const pricing = {
      'claude-3-5-sonnet-20241022': { input: 3.00, output: 15.00 }, // per 1M tokens
      'claude-3-opus-20240229': { input: 15.00, output: 75.00 },
      'claude-3-sonnet-20240229': { input: 3.00, output: 15.00 },
      'claude-3-haiku-20240307': { input: 0.25, output: 1.25 },
    }

    const modelPricing = pricing[model as keyof typeof pricing] || pricing['claude-3-5-sonnet-20241022']
    
    const inputCost = (usage.input / 1_000_000) * modelPricing.input
    const outputCost = (usage.output / 1_000_000) * modelPricing.output
    
    return {
      input: inputCost,
      output: outputCost,
      total: inputCost + outputCost,
    }
  }

  private formatMessages(messages: Message[]): any[] {
    return messages
      .filter(msg => msg.role !== 'system') // Anthropic handles system messages differently
      .map(msg => ({
        role: msg.role,
        content: msg.content,
      }))
  }
}