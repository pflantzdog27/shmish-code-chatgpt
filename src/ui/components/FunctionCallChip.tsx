import React, { useState } from 'react';
import { LLMToolCall } from '../../services/tools/resolver.js';

interface FunctionCallChipProps {
  toolCall: LLMToolCall;
  result?: string;
  isLoading?: boolean;
  error?: string;
}

export const FunctionCallChip: React.FC<FunctionCallChipProps> = ({
  toolCall,
  result,
  isLoading,
  error
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const getStatusColor = () => {
    if (isLoading) return '#fbbf24'; // yellow
    if (error) return '#ef4444'; // red
    if (result) return '#10b981'; // green
    return '#6b7280'; // gray
  };

  const getStatusIcon = () => {
    if (isLoading) return '⏳';
    if (error) return '❌';
    if (result) return '✅';
    return '🔧';
  };

  const formatArguments = () => {
    try {
      const args = JSON.parse(toolCall.function.arguments);
      return Object.entries(args)
        .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
        .join(', ');
    } catch {
      return toolCall.function.arguments;
    }
  };

  return (
    <div className="function-call-chip" style={{ 
      border: `1px solid ${getStatusColor()}`,
      borderRadius: '8px',
      padding: '8px 12px',
      margin: '4px 0',
      backgroundColor: isExpanded ? '#f9fafb' : 'transparent',
      cursor: 'pointer',
      transition: 'all 0.2s ease'
    }}>
      <div 
        onClick={() => setIsExpanded(!isExpanded)}
        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
      >
        <span style={{ fontSize: '14px' }}>{getStatusIcon()}</span>
        <span style={{ 
          fontWeight: 'bold', 
          color: getStatusColor(),
          fontSize: '14px'
        }}>
          {toolCall.function.name}
        </span>
        <span style={{ 
          color: '#6b7280', 
          fontSize: '12px',
          flex: 1,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}>
          {formatArguments()}
        </span>
        <span style={{ fontSize: '12px' }}>
          {isExpanded ? '▼' : '▶'}
        </span>
      </div>

      {isExpanded && (
        <div style={{ 
          marginTop: '8px', 
          padding: '8px',
          backgroundColor: '#f3f4f6',
          borderRadius: '4px'
        }}>
          <div style={{ marginBottom: '8px' }}>
            <strong style={{ fontSize: '12px' }}>Arguments:</strong>
            <pre style={{ 
              fontSize: '11px',
              margin: '4px 0',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word'
            }}>
              {JSON.stringify(JSON.parse(toolCall.function.arguments), null, 2)}
            </pre>
          </div>

          {isLoading && (
            <div style={{ fontSize: '12px', color: '#6b7280' }}>
              Executing...
            </div>
          )}

          {error && (
            <div style={{ fontSize: '12px', color: '#ef4444' }}>
              <strong>Error:</strong> {error}
            </div>
          )}

          {result && (
            <div>
              <strong style={{ fontSize: '12px' }}>Result:</strong>
              <pre style={{
                fontSize: '11px',
                margin: '4px 0',
                maxHeight: '200px',
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word'
              }}>
                {result}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};