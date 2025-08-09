import { describe, it, expect, beforeEach } from 'vitest';
import { DiffService } from './diff.js';

describe('DiffService', () => {
  let diffService: DiffService;

  beforeEach(() => {
    diffService = new DiffService();
  });

  describe('createInlineEdit', () => {
    it('should replace lines correctly', () => {
      const original = 'line1\nline2\nline3\nline4';
      const edit = {
        startLine: 2,
        endLine: 3,
        replacement: 'new line 2\nnew line 3',
      };

      const result = diffService.createInlineEdit(original, edit);
      expect(result).toBe('line1\nnew line 2\nnew line 3\nline4');
    });

    it('should handle single line replacement', () => {
      const original = 'line1\nline2\nline3';
      const edit = {
        startLine: 2,
        endLine: 2,
        replacement: 'replaced',
      };

      const result = diffService.createInlineEdit(original, edit);
      expect(result).toBe('line1\nreplaced\nline3');
    });

    it('should throw error for invalid line numbers', () => {
      const original = 'line1\nline2';
      const edit = {
        startLine: 5,
        endLine: 6,
        replacement: 'new',
      };

      expect(() => diffService.createInlineEdit(original, edit)).toThrow('Invalid start line');
    });
  });

  describe('validateEdit', () => {
    it('should validate correct edit', () => {
      const original = 'line1\nline2\nline3';
      const edit = {
        startLine: 1,
        endLine: 2,
        replacement: 'new content',
      };

      const result = diffService.validateEdit(original, edit);
      expect(result.valid).toBe(true);
      expect(result.errors).toBeUndefined();
    });

    it('should detect invalid start line', () => {
      const original = 'line1\nline2';
      const edit = {
        startLine: 0,
        endLine: 1,
        replacement: 'new',
      };

      const result = diffService.validateEdit(original, edit);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Start line must be >= 1');
    });
  });

  describe('previewEdit', () => {
    it('should generate preview with stats', () => {
      const original = 'line1\nline2\nline3';
      const edit = {
        startLine: 2,
        endLine: 2,
        replacement: 'modified line 2\nextra line',
      };

      const preview = diffService.previewEdit(original, edit);
      expect(preview.original).toBe(original);
      expect(preview.modified).toContain('modified line 2');
      expect(preview.stats.additions).toBeGreaterThan(0);
    });
  });
});