import React, { useState, useEffect } from 'react';
import { DiffModal } from '@shmish-code/patch';
import { UnifiedPatch } from '@shmish-code/patch';
import { CodeActionContext } from '../types/index.js';

interface CodeActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  actionType: 'explain' | 'refactor' | 'test' | 'docstring' | 'fix';
  context: CodeActionContext;
  result: {
    explanation: string;
    patch: UnifiedPatch;
    preview?: string;
    confidence?: number;
    testFilePath?: string;
  };
  onApply: (acceptedHunkIds: string[]) => Promise<any>;
}

export const CodeActionModal: React.FC<CodeActionModalProps> = ({
  isOpen,
  onClose,
  actionType,
  context,
  result,
  onApply
}) => {
  const [showDiffModal, setShowDiffModal] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
  }, [isOpen]);

  const getActionTitle = () => {
    const titles = {
      explain: '🧠 Code Explanation',
      refactor: '⚡ Code Refactoring',
      test: '🧪 Unit Test Generation',
      docstring: '📝 Documentation Generation',
      fix: '🔧 Error Fix'
    };
    return titles[actionType];
  };

  const getActionIcon = () => {
    const icons = {
      explain: '🧠',
      refactor: '⚡',
      test: '🧪',
      docstring: '📝',
      fix: '🔧'
    };
    return icons[actionType];
  };

  const handleShowDiff = () => {
    setShowDiffModal(true);
  };

  const handleApplyPatch = async (acceptedHunkIds: string[]) => {
    setIsApplying(true);
    setError(null);

    try {
      const applyResult = await onApply(acceptedHunkIds);
      
      if (applyResult.success) {
        setShowDiffModal(false);
        onClose();
        return applyResult;
      } else {
        setError(applyResult.error || 'Failed to apply patch');
        return applyResult;
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error occurred';
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setIsApplying(false);
    }
  };

  const handleDirectApply = async () => {
    if (!result.patch) return;
    
    const allHunkIds = result.patch.hunks.map(h => h.id);
    await handleApplyPatch(allHunkIds);
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="code-action-modal-overlay" style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000
      }}>
        <div className="code-action-modal" style={{
          backgroundColor: 'white',
          borderRadius: '12px',
          width: '90vw',
          maxWidth: '800px',
          maxHeight: '80vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
        }}>
          {/* Header */}
          <div className="modal-header" style={{
            padding: '20px 24px',
            borderBottom: '1px solid #e5e7eb',
            backgroundColor: '#f9fafb',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div>
              <h2 style={{ 
                margin: '0 0 8px', 
                fontSize: '20px', 
                fontWeight: 'bold',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                {getActionIcon()} {getActionTitle()}
              </h2>
              <p style={{ 
                margin: 0, 
                fontSize: '14px', 
                color: '#6b7280' 
              }}>
                {context.filePath} • Lines {context.selection.startLine}-{context.selection.endLine}
                {result.confidence && (
                  <span style={{ marginLeft: '8px' }}>
                    • Confidence: {Math.round(result.confidence * 100)}%
                  </span>
                )}
              </p>
            </div>
            
            <button
              onClick={onClose}
              style={{
                padding: '8px',
                border: 'none',
                background: 'none',
                fontSize: '18px',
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
          <div className="modal-content" style={{
            flex: 1,
            overflow: 'auto',
            padding: '24px'
          }}>
            {/* Explanation */}
            {actionType === 'explain' ? (
              <div className="explanation-content">
                <div style={{
                  backgroundColor: '#f3f4f6',
                  padding: '16px',
                  borderRadius: '8px',
                  marginBottom: '16px'
                }}>
                  <h3 style={{ margin: '0 0 12px', fontSize: '16px' }}>Explanation</h3>
                  <div style={{ 
                    fontSize: '14px', 
                    lineHeight: '1.6',
                    whiteSpace: 'pre-wrap'
                  }}>
                    {result.explanation}
                  </div>
                </div>
              </div>
            ) : (
              /* Code changes */
              <div className="code-changes">
                <div style={{
                  backgroundColor: '#f3f4f6',
                  padding: '16px',
                  borderRadius: '8px',
                  marginBottom: '16px'
                }}>
                  <h3 style={{ margin: '0 0 12px', fontSize: '16px' }}>
                    {actionType === 'test' ? 'Generated Test' : 
                     actionType === 'docstring' ? 'Documentation' :
                     actionType === 'fix' ? 'Error Fix' : 'Refactored Code'}
                  </h3>
                  <div style={{ fontSize: '14px', marginBottom: '12px' }}>
                    {result.explanation}
                  </div>
                  
                  {result.testFilePath && (
                    <div style={{ 
                      fontSize: '12px', 
                      color: '#6b7280',
                      marginBottom: '12px'
                    }}>
                      Test file: {result.testFilePath}
                    </div>
                  )}
                </div>

                {/* Preview */}
                {result.preview && (
                  <div style={{
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    marginBottom: '16px'
                  }}>
                    <div style={{
                      backgroundColor: '#f9fafb',
                      padding: '8px 16px',
                      fontSize: '12px',
                      fontWeight: 'bold',
                      borderBottom: '1px solid #e5e7eb'
                    }}>
                      Preview
                    </div>
                    <pre style={{
                      margin: 0,
                      padding: '16px',
                      fontSize: '13px',
                      fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
                      backgroundColor: '#fafafa',
                      overflow: 'auto',
                      maxHeight: '300px'
                    }}>
                      {result.preview}
                    </pre>
                  </div>
                )}

                {/* Statistics */}
                {result.patch && (
                  <div style={{
                    display: 'flex',
                    gap: '16px',
                    fontSize: '12px',
                    color: '#6b7280',
                    marginBottom: '16px'
                  }}>
                    <span>
                      <strong>{result.patch.stats.additions}</strong> additions
                    </span>
                    <span>
                      <strong>{result.patch.stats.deletions}</strong> deletions
                    </span>
                    <span>
                      <strong>{result.patch.hunks.length}</strong> hunks
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Error display */}
            {error && (
              <div style={{
                backgroundColor: '#fee2e2',
                border: '1px solid #fecaca',
                borderRadius: '6px',
                padding: '12px',
                marginTop: '16px',
                fontSize: '14px',
                color: '#dc2626'
              }}>
                <strong>Error:</strong> {error}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="modal-footer" style={{
            padding: '20px 24px',
            borderTop: '1px solid #e5e7eb',
            backgroundColor: '#f9fafb',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div style={{ fontSize: '12px', color: '#6b7280' }}>
              {actionType !== 'explain' && result.patch && (
                <>
                  💡 Use "Review Changes" to see detailed diff before applying
                </>
              )}
            </div>
            
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={onClose}
                disabled={isApplying}
                style={{
                  padding: '8px 16px',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  backgroundColor: 'white',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
              >
                Close
              </button>
              
              {actionType !== 'explain' && result.patch && (
                <>
                  <button
                    onClick={handleShowDiff}
                    disabled={isApplying}
                    style={{
                      padding: '8px 16px',
                      border: '1px solid #3b82f6',
                      borderRadius: '6px',
                      backgroundColor: 'white',
                      color: '#3b82f6',
                      cursor: 'pointer',
                      fontSize: '14px'
                    }}
                  >
                    Review Changes
                  </button>
                  
                  <button
                    onClick={handleDirectApply}
                    disabled={isApplying}
                    style={{
                      padding: '8px 16px',
                      border: 'none',
                      borderRadius: '6px',
                      backgroundColor: isApplying ? '#d1d5db' : '#10b981',
                      color: 'white',
                      cursor: isApplying ? 'not-allowed' : 'pointer',
                      fontSize: '14px',
                      fontWeight: 'bold'
                    }}
                  >
                    {isApplying ? 'Applying...' : 'Apply All'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Diff Modal */}
      {showDiffModal && result.patch && (
        <DiffModal
          patch={result.patch}
          isOpen={showDiffModal}
          onClose={() => setShowDiffModal(false)}
          onApply={handleApplyPatch}
          showSideBySide={true}
        />
      )}
    </>
  );
};