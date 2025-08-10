import { injectable, inject } from 'inversify';
import { ChildProcess } from 'child_process';
import { TYPES } from '../../core/types.js';
import { ITerminalService } from '../terminal/interfaces.js';
import { ILSPDiagnosticsService, LSPDiagnostic, DiagnosticSeverity } from './interfaces.js';
import { DiagnosticSeverity as ContextDiagnosticSeverity } from '../context/interfaces.js';
import * as path from 'path';

@injectable()
export class LSPDiagnosticsService implements ILSPDiagnosticsService {
  private diagnostics: Map<string, LSPDiagnostic[]> = new Map();
  private callbacks: Array<(uri: string, diagnostics: LSPDiagnostic[]) => void> = [];
  private tsProcess: ChildProcess | null = null;
  private eslintProcess: ChildProcess | null = null;
  private isInitialized = false;

  constructor(
    @inject(TYPES.TerminalService) private terminal: ITerminalService
  ) {}

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Initialize TypeScript diagnostics
      await this.initializeTypeScript();
      
      // Initialize ESLint diagnostics
      await this.initializeESLint();
      
      this.isInitialized = true;
      console.log('LSP Diagnostics Service initialized');
    } catch (error) {
      console.error('Failed to initialize LSP Diagnostics Service:', error);
      throw error;
    }
  }

  async getDiagnostics(uri: string): Promise<LSPDiagnostic[]> {
    if (!this.isInitialized) {
      await this.initialize();
    }
    
    // Normalize URI
    const normalizedUri = this.normalizeUri(uri);
    
    // Combine TypeScript and ESLint diagnostics
    const tsDiagnostics = await this.getTypeScriptDiagnostics(normalizedUri);
    const eslintDiagnostics = await this.getESLintDiagnostics(normalizedUri);
    
    const allDiagnostics = [...tsDiagnostics, ...eslintDiagnostics];
    this.diagnostics.set(normalizedUri, allDiagnostics);
    
    return allDiagnostics;
  }

  async getAllDiagnostics(): Promise<Map<string, LSPDiagnostic[]>> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    // Get all TypeScript files in the project
    const tsFiles = await this.findTypeScriptFiles();
    
    for (const file of tsFiles) {
      await this.getDiagnostics(file);
    }

    return new Map(this.diagnostics);
  }

  onDiagnosticsChanged(callback: (uri: string, diagnostics: LSPDiagnostic[]) => void): void {
    this.callbacks.push(callback);
  }

  dispose(): void {
    if (this.tsProcess) {
      this.tsProcess.kill();
      this.tsProcess = null;
    }
    
    if (this.eslintProcess) {
      this.eslintProcess.kill();
      this.eslintProcess = null;
    }
    
    this.diagnostics.clear();
    this.callbacks = [];
    this.isInitialized = false;
  }

  private async initializeTypeScript(): Promise<void> {
    try {
      // Check if TypeScript is available
      const result = await this.terminal.execute('npx tsc --version');
      if (result.exitCode !== 0) {
        throw new Error('TypeScript not found');
      }
    } catch (error) {
      console.warn('TypeScript not available:', error);
    }
  }

  private async initializeESLint(): Promise<void> {
    try {
      // Check if ESLint is available
      const result = await this.terminal.execute('npx eslint --version');
      if (result.exitCode !== 0) {
        throw new Error('ESLint not found');
      }
    } catch (error) {
      console.warn('ESLint not available:', error);
    }
  }

  private async getTypeScriptDiagnostics(uri: string): Promise<LSPDiagnostic[]> {
    try {
      const result = await this.terminal.execute(`npx tsc --noEmit --pretty false`);
      return this.parseTypeScriptOutput(result.stderr, uri);
    } catch (error) {
      console.error('Failed to get TypeScript diagnostics:', error);
      return [];
    }
  }

  private async getESLintDiagnostics(uri: string): Promise<LSPDiagnostic[]> {
    try {
      const result = await this.terminal.execute(`npx eslint "${uri}" --format json`);
      return this.parseESLintOutput(result.stdout, uri);
    } catch (error) {
      // ESLint exits with non-zero code when there are errors, which is expected
      if (error && typeof error === 'object' && 'stdout' in error) {
        return this.parseESLintOutput((error as any).stdout, uri);
      }
      console.error('Failed to get ESLint diagnostics:', error);
      return [];
    }
  }

  private parseTypeScriptOutput(output: string, targetUri?: string): LSPDiagnostic[] {
    const diagnostics: LSPDiagnostic[] = [];
    const lines = output.split('\n');

    for (const line of lines) {
      if (!line.trim()) continue;

      // Parse TypeScript error format: file.ts(line,column): error TS#### message
      const match = line.match(/^(.+?)\((\d+),(\d+)\):\s+(error|warning|info)\s+TS(\d+):\s*(.+)$/);
      if (match) {
        const [, filePath, lineStr, columnStr, severityStr, code, message] = match;
        const normalizedUri = this.normalizeUri(filePath);
        
        // Filter by target URI if specified
        if (targetUri && normalizedUri !== targetUri) {
          continue;
        }

        const severity = this.mapTypeScriptSeverity(severityStr);
        const diagnostic: LSPDiagnostic = {
          id: `ts_${normalizedUri}_${lineStr}_${columnStr}_${code}`,
          uri: normalizedUri,
          range: {
            start: { line: parseInt(lineStr) - 1, character: parseInt(columnStr) - 1 },
            end: { line: parseInt(lineStr) - 1, character: parseInt(columnStr) + 10 } // Approximate end
          },
          severity,
          code: `TS${code}`,
          source: 'typescript',
          message: message.trim()
        };

        diagnostics.push(diagnostic);
      }
    }

    return diagnostics;
  }

  private parseESLintOutput(output: string, targetUri?: string): LSPDiagnostic[] {
    const diagnostics: LSPDiagnostic[] = [];

    try {
      const eslintResults = JSON.parse(output);
      
      for (const result of eslintResults) {
        const normalizedUri = this.normalizeUri(result.filePath);
        
        // Filter by target URI if specified
        if (targetUri && normalizedUri !== targetUri) {
          continue;
        }

        for (const message of result.messages) {
          const severity = this.mapESLintSeverity(message.severity);
          const diagnostic: LSPDiagnostic = {
            id: `eslint_${normalizedUri}_${message.line}_${message.column}_${message.ruleId || 'unknown'}`,
            uri: normalizedUri,
            range: {
              start: { 
                line: (message.line || 1) - 1, 
                character: (message.column || 1) - 1 
              },
              end: { 
                line: (message.endLine || message.line || 1) - 1, 
                character: (message.endColumn || message.column || 1) 
              }
            },
            severity,
            code: message.ruleId,
            source: 'eslint',
            message: message.message
          };

          diagnostics.push(diagnostic);
        }
      }
    } catch (error) {
      console.error('Failed to parse ESLint output:', error);
    }

    return diagnostics;
  }

  private mapTypeScriptSeverity(severity: string): ContextDiagnosticSeverity {
    switch (severity.toLowerCase()) {
      case 'error':
        return DiagnosticSeverity.Error;
      case 'warning':
        return DiagnosticSeverity.Warning;
      case 'info':
        return DiagnosticSeverity.Information;
      default:
        return DiagnosticSeverity.Error;
    }
  }

  private mapESLintSeverity(severity: number): ContextDiagnosticSeverity {
    switch (severity) {
      case 2:
        return DiagnosticSeverity.Error;
      case 1:
        return DiagnosticSeverity.Warning;
      default:
        return DiagnosticSeverity.Information;
    }
  }

  private normalizeUri(uri: string): string {
    // Convert file paths to consistent format
    if (uri.startsWith('file://')) {
      return uri;
    }
    
    // Convert relative paths to absolute
    if (!path.isAbsolute(uri)) {
      uri = path.resolve(process.cwd(), uri);
    }
    
    return `file://${uri}`;
  }

  private async findTypeScriptFiles(): Promise<string[]> {
    try {
      const result = await this.terminal.execute('find . -name "*.ts" -o -name "*.tsx" | head -50');
      return result.stdout
        .split('\n')
        .filter(line => line.trim())
        .map(file => this.normalizeUri(file.trim()));
    } catch (error) {
      console.error('Failed to find TypeScript files:', error);
      return [];
    }
  }

  private notifyCallbacks(uri: string, diagnostics: LSPDiagnostic[]): void {
    for (const callback of this.callbacks) {
      try {
        callback(uri, diagnostics);
      } catch (error) {
        console.error('Error in diagnostics callback:', error);
      }
    }
  }

  // Public method to manually trigger diagnostics refresh
  async refreshDiagnostics(uri?: string): Promise<void> {
    if (uri) {
      const diagnostics = await this.getDiagnostics(uri);
      this.notifyCallbacks(uri, diagnostics);
    } else {
      const allDiagnostics = await this.getAllDiagnostics();
      for (const [fileUri, diagnostics] of allDiagnostics) {
        this.notifyCallbacks(fileUri, diagnostics);
      }
    }
  }
}