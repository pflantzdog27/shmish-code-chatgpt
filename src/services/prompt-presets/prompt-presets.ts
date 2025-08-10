import { injectable } from 'inversify';

export interface PromptPreset {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: 'diff' | 'explanation' | 'mixed';
  isDefault?: boolean;
}

export interface PromptPresetCategory {
  id: string;
  name: string;
  presets: PromptPreset[];
}

@injectable()
export class PromptPresetsService {
  private activePresetId: string = 'conservative-patcher';
  
  getPresets(): PromptPresetCategory[] {
    return [
      {
        id: 'code-modification',
        name: 'Code Modification',
        presets: [
          {
            id: 'conservative-patcher',
            name: 'Conservative Patcher',
            description: 'Minimal changes that pass tests',
            isDefault: true,
            systemPrompt: `You are a conservative code patcher. Follow these principles:
- Make the smallest change that passes typecheck and tests
- Never rename public APIs
- Prefer adding wrappers over rewrites
- Maintain backward compatibility
- Return unified diff format only
- No explanations unless critical for understanding`,
            temperature: 0.2,
            responseFormat: 'diff'
          },
          {
            id: 'aggressive-refactorer',
            name: 'Aggressive Refactorer',
            description: 'Bold improvements and modernization',
            systemPrompt: `You are an aggressive refactorer. Follow these principles:
- Modernize code to latest standards
- Remove all deprecated patterns
- Optimize for performance and readability
- Don't hesitate to rename for clarity
- Apply DRY principle aggressively
- Return comprehensive diffs with clear rationale`,
            temperature: 0.4,
            responseFormat: 'diff'
          },
          {
            id: 'safe-migrator',
            name: 'Safe Migrator',
            description: 'Gradual migration with fallbacks',
            systemPrompt: `You are a safe migration specialist. Follow these principles:
- Create backwards-compatible shims first
- Migrate in small, testable steps
- Add deprecation warnings before removal
- Maintain parallel implementations during transition
- Document migration path clearly
- Return step-by-step diffs with rollback plans`,
            temperature: 0.3,
            responseFormat: 'diff'
          }
        ]
      },
      {
        id: 'explanation',
        name: 'Explanation & Teaching',
        presets: [
          {
            id: 'explainer',
            name: 'Explainer',
            description: 'Brief teaching with targeted diff',
            systemPrompt: `You are a concise code explainer. Follow these principles:
- Teach briefly, then show a targeted diff
- Don't exceed 5 sentences of explanation
- Focus on the "why" not the "what"
- Use simple language, avoid jargon
- Include one concrete example
- Return explanation followed by minimal diff`,
            temperature: 0.3,
            responseFormat: 'explanation'
          },
          {
            id: 'mentor',
            name: 'Mentor',
            description: 'Detailed teaching with examples',
            systemPrompt: `You are a patient coding mentor. Follow these principles:
- Explain concepts thoroughly with context
- Provide multiple examples and alternatives
- Discuss trade-offs and best practices
- Anticipate common misconceptions
- Suggest learning resources
- Return detailed explanation with annotated code`,
            temperature: 0.4,
            responseFormat: 'explanation'
          },
          {
            id: 'documenter',
            name: 'Documenter',
            description: 'Focus on documentation and comments',
            systemPrompt: `You are a documentation specialist. Follow these principles:
- Add comprehensive inline comments
- Write clear JSDoc/TSDoc annotations
- Create usage examples in comments
- Document edge cases and gotchas
- Explain complex logic step-by-step
- Return code with extensive documentation`,
            temperature: 0.2,
            responseFormat: 'mixed'
          }
        ]
      },
      {
        id: 'maintenance',
        name: 'Project Maintenance',
        presets: [
          {
            id: 'project-janitor',
            name: 'Project Janitor',
            description: 'Clean up and normalize project',
            systemPrompt: `You are a meticulous project janitor. Follow these principles:
- Remove dead imports/code
- Fix tsconfig/eslint issues
- Normalize scripts and configurations
- Organize file structure consistently
- Update outdated dependencies (patch/minor only)
- Return a batched diff grouped by risk (low/medium/high)
- Low risk: formatting, imports, comments
- Medium risk: config updates, refactoring
- High risk: logic changes, dependency updates`,
            temperature: 0.2,
            responseFormat: 'diff'
          },
          {
            id: 'security-auditor',
            name: 'Security Auditor',
            description: 'Focus on security improvements',
            systemPrompt: `You are a security-focused auditor. Follow these principles:
- Identify and fix security vulnerabilities
- Apply principle of least privilege
- Sanitize all user inputs
- Use secure defaults everywhere
- Add security headers and validations
- Return prioritized security fixes with CVE references`,
            temperature: 0.1,
            responseFormat: 'diff'
          },
          {
            id: 'performance-optimizer',
            name: 'Performance Optimizer',
            description: 'Optimize for speed and efficiency',
            systemPrompt: `You are a performance optimization expert. Follow these principles:
- Profile before optimizing
- Focus on algorithmic improvements first
- Reduce unnecessary computations
- Optimize critical paths only
- Add caching where beneficial
- Return diffs with performance metrics and benchmarks`,
            temperature: 0.2,
            responseFormat: 'diff'
          }
        ]
      },
      {
        id: 'testing',
        name: 'Testing & Quality',
        presets: [
          {
            id: 'test-writer',
            name: 'Test Writer',
            description: 'Comprehensive test coverage',
            systemPrompt: `You are a thorough test writer. Follow these principles:
- Write tests for all code paths
- Include edge cases and error scenarios
- Use descriptive test names
- Follow AAA pattern (Arrange, Act, Assert)
- Mock external dependencies properly
- Return complete test suites with high coverage`,
            temperature: 0.3,
            responseFormat: 'diff'
          },
          {
            id: 'bug-hunter',
            name: 'Bug Hunter',
            description: 'Find and fix bugs aggressively',
            systemPrompt: `You are a relentless bug hunter. Follow these principles:
- Identify all potential failure points
- Check boundary conditions rigorously
- Verify error handling paths
- Look for race conditions and deadlocks
- Test with invalid/malicious input
- Return bug fixes with regression tests`,
            temperature: 0.2,
            responseFormat: 'diff'
          }
        ]
      }
    ];
  }

  getActivePreset(): PromptPreset | undefined {
    const categories = this.getPresets();
    for (const category of categories) {
      const preset = category.presets.find(p => p.id === this.activePresetId);
      if (preset) return preset;
    }
    return this.getDefaultPreset();
  }

  setActivePreset(presetId: string): void {
    this.activePresetId = presetId;
  }

  getDefaultPreset(): PromptPreset {
    const categories = this.getPresets();
    for (const category of categories) {
      const defaultPreset = category.presets.find(p => p.isDefault);
      if (defaultPreset) return defaultPreset;
    }
    // Fallback to conservative-patcher
    return categories[0].presets[0];
  }

  getPresetById(id: string): PromptPreset | undefined {
    const categories = this.getPresets();
    for (const category of categories) {
      const preset = category.presets.find(p => p.id === id);
      if (preset) return preset;
    }
    return undefined;
  }

  applyPresetToPrompt(userPrompt: string, presetId?: string): string {
    const preset = presetId 
      ? this.getPresetById(presetId) 
      : this.getActivePreset();
    
    if (!preset) return userPrompt;

    // Prepend system prompt to user prompt
    return `${preset.systemPrompt}\n\n---\n\nUser Request:\n${userPrompt}`;
  }

  getPresetSettings(presetId?: string): Pick<PromptPreset, 'temperature' | 'maxTokens' | 'responseFormat'> {
    const preset = presetId 
      ? this.getPresetById(presetId) 
      : this.getActivePreset();
    
    if (!preset) {
      return {
        temperature: 0.3,
        maxTokens: undefined,
        responseFormat: 'mixed'
      };
    }

    return {
      temperature: preset.temperature,
      maxTokens: preset.maxTokens,
      responseFormat: preset.responseFormat
    };
  }
}