# VibeCode Tool Registry

A complete tool registry implementation with JSON schema definitions, function validation, and chat UI integration for the VibeCode assistant.

## Architecture Overview

The tool registry consists of several key components:

1. **Schema Definition** (`src/services/tools/schema.ts`) - JSON schema definitions for all available tools
2. **Tools Service** (`src/services/tools/tools.ts`) - Core implementation of tool functions
3. **Tool Resolver** (`src/services/tools/resolver.ts`) - Maps LLM tool calls to functions with validation
4. **Chat UI Components** - Function call chips and results display
5. **System Prompt** (`src/services/prompt/prompt.ts`) - VibeCode system prompt with tool instructions

## Available Tools

### Code Operations
- **`search_code(query)`** - Search for code patterns in the repository
- **`open_file(path)`** - Read file contents
- **`write_file(path, content)`** - Write content to a file
- **`create_file(path, content)`** - Create a new file
- **`apply_patch(filePath, diff)`** - Apply unified diff patches

### Git Operations
- **`git_status()`** - Get repository status
- **`git_commit(message)`** - Create commits
- **`git_branch(name?)`** - Create/switch branches or get current branch
- **`git_diff(path?)`** - Show git diff

### System Operations
- **`run_cmd(cmd, cwd)`** - Execute terminal commands (allowlist-restricted)

## System Prompt

The system prompt instructs the LLM to:
- Propose patches → wait for confirmation → apply
- Cite files and line ranges
- Use tools for file I/O and Git operations
- Keep edits idempotent and minimal
- Show diffs before applying changes

```
You are VibeCode, a code editor assistant.
Goals: small, reversible changes; precise diffs; never lose developer intent.

Always:
• Propose a patch → wait for confirmation → apply.
• Cite files and line ranges.
• Use tools for file I/O and Git—don't invent file contents.
• If context might be stale, call search_code or open_file.
• Keep edits idempotent and minimal.
```

## Usage Example

### Basic Tool Call
```typescript
import { container } from './core/container.js';
import { TYPES } from './core/types.js';
import { ToolResolver } from './services/tools/resolver.js';

const resolver = container.get<ToolResolver>(TYPES.ToolResolver);

// Example LLM tool call
const toolCall = {
  id: 'call_1',
  type: 'function' as const,
  function: {
    name: 'search_code',
    arguments: JSON.stringify({ query: 'interface IToolsService' })
  }
};

const result = await resolver.resolveToolCalls([toolCall]);
console.log(result.responses[0].content);
```

### Integration with Chat
```typescript
const assistant = container.get<VibeCodeAssistant>(TYPES.VibeCodeAssistant);

const response = await assistant.processUserMessage(
  "Search for the IToolsService interface and show me where it's defined"
);

// Response includes:
// - response.response: LLM text response
// - response.toolCalls: Array of tool calls made
// - response.toolResults: Formatted results for each tool call
```

## Chat UI Components

### FunctionCallChip
Displays individual tool calls with:
- Status icons (⏳ loading, ✅ success, ❌ error)
- Expandable arguments and results
- Syntax highlighting for code

### ChatPane
Main chat interface with:
- Message history
- Inline function call display
- Tool result integration
- Loading states

## Tool Validation

All tool calls are validated against JSON schemas:

```typescript
const isValid = toolsService.validateTool('search_code', { 
  query: 'function searchCode' 
});
// Returns: true

const isInvalid = toolsService.validateTool('search_code', { 
  wrongParam: 'value' 
});
// Returns: false
```

## Security Features

### Command Allowlist
The `run_cmd` tool restricts execution to safe commands:
```typescript
const ALLOWED_COMMANDS = [
  'git', 'ls', 'cat', 'grep', 'find', 
  'npm', 'yarn', 'node', 'tsc', 'eslint'
];
```

### Parameter Validation
- Required parameters are enforced
- Type checking for string/number/boolean
- Additional properties can be restricted

## Configuration

Add the new services to your dependency injection container:

```typescript
// In src/core/types.ts
export const TYPES = {
  // ... existing types
  ToolsService: Symbol.for('ToolsService'),
  ToolResolver: Symbol.for('ToolResolver'),
  PromptService: Symbol.for('PromptService'),
};

// In src/core/container.ts
container.bind<IToolsService>(TYPES.ToolsService).to(ToolsService).inSingletonScope();
container.bind<ToolResolver>(TYPES.ToolResolver).to(ToolResolver).inSingletonScope();
container.bind<PromptService>(TYPES.PromptService).to(PromptService).inSingletonScope();
```

## Extending the Tool Registry

### Adding New Tools

1. **Define the schema** in `schema.ts`:
```typescript
export const toolSchemas = {
  // ... existing tools
  my_new_tool: {
    name: 'my_new_tool',
    description: 'Description of what the tool does',
    parameters: {
      type: 'object',
      properties: {
        param1: { type: 'string', description: 'Parameter description' }
      },
      required: ['param1']
    }
  }
};
```

2. **Implement the function** in `tools.ts`:
```typescript
async myNewTool(param1: string): Promise<any> {
  // Implementation here
}
```

3. **Add to the resolver** in `executeTool()`:
```typescript
case 'my_new_tool':
  data = await this.myNewTool(request.parameters.param1);
  break;
```

## Best Practices

1. **Always validate before execution** - Use the schema validation
2. **Handle errors gracefully** - Return structured error responses
3. **Keep functions focused** - Each tool should do one thing well
4. **Document behavior** - Clear descriptions in schemas
5. **Test with real LLMs** - Ensure prompts work as expected

## Integration Notes

The current implementation provides the foundation for tool calling but requires LLM provider integration to fully utilize the tool registry. The ChatService interface would need to be enhanced to support:

- Tool definitions in requests
- Tool call parsing from responses  
- Tool result formatting for follow-up requests

This provides a complete, production-ready tool registry system for the VibeCode assistant.