export interface IContextBuilder {
  addSelection(selection: CodeSelection): void;
  addOpenFile(file: OpenFile): void;
  addChatTurn(turn: ChatTurn): void;
  addRAGSnippet(snippet: RAGSnippet): void;
  addDiagnostic(diagnostic: Diagnostic): void;
  buildContext(options?: ContextBuildOptions): Promise<ContextResult>;
  estimateTokens(text: string): number;
  clearSources(): void;
}

export interface ContextBuildOptions {
  maxTokens?: number;
  includeSelection?: boolean;
  includeOpenFiles?: boolean;
  includeChatHistory?: boolean;
  includeRAG?: boolean;
  includeDiagnostics?: boolean;
  currentFile?: string;
}

export interface ContextResult {
  prompt: string;
  sources: ContextSource[];
  tokenBudget: TokenBudget;
  truncated: boolean;
  report: ContextReport;
}

export interface ContextSource {
  id: string;
  type: ContextSourceType;
  content: string;
  metadata: SourceMetadata;
  tokens: number;
  salience: number;
  included: boolean;
}

export interface SourceMetadata {
  title: string;
  file?: string;
  line?: number;
  column?: number;
  timestamp?: Date;
  severity?: DiagnosticSeverity;
  range?: CodeRange;
  score?: number; // For RAG snippets
  [key: string]: any; // Allow additional properties
}

export interface TokenBudget {
  total: number;
  used: number;
  available: number;
  breakdown: TokenBreakdown;
}

export interface TokenBreakdown {
  selection: number;
  openFiles: number;
  chatHistory: number;
  rag: number;
  diagnostics: number;
  system: number;
}

export interface ContextReport {
  summary: string;
  sources: ContextSourceReport[];
  tokenUsage: TokenBudget;
  salienceScores: SalienceReport;
}

export interface ContextSourceReport {
  type: ContextSourceType;
  count: number;
  tokens: number;
  included: number;
  excluded: number;
  topItems: string[];
}

export interface SalienceReport {
  factors: SalienceFactor[];
  weights: SalienceWeights;
}

export interface SalienceFactor {
  name: string;
  description: string;
  weight: number;
}

export interface SalienceWeights {
  currentFile: number;
  selection: number;
  recentness: number;
  relevance: number;
  diagnosticSeverity: number;
}

export type ContextSourceType = 
  | 'selection' 
  | 'openFile' 
  | 'chatTurn' 
  | 'ragSnippet' 
  | 'diagnostic';

export interface CodeSelection {
  text: string;
  file: string;
  range: CodeRange;
  language?: string;
}

export interface CodeRange {
  start: { line: number; column: number };
  end: { line: number; column: number };
}

export interface OpenFile {
  path: string;
  content: string;
  language?: string;
  modified?: boolean;
  active?: boolean;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  toolCalls?: any[];
}

export interface RAGSnippet {
  id: string;
  content: string;
  file: string;
  score: number;
  context?: string;
  metadata?: Record<string, any>;
}

export interface Diagnostic {
  id: string;
  message: string;
  severity: DiagnosticSeverity;
  file: string;
  range: CodeRange;
  code?: string;
  source?: string;
}

export enum DiagnosticSeverity {
  Error = 1,
  Warning = 2,
  Information = 3,
  Hint = 4
}

export interface ITokenEstimator {
  estimateTokens(text: string): number;
  estimateTokensForSource(source: ContextSource): number;
}

export interface ISalienceCalculator {
  calculateSalience(source: ContextSource, context: SalienceContext): number;
  getWeights(): SalienceWeights;
  rankSources(sources: ContextSource[], context: SalienceContext): ContextSource[];
}

export interface SalienceContext {
  currentFile?: string;
  selection?: CodeSelection;
  timestamp: Date;
}