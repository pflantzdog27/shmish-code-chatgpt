import React, { useState, useEffect, useCallback } from 'react';
import type { IndexStats, IndexStatus } from '../types/index.js';

export interface IndexStatusPanelProps {
  onReindex?: () => Promise<void>;
  refreshInterval?: number;
  className?: string;
}

export const IndexStatusPanel: React.FC<IndexStatusPanelProps> = ({
  onReindex,
  refreshInterval = 5000,
  className = '',
}) => {
  const [stats, setStats] = useState<IndexStats | null>(null);
  const [status, setStatus] = useState<IndexStatus>('idle');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      // In a real implementation, this would call the indexer API
      const response = await fetch('/api/index/stats');
      if (!response.ok) throw new Error('Failed to fetch stats');
      
      const data = await response.json();
      setStats(data.stats);
      setStatus(data.status);
      setLastUpdated(new Date());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleReindex = async () => {
    if (!onReindex) return;
    
    try {
      setStatus('indexing');
      setError(null);
      await onReindex();
      await fetchStats(); // Refresh stats after reindexing
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reindex failed');
      setStatus('error');
    }
  };

  useEffect(() => {
    fetchStats();
    
    const interval = setInterval(fetchStats, refreshInterval);
    return () => clearInterval(interval);
  }, [fetchStats, refreshInterval]);

  const getStatusColor = (status: IndexStatus): string => {
    switch (status) {
      case 'indexing': return 'text-blue-600 bg-blue-50';
      case 'error': return 'text-red-600 bg-red-50';
      case 'complete': return 'text-green-600 bg-green-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getStatusIcon = (status: IndexStatus): string => {
    switch (status) {
      case 'indexing': return '⟳';
      case 'error': return '⚠';
      case 'complete': return '✓';
      default: return '○';
    }
  };

  const formatNumber = (num: number): string => {
    return num.toLocaleString();
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  if (loading) {
    return (
      <div className={`p-4 bg-white border rounded-lg shadow-sm ${className}`}>
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/3 mb-2"></div>
          <div className="h-3 bg-gray-200 rounded w-full mb-1"></div>
          <div className="h-3 bg-gray-200 rounded w-2/3"></div>
        </div>
      </div>
    );
  }

  return (
    <div className={`p-4 bg-white border rounded-lg shadow-sm ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">Index Status</h3>
        <div className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(status)}`}>
          <span className="mr-1">{getStatusIcon(status)}</span>
          {status.charAt(0).toUpperCase() + status.slice(1)}
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md">
          <div className="flex">
            <div className="flex-shrink-0">
              <span className="text-red-400">⚠</span>
            </div>
            <div className="ml-3">
              <p className="text-sm text-red-700">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Statistics Grid */}
      {stats && (
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div className="bg-gray-50 p-3 rounded-md">
            <div className="text-2xl font-bold text-gray-900">
              {formatNumber(stats.totalFiles)}
            </div>
            <div className="text-sm text-gray-600">Files Indexed</div>
          </div>
          
          <div className="bg-gray-50 p-3 rounded-md">
            <div className="text-2xl font-bold text-gray-900">
              {formatNumber(stats.totalChunks)}
            </div>
            <div className="text-sm text-gray-600">Code Chunks</div>
          </div>
          
          <div className="bg-gray-50 p-3 rounded-md">
            <div className="text-2xl font-bold text-gray-900">
              {formatBytes(stats.indexSize)}
            </div>
            <div className="text-sm text-gray-600">Index Size</div>
          </div>
          
          <div className="bg-gray-50 p-3 rounded-md">
            <div className="text-2xl font-bold text-gray-900">
              {stats.languages.length}
            </div>
            <div className="text-sm text-gray-600">Languages</div>
          </div>
        </div>
      )}

      {/* Language Breakdown */}
      {stats?.languages && stats.languages.length > 0 && (
        <div className="mb-4">
          <h4 className="text-sm font-medium text-gray-700 mb-2">Languages</h4>
          <div className="space-y-2">
            {stats.languages.slice(0, 5).map((lang, index) => (
              <div key={lang.language} className="flex items-center justify-between">
                <div className="flex items-center">
                  <div className={`w-3 h-3 rounded-full mr-2`} 
                       style={{ backgroundColor: `hsl(${(index * 60) % 360}, 60%, 50%)` }}></div>
                  <span className="text-sm text-gray-600">{lang.language}</span>
                </div>
                <span className="text-sm font-medium">{formatNumber(lang.files)} files</span>
              </div>
            ))}
            {stats.languages.length > 5 && (
              <div className="text-xs text-gray-500">
                +{stats.languages.length - 5} more languages
              </div>
            )}
          </div>
        </div>
      )}

      {/* Last Updated */}
      {lastUpdated && (
        <div className="text-xs text-gray-500 mb-4">
          Last updated: {lastUpdated.toLocaleTimeString()}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={handleReindex}
          disabled={status === 'indexing' || !onReindex}
          className={`
            flex-1 px-3 py-2 text-sm font-medium rounded-md
            ${status === 'indexing' 
              ? 'bg-gray-100 text-gray-400 cursor-not-allowed' 
              : 'bg-blue-600 text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500'
            }
          `}
        >
          {status === 'indexing' ? (
            <span className="flex items-center justify-center">
              <span className="animate-spin mr-2">⟳</span>
              Indexing...
            </span>
          ) : (
            'Reindex'
          )}
        </button>
        
        <button
          onClick={fetchStats}
          disabled={loading}
          className="px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500"
        >
          Refresh
        </button>
      </div>
    </div>
  );
};

export default IndexStatusPanel;