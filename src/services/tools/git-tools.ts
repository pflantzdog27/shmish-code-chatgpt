import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IGitApi } from '../api/git-api.js';
import { ToolSchema, ToolResult } from './interfaces.js';

@injectable()
export class GitTools {
  constructor(
    @inject(TYPES.GitApi) private gitApi: IGitApi
  ) {}

  getToolSchemas(): ToolSchema[] {
    return [
      {
        name: 'git_status',
        description: 'Get the current git repository status',
        parameters: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'git_stage_files',
        description: 'Stage files for commit',
        parameters: {
          type: 'object',
          properties: {
            files: {
              type: 'array',
              items: { type: 'string' },
              description: 'Array of file paths to stage'
            }
          },
          required: ['files']
        }
      },
      {
        name: 'git_unstage_files',
        description: 'Unstage files from commit',
        parameters: {
          type: 'object',
          properties: {
            files: {
              type: 'array',
              items: { type: 'string' },
              description: 'Array of file paths to unstage'
            }
          },
          required: ['files']
        }
      },
      {
        name: 'git_commit',
        description: 'Commit staged changes with a message',
        parameters: {
          type: 'object',
          properties: {
            message: {
              type: 'string',
              description: 'Commit message'
            }
          },
          required: ['message']
        }
      },
      {
        name: 'git_create_branch',
        description: 'Create a new branch',
        parameters: {
          type: 'object',
          properties: {
            branchName: {
              type: 'string',
              description: 'Name of the new branch'
            },
            switchTo: {
              type: 'boolean',
              description: 'Whether to switch to the new branch (default: true)'
            }
          },
          required: ['branchName']
        }
      },
      {
        name: 'git_switch_branch',
        description: 'Switch to an existing branch',
        parameters: {
          type: 'object',
          properties: {
            branchName: {
              type: 'string',
              description: 'Name of the branch to switch to'
            }
          },
          required: ['branchName']
        }
      },
      {
        name: 'git_list_branches',
        description: 'List all branches in the repository',
        parameters: {
          type: 'object',
          properties: {}
        }
      },
      {
        name: 'git_get_diff',
        description: 'Get diff of changes',
        parameters: {
          type: 'object',
          properties: {
            staged: {
              type: 'boolean',
              description: 'Show staged changes (default: false)'
            }
          }
        }
      },
      {
        name: 'git_get_history',
        description: 'Get commit history',
        parameters: {
          type: 'object',
          properties: {
            limit: {
              type: 'number',
              description: 'Number of commits to retrieve (default: 10)'
            }
          }
        }
      },
      {
        name: 'git_push',
        description: 'Push changes to remote repository',
        parameters: {
          type: 'object',
          properties: {
            remote: {
              type: 'string',
              description: 'Remote name (default: origin)'
            },
            branch: {
              type: 'string',
              description: 'Branch to push (default: current branch)'
            }
          }
        }
      },
      {
        name: 'git_pull',
        description: 'Pull changes from remote repository',
        parameters: {
          type: 'object',
          properties: {
            remote: {
              type: 'string',
              description: 'Remote name (default: origin)'
            },
            branch: {
              type: 'string',
              description: 'Branch to pull (default: current branch)'
            }
          }
        }
      },
      {
        name: 'git_stash',
        description: 'Stash current changes',
        parameters: {
          type: 'object',
          properties: {
            message: {
              type: 'string',
              description: 'Optional stash message'
            }
          }
        }
      },
      {
        name: 'git_stash_pop',
        description: 'Apply and remove the most recent stash',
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
        case 'git_status':
          const status = await this.gitApi.getStatus();
          return {
            success: true,
            data: status,
            message: `Repository status on branch ${status.branch}`
          };

        case 'git_stage_files':
          await this.gitApi.stageFiles(parameters.files);
          return {
            success: true,
            data: null,
            message: `Staged ${parameters.files.length} files`
          };

        case 'git_unstage_files':
          await this.gitApi.unstageFiles(parameters.files);
          return {
            success: true,
            data: null,
            message: `Unstaged ${parameters.files.length} files`
          };

        case 'git_commit':
          const commitHash = await this.gitApi.commitChanges(parameters.message);
          return {
            success: true,
            data: { commitHash },
            message: `Committed changes with hash ${commitHash}`
          };

        case 'git_create_branch':
          await this.gitApi.createBranch(parameters.branchName, parameters.switchTo !== false);
          return {
            success: true,
            data: null,
            message: `Created branch ${parameters.branchName}${parameters.switchTo !== false ? ' and switched to it' : ''}`
          };

        case 'git_switch_branch':
          await this.gitApi.switchBranch(parameters.branchName);
          return {
            success: true,
            data: null,
            message: `Switched to branch ${parameters.branchName}`
          };

        case 'git_list_branches':
          const branches = await this.gitApi.getBranches();
          return {
            success: true,
            data: { branches },
            message: `Found ${branches.length} branches`
          };

        case 'git_get_diff':
          const diff = await this.gitApi.getDiff(parameters.staged);
          return {
            success: true,
            data: { diff },
            message: `Retrieved ${parameters.staged ? 'staged' : 'unstaged'} diff`
          };

        case 'git_get_history':
          const commits = await this.gitApi.getCommitHistory(parameters.limit);
          return {
            success: true,
            data: { commits },
            message: `Retrieved ${commits.length} commits`
          };

        case 'git_push':
          await this.gitApi.push(parameters.remote, parameters.branch);
          return {
            success: true,
            data: null,
            message: `Pushed to ${parameters.remote || 'origin'}/${parameters.branch || 'current branch'}`
          };

        case 'git_pull':
          await this.gitApi.pull(parameters.remote, parameters.branch);
          return {
            success: true,
            data: null,
            message: `Pulled from ${parameters.remote || 'origin'}/${parameters.branch || 'current branch'}`
          };

        case 'git_stash':
          await this.gitApi.stash(parameters.message);
          return {
            success: true,
            data: null,
            message: `Stashed changes${parameters.message ? ` with message: ${parameters.message}` : ''}`
          };

        case 'git_stash_pop':
          await this.gitApi.stashPop();
          return {
            success: true,
            data: null,
            message: 'Applied and removed most recent stash'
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