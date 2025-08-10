# Command Palette

A comprehensive command palette system with fuzzy search, keyboard shortcuts, and AI-powered Quick Actions for enhanced productivity.

## 🚀 Features

### **Fuzzy Search**
- Advanced fuzzy matching algorithm with scoring
- Search across command titles, descriptions, and keywords
- Acronym matching (e.g., "sth" matches "Switch Theme")
- Real-time results with match highlighting

### **Keyboard Shortcuts**
- **⌘K / Ctrl+K** - Toggle Command Palette
- **⌘⇧E** - Quick: Explain Selection
- **⌘⇧T** - Quick: Write Unit Test  
- **⌘⇧P** - Chat Presets
- **⌘⇧G** - Git Commands
- **⌘`** - Terminal Commands
- **⌘,** - Settings

#### Micro-Prompt Shortcuts
- **⌘⌥R** - Refactor Pure & Testable
- **⌘⌥G** - Generate Tests
- **⌘⌥F** - Explain TypeScript Error

### **Quick Actions** ⚡
AI-powered code analysis and transformations with concise system prompts:

1. **Explain Selection** - Detailed code explanation with purpose, logic, and concepts
2. **Write Unit Test** - Generate comprehensive test coverage for functions
3. **Migrate to Next.js** - Update code to latest Next.js patterns and App Router
4. **Convert to Hooks** - Transform class components to functional components

### **Micro-Prompts** 🎯
Concise, focused prompts for rapid code operations with diff-only output:

- **Refactor Pure & Testable** - Transform selected code to pure, testable functions
- **Generate Tests** - Create comprehensive unit tests with edge cases (Vitest)
- **Explain TypeScript Error** - Analyze diagnostics and provide minimal fix patches
- **Create Component** - Add reusable UI component with Zod types and Storybook
- **Plan Repo Migration** - 3-step library migration with shim pattern
- **Extract Function** - Extract selection into a pure function with inferred types
- **Add TypeScript Types** - Add proper types to untyped code
- **Optimize Performance** - Algorithmic improvements for selected code
- **Add Error Handling** - Proper try-catch and edge case handling
- **Convert to Async** - Transform callbacks/promises to async/await

### **Chat Presets** 💬
Pre-configured prompts for common development tasks:

- **Code Review** - Comprehensive analysis of code quality and best practices
- **Generate Documentation** - Create detailed markdown documentation
- **Debug Analysis** - Identify potential bugs and debugging strategies
- **Performance Optimization** - Suggest performance improvements
- **Security Analysis** - Security vulnerability assessment  
- **Refactoring Suggestions** - Clean code improvements and patterns

### **Command Categories** 📋
- **Git** - Repository management, branching, commits
- **Terminal** - Shell commands, process management
- **Tools** - Development utilities and integrations
- **Theme** - UI appearance and styling
- **Settings** - Configuration and preferences
- **Index** - Code search and indexing operations

## 🏗️ Architecture

### Core Services

**Command Palette Service** (`src/services/command-palette/command-service.ts:182`)
- Command registry and search
- Fuzzy matching with relevance scoring
- Category-based filtering

**Fuzzy Search Service** (`src/services/command-palette/fuzzy-search.ts:267`)
- Advanced search algorithm
- Multiple scoring factors (exact, prefix, word boundary, consecutive)
- Configurable thresholds and matching

**Keyboard Shortcuts** (`src/services/command-palette/keyboard-shortcuts.ts:156`)
- Global keyboard event handling
- Context-aware shortcut filtering
- Cross-platform key mapping

**Command Palette Controller** (`src/services/command-palette/command-palette-controller.ts:264`)
- State management and coordination
- Context gathering (selection, cursor, file)
- Keyboard shortcut integration

### Quick Actions Implementation

Each Quick Action includes:
- **Concise system prompt** optimized for the specific task
- **Context requirements** (selection, cursor position, file type)
- **AI model integration** with appropriate temperature settings

```typescript
{
  id: 'quickAction.explainSelection',
  title: 'Explain Selection',
  requiresSelection: true,
  systemPrompt: `You are a code explanation expert. Analyze the provided code...`,
  handler: {
    execute: async (context) => {
      const prompt = buildPrompt(systemPrompt, context.selection);
      await chatService.sendMessage(prompt);
    }
  }
}
```

### UI Components

**Command Palette** (`src/ui/components/CommandPalette.tsx:488`)
- Modal overlay with search input
- Category filtering and grouping
- Keyboard navigation (↑↓, Enter, Tab, Esc)
- Match highlighting with markup
- Real-time search results

**App Integration** (`src/ui/components/AppWithCommandPalette.tsx:281`)
- Global command palette integration
- State management and context
- Demo interface with code examples

## 📱 User Interface

### Search Interface
- **Clean modal design** with backdrop blur
- **Category filters** as clickable chips
- **Live search** with instant results
- **Keyboard indicators** showing available shortcuts

### Results Display
- **Grouped by category** with icons
- **Match highlighting** in yellow
- **Keyboard shortcuts** displayed as badges
- **Progress indicators** for command execution

### Context Awareness
- **Selection detection** for Quick Actions
- **File type awareness** for relevant commands
- **Git repository detection** for Git commands
- **Active project context** for all operations

## 🔧 Usage Examples

### Basic Usage
```typescript
// Open command palette
const controller = container.get<CommandPaletteController>(TYPES.CommandPaletteController);
controller.open();

// Search for specific commands
controller.setQuery('git status');

// Execute command programmatically  
await controller.executeCommand('quickAction.explainSelection', {
  selection: selectedCode,
  currentFile: 'src/example.ts'
});
```

### Custom Commands
```typescript
// Register custom command
commandService.registerCommand({
  id: 'custom.myCommand',
  title: 'My Custom Command',
  category: CommandCategory.Tools,
  handler: {
    execute: async (context) => {
      console.log('Executing custom command', context);
    }
  }
});

// Register Quick Action
commandService.registerQuickAction({
  id: 'custom.quickAction',
  title: 'Custom Quick Action',
  systemPrompt: 'Analyze this code and...',
  requiresSelection: true,
  handler: { /* implementation */ }
});
```

### Keyboard Integration
```typescript
// Register custom shortcuts
keyboardService.registerShortcut({
  key: 'p',
  cmd: true,
  shift: true,
  handler: () => controller.open(CommandCategory.ChatPresets)
});
```

## 🎨 Styling and Themes

The command palette uses a clean, modern design with:
- **Backdrop blur effect** for focus
- **Rounded corners** and subtle shadows
- **Smooth animations** for state changes
- **Consistent color scheme** matching the app theme
- **Responsive design** for different screen sizes

## 🔍 Search Algorithm

The fuzzy search implementation includes:

### Scoring Factors
1. **Exact matches** (100 points) - Perfect string match
2. **Prefix matches** (80 points) - Starts with query
3. **Word boundary** (60 points) - Query matches word start
4. **Consecutive chars** (40 points) - Adjacent character matches
5. **Acronym matches** (30 points) - First letters of words

### Search Features
- **Case-insensitive** matching
- **Partial word** matching
- **Multi-field search** (title, description, keywords)
- **Relevance ranking** with normalized scores
- **Configurable thresholds** for result filtering

## 🚨 Error Handling

Comprehensive error handling includes:
- **Command execution failures** with user feedback
- **Invalid context** detection and warnings
- **Permission errors** for restricted operations
- **Timeout handling** for long-running commands
- **Graceful degradation** when services unavailable

## 🧪 Testing

The system includes:
- **Unit tests** for core search algorithms
- **Integration tests** for command registration
- **UI tests** for keyboard navigation
- **Mock services** for isolated testing

Run tests:
```bash
npm run test
```

## 🔧 Development

### Adding New Commands
1. Create command definition with handler
2. Register with appropriate category
3. Add keywords for searchability
4. Implement execution logic
5. Add keyboard shortcut if needed

### Adding Quick Actions
1. Define system prompt for AI interaction
2. Specify context requirements
3. Implement parameter extraction
4. Register with Quick Actions service
5. Test with various code selections

### Customizing Search
1. Modify scoring weights in fuzzy search
2. Add new search fields or filters
3. Implement custom matching algorithms
4. Adjust result ranking and display

## 📊 Performance

Optimizations include:
- **Lazy command registration** to reduce startup time
- **Debounced search** to prevent excessive API calls
- **Cached results** for repeated queries
- **Virtual scrolling** for large result sets
- **Efficient re-rendering** with React optimization

## 🔐 Security

Security considerations:
- **Command validation** before execution
- **Context sanitization** to prevent injection
- **Permission checks** for sensitive operations
- **Safe eval** for dynamic command generation
- **Input validation** for all user inputs

The Command Palette provides a powerful, extensible interface for accessing all application functionality through a single, searchable interface with intelligent AI assistance.