import * as monaco from 'monaco-editor';
import { 
  MonacoIntegrationConfig, 
  CodeActionContext, 
  CodeSelection,
  MultiCursorContext,
  MultiCursorPatch,
  SelectionToPromptContext,
  MonacoEditorInstance
} from '../types/index.js';
import { CodeActionManager } from './code-action-manager.js';
import { HoverManager } from './hover-manager.js';
import { PatchManager } from '@shmish-code/patch';

export class MonacoIntegration {
  private config: MonacoIntegrationConfig;
  private codeActionManager: CodeActionManager;
  private hoverManager: HoverManager;
  private patchManager: PatchManager;
  private editorInstances = new Map<string, MonacoEditorInstance>();
  private disposables: monaco.IDisposable[] = [];

  constructor(config: MonacoIntegrationConfig = {}) {
    this.config = {
      enableCodeActions: true,
      enableHover: true,
      enableSelectionToPrompt: true,
      enableMultiCursor: true,
      supportedLanguages: ['typescript', 'javascript', 'python', 'java', 'csharp', 'go', 'rust'],
      ...config
    };

    this.patchManager = new PatchManager();
    this.codeActionManager = new CodeActionManager(this);
    this.hoverManager = new HoverManager(this);
  }

  /**
   * Initialize Monaco integration for an editor instance
   */
  initialize(editor: monaco.editor.IStandaloneCodeEditor, filePath: string): void {
    const model = editor.getModel();
    if (!model) {
      throw new Error('Editor must have a model');
    }

    const language = model.getLanguageId();
    const instance: MonacoEditorInstance = {
      editor,
      model,
      filePath,
      language
    };

    this.editorInstances.set(filePath, instance);

    // Register providers for supported languages
    if (this.config.supportedLanguages?.includes(language)) {
      this.registerProviders(language);
    }

    // Set up event handlers
    this.setupEventHandlers(instance);

    // Configure editor options
    this.configureEditor(editor);
  }

  /**
   * Register language providers for code actions and hover
   */
  private registerProviders(language: string): void {
    if (this.config.enableCodeActions) {
      this.disposables.push(
        monaco.languages.registerCodeActionProvider(language, this.codeActionManager)
      );
    }

    if (this.config.enableHover) {
      this.disposables.push(
        monaco.languages.registerHoverProvider(language, this.hoverManager)
      );
    }
  }

  /**
   * Set up event handlers for editor
   */
  private setupEventHandlers(instance: MonacoEditorInstance): void {
    const { editor } = instance;

    // Selection change handler for selection-to-prompt
    if (this.config.enableSelectionToPrompt) {
      this.disposables.push(
        editor.onDidChangeCursorSelection((e) => {
          this.handleSelectionChange(instance, e);
        })
      );
    }

    // Multi-cursor support
    if (this.config.enableMultiCursor) {
      this.disposables.push(
        editor.onDidChangeCursorSelection((e) => {
          this.handleMultiCursorChange(instance, e);
        })
      );
    }

    // Content change handler for live validation
    this.disposables.push(
      editor.onDidChangeModelContent((e) => {
        this.handleContentChange(instance, e);
      })
    );
  }

  /**
   * Configure editor with integration-specific options
   */
  private configureEditor(editor: monaco.editor.IStandaloneCodeEditor): void {
    editor.updateOptions({
      lightbulb: {
        enabled: this.config.enableCodeActions
      },
      hover: {
        enabled: this.config.enableHover,
        delay: 300
      },
      multiCursorModifier: 'ctrlCmd',
      multiCursorMergeOverlapping: true,
      selectionHighlight: true,
      occurrencesHighlight: true
    });
  }

  /**
   * Get code action context for current selection
   */
  getCodeActionContext(
    model: monaco.editor.ITextModel,
    selection: monaco.Selection,
    filePath: string
  ): CodeActionContext {
    const selectedText = model.getValueInRange(selection);
    const fullContent = model.getValue();
    
    return {
      selection: {
        text: selectedText,
        startLine: selection.startLineNumber,
        startColumn: selection.startColumn,
        endLine: selection.endLineNumber,
        endColumn: selection.endColumn,
        filePath
      },
      cursorPosition: new monaco.Position(selection.endLineNumber, selection.endColumn),
      filePath,
      language: model.getLanguageId(),
      fullContent
    };
  }

  /**
   * Get selection-to-prompt context with surrounding context
   */
  getSelectionToPromptContext(
    instance: MonacoEditorInstance,
    selection: monaco.Selection
  ): SelectionToPromptContext {
    const { model, filePath } = instance;
    const selectedText = model.getValueInRange(selection);
    
    // Get surrounding context (5 lines before and after)
    const contextRange = 5;
    const startLine = Math.max(1, selection.startLineNumber - contextRange);
    const endLine = Math.min(model.getLineCount(), selection.endLineNumber + contextRange);
    
    const beforeLines: string[] = [];
    const afterLines: string[] = [];
    
    // Lines before selection
    for (let i = startLine; i < selection.startLineNumber; i++) {
      beforeLines.push(model.getLineContent(i));
    }
    
    // Lines after selection
    for (let i = selection.endLineNumber + 1; i <= endLine; i++) {
      afterLines.push(model.getLineContent(i));
    }

    return {
      selection: {
        text: selectedText,
        startLine: selection.startLineNumber,
        startColumn: selection.startColumn,
        endLine: selection.endLineNumber,
        endColumn: selection.endColumn,
        filePath
      },
      surroundingContext: {
        beforeLines,
        afterLines
      },
      fileInfo: {
        path: filePath,
        language: model.getLanguageId(),
        totalLines: model.getLineCount()
      },
      editorState: {
        cursorPosition: new monaco.Position(selection.endLineNumber, selection.endColumn),
        viewState: instance.editor.saveViewState() || undefined
      }
    };
  }

  /**
   * Get multi-cursor context for patch operations
   */
  getMultiCursorContext(instance: MonacoEditorInstance): MultiCursorContext {
    const { model, filePath, editor } = instance;
    const selections = editor.getSelections() || [];

    return {
      cursors: selections,
      filePath,
      language: model.getLanguageId(),
      fullContent: model.getValue()
    };
  }

  /**
   * Apply multi-cursor aware patches
   */
  async applyMultiCursorPatches(
    instance: MonacoEditorInstance,
    patches: MultiCursorPatch[]
  ): Promise<boolean> {
    const { model, editor } = instance;
    
    // Sort patches by position (reverse order to avoid offset issues)
    const sortedPatches = patches.sort((a, b) => 
      b.selection.startLineNumber - a.selection.startLineNumber ||
      b.selection.startColumn - a.selection.startColumn
    );

    try {
      // Apply patches in reverse order
      for (const patch of sortedPatches) {
        const range = patch.selection;
        const edit: monaco.editor.IIdentifiedSingleEditOperation = {
          range,
          text: patch.preview,
          forceMoveMarkers: true
        };
        
        editor.executeEdits('multi-cursor-patch', [edit]);
      }
      
      return true;
    } catch (error) {
      console.error('Failed to apply multi-cursor patches:', error);
      return false;
    }
  }

  /**
   * Handle selection change events
   */
  private handleSelectionChange(
    instance: MonacoEditorInstance,
    e: monaco.editor.ICursorSelectionChangedEvent
  ): void {
    if (!this.config.enableSelectionToPrompt) return;
    
    const selection = e.selection;
    if (!selection.isEmpty()) {
      const context = this.getSelectionToPromptContext(instance, selection);
      this.onSelectionToPrompt?.(context);
    }
  }

  /**
   * Handle multi-cursor changes
   */
  private handleMultiCursorChange(
    instance: MonacoEditorInstance,
    e: monaco.editor.ICursorSelectionChangedEvent
  ): void {
    if (!this.config.enableMultiCursor) return;
    
    const selections = instance.editor.getSelections() || [];
    if (selections.length > 1) {
      const context = this.getMultiCursorContext(instance);
      this.onMultiCursorChange?.(context);
    }
  }

  /**
   * Handle content changes
   */
  private handleContentChange(
    instance: MonacoEditorInstance,
    e: monaco.editor.IModelContentChangedEvent
  ): void {
    // Could be used for live validation, auto-formatting, etc.
    this.onContentChange?.(instance, e);
  }

  /**
   * Send selection to chat with context
   */
  async sendSelectionToChat(context: SelectionToPromptContext): Promise<void> {
    const prompt = this.formatSelectionPrompt(context);
    this.onSendToChat?.(prompt, context);
  }

  /**
   * Format selection context as a prompt
   */
  private formatSelectionPrompt(context: SelectionToPromptContext): string {
    const { selection, surroundingContext, fileInfo } = context;
    
    let prompt = `**File:** ${fileInfo.path} (${fileInfo.language})\n`;
    prompt += `**Lines:** ${selection.startLine}-${selection.endLine}\n`;
    prompt += `**Cursor:** Line ${context.editorState.cursorPosition.lineNumber}, Column ${context.editorState.cursorPosition.column}\n\n`;
    
    if (surroundingContext?.beforeLines.length) {
      prompt += '**Context Before:**\n```\n';
      prompt += surroundingContext.beforeLines.join('\n');
      prompt += '\n```\n\n';
    }
    
    prompt += '**Selected Code:**\n```' + fileInfo.language + '\n';
    prompt += selection.text;
    prompt += '\n```\n\n';
    
    if (surroundingContext?.afterLines.length) {
      prompt += '**Context After:**\n```\n';
      prompt += surroundingContext.afterLines.join('\n');
      prompt += '\n```\n\n';
    }
    
    return prompt;
  }

  /**
   * Get editor instance by file path
   */
  getEditorInstance(filePath: string): MonacoEditorInstance | undefined {
    return this.editorInstances.get(filePath);
  }

  /**
   * Clean up resources
   */
  dispose(): void {
    this.disposables.forEach(disposable => disposable.dispose());
    this.disposables = [];
    this.editorInstances.clear();
    this.codeActionManager.dispose();
    this.hoverManager.dispose();
  }

  // Event handlers (to be set by consumers)
  public onSelectionToPrompt?: (context: SelectionToPromptContext) => void;
  public onMultiCursorChange?: (context: MultiCursorContext) => void;
  public onContentChange?: (instance: MonacoEditorInstance, e: monaco.editor.IModelContentChangedEvent) => void;
  public onSendToChat?: (prompt: string, context: SelectionToPromptContext) => void;
}