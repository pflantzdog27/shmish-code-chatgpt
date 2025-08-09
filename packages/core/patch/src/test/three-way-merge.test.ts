import { describe, it, expect } from 'vitest';
import { ThreeWayMerge } from '../merge/three-way-merge.js';

describe('ThreeWayMerge', () => {
  describe('merge', () => {
    it('should merge non-conflicting changes', () => {
      const base = 'line 1\nline 2\nline 3';
      const ours = 'modified 1\nline 2\nline 3';
      const theirs = 'line 1\nline 2\nmodified 3';
      
      const result = ThreeWayMerge.merge(base, ours, theirs);

      expect(result.success).toBe(true);
      expect(result.conflicts).toHaveLength(0);
      expect(result.content).toBe('modified 1\nline 2\nmodified 3');
    });

    it('should detect conflicts when both sides change same line', () => {
      const base = 'line 1\nline 2\nline 3';
      const ours = 'line 1\nour change\nline 3';
      const theirs = 'line 1\ntheir change\nline 3';
      
      const result = ThreeWayMerge.merge(base, ours, theirs);

      expect(result.success).toBe(false);
      expect(result.conflicts).toHaveLength(1);
      expect(result.content).toContain('<<<<<<< ours');
      expect(result.content).toContain('our change');
      expect(result.content).toContain('=======');
      expect(result.content).toContain('their change');
      expect(result.content).toContain('>>>>>>> theirs');
    });

    it('should auto-resolve identical changes', () => {
      const base = 'line 1\nline 2\nline 3';
      const ours = 'line 1\nsame change\nline 3';
      const theirs = 'line 1\nsame change\nline 3';
      
      const result = ThreeWayMerge.merge(base, ours, theirs);

      expect(result.success).toBe(true);
      expect(result.conflicts).toHaveLength(0);
      expect(result.content).toBe('line 1\nsame change\nline 3');
      expect(result.stats.autoResolved).toBe(1);
    });

    it('should favor ours when requested', () => {
      const base = 'line 1\nline 2\nline 3';
      const ours = 'line 1\nour change\nline 3';
      const theirs = 'line 1\ntheir change\nline 3';
      
      const result = ThreeWayMerge.merge(base, ours, theirs, { favorOurs: true });

      expect(result.success).toBe(false);
      expect(result.conflicts).toHaveLength(1);
      expect(result.content).toBe('line 1\nour change\nline 3');
      expect(result.conflicts[0].resolved).toBe('our change');
    });

    it('should favor theirs when requested', () => {
      const base = 'line 1\nline 2\nline 3';
      const ours = 'line 1\nour change\nline 3';
      const theirs = 'line 1\ntheir change\nline 3';
      
      const result = ThreeWayMerge.merge(base, ours, theirs, { favorTheirs: true });

      expect(result.success).toBe(false);
      expect(result.conflicts).toHaveLength(1);
      expect(result.content).toBe('line 1\ntheir change\nline 3');
      expect(result.conflicts[0].resolved).toBe('their change');
    });

    it('should handle whitespace-only conflicts when ignoring whitespace', () => {
      const base = 'line 1\nline 2\nline 3';
      const ours = 'line 1\n  line 2  \nline 3';
      const theirs = 'line 1\n    line 2    \nline 3';
      
      const result = ThreeWayMerge.merge(base, ours, theirs, { 
        autoResolve: true,
        ignoreWhitespace: true 
      });

      expect(result.stats.autoResolved).toBeGreaterThan(0);
    });

    it('should handle addition conflicts', () => {
      const base = 'line 1\n\nline 3';
      const ours = 'line 1\nour addition\nline 3';
      const theirs = 'line 1\ntheir addition\nline 3';
      
      const result = ThreeWayMerge.merge(base, ours, theirs);

      expect(result.success).toBe(false);
      expect(result.conflicts).toHaveLength(1);
    });

    it('should merge import statements intelligently', () => {
      const base = 'import { a } from "module";';
      const ours = 'import { a, b } from "module";';
      const theirs = 'import { a, c } from "module";';
      
      const result = ThreeWayMerge.merge(base, ours, theirs, { autoResolve: true });

      // Should prefer the longer import (simplified heuristic)
      expect(result.stats.autoResolved).toBeGreaterThan(0);
    });
  });

  describe('resolveConflicts', () => {
    it('should resolve conflicts by choosing ours', () => {
      const content = `line 1
<<<<<<< ours
our change
=======
their change
>>>>>>> theirs
line 3`;

      const resolved = ThreeWayMerge.resolveConflicts(content, 'ours');
      
      expect(resolved).toBe('line 1\nour change\nline 3');
    });

    it('should resolve conflicts by choosing theirs', () => {
      const content = `line 1
<<<<<<< ours
our change
=======
their change
>>>>>>> theirs
line 3`;

      const resolved = ThreeWayMerge.resolveConflicts(content, 'theirs');
      
      expect(resolved).toBe('line 1\ntheir change\nline 3');
    });

    it('should handle manual resolutions', () => {
      const content = `line 1
<<<<<<< ours
our change
=======
their change
>>>>>>> theirs
line 3`;

      const resolved = ThreeWayMerge.resolveConflicts(content, 'manual', {
        0: 'manual resolution'
      });
      
      expect(resolved).toBe('line 1\nmanual resolution\nline 3');
    });

    it('should handle multiple conflicts', () => {
      const content = `line 1
<<<<<<< ours
our change 1
=======
their change 1
>>>>>>> theirs
line 2
<<<<<<< ours
our change 2
=======
their change 2
>>>>>>> theirs
line 3`;

      const resolved = ThreeWayMerge.resolveConflicts(content, 'ours');
      
      expect(resolved).toBe('line 1\nour change 1\nline 2\nour change 2\nline 3');
    });
  });
});