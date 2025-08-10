import { injectable } from 'inversify';
import { ITokenEstimator, ContextSource } from './interfaces.js';

@injectable()
export class TokenEstimator implements ITokenEstimator {
  private readonly CHARS_PER_TOKEN = 4; // Rough approximation
  private readonly CODE_TOKEN_MULTIPLIER = 1.2; // Code tends to have more tokens per character
  private readonly JSON_TOKEN_MULTIPLIER = 1.1; // JSON structure adds tokens

  estimateTokens(text: string): number {
    if (!text) return 0;
    
    // Basic character-based estimation
    let estimate = Math.ceil(text.length / this.CHARS_PER_TOKEN);
    
    // Adjust for code-like content
    if (this.isCodeLike(text)) {
      estimate = Math.ceil(estimate * this.CODE_TOKEN_MULTIPLIER);
    }
    
    // Adjust for JSON-like content
    if (this.isJSONLike(text)) {
      estimate = Math.ceil(estimate * this.JSON_TOKEN_MULTIPLIER);
    }
    
    // Add tokens for special characters and formatting
    const specialCharCount = (text.match(/[{}[\]().,;:]/g) || []).length;
    estimate += Math.ceil(specialCharCount * 0.3);
    
    // Add tokens for whitespace patterns (indentation, etc.)
    const whitespaceCount = (text.match(/\s+/g) || []).length;
    estimate += Math.ceil(whitespaceCount * 0.1);
    
    return Math.max(1, estimate);
  }

  estimateTokensForSource(source: ContextSource): number {
    let baseTokens = this.estimateTokens(source.content);
    
    // Add tokens for metadata serialization
    const metadataTokens = this.estimateTokens(JSON.stringify(source.metadata));
    
    // Add tokens for source type and formatting
    const formatTokens = 10; // Estimated tokens for source headers and formatting
    
    return baseTokens + metadataTokens + formatTokens;
  }

  private isCodeLike(text: string): boolean {
    // Heuristics for detecting code
    const codePatterns = [
      /\b(function|class|interface|import|export|const|let|var)\b/,
      /[{}[\]()]/,
      /[=!<>]+/,
      /\/\/.+$/m,
      /\/\*[\s\S]*?\*\//,
      /\bif\s*\(.*\)\s*{/,
      /\bfor\s*\(.*\)\s*{/,
      /\breturn\b/
    ];
    
    const codeScore = codePatterns.reduce((score, pattern) => {
      return score + (pattern.test(text) ? 1 : 0);
    }, 0);
    
    return codeScore >= 2;
  }

  private isJSONLike(text: string): boolean {
    // Check if text looks like JSON
    const jsonPatterns = [
      /^\s*{[\s\S]*}\s*$/,
      /^\s*\[[\s\S]*\]\s*$/,
      /"[^"]*"\s*:/,
      /:\s*"[^"]*"/,
      /:\s*\d+/,
      /:\s*(true|false|null)/
    ];
    
    const jsonScore = jsonPatterns.reduce((score, pattern) => {
      return score + (pattern.test(text) ? 1 : 0);
    }, 0);
    
    return jsonScore >= 2;
  }

  /**
   * More accurate token estimation for specific model types
   */
  estimateTokensForModel(text: string, modelType: 'gpt' | 'claude' | 'generic' = 'generic'): number {
    const baseEstimate = this.estimateTokens(text);
    
    switch (modelType) {
      case 'gpt':
        // GPT models tend to tokenize more efficiently
        return Math.ceil(baseEstimate * 0.9);
      case 'claude':
        // Claude tokenization is similar but slightly different
        return Math.ceil(baseEstimate * 0.95);
      default:
        return baseEstimate;
    }
  }

  /**
   * Estimate tokens for a complete prompt with system message
   */
  estimatePromptTokens(content: string, systemMessage?: string): number {
    let totalTokens = this.estimateTokens(content);
    
    if (systemMessage) {
      totalTokens += this.estimateTokens(systemMessage);
    }
    
    // Add overhead for chat formatting
    const chatFormatOverhead = 20;
    
    return totalTokens + chatFormatOverhead;
  }
}