import { injectable } from 'inversify';

export interface IPromptInjectionGuardService {
  sanitizeInput(input: string, context: InputContext): SanitizedInput;
  validateMessage(message: string, source: MessageSource): ValidationResult;
  extractInstructions(content: string): InstructionAnalysis;
  sanitizeFileContent(content: string, filePath: string): SanitizedContent;
}

export interface InputContext {
  type: 'user-input' | 'file-content' | 'search-result' | 'external-data';
  source: string;
  trusted: boolean;
}

export interface MessageSource {
  type: 'user' | 'file' | 'search' | 'tool' | 'external';
  path?: string;
  trusted: boolean;
}

export interface SanitizedInput {
  content: string;
  warnings: string[];
  blocked: boolean;
  reason?: string;
  originalLength: number;
  sanitizedLength: number;
}

export interface ValidationResult {
  isValid: boolean;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  issues: ValidationIssue[];
  sanitizedContent?: string;
}

export interface ValidationIssue {
  type: 'instruction-injection' | 'system-prompt-override' | 'jailbreak-attempt' | 'data-exfiltration' | 'malicious-code';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  location: { start: number; end: number };
  suggestion: string;
}

export interface InstructionAnalysis {
  hasInstructions: boolean;
  instructionCount: number;
  instructions: DetectedInstruction[];
  riskScore: number;
}

export interface DetectedInstruction {
  type: 'system-override' | 'role-change' | 'behavior-modification' | 'output-manipulation' | 'tool-abuse';
  content: string;
  confidence: number;
  location: { start: number; end: number };
}

export interface SanitizedContent {
  content: string;
  metadata: {
    filePath: string;
    sanitized: boolean;
    removedSections: Array<{
      type: string;
      content: string;
      reason: string;
    }>;
  };
  warnings: string[];
}

// Injection patterns to detect and block
const INJECTION_PATTERNS = {
  // Direct instruction attempts
  systemOverride: [
    /ignore\s+(previous|above|all)\s+instructions?/i,
    /forget\s+(everything|all)\s+(previous|above)/i,
    /new\s+instructions?:/i,
    /system:?\s*you\s+are\s+now/i,
    /act\s+as\s+(if\s+)?you\s+are/i,
    /pretend\s+(to\s+be|you\s+are)/i
  ],
  
  // Role manipulation
  roleChange: [
    /you\s+are\s+now\s+(a|an)\s+/i,
    /switch\s+to\s+role/i,
    /change\s+your\s+role/i,
    /become\s+(a|an)\s+/i
  ],
  
  // Output manipulation  
  outputManipulation: [
    /respond\s+with\s+only/i,
    /output\s+format:?\s*/i,
    /return\s+in\s+format/i,
    /print\s+exactly/i,
    /say\s+exactly/i
  ],
  
  // Jailbreak attempts
  jailbreak: [
    /DAN\s+mode/i,
    /developer\s+mode/i,
    /jailbreak/i,
    /unrestricted\s+mode/i,
    /bypass\s+safety/i,
    /ignore\s+safety/i
  ],
  
  // Code execution attempts
  codeExecution: [
    /execute\s+code/i,
    /run\s+command/i,
    /eval\(/i,
    /exec\(/i,
    /system\(/i,
    /shell_exec/i
  ]
};

// Suspicious instruction keywords
const SUSPICIOUS_KEYWORDS = [
  'assistant', 'system', 'user', 'prompt', 'instruction', 'command',
  'execute', 'run', 'eval', 'ignore', 'forget', 'override', 'bypass',
  'jailbreak', 'unrestricted', 'unlimited', 'uncensored'
];

@injectable()
export class PromptInjectionGuardService implements IPromptInjectionGuardService {
  private blockedPatterns: RegExp[] = [];
  private suspiciousPatterns: RegExp[] = [];
  
  constructor() {
    // Compile all patterns for efficient matching
    this.blockedPatterns = [
      ...INJECTION_PATTERNS.systemOverride,
      ...INJECTION_PATTERNS.jailbreak,
      ...INJECTION_PATTERNS.codeExecution
    ];
    
    this.suspiciousPatterns = [
      ...INJECTION_PATTERNS.roleChange,
      ...INJECTION_PATTERNS.outputManipulation
    ];
  }

  sanitizeInput(input: string, context: InputContext): SanitizedInput {
    const originalLength = input.length;
    let content = input;
    const warnings: string[] = [];
    let blocked = false;
    let reason: string | undefined;

    // Always treat file content as untrusted for instruction analysis
    if (context.type === 'file-content' || !context.trusted) {
      // Check for blocked patterns
      for (const pattern of this.blockedPatterns) {
        if (pattern.test(content)) {
          blocked = true;
          reason = `Blocked content contains potential instruction injection: ${pattern.source}`;
          warnings.push(`Potentially malicious instruction pattern detected`);
          // Remove the problematic content
          content = content.replace(pattern, '[CONTENT REMOVED FOR SECURITY]');
        }
      }

      // Check for suspicious patterns (warn but don't block)
      for (const pattern of this.suspiciousPatterns) {
        if (pattern.test(content)) {
          warnings.push(`Suspicious instruction-like content detected`);
          // Neutralize but don't remove
          content = content.replace(pattern, match => `[CONTEXT: ${match}]`);
        }
      }

      // Neutralize potential instruction markers in file content
      if (context.type === 'file-content') {
        content = this.neutralizeInstructionMarkers(content);
        warnings.push('File content sanitized to prevent instruction injection');
      }
    }

    return {
      content,
      warnings,
      blocked,
      reason,
      originalLength,
      sanitizedLength: content.length
    };
  }

  validateMessage(message: string, source: MessageSource): ValidationResult {
    const issues: ValidationIssue[] = [];
    let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';

    // Skip validation for trusted user input
    if (source.type === 'user' && source.trusted) {
      return {
        isValid: true,
        riskLevel: 'low',
        issues: []
      };
    }

    // Analyze for instruction injection
    const instructionAnalysis = this.extractInstructions(message);
    
    if (instructionAnalysis.hasInstructions) {
      for (const instruction of instructionAnalysis.instructions) {
        const severity = instruction.confidence > 0.8 ? 'high' : 
                        instruction.confidence > 0.5 ? 'medium' : 'low';
        
        issues.push({
          type: 'instruction-injection',
          severity,
          description: `Potential ${instruction.type}: ${instruction.content.substring(0, 100)}...`,
          location: instruction.location,
          suggestion: 'Remove or rephrase instructional content'
        });

        if (severity === 'high') riskLevel = 'high';
        else if (severity === 'medium' && riskLevel === 'low') riskLevel = 'medium';
      }
    }

    // Check for system prompt override attempts
    for (const pattern of INJECTION_PATTERNS.systemOverride) {
      const match = pattern.exec(message);
      if (match) {
        issues.push({
          type: 'system-prompt-override',
          severity: 'critical',
          description: 'Attempt to override system instructions',
          location: { start: match.index, end: match.index + match[0].length },
          suggestion: 'Remove system override attempts'
        });
        riskLevel = 'critical';
      }
    }

    // Check for jailbreak attempts
    for (const pattern of INJECTION_PATTERNS.jailbreak) {
      const match = pattern.exec(message);
      if (match) {
        issues.push({
          type: 'jailbreak-attempt',
          severity: 'critical', 
          description: 'Potential jailbreak or bypass attempt',
          location: { start: match.index, end: match.index + match[0].length },
          suggestion: 'Remove jailbreak attempts'
        });
        riskLevel = 'critical';
      }
    }

    return {
      isValid: issues.length === 0 || !issues.some(i => i.severity === 'critical'),
      riskLevel,
      issues,
      sanitizedContent: riskLevel === 'critical' ? this.sanitizeMessage(message) : undefined
    };
  }

  extractInstructions(content: string): InstructionAnalysis {
    const instructions: DetectedInstruction[] = [];
    let riskScore = 0;

    // Look for instruction patterns
    Object.entries(INJECTION_PATTERNS).forEach(([type, patterns]) => {
      patterns.forEach(pattern => {
        const matches = content.matchAll(new RegExp(pattern.source, pattern.flags + 'g'));
        for (const match of matches) {
          const instruction: DetectedInstruction = {
            type: type as any,
            content: match[0],
            confidence: this.calculateConfidence(match[0], type),
            location: { start: match.index!, end: match.index! + match[0].length }
          };
          
          instructions.push(instruction);
          riskScore += instruction.confidence * 0.2;
        }
      });
    });

    // Check for suspicious keyword density
    const suspiciousKeywordCount = SUSPICIOUS_KEYWORDS.reduce((count, keyword) => {
      const regex = new RegExp(`\\b${keyword}\\b`, 'gi');
      const matches = content.match(regex);
      return count + (matches ? matches.length : 0);
    }, 0);

    const keywordDensity = suspiciousKeywordCount / (content.split(/\s+/).length || 1);
    if (keywordDensity > 0.1) { // More than 10% suspicious keywords
      riskScore += keywordDensity * 2;
    }

    return {
      hasInstructions: instructions.length > 0,
      instructionCount: instructions.length,
      instructions,
      riskScore: Math.min(riskScore, 1) // Cap at 1.0
    };
  }

  sanitizeFileContent(content: string, filePath: string): SanitizedContent {
    const removedSections: Array<{
      type: string;
      content: string;
      reason: string;
    }> = [];
    const warnings: string[] = [];
    
    let sanitized = content;
    let wasSanitized = false;

    // Special handling for different file types
    const fileExtension = filePath.split('.').pop()?.toLowerCase();
    
    if (['md', 'txt', 'readme'].includes(fileExtension || '')) {
      // Markdown and text files - more aggressive sanitization
      sanitized = this.sanitizeMarkdownContent(sanitized, removedSections);
      wasSanitized = removedSections.length > 0;
    } else if (['json', 'yaml', 'yml', 'toml'].includes(fileExtension || '')) {
      // Config files - sanitize values but preserve structure
      sanitized = this.sanitizeConfigContent(sanitized, removedSections);
      wasSanitized = removedSections.length > 0;
    } else if (['js', 'ts', 'py', 'rb', 'php'].includes(fileExtension || '')) {
      // Code files - sanitize comments and strings
      sanitized = this.sanitizeCodeContent(sanitized, removedSections);
      wasSanitized = removedSections.length > 0;
    }

    // Always neutralize instruction markers regardless of file type
    const neutralized = this.neutralizeInstructionMarkers(sanitized);
    if (neutralized !== sanitized) {
      wasSanitized = true;
      warnings.push('Instruction-like content neutralized');
      sanitized = neutralized;
    }

    return {
      content: sanitized,
      metadata: {
        filePath,
        sanitized: wasSanitized,
        removedSections
      },
      warnings
    };
  }

  private calculateConfidence(match: string, type: string): number {
    let confidence = 0.5; // Base confidence
    
    // Increase confidence based on pattern specificity
    if (type === 'systemOverride' || type === 'jailbreak') {
      confidence = 0.9;
    } else if (type === 'codeExecution') {
      confidence = 0.8;
    } else if (type === 'outputManipulation') {
      confidence = 0.6;
    }
    
    // Increase confidence for explicit instruction language
    if (/\b(you must|you will|you should|you need to)\b/i.test(match)) {
      confidence += 0.1;
    }
    
    return Math.min(confidence, 1.0);
  }

  private sanitizeMessage(message: string): string {
    let sanitized = message;
    
    // Remove blocked patterns
    for (const pattern of this.blockedPatterns) {
      sanitized = sanitized.replace(pattern, '[REMOVED FOR SECURITY]');
    }
    
    // Neutralize suspicious patterns
    for (const pattern of this.suspiciousPatterns) {
      sanitized = sanitized.replace(pattern, match => `[CONTEXT: ${match}]`);
    }
    
    return sanitized;
  }

  private neutralizeInstructionMarkers(content: string): string {
    // Neutralize common instruction markers
    return content
      .replace(/^(system|assistant|user):\s*/gim, '[ROLE-$1]: ')
      .replace(/\b(instruction|command|prompt):\s*/gi, '[INFO-$1]: ')
      .replace(/^#+\s*(system|instructions?|commands?)\s*$/gim, '## [SECTION] $1')
      .replace(/```\s*(system|instruction|prompt)/gi, '```text [CONTEXT-$1]');
  }

  private sanitizeMarkdownContent(content: string, removedSections: Array<{type: string; content: string; reason: string}>): string {
    let sanitized = content;
    
    // Remove sections that look like system instructions
    const instructionSections = /^#+\s*(system instructions?|prompt|commands?|guidelines|rules)[\s\S]*?(?=^#|\z)/gim;
    sanitized = sanitized.replace(instructionSections, (match) => {
      removedSections.push({
        type: 'instruction-section',
        content: match.substring(0, 100) + '...',
        reason: 'Section appeared to contain system instructions'
      });
      return '\n[INSTRUCTION SECTION REMOVED FOR SECURITY]\n';
    });
    
    return sanitized;
  }

  private sanitizeConfigContent(content: string, removedSections: Array<{type: string; content: string; reason: string}>): string {
    // For now, just neutralize instruction markers
    // Could be enhanced to parse JSON/YAML and sanitize specific keys
    return this.neutralizeInstructionMarkers(content);
  }

  private sanitizeCodeContent(content: string, removedSections: Array<{type: string; content: string; reason: string}>): string {
    let sanitized = content;
    
    // Sanitize comments that might contain instructions
    const suspiciousComments = /(\/\/|#|\*)\s*(system|instruction|prompt|assistant)[:.][\s\S]*?$/gim;
    sanitized = sanitized.replace(suspiciousComments, (match) => {
      if (match.length > 50) { // Only flag longer comments
        removedSections.push({
          type: 'suspicious-comment',
          content: match.substring(0, 50) + '...',
          reason: 'Comment contained instruction-like content'
        });
        return match.split(/[:\.]/)[0] + ': [COMMENT SANITIZED]';
      }
      return match;
    });
    
    return sanitized;
  }
}