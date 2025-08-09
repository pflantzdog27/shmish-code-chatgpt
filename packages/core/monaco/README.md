# @shmish-code/monaco

Monaco Editor integration with inline code actions, selection-to-prompt functionality, multi-cursor aware patches, and AI agent integration.

## Features

### 🎯 **Inline Code Actions**
- **Hover Menu**: Right-click or hover for quick actions
- **Explain Code**: AI-powered code explanations
- **Refactor**: Intelligent code refactoring suggestions
- **Unit Tests**: Generate comprehensive test cases
- **Documentation**: Auto-generate docstrings/comments
- **Fix Errors**: AI-powered error detection and fixes

### 💬 **Selection-to-Prompt**
- **Context Aware**: Includes surrounding code for better understanding
- **Template System**: Pre-built prompts for common tasks (Explain, Review, Debug, Test, Optimize)
- **File Information**: Automatically includes file path, language, and line numbers
- **Customizable**: Custom message and template support

### 🎯 **Multi-Cursor Support**
- **Batch Operations**: Apply changes to multiple selections simultaneously
- **Conflict Detection**: Automatically detect and resolve overlapping changes
- **Smart Merging**: Intelligent patch merging for adjacent selections
- **Preview Mode**: Review all changes before applying

### 🤖 **AI Agent Integration**
- **Real-time Processing**: Fast AI-powered code analysis
- **Patch Generation**: Automatic diff generation for code changes
- **Safety Checks**: Built-in validation and safety warnings
- **Caching**: Intelligent request caching for performance

## Installation

```bash
npm install @shmish-code/monaco
```

## Quick Start

### Basic Setup

```tsx
import React from 'react';
import { MonacoEditorWithActions } from '@shmish-code/monaco';

function MyEditor() {
  const handleSendToChat = (prompt: string, context: any) => {
    console.log('Sending to chat:', prompt);
    // Integrate with your chat service
  };

  return (
    <MonacoEditorWithActions
      filePath="src/example.ts"
      language="typescript"
      value="const hello = 'world';"
      onChange={(value) => console.log('Changed:', value)}
      onSendToChat={handleSendToChat}
      enableCodeActions={true}
      enableSelectionToPrompt={true}
      enableMultiCursor={true}
      theme="dark"
      height="600px"
    />
  );
}
```

### Advanced Setup with Custom Configuration

```tsx
import React from 'react';
import { VibeCodeMonaco } from '@shmish-code/monaco';
import * as monaco from 'monaco-editor';

function AdvancedEditor() {
  const handleEditorMount = (editor: monaco.editor.IStandaloneCodeEditor) => {
    // Quick setup with VibeCode Monaco
    const vibeCode = VibeCodeMonaco.quickSetup(editor, 'src/app.ts', {
      enableCodeActions: true,
      enableSelectionToPrompt: true, 
      enableMultiCursor: true,
      agentServiceUrl: '/api/agent',
      onSendToChat: (prompt, context) => {
        // Send to your chat service
        console.log('Chat prompt:', prompt);
      },
      onShowNotification: (message, type) => {
        // Show notifications
        console.log(`${type}: ${message}`);
      }
    });

    // Configure services
    vibeCode.configureSelectionToPrompt({
      includeContext: true,
      contextLines: 8,
      template: 'Please analyze this {{language}} code...'
    });

    vibeCode.configureMultiCursor({
      batchSize: 5,
      previewMode: true,
      mergeOverlapping: true
    });
  };

  return (
    <MonacoEditor
      height="800px"
      language="typescript"
      value="// Your code here"
      onMount={handleEditorMount}
      options={{
        multiCursorModifier: 'ctrlCmd',
        contextmenu: true,
        quickSuggestions: true
      }}
    />
  );
}
```

## Code Actions

### Available Actions

| Action | Icon | Description |
|--------|------|-------------|
| **Explain** | 🧠 | AI-powered code explanation with context |
| **Refactor** | ⚡ | Intelligent refactoring suggestions |
| **Unit Test** | 🧪 | Generate comprehensive test cases |
| **Docstring** | 📝 | Auto-generate documentation |
| **Fix Error** | 🔧 | AI-powered error detection and fixes |

### Usage

1. **Select code** in the Monaco editor
2. **Right-click** or wait for the lightbulb icon
3. **Choose an action** from the context menu
4. **Review the proposal** in the modal
5. **Apply or customize** the changes

### Example: Code Refactoring

```typescript
// Before: Select this code and choose "Refactor"
function calculateTotal(items) {
  let total = 0;
  for (let i = 0; i < items.length; i++) {
    total += items[i].price * items[i].quantity;
  }
  return total;
}

// After: AI suggests this refactored version
function calculateTotal(items: CartItem[]): number {
  return items.reduce((total, item) => 
    total + (item.price * item.quantity), 0
  );
}
```

## Selection-to-Prompt

### Quick Prompts

Pre-built templates for common tasks:

- **Explain**: "What does this code do?"
- **Review**: "Please review this code for improvements"  
- **Debug**: "Help me debug this issue"
- **Test**: "Generate unit tests for this function"
- **Optimize**: "How can I optimize this for performance?"

### Custom Templates

```typescript
const customTemplate = `
Analyze this {{language}} code for security vulnerabilities:

**File:** {{filePath}}
**Lines:** {{startLine}}-{{endLine}}

\`\`\`{{language}}
{{selectedText}}
\`\`\`

Please check for:
- Input validation issues
- Authentication/authorization flaws  
- Data exposure risks
- Injection vulnerabilities
`;

selectionService.updateOptions({
  template: customTemplate,
  includeContext: true,
  contextLines: 10
});
```

### Context Information

The selection-to-prompt automatically includes:

- **File path** and language
- **Line numbers** and cursor position
- **Surrounding code context** (configurable lines before/after)
- **Selection statistics** (character count, line count)

## Multi-Cursor Operations

### Batch Patch Application

```typescript
// Select multiple code sections with Ctrl/Cmd+click
// Apply refactoring to all selections simultaneously

const multiCursorManager = new MultiCursorPatchManager({
  batchSize: 10,        // Process 10 cursors at a time
  previewMode: true,    // Show preview before applying
  validateEach: true,   // Validate each patch individually
  mergeOverlapping: true // Automatically merge adjacent changes
});

// Create smart patches for multiple selections
const patches = await multiCursorManager.createSmartPatches(
  context,
  'refactor' // or 'format', 'rename', 'extract'
);

// Apply with conflict resolution
const result = await multiCursorManager.applyMultiCursorPatches(
  editorInstance,
  patches
);
```

### Conflict Detection

The system automatically detects and resolves:

- **Overlapping selections**: Merges into single patch
- **Adjacent changes**: Combines neighboring modifications  
- **Dependency conflicts**: Analyzes semantic relationships

## AI Agent Integration

### Agent Service Configuration

```typescript
const agentIntegration = new MonacoAgentIntegration({
  agentServiceUrl: 'https://api.example.com/agent',
  timeout: 30000,
  enableCaching: true,
  batchRequests: true,
  maxRetries: 2
});
```

### Custom Agent Endpoints

```typescript
// Explain code
const explanation = await agentIntegration.explainCode(context);

// Refactor with patch
const refactorResult = await agentIntegration.refactorCode(context);
await agentIntegration.applyAgentPatch(editorInstance, refactorResult.patch);

// Generate tests
const testResult = await agentIntegration.generateUnitTest(context);

// Fix errors with confidence scoring
const fixResult = await agentIntegration.fixError(context);
console.log(`Fix confidence: ${fixResult.confidence * 100}%`);
```

### Batch Processing

```typescript
// Process multiple requests efficiently
const requests = [
  { type: 'explain', context: context1, prompt: prompt1 },
  { type: 'refactor', context: context2, prompt: prompt2 },
  { type: 'test', context: context3, prompt: prompt3 }
];

const results = await agentIntegration.batchAgentRequests(requests);
```

## Advanced Configuration

### Monaco Integration Config

```typescript
const config: MonacoIntegrationConfig = {
  enableCodeActions: true,
  enableHover: true,
  enableSelectionToPrompt: true,
  enableMultiCursor: true,
  agentEndpoint: '/api/agent',
  supportedLanguages: [
    'typescript', 'javascript', 'python', 
    'java', 'csharp', 'go', 'rust'
  ]
};
```

### Keyboard Shortcuts

Built-in shortcuts for common actions:

- `Ctrl/Cmd+Shift+E` - Explain selected code
- `Ctrl/Cmd+Shift+R` - Refactor selection  
- `Ctrl/Cmd+Shift+T` - Generate unit test
- `Ctrl/Cmd+Shift+D` - Generate documentation
- `Ctrl/Cmd+Shift+F` - Fix error
- `Ctrl/Cmd+Enter` - Send selection to chat

### Custom Event Handlers

```typescript
const integration = new MonacoIntegration();

integration.onSelectionToPrompt = (context) => {
  // Handle selection changes
  showSelectionPanel(context);
};

integration.onMultiCursorChange = (context) => {
  // Handle multi-cursor operations
  updateStatusBar(`${context.cursors.length} cursors active`);
};

integration.onSendToChat = (prompt, context) => {
  // Send to your chat service
  chatService.sendMessage(prompt);
};
```

## API Reference

### Core Classes

- **`VibeCodeMonaco`** - Main integration class
- **`MonacoIntegration`** - Core Monaco editor integration
- **`CodeActionManager`** - Handles inline code actions
- **`SelectionToPromptService`** - Selection-to-prompt functionality
- **`MultiCursorPatchManager`** - Multi-cursor operations
- **`MonacoAgentIntegration`** - AI agent service integration

### UI Components

- **`MonacoEditorWithActions`** - Ready-to-use editor with all features
- **`CodeActionModal`** - Modal for reviewing and applying code changes
- **`SelectionToPromptPanel`** - Panel for customizing chat prompts

### Types

Complete TypeScript definitions for all interfaces and types.

## Integration Examples

### With React

```tsx
import { MonacoEditorWithActions } from '@shmish-code/monaco';

function CodeEditor({ file, onSave }) {
  return (
    <MonacoEditorWithActions
      filePath={file.path}
      language={file.language}
      value={file.content}
      onChange={onSave}
      onSendToChat={(prompt) => {
        // Send to chat service
        window.parent.postMessage({
          type: 'SEND_TO_CHAT',
          prompt
        }, '*');
      }}
      config={{
        agentEndpoint: '/api/code-agent'
      }}
    />
  );
}
```

### With VS Code Extension

```typescript
import * as vscode from 'vscode';
import { VibeCodeMonaco } from '@shmish-code/monaco';

export function activate(context: vscode.ExtensionContext) {
  const disposable = vscode.commands.registerCommand(
    'vibecode.enable',
    () => {
      // Integration with VS Code Monaco instance
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        const vibeCode = VibeCodeMonaco.quickSetup(
          editor as any, // Cast for compatibility
          editor.document.uri.fsPath,
          {
            onSendToChat: (prompt) => {
              // Use VS Code's chat API or custom implementation
              vscode.window.showInformationMessage(
                'Prompt ready for chat: ' + prompt.substring(0, 100)
              );
            }
          }
        );
      }
    }
  );

  context.subscriptions.push(disposable);
}
```

## Contributing

The Monaco integration is designed to be extensible:

1. **Custom Code Actions** - Add new inline actions
2. **Agent Providers** - Integrate different AI services  
3. **Template Systems** - Create custom prompt templates
4. **UI Themes** - Customize the modal and panel appearance

## License

MIT License - see LICENSE file for details.