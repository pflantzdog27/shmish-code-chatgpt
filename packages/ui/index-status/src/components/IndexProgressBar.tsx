import React from 'react';
import type { IndexProgress } from '../types/index.js';

export interface IndexProgressBarProps {
  progress: IndexProgress;
  className?: string;
  showDetails?: boolean;
}

export const IndexProgressBar: React.FC<IndexProgressBarProps> = ({
  progress,
  className = '',
  showDetails = true,
}) => {
  const formatTime = (seconds: number): string => {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${Math.round(remainingSeconds)}s`;
  };

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'indexing': return 'bg-blue-600';
      case 'complete': return 'bg-green-600';
      case 'error': return 'bg-red-600';
      default: return 'bg-gray-300';
    }
  };

  const isActive = progress.status === 'indexing';
  const progressPercentage = Math.max(0, Math.min(100, progress.progress));

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Progress Bar */}
      <div className="relative">
        <div className="flex items-center justify-between text-sm mb-1">
          <span className="font-medium text-gray-700">
            {progress.status === 'indexing' ? 'Indexing...' : 
             progress.status === 'complete' ? 'Complete' :
             progress.status === 'error' ? 'Error' : 'Ready'}
          </span>
          <span className="text-gray-500">
            {progressPercentage.toFixed(1)}%
          </span>
        </div>
        
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className={`h-2 rounded-full transition-all duration-300 ${getStatusColor(progress.status)} ${
              isActive ? 'animate-pulse' : ''
            }`}
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
      </div>

      {/* Details */}
      {showDetails && (
        <div className="space-y-1 text-sm text-gray-600">
          {/* File Progress */}
          <div className="flex justify-between">
            <span>Files:</span>
            <span>
              {progress.processedFiles.toLocaleString()} / {progress.totalFiles.toLocaleString()}
            </span>
          </div>

          {/* Current File */}
          {progress.currentFile && (
            <div className="flex items-start justify-between">
              <span className="flex-shrink-0">Current:</span>
              <span className="text-right ml-2 font-mono text-xs truncate" title={progress.currentFile}>
                {progress.currentFile.split('/').pop()}
              </span>
            </div>
          )}

          {/* Time Estimates */}
          {progress.startTime && isActive && (
            <div className="flex justify-between">
              <span>Elapsed:</span>
              <span>
                {formatTime((Date.now() - progress.startTime.getTime()) / 1000)}
              </span>
            </div>
          )}

          {progress.estimatedTimeRemaining && isActive && (
            <div className="flex justify-between">
              <span>Remaining:</span>
              <span>{formatTime(progress.estimatedTimeRemaining)}</span>
            </div>
          )}

          {/* Status Message */}
          {progress.message && (
            <div className="text-xs text-gray-500 italic">
              {progress.message}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default IndexProgressBar;