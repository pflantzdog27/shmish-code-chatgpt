export interface ToolSchema {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
    additionalProperties?: boolean;
  };
}

export const toolSchemas: Record<string, ToolSchema> = {
  search_code: {
    name: 'search_code',
    description: 'Search for code patterns in the repository and return file paths and spans',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query for finding code patterns'
        }
      },
      required: ['query'],
      additionalProperties: false
    }
  },

  apply_patch: {
    name: 'apply_patch',
    description: 'Apply a diff patch to a file and return a summary of changes',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Path to the file to patch'
        },
        diff: {
          type: 'string',
          description: 'Unified diff format patch to apply'
        }
      },
      required: ['filePath', 'diff'],
      additionalProperties: false
    }
  },

  create_file: {
    name: 'create_file',
    description: 'Create a new file with specified content',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Path where the file should be created'
        },
        content: {
          type: 'string',
          description: 'Content to write to the file'
        }
      },
      required: ['path', 'content'],
      additionalProperties: false
    }
  },

  run_cmd: {
    name: 'run_cmd',
    description: 'Execute a terminal command (guarded with allowlist)',
    parameters: {
      type: 'object',
      properties: {
        cmd: {
          type: 'string',
          description: 'Command to execute'
        },
        cwd: {
          type: 'string',
          description: 'Working directory for command execution'
        }
      },
      required: ['cmd'],
      additionalProperties: false
    }
  },

  git_status: {
    name: 'git_status',
    description: 'Get git repository status',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },

  git_commit: {
    name: 'git_commit',
    description: 'Create a git commit with specified message',
    parameters: {
      type: 'object',
      properties: {
        message: {
          type: 'string',
          description: 'Commit message'
        }
      },
      required: ['message'],
      additionalProperties: false
    }
  },

  git_branch: {
    name: 'git_branch',
    description: 'Create or switch to a git branch',
    parameters: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Branch name to create or switch to'
        }
      },
      additionalProperties: false
    }
  },

  git_diff: {
    name: 'git_diff',
    description: 'Show git diff for specified path or entire repository',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Optional path to show diff for specific file'
        }
      },
      additionalProperties: false
    }
  },

  open_file: {
    name: 'open_file',
    description: 'Open and read a file',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Path to the file to open'
        }
      },
      required: ['path'],
      additionalProperties: false
    }
  },

  write_file: {
    name: 'write_file',
    description: 'Write content to a file',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Path to the file to write'
        },
        content: {
          type: 'string',
          description: 'Content to write to the file'
        }
      },
      required: ['path', 'content'],
      additionalProperties: false
    }
  }
};

export type ToolName = keyof typeof toolSchemas;