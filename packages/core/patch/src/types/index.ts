export interface PatchHunk {
  id: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: PatchLine[];
  context?: string;
  accepted?: boolean;
  rejected?: boolean;
}

export interface PatchLine {
  type: 'add' | 'remove' | 'context';
  content: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

export interface UnifiedPatch {
  id: string;
  filePath: string;
  originalContent: string;
  modifiedContent: string;
  hunks: PatchHunk[];
  stats: PatchStats;
  metadata: PatchMetadata;
}

export interface PatchStats {
  additions: number;
  deletions: number;
  changes: number;
  totalLines: number;
}

export interface PatchMetadata {
  created: Date;
  author?: string;
  description?: string;
  safe: boolean;
  warnings: string[];
}

export interface MergeConflict {
  line: number;
  base: string;
  ours: string;
  theirs: string;
  resolved?: string;
}

export interface MergeResult {
  success: boolean;
  content: string;
  conflicts: MergeConflict[];
  stats: {
    totalLines: number;
    conflictLines: number;
    autoResolved: number;
  };
}

export interface SafetyCheckResult {
  safe: boolean;
  warnings: SafetyWarning[];
  destructive: boolean;
  requiresConfirmation: boolean;
}

export interface SafetyWarning {
  type: 'destructive' | 'large-change' | 'binary-file' | 'permission-change';
  message: string;
  severity: 'low' | 'medium' | 'high';
}

export interface PatchOptions {
  ignoreWhitespace?: boolean;
  ignoreCase?: boolean;
  contextLines?: number;
  normalizeLineEndings?: boolean;
  preservePermissions?: boolean;
  requireConfirmation?: boolean;
}

export interface ApplyPatchResult {
  success: boolean;
  appliedHunks: string[];
  rejectedHunks: string[];
  finalContent: string;
  warnings: string[];
  errors: string[];
}