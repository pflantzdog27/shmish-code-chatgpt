import { injectable, inject } from 'inversify';
import { promises as fs } from 'fs';
import { exec } from 'child_process';
import { promisify } from 'util';
import { TYPES } from '../../core/types.js';
import { IGitService } from '../git/interfaces.js';
import { IIndexingService } from '../indexing/interfaces.js';
import { IDiffService } from '../diff/interfaces.js';
import {
  IToolsService,
  SearchResult,
  PatchResult,
  CommandResult,
  GitStatus,
  ToolCallRequest,
  ToolCallResult
} from './interfaces.js';
import { toolSchemas, ToolName } from './schema.js';

const execAsync = promisify(exec);

const ALLOWED_COMMANDS = [
  'git',
  'ls',
  'cat',
  'grep',
  'find',
  'npm',
  'yarn',
  'node',
  'tsc',
  'eslint'
];

@injectable()
export class ToolsService implements IToolsService {
  constructor(
    @inject(TYPES.GitService) private gitService: IGitService,
    @inject(TYPES.IndexingService) private indexingService: IIndexingService,
    @inject(TYPES.DiffService) private diffService: IDiffService
  ) {}

  async searchCode(query: string): Promise<SearchResult[]> {
    try {
      const results = await this.indexingService.search(query);
      return results.map(result => ({
        filePath: result.path,
        line: 1, // Default line number since interface doesn't include it
        column: 1,
        snippet: result.snippet
      }));
    } catch (error) {
      console.error('Search failed:', error);
      return [];
    }
  }

  async applyPatch(filePath: string, diff: string): Promise<PatchResult> {
    try {
      const originalContent = await fs.readFile(filePath, 'utf8');
      const patchedContent = this.diffService.applyPatch(originalContent, diff);
      await fs.writeFile(filePath, patchedContent);
      return {
        success: true,
        hunks: [{
          oldStart: 1,
          oldLines: 0,
          newStart: 1,
          newLines: 0,
          summary: 'Patch applied successfully'
        }]
      };
    } catch (error) {
      return {
        success: false,
        hunks: [],
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  async createFile(path: string, content: string): Promise<boolean> {
    try {
      const dir = path.substring(0, path.lastIndexOf('/'));
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path, content, 'utf8');
      return true;
    } catch (error) {
      console.error('Failed to create file:', error);
      return false;
    }
  }

  async runCommand(cmd: string, cwd?: string): Promise<CommandResult> {
    const commandName = cmd.split(' ')[0];
    
    if (!ALLOWED_COMMANDS.includes(commandName)) {
      return {
        stdout: '',
        stderr: `Command '${commandName}' is not allowed`,
        exitCode: 1,
        command: cmd,
        cwd: cwd || process.cwd()
      };
    }

    try {
      const { stdout, stderr } = await execAsync(cmd, { 
        cwd: cwd || process.cwd(),
        timeout: 30000
      });
      
      return {
        stdout,
        stderr,
        exitCode: 0,
        command: cmd,
        cwd: cwd || process.cwd()
      };
    } catch (error: any) {
      return {
        stdout: error.stdout || '',
        stderr: error.stderr || error.message,
        exitCode: error.code || 1,
        command: cmd,
        cwd: cwd || process.cwd()
      };
    }
  }

  async gitStatus(): Promise<GitStatus> {
    const status = await this.gitService.status();
    return {
      branch: status.branch,
      staged: status.staged.map(f => f.path),
      unstaged: status.modified.map(f => f.path),
      untracked: status.untracked.map(f => f.path)
    };
  }

  async gitCommit(message: string): Promise<boolean> {
    try {
      await this.gitService.commit(message);
      return true;
    } catch (error) {
      console.error('Git commit failed:', error);
      return false;
    }
  }

  async gitBranch(name?: string): Promise<string> {
    if (name) {
      await this.gitService.checkout(name, true);
      return name;
    }
    
    return await this.gitService.getCurrentBranch();
  }

  async gitDiff(_path?: string): Promise<string> {
    // Note: The existing interface doesn't support path-specific diffs
    // This would need to be enhanced in the GitService
    return await this.gitService.getDiff(false);
  }

  async openFile(path: string): Promise<string> {
    try {
      const content = await fs.readFile(path, 'utf8');
      return content;
    } catch (error) {
      throw new Error(`Failed to open file: ${error}`);
    }
  }

  async writeFile(path: string, content: string): Promise<boolean> {
    try {
      const dir = path.substring(0, path.lastIndexOf('/'));
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path, content, 'utf8');
      return true;
    } catch (error) {
      console.error('Failed to write file:', error);
      return false;
    }
  }

  validateTool(toolName: string, parameters: any): boolean {
    const schema = toolSchemas[toolName as ToolName];
    if (!schema) {
      return false;
    }

    const required = schema.parameters.required || [];
    
    for (const param of required) {
      if (!(param in parameters)) {
        return false;
      }
    }

    for (const [key, value] of Object.entries(parameters)) {
      const paramSchema = schema.parameters.properties[key];
      if (!paramSchema) {
        if (!schema.parameters.additionalProperties) {
          return false;
        }
        continue;
      }

      if (paramSchema.type === 'string' && typeof value !== 'string') {
        return false;
      }
      if (paramSchema.type === 'number' && typeof value !== 'number') {
        return false;
      }
      if (paramSchema.type === 'boolean' && typeof value !== 'boolean') {
        return false;
      }
    }

    return true;
  }

  async executeTool(request: ToolCallRequest): Promise<ToolCallResult> {
    if (!this.validateTool(request.toolName, request.parameters)) {
      return {
        success: false,
        error: `Invalid parameters for tool ${request.toolName}`
      };
    }

    try {
      let data: any;

      switch (request.toolName) {
        case 'search_code':
          data = await this.searchCode(request.parameters.query);
          break;
        
        case 'apply_patch':
          data = await this.applyPatch(request.parameters.filePath, request.parameters.diff);
          break;
        
        case 'create_file':
          data = await this.createFile(request.parameters.path, request.parameters.content);
          break;
        
        case 'run_cmd':
          data = await this.runCommand(request.parameters.cmd, request.parameters.cwd);
          break;
        
        case 'git_status':
          data = await this.gitStatus();
          break;
        
        case 'git_commit':
          data = await this.gitCommit(request.parameters.message);
          break;
        
        case 'git_branch':
          data = await this.gitBranch(request.parameters.name);
          break;
        
        case 'git_diff':
          data = await this.gitDiff(request.parameters.path);
          break;
        
        case 'open_file':
          data = await this.openFile(request.parameters.path);
          break;
        
        case 'write_file':
          data = await this.writeFile(request.parameters.path, request.parameters.content);
          break;
        
        default:
          return {
            success: false,
            error: `Unknown tool: ${request.toolName}`
          };
      }

      return { success: true, data };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}