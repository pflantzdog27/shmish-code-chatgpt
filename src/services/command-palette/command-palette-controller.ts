import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { 
  ICommandPaletteService,
  ICommandPaletteUI,
  CommandCategory,
  CommandExecutionContext,
  CommandPaletteState
} from './interfaces.js';
import { KeyboardShortcutsService } from './keyboard-shortcuts.js';
import { QuickActionsService } from './quick-actions.js';
import { ChatPresetsService } from './chat-presets.js';
import { CommandIntegrationsService } from './command-integrations.js';
import { MicroPromptsService } from './micro-prompts.js';

@injectable()
export class CommandPaletteController implements ICommandPaletteUI {
  private state: CommandPaletteState = {
    isOpen: false,
    query: '',
    selectedIndex: 0,
    results: [],
    context: {}
  };

  private stateCallbacks: Set<(state: CommandPaletteState) => void> = new Set();

  constructor(
    @inject(TYPES.CommandPaletteService) private commandService: ICommandPaletteService,
    @inject(TYPES.KeyboardShortcutsService) private keyboardService: KeyboardShortcutsService,
    @inject(TYPES.QuickActionsService) private quickActionsService: QuickActionsService,
    @inject(TYPES.ChatPresetsService) private chatPresetsService: ChatPresetsService,
    @inject(TYPES.CommandIntegrationsService) private integrationsService: CommandIntegrationsService,
    @inject(TYPES.MicroPromptsService) private microPromptsService: MicroPromptsService
  ) {
    this.initializeCommands();
    this.setupKeyboardShortcuts();
  }

  open(category?: CommandCategory): void {
    this.updateState({
      isOpen: true,
      query: '',
      selectedIndex: 0,
      category,
      context: this.getCurrentContext()
    });
  }

  close(): void {
    this.updateState({
      isOpen: false,
      query: '',
      selectedIndex: 0,
      results: [],
      category: undefined
    });
  }

  toggle(): void {
    if (this.state.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  setQuery(query: string): void {
    const results = query.trim() 
      ? this.commandService.searchCommands(query, this.state.category)
      : [];

    this.updateState({
      query,
      results,
      selectedIndex: 0
    });
  }

  selectNext(): void {
    if (this.state.results.length === 0) return;
    
    this.updateState({
      selectedIndex: (this.state.selectedIndex + 1) % this.state.results.length
    });
  }

  selectPrevious(): void {
    if (this.state.results.length === 0) return;
    
    const newIndex = this.state.selectedIndex === 0 
      ? this.state.results.length - 1 
      : this.state.selectedIndex - 1;
    
    this.updateState({ selectedIndex: newIndex });
  }

  async executeSelected(): Promise<void> {
    const selectedResult = this.state.results[this.state.selectedIndex];
    if (!selectedResult) return;

    try {
      await this.commandService.executeCommand(
        selectedResult.command.id, 
        this.state.context
      );
      this.close();
    } catch (error) {
      console.error('Command execution failed:', error);
      // Keep palette open on error
    }
  }

  getState(): CommandPaletteState {
    return { ...this.state };
  }

  onStateChange(callback: (state: CommandPaletteState) => void): () => void {
    this.stateCallbacks.add(callback);
    return () => this.stateCallbacks.delete(callback);
  }

  private updateState(updates: Partial<CommandPaletteState>): void {
    this.state = { ...this.state, ...updates };
    this.notifyStateChange();
  }

  private notifyStateChange(): void {
    this.stateCallbacks.forEach(callback => {
      try {
        callback(this.state);
      } catch (error) {
        console.error('State callback error:', error);
      }
    });
  }

  private initializeCommands(): void {
    // Register Quick Actions
    const quickActions = this.quickActionsService.getQuickActions();
    quickActions.forEach(action => {
      this.commandService.registerQuickAction(action);
    });

    // Register Chat Presets
    const chatPresets = this.chatPresetsService.getChatPresets();
    chatPresets.forEach(preset => {
      this.commandService.registerChatPreset(preset);
    });

    // Register Micro Prompts
    const microPrompts = this.microPromptsService.getMicroPrompts();
    microPrompts.forEach(prompt => {
      this.commandService.registerChatPreset(prompt);
    });

    // Register Integration Commands
    const integrationCommands = [
      ...this.integrationsService.getGitCommands(),
      ...this.integrationsService.getTerminalCommands(),
      ...this.integrationsService.getToolCommands(),
      ...this.integrationsService.getThemeCommands(),
      ...this.integrationsService.getSettingsCommands(),
      ...this.integrationsService.getIndexCommands()
    ];

    integrationCommands.forEach(command => {
      this.commandService.registerCommand(command);
    });
  }

  private setupKeyboardShortcuts(): void {
    // Command Palette toggle (Cmd/Ctrl + K)
    this.keyboardService.registerShortcut({
      key: 'k',
      cmd: true,
      ctrl: true, // Fallback for non-Mac
      description: 'Open Command Palette',
      handler: () => this.toggle()
    });

    // Quick action shortcuts
    this.keyboardService.registerShortcut({
      key: 'e',
      cmd: true,
      shift: true,
      description: 'Explain Selection',
      handler: () => this.openWithQuickAction('quickAction.explainSelection')
    });

    this.keyboardService.registerShortcut({
      key: 't',
      cmd: true,
      shift: true,
      description: 'Write Unit Test',
      handler: () => this.openWithQuickAction('quickAction.writeUnitTest')
    });

    // Micro-prompt shortcuts
    this.keyboardService.registerShortcut({
      key: 'r',
      cmd: true,
      alt: true,
      description: 'Refactor Pure & Testable',
      handler: () => this.openWithQuickAction('micro.refactorPure')
    });

    this.keyboardService.registerShortcut({
      key: 'g',
      cmd: true,
      alt: true,
      description: 'Generate Tests',
      handler: () => this.openWithQuickAction('micro.generateTests')
    });

    this.keyboardService.registerShortcut({
      key: 'f',
      cmd: true,
      alt: true,
      description: 'Explain TypeScript Error',
      handler: () => this.openWithQuickAction('micro.explainError')
    });

    // Category shortcuts
    this.keyboardService.registerShortcut({
      key: 'p',
      cmd: true,
      shift: true,
      description: 'Chat Presets',
      handler: () => this.open(CommandCategory.ChatPresets)
    });

    this.keyboardService.registerShortcut({
      key: 'g',
      cmd: true,
      shift: true,
      description: 'Git Commands',
      handler: () => this.open(CommandCategory.Git)
    });

    this.keyboardService.registerShortcut({
      key: '`',
      cmd: true,
      description: 'Terminal Commands',
      handler: () => this.open(CommandCategory.Terminal)
    });
  }

  private openWithQuickAction(actionId: string): void {
    this.open(CommandCategory.QuickActions);
    
    // Auto-execute the specific quick action
    setTimeout(async () => {
      try {
        await this.commandService.executeCommand(actionId, this.getCurrentContext());
        this.close();
      } catch (error) {
        console.error('Quick action failed:', error);
        // Fall back to opening the palette normally
      }
    }, 100);
  }

  private getCurrentContext(): CommandExecutionContext {
    // In a real implementation, this would get context from the editor/IDE
    return {
      selection: this.getSelectedText(),
      currentFile: this.getCurrentFile(),
      cursorPosition: this.getCursorPosition(),
      // Add more context as needed
    };
  }

  private getSelectedText(): string | undefined {
    const selection = window.getSelection();
    return selection && selection.toString().trim() || undefined;
  }

  private getCurrentFile(): string | undefined {
    // This would be implemented to get the current file from the editor
    return undefined;
  }

  private getCursorPosition(): { line: number; column: number } | undefined {
    // This would be implemented to get cursor position from the editor
    return undefined;
  }

  // Development/debug methods
  getCommandStats() {
    return (this.commandService as any).getCommandStats();
  }

  getRegisteredShortcuts() {
    return this.keyboardService.getRegisteredShortcuts();
  }
}