import type { QueryEnhancer, QueryExpansion } from '../types/index.js';

export class KeywordQueryEnhancer implements QueryEnhancer {
  private codeKeywords: Set<string>;
  private synonymMap: Map<string, string[]>;

  constructor() {
    this.codeKeywords = new Set([
      'function', 'class', 'method', 'variable', 'constant', 'interface', 'type',
      'async', 'await', 'promise', 'callback', 'event', 'handler', 'listener',
      'array', 'object', 'string', 'number', 'boolean', 'null', 'undefined',
      'loop', 'condition', 'if', 'else', 'switch', 'case', 'try', 'catch',
      'import', 'export', 'module', 'package', 'library', 'framework',
      'test', 'mock', 'stub', 'unit', 'integration', 'e2e',
      'api', 'rest', 'graphql', 'http', 'request', 'response',
      'database', 'sql', 'nosql', 'query', 'schema', 'model',
    ]);

    this.synonymMap = new Map([
      ['function', ['func', 'method', 'procedure', 'routine']],
      ['variable', ['var', 'let', 'const', 'field', 'property']],
      ['array', ['list', 'collection', 'sequence']],
      ['object', ['instance', 'entity', 'record', 'struct']],
      ['error', ['exception', 'failure', 'bug', 'issue']],
      ['config', ['configuration', 'settings', 'options', 'preferences']],
      ['test', ['spec', 'unit test', 'testing', 'verification']],
      ['api', ['interface', 'endpoint', 'service', 'rest api']],
      ['database', ['db', 'storage', 'persistence', 'data store']],
      ['async', ['asynchronous', 'non-blocking', 'concurrent']],
    ]);
  }

  /**
   * Expand query with related terms and synonyms
   */
  async expandQuery(query: string, context?: any): Promise<QueryExpansion> {
    const originalQuery = query.trim();
    const keywords = this.extractKeywords(query);
    const codeTerms = this.extractCodeTerms(query);
    const synonyms = this.getSynonyms(keywords);
    const relatedTerms = await this.getRelatedTerms(query, context);

    // Generate expanded queries
    const expandedQueries = this.generateExpandedQueries(
      originalQuery, 
      keywords, 
      synonyms, 
      codeTerms
    );

    return {
      originalQuery,
      expandedQueries,
      keywords: [...keywords, ...codeTerms],
      synonyms,
      relatedTerms,
    };
  }

  /**
   * Extract general keywords from query
   */
  extractKeywords(query: string): string[] {
    const words = query.toLowerCase().split(/\s+/);
    return words.filter(word => 
      word.length > 2 && 
      !this.isStopWord(word) &&
      /^[a-zA-Z]/.test(word) // Start with letter
    );
  }

  /**
   * Extract code-specific terms from query
   */
  extractCodeTerms(query: string): string[] {
    const codeTerms: string[] = [];
    
    // Function calls
    const functionCalls = query.match(/\w+\(/g);
    if (functionCalls) {
      codeTerms.push(...functionCalls.map(call => call.slice(0, -1)));
    }
    
    // Identifiers (camelCase, snake_case, PascalCase)
    const identifiers = query.match(/\b[a-zA-Z_][a-zA-Z0-9_]*\b/g);
    if (identifiers) {
      codeTerms.push(...identifiers.filter(id => 
        id.length > 2 && 
        !this.isCommonWord(id) &&
        (this.isCamelCase(id) || this.isSnakeCase(id) || this.isPascalCase(id))
      ));
    }
    
    // Method chains
    const methodChains = query.match(/\w+\.\w+/g);
    if (methodChains) {
      codeTerms.push(...methodChains);
    }
    
    // Code keywords
    const keywords = this.extractKeywords(query);
    codeTerms.push(...keywords.filter(keyword => this.codeKeywords.has(keyword)));
    
    return [...new Set(codeTerms)];
  }

  /**
   * Generate related query suggestions
   */
  async suggestRelatedQueries(query: string): Promise<string[]> {
    const codeTerms = this.extractCodeTerms(query);
    const suggestions: string[] = [];
    
    // Add variations with different code contexts
    const contexts = ['implementation', 'example', 'usage', 'definition', 'documentation'];
    for (const context of contexts) {
      if (!query.toLowerCase().includes(context)) {
        suggestions.push(`${query} ${context}`);
      }
    }
    
    // Add language-specific variations
    const languages = ['typescript', 'javascript', 'python', 'java', 'go', 'rust'];
    for (const lang of languages) {
      if (!query.toLowerCase().includes(lang)) {
        suggestions.push(`${query} in ${lang}`);
      }
    }
    
    // Add pattern-based suggestions
    if (codeTerms.length > 0) {
      suggestions.push(`how to use ${codeTerms[0]}`);
      suggestions.push(`${codeTerms[0]} best practices`);
      suggestions.push(`${codeTerms[0]} patterns`);
    }
    
    return suggestions.slice(0, 5); // Limit suggestions
  }

  /**
   * Get synonyms for keywords
   */
  private getSynonyms(keywords: string[]): string[] {
    const synonyms: string[] = [];
    
    for (const keyword of keywords) {
      const keywordSynonyms = this.synonymMap.get(keyword.toLowerCase());
      if (keywordSynonyms) {
        synonyms.push(...keywordSynonyms);
      }
    }
    
    return [...new Set(synonyms)];
  }

  /**
   * Get contextually related terms
   */
  private async getRelatedTerms(query: string, context?: any): Promise<string[]> {
    const relatedTerms: string[] = [];
    
    // Add terms based on context
    if (context?.currentFile) {
      const fileExtension = context.currentFile.split('.').pop()?.toLowerCase();
      const languageTerms = this.getLanguageSpecificTerms(fileExtension);
      relatedTerms.push(...languageTerms);
    }
    
    // Add terms based on query patterns
    const queryLower = query.toLowerCase();
    
    if (queryLower.includes('test')) {
      relatedTerms.push('mock', 'spy', 'assertion', 'expect', 'describe', 'it');
    }
    
    if (queryLower.includes('api')) {
      relatedTerms.push('endpoint', 'request', 'response', 'middleware', 'route');
    }
    
    if (queryLower.includes('async')) {
      relatedTerms.push('await', 'promise', 'callback', 'then', 'catch');
    }
    
    if (queryLower.includes('error')) {
      relatedTerms.push('exception', 'try', 'catch', 'throw', 'handling');
    }
    
    return [...new Set(relatedTerms)];
  }

  /**
   * Generate expanded query variations
   */
  private generateExpandedQueries(
    originalQuery: string,
    keywords: string[],
    synonyms: string[],
    codeTerms: string[]
  ): string[] {
    const expanded: string[] = [];
    
    // Add synonym-based expansions
    if (synonyms.length > 0) {
      const synonymQuery = originalQuery;
      // Replace first keyword with its synonym
      for (let i = 0; i < Math.min(keywords.length, synonyms.length); i++) {
        const withSynonym = originalQuery.replace(keywords[i], synonyms[i]);
        if (withSynonym !== originalQuery) {
          expanded.push(withSynonym);
        }
      }
    }
    
    // Add code-term focused queries
    if (codeTerms.length > 0) {
      expanded.push(codeTerms.join(' '));
      
      // Add specific patterns
      for (const term of codeTerms.slice(0, 2)) {
        expanded.push(`${term} implementation`);
        expanded.push(`${term} example`);
      }
    }
    
    // Add broader context queries
    const broadTerms = this.getBroaderTerms(keywords);
    if (broadTerms.length > 0) {
      expanded.push(broadTerms.join(' '));
    }
    
    return expanded.slice(0, 3); // Limit expansions
  }

  /**
   * Get broader, more general terms
   */
  private getBroaderTerms(keywords: string[]): string[] {
    const broaderMap: Record<string, string> = {
      'async': 'asynchronous programming',
      'promise': 'asynchronous programming',
      'callback': 'asynchronous programming',
      'test': 'testing',
      'mock': 'testing',
      'api': 'web development',
      'rest': 'web development',
      'database': 'data management',
      'sql': 'database query',
    };

    return keywords
      .map(keyword => broaderMap[keyword.toLowerCase()])
      .filter(Boolean);
  }

  /**
   * Get language-specific terms
   */
  private getLanguageSpecificTerms(fileExtension?: string): string[] {
    const languageTerms: Record<string, string[]> = {
      'ts': ['typescript', 'interface', 'type', 'generic', 'decorator'],
      'tsx': ['react', 'component', 'jsx', 'props', 'state', 'hook'],
      'js': ['javascript', 'prototype', 'closure', 'hoisting'],
      'jsx': ['react', 'component', 'jsx', 'props', 'state'],
      'py': ['python', 'class', 'def', 'import', 'lambda', 'comprehension'],
      'go': ['golang', 'goroutine', 'channel', 'interface', 'struct'],
      'rs': ['rust', 'trait', 'impl', 'ownership', 'borrowing', 'lifetime'],
      'java': ['class', 'interface', 'annotation', 'generic', 'stream'],
    };

    return fileExtension ? languageTerms[fileExtension] || [] : [];
  }

  /**
   * Check if word is a stop word
   */
  private isStopWord(word: string): boolean {
    const stopWords = new Set([
      'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from',
      'has', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the',
      'to', 'was', 'were', 'will', 'with', 'the', 'this', 'but', 'they',
      'have', 'had', 'what', 'said', 'each', 'which', 'she', 'do', 'how',
      'their', 'if', 'up', 'out', 'many', 'then', 'them', 'these', 'so',
    ]);

    return stopWords.has(word.toLowerCase());
  }

  /**
   * Check if word is a common English word (not code-specific)
   */
  private isCommonWord(word: string): boolean {
    const commonWords = new Set([
      'get', 'set', 'add', 'remove', 'delete', 'create', 'update', 'find',
      'search', 'filter', 'sort', 'map', 'reduce', 'forEach', 'length',
      'size', 'count', 'value', 'key', 'data', 'item', 'element', 'list',
      'array', 'object', 'string', 'number', 'boolean', 'true', 'false',
      'null', 'undefined', 'new', 'return', 'break', 'continue', 'while',
      'for', 'if', 'else', 'switch', 'case', 'try', 'catch', 'throw',
    ]);

    return commonWords.has(word.toLowerCase());
  }

  /**
   * Check if identifier follows camelCase pattern
   */
  private isCamelCase(identifier: string): boolean {
    return /^[a-z][a-zA-Z0-9]*$/.test(identifier) && /[A-Z]/.test(identifier);
  }

  /**
   * Check if identifier follows snake_case pattern
   */
  private isSnakeCase(identifier: string): boolean {
    return /^[a-z][a-z0-9_]*$/.test(identifier) && identifier.includes('_');
  }

  /**
   * Check if identifier follows PascalCase pattern
   */
  private isPascalCase(identifier: string): boolean {
    return /^[A-Z][a-zA-Z0-9]*$/.test(identifier);
  }
}