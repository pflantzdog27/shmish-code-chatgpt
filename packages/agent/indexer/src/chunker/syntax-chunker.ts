import Parser from 'tree-sitter';
// Note: Tree-sitter language parsers would need to be properly imported
// For now, we'll use a mock approach that can be replaced with actual parsers

import { Chunk, FileInfo, SyntaxNode } from '../types/index.js';

interface LanguageParser {
  parse(content: string): SyntaxNode[];
  getImportantNodeTypes(): string[];
}

export class SyntaxAwareChunker {
  private maxChunkSize: number;
  private overlap: number;
  private parsers: Map<string, LanguageParser> = new Map();

  constructor(maxChunkSize: number = 1000, overlap: number = 200) {
    this.maxChunkSize = maxChunkSize;
    this.overlap = overlap;
    this.initializeParsers();
  }

  /**
   * Chunk file content using syntax-aware splitting
   */
  async chunkFile(fileInfo: FileInfo, content: string): Promise<Chunk[]> {
    const parser = this.parsers.get(fileInfo.language);
    
    if (!parser) {
      // Fall back to simple text chunking for unsupported languages
      return this.chunkText(content, fileInfo.language);
    }

    try {
      const syntaxNodes = parser.parse(content);
      return this.chunkBySyntax(content, syntaxNodes, fileInfo.language);
    } catch (error) {
      console.warn(`Syntax parsing failed for ${fileInfo.path}, falling back to text chunking:`, error);
      return this.chunkText(content, fileInfo.language);
    }
  }

  /**
   * Chunk by syntax tree, preserving semantic boundaries
   */
  private chunkBySyntax(content: string, nodes: SyntaxNode[], language: string): Chunk[] {
    const chunks: Chunk[] = [];
    const lines = content.split('\n');
    
    // Group nodes by semantic importance
    const importantNodes = this.getImportantNodes(nodes, language);
    
    for (const node of importantNodes) {
      const nodeContent = this.extractNodeContent(content, node);
      
      if (nodeContent.length <= this.maxChunkSize) {
        // Node fits in one chunk
        chunks.push(this.createChunk(
          nodeContent,
          node,
          language,
          chunks.length
        ));
      } else {
        // Split large node into smaller chunks
        const subChunks = this.splitLargeNode(nodeContent, node, language, chunks.length);
        chunks.push(...subChunks);
      }
    }

    // Handle remaining content that wasn't captured by important nodes
    const uncapturedRanges = this.findUncapturedRanges(content, importantNodes);
    for (const range of uncapturedRanges) {
      const rangeContent = content.slice(range.start, range.end);
      if (rangeContent.trim().length > 50) { // Skip very small content
        const subChunks = this.chunkText(rangeContent, language, chunks.length);
        chunks.push(...subChunks);
      }
    }

    return this.optimizeChunks(chunks);
  }

  /**
   * Simple text-based chunking for unsupported languages
   */
  private chunkText(content: string, language: string, startId: number = 0): Chunk[] {
    const chunks: Chunk[] = [];
    const lines = content.split('\n');
    let currentContent = '';
    let startLine = 0;
    let startChar = 0;
    let currentChar = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineWithNewline = line + (i < lines.length - 1 ? '\n' : '');
      
      if (currentContent.length + lineWithNewline.length > this.maxChunkSize && currentContent.length > 0) {
        // Create chunk
        chunks.push({
          id: `${startId + chunks.length}`,
          content: currentContent.trim(),
          startLine: startLine + 1, // 1-based line numbers
          endLine: i,
          startChar,
          endChar: currentChar,
          language,
          chunkType: 'block',
        });

        // Start new chunk with overlap
        const overlapLines = this.calculateOverlapLines(currentContent);
        if (overlapLines > 0) {
          const overlapContent = lines.slice(Math.max(0, i - overlapLines), i).join('\n');
          currentContent = overlapContent + '\n';
          startLine = Math.max(0, i - overlapLines);
        } else {
          currentContent = '';
          startLine = i;
        }
        
        startChar = currentChar - currentContent.length;
      }

      currentContent += lineWithNewline;
      currentChar += lineWithNewline.length;
    }

    // Add final chunk
    if (currentContent.trim().length > 0) {
      chunks.push({
        id: `${startId + chunks.length}`,
        content: currentContent.trim(),
        startLine: startLine + 1,
        endLine: lines.length,
        startChar,
        endChar: currentChar,
        language,
        chunkType: 'block',
      });
    }

    return chunks;
  }

  /**
   * Extract important nodes based on language semantics
   */
  private getImportantNodes(nodes: SyntaxNode[], language: string): SyntaxNode[] {
    const parser = this.parsers.get(language);
    if (!parser) return [];

    const importantTypes = parser.getImportantNodeTypes();
    
    return nodes.filter(node => importantTypes.includes(node.type));
  }

  /**
   * Extract content for a specific syntax node
   */
  private extractNodeContent(content: string, node: SyntaxNode): string {
    const lines = content.split('\n');
    const startLine = Math.max(0, node.startPosition.row - 1); // Include some context
    const endLine = Math.min(lines.length - 1, node.endPosition.row + 1);
    
    return lines.slice(startLine, endLine + 1).join('\n');
  }

  /**
   * Create a chunk from a syntax node
   */
  private createChunk(content: string, node: SyntaxNode, language: string, id: number): Chunk {
    return {
      id: id.toString(),
      content: content.trim(),
      startLine: node.startPosition.row + 1,
      endLine: node.endPosition.row + 1,
      startChar: node.startPosition.column,
      endChar: node.endPosition.column,
      language,
      chunkType: this.mapNodeTypeToChunkType(node.type),
      metadata: {
        nodeType: node.type,
        hasChildren: node.children.length > 0,
      },
    };
  }

  /**
   * Split a large syntax node into smaller chunks
   */
  private splitLargeNode(content: string, node: SyntaxNode, language: string, startId: number): Chunk[] {
    // For very large nodes, fall back to text chunking but preserve some metadata
    const textChunks = this.chunkText(content, language, startId);
    
    return textChunks.map(chunk => ({
      ...chunk,
      metadata: {
        ...chunk.metadata,
        parentNodeType: node.type,
        isPartialNode: true,
      },
    }));
  }

  /**
   * Find content ranges not captured by important nodes
   */
  private findUncapturedRanges(content: string, nodes: SyntaxNode[]): Array<{ start: number; end: number }> {
    const ranges: Array<{ start: number; end: number }> = [];
    let lastEnd = 0;

    // Sort nodes by position
    const sortedNodes = [...nodes].sort((a, b) => {
      if (a.startPosition.row !== b.startPosition.row) {
        return a.startPosition.row - b.startPosition.row;
      }
      return a.startPosition.column - b.startPosition.column;
    });

    for (const node of sortedNodes) {
      const nodeStart = this.positionToOffset(content, node.startPosition);
      const nodeEnd = this.positionToOffset(content, node.endPosition);

      if (nodeStart > lastEnd) {
        ranges.push({ start: lastEnd, end: nodeStart });
      }

      lastEnd = Math.max(lastEnd, nodeEnd);
    }

    // Add final range if there's remaining content
    if (lastEnd < content.length) {
      ranges.push({ start: lastEnd, end: content.length });
    }

    return ranges;
  }

  /**
   * Convert position to character offset
   */
  private positionToOffset(content: string, position: { row: number; column: number }): number {
    const lines = content.split('\n');
    let offset = 0;

    for (let i = 0; i < position.row; i++) {
      offset += lines[i].length + 1; // +1 for newline
    }

    return offset + position.column;
  }

  /**
   * Optimize chunks by merging small adjacent ones
   */
  private optimizeChunks(chunks: Chunk[]): Chunk[] {
    const optimized: Chunk[] = [];
    let current: Chunk | null = null;

    for (const chunk of chunks) {
      if (!current) {
        current = { ...chunk };
        continue;
      }

      const combinedLength = current.content.length + chunk.content.length;
      const areAdjacent = chunk.startLine <= current.endLine + 2;

      if (combinedLength <= this.maxChunkSize && areAdjacent && current.language === chunk.language) {
        // Merge chunks
        current.content += '\n' + chunk.content;
        current.endLine = chunk.endLine;
        current.endChar = chunk.endChar;
        current.chunkType = 'block'; // Combined chunks are blocks
      } else {
        optimized.push(current);
        current = { ...chunk };
      }
    }

    if (current) {
      optimized.push(current);
    }

    return optimized;
  }

  /**
   * Calculate how many lines to include for overlap
   */
  private calculateOverlapLines(content: string): number {
    const lines = content.split('\n');
    const overlapChars = Math.min(this.overlap, content.length);
    let charCount = 0;
    
    for (let i = lines.length - 1; i >= 0; i--) {
      charCount += lines[i].length + 1; // +1 for newline
      if (charCount >= overlapChars) {
        return lines.length - i;
      }
    }
    
    return lines.length;
  }

  /**
   * Map syntax node type to chunk type
   */
  private mapNodeTypeToChunkType(nodeType: string): Chunk['chunkType'] {
    const typeMapping: Record<string, Chunk['chunkType']> = {
      'function_declaration': 'function',
      'method_definition': 'method',
      'class_declaration': 'class',
      'interface_declaration': 'interface',
      'type_alias': 'type',
      'module': 'module',
      'comment': 'comment',
    };

    return typeMapping[nodeType] || 'block';
  }

  /**
   * Initialize language-specific parsers
   */
  private initializeParsers(): void {
    // Mock implementations - in production, these would use actual Tree-sitter parsers
    this.parsers.set('typescript', new TypeScriptParser());
    this.parsers.set('javascript', new JavaScriptParser());
    this.parsers.set('python', new PythonParser());
    this.parsers.set('go', new GoParser());
    this.parsers.set('rust', new RustParser());
  }
}

// Mock parser implementations
class TypeScriptParser implements LanguageParser {
  parse(content: string): SyntaxNode[] {
    // Mock implementation - would use actual Tree-sitter parser
    return this.mockParse(content, [
      'function', 'class', 'interface', 'type', 'method', 'export'
    ]);
  }

  getImportantNodeTypes(): string[] {
    return ['function_declaration', 'class_declaration', 'interface_declaration', 'method_definition', 'type_alias'];
  }

  private mockParse(content: string, keywords: string[]): SyntaxNode[] {
    const nodes: SyntaxNode[] = [];
    const lines = content.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const keyword of keywords) {
        if (line.includes(keyword)) {
          nodes.push({
            type: `${keyword}_declaration`,
            startPosition: { row: i, column: 0 },
            endPosition: { row: i + 5, column: line.length }, // Mock end position
            text: lines.slice(i, i + 6).join('\n'),
            children: [],
          });
        }
      }
    }

    return nodes;
  }
}

class JavaScriptParser implements LanguageParser {
  parse(content: string): SyntaxNode[] {
    return new TypeScriptParser().parse(content); // Similar to TS
  }

  getImportantNodeTypes(): string[] {
    return ['function_declaration', 'class_declaration', 'method_definition'];
  }
}

class PythonParser implements LanguageParser {
  parse(content: string): SyntaxNode[] {
    const nodes: SyntaxNode[] = [];
    const lines = content.split('\n');
    const keywords = ['def ', 'class ', 'async def'];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      for (const keyword of keywords) {
        if (line.startsWith(keyword)) {
          nodes.push({
            type: keyword.includes('def') ? 'function_definition' : 'class_definition',
            startPosition: { row: i, column: 0 },
            endPosition: { row: i + 10, column: line.length },
            text: lines.slice(i, i + 11).join('\n'),
            children: [],
          });
        }
      }
    }

    return nodes;
  }

  getImportantNodeTypes(): string[] {
    return ['function_definition', 'class_definition'];
  }
}

class GoParser implements LanguageParser {
  parse(content: string): SyntaxNode[] {
    const nodes: SyntaxNode[] = [];
    const lines = content.split('\n');
    const patterns = ['func ', 'type ', 'struct'];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      for (const pattern of patterns) {
        if (line.startsWith(pattern)) {
          nodes.push({
            type: pattern.includes('func') ? 'function_declaration' : 'type_declaration',
            startPosition: { row: i, column: 0 },
            endPosition: { row: i + 8, column: line.length },
            text: lines.slice(i, i + 9).join('\n'),
            children: [],
          });
        }
      }
    }

    return nodes;
  }

  getImportantNodeTypes(): string[] {
    return ['function_declaration', 'type_declaration'];
  }
}

class RustParser implements LanguageParser {
  parse(content: string): SyntaxNode[] {
    const nodes: SyntaxNode[] = [];
    const lines = content.split('\n');
    const patterns = ['fn ', 'impl ', 'struct ', 'enum ', 'trait '];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      for (const pattern of patterns) {
        if (line.startsWith(pattern) || line.includes(`pub ${pattern}`)) {
          nodes.push({
            type: `${pattern.trim()}_declaration`,
            startPosition: { row: i, column: 0 },
            endPosition: { row: i + 12, column: line.length },
            text: lines.slice(i, i + 13).join('\n'),
            children: [],
          });
        }
      }
    }

    return nodes;
  }

  getImportantNodeTypes(): string[] {
    return ['fn_declaration', 'impl_declaration', 'struct_declaration', 'enum_declaration', 'trait_declaration'];
  }
}