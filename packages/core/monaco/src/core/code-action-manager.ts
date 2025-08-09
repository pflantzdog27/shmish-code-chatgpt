import * as monaco from 'monaco-editor';
import { 
  CodeActionHandler, 
  CodeActionType, 
  CodeActionResult, 
  CodeActionContext 
} from '../types/index.js';
import { AgentService } from './agent-service.js';

export class CodeActionManager implements monaco.languages.CodeActionProvider {
  private handlers = new Map<CodeActionType, CodeActionHandler>();
  private agentService: AgentService;
  private integration: any; // MonacoIntegration reference

  constructor(integration: any) {
    this.integration = integration;
    this.agentService = new AgentService();
    this.registerDefaultHandlers();
  }

  /**
   * Register default code action handlers
   */
  private registerDefaultHandlers(): void {
    // Explain code action
    this.registerHandler({
      type: 'explain',
      title: '🧠 Explain Code',
      icon: 'codicon-question',
      execute: async (context: CodeActionContext) => {
        const explanation = await this.agentService.explainCode(context);
        return {
          success: true,
          explanation: explanation.content,
          suggestion: explanation.suggestions?.[0]
        };
      }
    });

    // Refactor code action
    this.registerHandler({
      type: 'refactor',
      title: '⚡ Refactor Code',
      icon: 'codicon-edit',
      execute: async (context: CodeActionContext) => {
        const refactor = await this.agentService.refactorCode(context);
        return {
          success: true,
          patch: refactor.patch,
          explanation: refactor.content
        };
      }
    });

    // Generate unit test
    this.registerHandler({
      type: 'test',
      title: '🧪 Generate Unit Test',
      icon: 'codicon-beaker',
      execute: async (context: CodeActionContext) => {
        const test = await this.agentService.generateUnitTest(context);
        return {
          success: true,
          patch: test.patch,
          explanation: test.content
        };
      }
    });

    // Add docstring
    this.registerHandler({
      type: 'docstring',
      title: '📝 Add Documentation',
      icon: 'codicon-book',
      execute: async (context: CodeActionContext) => {
        const docstring = await this.agentService.generateDocstring(context);
        return {
          success: true,
          patch: docstring.patch,
          explanation: docstring.content
        };
      }
    });

    // Fix error
    this.registerHandler({
      type: 'fix',
      title: '🔧 Fix Error',
      icon: 'codicon-wrench',
      execute: async (context: CodeActionContext) => {
        const fix = await this.agentService.fixError(context);
        return {
          success: true,
          patch: fix.patch,
          explanation: fix.content
        };
      }
    });
  }

  /**
   * Register a custom code action handler
   */
  registerHandler(handler: CodeActionHandler): void {
    this.handlers.set(handler.type, handler);
  }

  /**
   * Provide code actions for Monaco
   */
  provideCodeActions(
    model: monaco.editor.ITextModel,
    range: monaco.Range,
    context: monaco.languages.CodeActionContext,
    token: monaco.CancellationToken
  ): monaco.languages.ProviderResult<monaco.languages.CodeActionList> {
    
    const selection = new monaco.Selection(
      range.startLineNumber,
      range.startColumn,
      range.endLineNumber,
      range.endColumn
    );

    // Only show actions if there's a selection
    if (range.isEmpty()) {
      return { actions: [], dispose: () => {} };
    }

    const editorInstance = this.integration.getEditorInstance(model.uri.path);
    if (!editorInstance) {
      return { actions: [], dispose: () => {} };
    }

    const actionContext = this.integration.getCodeActionContext(
      model, 
      selection, 
      editorInstance.filePath
    );

    const actions: monaco.languages.CodeAction[] = [];

    // Create actions for each handler
    for (const [type, handler] of this.handlers) {
      // Conditional visibility based on context
      if (this.shouldShowAction(type, actionContext)) {
        const action: monaco.languages.CodeAction = {
          title: handler.title,
          kind: `refactor.${type}`,
          isPreferred: type === 'refactor' || type === 'fix',
          command: {
            id: `shmish.codeAction.${type}`,
            title: handler.title,
            arguments: [actionContext, handler]
          }
        };

        actions.push(action);
      }
    }

    return {
      actions,
      dispose: () => {}
    };
  }

  /**
   * Determine if action should be shown based on context
   */
  private shouldShowAction(type: CodeActionType, context: CodeActionContext): boolean {
    const { selection, language } = context;
    
    // Always show explain if there's selected text
    if (type === 'explain' && selection.text.trim()) {
      return true;
    }

    // Show refactor for function/class selections
    if (type === 'refactor' && this.isRefactorable(selection.text, language)) {
      return true;
    }

    // Show test for function definitions
    if (type === 'test' && this.isFunctionDefinition(selection.text, language)) {
      return true;
    }

    // Show docstring for undocumented functions/classes
    if (type === 'docstring' && this.needsDocumentation(selection.text, language)) {
      return true;
    }

    // Show fix if there are diagnostics/errors in range
    if (type === 'fix' && this.hasErrors(context)) {
      return true;
    }

    return false;
  }

  /**
   * Check if selection contains refactorable code
   */
  private isRefactorable(text: string, language: string): boolean {
    const refactorablePatterns = {
      typescript: [
        /function\s+\w+/,
        /class\s+\w+/,
        /interface\s+\w+/,
        /const\s+\w+\s*=/,
        /let\s+\w+\s*=/
      ],
      javascript: [
        /function\s+\w+/,
        /class\s+\w+/,
        /const\s+\w+\s*=/,
        /let\s+\w+\s*=/,
        /var\s+\w+\s*=/
      ],
      python: [
        /def\s+\w+/,
        /class\s+\w+/,
        /\w+\s*=\s*lambda/
      ]
    };

    const patterns = refactorablePatterns[language as keyof typeof refactorablePatterns] || [];
    return patterns.some(pattern => pattern.test(text));
  }

  /**
   * Check if selection is a function definition
   */
  private isFunctionDefinition(text: string, language: string): boolean {
    const functionPatterns = {
      typescript: /function\s+\w+|const\s+\w+\s*=\s*\([^)]*\)\s*=>/,
      javascript: /function\s+\w+|const\s+\w+\s*=\s*\([^)]*\)\s*=>/,
      python: /def\s+\w+\s*\([^)]*\):/,
      java: /(public|private|protected)?\s*(static\s+)?\w+\s+\w+\s*\([^)]*\)/,
      csharp: /(public|private|protected)?\s*(static\s+)?\w+\s+\w+\s*\([^)]*\)/
    };

    const pattern = functionPatterns[language as keyof typeof functionPatterns];
    return pattern ? pattern.test(text) : false;
  }

  /**
   * Check if code needs documentation
   */
  private needsDocumentation(text: string, language: string): boolean {
    // Check if it's a function/class without existing documentation
    const isFunctionOrClass = this.isFunctionDefinition(text, language) || 
                             /class\s+\w+/.test(text);
    
    if (!isFunctionOrClass) return false;

    // Check for existing documentation patterns
    const docPatterns = {
      typescript: [/\/\*\*[\s\S]*?\*\//, /\/\/[^\n]*@param/, /\/\/[^\n]*@returns/],
      javascript: [/\/\*\*[\s\S]*?\*\//, /\/\/[^\n]*@param/, /\/\/[^\n]*@returns/],
      python: [/"""[\s\S]*?"""/, /'''[\s\S]*?'''/, /#[^\n]*@param/],
      java: [/\/\*\*[\s\S]*?\*\//, /@param/, /@return/],
      csharp: [/\/\/\/\s*<summary>/, /\/\*\*[\s\S]*?\*\//]
    };

    const patterns = docPatterns[language as keyof typeof docPatterns] || [];
    const hasExistingDoc = patterns.some(pattern => pattern.test(text));
    
    return !hasExistingDoc;
  }

  /**
   * Check if context has errors that can be fixed
   */
  private hasErrors(context: CodeActionContext): boolean {
    // In a real implementation, this would check Monaco's diagnostics
    // For now, we'll use simple heuristics
    const errorIndicators = [
      /error/i,
      /undefined/i,
      /null.*reference/i,
      /cannot.*find/i,
      /unexpected/i,
      /syntax.*error/i
    ];

    return errorIndicators.some(pattern => 
      pattern.test(context.selection.text) || 
      pattern.test(context.fullContent.slice(
        Math.max(0, context.fullContent.indexOf(context.selection.text) - 200),
        context.fullContent.indexOf(context.selection.text) + context.selection.text.length + 200
      ))
    );
  }

  /**
   * Execute code action
   */
  async executeAction(
    context: CodeActionContext, 
    handler: CodeActionHandler
  ): Promise<CodeActionResult> {
    try {
      return await handler.execute(context);
    } catch (error) {
      console.error(`Failed to execute ${handler.type} action:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Setup command handlers for Monaco
   */
  registerCommands(): void {
    // Register commands that will be triggered by code actions
    for (const [type, handler] of this.handlers) {
      monaco.editor.registerCommand(`shmish.codeAction.${type}`, async (accessor, ...args) => {
        const [context, actionHandler] = args as [CodeActionContext, CodeActionHandler];
        const result = await this.executeAction(context, actionHandler);
        
        if (result.success && result.patch) {
          // Show patch preview and apply if confirmed
          this.integration.onPatchProposed?.(result.patch, context);
        } else if (result.explanation) {
          // Show explanation in a hover or notification
          this.integration.onExplanationReceived?.(result.explanation, context);
        }
        
        return result;
      });
    }
  }

  /**
   * Clean up resources
   */
  dispose(): void {
    this.handlers.clear();
    this.agentService.dispose?.();
  }
}