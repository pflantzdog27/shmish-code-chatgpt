export interface ITerminalService {
  execute(command: string, options?: ExecuteOptions): Promise<ExecuteResult>;
  spawn(command: string, args: string[], options?: SpawnOptions): TerminalProcess;
  createPty(options?: PtyOptions): IPtyTerminal;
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

export interface IPtyTerminal {
  id: string;
  pid: number;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
  onData(callback: (data: string) => void): void;
  onExit(callback: (code: number, signal?: number) => void): void;
}

export interface PtyOptions {
  name?: string;
  cols?: number;
  rows?: number;
  cwd?: string;
  env?: Record<string, string>;
  shell?: string;
}

export interface IGuardedTerminal {
  isCommandAllowed(command: string): boolean;
  executeGuarded(command: string, options?: ExecuteOptions): Promise<ExecuteResult>;
  getAllowedCommands(): string[];
}

// Terminal Sandbox Interfaces
export interface ITerminalSandboxService {
  executeCommand(command: string, options?: TerminalExecuteOptions): Promise<TerminalResult>;
  validatePath(targetPath: string): PathValidationResult;
  getWorkspaceBoundaries(): WorkspaceBoundaries;
  setWorkspaceBoundaries(boundaries: WorkspaceBoundaries): void;
  getExecutionLog(): ExecutionLogEntry[];
  terminalSecurityHealthCheck(): Promise<SecurityHealthCheck>;
}

export interface TerminalExecuteOptions {
  cwd?: string;
  timeout?: number;
  allowNetworkAccess?: boolean;
  allowSystemCommands?: boolean;
  dryRun?: boolean;
}

export interface TerminalResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  command: string;
  duration: number;
  warnings: string[];
}

export interface PathValidationResult {
  isAllowed: boolean;
  reason?: string;
  normalizedPath?: string;
  isOutsideWorkspace?: boolean;
}

export interface WorkspaceBoundaries {
  allowedPaths: string[];
  blockedPaths: string[];
  allowParentAccess: boolean;
  workspaceRoot: string;
}

export interface ExecutionLogEntry {
  command: string;
  timestamp: Date;
  result: 'success' | 'blocked' | 'failed';
  reason?: string;
}

export interface SecurityHealthCheck {
  status: 'secure' | 'warning' | 'danger';
  issues: string[];
  recommendations: string[];
}