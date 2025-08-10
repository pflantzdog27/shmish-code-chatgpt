import { ToolName } from './schema.js';

export interface SearchResult {
  filePath: string;
  line: number;
  column: number;
  snippet: string;
}

export interface PatchResult {
  success: boolean;
  hunks: Array<{
    oldStart: number;
    oldLines: number;
    newStart: number;
    newLines: number;
    summary: string;
  }>;
  error?: string;
}

export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  command: string;
  cwd: string;
}

export interface GitStatus {
  branch: string;
  staged: string[];
  unstaged: string[];
  untracked: string[];
}

export interface ToolCallRequest {
  toolName: ToolName;
  parameters: Record<string, any>;
}

export interface ToolCallResult {
  success: boolean;
  data?: any;
  error?: string;
}

export interface ToolSchema {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
}

export interface ToolResult {
  success: boolean;
  data?: any;
  error?: string;
  message?: string;
}

export interface IToolsService {
  searchCode(query: string): Promise<SearchResult[]>;
  applyPatch(filePath: string, diff: string): Promise<PatchResult>;
  createFile(path: string, content: string): Promise<boolean>;
  runCommand(cmd: string, cwd?: string): Promise<CommandResult>;
  gitStatus(): Promise<GitStatus>;
  gitCommit(message: string): Promise<boolean>;
  gitBranch(name?: string): Promise<string>;
  gitDiff(path?: string): Promise<string>;
  openFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<boolean>;
  validateTool(toolName: string, parameters: any): boolean;
  executeTool(request: ToolCallRequest): Promise<ToolCallResult>;
}