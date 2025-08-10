import { injectable } from 'inversify';
import { exec, spawn, ChildProcess } from 'child_process';
import { promisify } from 'util';
import * as os from 'os';
import { ITerminalService, ExecuteOptions, ExecuteResult, SpawnOptions, TerminalProcess, PtyOptions, IPtyTerminal } from './interfaces.js';
import { PtyTerminal } from './pty-terminal.js';

const execAsync = promisify(exec);

@injectable()
export class TerminalService implements ITerminalService {
  private workingDirectory: string = process.cwd();
  private activeProcesses: Map<string, ChildProcess> = new Map();

  async execute(command: string, options?: ExecuteOptions): Promise<ExecuteResult> {
    const execOptions = {
      cwd: options?.cwd || this.workingDirectory,
      env: { ...process.env, ...options?.env },
      timeout: options?.timeout || 30000,
      shell: options?.shell || this.getShell(),
    };

    try {
      const { stdout, stderr } = await execAsync(command, execOptions);
      return { stdout, stderr, exitCode: 0 };
    } catch (error: any) {
      return {
        stdout: error.stdout || '',
        stderr: error.stderr || error.message,
        exitCode: error.code || 1,
        signal: error.signal,
      };
    }
  }

  spawn(command: string, args: string[], options?: SpawnOptions): TerminalProcess {
    const spawnOptions = {
      cwd: options?.cwd || this.workingDirectory,
      env: { ...process.env, ...options?.env },
      shell: options?.shell || this.getShell(),
    };

    const child = spawn(command, args, spawnOptions);
    const processId = this.generateProcessId();
    this.activeProcesses.set(processId, child);

    const terminalProcess: TerminalProcess = {
      id: processId,
      
      kill: () => {
        child.kill();
        this.activeProcesses.delete(processId);
      },
      
      write: (data: string) => {
        child.stdin?.write(data);
      },
      
      onData: (callback: (data: string) => void) => {
        child.stdout?.on('data', (data) => callback(data.toString()));
      },
      
      onError: (callback: (error: string) => void) => {
        child.stderr?.on('data', (data) => callback(data.toString()));
        child.on('error', (error) => callback(error.message));
      },
      
      onExit: (callback: (code: number) => void) => {
        child.on('exit', (code) => {
          callback(code || 0);
          this.activeProcesses.delete(processId);
        });
      },
    };

    if (options?.onData) {
      terminalProcess.onData(options.onData);
    }
    
    if (options?.onError) {
      terminalProcess.onError(options.onError);
    }
    
    if (options?.onExit) {
      terminalProcess.onExit(options.onExit);
    }

    return terminalProcess;
  }

  getShell(): string {
    if (os.platform() === 'win32') {
      return process.env.COMSPEC || 'cmd.exe';
    }
    return process.env.SHELL || '/bin/sh';
  }

  setWorkingDirectory(path: string): void {
    this.workingDirectory = path;
  }

  getWorkingDirectory(): string {
    return this.workingDirectory;
  }

  createPty(options?: PtyOptions): IPtyTerminal {
    return new PtyTerminal({
      ...options,
      cwd: options?.cwd || this.workingDirectory
    });
  }

  private generateProcessId(): string {
    return `proc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}