export interface Command {
  id: string;
  title: string;
  description?: string;
  category: CommandCategory;
  icon?: string;
  keywords?: string[];
  shortcut?: string;
  handler: CommandHandler;
  isEnabled?: () => boolean | Promise<boolean>;
  when?: string; // Context condition (e.g., "editorFocus", "gitRepository")
}

export interface CommandHandler {
  execute(context?: CommandExecutionContext): Promise<void> | void;
}

export interface CommandExecutionContext {
  selection?: string;
  currentFile?: string;
  cursorPosition?: { line: number; column: number };
  gitStatus?: any;
  activeTab?: string;
  [key: string]: any;
}

export enum CommandCategory {
  QuickActions = 'quickActions',
  ChatPresets = 'chatPresets', 
  Tools = 'tools',
  Git = 'git',
  Terminal = 'terminal',
  Index = 'index',
  Theme = 'theme',
  Settings = 'settings',
  Navigation = 'navigation',
  Editor = 'editor'
}

export interface CommandGroup {
  category: CommandCategory;
  title: string;
  icon?: string;
  commands: Command[];
}

export interface CommandSearchResult {
  command: Command;
  score: number;
  matches: SearchMatch[];
}

export interface SearchMatch {
  field: 'title' | 'description' | 'keywords';
  indices: number[][];
  text: string;
}

export interface QuickAction extends Command {
  systemPrompt: string;
  requiresSelection?: boolean;
  requiresCursor?: boolean;
  supportedFileTypes?: string[];
}

export interface ChatPreset extends Command {
  prompt: string;
  temperature?: number;
  model?: string;
  context?: 'selection' | 'file' | 'project';
}

export interface ICommandPaletteService {
  registerCommand(command: Command): void;
  unregisterCommand(commandId: string): void;
  registerQuickAction(action: QuickAction): void;
  registerChatPreset(preset: ChatPreset): void;
  searchCommands(query: string, category?: CommandCategory): CommandSearchResult[];
  executeCommand(commandId: string, context?: CommandExecutionContext): Promise<void>;
  getAllCommands(): Command[];
  getCommandsByCategory(category: CommandCategory): Command[];
  getEnabledCommands(context?: CommandExecutionContext): Promise<Command[]>;
}

export interface IFuzzySearchService {
  search<T>(
    items: T[], 
    query: string, 
    options: FuzzySearchOptions<T>
  ): FuzzySearchResult<T>[];
}

export interface FuzzySearchOptions<T> {
  keys: Array<keyof T | ((item: T) => string)>;
  threshold?: number;
  includeScore?: boolean;
  includeMatches?: boolean;
  minMatchCharLength?: number;
  findAllMatches?: boolean;
}

export interface FuzzySearchResult<T> {
  item: T;
  score: number;
  matches?: FuzzySearchMatch[];
}

export interface FuzzySearchMatch {
  indices: number[][];
  value: string;
  key: string;
}

export interface CommandPaletteState {
  isOpen: boolean;
  query: string;
  selectedIndex: number;
  results: CommandSearchResult[];
  category?: CommandCategory;
  context: CommandExecutionContext;
}

export interface ICommandPaletteUI {
  open(category?: CommandCategory): void;
  close(): void;
  toggle(): void;
  setQuery(query: string): void;
  selectNext(): void;
  selectPrevious(): void;
  executeSelected(): Promise<void>;
  getState(): CommandPaletteState;
}