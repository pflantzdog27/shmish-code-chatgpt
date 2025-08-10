import { injectable } from 'inversify';

export interface ISecurityWarningService {
  showWarning(warning: SecurityWarning): Promise<boolean>;
  showBlockedAction(action: BlockedAction): void;
  getWarningHistory(): WarningHistoryEntry[];
  clearWarningHistory(): void;
}

export interface SecurityWarning {
  type: 'path-outside-workspace' | 'dangerous-command' | 'network-access' | 'system-modification' | 'high-risk-operation';
  severity: 'info' | 'warning' | 'error' | 'critical';
  title: string;
  message: string;
  details?: string;
  suggestedActions?: string[];
  allowProceed?: boolean;
  context?: {
    tool?: string;
    operation?: string;
    targetPath?: string;
    command?: string;
  };
}

export interface BlockedAction {
  type: 'command' | 'file-access' | 'network' | 'system';
  action: string;
  reason: string;
  suggestions: string[];
}

export interface WarningHistoryEntry {
  timestamp: Date;
  warning: SecurityWarning;
  userResponse: 'proceeded' | 'cancelled' | 'blocked';
}

@injectable()
export class SecurityWarningService implements ISecurityWarningService {
  private warningHistory: WarningHistoryEntry[] = [];

  async showWarning(warning: SecurityWarning): Promise<boolean> {
    // Log the warning
    console.warn('🚨 Security Warning:', warning);

    const proceed = await this.displayWarningDialog(warning);
    
    this.warningHistory.push({
      timestamp: new Date(),
      warning,
      userResponse: proceed ? 'proceeded' : 'cancelled'
    });

    // Keep only last 100 entries
    if (this.warningHistory.length > 100) {
      this.warningHistory.splice(0, this.warningHistory.length - 100);
    }

    return proceed;
  }

  showBlockedAction(action: BlockedAction): void {
    console.error('🛑 Action Blocked:', action);
    
    this.displayBlockedActionDialog(action);
  }

  private async displayWarningDialog(warning: SecurityWarning): Promise<boolean> {
    if (typeof window === 'undefined') {
      // Server-side: default to not proceed for safety
      return false;
    }

    const severityEmoji = {
      info: 'ℹ️',
      warning: '⚠️',
      error: '❌',
      critical: '🚨'
    };

    const typeEmoji = {
      'path-outside-workspace': '📁',
      'dangerous-command': '⚡',
      'network-access': '🌐',
      'system-modification': '🔧',
      'high-risk-operation': '⚠️'
    };

    let message = [
      `${severityEmoji[warning.severity]} ${typeEmoji[warning.type]} ${warning.title}`,
      '',
      warning.message
    ];

    if (warning.details) {
      message.push('', `Details: ${warning.details}`);
    }

    if (warning.context) {
      message.push('', 'Context:');
      if (warning.context.tool) message.push(`• Tool: ${warning.context.tool}`);
      if (warning.context.operation) message.push(`• Operation: ${warning.context.operation}`);
      if (warning.context.targetPath) message.push(`• Target: ${warning.context.targetPath}`);
      if (warning.context.command) message.push(`• Command: ${warning.context.command}`);
    }

    if (warning.suggestedActions && warning.suggestedActions.length > 0) {
      message.push('', 'Suggested Actions:');
      warning.suggestedActions.forEach(action => message.push(`• ${action}`));
    }

    if (warning.allowProceed) {
      message.push('', 'Do you want to proceed anyway?');
      return window.confirm(message.join('\n'));
    } else {
      message.push('', 'This action cannot be completed for security reasons.');
      window.alert(message.join('\n'));
      return false;
    }
  }

  private displayBlockedActionDialog(action: BlockedAction): void {
    if (typeof window === 'undefined') {
      return;
    }

    const typeEmoji = {
      command: '⚡',
      'file-access': '📁',
      network: '🌐',
      system: '🔧'
    };

    const message = [
      `🛑 ${typeEmoji[action.type]} Action Blocked`,
      '',
      `Action: ${action.action}`,
      `Reason: ${action.reason}`,
      '',
      'Suggestions:',
      ...action.suggestions.map(s => `• ${s}`)
    ].join('\n');

    window.alert(message);

    this.warningHistory.push({
      timestamp: new Date(),
      warning: {
        type: action.type === 'command' ? 'dangerous-command' : 'system-modification',
        severity: 'error',
        title: 'Action Blocked',
        message: `${action.action} - ${action.reason}`,
        allowProceed: false
      },
      userResponse: 'blocked'
    });
  }

  getWarningHistory(): WarningHistoryEntry[] {
    return [...this.warningHistory];
  }

  clearWarningHistory(): void {
    this.warningHistory = [];
  }
}

// Pre-defined warning templates
export class SecurityWarningTemplates {
  static pathOutsideWorkspace(targetPath: string, workspacePath: string): SecurityWarning {
    return {
      type: 'path-outside-workspace',
      severity: 'warning',
      title: 'Path Outside Workspace',
      message: `The target path is outside your current workspace boundaries.`,
      details: `Target: ${targetPath}\nWorkspace: ${workspacePath}`,
      suggestedActions: [
        'Verify the path is correct',
        'Consider moving the file into your workspace',
        'Update workspace boundaries if needed'
      ],
      allowProceed: true,
      context: { targetPath }
    };
  }

  static dangerousCommand(command: string): SecurityWarning {
    return {
      type: 'dangerous-command',
      severity: 'error',
      title: 'Dangerous Command Detected',
      message: `This command could potentially harm your system or data.`,
      details: `Command: ${command}`,
      suggestedActions: [
        'Double-check the command syntax',
        'Use safer alternatives if available',
        'Run in a test environment first',
        'Backup important data before proceeding'
      ],
      allowProceed: true,
      context: { command }
    };
  }

  static networkAccess(url: string, tool: string): SecurityWarning {
    return {
      type: 'network-access',
      severity: 'warning', 
      title: 'Network Access Request',
      message: `A tool is requesting access to external network resources.`,
      details: `URL: ${url}\nTool: ${tool}`,
      suggestedActions: [
        'Verify the URL is legitimate',
        'Check if network access is necessary',
        'Consider using offline alternatives'
      ],
      allowProceed: true,
      context: { tool, targetPath: url }
    };
  }

  static systemModification(operation: string, target: string): SecurityWarning {
    return {
      type: 'system-modification',
      severity: 'critical',
      title: 'System Modification Attempt',
      message: `This operation will modify system files or settings.`,
      details: `Operation: ${operation}\nTarget: ${target}`,
      suggestedActions: [
        'Ensure you have proper backups',
        'Verify this change is necessary',
        'Consider testing in a virtual environment',
        'Document the change for rollback if needed'
      ],
      allowProceed: true,
      context: { operation, targetPath: target }
    };
  }

  static highRiskOperation(tool: string, operation: string): SecurityWarning {
    return {
      type: 'high-risk-operation',
      severity: 'warning',
      title: 'High Risk Operation',
      message: `This operation has been classified as high-risk.`,
      details: `Tool: ${tool}\nOperation: ${operation}`,
      suggestedActions: [
        'Review the operation details carefully',
        'Ensure you understand the potential impact',
        'Consider running in dry-run mode first',
        'Have a rollback plan ready'
      ],
      allowProceed: true,
      context: { tool, operation }
    };
  }
}

// Blocked action templates
export class BlockedActionTemplates {
  static commandBlocked(command: string, reason: string): BlockedAction {
    return {
      type: 'command',
      action: command,
      reason,
      suggestions: [
        'Check if there\'s a safer alternative command',
        'Verify the command is spelled correctly',
        'Contact administrator if this command is needed',
        'Review security policies'
      ]
    };
  }

  static fileAccessBlocked(path: string, reason: string): BlockedAction {
    return {
      type: 'file-access',
      action: `Access file: ${path}`,
      reason,
      suggestions: [
        'Verify the file path is correct',
        'Check file permissions',
        'Ensure the file is within workspace boundaries',
        'Consider copying the file to workspace'
      ]
    };
  }

  static networkBlocked(url: string, reason: string): BlockedAction {
    return {
      type: 'network',
      action: `Network request to: ${url}`,
      reason,
      suggestions: [
        'Check if network access is enabled',
        'Verify the URL is in the allowlist',
        'Use offline alternatives if available',
        'Contact administrator for network permissions'
      ]
    };
  }

  static systemBlocked(operation: string, reason: string): BlockedAction {
    return {
      type: 'system',
      action: operation,
      reason,
      suggestions: [
        'Check if you have necessary permissions',
        'Verify the operation is safe',
        'Consider alternative approaches',
        'Contact system administrator'
      ]
    };
  }
}