import { 
  AgentResponse, 
  CodeActionContext, 
  CodeActionResult 
} from '../types/index.js';

export class AgentService {
  private baseUrl: string;
  private timeout: number;

  constructor(baseUrl = '/api/agent', timeout = 30000) {
    this.baseUrl = baseUrl;
    this.timeout = timeout;
  }

  /**
   * Explain selected code
   */
  async explainCode(context: CodeActionContext): Promise<AgentResponse> {
    const prompt = this.buildExplainPrompt(context);
    
    return await this.callAgent({
      type: 'explanation',
      context: context,
      prompt: prompt,
      task: 'explain'
    });
  }

  /**
   * Refactor selected code
   */
  async refactorCode(context: CodeActionContext): Promise<AgentResponse> {
    const prompt = this.buildRefactorPrompt(context);
    
    const response = await this.callAgent({
      type: 'refactor',
      context: context,
      prompt: prompt,
      task: 'refactor'
    });

    // Generate patch from the refactored code
    if (response.content && response.content !== context.selection.text) {
      response.patch = this.generatePatch(
        context.selection.text,
        response.content,
        context.filePath,
        context.selection.startLine
      );
    }

    return response;
  }

  /**
   * Generate unit test for selected code
   */
  async generateUnitTest(context: CodeActionContext): Promise<AgentResponse> {
    const prompt = this.buildTestPrompt(context);
    
    const response = await this.callAgent({
      type: 'test',
      context: context,
      prompt: prompt,
      task: 'generate_test'
    });

    // Create patch to add test file or append to existing test
    if (response.content) {
      const testFileName = this.getTestFileName(context.filePath, context.language);
      response.patch = this.generateTestPatch(response.content, testFileName);
    }

    return response;
  }

  /**
   * Generate docstring for selected code
   */
  async generateDocstring(context: CodeActionContext): Promise<AgentResponse> {
    const prompt = this.buildDocstringPrompt(context);
    
    const response = await this.callAgent({
      type: 'docstring',
      context: context,
      prompt: prompt,
      task: 'generate_docstring'
    });

    // Generate patch to insert docstring
    if (response.content) {
      response.patch = this.generateDocstringPatch(
        context.selection.text,
        response.content,
        context.language,
        context.selection.startLine
      );
    }

    return response;
  }

  /**
   * Fix error in selected code
   */
  async fixError(context: CodeActionContext): Promise<AgentResponse> {
    const prompt = this.buildFixPrompt(context);
    
    const response = await this.callAgent({
      type: 'fix',
      context: context,
      prompt: prompt,
      task: 'fix_error'
    });

    // Generate patch for the fix
    if (response.content && response.content !== context.selection.text) {
      response.patch = this.generatePatch(
        context.selection.text,
        response.content,
        context.filePath,
        context.selection.startLine
      );
    }

    return response;
  }

  /**
   * Build explain prompt
   */
  private buildExplainPrompt(context: CodeActionContext): string {
    return `Explain the following ${context.language} code in detail:

File: ${context.filePath}
Lines: ${context.selection.startLine}-${context.selection.endLine}

\`\`\`${context.language}
${context.selection.text}
\`\`\`

Context:
\`\`\`${context.language}
${this.getContextWindow(context)}
\`\`\`

Please explain:
1. What this code does
2. How it works
3. Any patterns or best practices used
4. Potential improvements or concerns

Keep the explanation clear and concise.`;
  }

  /**
   * Build refactor prompt
   */
  private buildRefactorPrompt(context: CodeActionContext): string {
    return `Refactor the following ${context.language} code to improve readability, maintainability, and performance:

File: ${context.filePath}
Lines: ${context.selection.startLine}-${context.selection.endLine}

\`\`\`${context.language}
${context.selection.text}
\`\`\`

Context:
\`\`\`${context.language}
${this.getContextWindow(context)}
\`\`\`

Please provide:
1. Refactored code that maintains the same functionality
2. Brief explanation of changes made
3. Benefits of the refactoring

Focus on:
- Code clarity and readability
- Removing duplication
- Improving naming
- Extracting functions if needed
- Following language best practices`;
  }

  /**
   * Build test generation prompt
   */
  private buildTestPrompt(context: CodeActionContext): string {
    return `Generate comprehensive unit tests for the following ${context.language} code:

File: ${context.filePath}
Lines: ${context.selection.startLine}-${context.selection.endLine}

\`\`\`${context.language}
${context.selection.text}
\`\`\`

Context:
\`\`\`${context.language}
${this.getContextWindow(context)}
\`\`\`

Please provide:
1. Complete test cases covering normal scenarios
2. Edge cases and error conditions
3. Appropriate test framework for ${context.language}
4. Mock objects if needed for dependencies

Follow testing best practices and naming conventions.`;
  }

  /**
   * Build docstring generation prompt
   */
  private buildDocstringPrompt(context: CodeActionContext): string {
    return `Generate appropriate documentation for the following ${context.language} code:

File: ${context.filePath}
Lines: ${context.selection.startLine}-${context.selection.endLine}

\`\`\`${context.language}
${context.selection.text}
\`\`\`

Context:
\`\`\`${context.language}
${this.getContextWindow(context)}
\`\`\`

Please provide:
1. Comprehensive docstring/documentation comment
2. Parameter descriptions
3. Return value description
4. Usage examples if appropriate
5. Any important notes or warnings

Use the standard documentation format for ${context.language}.`;
  }

  /**
   * Build error fix prompt
   */
  private buildFixPrompt(context: CodeActionContext): string {
    return `Fix the error or issue in the following ${context.language} code:

File: ${context.filePath}
Lines: ${context.selection.startLine}-${context.selection.endLine}

\`\`\`${context.language}
${context.selection.text}
\`\`\`

Context:
\`\`\`${context.language}
${this.getContextWindow(context)}
\`\`\`

Please provide:
1. Corrected code
2. Explanation of what was wrong
3. Why this fix resolves the issue

Ensure the fix maintains the original intent while resolving the error.`;
  }

  /**
   * Get context window around selection
   */
  private getContextWindow(context: CodeActionContext, windowSize = 10): string {
    const lines = context.fullContent.split('\n');
    const startLine = Math.max(0, context.selection.startLine - windowSize - 1);
    const endLine = Math.min(lines.length, context.selection.endLine + windowSize);
    
    return lines.slice(startLine, endLine)
      .map((line, index) => {
        const lineNumber = startLine + index + 1;
        const marker = lineNumber >= context.selection.startLine && 
                      lineNumber <= context.selection.endLine ? '→ ' : '  ';
        return `${marker}${lineNumber}: ${line}`;
      })
      .join('\n');
  }

  /**
   * Call agent service
   */
  private async callAgent(request: {
    type: string;
    context: CodeActionContext;
    prompt: string;
    task: string;
  }): Promise<AgentResponse> {
    try {
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(this.timeout)
      });

      if (!response.ok) {
        throw new Error(`Agent service returned ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Agent service call failed:', error);
      
      // Return fallback response
      return {
        type: request.type as any,
        content: this.getFallbackResponse(request.type),
        suggestions: []
      };
    }
  }

  /**
   * Generate unified diff patch
   */
  private generatePatch(
    original: string,
    modified: string,
    filePath: string,
    startLine: number
  ): string {
    // Simple patch generation - in real implementation would use diff library
    const originalLines = original.split('\n');
    const modifiedLines = modified.split('\n');
    
    let patch = `--- a/${filePath}\n+++ b/${filePath}\n`;
    patch += `@@ -${startLine},${originalLines.length} +${startLine},${modifiedLines.length} @@\n`;
    
    // Add removed lines
    originalLines.forEach(line => {
      patch += `-${line}\n`;
    });
    
    // Add added lines
    modifiedLines.forEach(line => {
      patch += `+${line}\n`;
    });
    
    return patch;
  }

  /**
   * Generate test file patch
   */
  private generateTestPatch(testContent: string, testFileName: string): string {
    return `--- /dev/null\n+++ b/${testFileName}\n@@ -0,0 +1,${testContent.split('\n').length} @@\n` +
           testContent.split('\n').map(line => `+${line}`).join('\n');
  }

  /**
   * Generate docstring patch
   */
  private generateDocstringPatch(
    original: string,
    docstring: string,
    language: string,
    startLine: number
  ): string {
    const indentation = this.getIndentation(original);
    const formattedDocstring = this.formatDocstring(docstring, language, indentation);
    const modified = formattedDocstring + '\n' + original;
    
    return this.generatePatch(original, modified, '', startLine);
  }

  /**
   * Get test file name for language
   */
  private getTestFileName(filePath: string, language: string): string {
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

  /**
   * Get indentation from code
   */
  private getIndentation(code: string): string {
    const firstLine = code.split('\n')[0];
    const match = firstLine.match(/^(\s*)/);
    return match ? match[1] : '';
  }

  /**
   * Format docstring for language
   */
  private formatDocstring(docstring: string, language: string, indentation: string): string {
    const indent = (line: string) => indentation + line;
    
    switch (language) {
      case 'python':
        return indent('"""') + '\n' + 
               docstring.split('\n').map(indent).join('\n') + '\n' +
               indent('"""');
      
      case 'javascript':
      case 'typescript':
        return indent('/**') + '\n' + 
               docstring.split('\n').map(line => indent(' * ' + line)).join('\n') + '\n' +
               indent(' */');
      
      default:
        return docstring.split('\n').map(line => indent('// ' + line)).join('\n');
    }
  }

  /**
   * Get fallback response when agent service fails
   */
  private getFallbackResponse(type: string): string {
    const fallbacks = {
      explanation: 'Unable to generate explanation at this time. Please try again later.',
      refactor: 'Unable to generate refactoring suggestions at this time.',
      test: 'Unable to generate unit tests at this time.',
      docstring: 'Unable to generate documentation at this time.',
      fix: 'Unable to suggest error fixes at this time.'
    };
    
    return fallbacks[type as keyof typeof fallbacks] || 'Service temporarily unavailable.';
  }

  /**
   * Clean up resources
   */
  dispose(): void {
    // Clean up any pending requests, websockets, etc.
  }
}