# Shmish Code - AI-Powered Code Assistant

A comprehensive TypeScript-based coding assistant with intelligent code indexing, semantic search, and multi-provider LLM support. Built for developers who want Cursor-like functionality with complete control and extensibility.

## 🚀 Features

### Core LLM Client (`@shmish/core-llm`)
- **Multi-Provider Support**: Anthropic Claude and OpenAI GPT models
- **Complete API Coverage**: Chat, completion, tool calling, and streaming
- **Server-Sent Events**: Real-time streaming with progress tracking
- **Usage Metering**: Token tracking with rolling statistics and cost estimation
- **Type Safety**: Full TypeScript support with Zod schema validation

### Intelligent Indexing (`@shmish/agent-indexer`)
- **Syntax-Aware Chunking**: Language-specific code parsing and chunking
- **Multi-Language Support**: TypeScript, JavaScript, Python, Go, Rust, Java, C++
- **Git Integration**: Respects .gitignore and custom exclusion patterns
- **Vector Storage**: Efficient SQLite-based vector storage with similarity search
- **Pluggable Embeddings**: OpenAI embeddings with mock provider for testing

### RAG Retrieval (`@shmish/core-rag`)
- **Semantic Search**: Find relevant code using natural language queries
- **Query Enhancement**: Automatic query expansion with synonyms and context
- **Smart Reranking**: Advanced relevance scoring with multiple factors
- **Context Building**: Intelligent code snippet formatting for LLM consumption
- **Performance Optimization**: Caching and efficient retrieval algorithms

### UI Components (`@shmish/ui-index-status`)
- **Index Status Panel**: Real-time indexing progress and statistics
- **Progress Visualization**: Beautiful progress bars with time estimates
- **React Hook**: Easy integration with `useIndexStatus` hook
- **WebSocket Support**: Real-time updates with polling fallback

## 📦 Installation

```bash
# Install core packages
npm install @shmish/core-llm @shmish/agent-indexer @shmish/core-rag

# Install UI components (optional)
npm install @shmish/ui-index-status

# Install CLI tools globally
npm install -g @shmish/agent-indexer
```

## 🔧 Quick Start

### 1. Set up Environment Variables

```bash
# .env
OPENAI_API_KEY=your_openai_key_here
ANTHROPIC_API_KEY=your_anthropic_key_here
```

### 2. Basic LLM Usage

```typescript
import { LLMClientFactory } from '@shmish/core-llm';

// Create an OpenAI client
const llm = LLMClientFactory.create({
  provider: 'openai',
  model: 'gpt-4',
  apiKey: process.env.OPENAI_API_KEY!,
  maxTokens: 2000,
});

// Chat with the model
const response = await llm.chat([
  { role: 'user', content: 'Explain TypeScript generics' }
]);

console.log(response.content);

// Stream responses
for await (const chunk of llm.stream({
  messages: [{ role: 'user', content: 'Write a React component' }]
})) {
  if (chunk.type === 'content') {
    process.stdout.write(chunk.content);
  }
}
```

### 3. Index Your Codebase

```typescript
import { ProjectIndexer } from '@shmish/agent-indexer';
import { SQLiteStorage } from '@shmish/agent-indexer/storage';
import { OpenAIEmbeddingProvider } from '@shmish/agent-indexer/embeddings';

// Set up storage and embeddings
const storage = new SQLiteStorage({
  dbPath: './code-index.db',
  vectorDimensions: 1536,
});

const embeddings = new OpenAIEmbeddingProvider({
  apiKey: process.env.OPENAI_API_KEY!,
  model: 'text-embedding-3-large',
});

// Create indexer
const indexer = new ProjectIndexer(storage, embeddings, {
  excludePaths: ['node_modules/**', '.git/**', 'dist/**'],
  includePaths: ['**/*.{ts,tsx,js,jsx,py}'],
  maxFileSize: 1024 * 1024, // 1MB
});

// Index your project
const stats = await indexer.indexProject({
  rootPath: './src',
  batchSize: 50,
});

console.log(`Indexed ${stats.filesProcessed} files, ${stats.chunksCreated} chunks`);
```

### 4. Search Your Code

```typescript
import { RAGRetriever } from '@shmish/core-rag';

const retriever = new RAGRetriever(storage, embeddings);

// Find authentication-related code
const results = await retriever.retrieve({
  query: 'user authentication login validation',
  config: {
    k: 5,
    scoreThreshold: 0.7,
    rerankResults: true,
    hybridSearch: true,
  },
});

// Build context for LLM
const context = await retriever.buildContextString(results.snippets);

// Use with LLM
const response = await llm.chat([
  { role: 'system', content: `Code context:\n${context}` },
  { role: 'user', content: 'How does authentication work in this codebase?' }
]);
```

### 5. CLI Usage

```bash
# Generate config file
shmish-indexer config

# Index your project
shmish-indexer index ./src --languages typescript javascript

# Search indexed code
shmish-indexer search "user authentication" --k 5

# Check index status
shmish-indexer status

# Clear index
shmish-indexer clear --yes
```

### 6. React UI Integration

```tsx
import { IndexStatusPanel, useIndexStatus } from '@shmish/ui-index-status';

function App() {
  const { startReindex } = useIndexStatus();

  const handleReindex = async () => {
    await startReindex({
      languages: ['typescript', 'javascript'],
      fullReindex: false,
    });
  };

  return (
    <div className="p-4">
      <IndexStatusPanel 
        onReindex={handleReindex}
        refreshInterval={3000}
      />
    </div>
  );
}
```

## Architecture

### Core Components

- **Dependency Injection**: Inversify container for service management
- **LLM Providers**: Abstracted interface for multiple AI providers
- **Chat Service**: Tool-enabled conversations with context awareness
- **Diff Service**: Code modification with preview and validation
- **Indexing Service**: Vector-based repository search with ChromaDB
- **Terminal Service**: Process execution and management
- **Git Service**: Repository operations and status tracking
- **Theme Service**: Dynamic theming with persistence
- **Extension Manager**: Plugin system with sandboxed API

### File Structure

```
src/
├── core/           # Dependency injection and types
├── providers/      # LLM provider implementations  
├── services/       # Core business logic services
├── extensions/     # Extension API and management
├── ui/            # React components and themes
└── index.ts       # Application entry point
```

## Usage Examples

### Basic Chat Interaction

```typescript
const chatService = container.get<IChatService>(TYPES.ChatService);

// Send a message with context
const response = await chatService.sendMessage(
  'Help me refactor this function',
  {
    currentFile: 'src/utils.ts',
    selection: {
      start: { line: 10, column: 0 },
      end: { line: 20, column: 0 },
      text: 'function oldCode() { ... }'
    }
  }
);
```

### Inline Code Editing

```typescript
const diffService = container.get<IDiffService>(TYPES.DiffService);

// Create an inline edit
const edit = {
  startLine: 5,
  endLine: 7,
  replacement: 'const newCode = () => {\n  return improved();\n}'
};

// Preview the changes
const preview = diffService.previewEdit(originalCode, edit);
console.log(`+${preview.stats.additions} -${preview.stats.deletions}`);

// Apply the edit
const modifiedCode = diffService.createInlineEdit(originalCode, edit);
```

### Repository Indexing

```typescript
const indexingService = container.get<IIndexingService>(TYPES.IndexingService);

// Index the current repository
await indexingService.indexRepository('./');

// Search for relevant code
const results = await indexingService.search('authentication logic', 5);
results.forEach(result => {
  console.log(`${result.path}: ${result.snippet}`);
});
```

### Extension Development

```typescript
// extensions/my-extension/index.ts
export function activate(context: ExtensionContext) {
  // Register a command
  const disposable = context.api.commands.registerCommand(
    'myExtension.hello',
    () => {
      context.api.window.showMessage('Hello from extension!');
    }
  );
  
  context.subscriptions.push(disposable);
}
```

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `ANTHROPIC_API_KEY` | Claude API key | - |
| `OPENAI_API_KEY` | OpenAI API key | - |
| `PORT` | Server port | 3000 |
| `DEFAULT_THEME` | Initial theme | dark |
| `TELEMETRY_ENABLED` | Usage tracking | false |
| `EXTENSION_DIR` | Extension directory | ./extensions |

### Theme Customization

Register custom themes programmatically:

```typescript
const themeService = container.get<IThemeService>(TYPES.ThemeService);

themeService.registerTheme({
  name: 'custom-dark',
  type: 'dark',
  theme: {
    name: 'Custom Dark',
    type: 'dark',
    colors: { /* custom colors */ },
    fonts: { /* custom fonts */ },
    spacing: { /* custom spacing */ }
  }
});
```

## Testing

The project includes comprehensive unit tests:

```bash
# Run all tests
npm test

# Run with coverage
npm test -- --coverage

# Run specific test file
npm test diff.test.ts

# Watch mode
npm test -- --watch
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes with tests
4. Ensure all tests pass: `npm test`
5. Check types: `npm run typecheck`
6. Submit a pull request

## License

MIT License - see LICENSE file for details

## Security

- No secrets are logged or committed
- Environment variables are validated on startup
- Extension API is sandboxed with limited permissions
- Telemetry is opt-in only

## Roadmap

- [ ] Web-based UI with React frontend
- [ ] Real-time collaboration features
- [ ] Plugin marketplace
- [ ] Advanced code analysis tools
- [ ] Integration with popular IDEs
- [ ] Docker containerization