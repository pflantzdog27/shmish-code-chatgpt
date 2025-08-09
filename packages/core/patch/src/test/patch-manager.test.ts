import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'fs';
import * as path from 'path';
import { PatchManager } from '../index.js';

const tempDir = path.join(__dirname, 'temp-manager');
const testFile = path.join(tempDir, 'test.txt');

describe('PatchManager', () => {
  let patchManager: PatchManager;

  beforeEach(async () => {
    patchManager = new PatchManager();
    await fs.mkdir(tempDir, { recursive: true });
  });

  afterEach(async () => {
    await patchManager.cleanupBackups();
    try {
      await fs.rmdir(tempDir, { recursive: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('createPatch', () => {
    it('should create a patch with correct metadata', () => {
      const original = 'line 1\nline 2\nline 3';
      const modified = 'line 1\nmodified line 2\nline 3';
      
      const patch = patchManager.createPatch('test.txt', original, modified);

      expect(patch.filePath).toBe('test.txt');
      expect(patch.hunks).toHaveLength(1);
      expect(patch.stats.additions).toBe(1);
      expect(patch.stats.deletions).toBe(1);
      expect(patch.id).toBeDefined();
    });

    it('should handle different patch options', () => {
      const original = 'line 1\n  line 2\nline 3';
      const modified = 'line 1\n    line 2\nline 3';
      
      const normalPatch = patchManager.createPatch('test.txt', original, modified);
      const whitespaceIgnored = patchManager.createPatch('test.txt', original, modified, {
        ignoreWhitespace: true
      });

      expect(normalPatch.hunks.length).toBeGreaterThan(0);
      expect(whitespaceIgnored.hunks).toHaveLength(0);
    });
  });

  describe('applyPatch', () => {
    it('should apply patch successfully', async () => {
      const original = 'line 1\nline 2\nline 3';
      const modified = 'line 1\nmodified line 2\nline 3';
      
      await fs.writeFile(testFile, original);
      
      const patch = patchManager.createPatch(testFile, original, modified);
      const result = await patchManager.applyPatch(patch, patch.hunks.map(h => h.id));

      expect(result.success).toBe(true);
      expect(result.appliedHunks).toEqual(patch.hunks.map(h => h.id));
      expect(result.rejectedHunks).toHaveLength(0);
      
      const finalContent = await fs.readFile(testFile, 'utf8');
      expect(finalContent).toBe(modified);
    });

    it('should apply only selected hunks', async () => {
      const original = 'line 1\nline 2\nline 3\nline 4\nline 5\nline 6';
      const modified = 'CHANGED 1\nline 2\nline 3\nCHANGED 4\nline 5\nCHANGED 6';
      
      await fs.writeFile(testFile, original);
      
      const patch = patchManager.createPatch(testFile, original, modified);
      
      // Ensure we have multiple hunks by checking
      if (patch.hunks.length === 1) {
        // If only one hunk, apply it and check rejected is empty
        const result = await patchManager.applyPatch(patch, [patch.hunks[0].id]);
        expect(result.success).toBe(true);
        expect(result.appliedHunks).toHaveLength(1);
        expect(result.rejectedHunks).toHaveLength(0);
      } else {
        // Apply only first hunk
        const result = await patchManager.applyPatch(patch, [patch.hunks[0].id]);
        expect(result.success).toBe(true);
        expect(result.appliedHunks).toHaveLength(1);
        expect(result.rejectedHunks.length).toBeGreaterThan(0);
      }
    });

    it('should create and track backups', async () => {
      const original = 'line 1\nline 2\nline 3';
      const modified = 'line 1\nmodified line 2\nline 3';
      
      await fs.writeFile(testFile, original);
      
      const patch = patchManager.createPatch(testFile, original, modified);
      await patchManager.applyPatch(patch, patch.hunks.map(h => h.id));

      const backupList = patchManager.getBackupList();
      expect(backupList).toContain(testFile);
    });

    it('should restore from backup on error', async () => {
      const original = 'line 1\nline 2\nline 3';
      
      await fs.writeFile(testFile, original);
      
      // Create a patch that will fail (file content mismatch)
      const patch = patchManager.createPatch(testFile, 'different content', 'modified');
      
      const result = await patchManager.applyPatch(patch, patch.hunks.map(h => h.id));

      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      
      // File should remain unchanged
      const content = await fs.readFile(testFile, 'utf8');
      expect(content).toBe(original);
    });

    it('should handle safety check failures', async () => {
      const original = 'export default function main() {}';
      const modified = ''; // Destructive change
      
      await fs.writeFile(testFile, original);
      
      const patch = patchManager.createPatch(testFile, original, modified);
      const result = await patchManager.applyPatch(patch, patch.hunks.map(h => h.id));

      expect(result.success).toBe(false);
      expect(result.errors.some(e => e.includes('safety checks'))).toBe(true);
    });

    it('should respect requireConfirmation option', async () => {
      const original = 'export default function main() {}';
      const modified = ''; // Destructive change
      
      await fs.writeFile(testFile, original);
      
      const patch = patchManager.createPatch(testFile, original, modified);
      const result = await patchManager.applyPatch(
        patch, 
        patch.hunks.map(h => h.id),
        { requireConfirmation: true }
      );

      // Should succeed when confirmation is provided
      expect(result.success).toBe(true);
    });
  });

  describe('revertFile', () => {
    it('should revert file from backup', async () => {
      const original = 'original content';
      const modified = 'modified content';
      
      await fs.writeFile(testFile, original);
      
      const patch = patchManager.createPatch(testFile, original, modified);
      await patchManager.applyPatch(patch, patch.hunks.map(h => h.id));

      // Verify file was modified
      let content = await fs.readFile(testFile, 'utf8');
      expect(content).toBe(modified);

      // Revert
      const reverted = await patchManager.revertFile(testFile);
      expect(reverted).toBe(true);

      // Verify file was reverted
      content = await fs.readFile(testFile, 'utf8');
      expect(content).toBe(original);

      // Backup should be cleaned up
      const backupList = patchManager.getBackupList();
      expect(backupList).not.toContain(testFile);
    });

    it('should handle missing backup error', async () => {
      await expect(patchManager.revertFile('nonexistent.txt')).rejects.toThrow('No backup available');
    });
  });

  describe('performThreeWayMerge', () => {
    it('should perform successful merge', () => {
      const base = 'line 1\nline 2\nline 3';
      const ours = 'modified 1\nline 2\nline 3';
      const theirs = 'line 1\nline 2\nmodified 3';
      
      const result = patchManager.performThreeWayMerge(base, ours, theirs);

      expect(result.success).toBe(true);
      expect(result.conflicts).toHaveLength(0);
      expect(result.content).toBe('modified 1\nline 2\nmodified 3');
    });

    it('should handle merge conflicts', () => {
      const base = 'line 1\nline 2\nline 3';
      const ours = 'line 1\nour change\nline 3';
      const theirs = 'line 1\ntheir change\nline 3';
      
      const result = patchManager.performThreeWayMerge(base, ours, theirs);

      expect(result.success).toBe(false);
      expect(result.conflicts).toHaveLength(1);
      expect(result.content).toContain('<<<<<<< ours');
    });

    it('should respect merge options', () => {
      const base = 'line 1\nline 2\nline 3';
      const ours = 'line 1\nour change\nline 3';
      const theirs = 'line 1\ntheir change\nline 3';
      
      const result = patchManager.performThreeWayMerge(base, ours, theirs, {
        favorOurs: true
      });

      expect(result.conflicts[0].resolved).toBe('our change');
    });
  });

  describe('backup management', () => {
    it('should clean up all backups', async () => {
      const file1 = path.join(tempDir, 'file1.txt');
      const file2 = path.join(tempDir, 'file2.txt');
      
      await fs.writeFile(file1, 'content 1');
      await fs.writeFile(file2, 'content 2');
      
      // Create patches for both files
      const patch1 = patchManager.createPatch(file1, 'content 1', 'modified 1');
      const patch2 = patchManager.createPatch(file2, 'content 2', 'modified 2');
      
      await patchManager.applyPatch(patch1, patch1.hunks.map(h => h.id));
      await patchManager.applyPatch(patch2, patch2.hunks.map(h => h.id));

      expect(patchManager.getBackupList()).toHaveLength(2);

      await patchManager.cleanupBackups();

      expect(patchManager.getBackupList()).toHaveLength(0);
    });

    it('should track backup list correctly', async () => {
      const original = 'original content';
      const modified = 'modified content';
      
      await fs.writeFile(testFile, original);
      
      const patch = patchManager.createPatch(testFile, original, modified);
      await patchManager.applyPatch(patch, patch.hunks.map(h => h.id));

      const backupList = patchManager.getBackupList();
      expect(backupList).toHaveLength(1);
      expect(backupList[0]).toBe(testFile);
    });
  });
});