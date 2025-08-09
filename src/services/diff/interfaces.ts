export interface IDiffService {
  createPatch(original: string, modified: string, fileName?: string): string;
  applyPatch(original: string, patch: string): string;
  createInlineEdit(original: string, edit: InlineEdit): string;
  previewEdit(original: string, edit: InlineEdit): DiffPreview;
  validateEdit(original: string, edit: InlineEdit): ValidationResult;
}

export interface InlineEdit {
  startLine: number;
  endLine: number;
  replacement: string;
  description?: string;
}

export interface DiffPreview {
  original: string;
  modified: string;
  hunks: DiffHunk[];
  stats: DiffStats;
}

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface DiffLine {
  type: 'add' | 'remove' | 'context';
  content: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

export interface DiffStats {
  additions: number;
  deletions: number;
  changes: number;
}

export interface ValidationResult {
  valid: boolean;
  errors?: string[];
}