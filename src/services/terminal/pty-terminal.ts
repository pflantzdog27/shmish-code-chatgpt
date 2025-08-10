import { injectable } from 'inversify';
import * as pty from 'node-pty';
import * as os from 'os';
import { IPtyTerminal, PtyOptions } from './interfaces.js';

@injectable()
export class PtyTerminal implements IPtyTerminal {
  public readonly id: string;
  public readonly pid: number;
  private ptyProcess: pty.IPty;
  private dataCallbacks: Array<(data: string) => void> = [];
  private exitCallbacks: Array<(code: number, signal?: number) => void> = [];

  constructor(options?: PtyOptions) {
    this.id = this.generateId();
    
    const shell = options?.shell || this.getDefaultShell();
    const cwd = options?.cwd || process.cwd();
    const env = { ...process.env, ...options?.env };
    
    this.ptyProcess = pty.spawn(shell, [], {
      name: options?.name || 'xterm-color',
      cols: options?.cols || 80,
      rows: options?.rows || 24,
      cwd,
      env
    });

    this.pid = this.ptyProcess.pid;
    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    this.ptyProcess.onData((data: string) => {
      this.dataCallbacks.forEach(callback => callback(data));
    });

    this.ptyProcess.onExit(({ exitCode, signal }) => {
      this.exitCallbacks.forEach(callback => callback(exitCode, signal));
    });
  }

  write(data: string): void {
    this.ptyProcess.write(data);
  }

  resize(cols: number, rows: number): void {
    this.ptyProcess.resize(cols, rows);
  }

  kill(): void {
    this.ptyProcess.kill();
  }

  onData(callback: (data: string) => void): void {
    this.dataCallbacks.push(callback);
  }

  onExit(callback: (code: number, signal?: number) => void): void {
    this.exitCallbacks.push(callback);
  }

  private getDefaultShell(): string {
    if (os.platform() === 'win32') {
      return process.env.COMSPEC || 'cmd.exe';
    }
    return process.env.SHELL || '/bin/bash';
  }

  private generateId(): string {
    return `pty_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}