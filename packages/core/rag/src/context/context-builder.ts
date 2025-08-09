import type { CodeSnippet, ContextBuilder } from '../types/index.js';

export class SimpleContextBuilder implements ContextBuilder {
  private maxContextChars: number;

  constructor(maxContextChars: number = 5000) {
    this.maxContextChars = maxContextChars;
  }

  /**
   * Build a context string from code snippets for LLM consumption
   */
  async buildContext(snippets: CodeSnippet[], query: string): Promise<string> {
    if (snippets.length === 0) {
      return 'No relevant code snippets found.';
    }

    const contextParts: string[] = [];
    let totalChars = 0;

    // Add query context
    contextParts.push(`# Code Context for Query: "${query}"\n`);
    totalChars += contextParts[0].length;

    // Group snippets by file for better organization
    const fileGroups = this.groupByFile(snippets);

    for (const [filePath, fileSnippets] of fileGroups.entries()) {
      if (totalChars >= this.maxContextChars) break;

      const fileSection = this.buildFileSection(filePath, fileSnippets);
      
      if (totalChars + fileSection.length > this.maxContextChars) {
        // Try to include at least one snippet from this file
        const truncated = this.truncateSection(fileSection, this.maxContextChars - totalChars);
        if (truncated) {
          contextParts.push(truncated);
        }
        break;
      }

      contextParts.push(fileSection);
      totalChars += fileSection.length;
    }

    return contextParts.join('\n');
  }

  /**
   * Extract keywords from query for context enhancement
   */
  extractKeywords(query: string): string[] {
    // Simple keyword extraction
    const keywords = query
      .toLowerCase()
      .split(/\s+/)
      .filter(word => word.length > 2)
      .filter(word => !/^(the|and|or|but|in|on|at|to|for|of|with|by)$/.test(word));

    // Add programming-specific terms
    const codeTerms = query.match(/\b[a-zA-Z_][a-zA-Z0-9_]*\b/g) || [];
    const functionCalls = query.match(/\w+\(/g)?.map(match => match.slice(0, -1)) || [];
    
    return [...new Set([...keywords, ...codeTerms, ...functionCalls])];
  }

  /**
   * Expand snippets with additional context lines
   */
  async expandSnippets(snippets: CodeSnippet[]): Promise<CodeSnippet[]> {
    // For now, return snippets as-is
    // In a full implementation, this would fetch additional context from the storage
    return snippets.map(snippet => ({
      ...snippet,
      context: {
        // Mock context - in production, would fetch actual surrounding code
        functionName: this.extractFunctionName(snippet.content),
        className: this.extractClassName(snippet.content),
        parentScope: this.extractParentScope(snippet.content),
      },
    }));
  }

  /**
   * Group snippets by file path
   */
  private groupByFile(snippets: CodeSnippet[]): Map<string, CodeSnippet[]> {
    const groups = new Map<string, CodeSnippet[]>();

    for (const snippet of snippets) {
      const existing = groups.get(snippet.filePath) || [];
      existing.push(snippet);
      groups.set(snippet.filePath, existing);
    }

    // Sort snippets within each file by line number
    for (const [filePath, fileSnippets] of groups.entries()) {
      fileSnippets.sort((a, b) => a.lineSpan.start - b.lineSpan.start);
      groups.set(filePath, fileSnippets);
    }

    return groups;
  }

  /**
   * Build a formatted section for a single file
   */
  private buildFileSection(filePath: string, snippets: CodeSnippet[]): string {
    const parts: string[] = [];
    
    parts.push(`## ${filePath}\n`);

    for (const snippet of snippets) {
      parts.push(this.formatSnippet(snippet));
    }

    return parts.join('\n');
  }

  /**
   * Format a single snippet for context
   */
  private formatSnippet(snippet: CodeSnippet): string {
    const lines: string[] = [];
    
    // Add metadata header
    lines.push(`### Lines ${snippet.lineSpan.start}-${snippet.lineSpan.end} (${snippet.chunkType}, relevance: ${snippet.relevance})`);
    
    // Add function/class context if available
    if (snippet.context?.functionName) {
      lines.push(`// Function: ${snippet.context.functionName}`);
    }
    if (snippet.context?.className) {
      lines.push(`// Class: ${snippet.context.className}`);
    }
    
    // Add code block
    lines.push('```' + snippet.language);
    lines.push(snippet.content.trim());
    lines.push('```');
    lines.push(''); // Empty line for separation

    return lines.join('\n');
  }

  /**
   * Truncate a section to fit within character limit
   */
  private truncateSection(section: string, maxChars: number): string | null {
    if (section.length <= maxChars) {
      return section;
    }

    // Try to truncate at a natural boundary
    const lines = section.split('\n');
    let truncated = '';
    
    for (const line of lines) {
      if (truncated.length + line.length + 1 > maxChars - 50) { // Leave room for truncation marker
        truncated += '\n\n... (truncated)\n';
        break;
      }
      truncated += line + '\n';
    }

    return truncated.length > 100 ? truncated : null; // Only return if we got meaningful content
  }

  /**
   * Extract function name from code snippet
   */
  private extractFunctionName(content: string): string | undefined {
    // Simple regex patterns for common languages
    const patterns = [
      /function\s+(\w+)/,           // JavaScript/TypeScript
      /def\s+(\w+)/,                // Python
      /func\s+(\w+)/,               // Go
      /fn\s+(\w+)/,                 // Rust
      /(?:public|private|protected)?\s*\w+\s+(\w+)\s*\(/,  // Java/C#/C++
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) {
        return match[1];
      }
    }

    return undefined;
  }

  /**
   * Extract class name from code snippet
   */
  private extractClassName(content: string): string | undefined {
    const patterns = [
      /class\s+(\w+)/,              // Most languages
      /struct\s+(\w+)/,             // C++/Rust/Go
      /interface\s+(\w+)/,          // TypeScript/Java/C#
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) {
        return match[1];
      }
    }

    return undefined;
  }

  /**
   * Extract parent scope information
   */
  private extractParentScope(content: string): string | undefined {
    // This would be more sophisticated in a real implementation
    // For now, just look for namespace or module declarations
    const patterns = [
      /namespace\s+(\w+)/,
      /module\s+(\w+)/,
      /package\s+(\w+)/,
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match) {
        return match[1];
      }
    }

    return undefined;
  }
}

export class AdvancedContextBuilder extends SimpleContextBuilder {
  constructor(maxContextChars: number = 8000) {
    super(maxContextChars);
  }

  /**
   * Build context with enhanced semantic grouping
   */
  async buildContext(snippets: CodeSnippet[], query: string): Promise<string> {
    if (snippets.length === 0) {
      return 'No relevant code snippets found.';
    }

    // Group snippets semantically
    const semanticGroups = this.groupSemantically(snippets, query);
    
    const contextParts: string[] = [];
    contextParts.push(`# Code Context for Query: "${query}"\n`);

    for (const [groupName, groupSnippets] of semanticGroups.entries()) {
      contextParts.push(`## ${groupName}\n`);
      
      for (const snippet of groupSnippets.slice(0, 3)) { // Limit snippets per group
        contextParts.push(this.formatSnippetWithSimilarity(snippet, query));
      }
    }

    return contextParts.join('\n');
  }

  /**
   * Group snippets by semantic similarity and relevance
   */
  private groupSemantically(snippets: CodeSnippet[], query: string): Map<string, CodeSnippet[]> {
    const groups = new Map<string, CodeSnippet[]>();
    const queryKeywords = this.extractKeywords(query);

    for (const snippet of snippets) {
      const groupName = this.determineSemanticGroup(snippet, queryKeywords);
      const existing = groups.get(groupName) || [];
      existing.push(snippet);
      groups.set(groupName, existing);
    }

    return groups;
  }

  /**
   * Determine semantic group for a snippet
   */
  private determineSemanticGroup(snippet: CodeSnippet, queryKeywords: string[]): string {
    const content = snippet.content.toLowerCase();

    // Check for specific patterns
    if (snippet.chunkType === 'function') {
      return 'Function Definitions';
    }
    if (snippet.chunkType === 'class') {
      return 'Class Definitions';
    }
    if (snippet.chunkType === 'interface') {
      return 'Interface Definitions';
    }
    if (content.includes('test') || content.includes('spec')) {
      return 'Tests';
    }
    if (content.includes('config') || content.includes('setting')) {
      return 'Configuration';
    }
    if (queryKeywords.some(keyword => content.includes(keyword))) {
      return 'Direct Matches';
    }

    return 'Related Code';
  }

  /**
   * Format snippet with similarity explanation
   */
  private formatSnippetWithSimilarity(snippet: CodeSnippet, query: string): string {
    const base = super['formatSnippet'](snippet);
    
    // Add similarity explanation
    const explanation = this.explainSimilarity(snippet, query);
    if (explanation) {
      return `${base}\n*Relevance: ${explanation}*\n`;
    }

    return base;
  }

  /**
   * Explain why a snippet is relevant to the query
   */
  private explainSimilarity(snippet: CodeSnippet, query: string): string {
    const content = snippet.content.toLowerCase();
    const queryLower = query.toLowerCase();
    const queryKeywords = this.extractKeywords(query);

    const reasons: string[] = [];

    // Direct keyword matches
    const matchingKeywords = queryKeywords.filter(keyword => 
      content.includes(keyword.toLowerCase())
    );
    
    if (matchingKeywords.length > 0) {
      reasons.push(`Contains keywords: ${matchingKeywords.join(', ')}`);
    }

    // Semantic type matching
    if (snippet.chunkType !== 'block') {
      reasons.push(`${snippet.chunkType} definition`);
    }

    // High similarity score
    if (snippet.score > 0.9) {
      reasons.push('High semantic similarity');
    }

    return reasons.join('; ');
  }
}