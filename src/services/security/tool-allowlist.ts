import { injectable } from 'inversify';

export interface IToolAllowlistService {
  isToolAllowed(toolName: string, context?: ToolContext): Promise<ToolPermissionResult>;
  requestPermission(toolName: string, context: ToolContext): Promise<boolean>;
  getToolPermissions(): ToolPermissions;
  setToolPermissions(permissions: ToolPermissions): void;
  auditToolUsage(toolName: string, context: ToolContext, result: 'allowed' | 'denied'): void;
  getToolAuditLog(): ToolAuditEntry[];
}

export interface ToolContext {
  operation: string;
  targetPath?: string;
  command?: string;
  parameters?: Record<string, any>;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  description: string;
}

export interface ToolPermissionResult {
  allowed: boolean;
  reason?: string;
  requiresConfirmation?: boolean;
  warnings: string[];
}

export interface ToolPermissions {
  allowedTools: string[];
  blockedTools: string[];
  restrictedTools: Record<string, ToolRestriction>;
  defaultAction: 'allow' | 'deny' | 'prompt';
}

export interface ToolRestriction {
  allowedOperations: string[];
  blockedOperations: string[];
  requiresConfirmation: boolean;
  pathRestrictions?: string[];
  parameterValidation?: Record<string, (value: any) => boolean>;
}

export interface ToolAuditEntry {
  toolName: string;
  operation: string;
  timestamp: Date;
  result: 'allowed' | 'denied' | 'confirmed' | 'cancelled';
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  context: string;
}

// Tool risk classifications
const TOOL_RISK_LEVELS = {
  // Low risk - read-only operations
  'file.read': 'low',
  'directory.list': 'low',
  'search.find': 'low',
  
  // Medium risk - write operations within workspace
  'file.write': 'medium',
  'file.create': 'medium',
  'directory.create': 'medium',
  
  // High risk - potentially destructive operations
  'file.delete': 'high',
  'directory.delete': 'high',
  'terminal.execute': 'high',
  
  // Critical risk - system operations
  'system.command': 'critical',
  'network.request': 'critical',
  'process.spawn': 'critical'
} as const;

@injectable()
export class ToolAllowlistService implements IToolAllowlistService {
  private permissions: ToolPermissions;
  private auditLog: ToolAuditEntry[] = [];
  private pendingConfirmations = new Map<string, Promise<boolean>>();

  constructor() {
    // Default secure permissions
    this.permissions = {
      allowedTools: [
        'file.read',
        'directory.list', 
        'search.find'
      ],
      blockedTools: [
        'system.command',
        'network.external'
      ],
      restrictedTools: {
        'file.write': {
          allowedOperations: ['create', 'update', 'save'],
          blockedOperations: ['overwrite-system'],
          requiresConfirmation: false,
          pathRestrictions: ['workspace://**']
        },
        'file.delete': {
          allowedOperations: ['delete'],
          blockedOperations: ['bulk-delete'],
          requiresConfirmation: true,
          pathRestrictions: ['workspace://**']
        },
        'terminal.execute': {
          allowedOperations: ['run-safe'],
          blockedOperations: ['run-privileged', 'run-system'],
          requiresConfirmation: true
        }
      },
      defaultAction: 'deny'
    };
  }

  async isToolAllowed(toolName: string, context?: ToolContext): Promise<ToolPermissionResult> {
    const warnings: string[] = [];

    // Check if tool is explicitly blocked
    if (this.permissions.blockedTools.includes(toolName)) {
      const result: ToolPermissionResult = {
        allowed: false,
        reason: `Tool '${toolName}' is blocked by security policy`,
        warnings: ['Tool is on the block list']
      };
      
      this.auditToolUsage(toolName, context || this.createDefaultContext(toolName), 'denied');
      return result;
    }

    // Check if tool is explicitly allowed
    if (this.permissions.allowedTools.includes(toolName)) {
      const result: ToolPermissionResult = {
        allowed: true,
        warnings
      };
      
      if (context) {
        this.auditToolUsage(toolName, context, 'allowed');
      }
      return result;
    }

    // Check restricted tools
    const restriction = this.permissions.restrictedTools[toolName];
    if (restriction && context) {
      return this.evaluateRestriction(toolName, context, restriction);
    }

    // Apply default action
    switch (this.permissions.defaultAction) {
      case 'allow':
        if (context) {
          this.auditToolUsage(toolName, context, 'allowed');
        }
        return { allowed: true, warnings };
        
      case 'prompt':
        const requiresConfirmation = context?.riskLevel === 'high' || context?.riskLevel === 'critical';
        if (context) {
          this.auditToolUsage(toolName, context, requiresConfirmation ? 'denied' : 'allowed');
        }
        return {
          allowed: !requiresConfirmation,
          requiresConfirmation,
          warnings: requiresConfirmation ? [`Tool '${toolName}' requires user confirmation`] : []
        };
        
      case 'deny':
      default:
        if (context) {
          this.auditToolUsage(toolName, context, 'denied');
        }
        return {
          allowed: false,
          reason: `Tool '${toolName}' not in allowlist (default deny policy)`,
          warnings: ['Tool not explicitly allowed']
        };
    }
  }

  private async evaluateRestriction(
    toolName: string, 
    context: ToolContext, 
    restriction: ToolRestriction
  ): Promise<ToolPermissionResult> {
    const warnings: string[] = [];

    // Check operation restrictions
    if (restriction.blockedOperations.includes(context.operation)) {
      this.auditToolUsage(toolName, context, 'denied');
      return {
        allowed: false,
        reason: `Operation '${context.operation}' is blocked for tool '${toolName}'`,
        warnings: [`Blocked operation: ${context.operation}`]
      };
    }

    if (restriction.allowedOperations.length > 0 && 
        !restriction.allowedOperations.includes(context.operation)) {
      this.auditToolUsage(toolName, context, 'denied');
      return {
        allowed: false,
        reason: `Operation '${context.operation}' not in allowed operations for '${toolName}'`,
        warnings: [`Operation not in allowlist: ${context.operation}`]
      };
    }

    // Check path restrictions
    if (restriction.pathRestrictions && context.targetPath) {
      const pathAllowed = restriction.pathRestrictions.some(pattern => 
        this.matchesPathPattern(context.targetPath!, pattern)
      );
      
      if (!pathAllowed) {
        this.auditToolUsage(toolName, context, 'denied');
        return {
          allowed: false,
          reason: `Path '${context.targetPath}' not allowed for tool '${toolName}'`,
          warnings: [`Path outside allowed patterns: ${context.targetPath}`]
        };
      }
    }

    // Check parameter validation
    if (restriction.parameterValidation && context.parameters) {
      for (const [param, validator] of Object.entries(restriction.parameterValidation)) {
        const value = context.parameters[param];
        if (value !== undefined && !validator(value)) {
          this.auditToolUsage(toolName, context, 'denied');
          return {
            allowed: false,
            reason: `Invalid parameter '${param}' for tool '${toolName}'`,
            warnings: [`Parameter validation failed: ${param}`]
          };
        }
      }
    }

    // Check if confirmation is required
    const requiresConfirmation = restriction.requiresConfirmation || 
                                context.riskLevel === 'critical' ||
                                (context.riskLevel === 'high' && restriction.requiresConfirmation !== false);

    if (requiresConfirmation) {
      warnings.push(`Tool '${toolName}' requires user confirmation`);
    } else {
      this.auditToolUsage(toolName, context, 'allowed');
    }

    return {
      allowed: !requiresConfirmation,
      requiresConfirmation,
      warnings
    };
  }

  async requestPermission(toolName: string, context: ToolContext): Promise<boolean> {
    const confirmationKey = `${toolName}:${context.operation}:${Date.now()}`;
    
    // Prevent duplicate confirmation prompts
    if (this.pendingConfirmations.has(confirmationKey)) {
      return this.pendingConfirmations.get(confirmationKey)!;
    }

    const confirmationPromise = this.showConfirmationDialog(toolName, context);
    this.pendingConfirmations.set(confirmationKey, confirmationPromise);
    
    try {
      const result = await confirmationPromise;
      this.auditToolUsage(toolName, context, result ? 'confirmed' : 'cancelled');
      return result;
    } finally {
      this.pendingConfirmations.delete(confirmationKey);
    }
  }

  private async showConfirmationDialog(toolName: string, context: ToolContext): Promise<boolean> {
    if (typeof window === 'undefined') {
      // Server-side: default to deny for safety
      return false;
    }

    const riskEmoji = {
      low: '🟢',
      medium: '🟡', 
      high: '🟠',
      critical: '🔴'
    };

    const message = [
      `${riskEmoji[context.riskLevel]} Security Confirmation Required`,
      '',
      `Tool: ${toolName}`,
      `Operation: ${context.operation}`,
      `Risk Level: ${context.riskLevel.toUpperCase()}`,
      '',
      `Description: ${context.description}`,
      context.targetPath ? `Target: ${context.targetPath}` : '',
      context.command ? `Command: ${context.command}` : '',
      '',
      'Do you want to proceed?'
    ].filter(Boolean).join('\n');

    return window.confirm(message);
  }

  private matchesPathPattern(path: string, pattern: string): boolean {
    // Simple pattern matching - could be enhanced with glob patterns
    if (pattern.startsWith('workspace://')) {
      const workspacePattern = pattern.replace('workspace://', '');
      if (workspacePattern === '**') return true;
      return path.includes(workspacePattern);
    }
    
    return path.startsWith(pattern) || path.includes(pattern);
  }

  private createDefaultContext(toolName: string): ToolContext {
    const riskLevel = (TOOL_RISK_LEVELS as any)[toolName] || 'medium';
    return {
      operation: 'unknown',
      riskLevel,
      description: `Default context for ${toolName}`
    };
  }

  getToolPermissions(): ToolPermissions {
    return { ...this.permissions };
  }

  setToolPermissions(permissions: ToolPermissions): void {
    this.permissions = { ...permissions };
  }

  auditToolUsage(toolName: string, context: ToolContext, result: 'allowed' | 'denied' | 'confirmed' | 'cancelled'): void {
    const entry: ToolAuditEntry = {
      toolName,
      operation: context.operation,
      timestamp: new Date(),
      result,
      riskLevel: context.riskLevel,
      context: context.description
    };

    this.auditLog.push(entry);

    // Keep only last 500 entries
    if (this.auditLog.length > 500) {
      this.auditLog.splice(0, this.auditLog.length - 500);
    }

    console.log(`🛡️ Tool Security: ${result} - ${toolName}:${context.operation} (${context.riskLevel})`);
  }

  getToolAuditLog(): ToolAuditEntry[] {
    return [...this.auditLog];
  }

  // Security health check for tool permissions
  async toolSecurityHealthCheck(): Promise<{
    status: 'secure' | 'warning' | 'danger';
    issues: string[];
    recommendations: string[];
  }> {
    const issues: string[] = [];
    const recommendations: string[] = [];

    // Check default action
    if (this.permissions.defaultAction === 'allow') {
      issues.push('Default action is set to allow all tools');
      recommendations.push('Change default action to deny or prompt for better security');
    }

    // Check for overly permissive settings
    const criticalTools = Object.keys(TOOL_RISK_LEVELS).filter(
      tool => (TOOL_RISK_LEVELS as any)[tool] === 'critical'
    );
    
    const allowedCriticalTools = criticalTools.filter(
      tool => this.permissions.allowedTools.includes(tool)
    );

    if (allowedCriticalTools.length > 0) {
      issues.push(`Critical risk tools are allowed: ${allowedCriticalTools.join(', ')}`);
      recommendations.push('Move critical tools to restricted list with confirmations');
    }

    // Check recent denied operations
    const recentDenied = this.auditLog
      .filter(entry => entry.result === 'denied')
      .slice(-10);

    if (recentDenied.length > 7) {
      issues.push('High number of recent denied operations');
      recommendations.push('Review tool permissions - users may need access to blocked tools');
    }

    // Check for unrestricted high-risk tools
    const highRiskTools = Object.keys(TOOL_RISK_LEVELS).filter(
      tool => (TOOL_RISK_LEVELS as any)[tool] === 'high'
    );

    const unrestrictedHighRisk = highRiskTools.filter(
      tool => this.permissions.allowedTools.includes(tool) && 
              !this.permissions.restrictedTools[tool]
    );

    if (unrestrictedHighRisk.length > 0) {
      issues.push(`High-risk tools without restrictions: ${unrestrictedHighRisk.join(', ')}`);
      recommendations.push('Add restrictions to high-risk tools');
    }

    let status: 'secure' | 'warning' | 'danger' = 'secure';
    if (issues.length > 0) {
      status = issues.length > 2 ? 'danger' : 'warning';
    }

    return { status, issues, recommendations };
  }
}