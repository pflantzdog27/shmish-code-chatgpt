import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IChatService } from '../chat/interfaces.js';
import { 
  ChatPreset, 
  CommandCategory, 
  CommandExecutionContext 
} from './interfaces.js';

@injectable()
export class ChatPresetsService {
  constructor(
    @inject(TYPES.ChatService) private chatService: IChatService
  ) {}

  getChatPresets(): ChatPreset[] {
    return [
      {
        id: 'preset.codeReview',
        title: 'Code Review',
        description: 'Perform a thorough code review of the selection',
        category: CommandCategory.ChatPresets,
        icon: '👀',
        keywords: ['review', 'audit', 'quality', 'feedback'],
        context: 'selection',
        temperature: 0.3,
        prompt: `Please perform a comprehensive code review of the provided code. Focus on:

**Code Quality:**
- Readability and maintainability
- Naming conventions and clarity
- Code structure and organization

**Best Practices:**
- Language-specific conventions
- Design patterns usage
- Error handling

**Potential Issues:**
- Performance concerns
- Security vulnerabilities
- Edge cases and bugs

**Suggestions:**
- Refactoring opportunities  
- Alternative approaches
- Testing recommendations

Provide specific, actionable feedback with examples where helpful.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to review');
            }

            const fullPrompt = this.buildContextualPrompt(
              this.getChatPresets()[0].prompt,
              context
            );

            await this.chatService.sendMessage(fullPrompt, {
              provider: 'anthropic'
            });
          }
        }
      },

      {
        id: 'preset.documentation',
        title: 'Generate Documentation',
        description: 'Create comprehensive documentation for the selected code',
        category: CommandCategory.ChatPresets,
        icon: '📚',
        keywords: ['docs', 'documentation', 'comments', 'readme'],
        context: 'selection',
        temperature: 0.2,
        prompt: `Generate comprehensive documentation for the provided code including:

**Overview:**
- Purpose and functionality
- Key features and capabilities

**API Documentation:**
- Function/method signatures
- Parameters and return values
- Usage examples

**Implementation Details:**
- Architecture and design decisions
- Dependencies and requirements
- Configuration options

**Usage Guide:**
- Installation/setup instructions
- Common use cases and examples
- Best practices and recommendations

Format the documentation in Markdown with clear headings, code examples, and proper formatting.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to document');
            }

            const fullPrompt = this.buildContextualPrompt(
              this.getChatPresets()[1].prompt,
              context
            );

            await this.chatService.sendMessage(fullPrompt, {
              provider: 'anthropic'
            });
          }
        }
      },

      {
        id: 'preset.debugAnalysis',
        title: 'Debug Analysis',
        description: 'Analyze code for potential bugs and debugging strategies',
        category: CommandCategory.ChatPresets,
        icon: '🐛',
        keywords: ['debug', 'bugs', 'troubleshoot', 'analysis'],
        context: 'selection',
        temperature: 0.2,
        prompt: `Analyze the provided code for debugging insights:

**Potential Issues:**
- Common bug patterns and antipatterns
- Race conditions and timing issues
- Memory leaks or resource management
- Error handling gaps

**Debugging Strategy:**
- Key points to set breakpoints
- Important variables to watch
- Test scenarios to reproduce issues

**Diagnostic Questions:**
- What inputs might cause failures?
- What assumptions might be incorrect?
- What external dependencies could fail?

**Monitoring & Logging:**
- Suggest logging statements for troubleshooting
- Key metrics to track
- Error reporting improvements

Provide actionable debugging advice with specific code examples.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to analyze for debugging');
            }

            const fullPrompt = this.buildContextualPrompt(
              this.getChatPresets()[2].prompt,
              context
            );

            await this.chatService.sendMessage(fullPrompt, {
              provider: 'anthropic'
            });
          }
        }
      },

      {
        id: 'preset.performance',
        title: 'Performance Optimization',
        description: 'Analyze and suggest performance improvements',
        category: CommandCategory.ChatPresets,
        icon: '⚡',
        keywords: ['performance', 'optimization', 'speed', 'efficiency'],
        context: 'selection',
        temperature: 0.3,
        prompt: `Analyze the provided code for performance optimization opportunities:

**Current Performance Analysis:**
- Algorithmic complexity assessment
- Resource usage patterns
- Bottleneck identification

**Optimization Opportunities:**
- Algorithm improvements
- Data structure optimizations
- Caching strategies
- Lazy loading possibilities

**Memory & Resource Management:**
- Memory usage patterns
- Resource cleanup
- Connection pooling
- Batch processing opportunities

**Framework-Specific Optimizations:**
- Language/framework best practices
- Built-in optimization features
- Third-party performance tools

Provide specific, measurable improvements with before/after code examples and expected performance gains.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to analyze for performance');
            }

            const fullPrompt = this.buildContextualPrompt(
              this.getChatPresets()[3].prompt,
              context
            );

            await this.chatService.sendMessage(fullPrompt, {
              provider: 'anthropic'
            });
          }
        }
      },

      {
        id: 'preset.security',
        title: 'Security Analysis',
        description: 'Analyze code for security vulnerabilities and best practices',
        category: CommandCategory.ChatPresets,
        icon: '🔒',
        keywords: ['security', 'vulnerabilities', 'safety', 'protection'],
        context: 'selection',
        temperature: 0.2,
        prompt: `Perform a security analysis of the provided code:

**Vulnerability Assessment:**
- Common security vulnerabilities (OWASP Top 10)
- Input validation and sanitization
- Authentication and authorization flaws
- Data exposure risks

**Security Best Practices:**
- Secure coding patterns
- Encryption and data protection
- Access control implementation
- Error handling that doesn't leak information

**Risk Assessment:**
- High, medium, low risk categorization
- Impact assessment for each issue
- Likelihood of exploitation

**Remediation:**
- Specific fix recommendations
- Security libraries and tools
- Best practice implementations
- Testing strategies for security

Focus on actionable security improvements with code examples and industry best practices.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to analyze for security');
            }

            const fullPrompt = this.buildContextualPrompt(
              this.getChatPresets()[4].prompt,
              context
            );

            await this.chatService.sendMessage(fullPrompt, {
              provider: 'anthropic'
            });
          }
        }
      },

      {
        id: 'preset.refactor',
        title: 'Refactoring Suggestions',
        description: 'Suggest refactoring improvements for cleaner code',
        category: CommandCategory.ChatPresets,
        icon: '🔧',
        keywords: ['refactor', 'clean', 'improve', 'restructure'],
        context: 'selection',
        temperature: 0.3,
        prompt: `Analyze the provided code and suggest refactoring improvements:

**Code Structure:**
- Function/method decomposition
- Class design and single responsibility
- Module organization and coupling
- Abstraction opportunities

**Code Quality:**
- Eliminate code duplication (DRY)
- Improve naming conventions
- Simplify complex logic
- Remove dead code

**Design Patterns:**
- Applicable design patterns
- Anti-pattern identification
- Architectural improvements
- Dependency injection opportunities

**Maintainability:**
- Testability improvements
- Configuration externalization
- Error handling consistency
- Documentation needs

Provide specific refactoring steps with before/after code examples and explanations of the benefits.`,
        handler: {
          execute: async (context) => {
            if (!context?.selection) {
              throw new Error('Please select code to refactor');
            }

            const fullPrompt = this.buildContextualPrompt(
              this.getChatPresets()[5].prompt,
              context
            );

            await this.chatService.sendMessage(fullPrompt, {
              provider: 'anthropic'
            });
          }
        }
      }
    ];
  }

  private buildContextualPrompt(
    basePrompt: string,
    context: CommandExecutionContext
  ): string {
    let prompt = basePrompt + '\n\n';

    if (context.currentFile) {
      prompt += `**File**: ${context.currentFile}\n\n`;
    }

    if (context.selection) {
      prompt += `**Selected Code**:\n\`\`\`\n${context.selection}\n\`\`\`\n\n`;
    }

    if (context.cursorPosition) {
      prompt += `**Cursor Position**: Line ${context.cursorPosition.line}, Column ${context.cursorPosition.column}\n\n`;
    }

    return prompt;
  }
}