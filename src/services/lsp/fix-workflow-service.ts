import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import {
  IFixWorkflowService,
  ILSPDiagnosticsService,
  IAIFixService,
  FixWorkflowOptions,
  FixWorkflowResult,
  FixWorkflowStatus,
  WorkflowPhase,
  WorkflowIteration,
  WorkflowSummary,
  LSPDiagnostic,
  TokenCost,
  CodeFix
} from './interfaces.js';

@injectable()
export class FixWorkflowService implements IFixWorkflowService {
  private isRunning = false;
  private currentStatus: FixWorkflowStatus = {
    isRunning: false,
    currentIteration: 0,
    totalIterations: 0,
    phase: WorkflowPhase.Initializing,
    progress: 0,
    currentActivity: 'Idle'
  };
  private shouldCancel = false;

  constructor(
    @inject(TYPES.LSPDiagnosticsService) private diagnosticsService: ILSPDiagnosticsService,
    @inject(TYPES.AIFixService) private aiFixService: IAIFixService
  ) {}

  async runFixWorkflow(options: FixWorkflowOptions = {}): Promise<FixWorkflowResult> {
    if (this.isRunning) {
      throw new Error('Fix workflow is already running');
    }

    const {
      maxRetries = 3,
      backoffMultiplier = 2,
      initialDelayMs = 1000,
      maxDelayMs = 30000,
      includeTests = true,
      dryRun = false,
      targetFiles = []
    } = options;

    this.isRunning = true;
    this.shouldCancel = false;
    const startTime = Date.now();
    
    const iterations: WorkflowIteration[] = [];
    let totalTokenCost: TokenCost = {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      estimatedCost: 0,
      model: ''
    };

    try {
      // Initialize
      this.updateStatus({
        isRunning: true,
        currentIteration: 0,
        totalIterations: maxRetries,
        phase: WorkflowPhase.Initializing,
        progress: 0,
        currentActivity: 'Initializing diagnostics service'
      });

      await this.diagnosticsService.initialize();
      
      let currentDiagnostics = await this.collectDiagnostics(targetFiles);
      let iteration = 0;

      while (iteration < maxRetries && currentDiagnostics.length > 0 && !this.shouldCancel) {
        iteration++;
        
        this.updateStatus({
          currentIteration: iteration,
          phase: WorkflowPhase.CollectingDiagnostics,
          progress: (iteration / maxRetries) * 100,
          currentActivity: `Iteration ${iteration}: Collecting diagnostics`
        });

        // Collect diagnostics for this iteration
        const iterationDiagnostics = await this.collectDiagnostics(targetFiles);
        
        if (iterationDiagnostics.length === 0) {
          console.log('No diagnostics found, workflow complete');
          break;
        }

        // Generate fixes
        this.updateStatus({
          phase: WorkflowPhase.GeneratingFixes,
          currentActivity: `Generating fixes for ${iterationDiagnostics.length} issues`
        });

        const fixResult = await this.generateFixesWithRetry(iterationDiagnostics, iteration, maxRetries);
        if (!fixResult.success) {
          // Apply backoff delay before next iteration
          const delay = Math.min(
            initialDelayMs * Math.pow(backoffMultiplier, iteration - 1),
            maxDelayMs
          );
          
          iterations.push({
            iteration,
            timestamp: new Date(),
            diagnosticsCount: iterationDiagnostics.length,
            fixesGenerated: 0,
            fixesApplied: 0,
            tokenCost: fixResult.tokenCost,
            testsPassed: false,
            remainingIssues: iterationDiagnostics,
            backoffDelay: delay
          });

          totalTokenCost = this.addTokenCosts(totalTokenCost, fixResult.tokenCost);
          
          if (iteration < maxRetries) {
            this.updateStatus({
              phase: WorkflowPhase.Initializing,
              currentActivity: `Waiting ${delay}ms before retry (iteration ${iteration} failed)`
            });
            await this.delay(delay);
          }
          continue;
        }

        // Apply fixes
        this.updateStatus({
          phase: WorkflowPhase.ApplyingFixes,
          currentActivity: `Applying ${fixResult.fixes.length} fixes`
        });

        const applyResult = await this.aiFixService.applyFixes(fixResult.fixes, {
          dryRun,
          runTests: includeTests
        });

        // Run tests if enabled
        let testsPassed = true;
        if (includeTests && !dryRun) {
          this.updateStatus({
            phase: WorkflowPhase.RunningTests,
            currentActivity: 'Running tests to validate fixes'
          });
          testsPassed = applyResult.testResults?.success ?? true;
        }

        // Validate results
        this.updateStatus({
          phase: WorkflowPhase.Validating,
          currentActivity: 'Validating fixes and collecting remaining issues'
        });

        // Get remaining diagnostics
        await this.delay(500); // Brief delay to let LSP update
        const remainingDiagnostics = await this.collectDiagnostics(targetFiles);

        const iterationTokenCost = this.addTokenCosts(fixResult.tokenCost, applyResult.totalTokenCost);
        totalTokenCost = this.addTokenCosts(totalTokenCost, iterationTokenCost);

        iterations.push({
          iteration,
          timestamp: new Date(),
          diagnosticsCount: iterationDiagnostics.length,
          fixesGenerated: fixResult.fixes.length,
          fixesApplied: applyResult.appliedFixes.length,
          tokenCost: iterationTokenCost,
          testsPassed,
          remainingIssues: remainingDiagnostics
        });

        // If tests failed or we didn't reduce the error count significantly, apply backoff
        const errorReduction = iterationDiagnostics.length - remainingDiagnostics.length;
        if (!testsPassed || errorReduction < Math.max(1, iterationDiagnostics.length * 0.1)) {
          const delay = Math.min(
            initialDelayMs * Math.pow(backoffMultiplier, iteration - 1),
            maxDelayMs
          );
          
          if (iteration < maxRetries) {
            this.updateStatus({
              phase: WorkflowPhase.Initializing,
              currentActivity: `Limited progress made, waiting ${delay}ms before next iteration`
            });
            await this.delay(delay);
          }
        }

        currentDiagnostics = remainingDiagnostics;
      }

      // Generate final results
      this.updateStatus({
        phase: WorkflowPhase.Complete,
        progress: 100,
        currentActivity: 'Workflow complete'
      });

      const finalDiagnostics = await this.collectDiagnostics(targetFiles);
      const summary = this.generateSummary(iterations, finalDiagnostics);

      return {
        success: finalDiagnostics.length === 0 || finalDiagnostics.length < (iterations[0]?.diagnosticsCount || 0),
        iterations,
        totalTokenCost,
        finalDiagnostics,
        summary,
        duration: Date.now() - startTime
      };

    } catch (error) {
      this.updateStatus({
        phase: WorkflowPhase.Error,
        currentActivity: `Error: ${error instanceof Error ? error.message : String(error)}`
      });

      const finalDiagnostics = await this.collectDiagnostics(targetFiles).catch(() => []);
      
      return {
        success: false,
        iterations,
        totalTokenCost,
        finalDiagnostics,
        summary: {
          totalIterations: iterations.length,
          issuesFixed: 0,
          issuesRemaining: finalDiagnostics.length,
          categorizedIssues: this.categorizeIssues(finalDiagnostics),
          recommendations: [`Workflow failed: ${error instanceof Error ? error.message : String(error)}`]
        },
        duration: Date.now() - startTime
      };
    } finally {
      this.isRunning = false;
      this.shouldCancel = false;
    }
  }

  getWorkflowStatus(): FixWorkflowStatus {
    return { ...this.currentStatus };
  }

  cancelWorkflow(): void {
    this.shouldCancel = true;
    this.updateStatus({
      currentActivity: 'Cancelling workflow...'
    });
  }

  private async collectDiagnostics(targetFiles: string[]): Promise<LSPDiagnostic[]> {
    if (targetFiles.length > 0) {
      const diagnostics: LSPDiagnostic[] = [];
      for (const file of targetFiles) {
        const fileDiagnostics = await this.diagnosticsService.getDiagnostics(file);
        diagnostics.push(...fileDiagnostics);
      }
      return diagnostics;
    } else {
      const allDiagnostics = await this.diagnosticsService.getAllDiagnostics();
      const diagnostics: LSPDiagnostic[] = [];
      for (const [, fileDiagnostics] of allDiagnostics) {
        diagnostics.push(...fileDiagnostics);
      }
      return diagnostics;
    }
  }

  private async generateFixesWithRetry(
    diagnostics: LSPDiagnostic[], 
    iteration: number,
    _maxRetries: number
  ): Promise<{ success: boolean; fixes: CodeFix[]; tokenCost: TokenCost }> {
    try {
      // Group diagnostics by file for more efficient processing
      const diagnosticsByFile = new Map<string, LSPDiagnostic[]>();
      for (const diagnostic of diagnostics) {
        const existing = diagnosticsByFile.get(diagnostic.uri) || [];
        existing.push(diagnostic);
        diagnosticsByFile.set(diagnostic.uri, existing);
      }

      const allFixes: CodeFix[] = [];
      let totalTokenCost: TokenCost = {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        estimatedCost: 0,
        model: ''
      };

      // Process each file separately
      for (const [uri, fileDiagnostics] of diagnosticsByFile) {
        try {
          const filePath = uri.replace('file://', '');
          const fs = await import('fs/promises');
          const fileContent = await fs.readFile(filePath, 'utf-8');
          
          const fixResult = await this.aiFixService.generateFixes(fileDiagnostics, fileContent);
          allFixes.push(...fixResult.fixes);
          totalTokenCost = this.addTokenCosts(totalTokenCost, fixResult.tokenCost);
        } catch (error) {
          console.error(`Failed to generate fixes for ${uri}:`, error);
        }
      }

      return {
        success: allFixes.length > 0,
        fixes: allFixes,
        tokenCost: totalTokenCost
      };

    } catch (error) {
      console.error(`Fix generation failed (iteration ${iteration}):`, error);
      return {
        success: false,
        fixes: [],
        tokenCost: { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCost: 0, model: 'error' }
      };
    }
  }

  private generateSummary(iterations: WorkflowIteration[], finalDiagnostics: LSPDiagnostic[]): WorkflowSummary {
    const initialCount = iterations[0]?.diagnosticsCount || 0;
    const issuesFixed = Math.max(0, initialCount - finalDiagnostics.length);
    const issuesRemaining = finalDiagnostics.length;

    const recommendations: string[] = [];
    
    if (issuesRemaining === 0) {
      recommendations.push('🎉 All issues resolved successfully!');
    } else if (issuesFixed > 0) {
      recommendations.push(`✅ Fixed ${issuesFixed} out of ${initialCount} issues`);
      recommendations.push(`⚠️ ${issuesRemaining} issues still need attention`);
    } else {
      recommendations.push('❌ No issues were automatically resolved');
      recommendations.push('Consider reviewing the errors manually or adjusting fix generation settings');
    }

    // Analyze remaining issues for recommendations
    const errorsByType = this.categorizeIssues(finalDiagnostics);
    if (errorsByType.typescript > 0) {
      recommendations.push(`🔧 ${errorsByType.typescript} TypeScript errors may need manual review`);
    }
    if (errorsByType.eslint > 0) {
      recommendations.push(`📝 ${errorsByType.eslint} ESLint issues could be auto-fixed with eslint --fix`);
    }

    return {
      totalIterations: iterations.length,
      issuesFixed,
      issuesRemaining,
      categorizedIssues: errorsByType,
      recommendations
    };
  }

  private categorizeIssues(diagnostics: LSPDiagnostic[]): { typescript: number; eslint: number; other: number } {
    const categories = { typescript: 0, eslint: 0, other: 0 };
    
    for (const diagnostic of diagnostics) {
      switch (diagnostic.source) {
        case 'typescript':
          categories.typescript++;
          break;
        case 'eslint':
          categories.eslint++;
          break;
        default:
          categories.other++;
          break;
      }
    }
    
    return categories;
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

  private updateStatus(updates: Partial<FixWorkflowStatus>): void {
    this.currentStatus = { ...this.currentStatus, ...updates };
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}