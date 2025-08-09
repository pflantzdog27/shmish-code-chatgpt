export interface ITerminalService {
  execute(command: string, options?: ExecuteOptions): Promise<ExecuteResult>;
  spawn(command: string, args: string[], options?: SpawnOptions): TerminalProcess;
  getShell(): string;
  setWorkingDirectory(path: string): void;
  getWorkingDirectory(): string;
}

export interface ExecuteOptions {
  cwd?: string;
  env?: Record<string, string>;
  timeout?: number;
  shell?: string;
}

export interface ExecuteResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  signal?: string;
}

export interface SpawnOptions extends ExecuteOptions {
  onData?: (data: string) => void;
  onError?: (error: string) => void;
  onExit?: (code: number) => void;
}

export interface TerminalProcess {
  id: string;
  kill(): void;
  write(data: string): void;
  onData(callback: (data: string) => void): void;
  onError(callback: (error: string) => void): void;
  onExit(callback: (code: number) => void): void;
}