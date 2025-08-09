# Usage Examples

This document provides comprehensive examples of using the Shmish Code packages.

## Table of Contents
- [Core LLM Client](#core-llm-client)
- [Code Indexing](#code-indexing) 
- [RAG Retrieval](#rag-retrieval)
- [UI Components](#ui-components)
- [CLI Usage](#cli-usage)
- [Advanced Patterns](#advanced-patterns)

## Core LLM Client

### Basic Chat

```typescript
import { LLMClientFactory } from '@shmish/core-llm';

const llm = LLMClientFactory.create({
  provider: 'openai',
  model: 'gpt-4',
  apiKey: process.env.OPENAI_API_KEY!,
  temperature: 0.7,
});

// Simple chat
const response = await llm.chat([
  { role: 'system', content: 'You are a helpful coding assistant.' },
  { role: 'user', content: 'Explain async/await in JavaScript' }
]);

console.log(response.content);
```

### Streaming Responses

```typescript
// Stream with progress tracking
const stream = llm.stream({
  messages: [
    { role: 'user', content: 'Write a detailed React component for user authentication' }
  ],
  maxTokens: 2000,
});

let content = '';
for await (const chunk of stream) {
  switch (chunk.type) {
    case 'content':
      content += chunk.content;
      process.stdout.write(chunk.content);
      break;
    case 'usage':
      console.log(`\nTokens used: ${chunk.usage.totalTokens}`);
      break;
    case 'error':
      console.error('Stream error:', chunk.error);
      break;
  }
}
```

### Tool Calling

```typescript
const tools = [
  {
    type: 'function' as const,
    function: {
      name: 'search_documentation',
      description: 'Search through project documentation',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
          section: { type: 'string', description: 'Documentation section to search' }
        },
        required: ['query']
      }
    }
  }
];

const response = await llm.toolCall([
  { role: 'user', content: 'How do I configure authentication in this project?' }
], tools);

if (response.toolCalls) {
  for (const toolCall of response.toolCalls) {
    const args = JSON.parse(toolCall.function.arguments);
    console.log(`Tool called: ${toolCall.function.name}`, args);
    
    // Handle tool execution
    const result = await searchDocs(args.query, args.section);
    
    // Continue conversation with tool result
    const followUp = await llm.chat([
      ...response.messages,
      {
        role: 'tool',
        content: JSON.stringify(result),
        toolCallId: toolCall.id
      }
    ]);
  }
}
```

### Provider Switching

```typescript
// Fallback between providers
async function robustLLMCall(messages: Message[]) {
  const providers = [
    { provider: 'openai', model: 'gpt-4' },
    { provider: 'anthropic', model: 'claude-3-sonnet-20240229' }
  ];

  for (const config of providers) {
    try {
      const llm = LLMClientFactory.create({
        ...config,
        apiKey: config.provider === 'openai' 
          ? process.env.OPENAI_API_KEY!
          : process.env.ANTHROPIC_API_KEY!
      });

      return await llm.chat(messages);
    } catch (error) {
      console.warn(`Provider ${config.provider} failed:`, error);
      continue;
    }
  }

  throw new Error('All providers failed');
}
```

### Usage Analytics

```typescript
const llm = LLMClientFactory.create({ /* config */ });

// Make several requests...
await llm.chat([{ role: 'user', content: 'Hello' }]);
await llm.chat([{ role: 'user', content: 'How are you?' }]);

// Get usage statistics
const stats = llm.getUsageStats();
console.log(`
Total requests: ${stats.totalRequests}
Input tokens: ${stats.totalInputTokens}
Output tokens: ${stats.totalOutputTokens}
Estimated cost: $${stats.estimatedCost.total.toFixed(4)}

Provider breakdown:
${Object.entries(stats.byProvider).map(([provider, data]) => 
  `  ${provider}: ${data.requests} requests, ${data.totalTokens} tokens`
).join('\n')}

Recent average: ${stats.rollingAverages.last10Requests.averageInputTokens} input tokens
`);

// Export for external analysis
const exportedData = llm.exportUsageData();
fs.writeFileSync('usage-stats.json', JSON.stringify(exportedData, null, 2));
```

## Code Indexing

### Basic Project Indexing

```typescript
import { 
  ProjectIndexer,
  SQLiteStorage,
  OpenAIEmbeddingProvider 
} from '@shmish/agent-indexer';

// Set up components
const storage = new SQLiteStorage({
  dbPath: './my-project-index.db',
  vectorDimensions: 1536,
});

await storage.initialize();

const embeddings = new OpenAIEmbeddingProvider({
  apiKey: process.env.OPENAI_API_KEY!,
  model: 'text-embedding-3-large',
  batchSize: 50, // Process 50 files at a time
});

const indexer = new ProjectIndexer(storage, embeddings, {
  excludePaths: [
    'node_modules/**',
    '.git/**',
    'dist/**',
    'build/**',
    '*.log',
    '*.tmp'
  ],
  includePaths: [
    '**/*.{ts,tsx,js,jsx}',
    '**/*.{py,go,rs,java,cpp,c,h}',
    '**/*.{md,txt,json}'
  ],
  maxFileSize: 2 * 1024 * 1024, // 2MB limit
  batchSize: 25,
});

// Index with progress tracking
const indexConfig = {
  rootPath: process.cwd(),
  excludePaths: ['coverage/**', 'temp/**'],
  maxFileSize: 1024 * 1024,
  batchSize: 20,
};

console.log('Starting indexing...');
const startTime = Date.now();

const stats = await indexer.indexProject(indexConfig);

const duration = Date.now() - startTime;
console.log(`
✅ Indexing completed in ${(duration / 1000).toFixed(2)}s

📊 Results:
  - Files processed: ${stats.filesProcessed}
  - Chunks created: ${stats.chunksCreated}
  - Languages detected: ${stats.languages.join(', ')}
  - Errors: ${stats.errors.length}
  
📁 Files by language:
${stats.languageStats?.map(lang => 
  `  - ${lang.language}: ${lang.fileCount} files`
).join('\n') || 'No language stats'}

${stats.errors.length > 0 ? `
⚠️ Errors encountered:
${stats.errors.slice(0, 5).map(err => 
  `  - ${err.file}: ${err.message}`
).join('\n')}${stats.errors.length > 5 ? `\n  ... and ${stats.errors.length - 5} more` : ''}
` : ''}
`);
```

### Custom Embedding Provider

```typescript
import { EmbeddingProvider, EmbeddingResult, BatchEmbeddingResult } from '@shmish/agent-indexer';

class HuggingFaceEmbeddingProvider implements EmbeddingProvider {
  readonly provider = 'huggingface';
  
  constructor(private config: {
    apiKey: string;
    model: string;
    endpoint?: string;
  }) {}

  async embedSingle(text: string): Promise<EmbeddingResult> {
    const response = await fetch(`${this.config.endpoint}/embeddings`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        input: text,
      }),
    });

    const data = await response.json();
    
    return {
      vector: data.data[0].embedding,
      usage: {
        prompt_tokens: text.split(' ').length,
        total_tokens: text.split(' ').length,
      },
    };
  }

  async embedBatch(texts: string[]): Promise<BatchEmbeddingResult> {
    // Process in smaller batches to avoid API limits
    const batchSize = 10;
    const results: EmbeddingResult[] = [];

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(text => this.embedSingle(text))
      );
      results.push(...batchResults);
    }

    return {
      embeddings: results.map(r => r.vector),
      usage: {
        prompt_tokens: results.reduce((sum, r) => sum + r.usage.prompt_tokens, 0),
        total_tokens: results.reduce((sum, r) => sum + r.usage.total_tokens, 0),
      },
    };
  }
}

// Use custom provider
const customEmbeddings = new HuggingFaceEmbeddingProvider({
  apiKey: process.env.HF_API_KEY!,
  model: 'sentence-transformers/all-MiniLM-L6-v2',
  endpoint: 'https://api-inference.huggingface.co',
});

const indexer = new ProjectIndexer(storage, customEmbeddings, config);
```

### Incremental Updates

```typescript
import { watch } from 'fs';
import { debounce } from 'lodash';

class IncrementalIndexer {
  private indexer: ProjectIndexer;
  private pendingFiles = new Set<string>();
  
  constructor(indexer: ProjectIndexer) {
    this.indexer = indexer;
  }

  startWatching(rootPath: string) {
    // Debounce file changes to avoid excessive reindexing
    const processChanges = debounce(async () => {
      if (this.pendingFiles.size === 0) return;

      const filesToUpdate = Array.from(this.pendingFiles);
      this.pendingFiles.clear();

      console.log(`Reindexing ${filesToUpdate.length} changed files...`);
      
      for (const file of filesToUpdate) {
        try {
          await this.indexer.updateFile(file);
        } catch (error) {
          console.warn(`Failed to update ${file}:`, error);
        }
      }
      
      console.log('✅ Incremental indexing complete');
    }, 2000); // Wait 2s after last change

    watch(rootPath, { recursive: true }, (eventType, filename) => {
      if (!filename || filename.includes('node_modules')) return;
      
      const fullPath = path.join(rootPath, filename);
      this.pendingFiles.add(fullPath);
      processChanges();
    });

    console.log(`👀 Watching ${rootPath} for changes...`);
  }
}

const incrementalIndexer = new IncrementalIndexer(indexer);
incrementalIndexer.startWatching('./src');
```

### Search Operations

```typescript
// Basic search
const results = await indexer.search({
  query: 'user authentication middleware',
  k: 10,
  scoreThreshold: 0.7,
});

console.log(`Found ${results.length} results:`);
results.forEach((result, i) => {
  console.log(`
${i + 1}. ${result.filePath}:${result.lineSpan.start}-${result.lineSpan.end}
   Score: ${result.score.toFixed(3)} | Type: ${result.chunk.chunkType}
   Preview: ${result.chunk.content.substring(0, 100)}...
  `);
});

// Search with filters
const filteredResults = await indexer.search({
  query: 'error handling',
  k: 5,
  scoreThreshold: 0.6,
  filter: {
    languages: ['typescript', 'javascript'],
    paths: ['src/**'],
    excludePaths: ['**/*.test.ts'],
  },
});

// Language-specific search
const pythonResults = await indexer.search({
  query: 'data processing pipeline',
  k: 8,
  filter: { languages: ['python'] },
});
```

## RAG Retrieval

### Basic Retrieval

```typescript
import { RAGRetriever } from '@shmish/core-rag';

const retriever = new RAGRetriever(storage, embeddings);

// Comprehensive search with all features
const result = await retriever.retrieve({
  query: 'how to implement user authentication with JWT tokens',
  config: {
    k: 8,
    scoreThreshold: 0.65,
    rerankResults: true,
    includeContext: true,
    contextLines: 3,
    maxCharsPerResult: 1500,
    deduplicate: true,
    hybridSearch: true,
  },
  context: {
    currentFile: 'src/auth/login.ts',
    currentSelection: {
      startLine: 45,
      endLine: 67,
    },
  },
});

console.log(`
🔍 Query: "${result.query}"
📊 Found ${result.totalMatches} matches in ${result.executionTime}ms
📈 Stats: ${result.stats.semanticMatches} semantic, reranked: ${result.stats.reranked}

📋 Results:
`);

result.snippets.forEach((snippet, i) => {
  console.log(`
${i + 1}. ${snippet.filePath}:${snippet.lineSpan.start}-${snippet.lineSpan.end}
   Relevance: ${snippet.relevance} (${snippet.score.toFixed(3)})
   Type: ${snippet.chunkType} | Language: ${snippet.language}
   
   ${snippet.content}
   ${snippet.context?.functionName ? `Function: ${snippet.context.functionName}` : ''}
   ${snippet.context?.className ? `Class: ${snippet.context.className}` : ''}
   ---
  `);
});
```

### Context Building for LLMs

```typescript
// Build rich context for LLM consumption
const contextString = await retriever.buildContextString(result.snippets);

// Use with LLM for code assistance
const llm = LLMClientFactory.create({
  provider: 'anthropic',
  model: 'claude-3-sonnet-20240229',
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

const response = await llm.chat([
  {
    role: 'system',
    content: `You are a senior software engineer helping with code review and development. 

Here is the relevant code context from the codebase:

${contextString}

Please provide accurate, helpful responses based on the actual code shown above.`
  },
  {
    role: 'user',
    content: `I'm working on the authentication system. Can you explain how JWT token validation is currently implemented and suggest any improvements?`
  }
]);

console.log('🤖 AI Response:', response.content);
```

### Advanced Query Enhancement

```typescript
import { KeywordQueryEnhancer } from '@shmish/core-rag';

const enhancer = new KeywordQueryEnhancer();

// Get query suggestions
const suggestions = await enhancer.suggestRelatedQueries(
  'authentication middleware'
);

console.log('💡 Related queries:');
suggestions.forEach(suggestion => console.log(`  - ${suggestion}`));

// Expand query with context
const expansion = await enhancer.expandQuery(
  'user login flow',
  {
    currentFile: 'src/components/LoginForm.tsx',
    recentFiles: ['src/auth/auth.service.ts', 'src/types/user.ts'],
  }
);

console.log(`
🔍 Original query: "${expansion.originalQuery}"
🎯 Keywords: ${expansion.keywords.join(', ')}
🔄 Synonyms: ${expansion.synonyms.join(', ')}
➕ Related terms: ${expansion.relatedTerms.join(', ')}

📝 Expanded queries:
${expansion.expandedQueries.map(q => `  - "${q}"`).join('\n')}
`);
```

### Similar Code Discovery

```typescript
// Find similar code patterns
const targetSnippet = {
  id: 'example',
  content: `
async function validateUserCredentials(email: string, password: string) {
  const user = await User.findByEmail(email);
  if (!user) throw new Error('User not found');
  
  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) throw new Error('Invalid password');
  
  return user;
}
  `,
  language: 'typescript',
  filePath: 'src/auth/validation.ts',
  lineSpan: { start: 15, end: 25 },
  score: 1.0,
  relevance: 'high' as const,
  chunkType: 'function',
};

const similarCode = await retriever.findSimilar(targetSnippet, 5);

console.log('🔎 Similar code patterns:');
similarCode.forEach((similar, i) => {
  console.log(`
${i + 1}. ${similar.filePath} (score: ${similar.score.toFixed(3)})
   ${similar.content.substring(0, 150)}...
  `);
});
```

### File Context Retrieval

```typescript
// Get context around specific code location
const fileContext = await retriever.getFileContext(
  'src/services/user.service.ts',
  42, // line number
  10  // context lines
);

console.log('📄 File context around line 42:');
fileContext.forEach(snippet => {
  console.log(`
Lines ${snippet.lineSpan.start}-${snippet.lineSpan.end}:
${snippet.content}
  `);
});
```

## UI Components

### Basic Index Status Panel

```tsx
import React from 'react';
import { IndexStatusPanel } from '@shmish/ui-index-status';

function IndexingDashboard() {
  const handleReindex = async () => {
    try {
      const response = await fetch('/api/index/reindex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullReindex: false,
          directories: ['src/', 'docs/'],
          languages: ['typescript', 'javascript', 'markdown'],
        }),
      });

      if (!response.ok) {
        throw new Error('Reindex failed');
      }

      console.log('✅ Reindex started successfully');
    } catch (error) {
      console.error('❌ Reindex failed:', error);
      alert('Failed to start reindexing');
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Code Index Status</h1>
      
      <IndexStatusPanel
        onReindex={handleReindex}
        refreshInterval={2000}
        className="mb-6"
      />
      
      <div className="text-sm text-gray-600">
        The index is automatically updated when files change.
        Manual reindexing is only needed for major changes or errors.
      </div>
    </div>
  );
}
```

### Custom Status Hook Usage

```tsx
import React, { useEffect } from 'react';
import { 
  useIndexStatus, 
  IndexProgressBar,
  type ReindexOptions 
} from '@shmish/ui-index-status';

function AdvancedIndexControl() {
  const {
    stats,
    progress,
    loading,
    error,
    refresh,
    startReindex,
    stopReindex,
  } = useIndexStatus({
    refreshInterval: 3000,
    onStatusChange: (status) => {
      console.log('Index status changed:', status);
      
      if (status === 'complete') {
        // Show success notification
        showNotification('✅ Indexing completed successfully!');
      } else if (status === 'error') {
        // Show error notification
        showNotification('❌ Indexing failed', 'error');
      }
    },
    onError: (error) => {
      console.error('Index status error:', error);
    },
  });

  // Custom reindex configurations
  const reindexConfigs: Record<string, ReindexOptions> = {
    quick: {
      fullReindex: false,
      directories: ['src/'],
      batchSize: 100,
    },
    full: {
      fullReindex: true,
      force: true,
      batchSize: 50,
    },
    typescript: {
      languages: ['typescript', 'tsx'],
      directories: ['src/', 'types/'],
      batchSize: 75,
    },
    docs: {
      languages: ['markdown'],
      directories: ['docs/', 'README.md'],
      batchSize: 200,
    },
  };

  if (loading) {
    return <div className="animate-pulse">Loading index status...</div>;
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded p-4">
        <h3 className="text-red-800 font-medium">Index Status Error</h3>
        <p className="text-red-600 text-sm mt-1">{error.message}</p>
        <button 
          onClick={refresh}
          className="mt-2 px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Current Status */}
      {stats && (
        <div className="bg-white border rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-4">Index Overview</h2>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">
                {stats.totalFiles.toLocaleString()}
              </div>
              <div className="text-sm text-gray-500">Files</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">
                {stats.totalChunks.toLocaleString()}
              </div>
              <div className="text-sm text-gray-500">Chunks</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-600">
                {(stats.indexSize / 1024 / 1024).toFixed(1)}MB
              </div>
              <div className="text-sm text-gray-500">Size</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-600">
                {stats.languages.length}
              </div>
              <div className="text-sm text-gray-500">Languages</div>
            </div>
          </div>

          <div className="text-xs text-gray-500">
            Last updated: {new Date(stats.lastIndexed).toLocaleString()}
          </div>
        </div>
      )}

      {/* Progress Bar */}
      {progress && progress.status !== 'idle' && (
        <div className="bg-white border rounded-lg p-6">
          <h3 className="text-md font-medium mb-4">Indexing Progress</h3>
          <IndexProgressBar 
            progress={progress}
            showDetails={true}
          />
          
          {progress.status === 'indexing' && (
            <button
              onClick={stopReindex}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
            >
              Stop Indexing
            </button>
          )}
        </div>
      )}

      {/* Reindex Controls */}
      <div className="bg-white border rounded-lg p-6">
        <h3 className="text-md font-medium mb-4">Reindex Options</h3>
        
        <div className="grid grid-cols-2 gap-3">
          {Object.entries(reindexConfigs).map(([name, config]) => (
            <button
              key={name}
              onClick={() => startReindex(config)}
              disabled={progress?.status === 'indexing'}
              className={`
                px-4 py-2 rounded font-medium
                ${progress?.status === 'indexing'
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
                }
              `}
            >
              {name.charAt(0).toUpperCase() + name.slice(1)} Reindex
            </button>
          ))}
        </div>
        
        <div className="mt-4 text-sm text-gray-600">
          <strong>Quick:</strong> Only modified files<br/>
          <strong>Full:</strong> Complete reindex<br/>
          <strong>TypeScript:</strong> TS files only<br/>
          <strong>Docs:</strong> Documentation only
        </div>
      </div>

      {/* Language Breakdown */}
      {stats?.languages && (
        <div className="bg-white border rounded-lg p-6">
          <h3 className="text-md font-medium mb-4">Languages</h3>
          <div className="space-y-2">
            {stats.languages.map((lang, index) => (
              <div key={lang.language} className="flex items-center justify-between">
                <div className="flex items-center">
                  <div 
                    className="w-3 h-3 rounded-full mr-2"
                    style={{ backgroundColor: `hsl(${(index * 30) % 360}, 60%, 50%)` }}
                  />
                  <span className="text-sm">{lang.language}</span>
                </div>
                <div className="text-sm text-gray-500">
                  {lang.files} files, {lang.chunks} chunks
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function showNotification(message: string, type: 'success' | 'error' = 'success') {
  // Implementation depends on your notification system
  console.log(`${type}: ${message}`);
}
```

## CLI Usage

### Configuration Management

```bash
# Generate a comprehensive config file
shmish-indexer config ./my-project.config.js

# Example generated config:
# export default {
#   excludePaths: [
#     'node_modules/**',
#     '.git/**',
#     'dist/**',
#     'coverage/**',
#     '**/*.min.js',
#   ],
#   includePaths: [
#     '**/*.{js,ts,tsx,jsx}',
#     '**/*.{py,go,rs,java}',
#     '**/*.md',
#   ],
#   maxFileSize: 1024 * 1024, // 1MB
#   batchSize: 50,
#   storage: {
#     type: 'sqlite',
#     dbPath: './code-index.db',
#   },
#   embeddings: {
#     provider: 'openai',
#     model: 'text-embedding-3-large',
#   },
# };

# Use custom config
shmish-indexer index --config ./my-project.config.js
```

### Advanced Indexing

```bash
# Index specific directories with language filtering
shmish-indexer index ./src ./lib \
  --languages typescript javascript python \
  --exclude "**/node_modules/**" "**/dist/**" \
  --include "**/*.{ts,js,py}" \
  --batch-size 100 \
  --verbose

# Index with mock embeddings (for testing)
shmish-indexer index ./test-project \
  --mock \
  --verbose \
  --output indexing-stats.json

# Force reindex (ignore modification times)
shmish-indexer index --force

# Index only modified files since last run
shmish-indexer index --incremental
```

### Search Operations

```bash
# Basic search
shmish-indexer search "user authentication middleware"

# Advanced search with options
shmish-indexer search "error handling patterns" \
  --k 10 \
  --threshold 0.75 \
  --format json \
  --output search-results.json

# Search with specific language filter
shmish-indexer search "async function" \
  --filter '{"languages": ["typescript", "javascript"]}' \
  --k 5

# Formatted text output
shmish-indexer search "React component lifecycle" \
  --format text \
  --k 3
```

### Status and Maintenance

```bash
# Detailed status with JSON output
shmish-indexer status --format json

# Monitor index size and performance
shmish-indexer status --verbose

# Clear index with confirmation
shmish-indexer clear --yes

# Backup and restore
shmish-indexer export --output backup.json
shmish-indexer import --input backup.json

# Health check
shmish-indexer health
```

### Scripting and Automation

```bash
#!/bin/bash
# automated-indexing.sh

echo "🚀 Starting automated code indexing..."

# Set up error handling
set -e
trap 'echo "❌ Indexing failed with error"' ERR

# Index the project
shmish-indexer index \
  --config ./project.config.js \
  --verbose \
  --output indexing-report.json

# Get status
echo "📊 Index status:"
shmish-indexer status

# Test search functionality
echo "🔍 Testing search..."
shmish-indexer search "test search query" --k 1 > /dev/null

echo "✅ Indexing completed successfully!"

# Optional: Send notification
curl -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{"text": "Code indexing completed successfully"}'
```

## Advanced Patterns

### Custom RAG Pipeline

```typescript
import {
  RAGRetriever,
  SimpleContextBuilder,
  SimpleReranker,
  KeywordQueryEnhancer,
} from '@shmish/core-rag';

class AdvancedRAGPipeline {
  private retriever: RAGRetriever;
  
  constructor(storage: VectorStorage, embeddings: EmbeddingProvider) {
    // Custom context builder with enhanced formatting
    const contextBuilder = new class extends SimpleContextBuilder {
      async buildContext(snippets: CodeSnippet[], query: string): Promise<string> {
        const grouped = this.groupByFile(snippets);
        let context = `# Code Search Results for: "${query}"\n\n`;
        
        for (const [file, fileSnippets] of grouped) {
          context += `## ${file}\n\n`;
          
          for (const snippet of fileSnippets) {
            context += `### ${snippet.chunkType} (lines ${snippet.lineSpan.start}-${snippet.lineSpan.end})\n`;
            context += `**Relevance:** ${snippet.relevance} (${snippet.score.toFixed(3)})\n\n`;
            context += `\`\`\`${snippet.language}\n${snippet.content}\n\`\`\`\n\n`;
            
            if (snippet.context?.functionName) {
              context += `*Function: \`${snippet.context.functionName}\`*\n`;
            }
            if (snippet.context?.className) {
              context += `*Class: \`${snippet.context.className}\`*\n`;
            }
            context += '\n---\n\n';
          }
        }
        
        return context;
      }
    };

    // Custom reranker with domain-specific scoring
    const reranker = new class extends SimpleReranker {
      calculateRelevance(query: string, content: string): number {
        const baseScore = super.calculateRelevance(query, content);
        
        // Boost scores for certain patterns
        let boost = 0;
        if (query.includes('test') && content.includes('describe')) boost += 0.1;
        if (query.includes('api') && content.includes('endpoint')) boost += 0.1;
        if (query.includes('auth') && content.includes('token')) boost += 0.15;
        
        return Math.min(baseScore + boost, 1.0);
      }
    };

    this.retriever = new RAGRetriever(storage, embeddings, {
      contextBuilder,
      reranker,
      queryEnhancer: new KeywordQueryEnhancer(),
    });
  }

  async retrieveWithFallback(query: string, options: {
    primaryK?: number;
    fallbackK?: number;
    minResults?: number;
  } = {}) {
    const { primaryK = 5, fallbackK = 10, minResults = 3 } = options;
    
    // Primary retrieval with high threshold
    let result = await this.retriever.retrieve({
      query,
      config: {
        k: primaryK,
        scoreThreshold: 0.8,
        rerankResults: true,
        hybridSearch: true,
      },
    });

    // Fallback with lower threshold if insufficient results
    if (result.snippets.length < minResults) {
      console.log(`Only ${result.snippets.length} high-quality results found, expanding search...`);
      
      const fallbackResult = await this.retriever.retrieve({
        query,
        config: {
          k: fallbackK,
          scoreThreshold: 0.6,
          rerankResults: true,
          hybridSearch: true,
        },
      });

      // Merge results, avoiding duplicates
      const existingIds = new Set(result.snippets.map(s => s.id));
      const additionalSnippets = fallbackResult.snippets.filter(
        s => !existingIds.has(s.id)
      );

      result = {
        ...result,
        snippets: [...result.snippets, ...additionalSnippets].slice(0, fallbackK),
        totalMatches: result.totalMatches + fallbackResult.totalMatches,
      };
    }

    return result;
  }

  async retrieveWithContext(
    query: string,
    context: {
      currentFile?: string;
      recentFiles?: string[];
      activeProject?: string;
    }
  ) {
    // Enhance query based on context
    const enhancedQuery = await this.enhanceQueryWithContext(query, context);
    
    // Retrieve with context-aware filtering
    const result = await this.retriever.retrieve({
      query: enhancedQuery,
      context,
      config: {
        k: 8,
        scoreThreshold: 0.7,
        rerankResults: true,
        hybridSearch: true,
      },
    });

    // Add file context if available
    if (context.currentFile) {
      const fileContext = await this.retriever.getFileContext(
        context.currentFile,
        1,
        20
      );
      
      // Merge file context with search results
      result.snippets = this.mergeWithFileContext(result.snippets, fileContext);
    }

    return result;
  }

  private async enhanceQueryWithContext(
    query: string,
    context: {
      currentFile?: string;
      recentFiles?: string[];
      activeProject?: string;
    }
  ): Promise<string> {
    let enhanced = query;
    
    // Add file-specific context
    if (context.currentFile) {
      const ext = context.currentFile.split('.').pop();
      const langMap: Record<string, string> = {
        'ts': 'typescript',
        'tsx': 'react typescript',
        'js': 'javascript',
        'jsx': 'react javascript',
        'py': 'python',
        'go': 'golang',
        'rs': 'rust',
      };
      
      if (ext && langMap[ext]) {
        enhanced += ` ${langMap[ext]}`;
      }
    }

    return enhanced;
  }

  private mergeWithFileContext(
    searchResults: CodeSnippet[],
    fileContext: CodeSnippet[]
  ): CodeSnippet[] {
    // Merge and deduplicate based on line overlap
    const merged = [...searchResults];
    const addedRanges = searchResults.map(s => s.lineSpan);

    for (const contextSnippet of fileContext) {
      const hasOverlap = addedRanges.some(range => 
        this.rangesOverlap(range, contextSnippet.lineSpan)
      );
      
      if (!hasOverlap) {
        merged.push({
          ...contextSnippet,
          relevance: 'low', // Context snippets have lower relevance
        });
      }
    }

    return merged.sort((a, b) => b.score - a.score);
  }

  private rangesOverlap(
    range1: { start: number; end: number },
    range2: { start: number; end: number }
  ): boolean {
    return range1.start <= range2.end && range2.start <= range1.end;
  }
}

// Usage
const advancedRAG = new AdvancedRAGPipeline(storage, embeddings);

const result = await advancedRAG.retrieveWithContext(
  'user authentication flow',
  {
    currentFile: 'src/auth/login.component.ts',
    recentFiles: ['src/auth/auth.service.ts', 'src/types/user.ts'],
    activeProject: 'ecommerce-app',
  }
);
```

### Integration with Development Tools

```typescript
// VS Code Extension Integration
class VSCodeIndexingExtension {
  private indexer: ProjectIndexer;
  private ragRetriever: RAGRetriever;

  constructor() {
    // Initialize with workspace-specific config
    const workspaceRoot = vscode.workspace.rootPath!;
    this.setupIndexing(workspaceRoot);
  }

  // Command: Search code semantically
  async searchCommand() {
    const query = await vscode.window.showInputBox({
      prompt: 'Enter your search query',
      placeholder: 'e.g., "authentication middleware error handling"'
    });

    if (!query) return;

    const results = await this.ragRetriever.retrieve({
      query,
      config: { k: 10, scoreThreshold: 0.7 },
    });

    // Show results in quickpick
    const quickPickItems = results.snippets.map(snippet => ({
      label: `${snippet.filePath}:${snippet.lineSpan.start}`,
      description: snippet.chunkType,
      detail: snippet.content.substring(0, 100) + '...',
      snippet,
    }));

    const selected = await vscode.window.showQuickPick(quickPickItems);
    if (selected) {
      // Open file and navigate to line
      const doc = await vscode.workspace.openTextDocument(selected.snippet.filePath);
      const editor = await vscode.window.showTextDocument(doc);
      const line = selected.snippet.lineSpan.start - 1;
      const range = new vscode.Range(line, 0, line, 0);
      editor.selection = new vscode.Selection(range.start, range.end);
      editor.revealRange(range);
    }
  }

  // Auto-index on file save
  onFileSave(document: vscode.TextDocument) {
    if (this.shouldIndex(document.fileName)) {
      // Debounced reindexing
      this.scheduleReindex(document.fileName);
    }
  }

  private shouldIndex(fileName: string): boolean {
    const indexed = ['.ts', '.tsx', '.js', '.jsx', '.py', '.go', '.rs'];
    return indexed.some(ext => fileName.endsWith(ext));
  }
}
```

This comprehensive guide covers the major usage patterns for all Shmish Code packages. Each example is production-ready and demonstrates real-world integration scenarios.