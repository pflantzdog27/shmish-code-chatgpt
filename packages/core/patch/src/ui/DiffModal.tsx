import React, { useState, useEffect, useCallback } from 'react';
import { UnifiedPatch, PatchHunk, ApplyPatchResult } from '../types/index.js';
import { DiffViewer } from './DiffViewer.js';
import { HunkControls } from './HunkControls.js';

interface DiffModalProps {
  patch: UnifiedPatch;
  isOpen: boolean;
  onClose: () => void;
  onApply: (acceptedHunkIds: string[]) => Promise<ApplyPatchResult>;
  onRevert?: () => void;
  showSideBySide?: boolean;
}

export const DiffModal: React.FC<DiffModalProps> = ({
  patch,
  isOpen,
  onClose,
  onApply,
  onRevert,
  showSideBySide = true
}) => {
  const [acceptedHunks, setAcceptedHunks] = useState<Set<string>>(new Set());
  const [currentHunkIndex, setCurrentHunkIndex] = useState(0);
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'side-by-side' | 'unified'>(
    showSideBySide ? 'side-by-side' : 'unified'
  );

  // Initialize all hunks as accepted by default
  useEffect(() => {
    if (patch.hunks.length > 0) {
      setAcceptedHunks(new Set(patch.hunks.map(h => h.id)));
    }
  }, [patch]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleApplyAll();
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        setCurrentHunkIndex(prev => 
          Math.min(prev + 1, patch.hunks.length - 1)
        );
        return;
      }

      if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        setCurrentHunkIndex(prev => Math.max(prev - 1, 0));
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const currentHunk = patch.hunks[currentHunkIndex];
        if (currentHunk) {
          toggleHunk(currentHunk.id);
        }
        return;
      }

      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleAcceptAll();
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRejectAll();
        return;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentHunkIndex, patch.hunks]);

  const toggleHunk = useCallback((hunkId: string) => {
    setAcceptedHunks(prev => {
      const newSet = new Set(prev);
      if (newSet.has(hunkId)) {
        newSet.delete(hunkId);
      } else {
        newSet.add(hunkId);
      }
      return newSet;
    });
  }, []);

  const handleAcceptAll = useCallback(() => {
    setAcceptedHunks(new Set(patch.hunks.map(h => h.id)));
  }, [patch.hunks]);

  const handleRejectAll = useCallback(() => {
    setAcceptedHunks(new Set());
  }, []);

  const handleApplyAll = useCallback(async () => {
    if (acceptedHunks.size === 0) {
      setError('No hunks selected for application');
      return;
    }

    setIsApplying(true);
    setError(null);

    try {
      const result = await onApply(Array.from(acceptedHunks));
      
      if (result.success) {
        onClose();
      } else {
        setError(`Failed to apply patch: ${result.errors.join(', ')}`);
      }
    } catch (err) {
      setError(`Error applying patch: ${err}`);
    } finally {
      setIsApplying(false);
    }
  }, [acceptedHunks, onApply, onClose]);

  if (!isOpen) return null;

  const currentHunk = patch.hunks[currentHunkIndex];
  const acceptedCount = acceptedHunks.size;
  const totalCount = patch.hunks.length;

  return (
    <div className="diff-modal-overlay" style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.8)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000
    }}>
      <div className="diff-modal" style={{
        backgroundColor: 'white',
        borderRadius: '8px',
        width: '95vw',
        height: '90vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
      }}>
        {/* Header */}
        <div className="diff-modal-header" style={{
          padding: '16px 24px',
          borderBottom: '1px solid #e5e7eb',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#f9fafb'
        }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold' }}>
              Patch Preview: {patch.filePath}
            </h2>
            <p style={{ 
              margin: '4px 0 0', 
              fontSize: '14px', 
              color: '#6b7280' 
            }}>
              {acceptedCount} of {totalCount} hunks selected • 
              {patch.stats.additions} additions, {patch.stats.deletions} deletions
            </p>
          </div>
          
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <select
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as any)}
              style={{
                padding: '6px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '14px'
              }}
            >
              <option value="side-by-side">Side by Side</option>
              <option value="unified">Unified</option>
            </select>
            
            <button
              onClick={onClose}
              style={{
                padding: '8px',
                border: 'none',
                background: 'none',
                fontSize: '18px',
                cursor: 'pointer',
                borderRadius: '4px'
              }}
              title="Close (Esc)"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Safety Warnings */}
        {patch.metadata.warnings.length > 0 && (
          <div className="safety-warnings" style={{
            padding: '12px 24px',
            backgroundColor: '#fef3c7',
            borderBottom: '1px solid #f59e0b'
          }}>
            <div style={{ fontSize: '14px', fontWeight: 'bold', marginBottom: '4px' }}>
              ⚠️ Safety Warnings:
            </div>
            {patch.metadata.warnings.map((warning, i) => (
              <div key={i} style={{ fontSize: '13px', color: '#92400e' }}>
                • {warning}
              </div>
            ))}
          </div>
        )}

        {/* Error Display */}
        {error && (
          <div className="error-display" style={{
            padding: '12px 24px',
            backgroundColor: '#fee2e2',
            borderBottom: '1px solid #ef4444',
            color: '#dc2626',
            fontSize: '14px'
          }}>
            {error}
          </div>
        )}

        {/* Main Content */}
        <div className="diff-modal-content" style={{
          flex: 1,
          display: 'flex',
          overflow: 'hidden'
        }}>
          {/* Hunk List Sidebar */}
          <div className="hunk-sidebar" style={{
            width: '300px',
            borderRight: '1px solid #e5e7eb',
            backgroundColor: '#f9fafb',
            overflow: 'auto'
          }}>
            <div style={{ padding: '16px' }}>
              <h3 style={{ 
                margin: '0 0 12px', 
                fontSize: '14px', 
                fontWeight: 'bold' 
              }}>
                Changes ({totalCount})
              </h3>
              
              {patch.hunks.map((hunk, index) => (
                <HunkControls
                  key={hunk.id}
                  hunk={hunk}
                  isAccepted={acceptedHunks.has(hunk.id)}
                  isCurrent={index === currentHunkIndex}
                  onToggle={() => toggleHunk(hunk.id)}
                  onClick={() => setCurrentHunkIndex(index)}
                />
              ))}
            </div>
          </div>

          {/* Diff Viewer */}
          <div className="diff-viewer-container" style={{
            flex: 1,
            overflow: 'hidden'
          }}>
            {currentHunk && (
              <DiffViewer
                hunk={currentHunk}
                originalContent={patch.originalContent}
                modifiedContent={patch.modifiedContent}
                viewMode={viewMode}
                isAccepted={acceptedHunks.has(currentHunk.id)}
                onToggleAccept={() => toggleHunk(currentHunk.id)}
              />
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="diff-modal-footer" style={{
          padding: '16px 24px',
          borderTop: '1px solid #e5e7eb',
          backgroundColor: '#f9fafb',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ fontSize: '13px', color: '#6b7280' }}>
            <kbd>↑↓</kbd> Navigate • <kbd>Space</kbd> Toggle • <kbd>A</kbd> Accept All • <kbd>R</kbd> Reject All
          </div>
          
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              onClick={handleRejectAll}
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
              Reject All
            </button>
            
            <button
              onClick={handleAcceptAll}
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
              Accept All
            </button>
            
            {onRevert && (
              <button
                onClick={onRevert}
                disabled={isApplying}
                style={{
                  padding: '8px 16px',
                  border: '1px solid #ef4444',
                  borderRadius: '6px',
                  backgroundColor: 'white',
                  color: '#ef4444',
                  cursor: 'pointer',
                  fontSize: '14px'
                }}
              >
                Revert
              </button>
            )}
            
            <button
              onClick={handleApplyAll}
              disabled={isApplying || acceptedHunks.size === 0}
              style={{
                padding: '8px 16px',
                border: 'none',
                borderRadius: '6px',
                backgroundColor: isApplying || acceptedHunks.size === 0 ? '#d1d5db' : '#3b82f6',
                color: 'white',
                cursor: isApplying || acceptedHunks.size === 0 ? 'not-allowed' : 'pointer',
                fontSize: '14px',
                fontWeight: 'bold'
              }}
              title="Apply Selected (Cmd/Ctrl+Enter)"
            >
              {isApplying ? 'Applying...' : `Apply ${acceptedCount} hunks`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};