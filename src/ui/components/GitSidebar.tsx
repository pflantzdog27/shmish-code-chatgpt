import React, { useState, useEffect, useCallback } from 'react';
import { IGitService, GitStatus, GitFile, GitBranch } from '../../services/git/interfaces.js';
import { Button } from './Button.js';

interface GitSidebarProps {
  gitService: IGitService;
  className?: string;
  style?: React.CSSProperties;
}

export const GitSidebar: React.FC<GitSidebarProps> = ({ 
  gitService, 
  className = '',
  style = {}
}) => {
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [branches, setBranches] = useState<GitBranch[]>([]);
  const [commitMessage, setCommitMessage] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [showNewBranch, setShowNewBranch] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [gitStatus, gitBranches] = await Promise.all([
        gitService.status(),
        gitService.getBranches()
      ]);
      setStatus(gitStatus);
      setBranches(gitBranches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch git status');
    } finally {
      setLoading(false);
    }
  }, [gitService]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const handleStageFile = async (file: GitFile) => {
    try {
      await gitService.add([file.path]);
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stage file');
    }
  };

  const handleUnstageFile = async (file: GitFile) => {
    try {
      await gitService.unstage([file.path]);
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unstage file');
    }
  };

  const handleCommit = async () => {
    if (!commitMessage.trim() || !status?.staged.length) return;
    
    try {
      setLoading(true);
      await gitService.commit(commitMessage.trim());
      setCommitMessage('');
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to commit');
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchBranch = async (branchName: string) => {
    try {
      setLoading(true);
      await gitService.checkout(branchName);
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to switch branch');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBranch = async () => {
    if (!newBranchName.trim()) return;
    
    try {
      setLoading(true);
      await gitService.checkout(newBranchName.trim(), true);
      setNewBranchName('');
      setShowNewBranch(false);
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create branch');
    } finally {
      setLoading(false);
    }
  };

  const getFileStatusIcon = (fileStatus: GitFile['status']) => {
    switch (fileStatus) {
      case 'added': return '✚';
      case 'modified': return '●';
      case 'deleted': return '✖';
      case 'renamed': return '➜';
      case 'untracked': return '?';
      default: return '●';
    }
  };

  const getFileStatusColor = (fileStatus: GitFile['status']) => {
    switch (fileStatus) {
      case 'added': return '#28a745';
      case 'modified': return '#ffc107';
      case 'deleted': return '#dc3545';
      case 'renamed': return '#17a2b8';
      case 'untracked': return '#6c757d';
      default: return '#ffc107';
    }
  };

  const defaultStyle: React.CSSProperties = {
    width: '300px',
    height: '100vh',
    backgroundColor: '#f8f9fa',
    borderRight: '1px solid #dee2e6',
    padding: '16px',
    overflowY: 'auto',
    fontSize: '14px',
    ...style
  };

  if (loading && !status) {
    return (
      <div className={className} style={defaultStyle}>
        <div style={{ textAlign: 'center', padding: '20px' }}>Loading...</div>
      </div>
    );
  }

  return (
    <div className={className} style={defaultStyle}>
      <div style={{ marginBottom: '20px' }}>
        <h3 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: 'bold' }}>
          Git Repository
        </h3>
        <Button onClick={refreshStatus} disabled={loading} style={{ width: '100%', marginBottom: '8px' }}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </Button>
        {error && (
          <div style={{ 
            color: '#dc3545', 
            fontSize: '12px', 
            padding: '8px', 
            backgroundColor: '#f8d7da', 
            borderRadius: '4px',
            marginBottom: '8px'
          }}>
            {error}
          </div>
        )}
      </div>

      {status && (
        <>
          {/* Current Branch */}
          <div style={{ marginBottom: '20px' }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 'bold' }}>
              Current Branch
            </h4>
            <div style={{ 
              padding: '8px 12px', 
              backgroundColor: '#e9ecef',
              borderRadius: '4px',
              fontFamily: 'monospace'
            }}>
              {status.branch}
              {status.ahead > 0 && <span style={{ color: '#28a745' }}> ↑{status.ahead}</span>}
              {status.behind > 0 && <span style={{ color: '#dc3545' }}> ↓{status.behind}</span>}
            </div>
          </div>

          {/* Branch Operations */}
          <div style={{ marginBottom: '20px' }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 'bold' }}>
              Branches
            </h4>
            {!showNewBranch ? (
              <Button 
                onClick={() => setShowNewBranch(true)}
                style={{ width: '100%', marginBottom: '8px' }}
              >
                New Branch
              </Button>
            ) : (
              <div style={{ marginBottom: '8px' }}>
                <input
                  type="text"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  placeholder="Branch name"
                  style={{
                    width: '100%',
                    padding: '6px 8px',
                    border: '1px solid #ced4da',
                    borderRadius: '4px',
                    marginBottom: '4px'
                  }}
                />
                <div style={{ display: 'flex', gap: '4px' }}>
                  <Button onClick={handleCreateBranch} disabled={!newBranchName.trim()}>
                    Create
                  </Button>
                  <Button onClick={() => {setShowNewBranch(false); setNewBranchName('');}}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
            
            <div style={{ maxHeight: '150px', overflowY: 'auto' }}>
              {branches
                .filter(branch => !branch.name.includes('->'))
                .map(branch => (
                  <div
                    key={branch.name}
                    style={{
                      padding: '4px 8px',
                      cursor: branch.current ? 'default' : 'pointer',
                      backgroundColor: branch.current ? '#007bff' : 'transparent',
                      color: branch.current ? 'white' : '#333',
                      borderRadius: '2px',
                      marginBottom: '2px',
                      fontSize: '12px'
                    }}
                    onClick={() => !branch.current && handleSwitchBranch(branch.name)}
                  >
                    {branch.current ? '● ' : '  '}{branch.name}
                  </div>
                ))
              }
            </div>
          </div>

          {/* Staged Changes */}
          {status.staged.length > 0 && (
            <div style={{ marginBottom: '20px' }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 'bold' }}>
                Staged Changes ({status.staged.length})
              </h4>
              <div style={{ maxHeight: '150px', overflowY: 'auto' }}>
                {status.staged.map(file => (
                  <div
                    key={file.path}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '4px 8px',
                      borderRadius: '2px',
                      marginBottom: '2px',
                      backgroundColor: '#d4edda'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                      <span style={{ 
                        color: getFileStatusColor(file.status), 
                        marginRight: '8px',
                        fontWeight: 'bold'
                      }}>
                        {getFileStatusIcon(file.status)}
                      </span>
                      <span style={{ fontSize: '12px', fontFamily: 'monospace' }}>
                        {file.path}
                      </span>
                    </div>
                    <button
                      onClick={() => handleUnstageFile(file)}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '12px',
                        color: '#6c757d'
                      }}
                    >
                      −
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Modified Files */}
          {status.modified.length > 0 && (
            <div style={{ marginBottom: '20px' }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 'bold' }}>
                Modified ({status.modified.length})
              </h4>
              <div style={{ maxHeight: '150px', overflowY: 'auto' }}>
                {status.modified.map(file => (
                  <div
                    key={file.path}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '4px 8px',
                      borderRadius: '2px',
                      marginBottom: '2px',
                      backgroundColor: '#fff3cd'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                      <span style={{ 
                        color: getFileStatusColor(file.status), 
                        marginRight: '8px',
                        fontWeight: 'bold'
                      }}>
                        {getFileStatusIcon(file.status)}
                      </span>
                      <span style={{ fontSize: '12px', fontFamily: 'monospace' }}>
                        {file.path}
                      </span>
                    </div>
                    <button
                      onClick={() => handleStageFile(file)}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '12px',
                        color: '#28a745'
                      }}
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Untracked Files */}
          {status.untracked.length > 0 && (
            <div style={{ marginBottom: '20px' }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 'bold' }}>
                Untracked ({status.untracked.length})
              </h4>
              <div style={{ maxHeight: '150px', overflowY: 'auto' }}>
                {status.untracked.map(file => (
                  <div
                    key={file.path}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '4px 8px',
                      borderRadius: '2px',
                      marginBottom: '2px',
                      backgroundColor: '#f8f9fa'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                      <span style={{ 
                        color: getFileStatusColor(file.status), 
                        marginRight: '8px',
                        fontWeight: 'bold'
                      }}>
                        {getFileStatusIcon(file.status)}
                      </span>
                      <span style={{ fontSize: '12px', fontFamily: 'monospace' }}>
                        {file.path}
                      </span>
                    </div>
                    <button
                      onClick={() => handleStageFile(file)}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '12px',
                        color: '#28a745'
                      }}
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Commit Box */}
          <div>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 'bold' }}>
              Commit Changes
            </h4>
            <textarea
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              placeholder="Commit message..."
              style={{
                width: '100%',
                minHeight: '60px',
                padding: '8px',
                border: '1px solid #ced4da',
                borderRadius: '4px',
                resize: 'vertical',
                fontSize: '12px',
                marginBottom: '8px'
              }}
            />
            <Button
              onClick={handleCommit}
              disabled={!commitMessage.trim() || !status.staged.length || loading}
              style={{ width: '100%' }}
            >
              {loading ? 'Committing...' : `Commit (${status.staged.length})`}
            </Button>
          </div>
        </>
      )}
    </div>
  );
};