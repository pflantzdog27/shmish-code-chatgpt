import React, { useState, useEffect } from 'react';
import { 
  IFixWorkflowService, 
  FixWorkflowStatus, 
  FixWorkflowResult,
  WorkflowPhase,
  TokenCost 
} from '../../services/lsp/interfaces.js';
import { Button } from './Button.js';

interface FixWithAIButtonProps {
  workflowService: IFixWorkflowService;
  onWorkflowComplete?: (result: FixWorkflowResult) => void;
  onStatusChange?: (status: FixWorkflowStatus) => void;
  disabled?: boolean;
  targetFiles?: string[];
  maxRetries?: number;
  dryRun?: boolean;
}

export const FixWithAIButton: React.FC<FixWithAIButtonProps> = ({
  workflowService,
  onWorkflowComplete,
  onStatusChange,
  disabled = false,
  targetFiles = [],
  maxRetries = 3,
  dryRun = false
}) => {
  const [status, setStatus] = useState<FixWorkflowStatus>(workflowService.getWorkflowStatus());
  const [showDetails, setShowDetails] = useState(false);
  const [lastResult, setLastResult] = useState<FixWorkflowResult | null>(null);

  useEffect(() => {
    // Poll for status updates
    const interval = setInterval(() => {
      const currentStatus = workflowService.getWorkflowStatus();
      setStatus(currentStatus);
      onStatusChange?.(currentStatus);
    }, 500);

    return () => clearInterval(interval);
  }, [workflowService, onStatusChange]);

  const handleFixClick = async () => {
    if (status.isRunning) {
      workflowService.cancelWorkflow();
      return;
    }

    try {
      setShowDetails(true);
      setLastResult(null);
      
      const result = await workflowService.runFixWorkflow({
        maxRetries,
        dryRun,
        targetFiles,
        includeTests: true,
        backoffMultiplier: 2,
        initialDelayMs: 1000,
        maxDelayMs: 30000
      });

      setLastResult(result);
      onWorkflowComplete?.(result);
    } catch (error) {
      console.error('Fix workflow failed:', error);
    }
  };

  const getButtonText = () => {
    if (status.isRunning) {
      return `Cancel (${Math.round(status.progress)}%)`;
    }
    return dryRun ? 'Preview Fixes' : 'Fix with AI';
  };

  const getButtonVariant = (): 'primary' | 'secondary' | 'danger' => {
    if (status.isRunning) return 'danger';
    return dryRun ? 'secondary' : 'primary';
  };

  const phaseIcons: Record<WorkflowPhase, string> = {
    [WorkflowPhase.Initializing]: '🔄',
    [WorkflowPhase.CollectingDiagnostics]: '🔍',
    [WorkflowPhase.GeneratingFixes]: '🤖',
    [WorkflowPhase.ApplyingFixes]: '✏️',
    [WorkflowPhase.RunningTests]: '🧪',
    [WorkflowPhase.Validating]: '✅',
    [WorkflowPhase.Complete]: '🎉',
    [WorkflowPhase.Error]: '❌'
  };

  return (
    <div style={{ 
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      backgroundColor: 'white',
      padding: '12px'
    }}>
      {/* Main Button */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: showDetails ? '12px' : '0' }}>
        <Button
          onClick={handleFixClick}
          disabled={disabled}
          variant={getButtonVariant()}
          style={{ minWidth: '120px' }}
        >
          {getButtonText()}
        </Button>
        
        {status.isRunning && (
          <div style={{ fontSize: '12px', color: '#6b7280' }}>
            {phaseIcons[status.phase]} {status.currentActivity}
          </div>
        )}

        {!status.isRunning && (
          <button
            onClick={() => setShowDetails(!showDetails)}
            style={{
              background: 'none',
              border: 'none',
              color: '#3b82f6',
              fontSize: '12px',
              cursor: 'pointer',
              padding: '4px'
            }}
          >
            {showDetails ? '▼ Less' : '▶ Details'}
          </button>
        )}
      </div>

      {/* Progress Bar */}
      {status.isRunning && (
        <div style={{ marginBottom: '8px' }}>
          <div style={{
            width: '100%',
            height: '4px',
            backgroundColor: '#e5e7eb',
            borderRadius: '2px',
            overflow: 'hidden'
          }}>
            <div
              style={{
                width: `${status.progress}%`,
                height: '100%',
                backgroundColor: status.phase === WorkflowPhase.Error ? '#dc2626' : '#3b82f6',
                transition: 'width 0.3s ease'
              }}
            />
          </div>
        </div>
      )}

      {/* Detailed Status */}
      {showDetails && (
        <div style={{ 
          borderTop: '1px solid #f3f4f6', 
          paddingTop: '12px',
          fontSize: '12px'
        }}>
          {status.isRunning ? (
            <WorkflowProgress status={status} />
          ) : lastResult ? (
            <WorkflowResults result={lastResult} />
          ) : (
            <WorkflowInfo 
              maxRetries={maxRetries}
              dryRun={dryRun}
              targetFiles={targetFiles}
            />
          )}
        </div>
      )}
    </div>
  );
};

const WorkflowProgress: React.FC<{ status: FixWorkflowStatus }> = ({ status }) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 'bold' }}>
          Iteration {status.currentIteration} of {status.totalIterations}
        </span>
        <span style={{ color: '#6b7280' }}>
          {Math.round(status.progress)}% complete
        </span>
      </div>
      
      <div style={{ 
        padding: '8px',
        backgroundColor: '#f8fafc',
        borderRadius: '4px',
        borderLeft: '3px solid #3b82f6'
      }}>
        <div style={{ fontWeight: 'bold', marginBottom: '2px' }}>
          Phase: {status.phase}
        </div>
        <div style={{ color: '#6b7280' }}>
          {status.currentActivity}
        </div>
      </div>

      {status.estimatedTimeRemaining && (
        <div style={{ color: '#6b7280', textAlign: 'center' }}>
          Estimated time remaining: {Math.ceil(status.estimatedTimeRemaining / 1000)}s
        </div>
      )}
    </div>
  );
};

const WorkflowResults: React.FC<{ result: FixWorkflowResult }> = ({ result }) => {
  const [showIterations, setShowIterations] = useState(false);
  
  const formatTokenCost = (cost: TokenCost) => {
    return `${cost.totalTokens.toLocaleString()} tokens ($${cost.estimatedCost.toFixed(4)})`;
  };

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Summary */}
      <div style={{
        padding: '12px',
        backgroundColor: result.success ? '#f0fdf4' : '#fef2f2',
        borderRadius: '6px',
        border: `1px solid ${result.success ? '#bbf7d0' : '#fecaca'}`
      }}>
        <div style={{ 
          fontWeight: 'bold', 
          color: result.success ? '#166534' : '#dc2626',
          marginBottom: '4px'
        }}>
          {result.success ? '✅ Workflow Completed Successfully' : '❌ Workflow Completed with Issues'}
        </div>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '11px' }}>
          <div>
            <strong>Issues Fixed:</strong> {result.summary.issuesFixed}
          </div>
          <div>
            <strong>Remaining:</strong> {result.summary.issuesRemaining}
          </div>
          <div>
            <strong>Duration:</strong> {formatDuration(result.duration)}
          </div>
          <div>
            <strong>Cost:</strong> {formatTokenCost(result.totalTokenCost)}
          </div>
        </div>
      </div>

      {/* Recommendations */}
      {result.summary.recommendations.length > 0 && (
        <div>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Recommendations:</div>
          <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '11px' }}>
            {result.summary.recommendations.map((rec, i) => (
              <li key={i} style={{ marginBottom: '2px' }}>{rec}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Remaining Issues */}
      {result.finalDiagnostics.length > 0 && (
        <div>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
            Remaining Issues ({result.finalDiagnostics.length}):
          </div>
          <div style={{ 
            maxHeight: '120px', 
            overflowY: 'auto',
            border: '1px solid #e5e7eb',
            borderRadius: '4px',
            backgroundColor: '#fafafa'
          }}>
            {result.finalDiagnostics.slice(0, 10).map((diagnostic, i) => (
              <div key={i} style={{ 
                padding: '6px 8px',
                borderBottom: i < 9 ? '1px solid #f3f4f6' : 'none',
                fontSize: '10px'
              }}>
                <div style={{ fontWeight: 'bold' }}>
                  [{diagnostic.source}] {diagnostic.code && `${diagnostic.code}: `}
                </div>
                <div style={{ color: '#6b7280' }}>
                  {diagnostic.message}
                </div>
              </div>
            ))}
            {result.finalDiagnostics.length > 10 && (
              <div style={{ 
                padding: '6px 8px', 
                textAlign: 'center', 
                color: '#6b7280',
                fontSize: '10px'
              }}>
                ... and {result.finalDiagnostics.length - 10} more
              </div>
            )}
          </div>
        </div>
      )}

      {/* Iteration Details */}
      <div>
        <button
          onClick={() => setShowIterations(!showIterations)}
          style={{
            background: 'none',
            border: 'none',
            color: '#3b82f6',
            fontSize: '11px',
            cursor: 'pointer',
            fontWeight: 'bold'
          }}
        >
          {showIterations ? '▼' : '▶'} Iteration Details ({result.iterations.length})
        </button>
        
        {showIterations && (
          <div style={{ marginTop: '8px' }}>
            {result.iterations.map((iteration, i) => (
              <div key={i} style={{
                padding: '8px',
                backgroundColor: '#f8fafc',
                borderRadius: '4px',
                marginBottom: '4px',
                fontSize: '10px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ fontWeight: 'bold' }}>
                    Iteration {iteration.iteration}
                  </span>
                  <span style={{ color: '#6b7280' }}>
                    {formatTokenCost(iteration.tokenCost)}
                  </span>
                </div>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px' }}>
                  <div>Issues: {iteration.diagnosticsCount}</div>
                  <div>Generated: {iteration.fixesGenerated}</div>
                  <div>Applied: {iteration.fixesApplied}</div>
                </div>
                
                <div style={{ marginTop: '4px', color: '#6b7280' }}>
                  Tests: {iteration.testsPassed ? '✅ Passed' : '❌ Failed'}
                  {iteration.backoffDelay && ` • Backoff: ${iteration.backoffDelay}ms`}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const WorkflowInfo: React.FC<{
  maxRetries: number;
  dryRun: boolean;
  targetFiles: string[];
}> = ({ maxRetries, dryRun, targetFiles }) => {
  return (
    <div style={{ color: '#6b7280', fontSize: '11px' }}>
      <div style={{ marginBottom: '8px' }}>
        <strong>Configuration:</strong>
      </div>
      <ul style={{ margin: 0, paddingLeft: '16px', listStyle: 'none' }}>
        <li>• Mode: {dryRun ? 'Preview Only' : 'Apply Fixes'}</li>
        <li>• Max Retries: {maxRetries}</li>
        <li>• Target Files: {targetFiles.length > 0 ? `${targetFiles.length} specific files` : 'All files'}</li>
        <li>• Includes: TypeScript & ESLint diagnostics</li>
        <li>• Validation: Test runner + conflict detection</li>
      </ul>
      
      <div style={{ marginTop: '8px', padding: '6px', backgroundColor: '#fef3c7', borderRadius: '4px' }}>
        <strong>⚠️ Note:</strong> AI fixes are experimental. Always review changes before committing.
      </div>
    </div>
  );
};