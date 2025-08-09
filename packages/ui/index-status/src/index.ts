// Components
export { IndexStatusPanel } from './components/IndexStatusPanel.js';
export { IndexProgressBar } from './components/IndexProgressBar.js';

// Hooks
export { useIndexStatus } from './hooks/useIndexStatus.js';

// Types
export type {
  IndexStats,
  IndexProgress,
  IndexStatus,
  IndexStatusAPI,
  ReindexOptions,
  UseIndexStatusOptions,
  UseIndexStatusReturn,
} from './types/index.js';

// Schemas for validation
export {
  IndexStatsSchema,
  IndexProgressSchema,
  ReindexOptionsSchema,
} from './types/index.js';