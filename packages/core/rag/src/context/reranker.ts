import type { SearchResult } from '@shmish/agent-indexer';
import type { Reranker } from '../types/index.js';

export class SimpleReranker implements Reranker {
  /**
   * Rerank search results based on query relevance
   */
  async rerank(query: string, results: SearchResult[]): Promise<SearchResult[]> {
    const queryTerms = this.extractTerms(query);
    
    // Calculate enhanced relevance scores
    const rankedResults = results.map(result => {
      const relevanceScore = this.calculateRelevance(query, result.chunk.content);
      const termMatchScore = this.calculateTermMatch(queryTerms, result.chunk.content);
      const positionScore = this.calculatePositionScore(result);
      const typeScore = this.calculateTypeScore(result.chunk.chunkType);
      
      // Combined score with weights
      const combinedScore = (
        result.score * 0.4 +                    // Original semantic similarity
        relevanceScore * 0.3 +                 // Content relevance
        termMatchScore * 0.2 +                 // Term matching
        positionScore * 0.05 +                 // Position in file
        typeScore * 0.05                       // Chunk type importance
      );

      return {
        ...result,
        score: combinedScore,
      };
    });

    // Sort by combined score
    return rankedResults.sort((a, b) => b.score - a.score);
  }

  /**
   * Calculate relevance between query and content
   */
  calculateRelevance(query: string, content: string): number {
    const queryLower = query.toLowerCase();
    const contentLower = content.toLowerCase();
    
    let score = 0;
    const queryWords = queryLower.split(/\s+/);
    const contentWords = contentLower.split(/\s+/);
    
    // Exact phrase matches (highest weight)
    if (contentLower.includes(queryLower)) {
      score += 0.5;
    }
    
    // Individual word matches
    const matchingWords = queryWords.filter(word => 
      word.length > 2 && contentLower.includes(word)
    );
    score += (matchingWords.length / queryWords.length) * 0.3;
    
    // Code-specific patterns
    score += this.calculateCodeRelevance(query, content);
    
    return Math.min(score, 1.0);
  }

  /**
   * Extract meaningful terms from query
   */
  private extractTerms(query: string): string[] {
    // Remove common words and extract meaningful terms
    const stopWords = new Set([
      'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 
      'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 
      'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should'
    ]);

    return query
      .toLowerCase()
      .split(/\s+/)
      .filter(term => term.length > 2 && !stopWords.has(term));
  }

  /**
   * Calculate term matching score
   */
  private calculateTermMatch(queryTerms: string[], content: string): number {
    const contentLower = content.toLowerCase();
    
    let matchScore = 0;
    let totalTerms = queryTerms.length;
    
    for (const term of queryTerms) {
      if (contentLower.includes(term)) {
        // Bonus for exact matches
        const exactMatches = (contentLower.match(new RegExp(`\\b${term}\\b`, 'g')) || []).length;
        matchScore += exactMatches > 0 ? 1.0 : 0.5;
      }
    }
    
    return totalTerms > 0 ? matchScore / totalTerms : 0;
  }

  /**
   * Calculate position-based score (earlier in file = slightly higher)
   */
  private calculatePositionScore(result: SearchResult): number {
    const startLine = result.lineSpan.start;
    
    // Simple heuristic: earlier code is slightly more important
    // Normalize based on typical file length (500 lines)
    const normalizedPosition = Math.min(startLine / 500, 1);
    return 1 - (normalizedPosition * 0.2); // Small position influence
  }

  /**
   * Calculate score based on chunk type importance
   */
  private calculateTypeScore(chunkType: string): number {
    const typeWeights: Record<string, number> = {
      'function': 1.0,      // Functions are very important
      'class': 0.9,         // Classes are important
      'method': 0.9,        // Methods are important
      'interface': 0.8,     // Interfaces are quite important
      'type': 0.7,          // Type definitions are moderately important
      'comment': 0.3,       // Comments are less important for code search
      'block': 0.6,         // General blocks are moderately important
    };

    return typeWeights[chunkType] || 0.5;
  }

  /**
   * Calculate code-specific relevance factors
   */
  private calculateCodeRelevance(query: string, content: string): number {
    let codeScore = 0;
    
    // Function call patterns
    const functionCalls = query.match(/\w+\(/g) || [];
    for (const call of functionCalls) {
      const funcName = call.slice(0, -1);
      if (content.includes(funcName)) {
        codeScore += 0.2;
      }
    }
    
    // Variable/identifier patterns
    const identifiers = query.match(/\b[a-zA-Z_][a-zA-Z0-9_]*\b/g) || [];
    for (const identifier of identifiers) {
      if (identifier.length > 2 && content.includes(identifier)) {
        codeScore += 0.1;
      }
    }
    
    // Language keywords
    const codeKeywords = [
      'function', 'class', 'interface', 'type', 'const', 'let', 'var',
      'def', 'async', 'await', 'return', 'import', 'export'
    ];
    
    for (const keyword of codeKeywords) {
      if (query.includes(keyword) && content.includes(keyword)) {
        codeScore += 0.15;
      }
    }
    
    return Math.min(codeScore, 0.4); // Cap the code-specific bonus
  }
}

export class MLReranker implements Reranker {
  // Placeholder for machine learning-based reranker
  // In production, this could use a fine-tuned model for code relevance

  async rerank(query: string, results: SearchResult[]): Promise<SearchResult[]> {
    // For now, delegate to simple reranker
    // In production, this would use ML models for better ranking
    const simpleReranker = new SimpleReranker();
    return simpleReranker.rerank(query, results);
  }

  calculateRelevance(query: string, content: string): number {
    // Placeholder for ML-based relevance calculation
    const simpleReranker = new SimpleReranker();
    return simpleReranker.calculateRelevance(query, content);
  }

  /**
   * Train the ML model with query-result relevance pairs
   */
  async train(trainingData: Array<{
    query: string;
    result: SearchResult;
    relevanceScore: number; // Human-labeled relevance
  }>): Promise<void> {
    // Placeholder for training logic
    console.log(`Training with ${trainingData.length} examples`);
  }
}

export class HybridReranker implements Reranker {
  private simpleReranker: SimpleReranker;
  private mlReranker: MLReranker;
  private useML: boolean;

  constructor(useML: boolean = false) {
    this.simpleReranker = new SimpleReranker();
    this.mlReranker = new MLReranker();
    this.useML = useML;
  }

  async rerank(query: string, results: SearchResult[]): Promise<SearchResult[]> {
    if (this.useML) {
      // Combine both approaches
      const simpleRanked = await this.simpleReranker.rerank(query, results);
      const mlRanked = await this.mlReranker.rerank(query, results);
      
      // Ensemble the results (weighted average of rankings)
      return this.ensembleResults(simpleRanked, mlRanked);
    } else {
      return this.simpleReranker.rerank(query, results);
    }
  }

  calculateRelevance(query: string, content: string): number {
    return this.simpleReranker.calculateRelevance(query, content);
  }

  /**
   * Ensemble multiple ranking results
   */
  private ensembleResults(
    results1: SearchResult[], 
    results2: SearchResult[]
  ): SearchResult[] {
    // Create ranking position maps
    const ranking1 = new Map(results1.map((result, index) => [result.chunk.id, index]));
    const ranking2 = new Map(results2.map((result, index) => [result.chunk.id, index]));
    
    // Combine rankings using weighted average
    const combinedResults = results1.map(result => {
      const pos1 = ranking1.get(result.chunk.id) || results1.length;
      const pos2 = ranking2.get(result.chunk.id) || results2.length;
      
      // Convert positions to scores (higher position = lower score)
      const score1 = (results1.length - pos1) / results1.length;
      const score2 = (results2.length - pos2) / results2.length;
      
      const combinedScore = score1 * 0.6 + score2 * 0.4; // Weight simple reranker higher
      
      return {
        ...result,
        score: combinedScore,
      };
    });

    return combinedResults.sort((a, b) => b.score - a.score);
  }
}