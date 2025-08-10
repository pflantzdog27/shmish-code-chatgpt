import { injectable } from 'inversify';
import { 
  IFuzzySearchService, 
  FuzzySearchOptions, 
  FuzzySearchResult, 
  FuzzySearchMatch 
} from './interfaces.js';

@injectable()
export class FuzzySearchService implements IFuzzySearchService {
  
  search<T>(
    items: T[], 
    query: string, 
    options: FuzzySearchOptions<T>
  ): FuzzySearchResult<T>[] {
    if (!query || query.trim().length === 0) {
      return items.map(item => ({ item, score: 1 }));
    }

    const {
      keys,
      threshold = 0.3,
      includeMatches = false,
      minMatchCharLength = 1,
      findAllMatches = true
    } = options;

    const results: FuzzySearchResult<T>[] = [];
    const normalizedQuery = query.toLowerCase().trim();

    for (const item of items) {
      let bestScore = 0;
      let bestMatches: FuzzySearchMatch[] = [];

      // Search across all specified keys
      for (const key of keys) {
        const text = this.extractText(item, key);
        if (!text) continue;

        const searchResult = this.searchText(text, normalizedQuery, {
          includeMatches,
          minMatchCharLength,
          findAllMatches
        });

        if (searchResult.score > bestScore) {
          bestScore = searchResult.score;
          if (includeMatches && searchResult.matches) {
            bestMatches = [{
              indices: searchResult.matches,
              value: text,
              key: typeof key === 'string' ? key : 'computed'
            }];
          }
        }
      }

      // Include item if it meets threshold
      if (bestScore >= threshold) {
        const result: FuzzySearchResult<T> = { item, score: bestScore };
        if (includeMatches && bestMatches.length > 0) {
          result.matches = bestMatches;
        }
        results.push(result);
      }
    }

    // Sort by score (descending)
    return results.sort((a, b) => b.score - a.score);
  }

  private extractText<T>(item: T, key: keyof T | ((item: T) => string)): string {
    if (typeof key === 'function') {
      return key(item);
    } else {
      const value = item[key];
      return typeof value === 'string' ? value : String(value || '');
    }
  }

  private searchText(
    text: string, 
    query: string, 
    options: {
      includeMatches?: boolean;
      minMatchCharLength?: number;
      findAllMatches?: boolean;
    }
  ): { score: number; matches?: number[][] } {
    const normalizedText = text.toLowerCase();
    const { includeMatches = false, minMatchCharLength = 1 } = options;

    // Exact match gets highest score
    if (normalizedText.includes(query)) {
      const startIndex = normalizedText.indexOf(query);
      return {
        score: 1.0,
        matches: includeMatches ? [[startIndex, startIndex + query.length - 1]] : undefined
      };
    }

    // Fuzzy matching
    const matches: number[][] = [];
    let score = 0;
    let queryIndex = 0;
    let textIndex = 0;
    let consecutiveMatches = 0;
    let matchStart = -1;

    while (textIndex < normalizedText.length && queryIndex < query.length) {
      const queryChar = query[queryIndex];
      const textChar = normalizedText[textIndex];

      if (queryChar === textChar) {
        if (matchStart === -1) {
          matchStart = textIndex;
        }
        
        consecutiveMatches++;
        queryIndex++;
        
        // Bonus for consecutive matches
        score += consecutiveMatches > 1 ? 2 : 1;
        
        // Bonus for matches at word boundaries
        if (textIndex === 0 || normalizedText[textIndex - 1] === ' ') {
          score += 1;
        }
      } else {
        if (matchStart !== -1 && consecutiveMatches >= minMatchCharLength) {
          if (includeMatches) {
            matches.push([matchStart, textIndex - 1]);
          }
        }
        matchStart = -1;
        consecutiveMatches = 0;
      }

      textIndex++;
    }

    // Handle final match
    if (matchStart !== -1 && consecutiveMatches >= minMatchCharLength) {
      if (includeMatches) {
        matches.push([matchStart, textIndex - 1]);
      }
    }

    // Normalize score based on query completion and text length
    const completionRatio = queryIndex / query.length;
    const lengthPenalty = 1 - (text.length - query.length) / text.length;
    const finalScore = (score / query.length) * completionRatio * Math.max(0.1, lengthPenalty);

    return {
      score: Math.min(1, finalScore),
      matches: includeMatches ? matches : undefined
    };
  }

  /**
   * Advanced fuzzy search with additional scoring factors
   */
  advancedSearch<T>(
    items: T[],
    query: string,
    options: FuzzySearchOptions<T> & {
      weights?: {
        exact?: number;
        prefix?: number;
        word?: number;
        consecutive?: number;
        acronym?: number;
      };
    }
  ): FuzzySearchResult<T>[] {
    const weights = {
      exact: 100,
      prefix: 80,
      word: 60,
      consecutive: 40,
      acronym: 30,
      ...options.weights
    };

    const results: FuzzySearchResult<T>[] = [];
    const normalizedQuery = query.toLowerCase().trim();
    
    for (const item of items) {
      let bestScore = 0;
      let bestMatches: FuzzySearchMatch[] = [];

      for (const key of options.keys) {
        const text = this.extractText(item, key);
        if (!text) continue;

        const normalizedText = text.toLowerCase();
        let score = 0;
        const matches: number[][] = [];

        // Exact match
        if (normalizedText === normalizedQuery) {
          score = weights.exact;
          matches.push([0, text.length - 1]);
        }
        // Prefix match
        else if (normalizedText.startsWith(normalizedQuery)) {
          score = weights.prefix;
          matches.push([0, normalizedQuery.length - 1]);
        }
        // Word boundary match
        else if (normalizedText.includes(' ' + normalizedQuery)) {
          const index = normalizedText.indexOf(' ' + normalizedQuery) + 1;
          score = weights.word;
          matches.push([index, index + normalizedQuery.length - 1]);
        }
        // Consecutive character match
        else {
          const consecutiveResult = this.findConsecutiveMatches(normalizedText, normalizedQuery);
          if (consecutiveResult.score > 0) {
            score = consecutiveResult.score * weights.consecutive;
            matches.push(...consecutiveResult.matches);
          }
        }

        // Acronym match (first letters of words)
        const acronymScore = this.calculateAcronymScore(text, normalizedQuery);
        if (acronymScore > score) {
          score = acronymScore * weights.acronym;
        }

        if (score > bestScore) {
          bestScore = score;
          if (options.includeMatches) {
            bestMatches = [{
              indices: matches,
              value: text,
              key: typeof key === 'string' ? key : 'computed'
            }];
          }
        }
      }

      if (bestScore > 0) {
        const result: FuzzySearchResult<T> = { 
          item, 
          score: bestScore / weights.exact // Normalize to 0-1
        };
        if (options.includeMatches && bestMatches.length > 0) {
          result.matches = bestMatches;
        }
        results.push(result);
      }
    }

    return results.sort((a, b) => b.score - a.score);
  }

  private findConsecutiveMatches(
    text: string, 
    query: string
  ): { score: number; matches: number[][] } {
    const matches: number[][] = [];
    let score = 0;
    let queryIndex = 0;
    let lastMatchIndex = -1;

    for (let i = 0; i < text.length && queryIndex < query.length; i++) {
      if (text[i] === query[queryIndex]) {
        if (lastMatchIndex === -1) {
          lastMatchIndex = i;
        }
        
        queryIndex++;
        score += lastMatchIndex === i - 1 ? 2 : 1; // Bonus for consecutive
        
        if (queryIndex === query.length || i === text.length - 1 || 
            (queryIndex < query.length && text[i + 1] !== query[queryIndex])) {
          matches.push([lastMatchIndex, i]);
          lastMatchIndex = -1;
        }
      }
    }

    return {
      score: queryIndex === query.length ? score : 0,
      matches
    };
  }

  private calculateAcronymScore(text: string, query: string): number {
    const words = text.split(/\s+/);
    if (words.length < query.length) return 0;

    const acronym = words.map(word => word[0]).join('').toLowerCase();
    return acronym.startsWith(query) ? query.length / acronym.length : 0;
  }
}