import { injectable, inject } from 'inversify';
import * as fs from 'fs/promises';
import * as path from 'path';
import { TYPES } from '../core/types.js';
import { ITerminalService } from '../services/terminal/interfaces.js';
import { IChatService } from '../services/chat/interfaces.js';
import {
  IExtensionManager,
  Extension,
  ExtensionManifest,
  ExtensionContext,
  ExtensionAPI,
  ExtensionStorage,
  Disposable,
  CommandsAPI,
  EditorAPI,
  TerminalAPI,
  ChatAPI,
  WindowAPI,
} from './interfaces.js';

@injectable()
export class ExtensionManager implements IExtensionManager {
  private extensions: Map<string, Extension> = new Map();
  private commands: Map<string, (...args: any[]) => any> = new Map();
  private disposables: Map<string, Disposable[]> = new Map();
  private storage: Map<string, Map<string, any>> = new Map();

  constructor(
    @inject(TYPES.TerminalService) private terminal: ITerminalService,
    @inject(TYPES.ChatService) private chatService: IChatService
  ) {}

  async loadExtension(extensionPath: string): Promise<void> {
    const manifestPath = path.join(extensionPath, 'package.json');
    const manifestContent = await fs.readFile(manifestPath, 'utf-8');
    const manifest: ExtensionManifest = JSON.parse(manifestContent);

    const extension: Extension = {
      id: manifest.id,
      name: manifest.name,
      version: manifest.version,
      description: manifest.description,
      author: manifest.author,
      enabled: true,
      path: extensionPath,
      manifest,
    };

    this.extensions.set(manifest.id, extension);

    if (extension.enabled) {
      await this.activateExtension(extension);
    }
  }

  async unloadExtension(id: string): Promise<void> {
    const extension = this.extensions.get(id);
    if (!extension) return;

    if (extension.instance?.deactivate) {
      await extension.instance.deactivate();
    }

    const disposables = this.disposables.get(id) || [];
    disposables.forEach(d => d.dispose());
    this.disposables.delete(id);

    this.extensions.delete(id);
  }

  getExtensions(): Extension[] {
    return Array.from(this.extensions.values());
  }

  enableExtension(id: string): void {
    const extension = this.extensions.get(id);
    if (extension && !extension.enabled) {
      extension.enabled = true;
      this.activateExtension(extension);
    }
  }

  disableExtension(id: string): void {
    const extension = this.extensions.get(id);
    if (extension && extension.enabled) {
      extension.enabled = false;
      if (extension.instance?.deactivate) {
        extension.instance.deactivate();
      }
    }
  }

  getExtensionApi(): ExtensionAPI {
    return this.createExtensionAPI();
  }

  private async activateExtension(extension: Extension): Promise<void> {
    const mainPath = path.join(extension.path, extension.manifest.main);
    const module = await import(mainPath);
    
    if (!module.activate) {
      throw new Error(`Extension ${extension.id} does not export an activate function`);
    }

    const context = this.createExtensionContext(extension);
    extension.instance = module;
    
    await module.activate(context);
    this.disposables.set(extension.id, context.subscriptions);
  }

  private createExtensionContext(extension: Extension): ExtensionContext {
    const globalStateKey = `global:${extension.id}`;
    const workspaceStateKey = `workspace:${extension.id}`;

    if (!this.storage.has(globalStateKey)) {
      this.storage.set(globalStateKey, new Map());
    }
    if (!this.storage.has(workspaceStateKey)) {
      this.storage.set(workspaceStateKey, new Map());
    }

    return {
      extensionPath: extension.path,
      globalState: this.createStorage(globalStateKey),
      workspaceState: this.createStorage(workspaceStateKey),
      subscriptions: [],
      api: this.createExtensionAPI(),
    };
  }

  private createStorage(key: string): ExtensionStorage {
    const storage = this.storage.get(key)!;
    
    return {
      get<T>(itemKey: string): T | undefined {
        return storage.get(itemKey);
      },
      async set<T>(itemKey: string, value: T): Promise<void> {
        storage.set(itemKey, value);
      },
      async delete(itemKey: string): Promise<void> {
        storage.delete(itemKey);
      },
      keys(): string[] {
        return Array.from(storage.keys());
      },
    };
  }

  private createExtensionAPI(): ExtensionAPI {
    return {
      commands: this.createCommandsAPI(),
      editor: this.createEditorAPI(),
      terminal: this.createTerminalAPI(),
      chat: this.createChatAPI(),
      window: this.createWindowAPI(),
    };
  }

  private createCommandsAPI(): CommandsAPI {
    return {
      registerCommand: (command: string, callback: (...args: any[]) => any): Disposable => {
        this.commands.set(command, callback);
        return {
          dispose: () => this.commands.delete(command),
        };
      },
      executeCommand: async (command: string, ...args: any[]): Promise<any> => {
        const callback = this.commands.get(command);
        if (!callback) {
          throw new Error(`Command ${command} not found`);
        }
        return callback(...args);
      },
      getCommands: (): string[] => {
        return Array.from(this.commands.keys());
      },
    };
  }

  private createEditorAPI(): EditorAPI {
    return {
      getActiveEditor: () => undefined,
      openFile: async (filePath: string) => {
        const content = await fs.readFile(filePath, 'utf-8');
        return {
          document: {
            uri: `file://${filePath}`,
            fileName: path.basename(filePath),
            languageId: this.detectLanguage(filePath),
            version: 1,
            getText: () => content,
            lineAt: (line: number) => {
              const lines = content.split('\n');
              return {
                lineNumber: line,
                text: lines[line] || '',
                range: {
                  start: { line, character: 0 },
                  end: { line, character: lines[line]?.length || 0 },
                },
              };
            },
            lineCount: content.split('\n').length,
          },
          selection: {
            start: { line: 0, character: 0 },
            end: { line: 0, character: 0 },
            active: { line: 0, character: 0 },
            anchor: { line: 0, character: 0 },
          },
          edit: async () => true,
        };
      },
      saveFile: async () => {},
      closeFile: async () => {},
    };
  }

  private createTerminalAPI(): TerminalAPI {
    const terminals = new Map<string, any>();
    
    return {
      createTerminal: (name: string) => {
        const terminal = {
          name,
          sendText: (text: string) => {
            this.terminal.execute(text);
          },
          show: () => {},
          hide: () => {},
          dispose: () => {
            terminals.delete(name);
          },
        };
        terminals.set(name, terminal);
        return terminal;
      },
      getActiveTerminal: () => undefined,
    };
  }

  private createChatAPI(): ChatAPI {
    return {
      sendMessage: async (message: string): Promise<string> => {
        const response = await this.chatService.sendMessage(message);
        return response.content;
      },
      registerTool: (name: string, callback: (args: any) => Promise<any>): Disposable => {
        this.chatService.registerTool({
          type: 'function',
          function: {
            name,
            description: `Extension tool: ${name}`,
            parameters: {},
          },
          execute: callback,
        });
        return { dispose: () => {} };
      },
    };
  }

  private createWindowAPI(): WindowAPI {
    return {
      showMessage: (message: string, type?: 'info' | 'warning' | 'error') => {
        console.log(`[${type || 'info'}] ${message}`);
      },
      showInputBox: async () => undefined,
      showQuickPick: async () => undefined,
    };
  }

  private detectLanguage(filePath: string): string {
    const ext = path.extname(filePath);
    const languageMap: Record<string, string> = {
      '.ts': 'typescript',
      '.tsx': 'typescriptreact',
      '.js': 'javascript',
      '.jsx': 'javascriptreact',
      '.py': 'python',
      '.java': 'java',
      '.cpp': 'cpp',
      '.c': 'c',
      '.cs': 'csharp',
      '.go': 'go',
      '.rs': 'rust',
    };
    return languageMap[ext] || 'plaintext';
  }
}