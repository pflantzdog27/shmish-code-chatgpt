import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { ITerminalService } from './interfaces.js';
import { IGuardedTerminal, ExecuteOptions, ExecuteResult } from './interfaces.js';

@injectable()
export class GuardedTerminalService implements IGuardedTerminal {
  private readonly allowedCommands = [
    'npm',
    'pnpm',
    'yarn',
    'git',
    'pytest',
    'tsc',
    'node',
    'bun',
    'deno',
    'python',
    'python3',
    'pip',
    'pip3',
    'cargo',
    'rustc',
    'go',
    'java',
    'javac',
    'mvn',
    'gradle',
    'docker',
    'make',
    'cmake',
    'ls',
    'pwd',
    'cd',
    'mkdir',
    'rmdir',
    'cp',
    'mv',
    'cat',
    'echo',
    'which',
    'where'
  ];

  constructor(
    @inject(TYPES.TerminalService) private terminal: ITerminalService
  ) {}

  isCommandAllowed(command: string): boolean {
    const baseCommand = this.extractBaseCommand(command);
    return this.allowedCommands.includes(baseCommand.toLowerCase());
  }

  async executeGuarded(command: string, options?: ExecuteOptions): Promise<ExecuteResult> {
    if (!this.isCommandAllowed(command)) {
      throw new Error(`Command "${this.extractBaseCommand(command)}" is not allowed. Allowed commands: ${this.allowedCommands.join(', ')}`);
    }

    return this.terminal.execute(command, options);
  }

  getAllowedCommands(): string[] {
    return [...this.allowedCommands];
  }

  private extractBaseCommand(command: string): string {
    const trimmed = command.trim();
    const firstSpace = trimmed.indexOf(' ');
    return firstSpace === -1 ? trimmed : trimmed.substring(0, firstSpace);
  }
}