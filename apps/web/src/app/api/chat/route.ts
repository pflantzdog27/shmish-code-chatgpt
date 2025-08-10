import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
})

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
})

export async function POST(request: NextRequest) {
  try {
    const { 
      messages, 
      provider, 
      model = 'claude-3-5-sonnet-20241022', 
      temperature = 0.7, 
      maxTokens = 2000 
    } = await request.json()

    if (provider === 'anthropic') {
      return handleAnthropicRequest(messages, model, temperature, maxTokens)
    } else if (provider === 'openai') {
      return handleOpenAIRequest(messages, model, temperature, maxTokens)
    } else {
      return NextResponse.json({ error: 'Invalid provider' }, { status: 400 })
    }

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Failed to process request' },
      { status: 500 }
    )
  }
}

async function handleAnthropicRequest(messages: any[], model: string, temperature: number, maxTokens: number) {
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const anthropicStream = await anthropic.messages.create({
          model,
          max_tokens: maxTokens,
          temperature,
          messages: messages
            .filter(msg => msg.role !== 'system')
            .map((msg: any) => ({
              role: msg.role === 'user' ? 'user' : 'assistant',
              content: msg.content
            })),
          stream: true,
        })

        let inputTokens = 0
        let outputTokens = 0

        for await (const chunk of anthropicStream) {
          if (chunk.type === 'message_start') {
            inputTokens = chunk.message.usage.input_tokens
            
            controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({
              type: 'tokens',
              tokens: {
                input: inputTokens,
                output: 0,
                total: inputTokens,
                cost: calculateAnthropicCost(inputTokens, 0, model)
              }
            })}\n\n`))
          }

          if (chunk.type === 'content_block_delta' && chunk.delta.text) {
            controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({
              type: 'content',
              content: chunk.delta.text
            })}\n\n`))
          }

          if (chunk.type === 'message_delta' && chunk.usage) {
            outputTokens = chunk.usage.output_tokens
            controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({
              type: 'tokens',
              tokens: {
                input: inputTokens,
                output: outputTokens,
                total: inputTokens + outputTokens,
                cost: calculateAnthropicCost(inputTokens, outputTokens, model)
              }
            })}\n\n`))
          }

          if (chunk.type === 'message_stop') {
            controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({
              type: 'done'
            })}\n\n`))
            break
          }
        }
        
        controller.close()
      } catch (error: any) {
        controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({
          type: 'error',
          error: error.message
        })}\n\n`))
        controller.close()
      }
    }
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/plain',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}

async function handleOpenAIRequest(messages: any[], model: string, temperature: number, maxTokens: number) {
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const openaiStream = await openai.chat.completions.create({
          model: model === 'gpt-4-turbo-preview' ? 'gpt-4-turbo-preview' : 'gpt-3.5-turbo',
          messages: messages.map((msg: any) => ({
            role: msg.role,
            content: msg.content
          })),
          stream: true,
          temperature,
          max_tokens: maxTokens,
        })

        let content = ''
        
        for await (const chunk of openaiStream) {
          const delta = chunk.choices[0]?.delta
          
          if (delta?.content) {
            content += delta.content
            controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({
              type: 'content',
              content: delta.content
            })}\n\n`))
            
            // Estimate tokens and cost
            const inputTokens = estimateTokens(messages.map(m => m.content).join(' '))
            const outputTokens = estimateTokens(content)
            
            controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({
              type: 'tokens',
              tokens: {
                input: inputTokens,
                output: outputTokens,
                total: inputTokens + outputTokens,
                cost: calculateOpenAICost(inputTokens, outputTokens, model)
              }
            })}\n\n`))
          }

          if (chunk.choices[0]?.finish_reason === 'stop') {
            controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({
              type: 'done'
            })}\n\n`))
            break
          }
        }
        
        controller.close()
      } catch (error: any) {
        controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({
          type: 'error',
          error: error.message
        })}\n\n`))
        controller.close()
      }
    }
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/plain',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}

function calculateAnthropicCost(inputTokens: number, outputTokens: number, model: string) {
  const pricing = {
    'claude-3-5-sonnet-20241022': { input: 3.00, output: 15.00 },
    'claude-3-opus-20240229': { input: 15.00, output: 75.00 },
    'claude-3-sonnet-20240229': { input: 3.00, output: 15.00 },
    'claude-3-haiku-20240307': { input: 0.25, output: 1.25 },
  }

  const modelPricing = pricing[model as keyof typeof pricing] || pricing['claude-3-5-sonnet-20241022']
  
  const inputCost = (inputTokens / 1_000_000) * modelPricing.input
  const outputCost = (outputTokens / 1_000_000) * modelPricing.output
  
  return {
    input: inputCost,
    output: outputCost,
    total: inputCost + outputCost,
  }
}

function calculateOpenAICost(inputTokens: number, outputTokens: number, model: string) {
  const pricing = {
    'gpt-4-turbo-preview': { input: 10.00, output: 30.00 },
    'gpt-4': { input: 30.00, output: 60.00 },
    'gpt-3.5-turbo': { input: 0.50, output: 1.50 },
  }

  const modelPricing = pricing[model as keyof typeof pricing] || pricing['gpt-3.5-turbo']
  
  const inputCost = (inputTokens / 1_000_000) * modelPricing.input
  const outputCost = (outputTokens / 1_000_000) * modelPricing.output
  
  return {
    input: inputCost,
    output: outputCost,
    total: inputCost + outputCost,
  }
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}