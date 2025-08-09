import React, { useState, useEffect } from 'react';
import { SelectionToPromptContext } from '../types/index.js';
import { SelectionToPromptService } from '../core/selection-to-prompt.js';

interface SelectionToPromptPanelProps {
  isOpen: boolean;
  context: SelectionToPromptContext;
  onClose: () => void;
  onSend: (prompt: string, context: SelectionToPromptContext) => void;
  selectionService: SelectionToPromptService;
}

export const SelectionToPromptPanel: React.FC<SelectionToPromptPanelProps> = ({
  isOpen,
  context,
  onClose,
  onSend,
  selectionService
}) => {
  const [selectedTemplate, setSelectedTemplate] = useState<string>('default');
  const [customMessage, setCustomMessage] = useState<string>('');
  const [generatedPrompt, setGeneratedPrompt] = useState<string>('');
  const [showFullPrompt, setShowFullPrompt] = useState(false);

  const quickPrompts = selectionService.getQuickPrompts();

  useEffect(() => {
    if (isOpen && context) {
      updatePromptPreview();
    }
  }, [isOpen, context, selectedTemplate, customMessage]);

  const updatePromptPreview = () => {
    const template = selectedTemplate === 'default' 
      ? undefined 
      : quickPrompts.find(p => p.name.toLowerCase() === selectedTemplate.toLowerCase())?.template;

    const prompt = selectionService.formatAsPrompt(context, template);
    setGeneratedPrompt(prompt);
  };

  const handleSend = () => {
    const finalPrompt = customMessage.trim() 
      ? `${customMessage}\n\n${generatedPrompt}` 
      : generatedPrompt;
    
    onSend(finalPrompt, context);
  };

  const getLanguageIcon = (language: string): string => {
    const icons: Record<string, string> = {
      typescript: '🟦',
      javascript: '🟨',
      python: '🐍',
      java: '☕',
      csharp: '🔷',
      go: '🐹',
      rust: '🦀',
      cpp: '⚡',
      c: '🔧'
    };
    return icons[language] || '📝';
  };

  if (!isOpen) return null;

  return (
    <div className="selection-to-prompt-overlay" style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      display: 'flex',
      alignItems: 'flex-end',
      justifyContent: 'center',
      zIndex: 1100,
      padding: '20px'
    }}>
      <div className="selection-to-prompt-panel" style={{
        backgroundColor: 'white',
        borderRadius: '12px 12px 0 0',
        width: '100%',
        maxWidth: '900px',
        maxHeight: '80vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 -10px 40px rgba(0, 0, 0, 0.2)',
        transform: 'translateY(0)',
        transition: 'transform 0.3s ease'
      }}>
        {/* Header */}
        <div className="panel-header" style={{
          padding: '16px 20px',
          borderBottom: '1px solid #e5e7eb',
          backgroundColor: '#f9fafb',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '20px' }}>💬</span>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 'bold' }}>
                Send to Chat
              </h3>
              <p style={{ 
                margin: '2px 0 0', 
                fontSize: '12px', 
                color: '#6b7280',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                {getLanguageIcon(context.fileInfo.language)}
                {context.fileInfo.path} • 
                Lines {context.selection.startLine}-{context.selection.endLine} • 
                {context.selection.text.length} chars
              </p>
            </div>
          </div>
          
          <button
            onClick={onClose}
            style={{
              padding: '6px',
              border: 'none',
              background: 'none',
              fontSize: '16px',
              cursor: 'pointer',
              borderRadius: '4px',
              color: '#6b7280'
            }}
            title="Close"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="panel-content" style={{
          flex: 1,
          display: 'flex',
          overflow: 'hidden'
        }}>
          {/* Left side - Template selection */}
          <div className="template-selector" style={{
            width: '250px',
            borderRight: '1px solid #e5e7eb',
            backgroundColor: '#fafafa',
            overflow: 'auto'
          }}>
            <div style={{ padding: '16px' }}>
              <h4 style={{ 
                margin: '0 0 12px', 
                fontSize: '14px', 
                fontWeight: 'bold',
                color: '#374151'
              }}>
                Quick Prompts
              </h4>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <button
                  onClick={() => setSelectedTemplate('default')}
                  style={{
                    padding: '8px 12px',
                    border: 'none',
                    borderRadius: '6px',
                    backgroundColor: selectedTemplate === 'default' ? '#3b82f6' : 'transparent',
                    color: selectedTemplate === 'default' ? 'white' : '#374151',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: '13px',
                    fontWeight: selectedTemplate === 'default' ? 'bold' : 'normal'
                  }}
                >
                  📝 Default
                </button>
                
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt.name}
                    onClick={() => setSelectedTemplate(prompt.name.toLowerCase())}
                    style={{
                      padding: '8px 12px',
                      border: 'none',
                      borderRadius: '6px',
                      backgroundColor: selectedTemplate === prompt.name.toLowerCase() ? '#3b82f6' : 'transparent',
                      color: selectedTemplate === prompt.name.toLowerCase() ? 'white' : '#374151',
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontSize: '13px',
                      fontWeight: selectedTemplate === prompt.name.toLowerCase() ? 'bold' : 'normal'
                    }}
                    title={prompt.description}
                  >
                    {prompt.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right side - Prompt editing */}
          <div className="prompt-editor" style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            {/* Custom message input */}
            <div style={{ padding: '16px', borderBottom: '1px solid #e5e7eb' }}>
              <label style={{ 
                display: 'block', 
                fontSize: '13px', 
                fontWeight: 'bold',
                marginBottom: '6px',
                color: '#374151'
              }}>
                Additional Message (Optional)
              </label>
              <textarea
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Add any specific questions or context..."
                style={{
                  width: '100%',
                  minHeight: '60px',
                  padding: '8px 12px',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  fontSize: '14px',
                  fontFamily: 'inherit',
                  resize: 'vertical',
                  outline: 'none'
                }}
              />
            </div>

            {/* Generated prompt preview */}
            <div style={{ 
              flex: 1, 
              padding: '16px',
              overflow: 'auto',
              backgroundColor: '#fafafa'
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '8px'
              }}>
                <label style={{ 
                  fontSize: '13px', 
                  fontWeight: 'bold',
                  color: '#374151'
                }}>
                  Generated Prompt Preview
                </label>
                <button
                  onClick={() => setShowFullPrompt(!showFullPrompt)}
                  style={{
                    padding: '4px 8px',
                    border: '1px solid #d1d5db',
                    borderRadius: '4px',
                    backgroundColor: 'white',
                    fontSize: '11px',
                    cursor: 'pointer'
                  }}
                >
                  {showFullPrompt ? 'Collapse' : 'Expand'}
                </button>
              </div>
              
              <div style={{
                backgroundColor: 'white',
                border: '1px solid #e5e7eb',
                borderRadius: '6px',
                padding: '12px',
                fontSize: '13px',
                fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
                lineHeight: '1.4',
                maxHeight: showFullPrompt ? 'none' : '200px',
                overflow: showFullPrompt ? 'visible' : 'hidden',
                whiteSpace: 'pre-wrap',
                position: 'relative'
              }}>
                {generatedPrompt}
                
                {!showFullPrompt && generatedPrompt.length > 500 && (
                  <div style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: '40px',
                    background: 'linear-gradient(transparent, white)',
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'center',
                    paddingBottom: '8px',
                    fontSize: '11px',
                    color: '#6b7280'
                  }}>
                    Click "Expand" to see full prompt
                  </div>
                )}
              </div>
              
              <div style={{
                marginTop: '8px',
                fontSize: '11px',
                color: '#6b7280'
              }}>
                {generatedPrompt.split('\n').length} lines • {generatedPrompt.length} characters
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="panel-footer" style={{
          padding: '16px 20px',
          borderTop: '1px solid #e5e7eb',
          backgroundColor: '#f9fafb',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>
            💡 This will send the selected code with context to the chat
          </div>
          
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              onClick={onClose}
              style={{
                padding: '8px 16px',
                border: '1px solid #d1d5db',
                borderRadius: '6px',
                backgroundColor: 'white',
                cursor: 'pointer',
                fontSize: '14px'
              }}
            >
              Cancel
            </button>
            
            <button
              onClick={handleSend}
              style={{
                padding: '8px 16px',
                border: 'none',
                borderRadius: '6px',
                backgroundColor: '#3b82f6',
                color: 'white',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: 'bold'
              }}
            >
              Send to Chat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};