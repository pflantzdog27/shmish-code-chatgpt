import React, { useState, useEffect } from 'react';
import { ChatPane } from './ChatPane.js';
import { ContextPanel } from './ContextPanel.js';
import { IChatService } from '../../services/chat/interfaces.js';
import { ContextResult, CodeSelection, OpenFile, RAGSnippet, Diagnostic } from '../../services/context/interfaces.js';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolCalls?: any[];
  toolResults?: Record<string, string>;
  timestamp: Date;
}

interface EnhancedChatPaneProps {
  chatService: IChatService;
  initialMessages?: ChatMessage[];
  onSendMessage?: (message: string) => void;
  isLoading?: boolean;
  // Context sources
  selection?: CodeSelection;
  openFiles?: OpenFile[];
  ragSnippets?: RAGSnippet[];
  diagnostics?: Diagnostic[];
  currentFile?: string;
}

export const EnhancedChatPane: React.FC<EnhancedChatPaneProps> = ({
  chatService,
  initialMessages = [],
  onSendMessage,
  isLoading = false,
  selection,
  openFiles = [],
  ragSnippets = [],
  diagnostics = [],
  currentFile
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [contextResult, setContextResult] = useState<ContextResult | null>(null);
  const [isContextCollapsed, setIsContextCollapsed] = useState(true);
  const [contextSettings, setContextSettings] = useState({
    includeSelection: true,
    includeOpenFiles: true,
    includeChatHistory: true,
    includeRAG: true,
    includeDiagnostics: true,
    maxTokens: 8000
  });

  useEffect(() => {
    // Update context sources when they change
    chatService.updateContextSources({
      selection,
      openFiles,
      ragSnippets,
      diagnostics
    });
    
    // Build initial context
    buildContext();
  }, [selection, openFiles, ragSnippets, diagnostics, currentFile]);

  const buildContext = async () => {
    try {
      const result = await chatService.buildContext({
        currentFile,
        ...contextSettings
      });
      setContextResult(result);
    } catch (error) {
      console.error('Failed to build context:', error);
    }
  };

  const handleSendMessage = async (message: string) => {
    if (!message.trim() || isLoading) return;

    // Add user message immediately for better UX
    const userMessage: ChatMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: message,
      timestamp: new Date()
    };
    setMessages(prev => [...prev, userMessage]);

    try {
      const response = await chatService.sendMessage(message, {
        currentFile,
        ...contextSettings
      });

      const assistantMessage: ChatMessage = {
        id: `assistant_${Date.now()}`,
        role: 'assistant',
        content: response.content,
        toolCalls: response.toolCalls,
        timestamp: new Date()
      };

      setMessages(prev => [...prev, assistantMessage]);

      // Update context after response
      const updatedContext = chatService.getLastContextResult();
      if (updatedContext) {
        setContextResult(updatedContext);
      }

      onSendMessage?.(message);
    } catch (error) {
      console.error('Failed to send message:', error);
      // Remove the user message on error
      setMessages(prev => prev.slice(0, -1));
    }
  };

  const handleSourceToggle = async (sourceId: string, included: boolean) => {
    if (!contextResult) return;

    // Update the source inclusion status
    const updatedSources = contextResult.sources.map(source =>
      source.id === sourceId ? { ...source, included } : source
    );

    // Update context result
    setContextResult({
      ...contextResult,
      sources: updatedSources
    });

    // Optionally rebuild context immediately
    await buildContext();
  };

  const handleContextRefresh = async () => {
    await buildContext();
  };

  const handleContextSettingsChange = (newSettings: Partial<typeof contextSettings>) => {
    setContextSettings(prev => ({ ...prev, ...newSettings }));
    // Rebuild context with new settings
    buildContext();
  };

  return (
    <div style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      height: '100vh',
      backgroundColor: '#ffffff'
    }}>
      {/* Context Panel */}
      {contextResult && (
        <div style={{ flexShrink: 0 }}>
          <ContextPanel
            contextResult={contextResult}
            onSourceToggle={handleSourceToggle}
            onRefresh={handleContextRefresh}
            isCollapsed={isContextCollapsed}
            onToggleCollapse={() => setIsContextCollapsed(!isContextCollapsed)}
          />
        </div>
      )}

      {/* Context Settings Bar */}
      {!isContextCollapsed && (
        <div style={{
          padding: '12px 16px',
          backgroundColor: '#f8fafc',
          borderBottom: '1px solid #e5e7eb',
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '12px', fontWeight: 'bold' }}>Max Tokens:</label>
            <input
              type="number"
              value={contextSettings.maxTokens}
              onChange={(e) => handleContextSettingsChange({ maxTokens: parseInt(e.target.value) })}
              style={{
                width: '80px',
                padding: '4px 8px',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '12px'
              }}
              min="1000"
              max="32000"
              step="1000"
            />
          </div>

          <div style={{ display: 'flex', gap: '12px', fontSize: '12px' }}>
            {Object.entries({
              includeSelection: '🔍 Selection',
              includeOpenFiles: '📄 Files',
              includeChatHistory: '💬 Chat',
              includeRAG: '🔗 RAG',
              includeDiagnostics: '⚠️ Issues'
            }).map(([key, label]) => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <input
                  type="checkbox"
                  checked={contextSettings[key as keyof typeof contextSettings] as boolean}
                  onChange={(e) => handleContextSettingsChange({ [key]: e.target.checked })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Chat Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <ChatPane
          messages={messages}
          onSendMessage={handleSendMessage}
          isLoading={isLoading}
        />
      </div>

      {/* Context Debug Info (Development only) */}
      {process.env.NODE_ENV === 'development' && contextResult && !isContextCollapsed && (
        <div style={{
          padding: '8px 16px',
          backgroundColor: '#f1f5f9',
          borderTop: '1px solid #e5e7eb',
          fontSize: '11px',
          color: '#64748b',
          fontFamily: 'monospace'
        }}>
          <details>
            <summary style={{ cursor: 'pointer', fontWeight: 'bold' }}>
              Debug: Context Prompt ({contextResult.tokenBudget.used} tokens)
            </summary>
            <pre style={{ 
              marginTop: '8px', 
              whiteSpace: 'pre-wrap',
              maxHeight: '200px',
              overflowY: 'auto'
            }}>
              {contextResult.prompt}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
};