import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { 
  ICommandPaletteService,
  IFuzzySearchService,
  Command,
  CommandCategory,
  CommandSearchResult,
  CommandExecutionContext,
  QuickAction,
  ChatPreset,
  SearchMatch
} from './interfaces.js';

@injectable()
export class CommandPaletteService implements ICommandPaletteService {
  private commands: Map<string, Command> = new Map();
  private quickActions: Map<string, QuickAction> = new Map();
  private chatPresets: Map<string, ChatPreset> = new Map();
  private commandsByCategory: Map<CommandCategory, Command[]> = new Map();

  constructor(
    @inject(TYPES.FuzzySearchService) private fuzzySearch: IFuzzySearchService
  ) {
    // Initialize category maps
    Object.values(CommandCategory).forEach(category => {
      this.commandsByCategory.set(category, []);
    });

    // Register built-in commands
    this.registerBuiltInCommands();
  }

  registerCommand(command: Command): void {
    this.commands.set(command.id, command);
    
    // Add to category index
    const categoryCommands = this.commandsByCategory.get(command.category) || [];
    categoryCommands.push(command);
    this.commandsByCategory.set(command.category, categoryCommands);
  }

  unregisterCommand(commandId: string): void {
    const command = this.commands.get(commandId);
    if (command) {
      this.commands.delete(commandId);
      
      // Remove from category index
      const categoryCommands = this.commandsByCategory.get(command.category) || [];
      const index = categoryCommands.findIndex(c => c.id === commandId);
      if (index !== -1) {
        categoryCommands.splice(index, 1);
      }
    }
  }

  registerQuickAction(action: QuickAction): void {
    this.quickActions.set(action.id, action);
    this.registerCommand(action);
  }

  registerChatPreset(preset: ChatPreset): void {
    this.chatPresets.set(preset.id, preset);
    this.registerCommand(preset);
  }

  searchCommands(query: string, category?: CommandCategory): CommandSearchResult[] {
    let searchCommands = Array.from(this.commands.values());
    
    if (category) {
      searchCommands = searchCommands.filter(cmd => cmd.category === category);
    }

    const fuzzyResults = this.fuzzySearch.search(searchCommands, query, {
      keys: [
        'title',
        'description',
        (cmd: Command) => cmd.keywords?.join(' ') || ''
      ],
      threshold: 0.1,
      includeScore: true,
      includeMatches: true
    });

    return fuzzyResults.map((result: any) => ({
      command: result.item,
      score: result.score,
      matches: this.convertMatches(result.matches || [])
    }));
  }

  async executeCommand(commandId: string, context?: CommandExecutionContext): Promise<void> {
    const command = this.commands.get(commandId);
    if (!command) {
      throw new Error(`Command not found: ${commandId}`);
    }

    // Check if command is enabled
    if (command.isEnabled) {
      const enabled = await command.isEnabled();
      if (!enabled) {
        throw new Error(`Command is not available: ${command.title}`);
      }
    }

    await command.handler.execute(context);
  }

  getAllCommands(): Command[] {
    return Array.from(this.commands.values());
  }

  getCommandsByCategory(category: CommandCategory): Command[] {
    return this.commandsByCategory.get(category) || [];
  }

  async getEnabledCommands(): Promise<Command[]> {
    const commands = Array.from(this.commands.values());
    const enabledCommands: Command[] = [];

    for (const command of commands) {
      if (command.isEnabled) {
        try {
          const enabled = await command.isEnabled();
          if (enabled) {
            enabledCommands.push(command);
          }
        } catch (error) {
          // Skip commands that fail the enabled check
          continue;
        }
      } else {
        enabledCommands.push(command);
      }
    }

    return enabledCommands;
  }

  getQuickAction(actionId: string): QuickAction | undefined {
    return this.quickActions.get(actionId);
  }

  getChatPreset(presetId: string): ChatPreset | undefined {
    return this.chatPresets.get(presetId);
  }

  getCommandStats(): { total: number; byCategory: Record<string, number> } {
    const byCategory: Record<string, number> = {};
    
    for (const [category, commands] of this.commandsByCategory) {
      byCategory[category] = commands.length;
    }

    return {
      total: this.commands.size,
      byCategory
    };
  }

  private convertMatches(fuzzyMatches: any[]): SearchMatch[] {
    return fuzzyMatches.map(match => ({
      field: this.mapKeyToField(match.key),
      indices: match.indices || [],
      text: match.value || ''
    }));
  }

  private mapKeyToField(key: string): 'title' | 'description' | 'keywords' {
    switch (key) {
      case 'title': return 'title';
      case 'description': return 'description';
      case 'computed': return 'keywords';
      default: return 'title';
    }
  }

  private registerBuiltInCommands(): void {
    // Navigation commands
    this.registerCommand({
      id: 'palette.toggle',
      title: 'Toggle Command Palette',
      description: 'Open or close the command palette',
      category: CommandCategory.Navigation,
      icon: '⌘',
      shortcut: 'Cmd+K',
      handler: {
        execute: () => {
          // This will be handled by the UI component
        }
      }
    });

    this.registerCommand({
      id: 'theme.toggle',
      title: 'Toggle Theme',
      description: 'Switch between light and dark theme',
      category: CommandCategory.Theme,
      icon: '🌓',
      keywords: ['dark', 'light', 'appearance'],
      handler: {
        execute: () => {
          // Will be implemented with theme service
          console.log('Toggle theme');
        }
      }
    });

    this.registerCommand({
      id: 'settings.open',
      title: 'Open Settings',
      description: 'Open application settings',
      category: CommandCategory.Settings,
      icon: '⚙️',
      keywords: ['preferences', 'config', 'configuration'],
      handler: {
        execute: () => {
          // Will be implemented with settings modal
          console.log('Open settings');
        }
      }
    });

    // Index commands
    this.registerCommand({
      id: 'index.rebuild',
      title: 'Rebuild Index',
      description: 'Rebuild the code search index',
      category: CommandCategory.Index,
      icon: '🔄',
      keywords: ['reindex', 'search', 'refresh'],
      handler: {
        execute: async () => {
          console.log('Rebuilding index...');
        }
      }
    });

    this.registerCommand({
      id: 'index.clear',
      title: 'Clear Index',
      description: 'Clear the code search index',
      category: CommandCategory.Index,
      icon: '🗑️',
      keywords: ['delete', 'remove', 'reset'],
      handler: {
        execute: async () => {
          console.log('Clearing index...');
        }
      }
    });
  }
}