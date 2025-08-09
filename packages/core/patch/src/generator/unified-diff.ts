import { diffLines, createTwoFilesPatch, parsePatch, Change } from 'diff';
import { 
  UnifiedPatch, 
  PatchHunk, 
  PatchLine, 
  PatchStats, 
  PatchMetadata, 
  PatchOptions 
} from '../types/index.js';

export class UnifiedDiffGenerator {
  private static readonly DEFAULT_CONTEXT_LINES = 3;
  private static readonly MAX_HUNK_SIZE = 100;

  static generatePatch(
    filePath: string,
    originalContent: string,
    modifiedContent: string,
    options: PatchOptions = {}
  ): UnifiedPatch {
    // Normalize line endings if requested
    if (options.normalizeLineEndings) {
      originalContent = this.normalizeLineEndings(originalContent);
      modifiedContent = this.normalizeLineEndings(modifiedContent);
    }

    // Generate unified diff using jsdiff
    const patch = createTwoFilesPatch(
      `a/${filePath}`,
      `b/${filePath}`,
      originalContent,
      modifiedContent,
      '',
      '',
      {
        context: options.contextLines || this.DEFAULT_CONTEXT_LINES,
        ignoreWhitespace: options.ignoreWhitespace || false
      }
    );

    // Parse the generated patch
    const parsedPatch = parsePatch(patch)[0];
    
    // Convert to our internal format
    const hunks = this.convertHunks(parsedPatch.hunks);
    const stats = this.calculateStats(hunks);
    const metadata = this.createMetadata(originalContent, modifiedContent, options);

    return {
      id: this.generatePatchId(),
      filePath,
      originalContent,
      modifiedContent,
      hunks,
      stats,
      metadata
    };
  }

  static generateLineDiff(
    originalContent: string,
    modifiedContent: string,
    options: PatchOptions = {}
  ): Change[] {
    return diffLines(originalContent, modifiedContent, {
      ignoreWhitespace: options.ignoreWhitespace || false,
      newlineIsToken: false
    });
  }

  private static convertHunks(diffHunks: any[]): PatchHunk[] {
    return diffHunks.map((hunk, index) => {
      const lines: PatchLine[] = [];
      let oldLine = hunk.oldStart;
      let newLine = hunk.newStart;

      hunk.lines.forEach((line: string) => {
        const type = line[0];
        const content = line.substring(1);
        
        if (type === '+') {
          lines.push({
            type: 'add',
            content,
            newLineNumber: newLine++
          });
        } else if (type === '-') {
          lines.push({
            type: 'remove',
            content,
            oldLineNumber: oldLine++
          });
        } else {
          lines.push({
            type: 'context',
            content,
            oldLineNumber: oldLine++,
            newLineNumber: newLine++
          });
        }
      });

      // Split large hunks for better UX
      if (lines.length > this.MAX_HUNK_SIZE) {
        // For now, keep as single hunk but mark as large
        console.warn(`Large hunk detected: ${lines.length} lines`);
      }

      return {
        id: `hunk_${index}`,
        oldStart: hunk.oldStart,
        oldLines: hunk.oldLines,
        newStart: hunk.newStart,
        newLines: hunk.newLines,
        lines,
        context: this.extractHunkContext(lines)
      };
    });
  }

  private static calculateStats(hunks: PatchHunk[]): PatchStats {
    let additions = 0;
    let deletions = 0;
    let totalLines = 0;

    hunks.forEach(hunk => {
      hunk.lines.forEach(line => {
        totalLines++;
        if (line.type === 'add') additions++;
        if (line.type === 'remove') deletions++;
      });
    });

    return {
      additions,
      deletions,
      changes: additions + deletions,
      totalLines
    };
  }

  private static createMetadata(
    originalContent: string,
    modifiedContent: string,
    options: PatchOptions
  ): PatchMetadata {
    const warnings: string[] = [];
    
    // Check for potential issues
    if (originalContent.length > 100000 || modifiedContent.length > 100000) {
      warnings.push('Large file size may affect performance');
    }

    if (originalContent.includes('\0') || modifiedContent.includes('\0')) {
      warnings.push('Binary file detected - patch may not work correctly');
    }

    // Check line ending consistency - detect if one has CRLF and other doesn't
    const originalHasCRLF = originalContent.includes('\r\n');
    const modifiedHasCRLF = modifiedContent.includes('\r\n');
    const originalHasLF = originalContent.includes('\n') && !originalContent.includes('\r\n');
    const modifiedHasLF = modifiedContent.includes('\n') && !modifiedContent.includes('\r\n');

    if ((originalHasCRLF && modifiedHasLF) || (originalHasLF && modifiedHasCRLF)) {
      warnings.push('Line ending format differs between files');
    }

    return {
      created: new Date(),
      safe: warnings.length === 0,
      warnings
    };
  }

  private static extractHunkContext(lines: PatchLine[]): string {
    // Find the first non-empty context line or the first changed line
    for (const line of lines) {
      if (line.content.trim()) {
        const content = line.content.trim();
        if (content.length > 50) {
          return content.substring(0, 47) + '...';
        }
        return content;
      }
    }
    return 'Empty hunk';
  }

  private static normalizeLineEndings(content: string): string {
    return content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  }

  private static generatePatchId(): string {
    return `patch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  static applyHunks(
    originalContent: string,
    hunks: PatchHunk[],
    acceptedHunkIds: string[]
  ): string {
    const lines = originalContent.split('\n');
    const acceptedHunks = hunks.filter(h => acceptedHunkIds.includes(h.id));
    
    // Sort hunks by line number (reverse order to avoid offset issues)
    acceptedHunks.sort((a, b) => b.oldStart - a.oldStart);
    
    let result = [...lines];
    
    for (const hunk of acceptedHunks) {
      result = this.applyHunk(result, hunk);
    }
    
    return result.join('\n');
  }

  private static applyHunk(lines: string[], hunk: PatchHunk): string[] {
    const result = [...lines];
    let currentIndex = hunk.oldStart - 1; // Convert to 0-based index
    
    // Process patch lines in order
    for (const patchLine of hunk.lines) {
      if (patchLine.type === 'remove') {
        // Remove the line at current index
        result.splice(currentIndex, 1);
        // Don't increment currentIndex since we removed a line
      } else if (patchLine.type === 'add') {
        // Insert the new line at current index
        result.splice(currentIndex, 0, patchLine.content);
        currentIndex++; // Move past the inserted line
      } else if (patchLine.type === 'context') {
        // Context line, just move past it
        currentIndex++;
      }
    }
    
    return result;
  }
}