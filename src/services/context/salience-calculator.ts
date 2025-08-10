import { injectable } from 'inversify';
import { 
  ISalienceCalculator, 
  ContextSource, 
  SalienceContext, 
  SalienceWeights,
  DiagnosticSeverity 
} from './interfaces.js';

@injectable()
export class SalienceCalculator implements ISalienceCalculator {
  private readonly weights: SalienceWeights = {
    currentFile: 2.0,      // Strong preference for current file
    selection: 3.0,        // Highest preference for user selection
    recentness: 1.5,       // Recent chat turns matter more
    relevance: 1.8,        // RAG relevance scores
    diagnosticSeverity: 1.2 // Error severity
  };

  calculateSalience(source: ContextSource, context: SalienceContext): number {
    let salience = 1.0; // Base salience
    
    // Current file bonus
    if (context.currentFile && source.metadata.file === context.currentFile) {
      salience *= this.weights.currentFile;
    }
    
    // Selection bonus (highest priority)
    if (source.type === 'selection') {
      salience *= this.weights.selection;
    }
    
    // Recentness factor for chat turns
    if (source.type === 'chatTurn' && source.metadata.timestamp) {
      const ageMinutes = (context.timestamp.getTime() - source.metadata.timestamp.getTime()) / (1000 * 60);
      const recencyMultiplier = Math.max(0.1, Math.exp(-ageMinutes / 30)); // Exponential decay over 30 minutes
      salience *= this.weights.recentness * recencyMultiplier;
    }
    
    // RAG relevance score
    if (source.type === 'ragSnippet' && 'score' in source.metadata) {
      const relevanceScore = source.metadata.score as number;
      salience *= this.weights.relevance * Math.max(0.1, relevanceScore);
    }
    
    // Diagnostic severity
    if (source.type === 'diagnostic' && source.metadata.severity) {
      const severityMultiplier = this.getSeverityMultiplier(source.metadata.severity);
      salience *= this.weights.diagnosticSeverity * severityMultiplier;
    }
    
    // File proximity bonus (same directory as current file)
    if (context.currentFile && source.metadata.file) {
      const proximityBonus = this.calculateFileProximity(context.currentFile, source.metadata.file);
      salience *= proximityBonus;
    }
    
    // Selection overlap bonus
    if (context.selection && source.metadata.range) {
      const overlapBonus = this.calculateRangeOverlap(context.selection.range, source.metadata.range);
      salience *= overlapBonus;
    }
    
    // Token efficiency factor (prefer more information per token)
    const tokenEfficiency = Math.min(2.0, source.content.length / Math.max(1, source.tokens));
    salience *= Math.max(0.5, tokenEfficiency / 10);
    
    // Language relevance (prefer same language as current file)
    if (context.currentFile && source.metadata.file) {
      const languageBonus = this.getLanguageRelevance(context.currentFile, source.metadata.file);
      salience *= languageBonus;
    }
    
    return Math.max(0.1, Math.min(10.0, salience)); // Clamp between 0.1 and 10.0
  }

  getWeights(): SalienceWeights {
    return { ...this.weights };
  }

  private getSeverityMultiplier(severity: DiagnosticSeverity): number {
    switch (severity) {
      case DiagnosticSeverity.Error:
        return 2.0;
      case DiagnosticSeverity.Warning:
        return 1.5;
      case DiagnosticSeverity.Information:
        return 1.0;
      case DiagnosticSeverity.Hint:
        return 0.8;
      default:
        return 1.0;
    }
  }

  private calculateFileProximity(currentFile: string, sourceFile: string): number {
    if (currentFile === sourceFile) {
      return 1.5; // Same file bonus
    }
    
    const currentDir = this.getDirectory(currentFile);
    const sourceDir = this.getDirectory(sourceFile);
    
    if (currentDir === sourceDir) {
      return 1.3; // Same directory bonus
    }
    
    const currentParts = currentDir.split('/');
    const sourceParts = sourceDir.split('/');
    
    // Calculate common path depth
    let commonDepth = 0;
    for (let i = 0; i < Math.min(currentParts.length, sourceParts.length); i++) {
      if (currentParts[i] === sourceParts[i]) {
        commonDepth++;
      } else {
        break;
      }
    }
    
    // Bonus based on shared directory depth
    const maxDepth = Math.max(currentParts.length, sourceParts.length);
    const proximityRatio = maxDepth > 0 ? commonDepth / maxDepth : 0;
    
    return 1.0 + (proximityRatio * 0.2); // Up to 20% bonus for proximity
  }

  private calculateRangeOverlap(range1: any, range2: any): number {
    if (!range1 || !range2) return 1.0;
    
    // Simple overlap calculation based on line ranges
    const start1 = range1.start?.line || 0;
    const end1 = range1.end?.line || 0;
    const start2 = range2.start?.line || 0;
    const end2 = range2.end?.line || 0;
    
    const overlapStart = Math.max(start1, start2);
    const overlapEnd = Math.min(end1, end2);
    
    if (overlapStart <= overlapEnd) {
      // There's an overlap
      const overlapLines = overlapEnd - overlapStart + 1;
      const totalLines = Math.max(end1 - start1 + 1, end2 - start2 + 1);
      const overlapRatio = overlapLines / totalLines;
      return 1.0 + (overlapRatio * 0.5); // Up to 50% bonus for overlap
    }
    
    // Check proximity (nearby lines)
    const distance = Math.min(
      Math.abs(start1 - end2),
      Math.abs(start2 - end1)
    );
    
    if (distance <= 10) {
      // Nearby lines get a small bonus
      const proximityBonus = Math.max(0, (10 - distance) / 10) * 0.2;
      return 1.0 + proximityBonus;
    }
    
    return 1.0; // No overlap or proximity
  }

  private getLanguageRelevance(currentFile: string, sourceFile: string): number {
    const currentExt = this.getFileExtension(currentFile);
    const sourceExt = this.getFileExtension(sourceFile);
    
    if (currentExt === sourceExt) {
      return 1.2; // Same language bonus
    }
    
    // Related languages get a smaller bonus
    const relatedLanguages: Record<string, string[]> = {
      '.ts': ['.tsx', '.js', '.jsx'],
      '.tsx': ['.ts', '.jsx', '.js'],
      '.js': ['.jsx', '.ts', '.tsx'],
      '.jsx': ['.js', '.tsx', '.ts'],
      '.py': ['.pyi', '.pyx'],
      '.cpp': ['.hpp', '.cc', '.cxx', '.h'],
      '.c': ['.h'],
      '.java': ['.kt'],
      '.kt': ['.java']
    };
    
    const related = relatedLanguages[currentExt] || [];
    if (related.includes(sourceExt)) {
      return 1.1; // Related language bonus
    }
    
    return 1.0; // No language relationship
  }

  private getDirectory(filePath: string): string {
    const lastSlash = filePath.lastIndexOf('/');
    return lastSlash > 0 ? filePath.substring(0, lastSlash) : '';
  }

  private getFileExtension(filePath: string): string {
    const lastDot = filePath.lastIndexOf('.');
    return lastDot > 0 ? filePath.substring(lastDot) : '';
  }

  /**
   * Calculate salience for multiple sources and return sorted by salience
   */
  rankSources(sources: ContextSource[], context: SalienceContext): ContextSource[] {
    const sourcesWithSalience = sources.map(source => ({
      ...source,
      salience: this.calculateSalience(source, context)
    }));
    
    return sourcesWithSalience.sort((a, b) => b.salience - a.salience);
  }

  /**
   * Update weights dynamically based on user preferences
   */
  updateWeights(newWeights: Partial<SalienceWeights>): void {
    Object.assign(this.weights, newWeights);
  }
}