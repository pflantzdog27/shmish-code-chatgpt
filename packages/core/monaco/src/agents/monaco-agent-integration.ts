import { 
  CodeActionContext, 
  AgentResponse,
  MonacoEditorInstance 
} from '../types/index.js';
import { UnifiedPatch, PatchManager } from '@shmish-code/patch';

export interface AgentIntegrationConfig {
  agentServiceUrl?: string;
  timeout?: number;
  enableCaching?: boolean;
  batchRequests?: boolean;
  maxRetries?: number;
}

export class MonacoAgentIntegration {
  private config: Required<AgentIntegrationConfig>;
  private patchManager: PatchManager;
  private requestCache = new Map<string, AgentResponse>();
  private pendingRequests = new Map<string, Promise<AgentResponse>>();

  constructor(config: AgentIntegrationConfig = {}) {
    this.config = {
      agentServiceUrl: '/api/agent',
      timeout: 30000,
      enableCaching: true,
      batchRequests: false,
      maxRetries: 2,
      ...config
    };
    
    this.patchManager = new PatchManager();
  }

  /**
   * Explain code using agent service
   */
  async explainCode(context: CodeActionContext): Promise<{
    explanation: string;
    patch?: UnifiedPatch;
    suggestions?: string[];
  }> {
    const cacheKey = this.getCacheKey('explain', context);
    
    if (this.config.enableCaching && this.requestCache.has(cacheKey)) {
      const cached = this.requestCache.get(cacheKey)!;
      return {
        explanation: cached.content,
        suggestions: cached.suggestions
      };
    }

    const prompt = this.buildExplainPrompt(context);
    const response = await this.callAgent('explain', prompt, context);
    
    if (this.config.enableCaching) {
      this.requestCache.set(cacheKey, response);
    }

    return {
      explanation: response.content,
      suggestions: response.suggestions
    };
  }

  /**
   * Refactor code using agent service and return patch
   */
  async refactorCode(context: CodeActionContext): Promise<{
    explanation: string;
    patch: UnifiedPatch;
    preview: string;
  }> {
    const cacheKey = this.getCacheKey('refactor', context);
    
    // Check if we have a pending request for the same context
    if (this.pendingRequests.has(cacheKey)) {
      const response = await this.pendingRequests.get(cacheKey)!;
      return this.processRefactorResponse(response, context);
    }

    const prompt = this.buildRefactorPrompt(context);
    const requestPromise = this.callAgent('refactor', prompt, context);
    this.pendingRequests.set(cacheKey, requestPromise);

    try {
      const response = await requestPromise;
      return this.processRefactorResponse(response, context);
    } finally {
      this.pendingRequests.delete(cacheKey);
    }
  }

  /**
   * Generate unit test using agent service
   */
  async generateUnitTest(context: CodeActionContext): Promise<{
    explanation: string;
    patch: UnifiedPatch;
    testFilePath: string;
  }> {
    const prompt = this.buildUnitTestPrompt(context);
    const response = await this.callAgent('generate_test', prompt, context);
    
    const testFilePath = this.getTestFilePath(context.filePath, context.language);
    
    // Create patch for test file
    const patch = this.patchManager.createPatch(
      testFilePath,
      '', // New file
      response.content,
      { normalizeLineEndings: true }
    );

    return {
      explanation: `Generated unit test for ${context.selection.text.slice(0, 50)}...`,
      patch,
      testFilePath
    };
  }

  /**
   * Generate documentation using agent service
   */
  async generateDocstring(context: CodeActionContext): Promise<{
    explanation: string;
    patch: UnifiedPatch;
    preview: string;
  }> {
    const prompt = this.buildDocstringPrompt(context);
    const response = await this.callAgent('generate_docstring', prompt, context);
    
    // Insert docstring before the selected code
    const docstring = this.formatDocstring(response.content, context.language);
    const modifiedContent = this.insertDocstring(context.selection.text, docstring, context.language);
    
    const patch = this.patchManager.createPatch(
      context.filePath,
      context.selection.text,
      modifiedContent,
      { contextLines: 3 }
    );

    return {
      explanation: 'Added comprehensive documentation',
      patch,
      preview: modifiedContent
    };
  }

  /**
   * Fix error using agent service
   */
  async fixError(context: CodeActionContext): Promise<{
    explanation: string;
    patch: UnifiedPatch;
    preview: string;
    confidence: number;
  }> {
    const prompt = this.buildFixErrorPrompt(context);
    const response = await this.callAgent('fix_error', prompt, context);
    
    const patch = this.patchManager.createPatch(
      context.filePath,
      context.selection.text,
      response.content,
      { contextLines: 5 }
    );

    // Calculate confidence based on response quality
    const confidence = this.calculateFixConfidence(context.selection.text, response.content);

    return {
      explanation: 'Applied error fix',
      patch,
      preview: response.content,
      confidence
    };
  }

  /**
   * Batch multiple agent requests for efficiency
   */
  async batchAgentRequests(requests: Array<{
    type: string;
    context: CodeActionContext;
    prompt: string;
  }>): Promise<AgentResponse[]> {
    if (!this.config.batchRequests) {
      return Promise.all(requests.map(req => 
        this.callAgent(req.type, req.prompt, req.context)
      ));
    }

    // Implement batched API call
    try {
      const response = await fetch(`${this.config.agentServiceUrl}/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
        signal: AbortSignal.timeout(this.config.timeout)
      });

      if (!response.ok) {
        throw new Error(`Batch request failed: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Batch request failed:', error);
      // Fallback to individual requests
      return Promise.all(requests.map(req => 
        this.callAgent(req.type, req.prompt, req.context)
      ));
    }
  }

  /**
   * Apply agent-generated patch to editor
   */
  async applyAgentPatch(
    instance: MonacoEditorInstance,
    patch: UnifiedPatch,
    options: {
      preview?: boolean;
      requireConfirmation?: boolean;
      backup?: boolean;
    } = {}
  ): Promise<{
    success: boolean;
    backupPath?: string;
    error?: string;
  }> {
    try {
      // Safety check
      const safetyResult = await this.patchManager.checkSafety(patch);
      
      if (!safetyResult.safe && !options.requireConfirmation) {
        return {
          success: false,
          error: `Safety check failed: ${safetyResult.warnings.map(w => w.message).join(', ')}`
        };
      }

      // Create backup if requested
      let backupPath: string | undefined;
      if (options.backup) {
        try {
          // Note: createBackup would need to be implemented in PatchManager
          // For now, we'll skip this functionality
          console.log('Backup requested but not yet implemented');
        } catch (error) {
          console.warn('Failed to create backup:', error);
        }
      }

      // Apply patch
      const result = await this.patchManager.applyPatch(
        patch,
        patch.hunks.map(h => h.id),
        { requireConfirmation: options.requireConfirmation }
      );

      if (!result.success) {
        return {
          success: false,
          error: result.errors.join(', '),
          backupPath
        };
      }

      // Update editor content
      instance.model.setValue(result.finalContent);

      return {
        success: true,
        backupPath
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Build prompts for different operations
   */
  private buildExplainPrompt(context: CodeActionContext): string {
    return `Explain this ${context.language} code in detail:

**File:** ${context.filePath}
**Lines:** ${context.selection.startLine}-${context.selection.endLine}

\`\`\`${context.language}
${context.selection.text}
\`\`\`

**Context:**
\`\`\`${context.language}
${this.getContextWindow(context, 5)}
\`\`\`

Please provide:
1. What this code does
2. How it works step by step
3. Key concepts and patterns used
4. Potential issues or improvements
5. Related best practices

Keep the explanation clear and educational.`;
  }

  private buildRefactorPrompt(context: CodeActionContext): string {
    return `Refactor this ${context.language} code for better readability and maintainability:

**File:** ${context.filePath}
**Lines:** ${context.selection.startLine}-${context.selection.endLine}

\`\`\`${context.language}
${context.selection.text}
\`\`\`

**Context:**
\`\`\`${context.language}
${this.getContextWindow(context, 10)}
\`\`\`

Requirements:
- Maintain exact same functionality
- Improve code clarity and structure
- Follow ${context.language} best practices
- Extract functions if beneficial
- Improve variable naming
- Add comments where helpful

Return only the refactored code without explanations.`;
  }

  private buildUnitTestPrompt(context: CodeActionContext): string {
    return `Generate comprehensive unit tests for this ${context.language} code:

**File:** ${context.filePath}
**Function/Class:** Lines ${context.selection.startLine}-${context.selection.endLine}

\`\`\`${context.language}
${context.selection.text}
\`\`\`

**Context:**
\`\`\`${context.language}
${this.getContextWindow(context, 8)}
\`\`\`

Please provide:
1. Complete test file with proper imports
2. Test cases for normal functionality
3. Edge cases and boundary conditions
4. Error condition tests
5. Mock objects for dependencies if needed
6. Descriptive test names following conventions

Use the standard testing framework for ${context.language}.`;
  }

  private buildDocstringPrompt(context: CodeActionContext): string {
    return `Generate comprehensive documentation for this ${context.language} code:

**File:** ${context.filePath}
**Code:** Lines ${context.selection.startLine}-${context.selection.endLine}

\`\`\`${context.language}
${context.selection.text}
\`\`\`

**Context:**
\`\`\`${context.language}
${this.getContextWindow(context, 5)}
\`\`\`

Please provide:
1. Function/class description
2. Parameter descriptions with types
3. Return value description
4. Usage examples if applicable
5. Important notes or warnings
6. Related functions or concepts

Use the standard documentation format for ${context.language}.
Return only the docstring/comment block without the original code.`;
  }

  private buildFixErrorPrompt(context: CodeActionContext): string {
    return `Fix the error or issue in this ${context.language} code:

**File:** ${context.filePath}
**Problematic Code:** Lines ${context.selection.startLine}-${context.selection.endLine}

\`\`\`${context.language}
${context.selection.text}
\`\`\`

**Context:**
\`\`\`${context.language}
${this.getContextWindow(context, 8)}
\`\`\`

Please:
1. Identify the specific issue
2. Provide the corrected code
3. Ensure the fix maintains original intent
4. Handle edge cases appropriately
5. Follow language best practices

Return only the corrected code without explanations.`;
  }

  /**
   * Core agent service call
   */
  private async callAgent(
    type: string,
    prompt: string,
    context: CodeActionContext,
    retryCount = 0
  ): Promise<AgentResponse> {
    try {
      const response = await fetch(this.config.agentServiceUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          prompt,
          context: {
            filePath: context.filePath,
            language: context.language,
            selection: context.selection
          }
        }),
        signal: AbortSignal.timeout(this.config.timeout)
      });

      if (!response.ok) {
        throw new Error(`Agent service returned ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      if (retryCount < this.config.maxRetries) {
        console.warn(`Agent request failed, retrying... (${retryCount + 1}/${this.config.maxRetries})`);
        await this.delay(1000 * (retryCount + 1)); // Exponential backoff
        return this.callAgent(type, prompt, context, retryCount + 1);
      }

      console.error('Agent service call failed:', error);
      return this.getFallbackResponse(type);
    }
  }

  /**
   * Helper methods
   */
  private processRefactorResponse(response: AgentResponse, context: CodeActionContext): {
    explanation: string;
    patch: UnifiedPatch;
    preview: string;
  } {
    const patch = this.patchManager.createPatch(
      context.filePath,
      context.selection.text,
      response.content,
      { contextLines: 3 }
    );

    return {
      explanation: 'Refactored code for better readability and maintainability',
      patch,
      preview: response.content
    };
  }

  private getContextWindow(context: CodeActionContext, lines: number): string {
    const allLines = context.fullContent.split('\n');
    const startLine = Math.max(0, context.selection.startLine - lines - 1);
    const endLine = Math.min(allLines.length, context.selection.endLine + lines);
    
    return allLines
      .slice(startLine, endLine)
      .map((line, index) => {
        const lineNumber = startLine + index + 1;
        const marker = lineNumber >= context.selection.startLine && 
                      lineNumber <= context.selection.endLine ? '→ ' : '  ';
        return `${marker}${lineNumber}: ${line}`;
      })
      .join('\n');
  }

  private getCacheKey(operation: string, context: CodeActionContext): string {
    return `${operation}:${context.filePath}:${context.selection.startLine}:${context.selection.endLine}:${this.hashString(context.selection.text)}`;
  }

  private hashString(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString();
  }

  private getTestFilePath(filePath: string, language: string): string {
    const ext = filePath.split('.').pop();
    const baseName = filePath.replace(/\.[^/.]+$/, '');
    
    const testExtensions = {
      typescript: '.test.ts',
      javascript: '.test.js',
      python: '_test.py',
      java: 'Test.java',
      csharp: '.Tests.cs'
    };
    
    const testExt = testExtensions[language as keyof typeof testExtensions] || `.test.${ext}`;
    return `${baseName}${testExt}`;
  }

  private formatDocstring(content: string, language: string): string {
    switch (language) {
      case 'python':
        return `"""${content}"""`;
      case 'javascript':
      case 'typescript':
        return content.split('\n').map(line => ` * ${line}`).join('\n');
      default:
        return content.split('\n').map(line => `// ${line}`).join('\n');
    }
  }

  private insertDocstring(originalCode: string, docstring: string, language: string): string {
    const lines = originalCode.split('\n');
    const indentation = this.getIndentation(lines[0]);
    
    const formattedDocstring = docstring
      .split('\n')
      .map(line => indentation + line)
      .join('\n');
    
    return formattedDocstring + '\n' + originalCode;
  }

  private getIndentation(line: string): string {
    const match = line.match(/^(\s*)/);
    return match ? match[1] : '';
  }

  private calculateFixConfidence(original: string, fixed: string): number {
    if (original === fixed) return 0;
    
    const originalLines = original.split('\n').length;
    const fixedLines = fixed.split('\n').length;
    const sizeChange = Math.abs(fixedLines - originalLines) / originalLines;
    
    // Simple heuristic: smaller changes = higher confidence
    return Math.max(0.1, 1 - Math.min(sizeChange, 0.9));
  }

  private getFallbackResponse(type: string): AgentResponse {
    const fallbacks = {
      explain: 'Unable to generate explanation at this time.',
      refactor: 'Unable to refactor code at this time.',
      generate_test: 'Unable to generate unit tests at this time.',
      generate_docstring: 'Unable to generate documentation at this time.',
      fix_error: 'Unable to suggest error fixes at this time.'
    };
    
    return {
      type: type as any,
      content: fallbacks[type as keyof typeof fallbacks] || 'Service unavailable.',
      suggestions: []
    };
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Clean up resources
   */
  dispose(): void {
    this.requestCache.clear();
    this.pendingRequests.clear();
    this.patchManager.cleanupBackups();
  }
}