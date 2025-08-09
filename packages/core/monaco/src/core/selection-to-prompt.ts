import * as monaco from 'monaco-editor';
import { 
  SelectionToPromptContext, 
  MonacoEditorInstance,
  CodeSelection 
} from '../types/index.js';

export interface SelectionToPromptOptions {
  includeContext?: boolean;
  contextLines?: number;
  includeFileInfo?: boolean;
  includeCursorPosition?: boolean;
  autoSend?: boolean;
  template?: string;
}

export class SelectionToPromptService {
  private options: Required<SelectionToPromptOptions>;
  private chatService?: any; // Chat service integration
  
  constructor(options: SelectionToPromptOptions = {}) {
    this.options = {
      includeContext: true,
      contextLines: 5,
      includeFileInfo: true,
      includeCursorPosition: true,
      autoSend: false,
      template: this.getDefaultTemplate(),
      ...options
    };
  }

  /**
   * Set chat service for automatic sending
   */
  setChatService(chatService: any): void {
    this.chatService = chatService;
  }

  /**
   * Process selection and create prompt context
   */
  processSelection(
    instance: MonacoEditorInstance,
    selection: monaco.Selection
  ): SelectionToPromptContext {
    const { model, filePath, editor } = instance;
    
    // Get selected text
    const selectedText = model.getValueInRange(selection);
    
    // Build code selection
    const codeSelection: CodeSelection = {
      text: selectedText,
      startLine: selection.startLineNumber,
      startColumn: selection.startColumn,
      endLine: selection.endLineNumber,
      endColumn: selection.endColumn,
      filePath
    };

    // Get surrounding context if enabled
    let surroundingContext;
    if (this.options.includeContext) {
      surroundingContext = this.extractSurroundingContext(
        model,
        selection,
        this.options.contextLines
      );
    }

    // Get file information
    const fileInfo = {
      path: filePath,
      language: model.getLanguageId(),
      totalLines: model.getLineCount()
    };

    // Get editor state
    const editorState = {
      cursorPosition: editor.getPosition() || new monaco.Position(1, 1),
      viewState: editor.saveViewState() || undefined
    };

    return {
      selection: codeSelection,
      surroundingContext,
      fileInfo,
      editorState
    };
  }

  /**
   * Format selection as prompt using template
   */
  formatAsPrompt(context: SelectionToPromptContext, customTemplate?: string): string {
    const template = customTemplate || this.options.template;
    
    return this.processTemplate(template, context);
  }

  /**
   * Send selection to chat
   */
  async sendToChat(
    context: SelectionToPromptContext,
    message?: string,
    customTemplate?: string
  ): Promise<boolean> {
    if (!this.chatService) {
      console.warn('Chat service not configured');
      return false;
    }

    try {
      const formattedPrompt = this.formatAsPrompt(context, customTemplate);
      const fullMessage = message 
        ? `${message}\n\n${formattedPrompt}` 
        : formattedPrompt;

      await this.chatService.sendMessage(fullMessage);
      return true;
    } catch (error) {
      console.error('Failed to send selection to chat:', error);
      return false;
    }
  }

  /**
   * Handle automatic selection-to-prompt
   */
  handleAutoPrompt(
    instance: MonacoEditorInstance,
    selection: monaco.Selection
  ): void {
    const context = this.processSelection(instance, selection);
    
    if (this.options.autoSend) {
      this.sendToChat(context);
    } else {
      // Emit event for manual handling
      this.onSelectionProcessed?.(context);
    }
  }

  /**
   * Create quick prompt templates
   */
  getQuickPrompts(): Array<{ name: string; template: string; description: string }> {
    return [
      {
        name: 'Explain',
        description: 'Ask for explanation of selected code',
        template: `Please explain the following {{language}} code:

{{#if fileInfo}}**File:** {{fileInfo.path}}{{/if}}
{{#if cursorInfo}}**Location:** Line {{selection.startLine}}-{{selection.endLine}}{{/if}}

\`\`\`{{language}}
{{selection.text}}
\`\`\`

{{#if context}}
**Context:**
{{#if surroundingContext.beforeLines}}
Before:
\`\`\`{{language}}
{{surroundingContext.beforeLines}}
\`\`\`
{{/if}}

{{#if surroundingContext.afterLines}}
After:
\`\`\`{{language}}
{{surroundingContext.afterLines}}
\`\`\`
{{/if}}
{{/if}}

What does this code do and how does it work?`
      },
      
      {
        name: 'Review',
        description: 'Request code review',
        template: `Please review this {{language}} code for potential improvements:

{{#if fileInfo}}**File:** {{fileInfo.path}} ({{fileInfo.totalLines}} lines){{/if}}
{{#if cursorInfo}}**Selection:** Lines {{selection.startLine}}-{{selection.endLine}}{{/if}}

\`\`\`{{language}}
{{selection.text}}
\`\`\`

{{#if context}}
**Context:**
{{#if surroundingContext.beforeLines}}
\`\`\`{{language}}
{{surroundingContext.beforeLines}}
\`\`\`
{{/if}}
{{#if surroundingContext.afterLines}}
\`\`\`{{language}}
{{surroundingContext.afterLines}}
\`\`\`
{{/if}}
{{/if}}

Please check for:
- Code quality and best practices
- Potential bugs or issues
- Performance optimizations
- Readability improvements`
      },

      {
        name: 'Debug',
        description: 'Help debug issues',
        template: `I'm having trouble with this {{language}} code:

{{#if fileInfo}}**File:** {{fileInfo.path}}{{/if}}
{{#if cursorInfo}}**Problem Area:** Lines {{selection.startLine}}-{{selection.endLine}}{{/if}}

\`\`\`{{language}}
{{selection.text}}
\`\`\`

{{#if context}}
**Surrounding Code:**
{{#if surroundingContext.beforeLines}}
\`\`\`{{language}}
{{surroundingContext.beforeLines}}
\`\`\`
{{/if}}
{{#if surroundingContext.afterLines}}
\`\`\`{{language}}
{{surroundingContext.afterLines}}
\`\`\`
{{/if}}
{{/if}}

Can you help me identify what might be wrong and suggest fixes?`
      },

      {
        name: 'Test',
        description: 'Generate unit tests',
        template: `Please generate unit tests for this {{language}} code:

{{#if fileInfo}}**Source:** {{fileInfo.path}}{{/if}}
{{#if cursorInfo}}**Target:** Lines {{selection.startLine}}-{{selection.endLine}}{{/if}}

\`\`\`{{language}}
{{selection.text}}
\`\`\`

{{#if context}}
**Context:**
{{#if surroundingContext.beforeLines}}
\`\`\`{{language}}
{{surroundingContext.beforeLines}}
\`\`\`
{{/if}}
{{/if}}

Please include:
- Test cases for normal functionality
- Edge cases and error conditions
- Appropriate test framework setup`
      },

      {
        name: 'Optimize',
        description: 'Performance optimization suggestions',
        template: `How can I optimize this {{language}} code for better performance?

{{#if fileInfo}}**File:** {{fileInfo.path}}{{/if}}
{{#if cursorInfo}}**Code Section:** Lines {{selection.startLine}}-{{selection.endLine}}{{/if}}

\`\`\`{{language}}
{{selection.text}}
\`\`\`

{{#if context}}
**Context:**
{{#if surroundingContext}}
\`\`\`{{language}}
{{surroundingContext.beforeLines}}
{{surroundingContext.afterLines}}
\`\`\`
{{/if}}
{{/if}}

Please suggest optimizations for:
- Speed/performance
- Memory usage
- Code efficiency
- Scalability`
      }
    ];
  }

  /**
   * Extract surrounding context lines
   */
  private extractSurroundingContext(
    model: monaco.editor.ITextModel,
    selection: monaco.Selection,
    contextLines: number
  ): { beforeLines: string[]; afterLines: string[] } {
    const beforeLines: string[] = [];
    const afterLines: string[] = [];
    
    // Lines before selection
    const startLine = Math.max(1, selection.startLineNumber - contextLines);
    for (let i = startLine; i < selection.startLineNumber; i++) {
      beforeLines.push(model.getLineContent(i));
    }
    
    // Lines after selection  
    const endLine = Math.min(model.getLineCount(), selection.endLineNumber + contextLines);
    for (let i = selection.endLineNumber + 1; i <= endLine; i++) {
      afterLines.push(model.getLineContent(i));
    }
    
    return { beforeLines, afterLines };
  }

  /**
   * Process template with context data
   */
  private processTemplate(template: string, context: SelectionToPromptContext): string {
    let result = template;
    
    // Simple template processing (in real implementation, use a proper template engine)
    const replacements = {
      '{{language}}': context.fileInfo.language,
      '{{filePath}}': context.fileInfo.path,
      '{{fileName}}': this.getFileName(context.fileInfo.path),
      '{{totalLines}}': context.fileInfo.totalLines.toString(),
      '{{selectedText}}': context.selection.text,
      '{{startLine}}': context.selection.startLine.toString(),
      '{{endLine}}': context.selection.endLine.toString(),
      '{{cursorLine}}': context.editorState.cursorPosition.lineNumber.toString(),
      '{{cursorColumn}}': context.editorState.cursorPosition.column.toString()
    };
    
    // Apply replacements
    Object.entries(replacements).forEach(([placeholder, value]) => {
      result = result.replace(new RegExp(placeholder, 'g'), value);
    });
    
    // Handle conditional blocks (simplified)
    if (this.options.includeFileInfo) {
      result = result.replace(/\{\{#if fileInfo\}\}(.*?)\{\{\/if\}\}/gs, '$1');
    } else {
      result = result.replace(/\{\{#if fileInfo\}\}.*?\{\{\/if\}\}/gs, '');
    }
    
    if (this.options.includeCursorPosition) {
      result = result.replace(/\{\{#if cursorInfo\}\}(.*?)\{\{\/if\}\}/gs, '$1');
    } else {
      result = result.replace(/\{\{#if cursorInfo\}\}.*?\{\{\/if\}\}/gs, '');
    }
    
    if (this.options.includeContext && context.surroundingContext) {
      result = result.replace(/\{\{#if context\}\}(.*?)\{\{\/if\}\}/gs, '$1');
      
      if (context.surroundingContext.beforeLines.length > 0) {
        result = result.replace(/\{\{#if surroundingContext\.beforeLines\}\}(.*?)\{\{\/if\}\}/gs, '$1');
        result = result.replace(/\{\{surroundingContext\.beforeLines\}\}/g, 
          context.surroundingContext.beforeLines.join('\n'));
      } else {
        result = result.replace(/\{\{#if surroundingContext\.beforeLines\}\}.*?\{\{\/if\}\}/gs, '');
      }
      
      if (context.surroundingContext.afterLines.length > 0) {
        result = result.replace(/\{\{#if surroundingContext\.afterLines\}\}(.*?)\{\{\/if\}\}/gs, '$1');
        result = result.replace(/\{\{surroundingContext\.afterLines\}\}/g, 
          context.surroundingContext.afterLines.join('\n'));
      } else {
        result = result.replace(/\{\{#if surroundingContext\.afterLines\}\}.*?\{\{\/if\}\}/gs, '');
      }
    } else {
      result = result.replace(/\{\{#if context\}\}.*?\{\{\/if\}\}/gs, '');
    }
    
    return result.trim();
  }

  /**
   * Get default template
   */
  private getDefaultTemplate(): string {
    return `I need help with this {{language}} code:

{{#if fileInfo}}**File:** {{filePath}} (Line {{startLine}}-{{endLine}}){{/if}}

\`\`\`{{language}}
{{selectedText}}
\`\`\`

{{#if context}}
{{#if surroundingContext.beforeLines}}
**Context before:**
\`\`\`{{language}}
{{surroundingContext.beforeLines}}
\`\`\`
{{/if}}

{{#if surroundingContext.afterLines}}
**Context after:**
\`\`\`{{language}}  
{{surroundingContext.afterLines}}
\`\`\`
{{/if}}
{{/if}}`;
  }

  /**
   * Extract filename from path
   */
  private getFileName(path: string): string {
    return path.split('/').pop() || path;
  }

  /**
   * Update options
   */
  updateOptions(newOptions: Partial<SelectionToPromptOptions>): void {
    this.options = { ...this.options, ...newOptions };
  }

  /**
   * Get current options
   */
  getOptions(): Required<SelectionToPromptOptions> {
    return { ...this.options };
  }

  // Event handler for selection processing
  public onSelectionProcessed?: (context: SelectionToPromptContext) => void;
}