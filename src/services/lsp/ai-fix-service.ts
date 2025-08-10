import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { LLMProviderFactory } from '../../providers/llm/factory.js';
import { ITokenEstimator } from '../context/interfaces.js';
import {
  IAIFixService,
  LSPDiagnostic,
  AIFixResult,
  CodeFix,
  FixKind,
  TokenCost,
  TextEdit,
  ApplyFixOptions,
  ApplyFixResult,
  ValidationResult,
  FixConflict,
  FileChange,
  TestResult
} from './interfaces.js';
import * as fs from 'fs/promises';
import * as path from 'path';

@injectable()
export class AIFixService implements IAIFixService {
  constructor(
    @inject(TYPES.LLMProviderFactory) private providerFactory: LLMProviderFactory,
    @inject(TYPES.TokenEstimator) private tokenEstimator: ITokenEstimator
  ) {}

  async generateFixes(diagnostics: LSPDiagnostic[], fileContent: string): Promise<AIFixResult> {
    if (diagnostics.length === 0) {
      return {
        fixes: [],
        reasoning: 'No diagnostics provided',
        confidence: 1.0,
        tokenCost: { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCost: 0, model: 'none' },
        warnings: []
      };
    }

    // Group diagnostics by file for more efficient processing
    const diagnosticsByFile = this.groupDiagnosticsByFile(diagnostics);
    const allFixes: CodeFix[] = [];
    let totalTokenCost: TokenCost = { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCost: 0, model: '' };
    const warnings: string[] = [];
    const reasoningParts: string[] = [];

    for (const [uri, fileDiagnostics] of diagnosticsByFile) {
      try {
        const fileResult = await this.generateFixesForFile(uri, fileDiagnostics, fileContent);
        allFixes.push(...fileResult.fixes);
        totalTokenCost = this.addTokenCosts(totalTokenCost, fileResult.tokenCost);
        reasoningParts.push(`${uri}: ${fileResult.reasoning}`);
        warnings.push(...fileResult.warnings);
      } catch (error) {
        const warning = `Failed to generate fixes for ${uri}: ${error instanceof Error ? error.message : String(error)}`;
        warnings.push(warning);
        console.error(warning);
      }
    }

    const overallConfidence = this.calculateOverallConfidence(allFixes);

    return {
      fixes: allFixes,
      reasoning: reasoningParts.join('\n\n'),
      confidence: overallConfidence,
      tokenCost: totalTokenCost,
      warnings
    };
  }

  async applyFixes(fixes: CodeFix[], options: ApplyFixOptions = {}): Promise<ApplyFixResult> {
    const {
      dryRun = false,
      createBackup = true,
      runTests = true
    } = options;

    const appliedFixes: CodeFix[] = [];
    const failedFixes: { fix: CodeFix; error: string }[] = [];
    const fileChanges: FileChange[] = [];
    let totalTokenCost: TokenCost = { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCost: 0, model: 'none' };

    // Group fixes by file
    const fixesByFile = this.groupFixesByFile(fixes);

    for (const [uri, fileFixes] of fixesByFile) {
      try {
        const result = await this.applyFixesToFile(uri, fileFixes, { dryRun, createBackup });
        appliedFixes.push(...result.appliedFixes);
        failedFixes.push(...result.failedFixes);
        if (result.fileChange) {
          fileChanges.push(result.fileChange);
        }
      } catch (error) {
        for (const fix of fileFixes) {
          failedFixes.push({
            fix,
            error: error instanceof Error ? error.message : String(error)
          });
        }
      }
    }

    // Run tests if requested and not in dry run mode
    let testResults: TestResult | undefined;
    if (runTests && !dryRun && appliedFixes.length > 0) {
      testResults = await this.runTests();
    }

    return {
      success: failedFixes.length === 0 && (testResults?.success !== false),
      appliedFixes,
      failedFixes,
      fileChanges,
      testResults,
      totalTokenCost
    };
  }

  async validateFixes(fixes: CodeFix[]): Promise<ValidationResult> {
    const conflicts: FixConflict[] = [];
    const warnings: string[] = [];
    const suggestions: string[] = [];

    // Check for overlapping ranges
    for (let i = 0; i < fixes.length; i++) {
      for (let j = i + 1; j < fixes.length; j++) {
        const fix1 = fixes[i];
        const fix2 = fixes[j];

        if (fix1.uri === fix2.uri && this.rangesOverlap(fix1.edits, fix2.edits)) {
          conflicts.push({
            fix1,
            fix2,
            reason: 'Overlapping edit ranges',
            severity: 'error'
          });
        }
      }
    }

    // Check for potential side effects
    for (const fix of fixes) {
      if (this.mayHaveSideEffects(fix)) {
        warnings.push(`Fix ${fix.description} may have unintended side effects`);
      }
    }

    // Provide suggestions for optimization
    if (fixes.length > 10) {
      suggestions.push('Consider applying fixes in smaller batches to reduce risk');
    }

    const highRiskFixes = fixes.filter(fix => fix.confidence < 0.7);
    if (highRiskFixes.length > 0) {
      suggestions.push(`${highRiskFixes.length} fixes have low confidence - review carefully`);
    }

    return {
      isValid: conflicts.length === 0,
      conflicts,
      warnings,
      suggestions
    };
  }

  private async generateFixesForFile(uri: string, diagnostics: LSPDiagnostic[], fileContent: string): Promise<AIFixResult> {
    const provider = await this.providerFactory.getProvider('anthropic'); // Prefer Claude for code fixes
    
    const prompt = this.buildFixPrompt(diagnostics, fileContent, uri);
    const inputTokens = this.tokenEstimator.estimateTokens(prompt);
    
    try {
      const response = await provider.chat([
        { role: 'user', content: prompt }
      ], {
        temperature: 0.1, // Low temperature for more consistent fixes
        maxTokens: 4000
      });

      const outputTokens = this.tokenEstimator.estimateTokens(response.content);
      const tokenCost: TokenCost = {
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
        estimatedCost: this.estimateCost(inputTokens + outputTokens, 'claude-3-opus'),
        model: 'claude-3-opus'
      };

      const fixes = this.parseFixResponse(response.content, diagnostics, uri);
      
      return {
        fixes,
        reasoning: `Generated ${fixes.length} fixes for ${diagnostics.length} diagnostics`,
        confidence: this.calculateAverageConfidence(fixes),
        tokenCost,
        warnings: []
      };
    } catch (error) {
      throw new Error(`AI fix generation failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private buildFixPrompt(diagnostics: LSPDiagnostic[], fileContent: string, uri: string): string {
    const fileName = path.basename(uri.replace('file://', ''));
    const diagnosticsText = diagnostics.map((d, i) => 
      `${i + 1}. [${d.source}:${d.code}] Line ${d.range.start.line + 1}: ${d.message}`
    ).join('\n');

    return `You are an expert TypeScript/JavaScript developer. I need you to generate minimal, precise fixes for the following errors in ${fileName}.

DIAGNOSTICS TO FIX:
${diagnosticsText}

CURRENT FILE CONTENT:
\`\`\`typescript
${fileContent}
\`\`\`

Please provide fixes in this EXACT JSON format:
{
  "fixes": [
    {
      "diagnosticIndex": 0,
      "description": "Brief description of the fix",
      "confidence": 0.95,
      "edits": [
        {
          "range": {
            "start": { "line": 10, "character": 5 },
            "end": { "line": 10, "character": 15 }
          },
          "newText": "replacement text"
        }
      ]
    }
  ],
  "reasoning": "Explanation of the fixes and why they work"
}

REQUIREMENTS:
- Only fix the specific errors mentioned
- Use 0-based line/character indexing
- Minimal changes only - don't refactor or optimize beyond fixing the errors
- High confidence fixes only (> 0.8)
- If unsure about a fix, set confidence < 0.8 and explain in reasoning
- Preserve existing code style and formatting
- Ensure fixes don't introduce new errors`;
  }

  private parseFixResponse(response: string, diagnostics: LSPDiagnostic[], uri: string): CodeFix[] {
    try {
      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = response.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || 
                       response.match(/(\{[\s\S]*\})/);
      
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[1]);
      const fixes: CodeFix[] = [];

      if (!parsed.fixes || !Array.isArray(parsed.fixes)) {
        throw new Error('Invalid response format: fixes array not found');
      }

      for (const fixData of parsed.fixes) {
        const diagnosticIndex = fixData.diagnosticIndex;
        if (diagnosticIndex >= 0 && diagnosticIndex < diagnostics.length) {
          const diagnostic = diagnostics[diagnosticIndex];
          
          const fix: CodeFix = {
            id: `fix_${diagnostic.id}_${Date.now()}`,
            diagnosticId: diagnostic.id,
            description: fixData.description || 'AI-generated fix',
            uri,
            edits: fixData.edits || [],
            kind: FixKind.QuickFix,
            confidence: Math.max(0, Math.min(1, fixData.confidence || 0.5))
          };

          fixes.push(fix);
        }
      }

      return fixes;
    } catch (error) {
      console.error('Failed to parse fix response:', error);
      console.log('Response content:', response);
      throw new Error(`Failed to parse AI response: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async applyFixesToFile(
    uri: string, 
    fixes: CodeFix[], 
    options: { dryRun: boolean; createBackup: boolean }
  ): Promise<{ 
    appliedFixes: CodeFix[]; 
    failedFixes: { fix: CodeFix; error: string }[]; 
    fileChange?: FileChange 
  }> {
    const filePath = uri.replace('file://', '');
    const originalContent = await fs.readFile(filePath, 'utf-8');
    
    // Sort fixes by position (bottom to top to avoid offset issues)
    const sortedFixes = [...fixes].sort((a, b) => {
      const aStart = a.edits[0]?.range.start;
      const bStart = b.edits[0]?.range.start;
      if (!aStart || !bStart) return 0;
      return bStart.line - aStart.line || bStart.character - aStart.character;
    });

    let modifiedContent = originalContent;
    const appliedFixes: CodeFix[] = [];
    const failedFixes: { fix: CodeFix; error: string }[] = [];

    for (const fix of sortedFixes) {
      try {
        modifiedContent = this.applyTextEdits(modifiedContent, fix.edits);
        appliedFixes.push(fix);
      } catch (error) {
        failedFixes.push({
          fix,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    const fileChange: FileChange = {
      uri,
      originalContent,
      newContent: modifiedContent,
      diff: this.generateDiff(originalContent, modifiedContent, filePath)
    };

    // Apply changes to file if not dry run
    if (!options.dryRun && modifiedContent !== originalContent) {
      if (options.createBackup) {
        await fs.writeFile(`${filePath}.backup`, originalContent, 'utf-8');
      }
      await fs.writeFile(filePath, modifiedContent, 'utf-8');
    }

    return {
      appliedFixes,
      failedFixes,
      fileChange: modifiedContent !== originalContent ? fileChange : undefined
    };
  }

  private applyTextEdits(content: string, edits: TextEdit[]): string {
    const lines = content.split('\n');
    
    for (const edit of edits) {
      const { range, newText } = edit;
      const startLine = range.start.line;
      const startChar = range.start.character;
      const endLine = range.end.line;
      const endChar = range.end.character;

      if (startLine === endLine) {
        // Single line edit
        const line = lines[startLine] || '';
        lines[startLine] = line.substring(0, startChar) + newText + line.substring(endChar);
      } else {
        // Multi-line edit
        const firstLine = lines[startLine] || '';
        const lastLine = lines[endLine] || '';
        
        const newLine = firstLine.substring(0, startChar) + newText + lastLine.substring(endChar);
        lines.splice(startLine, endLine - startLine + 1, newLine);
      }
    }

    return lines.join('\n');
  }

  private generateDiff(original: string, modified: string, filePath: string): string {
    // Simple diff generation - in a real implementation, you'd use a proper diff library
    const originalLines = original.split('\n');
    const modifiedLines = modified.split('\n');
    
    const diff: string[] = [];
    diff.push(`--- ${filePath}`);
    diff.push(`+++ ${filePath}`);
    
    let i = 0, j = 0;
    while (i < originalLines.length || j < modifiedLines.length) {
      if (i < originalLines.length && j < modifiedLines.length && originalLines[i] === modifiedLines[j]) {
        i++;
        j++;
      } else if (i < originalLines.length) {
        diff.push(`-${originalLines[i]}`);
        i++;
      } else {
        diff.push(`+${modifiedLines[j]}`);
        j++;
      }
    }
    
    return diff.join('\n');
  }

  private async runTests(): Promise<TestResult> {
    const startTime = Date.now();
    
    try {
      const { exec } = require('child_process');
      const { promisify } = require('util');
      const execAsync = promisify(exec);
      
      const result = await execAsync('npm test', { timeout: 60000 });
      
      return {
        success: result.exitCode === 0,
        output: result.stdout || '',
        errors: result.stderr ? [result.stderr] : [],
        duration: Date.now() - startTime
      };
    } catch (error: any) {
      return {
        success: false,
        output: error.stdout || '',
        errors: [error.stderr || error.message || 'Unknown test error'],
        duration: Date.now() - startTime
      };
    }
  }

  // Helper methods
  private groupDiagnosticsByFile(diagnostics: LSPDiagnostic[]): Map<string, LSPDiagnostic[]> {
    const grouped = new Map<string, LSPDiagnostic[]>();
    for (const diagnostic of diagnostics) {
      const existing = grouped.get(diagnostic.uri) || [];
      existing.push(diagnostic);
      grouped.set(diagnostic.uri, existing);
    }
    return grouped;
  }

  private groupFixesByFile(fixes: CodeFix[]): Map<string, CodeFix[]> {
    const grouped = new Map<string, CodeFix[]>();
    for (const fix of fixes) {
      const existing = grouped.get(fix.uri) || [];
      existing.push(fix);
      grouped.set(fix.uri, existing);
    }
    return grouped;
  }

  private rangesOverlap(edits1: TextEdit[], edits2: TextEdit[]): boolean {
    for (const edit1 of edits1) {
      for (const edit2 of edits2) {
        const range1 = edit1.range;
        const range2 = edit2.range;
        
        if (this.positionIsBeforeOrEqual(range1.start, range2.end) && 
            this.positionIsBeforeOrEqual(range2.start, range1.end)) {
          return true;
        }
      }
    }
    return false;
  }

  private positionIsBeforeOrEqual(pos1: { line: number; character: number }, pos2: { line: number; character: number }): boolean {
    return pos1.line < pos2.line || (pos1.line === pos2.line && pos1.character <= pos2.character);
  }

  private mayHaveSideEffects(fix: CodeFix): boolean {
    // Check if fix involves potentially risky changes
    const riskKeywords = ['delete', 'remove', 'any', 'unknown', '// @ts-ignore'];
    const fixContent = JSON.stringify(fix.edits);
    return riskKeywords.some(keyword => fixContent.toLowerCase().includes(keyword.toLowerCase()));
  }

  private calculateOverallConfidence(fixes: CodeFix[]): number {
    if (fixes.length === 0) return 1.0;
    return fixes.reduce((sum, fix) => sum + fix.confidence, 0) / fixes.length;
  }

  private calculateAverageConfidence(fixes: CodeFix[]): number {
    return this.calculateOverallConfidence(fixes);
  }

  private addTokenCosts(cost1: TokenCost, cost2: TokenCost): TokenCost {
    return {
      inputTokens: cost1.inputTokens + cost2.inputTokens,
      outputTokens: cost1.outputTokens + cost2.outputTokens,
      totalTokens: cost1.totalTokens + cost2.totalTokens,
      estimatedCost: cost1.estimatedCost + cost2.estimatedCost,
      model: cost1.model || cost2.model
    };
  }

  private estimateCost(tokens: number, model: string): number {
    // Rough cost estimation - update with current pricing
    const costPer1k = model.includes('claude') ? 0.015 : 0.03;
    return (tokens / 1000) * costPer1k;
  }
}