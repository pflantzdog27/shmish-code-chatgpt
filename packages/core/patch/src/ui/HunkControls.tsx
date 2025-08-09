import React from 'react';
import { PatchHunk } from '../types/index.js';

interface HunkControlsProps {
  hunk: PatchHunk;
  isAccepted: boolean;
  isCurrent: boolean;
  onToggle: () => void;
  onClick: () => void;
}

export const HunkControls: React.FC<HunkControlsProps> = ({
  hunk,
  isAccepted,
  isCurrent,
  onToggle,
  onClick
}) => {
  const additions = hunk.lines.filter(l => l.type === 'add').length;
  const deletions = hunk.lines.filter(l => l.type === 'remove').length;

  return (
    <div 
      className={`hunk-control ${isCurrent ? 'current' : ''}`}
      onClick={onClick}
      style={{
        padding: '12px',
        margin: '4px 0',
        borderRadius: '6px',
        border: `2px solid ${isCurrent ? '#3b82f6' : 'transparent'}`,
        backgroundColor: isCurrent ? '#eff6ff' : isAccepted ? '#f0fdf4' : '#fef2f2',
        cursor: 'pointer',
        transition: 'all 0.2s ease'
      }}
    >
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '8px'
      }}>
        <div style={{
          fontSize: '12px',
          fontWeight: 'bold',
          color: isCurrent ? '#1d4ed8' : '#374151'
        }}>
          Lines {hunk.oldStart}-{hunk.oldStart + hunk.oldLines - 1}
        </div>
        
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          style={{
            width: '18px',
            height: '18px',
            border: `2px solid ${isAccepted ? '#10b981' : '#d1d5db'}`,
            borderRadius: '3px',
            backgroundColor: isAccepted ? '#10b981' : 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            fontSize: '12px',
            color: 'white'
          }}
          title={isAccepted ? 'Click to reject' : 'Click to accept'}
        >
          {isAccepted && '✓'}
        </button>
      </div>

      <div style={{
        fontSize: '11px',
        color: '#6b7280',
        marginBottom: '6px'
      }}>
        {hunk.context && (
          <div style={{
            fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
            backgroundColor: '#f9fafb',
            padding: '2px 6px',
            borderRadius: '3px',
            marginBottom: '4px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}>
            {hunk.context}
          </div>
        )}
      </div>

      <div style={{
        display: 'flex',
        gap: '8px',
        fontSize: '11px'
      }}>
        {additions > 0 && (
          <span style={{
            color: '#059669',
            backgroundColor: '#d1fae5',
            padding: '2px 6px',
            borderRadius: '3px',
            fontWeight: 'bold'
          }}>
            +{additions}
          </span>
        )}
        
        {deletions > 0 && (
          <span style={{
            color: '#dc2626',
            backgroundColor: '#fee2e2',
            padding: '2px 6px',
            borderRadius: '3px',
            fontWeight: 'bold'
          }}>
            -{deletions}
          </span>
        )}

        {additions === 0 && deletions === 0 && (
          <span style={{
            color: '#6b7280',
            backgroundColor: '#f3f4f6',
            padding: '2px 6px',
            borderRadius: '3px'
          }}>
            context
          </span>
        )}
      </div>

      {/* Preview of first few changed lines */}
      <div style={{
        marginTop: '8px',
        fontSize: '11px',
        fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace'
      }}>
        {hunk.lines.slice(0, 3).map((line, index) => (
          <div
            key={index}
            style={{
              color: line.type === 'add' ? '#059669' : 
                    line.type === 'remove' ? '#dc2626' : '#6b7280',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              opacity: line.type === 'context' ? 0.7 : 1
            }}
          >
            {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
            {line.content.slice(0, 30)}
            {line.content.length > 30 && '...'}
          </div>
        ))}
        
        {hunk.lines.length > 3 && (
          <div style={{
            color: '#9ca3af',
            fontStyle: 'italic',
            marginTop: '2px'
          }}>
            ... {hunk.lines.length - 3} more lines
          </div>
        )}
      </div>
    </div>
  );
};