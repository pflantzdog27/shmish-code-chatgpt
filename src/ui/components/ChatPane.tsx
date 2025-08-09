import React, { useState, useRef, useEffect } from 'react';
import { FunctionCallChip } from './FunctionCallChip.js';
import { LLMToolCall } from '../../services/tools/resolver.js';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolCalls?: LLMToolCall[];
  toolResults?: Record<string, string>;
  timestamp: Date;
}

interface ChatPaneProps {
  messages: ChatMessage[];
  onSendMessage: (message: string) => void;
  isLoading?: boolean;
}

export const ChatPane: React.FC<ChatPaneProps> = ({
  messages,
  onSendMessage,
  isLoading = false
}) => {
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim() && !isLoading) {
      onSendMessage(inputValue.trim());
      setInputValue('');
    }
  };

  const formatTimestamp = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      height: '100vh',
      backgroundColor: '#ffffff'
    }}>
      {/* Header */}
      <div style={{ 
        padding: '16px',
        borderBottom: '1px solid #e5e7eb',
        backgroundColor: '#f9fafb'
      }}>
        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold' }}>
          VibeCode Assistant
        </h2>
        <p style={{ margin: '4px 0 0', fontSize: '14px', color: '#6b7280' }}>
          Code editor assistant with tool support
        </p>
      </div>

      {/* Messages */}
      <div style={{ 
        flex: 1, 
        padding: '16px',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px'
      }}>
        {messages.map((message) => (
          <div key={message.id} style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: message.role === 'user' ? 'flex-end' : 'flex-start'
          }}>
            <div style={{
              maxWidth: '80%',
              padding: '12px 16px',
              borderRadius: '12px',
              backgroundColor: message.role === 'user' ? '#3b82f6' : '#f3f4f6',
              color: message.role === 'user' ? 'white' : '#1f2937'
            }}>
              <div style={{ fontSize: '14px', lineHeight: '1.4' }}>
                {message.content}
              </div>
              
              {message.role === 'user' && (
                <div style={{ 
                  fontSize: '11px', 
                  opacity: 0.8, 
                  marginTop: '4px' 
                }}>
                  {formatTimestamp(message.timestamp)}
                </div>
              )}
            </div>

            {/* Function calls for assistant messages */}
            {message.role === 'assistant' && message.toolCalls && (
              <div style={{ 
                width: '100%', 
                maxWidth: '80%',
                marginTop: '8px' 
              }}>
                {message.toolCalls.map((toolCall) => (
                  <FunctionCallChip
                    key={toolCall.id}
                    toolCall={toolCall}
                    result={message.toolResults?.[toolCall.id]}
                    isLoading={!message.toolResults?.[toolCall.id]}
                  />
                ))}
              </div>
            )}

            {message.role === 'assistant' && (
              <div style={{ 
                fontSize: '11px', 
                color: '#6b7280',
                marginTop: '4px' 
              }}>
                {formatTimestamp(message.timestamp)}
              </div>
            )}
          </div>
        ))}
        
        {isLoading && (
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '8px',
            color: '#6b7280' 
          }}>
            <div className="loading-spinner" />
            <span>Assistant is thinking...</span>
          </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div style={{ 
        padding: '16px',
        borderTop: '1px solid #e5e7eb',
        backgroundColor: '#f9fafb'
      }}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '8px' }}>
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Ask VibeCode anything..."
            disabled={isLoading}
            style={{
              flex: 1,
              padding: '12px 16px',
              border: '1px solid #d1d5db',
              borderRadius: '8px',
              fontSize: '14px',
              outline: 'none'
            }}
          />
          <button
            type="submit"
            disabled={isLoading || !inputValue.trim()}
            style={{
              padding: '12px 24px',
              backgroundColor: isLoading || !inputValue.trim() ? '#d1d5db' : '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '14px',
              cursor: isLoading || !inputValue.trim() ? 'not-allowed' : 'pointer'
            }}
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
};