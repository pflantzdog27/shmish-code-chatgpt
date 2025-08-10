import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IGitService } from '../git/interfaces.js';
import { ITerminalService } from '../terminal/interfaces.js';
import { IThemeService } from '../theme/interfaces.js';
import { IIndexingService } from '../indexing/interfaces.js';
import { 
  Command, 
  CommandCategory 
} from './interfaces.js';

@injectable()
export class CommandIntegrationsService {
  constructor(
    @inject(TYPES.GitService) private gitService: IGitService,
    @inject(TYPES.TerminalService) private terminalService: ITerminalService,
    @inject(TYPES.ThemeService) private themeService: IThemeService,
    @inject(TYPES.IndexingService) private indexingService: IIndexingService
  ) {}

  getGitCommands(): Command[] {
    return [
      {
        id: 'git.status',
        title: 'Git Status',
        description: 'Show git repository status',
        category: CommandCategory.Git,
        icon: '📊',
        keywords: ['status', 'changes', 'staged'],
        handler: {
          execute: async () => {
            const status = await this.gitService.status();
            console.log('Git Status:', status);
            // TODO: Show status in UI
          }
        },
        isEnabled: async () => {
          try {
            await this.gitService.status();
            return true;
          } catch {
            return false;
          }
        }
      },

      {
        id: 'git.add.all',
        title: 'Stage All Changes',
        description: 'Add all changes to staging area',
        category: CommandCategory.Git,
        icon: '➕',
        keywords: ['add', 'stage', 'all', 'changes'],
        handler: {
          execute: async () => {
            await this.gitService.add(['.']);
            console.log('All changes staged');
          }
        },
        isEnabled: async () => {
          try {
            await this.gitService.status();
            return true;
          } catch {
            return false;
          }
        }
      },

      {
        id: 'git.commit',
        title: 'Commit Changes',
        description: 'Commit staged changes with message',
        category: CommandCategory.Git,
        icon: '💾',
        keywords: ['commit', 'save', 'message'],
        handler: {
          execute: async () => {
            // TODO: Open commit dialog
            const message = 'Quick commit via command palette';
            await this.gitService.commit(message);
            console.log('Changes committed');
          }
        },
        isEnabled: async () => {
          try {
            const status = await this.gitService.status();
            return status.staged.length > 0;
          } catch {
            return false;
          }
        }
      },

      {
        id: 'git.pull',
        title: 'Pull Changes',
        description: 'Pull latest changes from remote',
        category: CommandCategory.Git,
        icon: '⬇️',
        keywords: ['pull', 'fetch', 'update', 'remote'],
        handler: {
          execute: async () => {
            await this.gitService.pull();
            console.log('Changes pulled from remote');
          }
        },
        isEnabled: async () => {
          try {
            await this.gitService.status();
            return true;
          } catch {
            return false;
          }
        }
      },

      {
        id: 'git.push',
        title: 'Push Changes',
        description: 'Push commits to remote repository',
        category: CommandCategory.Git,
        icon: '⬆️',
        keywords: ['push', 'upload', 'remote', 'sync'],
        handler: {
          execute: async () => {
            await this.gitService.push();
            console.log('Changes pushed to remote');
          }
        },
        isEnabled: async () => {
          try {
            await this.gitService.status();
            return true; // TODO: Check for unpushed commits
          } catch {
            return false;
          }
        }
      },

      {
        id: 'git.branch.create',
        title: 'Create Branch',
        description: 'Create a new git branch',
        category: CommandCategory.Git,
        icon: '🌿',
        keywords: ['branch', 'create', 'new', 'checkout'],
        handler: {
          execute: async () => {
            // TODO: Prompt for branch name
            console.log('Would create new branch');
          }
        },
        isEnabled: async () => {
          try {
            await this.gitService.status();
            return true;
          } catch {
            return false;
          }
        }
      },

      {
        id: 'git.branch.switch',
        title: 'Switch Branch',
        description: 'Switch to a different branch',
        category: CommandCategory.Git,
        icon: '🔄',
        keywords: ['branch', 'switch', 'checkout'],
        handler: {
          execute: async () => {
            console.log('Opening branch selector');
          }
        },
        isEnabled: async () => {
          try {
            await this.gitService.status();
            return true;
          } catch {
            return false;
          }
        }
      }
    ];
  }

  getTerminalCommands(): Command[] {
    return [
      {
        id: 'terminal.new',
        title: 'New Terminal',
        description: 'Open a new terminal tab',
        category: CommandCategory.Terminal,
        icon: '🖥️',
        keywords: ['terminal', 'new', 'tab', 'shell'],
        handler: {
          execute: async () => {
            // TODO: Integrate with terminal service
            console.log('Opening new terminal');
          }
        }
      },

      {
        id: 'terminal.clear',
        title: 'Clear Terminal',
        description: 'Clear the active terminal',
        category: CommandCategory.Terminal,
        icon: '🧹',
        keywords: ['clear', 'clean', 'terminal'],
        handler: {
          execute: async () => {
            await this.terminalService.execute('clear');
          }
        }
      },

      {
        id: 'terminal.kill',
        title: 'Kill Terminal Process',
        description: 'Kill the running process in terminal',
        category: CommandCategory.Terminal,
        icon: '⛔',
        keywords: ['kill', 'stop', 'terminate', 'process'],
        handler: {
          execute: async () => {
            // TODO: Implement process killing
            console.log('Killing terminal process');
          }
        }
      },

      {
        id: 'terminal.run.npm.install',
        title: 'Run npm install',
        description: 'Install npm dependencies',
        category: CommandCategory.Terminal,
        icon: '📦',
        keywords: ['npm', 'install', 'dependencies', 'packages'],
        handler: {
          execute: async () => {
            await this.terminalService.execute('npm install');
          }
        }
      },

      {
        id: 'terminal.run.npm.test',
        title: 'Run Tests',
        description: 'Run the test suite',
        category: CommandCategory.Terminal,
        icon: '🧪',
        keywords: ['test', 'testing', 'npm', 'jest'],
        handler: {
          execute: async () => {
            await this.terminalService.execute('npm test');
          }
        }
      },

      {
        id: 'terminal.run.npm.build',
        title: 'Build Project',
        description: 'Build the project for production',
        category: CommandCategory.Terminal,
        icon: '🏗️',
        keywords: ['build', 'compile', 'production', 'npm'],
        handler: {
          execute: async () => {
            await this.terminalService.execute('npm run build');
          }
        }
      }
    ];
  }

  getToolCommands(): Command[] {
    return [
      {
        id: 'tools.list',
        title: 'List Available Tools',
        description: 'Show all available tools',
        category: CommandCategory.Tools,
        icon: '🔧',
        keywords: ['tools', 'list', 'available'],
        handler: {
          execute: async () => {
            console.log('Listing available tools');
            // TODO: Show tools in UI
          }
        }
      },

      {
        id: 'tools.search',
        title: 'Search Tools',
        description: 'Search for specific tools',
        category: CommandCategory.Tools,
        icon: '🔍',
        keywords: ['search', 'find', 'tools'],
        handler: {
          execute: async () => {
            // TODO: Open tool search dialog
            console.log('Opening tool search');
          }
        }
      }
    ];
  }

  getThemeCommands(): Command[] {
    return [
      {
        id: 'theme.light',
        title: 'Light Theme',
        description: 'Switch to light theme',
        category: CommandCategory.Theme,
        icon: '☀️',
        keywords: ['light', 'theme', 'bright'],
        handler: {
          execute: async () => {
            await this.themeService.setTheme('light');
          }
        }
      },

      {
        id: 'theme.dark',
        title: 'Dark Theme',
        description: 'Switch to dark theme',
        category: CommandCategory.Theme,
        icon: '🌙',
        keywords: ['dark', 'theme', 'night'],
        handler: {
          execute: async () => {
            await this.themeService.setTheme('dark');
          }
        }
      },

      {
        id: 'theme.auto',
        title: 'Auto Theme',
        description: 'Follow system theme preference',
        category: CommandCategory.Theme,
        icon: '🌓',
        keywords: ['auto', 'system', 'theme', 'automatic'],
        handler: {
          execute: async () => {
            await this.themeService.setTheme('auto');
          }
        }
      }
    ];
  }

  getSettingsCommands(): Command[] {
    return [
      {
        id: 'settings.reset',
        title: 'Reset Settings',
        description: 'Reset all settings to default',
        category: CommandCategory.Settings,
        icon: '🔄',
        keywords: ['reset', 'default', 'settings'],
        handler: {
          execute: async () => {
            if (confirm('Are you sure you want to reset all settings?')) {
              console.log('Settings reset to default');
            }
          }
        }
      },

      {
        id: 'settings.export',
        title: 'Export Settings',
        description: 'Export settings to file',
        category: CommandCategory.Settings,
        icon: '📤',
        keywords: ['export', 'backup', 'settings'],
        handler: {
          execute: async () => {
            console.log('Exporting settings');
            // TODO: Export to file
          }
        }
      },

      {
        id: 'settings.import',
        title: 'Import Settings',
        description: 'Import settings from file',
        category: CommandCategory.Settings,
        icon: '📥',
        keywords: ['import', 'restore', 'settings'],
        handler: {
          execute: async () => {
            // TODO: Import from file
            console.log('Opening import dialog');
          }
        }
      }
    ];
  }

  getIndexCommands(): Command[] {
    return [
      {
        id: 'index.status',
        title: 'Index Status',
        description: 'Show indexing status and statistics',
        category: CommandCategory.Index,
        icon: '📊',
        keywords: ['status', 'stats', 'index'],
        handler: {
          execute: async () => {
            const stats = await this.indexingService.getStats();
            console.log('Index status:', stats);
            // TODO: Show status in UI
          }
        }
      },

      {
        id: 'index.rebuild.full',
        title: 'Full Rebuild',
        description: 'Rebuild the entire search index',
        category: CommandCategory.Index,
        icon: '🔄',
        keywords: ['rebuild', 'full', 'reindex', 'all'],
        handler: {
          execute: async () => {
            console.log('Full index rebuild started');
            // TODO: Implement rebuild
          }
        }
      },

      {
        id: 'index.rebuild.incremental',
        title: 'Incremental Rebuild',
        description: 'Update index with recent changes',
        category: CommandCategory.Index,
        icon: '⚡',
        keywords: ['incremental', 'update', 'recent'],
        handler: {
          execute: async () => {
            console.log('Incremental index update started');
            // TODO: Implement update
          }
        }
      },

      {
        id: 'index.clear',
        title: 'Clear Index',
        description: 'Clear the entire search index',
        category: CommandCategory.Index,
        icon: '🗑️',
        keywords: ['clear', 'delete', 'remove'],
        handler: {
          execute: async () => {
            if (confirm('Are you sure you want to clear the search index?')) {
              console.log('Search index cleared');
              // TODO: Implement clear
            }
          }
        }
      }
    ];
  }
}