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

export class MockProvider implements Provider {
  name = 'mock'
  models = ['mock-gpt-4', 'mock-claude-3']

  private config: ProviderConfig

  constructor(config: ProviderConfig) {
    this.config = config
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 800 + Math.random() * 1200))

    const mockResponse = this.generateMockResponse(request)
    const inputTokens = this.estimateTokens(request.messages.map(m => m.content).join(' '))
    const outputTokens = this.estimateTokens(mockResponse)

    const usage: TokenUsage = {
      input: inputTokens,
      output: outputTokens,
      total: inputTokens + outputTokens,
      cost: this.calculateCost(
        { input: inputTokens, output: outputTokens, total: inputTokens + outputTokens },
        request.model || 'mock-gpt-4'
      )
    }

    return {
      message: {
        id: `mock-${Date.now()}`,
        role: 'assistant',
        content: mockResponse,
        timestamp: new Date(),
        metadata: {
          model: request.model || 'mock-gpt-4',
          isMock: true,
        }
      },
      usage,
      model: request.model || 'mock-gpt-4',
      timestamp: new Date(),
    }
  }

  async stream(request: ChatRequest): Promise<StreamResponse> {
    let controller: ReadableStreamDefaultController<StreamChunk>
    const mockResponse = this.generateMockResponse(request)
    const inputTokens = this.estimateTokens(request.messages.map(m => m.content).join(' '))
    
    // Bind methods to preserve 'this' context
    const calculateCost = this.calculateCost.bind(this)
    const estimateTokens = this.estimateTokens.bind(this)
    
    const stream = new ReadableStream<StreamChunk>({
      start(ctrl) {
        controller = ctrl
      },
      async pull() {
        try {
          // Send initial token count
          controller.enqueue({
            type: 'tokens',
            tokens: {
              input: inputTokens,
              output: 0,
              total: inputTokens,
              cost: calculateCost(
                { input: inputTokens, output: 0, total: inputTokens },
                request.model || 'mock-gpt-4'
              )
            },
            timestamp: new Date(),
          })

          // Stream response word by word
          const words = mockResponse.split(' ')
          let outputTokens = 0
          
          for (let i = 0; i < words.length; i++) {
            const word = words[i] + (i < words.length - 1 ? ' ' : '')
            outputTokens = estimateTokens(words.slice(0, i + 1).join(' '))
            
            // Simulate typing delay
            await new Promise(resolve => setTimeout(resolve, 50 + Math.random() * 100))
            
            controller.enqueue({
              type: 'content',
              content: word,
              timestamp: new Date(),
            })

            // Update token count every few words
            if (i % 5 === 0 || i === words.length - 1) {
              const usage: TokenUsage = {
                input: inputTokens,
                output: outputTokens,
                total: inputTokens + outputTokens,
                cost: calculateCost(
                  { input: inputTokens, output: outputTokens, total: inputTokens + outputTokens },
                  request.model || 'mock-gpt-4'
                )
              }

              controller.enqueue({
                type: 'tokens',
                tokens: usage,
                timestamp: new Date(),
              })
            }
          }

          controller.enqueue({
            type: 'done',
            timestamp: new Date(),
          })
          controller.close()
        } catch (error) {
          controller.enqueue({
            type: 'error',
            error: error instanceof Error ? error.message : 'Mock error',
            timestamp: new Date(),
          })
          controller.close()
        }
      }
    })

    return { stream, controller: controller! }
  }

  estimateTokens(text: string): number {
    return Math.ceil(text.length / 4)
  }

  calculateCost(usage: TokenUsage, model: string): { input: number; output: number; total: number } {
    // Mock pricing (much lower than real)
    const mockPricing = {
      'mock-gpt-4': { input: 0.001, output: 0.003 },
      'mock-claude-3': { input: 0.0008, output: 0.0024 },
    }

    const pricing = mockPricing[model as keyof typeof mockPricing] || mockPricing['mock-gpt-4']
    
    const inputCost = (usage.input / 1_000_000) * pricing.input
    const outputCost = (usage.output / 1_000_000) * pricing.output
    
    return {
      input: inputCost,
      output: outputCost,
      total: inputCost + outputCost,
    }
  }

  private generateMockResponse(request: ChatRequest): string {
    const lastMessage = request.messages[request.messages.length - 1]
    const content = lastMessage?.content.toLowerCase() || ''

    if (content.includes('hello') || content.includes('hi')) {
      return "Hello! I'm your AI coding assistant. I can help you with code reviews, refactoring, debugging, and writing new features. What would you like to work on?"
    }

    if (content.includes('code') && content.includes('review')) {
      return `I'll review your code for you. Here's what I found:

**✅ Good practices:**
- Clean variable naming
- Proper error handling
- Good separation of concerns

**🔧 Suggestions for improvement:**
- Consider adding TypeScript types for better type safety
- The function could benefit from some inline comments
- You might want to add unit tests for edge cases

**🚀 Performance notes:**
- The current implementation looks efficient
- Consider memoization if this function is called frequently

Would you like me to help implement any of these suggestions?`
    }

    if (content.includes('bug') || content.includes('error') || content.includes('fix')) {
      return `I can help debug this issue. Let me analyze the problem:

**🐛 Potential causes:**
1. Type mismatch - check if the expected data types match
2. Async/await handling - ensure promises are properly resolved
3. Null/undefined values - add proper null checks

**🔍 Debugging steps:**
1. Add console.log statements to trace the data flow
2. Check the browser/node console for error messages
3. Verify API responses match expected format

**🛠️ Quick fix:**
\`\`\`typescript
// Add proper error handling
try {
  const result = await yourFunction()
  // Handle success
} catch (error) {
  console.error('Error:', error)
  // Handle error gracefully
}
\`\`\`

Would you like me to look at the specific code that's causing issues?`
    }

    if (content.includes('refactor')) {
      return `Great choice! Refactoring improves code maintainability. Here's my analysis:

**🎯 Refactoring opportunities:**
- Extract reusable functions from repeated code blocks
- Simplify complex conditional logic
- Improve naming conventions for clarity
- Consider using more modern JavaScript/TypeScript features

**📝 Suggested approach:**
1. Start with the most complex function
2. Break it into smaller, single-purpose functions
3. Add proper TypeScript types
4. Write tests to ensure behavior doesn't change

**⚡ Example refactor:**
\`\`\`typescript
// Before
function processData(data: any) {
  if (data && data.length > 0) {
    return data.map(item => ({ ...item, processed: true }))
  }
  return []
}

// After  
function processData(data: DataItem[]): ProcessedItem[] {
  if (!isValidData(data)) return []
  return data.map(transformItem)
}
\`\`\`

Which part of your code would you like to refactor first?`
    }

    // Generic helpful response
    return `I understand you're working on: "${lastMessage?.content}"

As your AI coding assistant, I can help with:
- **Code reviews** and quality improvements
- **Debugging** and error resolution  
- **Refactoring** for better maintainability
- **Writing new features** with best practices
- **Performance optimization**
- **TypeScript/JavaScript** guidance

Please share your code or describe the specific challenge you're facing, and I'll provide detailed assistance with examples and explanations.

💡 *Tip: The more context you provide, the more targeted and useful my help will be!*`
  }
}