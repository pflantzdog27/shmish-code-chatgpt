// Core patch functionality
export { UnifiedDiffGenerator } from './generator/unified-diff.js';
export { ThreeWayMerge } from './merge/three-way-merge.js';
export { SafetyChecker } from './safety/safety-checker.js';

// UI Components
export { DiffModal } from './ui/DiffModal.js';
export { DiffViewer } from './ui/DiffViewer.js';
export { HunkControls } from './ui/HunkControls.js';

// Types
export * from './types/index.js';

// Main Patch Manager class
import { UnifiedDiffGenerator } from './generator/unified-diff.js';
import { SafetyChecker } from './safety/safety-checker.js';
import { ThreeWayMerge } from './merge/three-way-merge.js';
import { promises as fs } from 'fs';
import {
  UnifiedPatch,
  PatchOptions,
  ApplyPatchResult,
  SafetyCheckResult,
  MergeResult
} from './types/index.js';

export class PatchManager {
  private backups: Map<string, string> = new Map();

  /**
   * Creates a unified patch from original and modified content
   */
  createPatch(
    filePath: string,
    originalContent: string,
    modifiedContent: string,
    options: PatchOptions = {}
  ): UnifiedPatch {
    return UnifiedDiffGenerator.generatePatch(
      filePath,
      originalContent,
      modifiedContent,
      options
    );
  }

  /**
   * Performs safety checks on a patch before applying
   */
  async checkSafety(
    patch: UnifiedPatch,
    options: PatchOptions = {}
  ): Promise<SafetyCheckResult> {
    return await SafetyChecker.checkPatch(patch, options);
  }

  /**
   * Applies selected hunks from a patch to a file
   */
  async applyPatch(
    patch: UnifiedPatch,
    acceptedHunkIds: string[],
    options: PatchOptions = {}
  ): Promise<ApplyPatchResult> {
    const result: ApplyPatchResult = {
      success: false,
      appliedHunks: [],
      rejectedHunks: [],
      finalContent: '',
      warnings: [],
      errors: []
    };

    try {
      // Safety checks
      const safetyResult = await this.checkSafety(patch, options);
      if (!safetyResult.safe && !options.requireConfirmation) {
        result.errors.push('Patch failed safety checks');
        result.warnings = safetyResult.warnings.map(w => w.message);
        return result;
      }

      // Validate current file state
      const validation = await SafetyChecker.validateApply(
        patch.filePath,
        patch.originalContent
      );

      if (!validation.valid) {
        result.errors.push(validation.reason || 'File validation failed');
        return result;
      }

      // Create backup
      let backupPath: string | null = null;
      try {
        backupPath = await SafetyChecker.createBackup(patch.filePath);
        this.backups.set(patch.filePath, backupPath);
      } catch (error) {
        result.warnings.push(`Failed to create backup: ${error}`);
      }

      // Apply accepted hunks
      const acceptedHunks = patch.hunks.filter(h => acceptedHunkIds.includes(h.id));
      const rejectedHunks = patch.hunks.filter(h => !acceptedHunkIds.includes(h.id));

      const finalContent = UnifiedDiffGenerator.applyHunks(
        patch.originalContent,
        acceptedHunks,
        acceptedHunkIds
      );

      // Write the result
      await fs.writeFile(patch.filePath, finalContent, 'utf8');

      result.success = true;
      result.appliedHunks = acceptedHunkIds;
      result.rejectedHunks = rejectedHunks.map(h => h.id);
      result.finalContent = finalContent;

      // Add warnings from safety check
      result.warnings = safetyResult.warnings.map(w => w.message);

    } catch (error) {
      result.errors.push(`Failed to apply patch: ${error}`);
      
      // Try to restore from backup if available
      const backupPath = this.backups.get(patch.filePath);
      if (backupPath) {
        try {
          await SafetyChecker.restoreFromBackup(patch.filePath, backupPath);
          result.warnings.push('Restored from backup due to error');
        } catch (restoreError) {
          result.errors.push(`Failed to restore backup: ${restoreError}`);
        }
      }
    }

    return result;
  }

  /**
   * Performs a 3-way merge
   */
  performThreeWayMerge(
    base: string,
    ours: string,
    theirs: string,
    options: {
      autoResolve?: boolean;
      favorOurs?: boolean;
      favorTheirs?: boolean;
      ignoreWhitespace?: boolean;
    } = {}
  ): MergeResult {
    return ThreeWayMerge.merge(base, ours, theirs, options);
  }

  /**
   * Reverts a file from backup
   */
  async revertFile(filePath: string): Promise<boolean> {
    const backupPath = this.backups.get(filePath);
    if (!backupPath) {
      throw new Error('No backup available for file');
    }

    try {
      await SafetyChecker.restoreFromBackup(filePath, backupPath);
      this.backups.delete(filePath);
      return true;
    } catch (error) {
      throw new Error(`Failed to revert file: ${error}`);
    }
  }

  /**
   * Cleans up backups
   */
  async cleanupBackups(): Promise<void> {
    for (const [filePath, backupPath] of this.backups.entries()) {
      try {
        await fs.unlink(backupPath);
        this.backups.delete(filePath);
      } catch (error) {
        console.warn(`Failed to cleanup backup for ${filePath}: ${error}`);
      }
    }
  }

  /**
   * Gets list of files with available backups
   */
  getBackupList(): string[] {
    return Array.from(this.backups.keys());
  }
}