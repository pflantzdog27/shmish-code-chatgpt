// Core integration
export { MonacoIntegration } from './core/monaco-integration.js';
export { CodeActionManager } from './core/code-action-manager.js';
export { HoverManager } from './core/hover-manager.js';
export { SelectionToPromptService } from './core/selection-to-prompt.js';
export { MultiCursorPatchManager } from './core/multi-cursor-patch.js';
export { AgentService } from './core/agent-service.js';

// Agent integration
export { MonacoAgentIntegration } from './agents/monaco-agent-integration.js';

// UI Components
export { MonacoEditorWithActions } from './ui/MonacoEditor.js';
export { CodeActionModal } from './ui/CodeActionModal.js';
export { SelectionToPromptPanel } from './ui/SelectionToPromptPanel.js';

// Types
export * from './types/index.js';

// Main integration class for easy setup
import { MonacoIntegration } from './core/monaco-integration.js';
import { MonacoAgentIntegration } from './agents/monaco-agent-integration.js';
import { SelectionToPromptService } from './core/selection-to-prompt.js';
import { MultiCursorPatchManager } from './core/multi-cursor-patch.js';
import * as monaco from 'monaco-editor';
import { 
  MonacoIntegrationConfig,
  SelectionToPromptContext,
  MultiCursorContext
} from './types/index.js';

export class VibeCodeMonaco {
  private integration: MonacoIntegration;
  private agentIntegration: MonacoAgentIntegration;
  private selectionService: SelectionToPromptService;
  private multiCursorManager: MultiCursorPatchManager;

  constructor(config: MonacoIntegrationConfig = {}) {
    this.integration = new MonacoIntegration(config);
    this.agentIntegration = new MonacoAgentIntegration();
    this.selectionService = new SelectionToPromptService();
    this.multiCursorManager = new MultiCursorPatchManager();
  }

  /**
   * Initialize VibeCode Monaco for an editor
   */
  initialize(
    editor: monaco.editor.IStandaloneCodeEditor,
    filePath: string,
    options: {
      onSelectionToPrompt?: (context: SelectionToPromptContext) => void;
      onMultiCursorChange?: (context: MultiCursorContext) => void;
      onSendToChat?: (prompt: string, context: SelectionToPromptContext) => void;
      onPatchProposed?: (patch: string, context: any) => void;
      onExplanationReceived?: (explanation: string, context: any) => void;
    } = {}
  ): void {
    // Initialize core integration
    this.integration.initialize(editor, filePath);

    // Set up event handlers
    if (options.onSelectionToPrompt) {
      this.integration.onSelectionToPrompt = options.onSelectionToPrompt;
    }

    if (options.onMultiCursorChange) {
      this.integration.onMultiCursorChange = options.onMultiCursorChange;
    }

    if (options.onSendToChat) {
      this.integration.onSendToChat = options.onSendToChat;
    }

    // Set up agent integration event handlers
    if (options.onPatchProposed) {
      (this.integration as any).onPatchProposed = options.onPatchProposed;
    }

    if (options.onExplanationReceived) {
      (this.integration as any).onExplanationReceived = options.onExplanationReceived;
    }
  }

  /**
   * Enable quick setup with common patterns
   */
  static quickSetup(
    editor: monaco.editor.IStandaloneCodeEditor,
    filePath: string,
    options: {
      enableCodeActions?: boolean;
      enableSelectionToPrompt?: boolean;
      enableMultiCursor?: boolean;
      agentServiceUrl?: string;
      onSendToChat?: (prompt: string, context: SelectionToPromptContext) => void;
      onShowNotification?: (message: string, type: 'info' | 'success' | 'error') => void;
    } = {}
  ): VibeCodeMonaco {
    const vibeCode = new VibeCodeMonaco({
      enableCodeActions: options.enableCodeActions ?? true,
      enableSelectionToPrompt: options.enableSelectionToPrompt ?? true,
      enableMultiCursor: options.enableMultiCursor ?? true,
      agentEndpoint: options.agentServiceUrl
    });

    vibeCode.initialize(editor, filePath, {
      onSelectionToPrompt: (context) => {
        console.log('Selection ready for prompt:', context);
      },
      onMultiCursorChange: (context) => {
        console.log('Multi-cursor context:', context);
      },
      onSendToChat: options.onSendToChat,
      onPatchProposed: (patch, context) => {
        options.onShowNotification?.('Code changes proposed. Review and apply?', 'info');
      },
      onExplanationReceived: (explanation, context) => {
        options.onShowNotification?.('Code explanation ready', 'success');
      }
    });

    return vibeCode;
  }

  /**
   * Get the core integration instance
   */
  getIntegration(): MonacoIntegration {
    return this.integration;
  }

  /**
   * Get the agent integration instance
   */
  getAgentIntegration(): MonacoAgentIntegration {
    return this.agentIntegration;
  }

  /**
   * Get the selection-to-prompt service
   */
  getSelectionService(): SelectionToPromptService {
    return this.selectionService;
  }

  /**
   * Get the multi-cursor patch manager
   */
  getMultiCursorManager(): MultiCursorPatchManager {
    return this.multiCursorManager;
  }

  /**
   * Configure agent service URL
   */
  setAgentServiceUrl(url: string): void {
    this.agentIntegration = new MonacoAgentIntegration({
      agentServiceUrl: url
    });
  }

  /**
   * Configure selection-to-prompt options
   */
  configureSelectionToPrompt(options: {
    includeContext?: boolean;
    contextLines?: number;
    includeFileInfo?: boolean;
    includeCursorPosition?: boolean;
    template?: string;
  }): void {
    this.selectionService.updateOptions(options);
  }

  /**
   * Configure multi-cursor patch options
   */
  configureMultiCursor(options: {
    batchSize?: number;
    previewMode?: boolean;
    validateEach?: boolean;
    mergeOverlapping?: boolean;
  }): void {
    this.multiCursorManager = new MultiCursorPatchManager(options);
  }

  /**
   * Clean up all resources
   */
  dispose(): void {
    this.integration.dispose();
    this.agentIntegration.dispose();
    this.multiCursorManager.dispose();
  }
}

export default VibeCodeMonaco;