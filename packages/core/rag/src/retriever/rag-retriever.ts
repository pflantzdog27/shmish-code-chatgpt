import type { 
  VectorStorage, 
  EmbeddingProvider, 
  SearchResult,
  SearchFilter,
} from '@shmish/agent-indexer';
import { 
  RetrievalQuery, 
  RetrievalResult, 
  CodeSnippet, 
  RetrievalConfig,
  ContextBuilder,
  Reranker,
  QueryEnhancer,
} from '../types/index.js';
import { SimpleContextBuilder } from '../context/context-builder.js';
import { SimpleReranker } from '../context/reranker.js';
import { KeywordQueryEnhancer } from '../query/query-enhancer.js';

export class RAGRetriever {
  private storage: VectorStorage;
  private embeddingProvider: EmbeddingProvider;
  private contextBuilder: ContextBuilder;
  private reranker: Reranker;
  private queryEnhancer: QueryEnhancer;

  constructor(
    storage: VectorStorage,
    embeddingProvider: EmbeddingProvider,
    options: {
      contextBuilder?: ContextBuilder;
      reranker?: Reranker;
      queryEnhancer?: QueryEnhancer;
    } = {}
  ) {
    this.storage = storage;
    this.embeddingProvider = embeddingProvider;
    this.contextBuilder = options.contextBuilder || new SimpleContextBuilder();
    this.reranker = options.reranker || new SimpleReranker();
    this.queryEnhancer = options.queryEnhancer || new KeywordQueryEnhancer();
  }

  /**
   * Retrieve relevant code snippets for a query
   */
  async retrieve(query: RetrievalQuery): Promise<RetrievalResult> {
    const startTime = Date.now();
    const config = query.config || {};
    
    // Set defaults
    const finalConfig: RetrievalConfig = {
      k: config.k || 10,
      scoreThreshold: config.scoreThreshold || 0.7,
      rerankResults: config.rerankResults ?? true,
      includeContext: config.includeContext ?? true,
      contextLines: config.contextLines || 5,
      maxCharsPerResult: config.maxCharsPerResult || 2000,
      deduplicate: config.deduplicate ?? true,
      hybridSearch: config.hybridSearch ?? true,
    };

    // Enhance query if needed
    let searchQueries = [query.query];
    if (finalConfig.hybridSearch) {
      const expansion = await this.queryEnhancer.expandQuery(query.query, query.context);
      searchQueries = [query.query, ...expansion.expandedQueries.slice(0, 2)]; // Limit expansions
    }

    // Perform semantic search for each query
    let allResults: SearchResult[] = [];
    let semanticMatches = 0;

    for (const searchQuery of searchQueries) {
      const embedding = await this.embeddingProvider.embedSingle(searchQuery);
      const results = await this.storage.search(
        embedding.vector,
        Math.ceil(finalConfig.k * 1.5), // Get more results for better ranking
        query.filter
      );
      
      allResults.push(...results);
      semanticMatches += results.length;
    }

    // Apply score threshold
    allResults = allResults.filter(result => result.score >= finalConfig.scoreThreshold);

    // Rerank results if enabled
    let reranked = false;
    if (finalConfig.rerankResults && allResults.length > 0) {
      allResults = await this.reranker.rerank(query.query, allResults);
      reranked = true;
    }

    // Deduplicate results
    let deduplicatedCount = 0;
    if (finalConfig.deduplicate) {
      const seen = new Set<string>();
      const deduplicated: SearchResult[] = [];
      
      for (const result of allResults) {
        const key = `${result.filePath}:${result.lineSpan.start}-${result.lineSpan.end}`;
        if (!seen.has(key)) {
          seen.add(key);
          deduplicated.push(result);
        } else {
          deduplicatedCount++;
        }
      }
      
      allResults = deduplicated;
    }

    // Take top k results
    const topResults = allResults.slice(0, finalConfig.k);

    // Convert to code snippets with context
    let snippets = await this.convertToSnippets(topResults, finalConfig);

    // Add contextual information if requested
    if (finalConfig.includeContext) {
      snippets = await this.contextBuilder.expandSnippets(snippets);
    }

    const executionTime = Date.now() - startTime;

    return {
      snippets,
      totalMatches: allResults.length,
      executionTime,
      query: query.query,
      config: finalConfig,
      stats: {
        semanticMatches,
        keywordMatches: 0, // TODO: Add keyword search
        reranked,
        deduplicated: deduplicatedCount,
      },
    };
  }

  /**
   * Get similar code snippets to a given snippet
   */
  async findSimilar(snippet: CodeSnippet, k: number = 5): Promise<CodeSnippet[]> {
    // Use the snippet content as query
    const embedding = await this.embeddingProvider.embedSingle(snippet.content);
    const results = await this.storage.search(embedding.vector, k + 1); // +1 to exclude self

    // Filter out the original snippet
    const filtered = results.filter(result => result.chunk.id !== snippet.id);

    return this.convertToSnippets(filtered.slice(0, k), {
      k,
      scoreThreshold: 0.5,
      rerankResults: false,
      includeContext: true,
      contextLines: 3,
      maxCharsPerResult: 1500,
      deduplicate: false,
      hybridSearch: false,
    });
  }

  /**
   * Get code context around a specific file location
   */
  async getFileContext(
    filePath: string, 
    lineNumber: number, 
    contextLines: number = 10
  ): Promise<CodeSnippet[]> {
    // Search for chunks in the specific file around the line number
    const filter: SearchFilter = {
      filePath,
    };

    // Get all chunks for this file (we could optimize this with a specific query)
    const dummyEmbedding = new Array(1536).fill(0); // Dummy vector
    const results = await this.storage.search(dummyEmbedding, 100, filter);

    // Filter and sort by proximity to the target line
    const relevantChunks = results
      .filter(result => {
        const chunkStart = result.lineSpan.start;
        const chunkEnd = result.lineSpan.end;
        // Include chunks that overlap or are near the target line
        return Math.abs(chunkStart - lineNumber) <= contextLines * 2 ||
               Math.abs(chunkEnd - lineNumber) <= contextLines * 2 ||
               (chunkStart <= lineNumber && chunkEnd >= lineNumber);
      })
      .sort((a, b) => {
        // Sort by distance from target line
        const distA = Math.min(
          Math.abs(a.lineSpan.start - lineNumber),
          Math.abs(a.lineSpan.end - lineNumber)
        );
        const distB = Math.min(
          Math.abs(b.lineSpan.start - lineNumber),
          Math.abs(b.lineSpan.end - lineNumber)
        );
        return distA - distB;
      });

    return this.convertToSnippets(relevantChunks.slice(0, 5), {
      k: 5,
      scoreThreshold: 0,
      rerankResults: false,
      includeContext: true,
      contextLines,
      maxCharsPerResult: 3000,
      deduplicate: false,
      hybridSearch: false,
    });
  }

  /**
   * Convert search results to code snippets
   */
  private async convertToSnippets(
    results: SearchResult[], 
    config: RetrievalConfig
  ): Promise<CodeSnippet[]> {
    const snippets: CodeSnippet[] = [];

    for (const result of results) {
      let content = result.chunk.content;
      
      // Truncate if too long
      if (content.length > config.maxCharsPerResult) {
        content = content.substring(0, config.maxCharsPerResult) + '...';
      }

      const snippet: CodeSnippet = {
        id: result.chunk.id,
        content,
        language: result.chunk.language,
        filePath: result.filePath,
        lineSpan: result.lineSpan,
        score: result.score,
        relevance: this.calculateRelevance(result.score),
        chunkType: result.chunk.chunkType,
        metadata: result.chunk.metadata,
      };

      snippets.push(snippet);
    }

    return snippets;
  }

  /**
   * Calculate relevance category from score
   */
  private calculateRelevance(score: number): 'high' | 'medium' | 'low' {
    if (score >= 0.85) return 'high';
    if (score >= 0.7) return 'medium';
    return 'low';
  }

  /**
   * Build context string from snippets for LLM consumption
   */
  async buildContextString(snippets: CodeSnippet[]): Promise<string> {
    return this.contextBuilder.buildContext(snippets, '');
  }

  /**
   * Get retrieval statistics
   */
  async getStats() {
    return this.storage.getStats();
  }
}