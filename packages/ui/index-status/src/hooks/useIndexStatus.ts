import { useState, useEffect, useCallback, useRef } from 'react';
import type { 
  IndexStats, 
  IndexProgress, 
  IndexStatus,
  ReindexOptions,
  UseIndexStatusOptions,
  UseIndexStatusReturn,
} from '../types/index.js';

export function useIndexStatus(options: UseIndexStatusOptions = {}): UseIndexStatusReturn {
  const {
    refreshInterval = 5000,
    autoRefresh = true,
    onStatusChange,
    onError,
  } = options;

  const [stats, setStats] = useState<IndexStats | null>(null);
  const [progress, setProgress] = useState<IndexProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  
  const intervalRef = useRef<NodeJS.Timeout>();
  const wsRef = useRef<WebSocket>();
  const lastStatusRef = useRef<IndexStatus>('idle');

  const handleError = useCallback((err: Error) => {
    setError(err);
    onError?.(err);
  }, [onError]);

  const fetchStats = useCallback(async () => {
    try {
      const response = await fetch('/api/index/stats');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      setStats(data);
      setError(null);
    } catch (err) {
      handleError(err instanceof Error ? err : new Error('Failed to fetch stats'));
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  const fetchProgress = useCallback(async () => {
    try {
      const response = await fetch('/api/index/progress');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      setProgress(data);
      
      // Notify status changes
      if (data.status !== lastStatusRef.current) {
        lastStatusRef.current = data.status;
        onStatusChange?.(data.status);
      }
      
      setError(null);
    } catch (err) {
      handleError(err instanceof Error ? err : new Error('Failed to fetch progress'));
    }
  }, [handleError, onStatusChange]);

  const refresh = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchStats(), fetchProgress()]);
  }, [fetchStats, fetchProgress]);

  const startReindex = useCallback(async (reindexOptions?: ReindexOptions) => {
    try {
      setError(null);
      
      const response = await fetch('/api/index/reindex', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(reindexOptions || {}),
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      // Start monitoring progress more frequently during indexing
      await fetchProgress();
    } catch (err) {
      handleError(err instanceof Error ? err : new Error('Failed to start reindex'));
      throw err;
    }
  }, [handleError, fetchProgress]);

  const stopReindex = useCallback(async () => {
    try {
      const response = await fetch('/api/index/reindex', {
        method: 'DELETE',
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      await fetchProgress();
    } catch (err) {
      handleError(err instanceof Error ? err : new Error('Failed to stop reindex'));
      throw err;
    }
  }, [handleError, fetchProgress]);

  // Set up WebSocket for real-time progress updates
  useEffect(() => {
    const connectWebSocket = () => {
      try {
        const ws = new WebSocket('/api/index/progress/stream');
        
        ws.onopen = () => {
          console.debug('Index progress WebSocket connected');
        };
        
        ws.onmessage = (event) => {
          try {
            const progressData = JSON.parse(event.data);
            setProgress(progressData);
            
            // Notify status changes
            if (progressData.status !== lastStatusRef.current) {
              lastStatusRef.current = progressData.status;
              onStatusChange?.(progressData.status);
            }
            
            // Refresh stats when indexing completes
            if (progressData.status === 'complete') {
              fetchStats();
            }
          } catch (err) {
            console.warn('Failed to parse WebSocket message:', err);
          }
        };
        
        ws.onerror = (error) => {
          console.warn('WebSocket error:', error);
          // Fallback to polling if WebSocket fails
        };
        
        ws.onclose = () => {
          console.debug('Index progress WebSocket disconnected');
          // Attempt to reconnect after a delay
          setTimeout(connectWebSocket, 5000);
        };
        
        wsRef.current = ws;
      } catch (err) {
        console.warn('Failed to connect WebSocket, using polling fallback');
      }
    };

    connectWebSocket();

    return () => {
      wsRef.current?.close();
    };
  }, [fetchStats, onStatusChange]);

  // Set up polling for stats and progress
  useEffect(() => {
    if (!autoRefresh) return;

    const poll = async () => {
      await fetchStats();
      
      // Only fetch progress via HTTP if WebSocket isn't connected
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        await fetchProgress();
      }
    };

    // Initial fetch
    poll();

    // Set up interval
    intervalRef.current = setInterval(poll, refreshInterval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [autoRefresh, refreshInterval, fetchStats, fetchProgress]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      wsRef.current?.close();
    };
  }, []);

  return {
    stats,
    progress,
    loading,
    error,
    refresh,
    startReindex,
    stopReindex,
  };
}