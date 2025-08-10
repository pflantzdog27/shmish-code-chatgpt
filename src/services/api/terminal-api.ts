import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { ITerminalService, IGuardedTerminal, IPtyTerminal, PtyOptions } from '../terminal/interfaces.js';

export interface ITerminalApi {
  executeCommand(command: string, options?: { cwd?: string; timeout?: number }): Promise<{ stdout: string; stderr: string; exitCode: number }>;
  executeGuardedCommand(command: string, options?: { cwd?: string; timeout?: number }): Promise<{ stdout: string; stderr: string; exitCode: number }>;
  createTerminal(options?: PtyOptions): { terminalId: string; pid: number };
  writeToTerminal(terminalId: string, data: string): void;
  getTerminalOutput(terminalId: string): string[];
  resizeTerminal(terminalId: string, cols: number, rows: number): void;
  killTerminal(terminalId: string): void;
  listAllowedCommands(): string[];
}

@injectable()
export class TerminalApiService implements ITerminalApi {
  private terminals: Map<string, IPtyTerminal> = new Map();
  private terminalOutputs: Map<string, string[]> = new Map();

  constructor(
    @inject(TYPES.TerminalService) private terminalService: ITerminalService,
    @inject(TYPES.GuardedTerminal) private guardedTerminal: IGuardedTerminal
  ) {}

  async executeCommand(command: string, options?: { cwd?: string; timeout?: number }): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    const result = await this.terminalService.execute(command, {
      cwd: options?.cwd,
      timeout: options?.timeout || 30000
    });
    
    return {
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode
    };
  }

  async executeGuardedCommand(command: string, options?: { cwd?: string; timeout?: number }): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    const result = await this.guardedTerminal.executeGuarded(command, {
      cwd: options?.cwd,
      timeout: options?.timeout || 30000
    });
    
    return {
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode
    };
  }

  createTerminal(options?: PtyOptions): { terminalId: string; pid: number } {
    const terminal = this.terminalService.createPty(options);
    this.terminals.set(terminal.id, terminal);
    this.terminalOutputs.set(terminal.id, []);

    terminal.onData((data: string) => {
      const output = this.terminalOutputs.get(terminal.id) || [];
      output.push(data);
      this.terminalOutputs.set(terminal.id, output);
    });

    terminal.onExit(() => {
      this.terminals.delete(terminal.id);
      setTimeout(() => {
        this.terminalOutputs.delete(terminal.id);
      }, 5000); // Keep output for 5 seconds after terminal exits
    });

    return {
      terminalId: terminal.id,
      pid: terminal.pid
    };
  }

  writeToTerminal(terminalId: string, data: string): void {
    const terminal = this.terminals.get(terminalId);
    if (!terminal) {
      throw new Error(`Terminal with ID ${terminalId} not found`);
    }
    terminal.write(data);
  }

  getTerminalOutput(terminalId: string): string[] {
    return this.terminalOutputs.get(terminalId) || [];
  }

  resizeTerminal(terminalId: string, cols: number, rows: number): void {
    const terminal = this.terminals.get(terminalId);
    if (!terminal) {
      throw new Error(`Terminal with ID ${terminalId} not found`);
    }
    terminal.resize(cols, rows);
  }

  killTerminal(terminalId: string): void {
    const terminal = this.terminals.get(terminalId);
    if (!terminal) {
      throw new Error(`Terminal with ID ${terminalId} not found`);
    }
    terminal.kill();
    this.terminals.delete(terminalId);
    this.terminalOutputs.delete(terminalId);
  }

  listAllowedCommands(): string[] {
    return this.guardedTerminal.getAllowedCommands();
  }
}