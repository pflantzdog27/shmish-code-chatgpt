import React, { useMemo } from 'react';
import { PatchHunk, PatchLine } from '../types/index.js';

interface DiffViewerProps {
  hunk: PatchHunk;
  originalContent: string;
  modifiedContent: string;
  viewMode: 'side-by-side' | 'unified';
  isAccepted: boolean;
  onToggleAccept: () => void;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  hunk,
  originalContent,
  modifiedContent,
  viewMode,
  isAccepted,
  onToggleAccept
}) => {
  const { leftLines, rightLines } = useMemo(() => {
    if (viewMode === 'unified') {
      return { leftLines: [], rightLines: [] };
    }

    const left: Array<{ content: string; lineNumber?: number; type: string }> = [];
    const right: Array<{ content: string; lineNumber?: number; type: string }> = [];

    let leftLineNum = hunk.oldStart;
    let rightLineNum = hunk.newStart;

    for (const line of hunk.lines) {
      switch (line.type) {
        case 'context':
          left.push({
            content: line.content,
            lineNumber: leftLineNum++,
            type: 'context'
          });
          right.push({
            content: line.content,
            lineNumber: rightLineNum++,
            type: 'context'
          });
          break;
        
        case 'remove':
          left.push({
            content: line.content,
            lineNumber: leftLineNum++,
            type: 'remove'
          });
          right.push({
            content: '',
            type: 'empty'
          });
          break;
        
        case 'add':
          left.push({
            content: '',
            type: 'empty'
          });
          right.push({
            content: line.content,
            lineNumber: rightLineNum++,
            type: 'add'
          });
          break;
      }
    }

    return { leftLines: left, rightLines: right };
  }, [hunk, viewMode]);

  const getLineBackgroundColor = (type: string, isAccepted: boolean) => {
    if (!isAccepted && (type === 'add' || type === 'remove')) {
      return type === 'add' ? '#fdf2f8' : '#fef7f0'; // Muted colors when not accepted
    }
    
    switch (type) {
      case 'add': return '#dcfce7';
      case 'remove': return '#fee2e2';
      case 'context': return 'transparent';
      case 'empty': return '#f9fafb';
      default: return 'transparent';
    }
  };

  const getLineTextColor = (type: string, isAccepted: boolean) => {
    if (!isAccepted && (type === 'add' || type === 'remove')) {
      return '#9ca3af'; // Gray out when not accepted
    }
    
    switch (type) {
      case 'add': return '#166534';
      case 'remove': return '#dc2626';
      case 'context': return '#374151';
      default: return '#374151';
    }
  };

  const lineStyle = {
    fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
    fontSize: '13px',
    lineHeight: '1.5',
    padding: '2px 8px',
    margin: 0,
    whiteSpace: 'pre' as const,
    borderLeft: '3px solid transparent'
  };

  const getLinePrefix = (type: string) => {
    switch (type) {
      case 'add': return '+';
      case 'remove': return '-';
      case 'context': return ' ';
      default: return '';
    }
  };

  if (viewMode === 'unified') {
    return (
      <div className="unified-diff-viewer" style={{
        height: '100%',
        overflow: 'auto',
        backgroundColor: 'white'
      }}>
        <div className="hunk-header" style={{
          padding: '12px 16px',
          backgroundColor: '#f3f4f6',
          borderBottom: '1px solid #e5e7eb',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          position: 'sticky',
          top: 0,
          zIndex: 1
        }}>
          <div style={{
            fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
            fontSize: '13px',
            color: '#6b7280'
          }}>
            @@ -{hunk.oldStart},{hunk.oldLines} +{hunk.newStart},{hunk.newLines} @@
            {hunk.context && <span style={{ marginLeft: '8px' }}>{hunk.context}</span>}
          </div>
          
          <button
            onClick={onToggleAccept}
            style={{
              padding: '4px 12px',
              border: 'none',
              borderRadius: '4px',
              backgroundColor: isAccepted ? '#10b981' : '#6b7280',
              color: 'white',
              fontSize: '12px',
              cursor: 'pointer'
            }}
          >
            {isAccepted ? '✓ Accepted' : '✗ Rejected'}
          </button>
        </div>

        <div className="diff-lines">
          {hunk.lines.map((line, index) => (
            <div
              key={index}
              style={{
                ...lineStyle,
                backgroundColor: getLineBackgroundColor(line.type, isAccepted),
                color: getLineTextColor(line.type, isAccepted),
                borderLeftColor: line.type === 'add' ? '#10b981' : 
                                line.type === 'remove' ? '#ef4444' : 'transparent'
              }}
            >
              <span style={{ 
                display: 'inline-block', 
                width: '20px',
                color: '#9ca3af',
                userSelect: 'none'
              }}>
                {line.oldLineNumber || ''}
              </span>
              <span style={{ 
                display: 'inline-block', 
                width: '20px',
                color: '#9ca3af',
                marginRight: '8px',
                userSelect: 'none'
              }}>
                {line.newLineNumber || ''}
              </span>
              <span style={{ 
                color: line.type === 'add' ? '#10b981' : 
                      line.type === 'remove' ? '#ef4444' : '#9ca3af',
                marginRight: '8px',
                userSelect: 'none'
              }}>
                {getLinePrefix(line.type)}
              </span>
              {line.content}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Side-by-side view
  return (
    <div className="side-by-side-diff-viewer" style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: 'white'
    }}>
      <div className="hunk-header" style={{
        padding: '12px 16px',
        backgroundColor: '#f3f4f6',
        borderBottom: '1px solid #e5e7eb',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        <div style={{
          fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
          fontSize: '13px',
          color: '#6b7280'
        }}>
          @@ -{hunk.oldStart},{hunk.oldLines} +{hunk.newStart},{hunk.newLines} @@
          {hunk.context && <span style={{ marginLeft: '8px' }}>{hunk.context}</span>}
        </div>
        
        <button
          onClick={onToggleAccept}
          style={{
            padding: '4px 12px',
            border: 'none',
            borderRadius: '4px',
            backgroundColor: isAccepted ? '#10b981' : '#6b7280',
            color: 'white',
            fontSize: '12px',
            cursor: 'pointer'
          }}
        >
          {isAccepted ? '✓ Accepted' : '✗ Rejected'}
        </button>
      </div>

      <div className="side-by-side-content" style={{
        flex: 1,
        display: 'flex',
        overflow: 'auto'
      }}>
        {/* Left side (original) */}
        <div className="diff-left" style={{
          flex: 1,
          borderRight: '1px solid #e5e7eb',
          overflow: 'auto'
        }}>
          <div className="diff-header" style={{
            padding: '8px 16px',
            backgroundColor: '#fef2f2',
            borderBottom: '1px solid #fecaca',
            fontSize: '13px',
            fontWeight: 'bold',
            color: '#dc2626',
            position: 'sticky',
            top: 0,
            zIndex: 1
          }}>
            Original
          </div>
          
          <div className="diff-lines">
            {leftLines.map((line, index) => (
              <div
                key={index}
                style={{
                  ...lineStyle,
                  backgroundColor: getLineBackgroundColor(line.type, isAccepted),
                  color: getLineTextColor(line.type, isAccepted),
                  minHeight: '21px',
                  borderLeftColor: line.type === 'remove' ? '#ef4444' : 'transparent'
                }}
              >
                {line.type !== 'empty' && (
                  <>
                    <span style={{ 
                      display: 'inline-block', 
                      width: '30px',
                      color: '#9ca3af',
                      userSelect: 'none',
                      textAlign: 'right',
                      marginRight: '8px'
                    }}>
                      {line.lineNumber || ''}
                    </span>
                    {line.content}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right side (modified) */}
        <div className="diff-right" style={{
          flex: 1,
          overflow: 'auto'
        }}>
          <div className="diff-header" style={{
            padding: '8px 16px',
            backgroundColor: '#f0fdf4',
            borderBottom: '1px solid #bbf7d0',
            fontSize: '13px',
            fontWeight: 'bold',
            color: '#166534',
            position: 'sticky',
            top: 0,
            zIndex: 1
          }}>
            Modified
          </div>
          
          <div className="diff-lines">
            {rightLines.map((line, index) => (
              <div
                key={index}
                style={{
                  ...lineStyle,
                  backgroundColor: getLineBackgroundColor(line.type, isAccepted),
                  color: getLineTextColor(line.type, isAccepted),
                  minHeight: '21px',
                  borderLeftColor: line.type === 'add' ? '#10b981' : 'transparent'
                }}
              >
                {line.type !== 'empty' && (
                  <>
                    <span style={{ 
                      display: 'inline-block', 
                      width: '30px',
                      color: '#9ca3af',
                      userSelect: 'none',
                      textAlign: 'right',
                      marginRight: '8px'
                    }}>
                      {line.lineNumber || ''}
                    </span>
                    {line.content}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};