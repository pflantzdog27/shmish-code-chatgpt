import * as monaco from 'monaco-editor';
import { HoverProvider } from '../types/index.js';

export class HoverManager implements monaco.languages.HoverProvider {
  private integration: any; // MonacoIntegration reference
  private hoverCache = new Map<string, monaco.languages.Hover>();
  private cacheTimeout = 5 * 60 * 1000; // 5 minutes

  constructor(integration: any) {
    this.integration = integration;
  }

  /**
   * Provide hover information
   */
  provideHover(
    model: monaco.editor.ITextModel,
    position: monaco.Position,
    token: monaco.CancellationToken
  ): monaco.languages.ProviderResult<monaco.languages.Hover> {
    
    const word = model.getWordAtPosition(position);
    if (!word) return null;

    const cacheKey = `${model.uri.path}:${position.lineNumber}:${position.column}`;
    const cached = this.hoverCache.get(cacheKey);
    
    if (cached && this.isCacheValid(cached)) {
      return cached;
    }

    // Get context around the hover position
    const range = new monaco.Range(
      position.lineNumber,
      word.startColumn,
      position.lineNumber,
      word.endColumn
    );

    const hover = this.createHoverInfo(model, position, word, range);
    
    if (hover) {
      this.hoverCache.set(cacheKey, hover);
      
      // Auto-cleanup cache
      setTimeout(() => {
        this.hoverCache.delete(cacheKey);
      }, this.cacheTimeout);
    }

    return hover;
  }

  /**
   * Create hover information
   */
  private createHoverInfo(
    model: monaco.editor.ITextModel,
    position: monaco.Position,
    word: monaco.editor.IWordAtPosition,
    range: monaco.Range
  ): monaco.languages.Hover | null {
    
    const contents: monaco.IMarkdownString[] = [];
    const language = model.getLanguageId();
    const wordText = word.word;

    // Add word information
    contents.push({
      value: `**${wordText}** (${language})`,
      isTrusted: true
    });

    // Add contextual information based on language
    const contextInfo = this.getContextualInfo(model, position, wordText, language);
    if (contextInfo) {
      contents.push({
        value: contextInfo,
        isTrusted: true
      });
    }

    // Add quick actions
    const actions = this.getQuickActions(model, position, wordText, language);
    if (actions.length > 0) {
      contents.push({
        value: '---\n**Quick Actions:**\n' + actions.join('\n'),
        isTrusted: true,
        supportHtml: true
      });
    }

    // Add code actions hint
    contents.push({
      value: '*💡 Right-click for more actions*',
      isTrusted: true
    });

    return {
      range,
      contents
    };
  }

  /**
   * Get contextual information about the word
   */
  private getContextualInfo(
    model: monaco.editor.ITextModel,
    position: monaco.Position,
    word: string,
    language: string
  ): string | null {
    
    const line = model.getLineContent(position.lineNumber);
    const fullContent = model.getValue();
    
    // Detect what kind of symbol this is
    const symbolType = this.detectSymbolType(line, word, language);
    
    switch (symbolType) {
      case 'function':
        return this.getFunctionInfo(fullContent, word, language);
      
      case 'variable':
        return this.getVariableInfo(fullContent, word, position.lineNumber, language);
      
      case 'class':
        return this.getClassInfo(fullContent, word, language);
      
      case 'import':
        return this.getImportInfo(line, word, language);
      
      case 'property':
        return this.getPropertyInfo(line, word, language);
      
      default:
        return this.getGeneralInfo(fullContent, word, language);
    }
  }

  /**
   * Detect symbol type
   */
  private detectSymbolType(line: string, word: string, language: string): string {
    // Function detection
    const functionPatterns = {
      typescript: [
        new RegExp(`function\\s+${word}\\s*\\(`),
        new RegExp(`const\\s+${word}\\s*=\\s*\\(`),
        new RegExp(`${word}\\s*\\([^)]*\\)\\s*[=:]`),
      ],
      javascript: [
        new RegExp(`function\\s+${word}\\s*\\(`),
        new RegExp(`const\\s+${word}\\s*=\\s*\\(`),
        new RegExp(`${word}\\s*\\([^)]*\\)\\s*=>`),
      ],
      python: [
        new RegExp(`def\\s+${word}\\s*\\(`),
      ]
    };

    const patterns = functionPatterns[language as keyof typeof functionPatterns] || [];
    if (patterns.some(pattern => pattern.test(line))) {
      return 'function';
    }

    // Class detection
    if (new RegExp(`class\\s+${word}`).test(line)) {
      return 'class';
    }

    // Import detection
    if (line.includes('import') && line.includes(word)) {
      return 'import';
    }

    // Variable detection
    const variablePatterns = [
      new RegExp(`(const|let|var)\\s+${word}`),
      new RegExp(`${word}\\s*[:=]`)
    ];
    
    if (variablePatterns.some(pattern => pattern.test(line))) {
      return 'variable';
    }

    // Property detection (object.property)
    if (new RegExp(`\\w+\\.${word}`).test(line)) {
      return 'property';
    }

    return 'unknown';
  }

  /**
   * Get function information
   */
  private getFunctionInfo(content: string, functionName: string, language: string): string {
    const functionRegex = this.getFunctionRegex(functionName, language);
    const match = content.match(functionRegex);
    
    if (match) {
      const signature = match[0].trim();
      const params = this.extractParameters(signature, language);
      const returnType = this.extractReturnType(signature, language);
      
      let info = `**Function:** \`${functionName}\`\n`;
      if (params.length > 0) {
        info += `**Parameters:** ${params.join(', ')}\n`;
      }
      if (returnType) {
        info += `**Returns:** ${returnType}\n`;
      }
      
      return info;
    }
    
    return `**Function:** \`${functionName}\``;
  }

  /**
   * Get variable information
   */
  private getVariableInfo(
    content: string, 
    variableName: string, 
    currentLine: number, 
    language: string
  ): string {
    const lines = content.split('\n');
    
    // Find variable declaration
    for (let i = 0; i < Math.min(currentLine, lines.length); i++) {
      const line = lines[i];
      const variableRegex = new RegExp(`(const|let|var)\\s+${variableName}\\s*[:=]\\s*(.+)`);
      const match = line.match(variableRegex);
      
      if (match) {
        const [, declarationType, value] = match;
        const inferredType = this.inferType(value, language);
        
        return `**Variable:** \`${variableName}\`\n` +
               `**Declaration:** ${declarationType}\n` +
               `**Type:** ${inferredType}\n` +
               `**Line:** ${i + 1}`;
      }
    }
    
    return `**Variable:** \`${variableName}\``;
  }

  /**
   * Get class information
   */
  private getClassInfo(content: string, className: string, language: string): string {
    const classRegex = new RegExp(`class\\s+${className}[^{]*{`, 'm');
    const match = content.match(classRegex);
    
    if (match) {
      const methods = this.extractClassMethods(content, className, language);
      const properties = this.extractClassProperties(content, className, language);
      
      let info = `**Class:** \`${className}\`\n`;
      if (properties.length > 0) {
        info += `**Properties:** ${properties.length}\n`;
      }
      if (methods.length > 0) {
        info += `**Methods:** ${methods.length}\n`;
      }
      
      return info;
    }
    
    return `**Class:** \`${className}\``;
  }

  /**
   * Get import information
   */
  private getImportInfo(line: string, importName: string, language: string): string {
    const importRegex = /import.*from\s+['"]([^'"]+)['"]/;
    const match = line.match(importRegex);
    
    if (match) {
      const modulePath = match[1];
      return `**Import:** \`${importName}\`\n**From:** ${modulePath}`;
    }
    
    return `**Import:** \`${importName}\``;
  }

  /**
   * Get property information
   */
  private getPropertyInfo(line: string, propertyName: string, language: string): string {
    const objectRegex = new RegExp(`(\\w+)\\.${propertyName}`);
    const match = line.match(objectRegex);
    
    if (match) {
      const objectName = match[1];
      return `**Property:** \`${propertyName}\`\n**Object:** \`${objectName}\``;
    }
    
    return `**Property:** \`${propertyName}\``;
  }

  /**
   * Get general information
   */
  private getGeneralInfo(content: string, word: string, language: string): string {
    const occurrences = (content.match(new RegExp(word, 'g')) || []).length;
    return `**Occurrences:** ${occurrences}`;
  }

  /**
   * Get quick actions for hover
   */
  private getQuickActions(
    model: monaco.editor.ITextModel,
    position: monaco.Position,
    word: string,
    language: string
  ): string[] {
    const actions: string[] = [];
    
    // Always show explain
    actions.push('🧠 [Explain](command:shmish.hover.explain)');
    
    // Show refactor for functions/classes
    const line = model.getLineContent(position.lineNumber);
    if (this.detectSymbolType(line, word, language) in ['function', 'class']) {
      actions.push('⚡ [Refactor](command:shmish.hover.refactor)');
      actions.push('🧪 [Generate Test](command:shmish.hover.test)');
    }
    
    // Show find references
    actions.push('🔍 [Find References](command:shmish.hover.findReferences)');
    
    return actions;
  }

  /**
   * Helper methods
   */
  private getFunctionRegex(functionName: string, language: string): RegExp {
    const patterns = {
      typescript: `(function\\s+${functionName}\\s*\\([^)]*\\)[^{]*|const\\s+${functionName}\\s*=\\s*\\([^)]*\\)\\s*[=:]?[^{]*\\{?)`,
      javascript: `(function\\s+${functionName}\\s*\\([^)]*\\)[^{]*|const\\s+${functionName}\\s*=\\s*\\([^)]*\\)\\s*=>[^{]*\\{?)`,
      python: `def\\s+${functionName}\\s*\\([^)]*\\)[^:]*:`
    };
    
    const pattern = patterns[language as keyof typeof patterns] || `${functionName}\\s*\\([^)]*\\)`;
    return new RegExp(pattern, 'm');
  }

  private extractParameters(signature: string, language: string): string[] {
    const paramMatch = signature.match(/\(([^)]*)\)/);
    if (!paramMatch) return [];
    
    return paramMatch[1]
      .split(',')
      .map(param => param.trim())
      .filter(param => param.length > 0);
  }

  private extractReturnType(signature: string, language: string): string | null {
    if (language === 'typescript') {
      const returnMatch = signature.match(/:\s*([^{=]+)/);
      return returnMatch ? returnMatch[1].trim() : null;
    }
    
    return null;
  }

  private inferType(value: string, language: string): string {
    value = value.trim();
    
    if (value.match(/^['"`]/)) return 'string';
    if (value.match(/^\d+$/)) return 'number';
    if (value.match(/^(true|false)$/)) return 'boolean';
    if (value.match(/^\[/)) return 'array';
    if (value.match(/^\{/)) return 'object';
    if (value.match(/^new\s+\w+/)) return 'instance';
    if (value.match(/^\w+\(/)) return 'function call result';
    
    return 'unknown';
  }

  private extractClassMethods(content: string, className: string, language: string): string[] {
    // Simplified method extraction
    const classMatch = content.match(new RegExp(`class\\s+${className}[^{]*\\{([^}]+)\\}`, 's'));
    if (!classMatch) return [];
    
    const classBody = classMatch[1];
    const methodMatches = classBody.match(/\w+\s*\([^)]*\)\s*[{:]/g) || [];
    
    return methodMatches.map(match => match.replace(/\s*[{:].*$/, '').trim());
  }

  private extractClassProperties(content: string, className: string, language: string): string[] {
    // Simplified property extraction
    const classMatch = content.match(new RegExp(`class\\s+${className}[^{]*\\{([^}]+)\\}`, 's'));
    if (!classMatch) return [];
    
    const classBody = classMatch[1];
    const propertyMatches = classBody.match(/\w+\s*[:=]/g) || [];
    
    return propertyMatches.map(match => match.replace(/\s*[:=].*$/, '').trim());
  }

  private isCacheValid(hover: monaco.languages.Hover): boolean {
    // Simple cache validation - in real implementation would check timestamps
    return true;
  }

  /**
   * Register hover commands
   */
  registerCommands(): void {
    const commands = [
      'shmish.hover.explain',
      'shmish.hover.refactor', 
      'shmish.hover.test',
      'shmish.hover.findReferences'
    ];

    commands.forEach(command => {
      monaco.editor.registerCommand(command, (accessor, ...args) => {
        // Handle hover commands
        console.log(`Executing hover command: ${command}`, args);
      });
    });
  }

  /**
   * Clean up resources
   */
  dispose(): void {
    this.hoverCache.clear();
  }
}