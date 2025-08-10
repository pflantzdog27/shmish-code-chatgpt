import { Diagnostic as ContextDiagnostic, DiagnosticSeverity as ContextDiagnosticSeverity } from '../context/interfaces.js';

// Export DiagnosticSeverity for use by other LSP modules
export const DiagnosticSeverity = ContextDiagnosticSeverity;

export interface ILSPDiagnosticsService {
  initialize(): Promise<void>;
  getDiagnostics(uri: string): Promise<LSPDiagnostic[]>;
  getAllDiagnostics(): Promise<Map<string, LSPDiagnostic[]>>;
  onDiagnosticsChanged(callback: (uri: string, diagnostics: LSPDiagnostic[]) => void): void;
  dispose(): void;
}

export interface IAIFixService {
  generateFixes(diagnostics: LSPDiagnostic[], fileContent: string): Promise<AIFixResult>;
  applyFixes(fixes: CodeFix[], options?: ApplyFixOptions): Promise<ApplyFixResult>;
  validateFixes(fixes: CodeFix[]): Promise<ValidationResult>;
}

export interface IFixWorkflowService {
  runFixWorkflow(options?: FixWorkflowOptions): Promise<FixWorkflowResult>;
  getWorkflowStatus(): FixWorkflowStatus;
  cancelWorkflow(): void;
}

export interface LSPDiagnostic {
  id: string;
  uri: string;
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  severity: ContextDiagnosticSeverity;
  code?: string | number;
  source: 'typescript' | 'eslint' | 'other';
  message: string;
  relatedInformation?: DiagnosticRelatedInformation[];
  tags?: DiagnosticTag[];
  data?: any;
}

export interface DiagnosticRelatedInformation {
  location: {
    uri: string;
    range: {
      start: { line: number; character: number };
      end: { line: number; character: number };
    };
  };
  message: string;
}

export enum DiagnosticTag {
  Unnecessary = 1,
  Deprecated = 2
}

export interface AIFixResult {
  fixes: CodeFix[];
  reasoning: string;
  confidence: number;
  tokenCost: TokenCost;
  warnings: string[];
}

export interface CodeFix {
  id: string;
  diagnosticId: string;
  description: string;
  uri: string;
  edits: TextEdit[];
  kind: FixKind;
  confidence: number;
}

export interface TextEdit {
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  newText: string;
}

export enum FixKind {
  QuickFix = 'quickfix',
  Refactor = 'refactor',
  SourceAction = 'source.action'
}

export interface ApplyFixOptions {
  dryRun?: boolean;
  createBackup?: boolean;
  runTests?: boolean;
  maxRetries?: number;
}

export interface ApplyFixResult {
  success: boolean;
  appliedFixes: CodeFix[];
  failedFixes: { fix: CodeFix; error: string }[];
  fileChanges: FileChange[];
  testResults?: TestResult;
  totalTokenCost: TokenCost;
}

export interface FileChange {
  uri: string;
  originalContent: string;
  newContent: string;
  diff: string;
}

export interface TestResult {
  success: boolean;
  output: string;
  errors: string[];
  duration: number;
}

export interface ValidationResult {
  isValid: boolean;
  conflicts: FixConflict[];
  warnings: string[];
  suggestions: string[];
}

export interface FixConflict {
  fix1: CodeFix;
  fix2: CodeFix;
  reason: string;
  severity: 'error' | 'warning' | 'info';
}

export interface FixWorkflowOptions {
  maxRetries?: number;
  backoffMultiplier?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  includeTests?: boolean;
  dryRun?: boolean;
  targetFiles?: string[];
}

export interface FixWorkflowResult {
  success: boolean;
  iterations: WorkflowIteration[];
  totalTokenCost: TokenCost;
  finalDiagnostics: LSPDiagnostic[];
  summary: WorkflowSummary;
  duration: number;
}

export interface WorkflowIteration {
  iteration: number;
  timestamp: Date;
  diagnosticsCount: number;
  fixesGenerated: number;
  fixesApplied: number;
  tokenCost: TokenCost;
  testsPassed: boolean;
  remainingIssues: LSPDiagnostic[];
  backoffDelay?: number;
}

export interface WorkflowSummary {
  totalIterations: number;
  issuesFixed: number;
  issuesRemaining: number;
  categorizedIssues: {
    typescript: number;
    eslint: number;
    other: number;
  };
  recommendations: string[];
}

export interface FixWorkflowStatus {
  isRunning: boolean;
  currentIteration: number;
  totalIterations: number;
  phase: WorkflowPhase;
  progress: number; // 0-100
  estimatedTimeRemaining?: number;
  currentActivity: string;
}

export enum WorkflowPhase {
  Initializing = 'initializing',
  CollectingDiagnostics = 'collecting',
  GeneratingFixes = 'generating',
  ApplyingFixes = 'applying',
  RunningTests = 'testing',
  Validating = 'validating',
  Complete = 'complete',
  Error = 'error'
}

export interface TokenCost {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCost: number; // in USD
  model: string;
}

// Convert LSP diagnostics to context diagnostics
export function lspToContextDiagnostic(lspDiag: LSPDiagnostic): ContextDiagnostic {
  return {
    id: lspDiag.id,
    message: lspDiag.message,
    severity: lspDiag.severity,
    file: lspDiag.uri,
    range: {
      start: { 
        line: lspDiag.range.start.line, 
        column: lspDiag.range.start.character 
      },
      end: { 
        line: lspDiag.range.end.line, 
        column: lspDiag.range.end.character 
      }
    },
    code: lspDiag.code?.toString(),
    source: lspDiag.source
  };
}