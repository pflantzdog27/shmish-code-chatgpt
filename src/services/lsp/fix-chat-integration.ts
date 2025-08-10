import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IChatService } from '../chat/interfaces.js';
import { FixWorkflowResult, WorkflowIteration, LSPDiagnostic, TokenCost } from './interfaces.js';

export interface IFixChatIntegration {
  postWorkflowSummary(result: FixWorkflowResult): Promise<void>;
  postIterationUpdate(iteration: WorkflowIteration, iterationNumber: number): Promise<void>;
  postDiagnosticsSummary(diagnostics: LSPDiagnostic[]): Promise<void>;
}

@injectable()
export class FixChatIntegration implements IFixChatIntegration {
  constructor(
    @inject(TYPES.ChatService) private chatService: IChatService
  ) {}

  async postWorkflowSummary(result: FixWorkflowResult): Promise<void> {
    const message = this.formatWorkflowSummary(result);
    

    // Add to chat history (this would need to be implemented in the chat service)
    // For now, we'll simulate by sending a message from the assistant
    try {
      await this.chatService.sendMessage(
        `Here's a summary of the AI fix workflow that just completed:\n\n${message}`,
        { provider: 'anthropic' }
      );
    } catch (error) {
      console.error('Failed to post workflow summary to chat:', error);
    }
  }

  async postIterationUpdate(iteration: WorkflowIteration, iterationNumber: number): Promise<void> {
    // Only post updates for significant iterations or failures
    if (iteration.fixesApplied === 0 && iteration.fixesGenerated > 0) {
      const message = `🔧 Fix Iteration ${iterationNumber}: Generated ${iteration.fixesGenerated} fixes but couldn't apply them. ${iteration.remainingIssues.length} issues remaining.`;
      
      try {
        await this.chatService.sendMessage(message, { provider: 'anthropic' });
      } catch (error) {
        console.error('Failed to post iteration update to chat:', error);
      }
    }
  }

  async postDiagnosticsSummary(diagnostics: LSPDiagnostic[]): Promise<void> {
    if (diagnostics.length === 0) {
      return;
    }

    const summary = this.formatDiagnosticsSummary(diagnostics);
    const message = `📋 **Current Code Issues Summary**\n\n${summary}\n\n_Use the "Fix with AI" button to attempt automated fixes._`;
    
    try {
      await this.chatService.sendMessage(message, { provider: 'anthropic' });
    } catch (error) {
      console.error('Failed to post diagnostics summary to chat:', error);
    }
  }

  private formatWorkflowSummary(result: FixWorkflowResult): string {
    const {
      success,
      iterations,
      totalTokenCost,
      finalDiagnostics,
      summary,
      duration
    } = result;

    const sections: string[] = [];

    // Header with success status
    sections.push(
      success 
        ? '🎉 **AI Fix Workflow - Completed Successfully**'
        : '⚠️ **AI Fix Workflow - Completed with Issues**'
    );

    // Quick stats
    const stats = [
      `**Duration:** ${this.formatDuration(duration)}`,
      `**Iterations:** ${iterations.length}`,
      `**Issues Fixed:** ${summary.issuesFixed}`,
      `**Issues Remaining:** ${summary.issuesRemaining}`,
      `**Token Cost:** ${this.formatTokenCost(totalTokenCost)}`
    ];
    sections.push(stats.join(' • '));

    // Detailed breakdown
    if (summary.issuesFixed > 0) {
      sections.push('\n**✅ Successfully Fixed:**');
      const fixedByType = this.calculateFixedIssues(iterations[0]?.diagnosticsCount || 0, summary);
      if (fixedByType.typescript > 0) sections.push(`• ${fixedByType.typescript} TypeScript errors`);
      if (fixedByType.eslint > 0) sections.push(`• ${fixedByType.eslint} ESLint issues`);
      if (fixedByType.other > 0) sections.push(`• ${fixedByType.other} other issues`);
    }

    // Remaining issues
    if (finalDiagnostics.length > 0) {
      sections.push('\n**⚠️ Remaining Issues:**');
      const { typescript, eslint, other } = summary.categorizedIssues;
      if (typescript > 0) sections.push(`• ${typescript} TypeScript errors`);
      if (eslint > 0) sections.push(`• ${eslint} ESLint issues`);
      if (other > 0) sections.push(`• ${other} other issues`);

      // Show top remaining issues
      const topIssues = finalDiagnostics.slice(0, 3);
      if (topIssues.length > 0) {
        sections.push('\n**Top Remaining Issues:**');
        topIssues.forEach((diagnostic, i) => {
          const fileName = this.getFileName(diagnostic.uri);
          const line = diagnostic.range.start.line + 1;
          sections.push(`${i + 1}. \`${fileName}:${line}\` - ${diagnostic.message}`);
        });
        
        if (finalDiagnostics.length > 3) {
          sections.push(`_... and ${finalDiagnostics.length - 3} more issues_`);
        }
      }
    }

    // Iteration performance
    if (iterations.length > 1) {
      sections.push('\n**🔄 Iteration Breakdown:**');
      iterations.forEach((iteration, i) => {
        const efficiency = iteration.fixesGenerated > 0 
          ? Math.round((iteration.fixesApplied / iteration.fixesGenerated) * 100)
          : 0;
        
        sections.push(
          `${i + 1}. Generated ${iteration.fixesGenerated}, applied ${iteration.fixesApplied} (${efficiency}% success) - ${this.formatTokenCost(iteration.tokenCost)}`
        );
      });
    }

    // Recommendations
    if (summary.recommendations.length > 0) {
      sections.push('\n**💡 Recommendations:**');
      summary.recommendations.forEach(rec => {
        sections.push(`• ${rec}`);
      });
    }

    // Performance insights
    const avgTokensPerIteration = totalTokenCost.totalTokens / iterations.length;
    const totalFixesAttempted = iterations.reduce((sum, it) => sum + it.fixesGenerated, 0);
    const totalFixesApplied = iterations.reduce((sum, it) => sum + it.fixesApplied, 0);
    const overallSuccessRate = totalFixesAttempted > 0 ? Math.round((totalFixesApplied / totalFixesAttempted) * 100) : 0;

    sections.push('\n**📊 Performance Metrics:**');
    sections.push(`• Fix Success Rate: ${overallSuccessRate}%`);
    sections.push(`• Avg Tokens per Iteration: ${Math.round(avgTokensPerIteration).toLocaleString()}`);
    sections.push(`• Cost Efficiency: ${(summary.issuesFixed / Math.max(totalTokenCost.estimatedCost, 0.001)).toFixed(0)} fixes per $`);

    return sections.join('\n');
  }

  private formatDiagnosticsSummary(diagnostics: LSPDiagnostic[]): string {
    const bySource = diagnostics.reduce((acc, d) => {
      acc[d.source] = (acc[d.source] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const bySeverity = diagnostics.reduce((acc, d) => {
      const severity = d.severity === 1 ? 'errors' : d.severity === 2 ? 'warnings' : 'info';
      acc[severity] = (acc[severity] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const sections: string[] = [];
    
    sections.push(`**Total Issues: ${diagnostics.length}**`);
    
    // By severity
    const severityCounts = [];
    if (bySeverity.errors) severityCounts.push(`${bySeverity.errors} errors`);
    if (bySeverity.warnings) severityCounts.push(`${bySeverity.warnings} warnings`);
    if (bySeverity.info) severityCounts.push(`${bySeverity.info} info`);
    if (severityCounts.length > 0) {
      sections.push(severityCounts.join(' • '));
    }

    // By source
    const sourceCounts = [];
    if (bySource.typescript) sourceCounts.push(`${bySource.typescript} TypeScript`);
    if (bySource.eslint) sourceCounts.push(`${bySource.eslint} ESLint`);
    if (bySource.other) sourceCounts.push(`${bySource.other} Other`);
    if (sourceCounts.length > 0) {
      sections.push('**Sources:** ' + sourceCounts.join(' • '));
    }

    // Top issues by file
    const fileGroups = diagnostics.reduce((acc, d) => {
      const fileName = this.getFileName(d.uri);
      acc[fileName] = (acc[fileName] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const topFiles = Object.entries(fileGroups)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5);

    if (topFiles.length > 0) {
      sections.push('\n**Most Affected Files:**');
      topFiles.forEach(([file, count]) => {
        sections.push(`• \`${file}\`: ${count} issues`);
      });
    }

    return sections.join('\n');
  }

  private calculateFixedIssues(_initialCount: number, summary: any): { typescript: number; eslint: number; other: number } {
    const remaining = summary.categorizedIssues;
    const totalFixed = summary.issuesFixed;
    
    // Estimate distribution of fixed issues based on remaining proportions
    const totalRemaining = remaining.typescript + remaining.eslint + remaining.other;
    
    if (totalRemaining === 0) {
      // All issues were fixed, estimate distribution
      return {
        typescript: Math.round(totalFixed * 0.6), // Assume most are TS
        eslint: Math.round(totalFixed * 0.3),
        other: Math.round(totalFixed * 0.1)
      };
    }

    // Proportional estimation
    const fixedRatio = totalFixed / (totalFixed + totalRemaining);
    return {
      typescript: Math.round(remaining.typescript * fixedRatio / (1 - fixedRatio)),
      eslint: Math.round(remaining.eslint * fixedRatio / (1 - fixedRatio)),
      other: Math.round(remaining.other * fixedRatio / (1 - fixedRatio))
    };
  }

  private formatTokenCost(cost: TokenCost): string {
    if (cost.totalTokens === 0) return '0 tokens';
    return `${cost.totalTokens.toLocaleString()} tokens ($${cost.estimatedCost.toFixed(4)})`;
  }

  private formatDuration(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  }

  private getFileName(uri: string): string {
    return uri.split('/').pop() || uri;
  }
}