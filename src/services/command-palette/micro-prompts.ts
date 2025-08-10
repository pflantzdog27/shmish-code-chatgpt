import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IChatService } from '../chat/interfaces.js';
import { 
  ChatPreset, 
  CommandCategory, 
  CommandExecutionContext 
} from './interfaces.js';

export interface MicroPrompt extends ChatPreset {
  requiresSelection: boolean;
  outputFormat: 'diff' | 'code' | 'explanation';
  concise: boolean;
}

@injectable()
export class MicroPromptsService {
  constructor(
    @inject(TYPES.ChatService) private chatService: IChatService
  ) {}

  getMicroPrompts(): MicroPrompt[] {
    return [
      {
        id: 'micro.refactorPure',
        title: 'Refactor Pure & Testable',
        description: 'Refactor selection to be pure and testable',
        category: CommandCategory.ChatPresets,
        icon: '♻️',
        keywords: ['refactor', 'pure', 'testable', 'clean'],
        context: 'selection',
        temperature: 0.2,
        requiresSelection: true,
        outputFormat: 'diff',
        concise: true,
        prompt: `Refactor the selected code to be pure and testable. Keep public API unchanged. Propose a minimal patch with unified diff, no extra commentary.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to refactor');
            }
            await this.executePrompt('micro.refactorPure', context);
          }
        }
      },

      {
        id: 'micro.generateTests',
        title: 'Generate Tests',
        description: 'Create unit tests with edge cases',
        category: CommandCategory.ChatPresets,
        icon: '🧪',
        keywords: ['test', 'unit', 'vitest', 'edge'],
        context: 'file',
        temperature: 0.3,
        requiresSelection: false,
        outputFormat: 'diff',
        concise: true,
        prompt: `Create unit tests for <path> covering edge cases. Use Vitest. Include necessary fakes. Return a unified diff.`,
        handler: {
          execute: async (context) => {
            if (!context?.currentFile) {
              throw new Error('Please open a file to generate tests for');
            }
            const prompt = this.getMicroPrompts()[1].prompt.replace('<path>', context.currentFile);
            await this.executePromptWithReplace(prompt, context);
          }
        }
      },

      {
        id: 'micro.explainError',
        title: 'Explain TypeScript Error',
        description: 'Explain diagnostics and propose fix',
        category: CommandCategory.ChatPresets,
        icon: '❌',
        keywords: ['error', 'typescript', 'diagnostic', 'fix'],
        context: 'selection',
        temperature: 0.2,
        requiresSelection: true,
        outputFormat: 'diff',
        concise: true,
        prompt: `Explain these TypeScript diagnostics in one paragraph and propose a minimal fix patch. Return diff only.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select the error to explain');
            }
            await this.executePrompt('micro.explainError', context);
          }
        }
      },

      {
        id: 'micro.createComponent',
        title: 'Create Component',
        description: 'Add reusable component with Zod types',
        category: CommandCategory.ChatPresets,
        icon: '🎨',
        keywords: ['component', 'ui', 'zod', 'storybook'],
        context: 'none',
        temperature: 0.3,
        requiresSelection: false,
        outputFormat: 'diff',
        concise: true,
        prompt: `Add a reusable <Component> in packages/ui with props typed via zod-inferred types. Include Storybook story and tests. Return diff.`,
        handler: {
          execute: async (context) => {
            const componentName = await this.promptForComponentName();
            const prompt = this.getMicroPrompts()[3].prompt.replace('<Component>', componentName);
            await this.executePromptWithReplace(prompt, context);
          }
        }
      },

      {
        id: 'micro.repoMigration',
        title: 'Plan Repo Migration',
        description: '3-step library migration plan',
        category: CommandCategory.ChatPresets,
        icon: '📦',
        keywords: ['migration', 'library', 'shim', 'patch'],
        context: 'none',
        temperature: 0.2,
        requiresSelection: false,
        outputFormat: 'diff',
        concise: true,
        prompt: `Plan a 3-step migration of <lib> to the current project. Step 1: add shim; Step 2: adapt calls; Step 3: remove shim. Produce patches per step.`,
        handler: {
          execute: async (context) => {
            const libName = await this.promptForLibraryName();
            const prompt = this.getMicroPrompts()[4].prompt.replace('<lib>', libName);
            await this.executePromptWithReplace(prompt, context);
          }
        }
      },

      // Additional focused micro-prompts
      {
        id: 'micro.extractFunction',
        title: 'Extract Function',
        description: 'Extract selection into a pure function',
        category: CommandCategory.ChatPresets,
        icon: '📤',
        keywords: ['extract', 'function', 'method', 'refactor'],
        context: 'selection',
        temperature: 0.2,
        requiresSelection: true,
        outputFormat: 'diff',
        concise: true,
        prompt: `Extract the selected code into a pure function. Infer parameters and return type. Return only the unified diff.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to extract');
            }
            await this.executePrompt('micro.extractFunction', context);
          }
        }
      },

      {
        id: 'micro.addTypes',
        title: 'Add TypeScript Types',
        description: 'Add proper types to untyped code',
        category: CommandCategory.ChatPresets,
        icon: '📝',
        keywords: ['types', 'typescript', 'typing', 'interface'],
        context: 'selection',
        temperature: 0.2,
        requiresSelection: true,
        outputFormat: 'diff',
        concise: true,
        prompt: `Add proper TypeScript types to the selected code. Infer types from usage. Use interfaces for objects. Return unified diff only.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to add types to');
            }
            await this.executePrompt('micro.addTypes', context);
          }
        }
      },

      {
        id: 'micro.optimizePerf',
        title: 'Optimize Performance',
        description: 'Optimize selection for performance',
        category: CommandCategory.ChatPresets,
        icon: '⚡',
        keywords: ['optimize', 'performance', 'speed', 'fast'],
        context: 'selection',
        temperature: 0.2,
        requiresSelection: true,
        outputFormat: 'diff',
        concise: true,
        prompt: `Optimize the selected code for performance. Focus on algorithmic improvements and reduce unnecessary operations. Return unified diff only.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to optimize');
            }
            await this.executePrompt('micro.optimizePerf', context);
          }
        }
      },

      {
        id: 'micro.addErrorHandling',
        title: 'Add Error Handling',
        description: 'Add proper error handling',
        category: CommandCategory.ChatPresets,
        icon: '🛡️',
        keywords: ['error', 'exception', 'try', 'catch'],
        context: 'selection',
        temperature: 0.2,
        requiresSelection: true,
        outputFormat: 'diff',
        concise: true,
        prompt: `Add proper error handling to the selected code. Use try-catch where appropriate. Handle edge cases. Return unified diff only.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to add error handling');
            }
            await this.executePrompt('micro.addErrorHandling', context);
          }
        }
      },

      {
        id: 'micro.convertAsync',
        title: 'Convert to Async',
        description: 'Convert to async/await pattern',
        category: CommandCategory.ChatPresets,
        icon: '⏳',
        keywords: ['async', 'await', 'promise', 'convert'],
        context: 'selection',
        temperature: 0.2,
        requiresSelection: true,
        outputFormat: 'diff',
        concise: true,
        prompt: `Convert the selected code to use async/await pattern. Replace callbacks and .then() chains. Return unified diff only.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to convert to async');
            }
            await this.executePrompt('micro.convertAsync', context);
          }
        }
      },

      {
        id: 'micro.acceptanceSuite',
        title: 'Run Acceptance Suite',
        description: 'Run complete acceptance testing before PR',
        category: CommandCategory.ChatPresets,
        icon: '🧪',
        keywords: ['acceptance', 'test', 'pr', 'suite', 'build'],
        context: 'none',
        temperature: 0.1,
        requiresSelection: false,
        outputFormat: 'explanation',
        concise: false,
        prompt: `Run the complete acceptance test suite for this project. Execute all quality checks:

1. Build, typecheck, lint, unit tests
2. Security checks (no hard-coded keys, .env gitignored) 
3. Indexer memory safety (10k files without OOM)
4. Tool calls gating and logging
5. Patch application with per-hunk accept/reject

Return a PASS/FAIL summary with any residual TODOs that need addressing before PR submission.

Run: npm run acceptance-suite or node scripts/acceptance-suite.js`,
        handler: {
          execute: async (context) => {
            await this.executePromptWithReplace(this.getMicroPrompts()[10].prompt, context);
          }
        }
      }
    ];
  }

  private async executePrompt(promptId: string, context: CommandExecutionContext) {
    const prompt = this.getMicroPrompts().find(p => p.id === promptId);
    if (!prompt) throw new Error(`Micro prompt ${promptId} not found`);

    const fullPrompt = this.buildContextualPrompt(prompt.prompt, context);
    
    await this.chatService.sendMessage(fullPrompt, {
      provider: 'anthropic',
      temperature: prompt.temperature
    });
  }

  private async executePromptWithReplace(prompt: string, context: CommandExecutionContext) {
    const fullPrompt = this.buildContextualPrompt(prompt, context);
    
    await this.chatService.sendMessage(fullPrompt, {
      provider: 'anthropic',
      temperature: 0.2
    });
  }

  private buildContextualPrompt(
    basePrompt: string,
    context: CommandExecutionContext
  ): string {
    let prompt = basePrompt;

    if (context.currentFile) {
      prompt += `\n\nFile: ${context.currentFile}`;
    }

    if (context.selection) {
      prompt += `\n\nSelected Code:\n\`\`\`\n${context.selection}\n\`\`\``;
    }

    if (context.cursorPosition) {
      prompt += `\n\nCursor at line ${context.cursorPosition.line}`;
    }

    return prompt;
  }

  private async promptForComponentName(): Promise<string> {
    // In a real implementation, this would show a dialog
    // For now, return a placeholder
    return 'NewComponent';
  }

  private async promptForLibraryName(): Promise<string> {
    // In a real implementation, this would show a dialog
    // For now, return a placeholder
    return 'library-name';
  }
}