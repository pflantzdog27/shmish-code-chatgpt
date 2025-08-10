import { injectable } from 'inversify';

export interface KeyboardShortcut {
  key: string;
  ctrl?: boolean;
  cmd?: boolean;
  alt?: boolean;
  shift?: boolean;
  handler: () => void;
  description?: string;
  when?: string; // Context condition
}

@injectable()
export class KeyboardShortcutsService {
  private shortcuts: Map<string, KeyboardShortcut> = new Map();
  private isListening = false;

  constructor() {
    this.startListening();
  }

  registerShortcut(shortcut: KeyboardShortcut): void {
    const key = this.getShortcutKey(shortcut);
    this.shortcuts.set(key, shortcut);
  }

  unregisterShortcut(shortcut: KeyboardShortcut): void {
    const key = this.getShortcutKey(shortcut);
    this.shortcuts.delete(key);
  }

  startListening(): void {
    if (this.isListening) return;

    document.addEventListener('keydown', this.handleKeyDown);
    this.isListening = true;
  }

  stopListening(): void {
    if (!this.isListening) return;

    document.removeEventListener('keydown', this.handleKeyDown);
    this.isListening = false;
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    // Don't trigger shortcuts when typing in inputs
    if (this.isTyping(event.target as Element)) {
      return;
    }

    const shortcutKey = this.getEventKey(event);
    const shortcut = this.shortcuts.get(shortcutKey);

    if (shortcut) {
      event.preventDefault();
      event.stopPropagation();
      shortcut.handler();
    }
  };

  private getShortcutKey(shortcut: KeyboardShortcut): string {
    const parts: string[] = [];

    if (shortcut.ctrl) parts.push('ctrl');
    if (shortcut.cmd) parts.push('cmd');  
    if (shortcut.alt) parts.push('alt');
    if (shortcut.shift) parts.push('shift');
    
    parts.push(shortcut.key.toLowerCase());
    
    return parts.join('+');
  }

  private getEventKey(event: KeyboardEvent): string {
    const parts: string[] = [];

    if (event.ctrlKey) parts.push('ctrl');
    if (event.metaKey) parts.push('cmd');
    if (event.altKey) parts.push('alt');
    if (event.shiftKey) parts.push('shift');
    
    parts.push(event.key.toLowerCase());
    
    return parts.join('+');
  }

  private isTyping(target: Element | null): boolean {
    if (!target) return false;

    const tagName = target.tagName.toLowerCase();
    
    // Check for input elements
    if (['input', 'textarea', 'select'].includes(tagName)) {
      return true;
    }

    // Check for contenteditable
    if (target.getAttribute('contenteditable') === 'true') {
      return true;
    }

    // Check for code editors (Monaco, etc.)
    if (target.closest('.monaco-editor') || 
        target.closest('[data-editor]') ||
        target.closest('.cm-editor')) {
      return true;
    }

    return false;
  }

  getRegisteredShortcuts(): KeyboardShortcut[] {
    return Array.from(this.shortcuts.values());
  }

  formatShortcut(shortcut: KeyboardShortcut): string {
    const parts: string[] = [];

    if (shortcut.ctrl) parts.push('Ctrl');
    if (shortcut.cmd) parts.push(this.isMac() ? 'Cmd' : 'Ctrl');
    if (shortcut.alt) parts.push(this.isMac() ? 'Option' : 'Alt');
    if (shortcut.shift) parts.push('Shift');
    
    parts.push(this.formatKey(shortcut.key));
    
    return parts.join(' + ');
  }

  private formatKey(key: string): string {
    const keyMap: Record<string, string> = {
      ' ': 'Space',
      'Enter': 'Enter',
      'Escape': 'Esc',
      'ArrowUp': '↑',
      'ArrowDown': '↓',
      'ArrowLeft': '←',
      'ArrowRight': '→',
      'Backspace': '⌫',
      'Delete': 'Del',
      'Tab': 'Tab'
    };

    return keyMap[key] || key.toUpperCase();
  }

  private isMac(): boolean {
    return navigator.platform.toUpperCase().indexOf('MAC') >= 0;
  }

  // Predefined shortcut combinations
  static readonly COMMAND_PALETTE = { key: 'k', cmd: true, ctrl: true };
  static readonly SEARCH = { key: 'f', cmd: true, ctrl: true };
  static readonly NEW_FILE = { key: 'n', cmd: true, ctrl: true };
  static readonly SAVE = { key: 's', cmd: true, ctrl: true };
  static readonly TOGGLE_THEME = { key: 'd', cmd: true, ctrl: true };
  static readonly SETTINGS = { key: ',', cmd: true, ctrl: true };
}