import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { ITerminalService } from '../terminal/interfaces.js';
import { IGitService, GitStatus, GitFile, GitBranch, GitCommit } from './interfaces.js';

@injectable()
export class GitService implements IGitService {
  constructor(
    @inject(TYPES.TerminalService) private terminal: ITerminalService
  ) {}

  async status(): Promise<GitStatus> {
    const result = await this.terminal.execute('git status --porcelain -b');
    const lines = result.stdout.split('\n').filter(line => line.trim());
    
    const branch = this.parseBranch(lines[0]);
    const files = this.parseFiles(lines.slice(1));

    const aheadBehind = await this.getAheadBehind();

    return {
      branch,
      ahead: aheadBehind.ahead,
      behind: aheadBehind.behind,
      staged: files.filter(f => f.status !== 'untracked' && this.isStaged(f)),
      modified: files.filter(f => f.status === 'modified' && !this.isStaged(f)),
      untracked: files.filter(f => f.status === 'untracked'),
    };
  }

  async add(files: string[]): Promise<void> {
    const filesStr = files.join(' ');
    await this.terminal.execute(`git add ${filesStr}`);
  }

  async unstage(files: string[]): Promise<void> {
    for (const file of files) {
      await this.terminal.execute(`git restore --staged "${file}"`);
    }
  }

  async commit(message: string): Promise<string> {
    const result = await this.terminal.execute(`git commit -m "${message}"`);
    const match = result.stdout.match(/\[[\w-]+\s+([\w]+)\]/);
    return match ? match[1] : '';
  }

  async push(remote: string = 'origin', branch?: string): Promise<void> {
    const currentBranch = branch || await this.getCurrentBranch();
    await this.terminal.execute(`git push ${remote} ${currentBranch}`);
  }

  async pull(remote: string = 'origin', branch?: string): Promise<void> {
    const currentBranch = branch || await this.getCurrentBranch();
    await this.terminal.execute(`git pull ${remote} ${currentBranch}`);
  }

  async checkout(branch: string, create: boolean = false): Promise<void> {
    const flag = create ? '-b' : '';
    await this.terminal.execute(`git checkout ${flag} ${branch}`);
  }

  async getCurrentBranch(): Promise<string> {
    const result = await this.terminal.execute('git rev-parse --abbrev-ref HEAD');
    return result.stdout.trim();
  }

  async getBranches(): Promise<GitBranch[]> {
    const result = await this.terminal.execute('git branch -a');
    const lines = result.stdout.split('\n').filter(line => line.trim());
    
    return lines.map(line => {
      const current = line.startsWith('*');
      const name = line.replace(/^\*?\s+/, '').trim();
      const isRemote = name.startsWith('remotes/');
      
      return {
        name: isRemote ? name.replace('remotes/', '') : name,
        current,
        remote: isRemote ? name.split('/')[1] : undefined,
      };
    });
  }

  async getDiff(staged: boolean = false): Promise<string> {
    const flag = staged ? '--staged' : '';
    const result = await this.terminal.execute(`git diff ${flag}`);
    return result.stdout;
  }

  async getLog(limit: number = 10): Promise<GitCommit[]> {
    const result = await this.terminal.execute(
      `git log --pretty=format:"%H|%an|%ad|%s" --date=iso -${limit}`
    );
    
    const lines = result.stdout.split('\n').filter(line => line.trim());
    
    return lines.map(line => {
      const [hash, author, date, message] = line.split('|');
      return {
        hash,
        author,
        date: new Date(date),
        message,
      };
    });
  }

  async stash(message?: string): Promise<void> {
    const messageFlag = message ? `save "${message}"` : '';
    await this.terminal.execute(`git stash ${messageFlag}`);
  }

  async stashPop(): Promise<void> {
    await this.terminal.execute('git stash pop');
  }

  private parseBranch(line: string): string {
    const match = line.match(/^## (.+?)(?:\.{3}|$)/);
    return match ? match[1] : 'HEAD';
  }

  private parseFiles(lines: string[]): GitFile[] {
    return lines.map(line => {
      const status = line.substring(0, 2);
      const path = line.substring(3);
      
      return {
        path,
        status: this.mapStatus(status),
      };
    });
  }

  private mapStatus(status: string): GitFile['status'] {
    if (status.includes('A')) return 'added';
    if (status.includes('M')) return 'modified';
    if (status.includes('D')) return 'deleted';
    if (status.includes('R')) return 'renamed';
    if (status === '??') return 'untracked';
    return 'modified';
  }

  private isStaged(file: GitFile): boolean {
    return file.status !== 'untracked';
  }

  private async getAheadBehind(): Promise<{ ahead: number; behind: number }> {
    try {
      const result = await this.terminal.execute('git rev-list --left-right --count HEAD...@{u}');
      const [ahead, behind] = result.stdout.trim().split('\t').map(Number);
      return { ahead, behind };
    } catch {
      return { ahead: 0, behind: 0 };
    }
  }
}