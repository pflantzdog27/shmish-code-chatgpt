import React, { useEffect, useRef, useState, useCallback } from 'react';
import MonacoEditor from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { MonacoIntegration } from '../core/monaco-integration.js';
import { SelectionToPromptService } from '../core/selection-to-prompt.js';
import { MonacoAgentIntegration } from '../agents/monaco-agent-integration.js';
import { 
  MonacoIntegrationConfig, 
  SelectionToPromptContext,
  MonacoEditorInstance 
} from '../types/index.js';
import { CodeActionModal } from './CodeActionModal.js';
import { SelectionToPromptPanel } from './SelectionToPromptPanel.js';

export interface MonacoEditorWithActionsProps {
  filePath: string;
  language: string;
  value: string;
  onChange?: (value: string) => void;
  onSelectionChange?: (selection: monaco.Selection[]) => void;
  theme?: 'light' | 'dark';
  height?: string | number;
  width?: string | number;
  config?: MonacoIntegrationConfig;
  onSendToChat?: (prompt: string, context: SelectionToPromptContext) => void;
  enableCodeActions?: boolean;
  enableSelectionToPrompt?: boolean;
  enableMultiCursor?: boolean;
}

export const MonacoEditorWithActions: React.FC<MonacoEditorWithActionsProps> = ({
  filePath,
  language,
  value,
  onChange,
  onSelectionChange,
  theme = 'light',
  height = '600px',
  width = '100%',
  config,
  onSendToChat,
  enableCodeActions = true,
  enableSelectionToPrompt = true,
  enableMultiCursor = true
}) => {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const integrationRef = useRef<MonacoIntegration | null>(null);
  const selectionServiceRef = useRef<SelectionToPromptService | null>(null);
  const agentIntegrationRef = useRef<MonacoAgentIntegration | null>(null);
  
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [currentActionContext, setCurrentActionContext] = useState<any>(null);
  const [selectionContext, setSelectionContext] = useState<SelectionToPromptContext | null>(null);
  const [showSelectionPanel, setShowSelectionPanel] = useState(false);

  /**
   * Initialize Monaco integration when editor is ready
   */
  const handleEditorDidMount = useCallback((editor: monaco.editor.IStandaloneCodeEditor) => {
    editorRef.current = editor;

    // Initialize services
    const integrationConfig = {
      enableCodeActions,
      enableHover: true,
      enableSelectionToPrompt,
      enableMultiCursor,
      supportedLanguages: ['typescript', 'javascript', 'python', 'java', 'csharp', 'go', 'rust'],
      ...config
    };

    integrationRef.current = new MonacoIntegration(integrationConfig);
    selectionServiceRef.current = new SelectionToPromptService({
      includeContext: true,
      contextLines: 5,
      includeFileInfo: true,
      includeCursorPosition: true
    });
    agentIntegrationRef.current = new MonacoAgentIntegration();

    // Initialize Monaco integration
    integrationRef.current.initialize(editor, filePath);

    // Set up event handlers
    setupEventHandlers(editor);

    // Register command handlers
    registerCommands();
  }, [filePath, enableCodeActions, enableSelectionToPrompt, enableMultiCursor, config]);

  /**
   * Set up event handlers for editor
   */
  const setupEventHandlers = (editor: monaco.editor.IStandaloneCodeEditor) => {
    if (!integrationRef.current || !selectionServiceRef.current) return;

    // Selection change handler
    integrationRef.current.onSelectionToPrompt = (context: SelectionToPromptContext) => {
      setSelectionContext(context);
      if (enableSelectionToPrompt) {
        setShowSelectionPanel(true);
      }
    };

    // Multi-cursor change handler
    integrationRef.current.onMultiCursorChange = (context) => {
      console.log('Multi-cursor context:', context);
    };

    // Content change handler
    integrationRef.current.onContentChange = (instance, e) => {
      const newValue = instance.model.getValue();
      onChange?.(newValue);
    };

    // Chat integration
    integrationRef.current.onSendToChat = (prompt, context) => {
      onSendToChat?.(prompt, context);
    };

    // Selection change for external handlers
    editor.onDidChangeCursorSelection((e) => {
      const selections = editor.getSelections() || [];
      onSelectionChange?.(selections);
    });
  };

  /**
   * Register Monaco commands
   */
  const registerCommands = () => {
    // Code action commands
    monaco.editor.registerCommand('shmish.codeAction.explain', async (accessor, context, handler) => {
      if (!agentIntegrationRef.current) return;
      
      try {
        const result = await agentIntegrationRef.current.explainCode(context);
        showActionResult('Explanation', result.explanation, result.suggestions);
      } catch (error) {
        console.error('Explain action failed:', error);
      }
    });

    monaco.editor.registerCommand('shmish.codeAction.refactor', async (accessor, context, handler) => {
      if (!agentIntegrationRef.current || !editorRef.current) return;
      
      try {
        const result = await agentIntegrationRef.current.refactorCode(context);
        
        setCurrentActionContext({
          type: 'refactor',
          context,
          result,
          instance: {
            editor: editorRef.current,
            model: editorRef.current.getModel()!,
            filePath,
            language
          }
        });
        setIsActionModalOpen(true);
      } catch (error) {
        console.error('Refactor action failed:', error);
      }
    });

    monaco.editor.registerCommand('shmish.codeAction.test', async (accessor, context, handler) => {
      if (!agentIntegrationRef.current) return;
      
      try {
        const result = await agentIntegrationRef.current.generateUnitTest(context);
        
        setCurrentActionContext({
          type: 'test',
          context,
          result,
          instance: {
            editor: editorRef.current,
            model: editorRef.current.getModel()!,
            filePath,
            language
          }
        });
        setIsActionModalOpen(true);
      } catch (error) {
        console.error('Test generation failed:', error);
      }
    });

    monaco.editor.registerCommand('shmish.codeAction.docstring', async (accessor, context, handler) => {
      if (!agentIntegrationRef.current) return;
      
      try {
        const result = await agentIntegrationRef.current.generateDocstring(context);
        
        setCurrentActionContext({
          type: 'docstring',
          context,
          result,
          instance: {
            editor: editorRef.current,
            model: editorRef.current.getModel()!,
            filePath,
            language
          }
        });
        setIsActionModalOpen(true);
      } catch (error) {
        console.error('Docstring generation failed:', error);
      }
    });

    monaco.editor.registerCommand('shmish.codeAction.fix', async (accessor, context, handler) => {
      if (!agentIntegrationRef.current) return;
      
      try {
        const result = await agentIntegrationRef.current.fixError(context);
        
        setCurrentActionContext({
          type: 'fix',
          context,
          result,
          instance: {
            editor: editorRef.current,
            model: editorRef.current.getModel()!,
            filePath,
            language
          }
        });
        setIsActionModalOpen(true);
      } catch (error) {
        console.error('Error fix failed:', error);
      }
    });
  };

  /**
   * Show action result in a notification or modal
   */
  const showActionResult = (title: string, content: string, suggestions?: string[]) => {
    // In a real implementation, this would show a proper notification/modal
    console.log(`${title}:`, content);
    if (suggestions) {
      console.log('Suggestions:', suggestions);
    }
    
    // You could integrate with a toast/notification system here
    alert(`${title}\n\n${content}`);
  };

  /**
   * Handle action modal apply
   */
  const handleActionApply = async (acceptedHunkIds: string[]) => {
    if (!currentActionContext || !agentIntegrationRef.current) return { success: false };
    
    try {
      const { result, instance } = currentActionContext;
      
      const applyResult = await agentIntegrationRef.current.applyAgentPatch(
        instance,
        result.patch,
        {
          preview: false,
          requireConfirmation: false,
          backup: true
        }
      );
      
      if (applyResult.success) {
        setIsActionModalOpen(false);
        setCurrentActionContext(null);
      }
      
      return applyResult;
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  };

  /**
   * Handle selection-to-prompt send
   */
  const handleSelectionToPromptSend = (prompt: string, context: SelectionToPromptContext) => {
    onSendToChat?.(prompt, context);
    setShowSelectionPanel(false);
  };

  /**
   * Clean up on unmount
   */
  useEffect(() => {
    return () => {
      integrationRef.current?.dispose();
      selectionServiceRef.current = null;
      agentIntegrationRef.current?.dispose();
    };
  }, []);

  return (
    <div className="monaco-editor-with-actions" style={{ position: 'relative', width, height }}>
      <MonacoEditor
        height={height}
        width={width}
        language={language}
        value={value}
        theme={theme === 'dark' ? 'vs-dark' : 'vs'}
        onMount={handleEditorDidMount}
        onChange={(newValue) => {
          if (newValue !== undefined) {
            onChange?.(newValue);
          }
        }}
        options={{
          minimap: { enabled: true },
          wordWrap: 'on',
          lineNumbers: 'on',
          folding: true,
          foldingStrategy: 'indentation',
          showFoldingControls: 'always',
          unfoldOnClickAfterEndOfLine: true,
          contextmenu: true,
          quickSuggestions: true,
          suggestOnTriggerCharacters: true,
          acceptSuggestionOnEnter: 'on',
          tabCompletion: 'on',
          wordBasedSuggestions: true,
          parameterHints: { enabled: true },
          autoIndent: 'advanced',
          formatOnPaste: true,
          formatOnType: true,
          multiCursorModifier: 'ctrlCmd',
          selectionHighlight: true,
          occurrencesHighlight: true,
          codeLens: enableCodeActions,
          lightbulb: { enabled: enableCodeActions },
          hover: { enabled: true, delay: 300 }
        }}
      />

      {/* Code Action Modal */}
      {isActionModalOpen && currentActionContext && (
        <CodeActionModal
          isOpen={isActionModalOpen}
          onClose={() => {
            setIsActionModalOpen(false);
            setCurrentActionContext(null);
          }}
          actionType={currentActionContext.type}
          context={currentActionContext.context}
          result={currentActionContext.result}
          onApply={handleActionApply}
        />
      )}

      {/* Selection-to-Prompt Panel */}
      {showSelectionPanel && selectionContext && (
        <SelectionToPromptPanel
          isOpen={showSelectionPanel}
          context={selectionContext}
          onClose={() => setShowSelectionPanel(false)}
          onSend={handleSelectionToPromptSend}
          selectionService={selectionServiceRef.current!}
        />
      )}
    </div>
  );
};