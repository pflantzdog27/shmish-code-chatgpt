# @shmish/ui-index-status

React UI components for displaying code indexing status and progress in real-time.

## Features

- **IndexStatusPanel**: Complete status dashboard with statistics, language breakdown, and reindex controls
- **IndexProgressBar**: Real-time progress visualization with time estimates
- **useIndexStatus**: React hook for managing index status and operations
- Real-time updates via WebSocket with polling fallback
- TypeScript support with Zod schemas
- Responsive design with Tailwind CSS classes

## Installation

```bash
npm install @shmish/ui-index-status
```

## Usage

### Basic Index Status Panel

```tsx
import { IndexStatusPanel } from '@shmish/ui-index-status';

function App() {
  const handleReindex = async () => {
    // Trigger reindex operation
    await fetch('/api/index/reindex', { method: 'POST' });
  };

  return (
    <div className="p-4">
      <IndexStatusPanel 
        onReindex={handleReindex}
        refreshInterval={3000}
        className="max-w-md"
      />
    </div>
  );
}
```

### Using the Hook Directly

```tsx
import { useIndexStatus, IndexProgressBar } from '@shmish/ui-index-status';

function CustomStatusView() {
  const { 
    stats, 
    progress, 
    loading, 
    error, 
    startReindex 
  } = useIndexStatus({
    refreshInterval: 2000,
    onStatusChange: (status) => console.log('Status changed:', status),
  });

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div>
      <h2>Files: {stats?.totalFiles}</h2>
      <h2>Chunks: {stats?.totalChunks}</h2>
      
      {progress && (
        <IndexProgressBar 
          progress={progress} 
          showDetails={true}
        />
      )}
      
      <button onClick={() => startReindex({ fullReindex: true })}>
        Full Reindex
      </button>
    </div>
  );
}
```

### Advanced Configuration

```tsx
import { useIndexStatus } from '@shmish/ui-index-status';
import type { ReindexOptions } from '@shmish/ui-index-status';

function AdvancedControls() {
  const { startReindex } = useIndexStatus();
  
  const reindexTypeScript = async () => {
    const options: ReindexOptions = {
      languages: ['typescript', 'tsx'],
      directories: ['src/', 'tests/'],
      batchSize: 100,
      force: false,
    };
    
    await startReindex(options);
  };

  return (
    <button onClick={reindexTypeScript}>
      Reindex TypeScript Files
    </button>
  );
}
```

## API Reference

### IndexStatusPanel Props

```tsx
interface IndexStatusPanelProps {
  onReindex?: () => Promise<void>;
  refreshInterval?: number; // Default: 5000ms
  className?: string;
}
```

### useIndexStatus Hook

```tsx
interface UseIndexStatusOptions {
  refreshInterval?: number; // Default: 5000ms
  autoRefresh?: boolean; // Default: true
  onStatusChange?: (status: IndexStatus) => void;
  onError?: (error: Error) => void;
}

interface UseIndexStatusReturn {
  stats: IndexStats | null;
  progress: IndexProgress | null;
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
  startReindex: (options?: ReindexOptions) => Promise<void>;
  stopReindex: () => Promise<void>;
}
```

### Types

```tsx
type IndexStatus = 'idle' | 'indexing' | 'complete' | 'error';

interface IndexStats {
  totalFiles: number;
  totalChunks: number;
  indexSize: number; // bytes
  lastIndexed: Date;
  languages: Array<{
    language: string;
    files: number;
    chunks: number;
  }>;
  directories: Array<{
    path: string;
    files: number;
    lastModified: Date;
  }>;
}

interface IndexProgress {
  status: IndexStatus;
  progress: number; // 0-100
  currentFile?: string;
  processedFiles: number;
  totalFiles: number;
  startTime?: Date;
  estimatedTimeRemaining?: number; // seconds
  message?: string;
}
```

## Backend API Requirements

The components expect these endpoints:

- `GET /api/index/stats` - Returns IndexStats
- `GET /api/index/progress` - Returns IndexProgress  
- `POST /api/index/reindex` - Starts reindex with ReindexOptions
- `DELETE /api/index/reindex` - Stops current reindex
- `WS /api/index/progress/stream` - WebSocket for real-time progress

## Styling

The components use Tailwind CSS classes. Ensure Tailwind is configured in your project, or provide equivalent CSS:

```css
/* Required classes */
.animate-pulse, .animate-spin, .bg-blue-600, .text-white, 
.rounded-md, .p-4, .flex, .items-center, .justify-between
/* ... etc */
```

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Watch mode
npm run dev

# Type checking
npm run typecheck

# Linting
npm run lint
```