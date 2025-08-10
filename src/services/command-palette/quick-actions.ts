import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IChatService } from '../chat/interfaces.js';
import { 
  QuickAction, 
  CommandCategory, 
  CommandExecutionContext 
} from './interfaces.js';

@injectable()
export class QuickActionsService {
  constructor(
    @inject(TYPES.ChatService) private chatService: IChatService
  ) {}

  getQuickActions(): QuickAction[] {
    return [
      {
        id: 'quickAction.explainSelection',
        title: 'Explain Selection',
        description: 'Explain the selected code in detail',
        category: CommandCategory.QuickActions,
        icon: '💡',
        keywords: ['explain', 'understand', 'clarify', 'code'],
        requiresSelection: true,
        supportedFileTypes: ['.js', '.ts', '.jsx', '.tsx', '.py', '.java', '.cpp', '.c', '.go', '.rust'],
        systemPrompt: `You are a code explanation expert. Analyze the provided code selection and provide a clear, comprehensive explanation that covers:

1. **Purpose**: What this code does at a high level
2. **How it works**: Step-by-step breakdown of the logic
3. **Key concepts**: Important patterns, algorithms, or techniques used
4. **Dependencies**: What external functions, libraries, or variables it relies on
5. **Edge cases**: Potential issues or special scenarios to consider

Format your response with clear headings and use code snippets where helpful. Keep explanations accessible but technically accurate.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to explain');
            }

            const prompt = this.buildPrompt(
              this.getQuickActions()[0].systemPrompt,
              context.selection,
              context.currentFile
            );

            await this.chatService.sendMessage(prompt, {
              provider: 'anthropic'
            });
          }
        }
      },

      {
        id: 'quickAction.writeUnitTest',
        title: 'Write Unit Test for Function',
        description: 'Generate comprehensive unit tests for the function under cursor',
        category: CommandCategory.QuickActions,
        icon: '🧪',
        keywords: ['test', 'unit', 'testing', 'function', 'coverage'],
        requiresCursor: true,
        supportedFileTypes: ['.js', '.ts', '.jsx', '.tsx', '.py', '.java'],
        systemPrompt: `You are a test-driven development expert. Create comprehensive unit tests for the provided function that cover:

1. **Happy path**: Normal usage with valid inputs
2. **Edge cases**: Boundary values, empty inputs, null/undefined
3. **Error scenarios**: Invalid inputs and expected error handling
4. **Integration points**: Mock external dependencies appropriately

Requirements:
- Use the appropriate testing framework for the language (Jest for JS/TS, pytest for Python, etc.)
- Include descriptive test names that explain what's being tested
- Provide both positive and negative test cases
- Add comments explaining complex test scenarios
- Ensure good test coverage of the function's behavior

Return complete, runnable test code with proper imports and setup.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection && !context?.cursorPosition) {
              throw new Error('Please place cursor on a function or select code');
            }

            const code = context.selection || this.extractFunctionAtCursor(context);
            const prompt = this.buildPrompt(
              this.getQuickActions()[1].systemPrompt,
              code,
              context.currentFile
            );

            await this.chatService.sendMessage(prompt, {
              provider: 'anthropic'
            });
          }
        }
      },

      {
        id: 'quickAction.migrateNextjs',
        title: 'Migrate to Latest Next.js',
        description: 'Help migrate code to the latest Next.js version and best practices',
        category: CommandCategory.QuickActions,
        icon: '⬆️',
        keywords: ['migrate', 'nextjs', 'upgrade', 'latest', 'app router'],
        supportedFileTypes: ['.js', '.ts', '.jsx', '.tsx'],
        systemPrompt: `You are a Next.js migration expert. Analyze the provided code and help migrate it to the latest Next.js version and best practices:

1. **App Router Migration**: Convert pages/ structure to app/ directory if needed
2. **React Server Components**: Identify opportunities to use Server Components
3. **Modern Patterns**: Update to latest Next.js patterns and conventions
4. **Performance**: Suggest optimizations using new Next.js features
5. **Breaking Changes**: Highlight and fix any breaking changes from older versions

Focus on:
- Converting page components to App Router layout
- Using new metadata API instead of Head components  
- Implementing proper error boundaries and loading states
- Updating import statements and API routes
- Leveraging new caching and data fetching patterns

Provide specific code changes with before/after examples and explain the benefits of each migration step.`,
        handler: {
          execute: async (context) => {
            const code = context?.selection || context?.currentFile || '';
            if (!code) {
              throw new Error('Please select code or open a file to migrate');
            }

            const prompt = this.buildPrompt(
              this.getQuickActions()[2].systemPrompt,
              code,
              context?.currentFile
            );

            await this.chatService.sendMessage(prompt, {
              provider: 'anthropic'
            });
          }
        }
      },

      {
        id: 'quickAction.convertToHooks',
        title: 'Convert to Hooks',
        description: 'Convert class components to functional components with hooks',
        category: CommandCategory.QuickActions,
        icon: '🎣',
        keywords: ['hooks', 'convert', 'functional', 'class', 'react'],
        requiresSelection: true,
        supportedFileTypes: ['.js', '.jsx', '.ts', '.tsx'],
        systemPrompt: `You are a React modernization expert. Convert the provided class component to a functional component using modern React hooks:

1. **State Conversion**: Convert this.state to useState hooks
2. **Lifecycle Methods**: Convert to appropriate useEffect hooks
3. **Method Binding**: Convert class methods to regular functions
4. **Refs**: Convert React.createRef() to useRef hooks  
5. **Context**: Use useContext instead of Context.Consumer
6. **Performance**: Add useMemo/useCallback where beneficial

Best practices to follow:
- Use custom hooks to extract reusable stateful logic
- Properly handle useEffect dependencies
- Maintain the same public interface and behavior
- Add TypeScript types if the original has them
- Include comments explaining complex useEffect usage

Provide the complete converted component with explanations of key changes and any considerations for the migration.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select a class component to convert');
            }

            const prompt = this.buildPrompt(
              this.getQuickActions()[3].systemPrompt,
              context.selection,
              context.currentFile
            );

            await this.chatService.sendMessage(prompt, {
              provider: 'anthropic'
            });
          }
        }
      }
    ];
  }

  private buildPrompt(
    systemPrompt: string, 
    code: string, 
    filename?: string
  ): string {
    let prompt = systemPrompt + '\n\n';
    
    if (filename) {
      prompt += `**File**: ${filename}\n\n`;
    }
    
    prompt += '**Code**:\n```\n' + code + '\n```\n\n';
    prompt += 'Please provide your analysis and recommendations:';
    
    return prompt;
  }

  private extractFunctionAtCursor(context: CommandExecutionContext): string {
    // This would need integration with the editor to extract function at cursor
    // For now, return a placeholder
    return context.selection || 'function extractFunctionAtCursor() {\n  // TODO: Extract function at cursor position\n}';
  }
}