import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { ITerminalApi } from '../api/terminal-api.js';
import { ToolSchema, ToolResult } from './interfaces.js';

@injectable()
export class TerminalTools {
  constructor(
    @inject(TYPES.TerminalApi) private terminalApi: ITerminalApi
  ) {}

  getToolSchemas(): ToolSchema[] {
    return [
      {
        name: 'execute_command',
        description: 'Execute a shell command and return the output',
        parameters: {
          type: 'object',
          properties: {
            command: {
              type: 'string',
              description: 'The shell command to execute'
            },
            cwd: {
              type: 'string',
              description: 'Working directory for the command'
            },
            timeout: {
              type: 'number',
              description: 'Timeout in milliseconds (default: 30000)'
            }
          },
          required: ['command']
        }
      },
      {
        name: 'execute_guarded_command',
        description: 'Execute a guarded shell command (only allowed commands)',
        parameters: {
          type: 'object',
          properties: {
            command: {
              type: 'string',
              description: 'The shell command to execute (must be in allowlist)'
            },
            cwd: {
              type: 'string',
              description: 'Working directory for the command'
            },
            timeout: {
              type: 'number',
              description: 'Timeout in milliseconds (default: 30000)'
            }
          },
          required: ['command']
        }
      },
      {
        name: 'create_terminal',
        description: 'Create a new PTY terminal session',
        parameters: {
          type: 'object',
          properties: {
            cols: {
              type: 'number',
              description: 'Terminal width in columns (default: 80)'
            },
            rows: {
              type: 'number',
              description: 'Terminal height in rows (default: 24)'
            },
            cwd: {
              type: 'string',
              description: 'Working directory for the terminal'
            },
            shell: {
              type: 'string',
              description: 'Shell to use (default: system shell)'
            }
          }
        }
      },
      {
        name: 'write_to_terminal',
        description: 'Write data to an existing terminal session',
        parameters: {
          type: 'object',
          properties: {
            terminalId: {
              type: 'string',
              description: 'Terminal ID from create_terminal'
            },
            data: {
              type: 'string',
              description: 'Data to write to terminal'
            }
          },
          required: ['terminalId', 'data']
        }
      },
      {
        name: 'get_terminal_output',
        description: 'Get output from a terminal session',
        parameters: {
          type: 'object',
          properties: {
            terminalId: {
              type: 'string',
              description: 'Terminal ID from create_terminal'
            }
          },
          required: ['terminalId']
        }
      },
      {
        name: 'kill_terminal',
        description: 'Terminate a terminal session',
        parameters: {
          type: 'object',
          properties: {
            terminalId: {
              type: 'string',
              description: 'Terminal ID from create_terminal'
            }
          },
          required: ['terminalId']
        }
      },
      {
        name: 'list_allowed_commands',
        description: 'List all commands allowed by the guarded terminal',
        parameters: {
          type: 'object',
          properties: {}
        }
      }
    ];
  }

  async executeTool(toolName: string, parameters: any): Promise<ToolResult> {
    try {
      switch (toolName) {
        case 'execute_command':
          const result = await this.terminalApi.executeCommand(
            parameters.command,
            { cwd: parameters.cwd, timeout: parameters.timeout }
          );
          return {
            success: true,
            data: result,
            message: `Command executed with exit code ${result.exitCode}`
          };

        case 'execute_guarded_command':
          const guardedResult = await this.terminalApi.executeGuardedCommand(
            parameters.command,
            { cwd: parameters.cwd, timeout: parameters.timeout }
          );
          return {
            success: true,
            data: guardedResult,
            message: `Guarded command executed with exit code ${guardedResult.exitCode}`
          };

        case 'create_terminal':
          const terminal = this.terminalApi.createTerminal({
            cols: parameters.cols,
            rows: parameters.rows,
            cwd: parameters.cwd,
            shell: parameters.shell
          });
          return {
            success: true,
            data: terminal,
            message: `Terminal created with ID ${terminal.terminalId}`
          };

        case 'write_to_terminal':
          this.terminalApi.writeToTerminal(parameters.terminalId, parameters.data);
          return {
            success: true,
            data: null,
            message: `Data written to terminal ${parameters.terminalId}`
          };

        case 'get_terminal_output':
          const output = this.terminalApi.getTerminalOutput(parameters.terminalId);
          return {
            success: true,
            data: { output: output.join('') },
            message: `Retrieved ${output.length} output chunks from terminal`
          };

        case 'kill_terminal':
          this.terminalApi.killTerminal(parameters.terminalId);
          return {
            success: true,
            data: null,
            message: `Terminal ${parameters.terminalId} terminated`
          };

        case 'list_allowed_commands':
          const allowedCommands = this.terminalApi.listAllowedCommands();
          return {
            success: true,
            data: { commands: allowedCommands },
            message: `Found ${allowedCommands.length} allowed commands`
          };

        default:
          return {
            success: false,
            error: `Unknown tool: ${toolName}`
          };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}