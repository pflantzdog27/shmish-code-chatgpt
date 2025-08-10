'use client'

import { useState, useEffect, useRef } from 'react'
import { Send, Bot, User, Zap, DollarSign, Clock, Settings } from 'lucide-react'
import { ProviderFactory, Message, StreamChunk, TokenUsage } from '@shmish/providers'
import clsx from 'clsx'

interface ChatMessage extends Message {
  isStreaming?: boolean
  usage?: TokenUsage
}

export function Chat() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: "Hello! I'm your AI coding assistant. I can help with code reviews, debugging, refactoring, and writing new features. What would you like to work on?",
      timestamp: new Date(),
    }
  ])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentProvider, setCurrentProvider] = useState<'mock' | 'anthropic' | 'openai'>('mock')
  const [currentModel, setCurrentModel] = useState('mock-gpt-4')
  const [totalUsage, setTotalUsage] = useState<TokenUsage>({ input: 0, output: 0, total: 0 })
  
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || isLoading) return

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: input.trim(),
      timestamp: new Date(),
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    try {
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: '',
        timestamp: new Date(),
        isStreaming: true,
      }

      setMessages(prev => [...prev, assistantMessage])

      // Use backend API for real providers, direct provider for mock
      if (currentProvider === 'mock') {
        const provider = ProviderFactory.create(currentProvider, { 
          apiKey: 'mock-key'
        })

        const { stream } = await provider.stream({
          messages: [...messages, userMessage],
          model: currentModel,
          temperature: 0.7,
        })

        const reader = stream.getReader()
        let finalUsage: TokenUsage | undefined

        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            if (value.type === 'content' && value.content) {
              setMessages(prev => prev.map(msg => 
                msg.id === assistantMessage.id 
                  ? { ...msg, content: msg.content + value.content }
                  : msg
              ))
            }

            if (value.type === 'tokens' && value.tokens) {
              finalUsage = value.tokens
              setMessages(prev => prev.map(msg => 
                msg.id === assistantMessage.id 
                  ? { ...msg, usage: value.tokens }
                  : msg
              ))
            }

            if (value.type === 'done') {
              setMessages(prev => prev.map(msg => 
                msg.id === assistantMessage.id 
                  ? { ...msg, isStreaming: false }
                  : msg
              ))

              if (finalUsage) {
                setTotalUsage(prev => ({
                  input: prev.input + finalUsage!.input,
                  output: prev.output + finalUsage!.output,
                  total: prev.total + finalUsage!.total,
                  cost: prev.cost && finalUsage!.cost ? {
                    input: prev.cost.input + finalUsage!.cost.input,
                    output: prev.cost.output + finalUsage!.cost.output,
                    total: prev.cost.total + finalUsage!.cost.total,
                  } : finalUsage!.cost
                }))
              }
              break
            }

            if (value.type === 'error') {
              setMessages(prev => prev.map(msg => 
                msg.id === assistantMessage.id 
                  ? { ...msg, content: `Error: ${value.error}`, isStreaming: false }
                  : msg
              ))
              break
            }
          }
        } finally {
          reader.releaseLock()
        }
      } else {
        // Use backend API route for real providers
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messages: [...messages, userMessage],
            provider: currentProvider,
            model: currentModel,
            temperature: 0.7,
            maxTokens: 2000,
          }),
        })

        if (!response.ok) {
          throw new Error(`API request failed: ${response.statusText}`)
        }

        const reader = response.body?.getReader()
        if (!reader) {
          throw new Error('No response stream available')
        }

        const decoder = new TextDecoder()
        let buffer = ''
        let finalUsage: TokenUsage | undefined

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
                setMessages(prev => prev.map(msg => 
                  msg.id === assistantMessage.id 
                    ? { ...msg, isStreaming: false }
                    : msg
                ))
                return
              }

              try {
                const parsed = JSON.parse(data)
                
                if (parsed.type === 'content') {
                  setMessages(prev => prev.map(msg => 
                    msg.id === assistantMessage.id 
                      ? { ...msg, content: msg.content + parsed.content }
                      : msg
                  ))
                }

                if (parsed.type === 'tokens') {
                  finalUsage = parsed.tokens
                  setMessages(prev => prev.map(msg => 
                    msg.id === assistantMessage.id 
                      ? { ...msg, usage: parsed.tokens }
                      : msg
                  ))
                }

                if (parsed.type === 'done') {
                  setMessages(prev => prev.map(msg => 
                    msg.id === assistantMessage.id 
                      ? { ...msg, isStreaming: false }
                      : msg
                  ))

                  if (finalUsage) {
                    setTotalUsage(prev => ({
                      input: prev.input + finalUsage!.input,
                      output: prev.output + finalUsage!.output,
                      total: prev.total + finalUsage!.total,
                      cost: prev.cost && finalUsage!.cost ? {
                        input: prev.cost.input + finalUsage!.cost.input,
                        output: prev.cost.output + finalUsage!.cost.output,
                        total: prev.cost.total + finalUsage!.cost.total,
                      } : finalUsage!.cost
                    }))
                  }
                  return
                }

                if (parsed.type === 'error') {
                  setMessages(prev => prev.map(msg => 
                    msg.id === assistantMessage.id 
                      ? { ...msg, content: `Error: ${parsed.error}`, isStreaming: false }
                      : msg
                  ))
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
      }
    } catch (error) {
      console.error('Chat error:', error)
      
      let errorMessage = 'Sorry, I encountered an error. Please try again.'
      
      if (error.message?.includes('CORS') || error.message?.includes('Failed to fetch')) {
        errorMessage = `🚨 CORS Error: Direct API calls from browsers are blocked for security. 

**For testing:** Please switch to "Mock (Demo)" provider which works perfectly.

**For production:** Real providers need a backend API route to protect API keys.

The mock provider demonstrates all features:
- ✅ Streaming responses
- ✅ Token counting & costs  
- ✅ All security features
- ✅ No API costs`
      }
      
      setMessages(prev => prev.slice(0, -1).concat([{
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: errorMessage,
        timestamp: new Date(),
      }]))
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  const formatCost = (cost: number) => {
    if (cost < 0.01) {
      return `$${(cost * 1000).toFixed(3)}k`
    }
    return `$${cost.toFixed(4)}`
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-gray-200 bg-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-primary-600" />
            <h2 className="font-semibold text-gray-900">AI Assistant</h2>
          </div>

          <div className="flex items-center gap-4">
            {/* Provider selector */}
            <select
              value={currentProvider}
              onChange={(e) => {
                setCurrentProvider(e.target.value as any)
                setCurrentModel(
                  e.target.value === 'mock' ? 'mock-gpt-4' :
                  e.target.value === 'anthropic' ? 'claude-3-5-sonnet-20241022' :
                  'gpt-4-turbo-preview'
                )
              }}
              className="text-sm border border-gray-300 rounded px-2 py-1"
            >
              <option value="mock">Mock (Demo)</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="openai">OpenAI GPT</option>
            </select>

            {/* Token usage summary */}
            <div className="flex items-center gap-3 text-xs text-gray-500">
              <div className="flex items-center gap-1">
                <Zap className="w-3 h-3" />
                <span>{totalUsage.total.toLocaleString()} tokens</span>
              </div>
              {totalUsage.cost && (
                <div className="flex items-center gap-1">
                  <DollarSign className="w-3 h-3" />
                  <span>{formatCost(totalUsage.cost.total)}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Model info */}
        <div className="mt-2 text-xs text-gray-500">
          <span>Model: {currentModel}</span>
          {currentProvider === 'mock' && (
            <span className="ml-2 px-1.5 py-0.5 bg-yellow-100 text-yellow-800 rounded">
              Demo Mode
            </span>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-auto scrollbar-thin p-4 space-y-4">
        {messages.map((message) => (
          <div
            key={message.id}
            className={clsx(
              'flex gap-3',
              message.role === 'user' ? 'justify-end' : 'justify-start'
            )}
          >
            {message.role === 'assistant' && (
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                  <Bot className="w-4 h-4 text-primary-600" />
                </div>
              </div>
            )}

            <div
              className={clsx(
                'max-w-2xl rounded-lg px-4 py-2',
                message.role === 'user'
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-900'
              )}
            >
              <div className="prose prose-sm max-w-none">
                {message.content.split('\n').map((line, i) => {
                  if (line.startsWith('```')) {
                    return null // Handle code blocks separately if needed
                  }
                  if (line.startsWith('**') && line.endsWith('**')) {
                    return (
                      <div key={i} className="font-semibold mt-2 mb-1">
                        {line.slice(2, -2)}
                      </div>
                    )
                  }
                  if (line.startsWith('- ') || line.startsWith('• ')) {
                    return (
                      <div key={i} className="ml-4">
                        {line}
                      </div>
                    )
                  }
                  if (line.includes('```')) {
                    return (
                      <code key={i} className="bg-gray-800 text-green-400 px-2 py-1 rounded text-sm font-mono">
                        {line.replace(/```/g, '')}
                      </code>
                    )
                  }
                  return line ? (
                    <div key={i}>{line}</div>
                  ) : (
                    <div key={i} className="h-2" />
                  )
                })}
              </div>

              {/* Token usage for this message */}
              {message.usage && (
                <div className="mt-2 pt-2 border-t border-gray-200 text-xs text-gray-500 flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>{message.usage.total} tokens</span>
                  </div>
                  <div>
                    <span>{message.usage.input} in</span>
                    <span className="mx-1">•</span>
                    <span>{message.usage.output} out</span>
                  </div>
                  {message.usage.cost && (
                    <div className="flex items-center gap-1">
                      <DollarSign className="w-3 h-3" />
                      <span>{formatCost(message.usage.cost.total)}</span>
                    </div>
                  )}
                  {message.isStreaming && (
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                      <span>streaming...</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {message.role === 'user' && (
              <div className="flex-shrink-0">
                <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
                  <User className="w-4 h-4 text-gray-600" />
                </div>
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t border-gray-200 bg-white">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="flex-1 relative">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about your code, request reviews, or get help with debugging..."
              disabled={isLoading}
              rows={1}
              className="w-full resize-none rounded-lg border border-gray-300 px-4 py-3 pr-12 focus:border-primary-500 focus:ring-1 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                minHeight: '48px',
                maxHeight: '120px',
              }}
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className={clsx(
                'absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-md transition-colors',
                input.trim() && !isLoading
                  ? 'text-primary-600 hover:bg-primary-50'
                  : 'text-gray-400 cursor-not-allowed'
              )}
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Live token estimation */}
        {input.trim() && (
          <div className="mt-2 text-xs text-gray-500 flex items-center gap-4">
            <span>
              Est. tokens: ~{ProviderFactory.estimateTokens(input, currentProvider)}
            </span>
            <span>
              Session total: {totalUsage.total.toLocaleString()} tokens
            </span>
            {totalUsage.cost && (
              <span>
                Session cost: {formatCost(totalUsage.cost.total)}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}