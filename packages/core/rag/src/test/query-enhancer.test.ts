import { describe, it, expect } from 'vitest';
import { KeywordQueryEnhancer } from '../query/query-enhancer.js';

describe('KeywordQueryEnhancer', () => {
  let enhancer: KeywordQueryEnhancer;

  beforeEach(() => {
    enhancer = new KeywordQueryEnhancer();
  });

  describe('expandQuery', () => {
    it('should expand simple queries with synonyms', async () => {
      const expansion = await enhancer.expandQuery('function error handling');
      
      expect(expansion.originalQuery).toBe('function error handling');
      expect(expansion.keywords.length).toBeGreaterThan(0);
      expect(expansion.synonyms.length).toBeGreaterThan(0);
      expect(expansion.expandedQueries.length).toBeGreaterThan(0);
      
      // Should include function-related synonyms
      const hasMethodSynonym = expansion.synonyms.includes('method') || 
                               expansion.synonyms.includes('procedure');
      expect(hasMethodSynonym).toBe(true);
      
      // Should include error-related synonyms
      const hasErrorSynonym = expansion.synonyms.includes('exception') ||
                              expansion.synonyms.includes('failure');
      expect(hasErrorSynonym).toBe(true);
    });

    it('should extract code-specific terms', async () => {
      const expansion = await enhancer.expandQuery('authenticateUser() method validation');
      
      const codeTerms = expansion.keywords.filter(keyword => 
        keyword === 'authenticateUser' || keyword.includes('authenticateUser')
      );
      expect(codeTerms.length).toBeGreaterThan(0);
    });

    it('should handle camelCase identifiers', async () => {
      const codeTerms = enhancer.extractCodeTerms('getUserById validateEmail createUserAccount');
      
      expect(codeTerms).toContain('getUserById');
      expect(codeTerms).toContain('validateEmail');
      expect(codeTerms).toContain('createUserAccount');
    });

    it('should handle snake_case identifiers', async () => {
      const codeTerms = enhancer.extractCodeTerms('get_user_by_id validate_email create_user');
      
      expect(codeTerms).toContain('get_user_by_id');
      expect(codeTerms).toContain('validate_email');
      expect(codeTerms).toContain('create_user');
    });

    it('should handle PascalCase identifiers', async () => {
      const codeTerms = enhancer.extractCodeTerms('UserService AuthController DatabaseManager');
      
      expect(codeTerms).toContain('UserService');
      expect(codeTerms).toContain('AuthController');
      expect(codeTerms).toContain('DatabaseManager');
    });

    it('should identify function calls', async () => {
      const codeTerms = enhancer.extractCodeTerms('call authenticate() and validate() functions');
      
      expect(codeTerms).toContain('authenticate');
      expect(codeTerms).toContain('validate');
    });

    it('should identify method chains', async () => {
      const codeTerms = enhancer.extractCodeTerms('user.profile.update() and api.auth.login()');
      
      expect(codeTerms).toContain('user.profile');
      expect(codeTerms).toContain('api.auth');
    });

    it('should filter out common English words', async () => {
      const keywords = enhancer.extractKeywords('the quick brown function jumps over lazy variable');
      
      expect(keywords).not.toContain('the');
      expect(keywords).not.toContain('over');
      expect(keywords).toContain('function');
      expect(keywords).toContain('variable');
    });

    it('should provide context-aware related terms', async () => {
      const expansion = await enhancer.expandQuery('test mocking', {
        currentFile: 'user.test.ts',
      });
      
      expect(expansion.relatedTerms).toContain('mock');
      expect(expansion.relatedTerms).toContain('spy');
    });
  });

  describe('suggestRelatedQueries', () => {
    it('should suggest variations with different contexts', async () => {
      const suggestions = await enhancer.suggestRelatedQueries('authentication function');
      
      expect(suggestions.length).toBeGreaterThan(0);
      
      const hasImplementation = suggestions.some(s => s.includes('implementation'));
      const hasExample = suggestions.some(s => s.includes('example'));
      
      expect(hasImplementation || hasExample).toBe(true);
    });

    it('should suggest language-specific variations', async () => {
      const suggestions = await enhancer.suggestRelatedQueries('user validation');
      
      expect(suggestions.length).toBeGreaterThan(0);
      
      const hasLanguageSpecific = suggestions.some(s => 
        s.includes('typescript') || s.includes('javascript') || s.includes('python')
      );
      expect(hasLanguageSpecific).toBe(true);
    });

    it('should suggest pattern-based queries', async () => {
      const suggestions = await enhancer.suggestRelatedQueries('authenticateUser function');
      
      const hasPatternSuggestion = suggestions.some(s => 
        s.includes('how to use') || s.includes('best practices') || s.includes('patterns')
      );
      expect(hasPatternSuggestion).toBe(true);
    });

    it('should limit number of suggestions', async () => {
      const suggestions = await enhancer.suggestRelatedQueries('test query with many possible variations');
      
      expect(suggestions.length).toBeLessThanOrEqual(5);
    });
  });

  describe('language-specific context', () => {
    it('should provide TypeScript-specific terms', async () => {
      const expansion = await enhancer.expandQuery('user interface', {
        currentFile: 'types.ts',
      });
      
      expect(expansion.relatedTerms).toContain('typescript');
      expect(expansion.relatedTerms).toContain('interface');
      expect(expansion.relatedTerms).toContain('type');
    });

    it('should provide React-specific terms for TSX files', async () => {
      const expansion = await enhancer.expandQuery('user component', {
        currentFile: 'UserProfile.tsx',
      });
      
      expect(expansion.relatedTerms).toContain('react');
      expect(expansion.relatedTerms).toContain('component');
      expect(expansion.relatedTerms).toContain('jsx');
    });

    it('should provide Python-specific terms', async () => {
      const expansion = await enhancer.expandQuery('user class', {
        currentFile: 'user_service.py',
      });
      
      expect(expansion.relatedTerms).toContain('python');
      expect(expansion.relatedTerms).toContain('class');
      expect(expansion.relatedTerms).toContain('def');
    });

    it('should provide Go-specific terms', async () => {
      const expansion = await enhancer.expandQuery('user struct', {
        currentFile: 'user.go',
      });
      
      expect(expansion.relatedTerms).toContain('golang');
      expect(expansion.relatedTerms).toContain('struct');
      expect(expansion.relatedTerms).toContain('interface');
    });
  });

  describe('domain-specific enhancements', () => {
    it('should enhance testing-related queries', async () => {
      const expansion = await enhancer.expandQuery('unit test function');
      
      expect(expansion.relatedTerms).toContain('mock');
      expect(expansion.relatedTerms).toContain('spy');
      expect(expansion.relatedTerms).toContain('assertion');
    });

    it('should enhance API-related queries', async () => {
      const expansion = await enhancer.expandQuery('api endpoint handler');
      
      expect(expansion.relatedTerms).toContain('endpoint');
      expect(expansion.relatedTerms).toContain('request');
      expect(expansion.relatedTerms).toContain('response');
    });

    it('should enhance async-related queries', async () => {
      const expansion = await enhancer.expandQuery('async function handler');
      
      expect(expansion.relatedTerms).toContain('await');
      expect(expansion.relatedTerms).toContain('promise');
      expect(expansion.relatedTerms).toContain('callback');
    });

    it('should enhance error-related queries', async () => {
      const expansion = await enhancer.expandQuery('error handling function');
      
      expect(expansion.relatedTerms).toContain('exception');
      expect(expansion.relatedTerms).toContain('try');
      expect(expansion.relatedTerms).toContain('catch');
    });
  });

  describe('query expansion generation', () => {
    it('should create meaningful expanded queries', async () => {
      const expansion = await enhancer.expandQuery('user authentication function');
      
      expect(expansion.expandedQueries.length).toBeGreaterThan(0);
      expect(expansion.expandedQueries.length).toBeLessThanOrEqual(3);
      
      // Should contain variations of the original query
      expansion.expandedQueries.forEach(expandedQuery => {
        expect(typeof expandedQuery).toBe('string');
        expect(expandedQuery.length).toBeGreaterThan(0);
      });
    });

    it('should replace keywords with synonyms in expansions', async () => {
      const expansion = await enhancer.expandQuery('function validation');
      
      // Look for synonym-based expansions
      const hasSynonymExpansion = expansion.expandedQueries.some(expanded => 
        expanded.includes('method') || 
        expanded.includes('procedure') ||
        expanded !== expansion.originalQuery
      );
      expect(hasSynonymExpansion).toBe(true);
    });

    it('should create implementation-focused expansions', async () => {
      const expansion = await enhancer.expandQuery('authenticateUser');
      
      const hasImplementationFocus = expansion.expandedQueries.some(expanded =>
        expanded.includes('implementation') || expanded.includes('example')
      );
      expect(hasImplementationFocus).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('should handle empty queries', async () => {
      const expansion = await enhancer.expandQuery('');
      
      expect(expansion.originalQuery).toBe('');
      expect(expansion.keywords).toHaveLength(0);
      expect(expansion.expandedQueries).toHaveLength(0);
    });

    it('should handle single-character queries', async () => {
      const expansion = await enhancer.expandQuery('a');
      
      expect(expansion.originalQuery).toBe('a');
      expect(expansion.keywords).toHaveLength(0); // Too short
    });

    it('should handle queries with only stop words', async () => {
      const expansion = await enhancer.expandQuery('the and or but');
      
      expect(expansion.keywords).toHaveLength(0);
      expect(expansion.expandedQueries).toHaveLength(0);
    });

    it('should handle special characters gracefully', async () => {
      const expansion = await enhancer.expandQuery('user.authenticate() && validate!');
      
      expect(expansion.keywords.length).toBeGreaterThan(0);
      expect(expansion.originalQuery).toBe('user.authenticate() && validate!');
    });

    it('should handle very long queries', async () => {
      const longQuery = 'function '.repeat(100) + 'authentication';
      const expansion = await enhancer.expandQuery(longQuery);
      
      expect(expansion.originalQuery).toBe(longQuery);
      expect(expansion.keywords.length).toBeGreaterThan(0);
    });
  });
});