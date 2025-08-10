import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IGitService, GitStatus, GitBranch, GitCommit } from '../git/interfaces.js';

export interface IGitApi {
  getStatus(): Promise<GitStatus>;
  stageFiles(files: string[]): Promise<void>;
  unstageFiles(files: string[]): Promise<void>;
  commitChanges(message: string): Promise<string>;
  createBranch(branchName: string, switchTo?: boolean): Promise<void>;
  switchBranch(branchName: string): Promise<void>;
  getBranches(): Promise<GitBranch[]>;
  getCurrentBranch(): Promise<string>;
  getDiff(staged?: boolean): Promise<string>;
  getCommitHistory(limit?: number): Promise<GitCommit[]>;
  push(remote?: string, branch?: string): Promise<void>;
  pull(remote?: string, branch?: string): Promise<void>;
  stash(message?: string): Promise<void>;
  stashPop(): Promise<void>;
}

@injectable()
export class GitApiService implements IGitApi {
  constructor(
    @inject(TYPES.GitService) private gitService: IGitService
  ) {}

  async getStatus(): Promise<GitStatus> {
    return this.gitService.status();
  }

  async stageFiles(files: string[]): Promise<void> {
    return this.gitService.add(files);
  }

  async unstageFiles(files: string[]): Promise<void> {
    return this.gitService.unstage(files);
  }

  async commitChanges(message: string): Promise<string> {
    return this.gitService.commit(message);
  }

  async createBranch(branchName: string, switchTo = true): Promise<void> {
    if (switchTo) {
      return this.gitService.checkout(branchName, true);
    } else {
      // For now, we'll just use checkout to create the branch
      // In a real implementation, you'd add a createBranch method to IGitService
      return this.gitService.checkout(branchName, true);
    }
  }

  async switchBranch(branchName: string): Promise<void> {
    return this.gitService.checkout(branchName);
  }

  async getBranches(): Promise<GitBranch[]> {
    return this.gitService.getBranches();
  }

  async getCurrentBranch(): Promise<string> {
    return this.gitService.getCurrentBranch();
  }

  async getDiff(staged = false): Promise<string> {
    return this.gitService.getDiff(staged);
  }

  async getCommitHistory(limit = 10): Promise<GitCommit[]> {
    return this.gitService.getLog(limit);
  }

  async push(remote = 'origin', branch?: string): Promise<void> {
    return this.gitService.push(remote, branch);
  }

  async pull(remote = 'origin', branch?: string): Promise<void> {
    return this.gitService.pull(remote, branch);
  }

  async stash(message?: string): Promise<void> {
    return this.gitService.stash(message);
  }

  async stashPop(): Promise<void> {
    return this.gitService.stashPop();
  }
}