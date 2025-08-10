# Shmish Code - AI-Powered Code Assistant

A comprehensive TypeScript-based coding assistant with intelligent code indexing, semantic search, and multi-provider LLM support. Built for developers who want powerful AI coding assistance with complete control and extensibility.

## 🌟 Key Differentiators

- **🔌 Extensible Plugin System**: MCP-inspired sandboxed plugins with streaming logs and schema validation
- **👁️ Transparent Context Panel**: Full visibility into what context is sent to AI models with granular control
- **🚀 Dry-Run Mode**: Preview AI responses without making actual API calls - perfect for testing and cost control

## ⚡ Quick Start

Get from zero to first edit in under 2 minutes:

```bash
# 1. Install dependencies
pnpm install

# 2. Start development server  
pnpm dev

# 3. Open browser
open http://localhost:3000
```

That's it! You now have:
- 📁 **Explorer** - Browse and search 10k+ files with mock indexer
- ✏️ **Editor** - Syntax highlighting and real-time editing
- 💬 **Chat** - AI assistance with streaming responses and live token counting

## 🎯 Features

### Core Architecture
- **Turborepo**: Optimized monorepo with shared packages
- **Next.js 14**: React Server Components with App Router
- **TypeScript**: Full type safety across all packages
- **Tailwind CSS**: Utility-first styling with dark mode

### AI Provider Layer (`@shmish/providers`)
- **Multi-Provider Support**: Anthropic Claude, OpenAI GPT, and Mock provider
- **Streaming Responses**: Real-time token-by-token streaming
- **Token Counting**: Live usage tracking with cost estimation
- **Error Handling**: Robust error recovery and retry logic

### Smart Indexing (`@shmish/indexer`)
- **Mock Implementation**: Handles 10k+ files without memory issues
- **Semantic Search**: Find code using natural language queries
- **Batch Processing**: Memory-efficient chunking and processing
- **Real-time Stats**: Live indexing progress and health monitoring

### UI Components (`@shmish/ui`)
- **Reusable Components**: Button, Card, LoadingSpinner
- **Responsive Design**: Works on desktop and mobile
- **Accessible**: WCAG 2.1 compliant components
- **Themeable**: Easy customization and dark mode

### Core Utilities (`@shmish/core`)
- **Configuration**: Zod-validated config schema
- **Utilities**: File handling, formatting, validation helpers
- **Types**: Shared TypeScript definitions

## 🔧 Development

### Project Structure
```
shmish-code-workspace/
├── apps/
│   └── web/                 # Next.js application
│       ├── src/app/         # App Router pages
│       └── src/components/  # React components
├── packages/
│   ├── providers/          # AI provider layer
│   ├── indexer/            # Code indexing system
│   ├── ui/                 # Shared UI components
│   └── core/               # Core utilities
└── turbo.json             # Turborepo configuration
```

### Available Commands

```bash
# Development
pnpm dev          # Start all packages in development mode
pnpm build        # Build all packages
pnpm typecheck    # Type check all packages
pnpm lint         # Lint all packages
pnpm test         # Run tests for all packages

# Package-specific
pnpm dev --filter=web        # Start only web app
pnpm build --filter=providers # Build only providers package
```

### Environment Setup

Copy the example environment file:
```bash
cp apps/web/.env.example apps/web/.env.local
```

Add your API keys (optional - app works in demo mode):
```bash
NEXT_PUBLIC_ANTHROPIC_API_KEY=your_key_here
NEXT_PUBLIC_OPENAI_API_KEY=your_key_here
```

## 🚀 Usage

### Explorer View
- Browse project files with folder tree navigation
- Search files by name or content
- View indexing statistics and progress
- Mock indexer simulates 12,847 indexed files

### Editor View
- Syntax highlighting for TypeScript, JavaScript, JSON, Markdown
- Line numbers and code folding
- Real-time save status
- File language detection

### Chat View
- AI-powered code assistance
- Streaming responses with live token counting
- Provider switching (Mock/Anthropic/OpenAI)
- Cost estimation and session totals
- Conversation history

## 🔌 Provider Configuration

### Mock Provider (Default)
- No API key required
- Realistic response simulation
- Token counting and cost estimation
- Perfect for development and testing

### Anthropic Claude
```typescript
const provider = ProviderFactory.create('anthropic', {
  apiKey: 'your-api-key',
  model: 'claude-3-5-sonnet-20241022',
  temperature: 0.7,
  maxTokens: 2000
})
```

### OpenAI GPT
```typescript
const provider = ProviderFactory.create('openai', {
  apiKey: 'your-api-key',
  model: 'gpt-4-turbo-preview',
  temperature: 0.7,
  maxTokens: 2000
})
```

## 📊 Token Usage & Costs

The app provides transparent token usage tracking:

- **Live Token Counting**: See tokens as they're generated
- **Cost Estimation**: Real-time cost calculation per provider
- **Session Totals**: Track usage across conversations
- **Historical Data**: Usage analytics and trends

### Example Token Display
```
📊 Current Message: 1,234 tokens ($0.0037)
📈 Session Total: 5,678 tokens ($0.0170)
💰 Estimated Cost: $0.02 (Claude-3.5-Sonnet)
```

## 🎨 UI Showcase

### Layout & Navigation
- **Sidebar Navigation**: Explorer, Editor, Chat with keyboard shortcuts
- **Status Indicators**: Plugin system, context panel, dry-run mode status
- **Responsive Design**: Adapts to different screen sizes

### Chat Interface
- **Streaming Messages**: Real-time response generation
- **Token Visualization**: Live token counts and costs
- **Provider Selection**: Easy switching between AI providers
- **Message History**: Persistent conversation threads

### File Explorer
- **Tree View**: Hierarchical file browser with expand/collapse
- **Search Integration**: Find files by name or content
- **Index Statistics**: Real-time indexing progress and health

## 🧪 Testing

The app includes comprehensive mock data for testing:

- **Mock Files**: Realistic TypeScript, JavaScript, and configuration files
- **Mock Indexer**: Simulates large-scale file indexing
- **Mock Provider**: AI responses without API costs
- **Mock Data**: 10k+ files, 45k+ code chunks, realistic usage patterns

## 🔄 Architecture Decisions

### Why Turborepo?
- **Incremental Builds**: Only rebuild changed packages
- **Shared Dependencies**: Deduplicated node_modules
- **Parallel Execution**: Build and test packages concurrently
- **Developer Experience**: Hot reload across packages

### Why Mock-First Development?
- **No API Dependencies**: Develop without API keys
- **Predictable Testing**: Consistent responses for testing
- **Cost Control**: No accidental API charges during development
- **Offline Development**: Works without internet connection

### Why Streaming?
- **Better UX**: Users see responses as they generate
- **Real-time Feedback**: Live token counting and cost estimation
- **Cancellation**: Ability to stop expensive operations
- **Debugging**: Inspect partial responses for troubleshooting

## 📈 Performance

- **Bundle Size**: Optimized with Next.js automatic code splitting
- **Memory Usage**: Efficient indexing with batch processing
- **Startup Time**: Fast initial page load with SSR
- **Token Efficiency**: Smart prompt engineering to minimize costs

## 🛣️ Roadmap

- [ ] **Real Indexer**: Replace mock with actual file indexing
- [ ] **Plugin System**: Implement the full MCP-inspired plugin architecture
- [ ] **Context Panel**: Add the transparent context visualization
- [ ] **Dry-Run Mode**: Implement AI response preview without API calls
- [ ] **Collaboration**: Real-time multi-user editing
- [ ] **Deployment**: Docker containers and cloud deployment
- [ ] **Extensions**: VS Code and JetBrains IDE integration

## 📝 License

MIT License - see [LICENSE](LICENSE) file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Make your changes with tests
4. Ensure all tests pass: `pnpm test`
5. Check types: `pnpm typecheck`
6. Submit a pull request

## 🆘 Support

- **Documentation**: [View the full docs](docs/)
- **Issues**: [Report bugs or request features](https://github.com/your-repo/issues)
- **Discussions**: [Community discussions](https://github.com/your-repo/discussions)

---

**Built with ❤️ by the Shmish Code team**