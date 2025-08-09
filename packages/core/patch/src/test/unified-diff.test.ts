import { describe, it, expect } from 'vitest';
import { UnifiedDiffGenerator } from '../generator/unified-diff.js';

describe('UnifiedDiffGenerator', () => {
  describe('generatePatch', () => {
    it('should generate patch for simple text changes', () => {
      const original = 'line 1\nline 2\nline 3';
      const modified = 'line 1\nmodified line 2\nline 3';
      
      const patch = UnifiedDiffGenerator.generatePatch(
        'test.txt',
        original,
        modified
      );

      expect(patch.filePath).toBe('test.txt');
      expect(patch.originalContent).toBe(original);
      expect(patch.modifiedContent).toBe(modified);
      expect(patch.hunks).toHaveLength(1);
      expect(patch.stats.additions).toBe(1);
      expect(patch.stats.deletions).toBe(1);
    });

    it('should preserve EOF (end of file) handling', () => {
      const originalWithCRLF = 'line 1\r\nline 2\r\n';
      const modifiedWithLF = 'line 1\nline 2\n';
      
      const patch = UnifiedDiffGenerator.generatePatch(
        'test.txt',
        originalWithCRLF,
        modifiedWithLF
      );

      expect(patch.hunks).toHaveLength(1);
      expect(patch.metadata.warnings).toContain('Line ending format differs between files');
    });

    it('should normalize CRLF/LF line endings when requested', () => {
      const originalCRLF = 'line 1\r\nline 2\r\nline 3';
      const modifiedLF = 'line 1\nmodified line 2\nline 3';
      
      const patch = UnifiedDiffGenerator.generatePatch(
        'test.txt',
        originalCRLF,
        modifiedLF,
        { normalizeLineEndings: true }
      );

      expect(patch.originalContent).toBe('line 1\nline 2\nline 3');
      expect(patch.modifiedContent).toBe(modifiedLF);
    });

    it('should handle binary file detection', () => {
      const binaryContent = 'normal text\x00binary data';
      const normalContent = 'normal text\nmodified';
      
      const patch = UnifiedDiffGenerator.generatePatch(
        'test.txt',
        binaryContent,
        normalContent
      );

      expect(patch.metadata.warnings).toContain('Binary file detected - patch may not work correctly');
      expect(patch.metadata.safe).toBe(false);
    });

    it('should ignore whitespace changes when requested', () => {
      const original = 'line 1\n  line 2\nline 3';
      const modified = 'line 1\n    line 2\nline 3';
      
      const patch = UnifiedDiffGenerator.generatePatch(
        'test.txt',
        original,
        modified,
        { ignoreWhitespace: true }
      );

      expect(patch.hunks).toHaveLength(0);
    });

    it('should set context lines correctly', () => {
      const original = 'line 1\nline 2\nline 3\nline 4\nline 5';
      const modified = 'line 1\nline 2\nMODIFIED\nline 4\nline 5';
      
      const patch = UnifiedDiffGenerator.generatePatch(
        'test.txt',
        original,
        modified,
        { contextLines: 1 }
      );

      const contextLines = patch.hunks[0].lines.filter(l => l.type === 'context');
      expect(contextLines.length).toBeLessThanOrEqual(2); // Before and after
    });
  });

  describe('applyHunks', () => {
    it('should apply selected hunks correctly', () => {
      const original = 'line 1\nline 2\nline 3\nline 4';
      const modified = 'line 1\nmodified 2\nline 3\nmodified 4';
      
      const patch = UnifiedDiffGenerator.generatePatch(
        'test.txt',
        original,
        modified
      );

      // Apply only first hunk
      const result = UnifiedDiffGenerator.applyHunks(
        original,
        patch.hunks,
        [patch.hunks[0].id]
      );

      expect(result).toContain('modified');
    });

    it('should handle multiple hunks in correct order', () => {
      const original = 'line 1\nline 2\nline 3\nline 4\nline 5';
      const modified = 'FIRST\nline 2\nline 3\nline 4\nLAST';
      
      const patch = UnifiedDiffGenerator.generatePatch(
        'test.txt',
        original,
        modified
      );

      const result = UnifiedDiffGenerator.applyHunks(
        original,
        patch.hunks,
        patch.hunks.map(h => h.id)
      );

      expect(result).toBe('FIRST\nline 2\nline 3\nline 4\nLAST');
    });

    it('should handle empty hunk selection', () => {
      const original = 'line 1\nline 2\nline 3';
      const modified = 'modified 1\nmodified 2\nmodified 3';
      
      const patch = UnifiedDiffGenerator.generatePatch(
        'test.txt',
        original,
        modified
      );

      const result = UnifiedDiffGenerator.applyHunks(
        original,
        patch.hunks,
        [] // No hunks selected
      );

      expect(result).toBe(original);
    });
  });

  describe('line diff generation', () => {
    it('should generate line-by-line diff', () => {
      const original = 'line 1\nline 2\nline 3';
      const modified = 'line 1\nmodified line 2\nline 3\nnew line';
      
      const diff = UnifiedDiffGenerator.generateLineDiff(original, modified);

      expect(diff).toBeDefined();
      expect(diff.some(change => change.added)).toBe(true);
      expect(diff.some(change => change.removed)).toBe(true);
    });
  });
});