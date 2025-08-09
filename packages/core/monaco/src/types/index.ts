import * as monaco from 'monaco-editor';

export interface CodeSelection {
  text: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  filePath: string;
}

export interface CodeActionContext {
  selection: CodeSelection;
  cursorPosition: monaco.Position;
  filePath: string;
  language: string;
  fullContent: string;
}

export interface CodeActionResult {
  success: boolean;
  patch?: string;
  explanation?: string;
  suggestion?: string;
  error?: string;
}

export interface MultiCursorContext {
  cursors: monaco.Selection[];
  filePath: string;
  language: string;
  fullContent: string;
}

export interface MultiCursorPatch {
  cursorIndex: number;
  selection: monaco.Selection;
  patch: string;
  preview: string;
}

export interface CodeActionProvider {
  provideCodeActions(
    model: monaco.editor.ITextModel,
    range: monaco.Range,
    context: monaco.languages.CodeActionContext
  ): monaco.languages.ProviderResult<monaco.languages.CodeActionList>;
}

export interface HoverProvider {
  provideHover(
    model: monaco.editor.ITextModel,
    position: monaco.Position
  ): monaco.languages.ProviderResult<monaco.languages.Hover>;
}

export interface AgentResponse {
  type: 'explanation' | 'refactor' | 'test' | 'docstring' | 'fix';
  content: string;
  patch?: string;
  suggestions?: string[];
}

export interface MonacoIntegrationConfig {
  enableCodeActions?: boolean;
  enableHover?: boolean;
  enableSelectionToPrompt?: boolean;
  enableMultiCursor?: boolean;
  agentEndpoint?: string;
  supportedLanguages?: string[];
}

export interface SelectionToPromptContext {
  selection: CodeSelection;
  surroundingContext?: {
    beforeLines: string[];
    afterLines: string[];
  };
  fileInfo: {
    path: string;
    language: string;
    totalLines: number;
  };
  editorState: {
    cursorPosition: monaco.Position;
    viewState?: monaco.editor.ICodeEditorViewState;
  };
}

export type CodeActionType = 'explain' | 'refactor' | 'test' | 'docstring' | 'fix';

export interface CodeActionHandler {
  type: CodeActionType;
  title: string;
  icon: string;
  execute: (context: CodeActionContext) => Promise<CodeActionResult>;
}

export interface MonacoEditorInstance {
  editor: monaco.editor.IStandaloneCodeEditor;
  model: monaco.editor.ITextModel;
  filePath: string;
  language: string;
}