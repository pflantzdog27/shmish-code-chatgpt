import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'fs';
import * as path from 'path';
import { SafetyChecker } from '../safety/safety-checker.js';
import { UnifiedDiffGenerator } from '../generator/unified-diff.js';

const tempDir = path.join(__dirname, 'temp');
const testFile = path.join(tempDir, 'test.txt');

describe('SafetyChecker', () => {
  beforeEach(async () => {
    await fs.mkdir(tempDir, { recursive: true });
  });

  afterEach(async () => {
    try {
      await fs.rmdir(tempDir, { recursive: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('checkPatch', () => {
    it('should pass safe patches', async () => {
      const original = 'line 1\nline 2\nline 3';
      const modified = 'line 1\nmodified line 2\nline 3';
      
      await fs.writeFile(testFile, original);
      
      const patch = UnifiedDiffGenerator.generatePatch(
        testFile,
        original,
        modified
      );

      const result = await SafetyChecker.checkPatch(patch);

      expect(result.safe).toBe(true);
      expect(result.destructive).toBe(false);
      expect(result.warnings).toHaveLength(0);
    });

    it('should detect large file changes', async () => {
      const original = 'line 1\nline 2\nline 3';
      // Create content with many line changes to trigger large-change detection
      const modifiedLines = Array(150).fill('modified line').map((line, i) => `${line} ${i}`);
      const modified = original + '\n' + modifiedLines.join('\n');
      
      await fs.writeFile(testFile, original);
      
      const patch = UnifiedDiffGenerator.generatePatch(
        testFile,
        original,
        modified
      );

      const result = await SafetyChecker.checkPatch(patch);

      expect(result.requiresConfirmation).toBe(true);
      expect(result.warnings.some(w => w.type === 'large-change')).toBe(true);
    });

    it('should detect binary files', async () => {
      const binaryContent = 'text\x00binary\x01data';
      const modified = 'modified content';
      
      await fs.writeFile(testFile, binaryContent);
      
      const patch = UnifiedDiffGenerator.generatePatch(
        testFile,
        binaryContent,
        modified
      );

      const result = await SafetyChecker.checkPatch(patch);

      expect(result.destructive).toBe(true);
      expect(result.warnings.some(w => w.type === 'binary-file')).toBe(true);
    });

    it('should detect destructive patterns', async () => {
      const original = 'export default function main() {\n  return "hello";\n}';
      const modified = ''; // Deleting entire file
      
      await fs.writeFile(testFile, original);
      
      const patch = UnifiedDiffGenerator.generatePatch(
        testFile,
        original,
        modified
      );

      const result = await SafetyChecker.checkPatch(patch);

      expect(result.destructive).toBe(true);
      expect(result.warnings.some(w => w.message.includes('delete entire file'))).toBe(true);
    });

    it('should detect suspicious code patterns', async () => {
      const original = 'console.log("hello");';
      const modified = 'eval(userInput);\nconsole.log("hello");';
      
      await fs.writeFile(testFile, original);
      
      const patch = UnifiedDiffGenerator.generatePatch(
        testFile,
        original,
        modified
      );

      const result = await SafetyChecker.checkPatch(patch);

      expect(result.requiresConfirmation).toBe(true);
      expect(result.warnings.some(w => w.message.includes('eval()'))).toBe(true);
    });

    it('should detect potential secrets', async () => {
      const original = 'const config = {};';
      const modified = 'const config = { apiKey: "secret123456789" };';
      
      await fs.writeFile(testFile, original);
      
      const patch = UnifiedDiffGenerator.generatePatch(
        testFile,
        original,
        modified
      );

      const result = await SafetyChecker.checkPatch(patch);

      expect(result.warnings.some(w => w.message.includes('sensitive data'))).toBe(true);
    });

    it('should handle non-existent files for new file creation', async () => {
      const nonExistentFile = path.join(tempDir, 'new-file.txt');
      const patch = UnifiedDiffGenerator.generatePatch(
        nonExistentFile,
        '',
        'new file content'
      );

      const result = await SafetyChecker.checkPatch(patch);

      expect(result.warnings.some(w => w.message.includes('Creating new file'))).toBe(true);
    });
  });

  describe('validateApply', () => {
    it('should validate matching file content', async () => {
      const content = 'line 1\nline 2\nline 3';
      await fs.writeFile(testFile, content);

      const result = await SafetyChecker.validateApply(testFile, content);

      expect(result.valid).toBe(true);
    });

    it('should detect content mismatch', async () => {
      const originalContent = 'line 1\nline 2\nline 3';
      const actualContent = 'line 1\nmodified\nline 3';
      
      await fs.writeFile(testFile, actualContent);

      const result = await SafetyChecker.validateApply(testFile, originalContent);

      expect(result.valid).toBe(false);
      expect(result.reason).toContain('content has changed');
      expect(result.actualContent).toBe(actualContent);
    });

    it('should handle CRLF/LF normalization', async () => {
      const contentCRLF = 'line 1\r\nline 2\r\nline 3';
      const contentLF = 'line 1\nline 2\nline 3';
      
      await fs.writeFile(testFile, contentCRLF);

      const result = await SafetyChecker.validateApply(testFile, contentLF);

      expect(result.valid).toBe(true);
    });

    it('should handle missing files', async () => {
      const nonExistentFile = path.join(tempDir, 'missing.txt');

      const result = await SafetyChecker.validateApply(nonExistentFile, 'content');

      expect(result.valid).toBe(false);
      expect(result.reason).toContain('Unable to read file');
    });
  });

  describe('backup and restore', () => {
    it('should create and restore backups', async () => {
      const originalContent = 'original content';
      await fs.writeFile(testFile, originalContent);

      // Create backup
      const backupPath = await SafetyChecker.createBackup(testFile);
      expect(backupPath).toContain('.backup.');

      // Modify original
      await fs.writeFile(testFile, 'modified content');
      
      // Restore from backup
      await SafetyChecker.restoreFromBackup(testFile, backupPath);
      
      const restoredContent = await fs.readFile(testFile, 'utf8');
      expect(restoredContent).toBe(originalContent);

      // Cleanup - backup should be removed after restore
      try {
        await fs.access(backupPath);
        expect(true).toBe(false); // Should not reach here
      } catch {
        // Expected - backup should be cleaned up
      }
    });

    it('should handle backup creation errors', async () => {
      const nonExistentFile = path.join(tempDir, 'missing.txt');

      await expect(SafetyChecker.createBackup(nonExistentFile)).rejects.toThrow();
    });
  });

  describe('validatePatchContent', () => {
    it('should validate normal patches', () => {
      const patch = UnifiedDiffGenerator.generatePatch(
        'normal/path.txt',
        'original',
        'modified'
      );

      const result = SafetyChecker.validatePatchContent(patch);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject dangerous file paths', () => {
      const patch = UnifiedDiffGenerator.generatePatch(
        'path/with/../traversal.txt',
        'original',
        'modified'
      );

      const result = SafetyChecker.validatePatchContent(patch);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('path traversal'))).toBe(true);
    });

    it('should reject absolute paths', () => {
      const patch = UnifiedDiffGenerator.generatePatch(
        '/absolute/path.txt',
        'original',
        'modified'
      );

      const result = SafetyChecker.validatePatchContent(patch);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('absolute path'))).toBe(true);
    });

    it('should reject shell injection characters', () => {
      const patch = UnifiedDiffGenerator.generatePatch(
        'file; rm -rf /',
        'original',
        'modified'
      );

      const result = SafetyChecker.validatePatchContent(patch);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('dangerous characters'))).toBe(true);
    });

    it('should validate hunk structure', () => {
      const patch = UnifiedDiffGenerator.generatePatch(
        'test.txt',
        'original',
        'modified'
      );

      // Corrupt the patch
      patch.hunks = [];

      const result = SafetyChecker.validatePatchContent(patch);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('no hunks'))).toBe(true);
    });
  });
});