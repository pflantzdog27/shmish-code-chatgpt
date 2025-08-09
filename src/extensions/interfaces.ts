export interface IExtensionManager {
  loadExtension(path: string): Promise<void>;
  unloadExtension(id: string): Promise<void>;
  getExtensions(): Extension[];
  enableExtension(id: string): void;
  disableExtension(id: string): void;
  getExtensionApi(): ExtensionAPI;
}

export interface Extension {
  id: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  enabled: boolean;
  path: string;
  manifest: ExtensionManifest;
  instance?: ExtensionInstance;
}

export interface ExtensionManifest {
  id: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  main: string;
  activationEvents?: string[];
  contributes?: ExtensionContributions;
  dependencies?: Record<string, string>;
}

export interface ExtensionContributions {
  commands?: ExtensionCommand[];
  menus?: ExtensionMenu[];
  keybindings?: ExtensionKeybinding[];
  themes?: ExtensionTheme[];
  languages?: ExtensionLanguage[];
}

export interface ExtensionCommand {
  command: string;
  title: string;
  category?: string;
  icon?: string;
}

export interface ExtensionMenu {
  id: string;
  items: ExtensionMenuItem[];
}

export interface ExtensionMenuItem {
  command: string;
  when?: string;
  group?: string;
}

export interface ExtensionKeybinding {
  command: string;
  key: string;
  when?: string;
  mac?: string;
  linux?: string;
  win?: string;
}

export interface ExtensionTheme {
  id: string;
  label: string;
  path: string;
}

export interface ExtensionLanguage {
  id: string;
  extensions: string[];
  aliases?: string[];
  configuration?: string;
}

export interface ExtensionInstance {
  activate(context: ExtensionContext): void | Promise<void>;
  deactivate?(): void | Promise<void>;
}

export interface ExtensionContext {
  extensionPath: string;
  globalState: ExtensionStorage;
  workspaceState: ExtensionStorage;
  subscriptions: Disposable[];
  api: ExtensionAPI;
}

export interface ExtensionStorage {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): string[];
}

export interface Disposable {
  dispose(): void;
}

export interface ExtensionAPI {
  commands: CommandsAPI;
  editor: EditorAPI;
  terminal: TerminalAPI;
  chat: ChatAPI;
  window: WindowAPI;
}

export interface CommandsAPI {
  registerCommand(command: string, callback: (...args: any[]) => any): Disposable;
  executeCommand(command: string, ...args: any[]): Promise<any>;
  getCommands(): string[];
}

export interface EditorAPI {
  getActiveEditor(): TextEditor | undefined;
  openFile(path: string): Promise<TextEditor>;
  saveFile(path: string): Promise<void>;
  closeFile(path: string): Promise<void>;
}

export interface TextEditor {
  document: TextDocument;
  selection: Selection;
  edit(callback: (editBuilder: TextEditBuilder) => void): Promise<boolean>;
}

export interface TextDocument {
  uri: string;
  fileName: string;
  languageId: string;
  version: number;
  getText(range?: Range): string;
  lineAt(line: number): TextLine;
  lineCount: number;
}

export interface TextLine {
  lineNumber: number;
  text: string;
  range: Range;
}

export interface Selection {
  start: Position;
  end: Position;
  active: Position;
  anchor: Position;
}

export interface Position {
  line: number;
  character: number;
}

export interface Range {
  start: Position;
  end: Position;
}

export interface TextEditBuilder {
  replace(range: Range, text: string): void;
  insert(position: Position, text: string): void;
  delete(range: Range): void;
}

export interface TerminalAPI {
  createTerminal(name: string): Terminal;
  getActiveTerminal(): Terminal | undefined;
}

export interface Terminal {
  name: string;
  sendText(text: string): void;
  show(): void;
  hide(): void;
  dispose(): void;
}

export interface ChatAPI {
  sendMessage(message: string): Promise<string>;
  registerTool(name: string, callback: (args: any) => Promise<any>): Disposable;
}

export interface WindowAPI {
  showMessage(message: string, type?: 'info' | 'warning' | 'error'): void;
  showInputBox(options?: InputBoxOptions): Promise<string | undefined>;
  showQuickPick(items: string[], options?: QuickPickOptions): Promise<string | undefined>;
}

export interface InputBoxOptions {
  prompt?: string;
  placeHolder?: string;
  value?: string;
  validateInput?: (value: string) => string | undefined;
}

export interface QuickPickOptions {
  placeHolder?: string;
  canPickMany?: boolean;
}