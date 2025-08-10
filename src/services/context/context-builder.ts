import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import {
  IContextBuilder,
  ITokenEstimator,
  ISalienceCalculator,
  ContextSource,
  ContextResult,
  ContextBuildOptions,
  ContextReport,
  TokenBudget,
  TokenBreakdown,
  CodeSelection,
  OpenFile,
  ChatTurn,
  RAGSnippet,
  Diagnostic,
  SalienceContext,
  ContextSourceReport,
  SalienceReport,
  ContextSourceType
} from './interfaces.js';

@injectable()
export class ContextBuilder implements IContextBuilder {
  private sources: ContextSource[] = [];
  private sourceIdCounter = 0;

  constructor(
    @inject(TYPES.TokenEstimator) private tokenEstimator: ITokenEstimator,
    @inject(TYPES.SalienceCalculator) private salienceCalculator: ISalienceCalculator
  ) {}

  addSelection(selection: CodeSelection): void {
    const source: ContextSource = {
      id: this.generateId('sel'),
      type: 'selection',
      content: this.formatSelection(selection),
      metadata: {
        title: `Selection in ${selection.file}`,
        file: selection.file,
        range: selection.range,
        line: selection.range.start.line
      },
      tokens: 0,
      salience: 0,
      included: true
    };
    
    source.tokens = this.tokenEstimator.estimateTokensForSource(source);
    this.sources.push(source);
  }

  addOpenFile(file: OpenFile): void {
    const source: ContextSource = {
      id: this.generateId('file'),
      type: 'openFile',
      content: this.formatOpenFile(file),
      metadata: {
        title: `File: ${file.path}`,
        file: file.path,
        timestamp: new Date()
      },
      tokens: 0,
      salience: 0,
      included: true
    };
    
    source.tokens = this.tokenEstimator.estimateTokensForSource(source);
    this.sources.push(source);
  }

  addChatTurn(turn: ChatTurn): void {
    const source: ContextSource = {
      id: this.generateId('chat'),
      type: 'chatTurn',
      content: this.formatChatTurn(turn),
      metadata: {
        title: `${turn.role}: ${turn.content.slice(0, 50)}...`,
        timestamp: turn.timestamp
      },
      tokens: 0,
      salience: 0,
      included: true
    };
    
    source.tokens = this.tokenEstimator.estimateTokensForSource(source);
    this.sources.push(source);
  }

  addRAGSnippet(snippet: RAGSnippet): void {
    const source: ContextSource = {
      id: this.generateId('rag'),
      type: 'ragSnippet',
      content: this.formatRAGSnippet(snippet),
      metadata: {
        title: `RAG: ${snippet.file}`,
        file: snippet.file,
        score: snippet.score
      },
      tokens: 0,
      salience: 0,
      included: true
    };
    
    source.tokens = this.tokenEstimator.estimateTokensForSource(source);
    this.sources.push(source);
  }

  addDiagnostic(diagnostic: Diagnostic): void {
    const source: ContextSource = {
      id: this.generateId('diag'),
      type: 'diagnostic',
      content: this.formatDiagnostic(diagnostic),
      metadata: {
        title: `${diagnostic.severity}: ${diagnostic.message}`,
        file: diagnostic.file,
        range: diagnostic.range,
        line: diagnostic.range.start.line,
        severity: diagnostic.severity
      },
      tokens: 0,
      salience: 0,
      included: true
    };
    
    source.tokens = this.tokenEstimator.estimateTokensForSource(source);
    this.sources.push(source);
  }

  async buildContext(options: ContextBuildOptions = {}): Promise<ContextResult> {
    const {
      maxTokens = 8000,
      includeSelection = true,
      includeOpenFiles = true,
      includeChatHistory = true,
      includeRAG = true,
      includeDiagnostics = true,
      currentFile
    } = options;

    // Filter sources based on inclusion options
    let filteredSources = this.sources.filter(source => {
      switch (source.type) {
        case 'selection':
          return includeSelection;
        case 'openFile':
          return includeOpenFiles;
        case 'chatTurn':
          return includeChatHistory;
        case 'ragSnippet':
          return includeRAG;
        case 'diagnostic':
          return includeDiagnostics;
        default:
          return true;
      }
    });

    // Calculate salience for all sources
    const salienceContext: SalienceContext = {
      currentFile,
      timestamp: new Date(),
      selection: this.getCurrentSelection()
    };

    filteredSources = this.salienceCalculator.rankSources(filteredSources, salienceContext);

    // Apply token budget
    const { selectedSources, tokenBudget } = this.applyTokenBudget(filteredSources, maxTokens);

    // Mark sources as included/excluded
    const allSourcesWithInclusion = this.sources.map(source => ({
      ...source,
      included: selectedSources.some(s => s.id === source.id)
    }));

    // Build the prompt
    const prompt = this.buildPrompt(selectedSources);

    // Generate report
    const report = this.generateReport(allSourcesWithInclusion, tokenBudget, salienceContext);

    return {
      prompt,
      sources: allSourcesWithInclusion,
      tokenBudget,
      truncated: selectedSources.length < filteredSources.length,
      report
    };
  }

  estimateTokens(text: string): number {
    return this.tokenEstimator.estimateTokens(text);
  }

  clearSources(): void {
    this.sources = [];
    this.sourceIdCounter = 0;
  }

  private applyTokenBudget(sources: ContextSource[], maxTokens: number): {
    selectedSources: ContextSource[];
    tokenBudget: TokenBudget;
  } {
    const systemTokens = 200; // Reserve tokens for system message
    const availableTokens = maxTokens - systemTokens;
    
    let usedTokens = 0;
    const selectedSources: ContextSource[] = [];
    
    // Always include selection first (highest priority)
    const selectionSources = sources.filter(s => s.type === 'selection');
    for (const source of selectionSources) {
      if (usedTokens + source.tokens <= availableTokens) {
        selectedSources.push(source);
        usedTokens += source.tokens;
      }
    }
    
    // Then add other sources by salience
    const otherSources = sources
      .filter(s => s.type !== 'selection')
      .sort((a, b) => b.salience - a.salience);
    
    for (const source of otherSources) {
      if (usedTokens + source.tokens <= availableTokens) {
        selectedSources.push(source);
        usedTokens += source.tokens;
      }
    }

    const breakdown = this.calculateTokenBreakdown(selectedSources, systemTokens);
    
    const tokenBudget: TokenBudget = {
      total: maxTokens,
      used: usedTokens + systemTokens,
      available: availableTokens - usedTokens,
      breakdown
    };

    return { selectedSources, tokenBudget };
  }

  private calculateTokenBreakdown(sources: ContextSource[], systemTokens: number): TokenBreakdown {
    const breakdown: TokenBreakdown = {
      selection: 0,
      openFiles: 0,
      chatHistory: 0,
      rag: 0,
      diagnostics: 0,
      system: systemTokens
    };

    for (const source of sources) {
      switch (source.type) {
        case 'selection':
          breakdown.selection += source.tokens;
          break;
        case 'openFile':
          breakdown.openFiles += source.tokens;
          break;
        case 'chatTurn':
          breakdown.chatHistory += source.tokens;
          break;
        case 'ragSnippet':
          breakdown.rag += source.tokens;
          break;
        case 'diagnostic':
          breakdown.diagnostics += source.tokens;
          break;
      }
    }

    return breakdown;
  }

  private buildPrompt(sources: ContextSource[]): string {
    let prompt = '';
    
    // Group sources by type for better organization
    const sourcesByType = this.groupSourcesByType(sources);
    
    // Add sources in priority order
    const typeOrder: ContextSourceType[] = ['selection', 'diagnostic', 'openFile', 'ragSnippet', 'chatTurn'];
    
    for (const type of typeOrder) {
      const typeSources = sourcesByType[type] || [];
      if (typeSources.length > 0) {
        prompt += this.formatSourceGroup(type, typeSources);
      }
    }

    return prompt.trim();
  }

  private groupSourcesByType(sources: ContextSource[]): Record<ContextSourceType, ContextSource[]> {
    const groups: Record<ContextSourceType, ContextSource[]> = {
      selection: [],
      openFile: [],
      chatTurn: [],
      ragSnippet: [],
      diagnostic: []
    };

    for (const source of sources) {
      groups[source.type].push(source);
    }

    return groups;
  }

  private formatSourceGroup(type: ContextSourceType, sources: ContextSource[]): string {
    const typeLabels = {
      selection: 'Selected Code',
      openFile: 'Open Files',
      chatTurn: 'Recent Chat History',
      ragSnippet: 'Relevant Code Snippets',
      diagnostic: 'Code Issues'
    };

    let section = `\n## ${typeLabels[type]}\n\n`;
    
    for (const source of sources) {
      section += source.content + '\n\n';
    }
    
    return section;
  }

  private generateReport(sources: ContextSource[], tokenBudget: TokenBudget, _salienceContext: SalienceContext): ContextReport {
    const sourcesByType = this.groupSourcesByType(sources);
    const sourceReports: ContextSourceReport[] = [];

    for (const [type, typeSources] of Object.entries(sourcesByType)) {
      if (typeSources.length > 0) {
        const included = typeSources.filter(s => s.included);
        const excluded = typeSources.filter(s => !s.included);
        
        sourceReports.push({
          type: type as ContextSourceType,
          count: typeSources.length,
          tokens: typeSources.reduce((sum, s) => sum + s.tokens, 0),
          included: included.length,
          excluded: excluded.length,
          topItems: included.slice(0, 3).map(s => s.metadata.title)
        });
      }
    }

    const salienceReport: SalienceReport = {
      factors: [
        { name: 'Current File', description: 'Content from the currently active file', weight: this.salienceCalculator.getWeights().currentFile },
        { name: 'Selection', description: 'User-selected code', weight: this.salienceCalculator.getWeights().selection },
        { name: 'Recentness', description: 'How recently the content was accessed', weight: this.salienceCalculator.getWeights().recentness },
        { name: 'Relevance', description: 'RAG similarity score', weight: this.salienceCalculator.getWeights().relevance },
        { name: 'Severity', description: 'Diagnostic error severity', weight: this.salienceCalculator.getWeights().diagnosticSeverity }
      ],
      weights: this.salienceCalculator.getWeights()
    };

    const summary = this.generateSummary(sourceReports, tokenBudget);

    return {
      summary,
      sources: sourceReports,
      tokenUsage: tokenBudget,
      salienceScores: salienceReport
    };
  }

  private generateSummary(sourceReports: ContextSourceReport[], tokenBudget: TokenBudget): string {
    const totalSources = sourceReports.reduce((sum, report) => sum + report.count, 0);
    const includedSources = sourceReports.reduce((sum, report) => sum + report.included, 0);
    const tokenUsagePercent = Math.round((tokenBudget.used / tokenBudget.total) * 100);

    return `Including ${includedSources}/${totalSources} sources (${tokenUsagePercent}% of token budget)`;
  }

  private formatSelection(selection: CodeSelection): string {
    return `**Selected code from ${selection.file}:**\n` +
           `Lines ${selection.range.start.line}-${selection.range.end.line}:\n\n` +
           `\`\`\`${selection.language || 'text'}\n${selection.text}\n\`\`\``;
  }

  private formatOpenFile(file: OpenFile): string {
    const maxLength = 2000; // Limit file content length
    const content = file.content.length > maxLength 
      ? file.content.slice(0, maxLength) + '\n... (truncated)'
      : file.content;
    
    return `**File: ${file.path}**${file.modified ? ' (modified)' : ''}\n\n` +
           `\`\`\`${file.language || 'text'}\n${content}\n\`\`\``;
  }

  private formatChatTurn(turn: ChatTurn): string {
    return `**${turn.role.charAt(0).toUpperCase() + turn.role.slice(1)}:** ${turn.content}`;
  }

  private formatRAGSnippet(snippet: RAGSnippet): string {
    return `**From ${snippet.file}** (relevance: ${snippet.score.toFixed(2)}):\n\n` +
           `\`\`\`\n${snippet.content}\n\`\`\``;
  }

  private formatDiagnostic(diagnostic: Diagnostic): string {
    const severityLabels = ['', 'Error', 'Warning', 'Info', 'Hint'];
    const severityLabel = severityLabels[diagnostic.severity] || 'Issue';
    
    return `**${severityLabel} in ${diagnostic.file}:${diagnostic.range.start.line}**\n` +
           `${diagnostic.message}${diagnostic.code ? ` (${diagnostic.code})` : ''}`;
  }

  private getCurrentSelection(): CodeSelection | undefined {
    const selectionSource = this.sources.find(s => s.type === 'selection');
    if (selectionSource && selectionSource.metadata.file && selectionSource.metadata.range) {
      return {
        text: selectionSource.content,
        file: selectionSource.metadata.file,
        range: selectionSource.metadata.range
      };
    }
    return undefined;
  }

  private generateId(prefix: string): string {
    return `${prefix}_${++this.sourceIdCounter}`;
  }
}