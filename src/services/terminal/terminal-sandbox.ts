import { injectable } from 'inversify';
import * as path from 'path';
import * as fs from 'fs';
import { exec, spawn, ChildProcess } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Terminal sandbox interface
export interface ITerminalSandboxService {
  executeCommand(command: string, options?: TerminalExecuteOptions): Promise<TerminalResult>;
  validatePath(targetPath: string): PathValidationResult;
  getWorkspaceBoundaries(): WorkspaceBoundaries;
  setWorkspaceBoundaries(boundaries: WorkspaceBoundaries): void;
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

// Security constants
const DANGEROUS_COMMANDS = [
  'rm', 'rmdir', 'del', 'format', 'fdisk', 'mkfs',
  'chmod', 'chown', 'sudo', 'su', 'passwd',
  'curl', 'wget', 'nc', 'netcat', 'telnet',
  'dd', 'shred', 'wipe',
  'crontab', 'at', 'systemctl', 'service'
];

const SYSTEM_PATHS = [
  '/bin', '/sbin', '/usr/bin', '/usr/sbin',
  '/etc', '/var', '/proc', '/sys', '/dev',
  'C:\\Windows', 'C:\\Program Files', 'C:\\System32'
];

@injectable()
export class TerminalSandboxService implements ITerminalSandboxService {
  private workspaceBoundaries: WorkspaceBoundaries;
  private executionLog: Array<{
    command: string;
    timestamp: Date;
    result: 'success' | 'blocked' | 'failed';
    reason?: string;
  }> = [];

  constructor() {
    // Default workspace boundaries
    this.workspaceBoundaries = {
      allowedPaths: [process.cwd()],
      blockedPaths: SYSTEM_PATHS,
      allowParentAccess: false,
      workspaceRoot: process.cwd()
    };
  }

  async executeCommand(command: string, options: TerminalExecuteOptions = {}): Promise<TerminalResult> {
    const startTime = Date.now();
    const warnings: string[] = [];

    // Parse command to extract executable and arguments
    const commandParts = command.trim().split(/\s+/);
    const executable = commandParts[0];
    
    // Security validation
    const securityCheck = this.validateCommand(command, executable);
    if (!securityCheck.isAllowed) {
      const result: TerminalResult = {
        stdout: '',
        stderr: `Security: Command blocked - ${securityCheck.reason}`,
        exitCode: 1,
        command,
        duration: Date.now() - startTime,
        warnings: [securityCheck.reason || 'Command blocked by security policy']
      };
      
      this.logExecution(command, 'blocked', securityCheck.reason);
      return result;
    }

    // Add security warnings
    warnings.push(...securityCheck.warnings);

    // Validate working directory
    const cwd = options.cwd || this.workspaceBoundaries.workspaceRoot;
    const pathValidation = this.validatePath(cwd);
    if (!pathValidation.isAllowed) {
      const result: TerminalResult = {
        stdout: '',
        stderr: `Security: Working directory blocked - ${pathValidation.reason}`,
        exitCode: 1,
        command,
        duration: Date.now() - startTime,
        warnings: [`Working directory outside workspace: ${cwd}`]
      };
      
      this.logExecution(command, 'blocked', pathValidation.reason);
      return result;
    }

    // Dry run mode
    if (options.dryRun) {
      return {
        stdout: `[DRY RUN] Would execute: ${command}\nWorking directory: ${cwd}`,
        stderr: '',
        exitCode: 0,
        command,
        duration: Date.now() - startTime,
        warnings
      };
    }

    try {
      // Execute command with timeout
      const timeout = options.timeout || 30000; // 30 second default timeout
      
      const { stdout, stderr } = await Promise.race([
        execAsync(command, { 
          cwd: pathValidation.normalizedPath,
          timeout,
          maxBuffer: 1024 * 1024 // 1MB buffer
        }),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Command timeout')), timeout)
        )
      ]);

      const result: TerminalResult = {
        stdout,
        stderr,
        exitCode: 0,
        command,
        duration: Date.now() - startTime,
        warnings
      };

      this.logExecution(command, 'success');
      return result;

    } catch (error: any) {
      const result: TerminalResult = {
        stdout: error.stdout || '',
        stderr: error.stderr || error.message,
        exitCode: error.code || 1,
        command,
        duration: Date.now() - startTime,
        warnings
      };

      this.logExecution(command, 'failed', error.message);
      return result;
    }
  }

  validatePath(targetPath: string): PathValidationResult {
    try {
      const normalizedPath = path.resolve(targetPath);
      const workspaceRoot = path.resolve(this.workspaceBoundaries.workspaceRoot);

      // Check if path is within workspace
      const isWithinWorkspace = normalizedPath.startsWith(workspaceRoot);
      
      if (!isWithinWorkspace && !this.workspaceBoundaries.allowParentAccess) {
        return {
          isAllowed: false,
          reason: `Path outside workspace: ${normalizedPath}`,
          normalizedPath,
          isOutsideWorkspace: true
        };
      }

      // Check blocked paths
      for (const blockedPath of this.workspaceBoundaries.blockedPaths) {
        const resolvedBlocked = path.resolve(blockedPath);
        if (normalizedPath.startsWith(resolvedBlocked)) {
          return {
            isAllowed: false,
            reason: `Path is in blocked system directory: ${resolvedBlocked}`,
            normalizedPath,
            isOutsideWorkspace: !isWithinWorkspace
          };
        }
      }

      // Check if path exists and get stats
      let isDirectory = false;
      if (fs.existsSync(normalizedPath)) {
        const stats = fs.statSync(normalizedPath);
        isDirectory = stats.isDirectory();
      }

      return {
        isAllowed: true,
        normalizedPath,
        isOutsideWorkspace: !isWithinWorkspace
      };

    } catch (error) {
      return {
        isAllowed: false,
        reason: `Invalid path: ${error.message}`,
        isOutsideWorkspace: true
      };
    }
  }

  getWorkspaceBoundaries(): WorkspaceBoundaries {
    return { ...this.workspaceBoundaries };
  }

  setWorkspaceBoundaries(boundaries: WorkspaceBoundaries): void {
    this.workspaceBoundaries = {
      ...boundaries,
      workspaceRoot: path.resolve(boundaries.workspaceRoot)
    };
  }

  private validateCommand(command: string, executable: string): {
    isAllowed: boolean;
    reason?: string;
    warnings: string[];
  } {
    const warnings: string[] = [];

    // Check for dangerous commands
    if (DANGEROUS_COMMANDS.includes(executable.toLowerCase())) {
      return {
        isAllowed: false,
        reason: `Dangerous command blocked: ${executable}`,
        warnings
      };
    }

    // Check for shell injection patterns
    const injectionPatterns = [
      /[;&|`$()]/,  // Command separators and substitution
      /\$\{.*\}/,   // Variable substitution
      /\$\(.*\)/,   // Command substitution
      />`|<`/,      // File redirection with command substitution
    ];

    for (const pattern of injectionPatterns) {
      if (pattern.test(command)) {
        warnings.push(`Potentially unsafe shell pattern detected: ${pattern.source}`);
      }
    }

    // Check for file operations that might be dangerous
    if (/\s+(>|>>|\|)\s+/.test(command)) {
      warnings.push('Command contains file redirection - ensure output paths are safe');
    }

    // Check for network operations
    const networkCommands = ['curl', 'wget', 'nc', 'netcat', 'ssh', 'ftp', 'sftp'];
    if (networkCommands.some(cmd => command.toLowerCase().includes(cmd))) {
      warnings.push('Command may perform network operations');
    }

    // Check for privilege escalation
    if (/sudo|su\s|doas/.test(command.toLowerCase())) {
      return {
        isAllowed: false,
        reason: 'Privilege escalation commands are not allowed',
        warnings
      };
    }

    return {
      isAllowed: true,
      warnings
    };
  }

  private logExecution(command: string, result: 'success' | 'blocked' | 'failed', reason?: string): void {
    this.executionLog.push({
      command: command.length > 100 ? command.substring(0, 100) + '...' : command,
      timestamp: new Date(),
      result,
      reason
    });

    // Keep only last 100 entries
    if (this.executionLog.length > 100) {
      this.executionLog.splice(0, this.executionLog.length - 100);
    }

    console.log(`🔒 Terminal Security: ${result} - ${command}${reason ? ` (${reason})` : ''}`);
  }

  // Get execution audit log
  getExecutionLog(): typeof this.executionLog {
    return [...this.executionLog];
  }

  // Security health check for terminal
  async terminalSecurityHealthCheck(): Promise<{
    status: 'secure' | 'warning' | 'danger';
    issues: string[];
    recommendations: string[];
  }> {
    const issues: string[] = [];
    const recommendations: string[] = [];

    // Check workspace boundaries
    if (this.workspaceBoundaries.allowParentAccess) {
      issues.push('Workspace allows parent directory access');
      recommendations.push('Disable parent directory access for better security');
    }

    if (this.workspaceBoundaries.allowedPaths.length === 0) {
      issues.push('No allowed paths configured');
      recommendations.push('Configure specific allowed paths');
    }

    // Check recent failed executions
    const recentFailed = this.executionLog.filter(
      log => log.result === 'blocked' || log.result === 'failed'
    ).slice(-10);

    if (recentFailed.length > 5) {
      issues.push('High number of recent blocked/failed commands');
      recommendations.push('Review command usage patterns and permissions');
    }

    // Check for system path access attempts
    const systemPathAttempts = this.executionLog.filter(
      log => log.reason?.includes('system directory')
    ).length;

    if (systemPathAttempts > 0) {
      issues.push(`${systemPathAttempts} attempts to access system directories`);
      recommendations.push('Review application for unnecessary system access');
    }

    let status: 'secure' | 'warning' | 'danger' = 'secure';
    if (issues.length > 0) {
      status = issues.length > 2 ? 'danger' : 'warning';
    }

    return { status, issues, recommendations };
  }
}