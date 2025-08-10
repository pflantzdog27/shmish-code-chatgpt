export interface IGitService {
  status(): Promise<GitStatus>;
  add(files: string[]): Promise<void>;
  unstage(files: string[]): Promise<void>;
  commit(message: string): Promise<string>;
  push(remote?: string, branch?: string): Promise<void>;
  pull(remote?: string, branch?: string): Promise<void>;
  checkout(branch: string, create?: boolean): Promise<void>;
  getCurrentBranch(): Promise<string>;
  getBranches(): Promise<GitBranch[]>;
  getDiff(staged?: boolean): Promise<string>;
  getLog(limit?: number): Promise<GitCommit[]>;
  stash(message?: string): Promise<void>;
  stashPop(): Promise<void>;
}

export interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
  staged: GitFile[];
  modified: GitFile[];
  untracked: GitFile[];
}

export interface GitFile {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked';
}

export interface GitBranch {
  name: string;
  current: boolean;
  remote?: string;
}

export interface GitCommit {
  hash: string;
  author: string;
  date: Date;
  message: string;
}