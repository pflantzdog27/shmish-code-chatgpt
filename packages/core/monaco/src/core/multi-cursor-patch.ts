import * as monaco from 'monaco-editor';
import { PatchManager, UnifiedPatch } from '@shmish-code/patch';
import { 
  MultiCursorContext, 
  MultiCursorPatch, 
  MonacoEditorInstance 
} from '../types/index.js';

export interface MultiCursorPatchOptions {
  batchSize?: number;
  previewMode?: boolean;
  validateEach?: boolean;
  mergeOverlapping?: boolean;
  sortByPosition?: boolean;
}

export class MultiCursorPatchManager {
  private patchManager: PatchManager;
  private options: Required<MultiCursorPatchOptions>;

  constructor(options: MultiCursorPatchOptions = {}) {
    this.patchManager = new PatchManager();
    this.options = {
      batchSize: 10,
      previewMode: true,
      validateEach: true,
      mergeOverlapping: true,
      sortByPosition: true,
      ...options
    };
  }

  /**
   * Create patches for each cursor position
   */
  createMultiCursorPatches(
    context: MultiCursorContext,
    patchFunction: (selection: monaco.Selection, content: string) => Promise<string>
  ): Promise<MultiCursorPatch[]> {
    return this.processCursorsInBatches(context, patchFunction);
  }

  /**
   * Apply multi-cursor patches with validation
   */
  async applyMultiCursorPatches(
    instance: MonacoEditorInstance,
    patches: MultiCursorPatch[]
  ): Promise<{
    success: boolean;
    applied: MultiCursorPatch[];
    failed: MultiCursorPatch[];
    errors: string[];
  }> {
    const applied: MultiCursorPatch[] = [];
    const failed: MultiCursorPatch[] = [];
    const errors: string[] = [];

    // Sort patches by position if enabled (reverse order to avoid offset issues)
    let sortedPatches = patches;
    if (this.options.sortByPosition) {
      sortedPatches = this.sortPatchesByPosition(patches);
    }

    // Merge overlapping patches if enabled
    if (this.options.mergeOverlapping) {
      sortedPatches = this.mergeOverlappingPatches(sortedPatches);
    }

    // Apply patches
    for (const patch of sortedPatches) {
      try {
        const result = await this.applySingleCursorPatch(instance, patch);
        if (result.success) {
          applied.push(patch);
        } else {
          failed.push(patch);
          errors.push(result.error || 'Unknown error');
        }
      } catch (error) {
        failed.push(patch);
        errors.push(error instanceof Error ? error.message : 'Unknown error');
      }
    }

    return {
      success: failed.length === 0,
      applied,
      failed,
      errors
    };
  }

  /**
   * Generate preview for multi-cursor patches
   */
  generatePreviews(
    context: MultiCursorContext,
    patches: MultiCursorPatch[]
  ): Array<{
    cursorIndex: number;
    original: string;
    modified: string;
    preview: string;
    valid: boolean;
  }> {
    return patches.map((patch, index) => {
      const selection = patch.selection;
      const original = context.fullContent.substring(
        this.getOffsetFromPosition(context.fullContent, selection.startLineNumber, selection.startColumn),
        this.getOffsetFromPosition(context.fullContent, selection.endLineNumber, selection.endColumn)
      );

      return {
        cursorIndex: patch.cursorIndex,
        original,
        modified: patch.preview,
        preview: this.formatPreview(original, patch.preview),
        valid: this.validatePatch(original, patch.preview)
      };
    });
  }

  /**
   * Detect conflicts between multi-cursor patches
   */
  detectConflicts(patches: MultiCursorPatch[]): Array<{
    patch1: MultiCursorPatch;
    patch2: MultiCursorPatch;
    conflictType: 'overlap' | 'adjacent' | 'dependency';
  }> {
    const conflicts: Array<any> = [];

    for (let i = 0; i < patches.length; i++) {
      for (let j = i + 1; j < patches.length; j++) {
        const patch1 = patches[i];
        const patch2 = patches[j];
        
        const conflictType = this.getConflictType(patch1.selection, patch2.selection);
        if (conflictType) {
          conflicts.push({ patch1, patch2, conflictType });
        }
      }
    }

    return conflicts;
  }

  /**
   * Resolve conflicts automatically where possible
   */
  resolveConflicts(
    patches: MultiCursorPatch[],
    conflicts: Array<any>
  ): {
    resolved: MultiCursorPatch[];
    unresolved: Array<any>;
  } {
    const resolved = [...patches];
    const unresolved: Array<any> = [];

    for (const conflict of conflicts) {
      const resolution = this.attemptConflictResolution(conflict);
      
      if (resolution.success) {
        // Replace conflicted patches with resolved patch
        const index1 = resolved.findIndex(p => p.cursorIndex === conflict.patch1.cursorIndex);
        const index2 = resolved.findIndex(p => p.cursorIndex === conflict.patch2.cursorIndex);
        
        if (index1 !== -1) resolved[index1] = resolution.mergedPatch!;
        if (index2 !== -1) resolved.splice(index2, 1);
      } else {
        unresolved.push(conflict);
      }
    }

    return { resolved, unresolved };
  }

  /**
   * Create smart patches based on cursor context
   */
  async createSmartPatches(
    context: MultiCursorContext,
    operation: 'refactor' | 'format' | 'rename' | 'extract'
  ): Promise<MultiCursorPatch[]> {
    const patches: MultiCursorPatch[] = [];

    for (let i = 0; i < context.cursors.length; i++) {
      const cursor = context.cursors[i];
      const selectedText = this.getSelectionText(context.fullContent, cursor);
      
      const smartPatch = await this.generateSmartPatch(
        selectedText,
        cursor,
        context.language,
        operation,
        i
      );
      
      if (smartPatch) {
        patches.push(smartPatch);
      }
    }

    return patches;
  }

  /**
   * Process cursors in batches for performance
   */
  private async processCursorsInBatches(
    context: MultiCursorContext,
    patchFunction: (selection: monaco.Selection, content: string) => Promise<string>
  ): Promise<MultiCursorPatch[]> {
    const patches: MultiCursorPatch[] = [];
    const batchSize = this.options.batchSize;

    for (let i = 0; i < context.cursors.length; i += batchSize) {
      const batch = context.cursors.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (cursor, batchIndex) => {
        const cursorIndex = i + batchIndex;
        const selectedText = this.getSelectionText(context.fullContent, cursor);
        
        try {
          const patchedContent = await patchFunction(cursor, selectedText);
          
          return {
            cursorIndex,
            selection: cursor,
            patch: this.generateUnifiedPatch(selectedText, patchedContent),
            preview: patchedContent
          } as MultiCursorPatch;
        } catch (error) {
          console.error(`Failed to generate patch for cursor ${cursorIndex}:`, error);
          return null;
        }
      });

      const batchResults = await Promise.all(batchPromises);
      patches.push(...batchResults.filter(patch => patch !== null) as MultiCursorPatch[]);
    }

    return patches;
  }

  /**
   * Apply single cursor patch
   */
  private async applySingleCursorPatch(
    instance: MonacoEditorInstance,
    patch: MultiCursorPatch
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { editor } = instance;
      const range = patch.selection;

      // Validate patch before applying
      if (this.options.validateEach) {
        const currentText = instance.model.getValueInRange(range);
        if (!this.validatePatchApplication(currentText, patch.preview)) {
          return {
            success: false,
            error: `Validation failed for cursor ${patch.cursorIndex}`
          };
        }
      }

      // Apply the edit
      const edit: monaco.editor.IIdentifiedSingleEditOperation = {
        range,
        text: patch.preview,
        forceMoveMarkers: true
      };

      const success = editor.executeEdits('multi-cursor-patch', [edit]);
      
      return {
        success: success !== null && success !== undefined,
        error: success ? undefined : 'Failed to execute edit'
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Sort patches by position (reverse order)
   */
  private sortPatchesByPosition(patches: MultiCursorPatch[]): MultiCursorPatch[] {
    return [...patches].sort((a, b) => {
      const aStart = a.selection.startLineNumber * 10000 + a.selection.startColumn;
      const bStart = b.selection.startLineNumber * 10000 + b.selection.startColumn;
      return bStart - aStart; // Reverse order
    });
  }

  /**
   * Merge overlapping patches
   */
  private mergeOverlappingPatches(patches: MultiCursorPatch[]): MultiCursorPatch[] {
    const merged: MultiCursorPatch[] = [];
    let current = patches[0];

    for (let i = 1; i < patches.length; i++) {
      const next = patches[i];
      
      if (this.areOverlapping(current.selection, next.selection)) {
        // Merge patches
        current = this.mergeTwoPatches(current, next);
      } else {
        merged.push(current);
        current = next;
      }
    }
    
    if (current) {
      merged.push(current);
    }
    
    return merged;
  }

  /**
   * Check if two selections overlap
   */
  private areOverlapping(sel1: monaco.Selection, sel2: monaco.Selection): boolean {
    return !(sel1.endLineNumber < sel2.startLineNumber || 
             sel2.endLineNumber < sel1.startLineNumber ||
             (sel1.endLineNumber === sel2.startLineNumber && sel1.endColumn <= sel2.startColumn) ||
             (sel2.endLineNumber === sel1.startLineNumber && sel2.endColumn <= sel1.startColumn));
  }

  /**
   * Merge two overlapping patches
   */
  private mergeTwoPatches(patch1: MultiCursorPatch, patch2: MultiCursorPatch): MultiCursorPatch {
    const mergedSelection = new monaco.Selection(
      Math.min(patch1.selection.startLineNumber, patch2.selection.startLineNumber),
      Math.min(patch1.selection.startColumn, patch2.selection.startColumn),
      Math.max(patch1.selection.endLineNumber, patch2.selection.endLineNumber),
      Math.max(patch1.selection.endColumn, patch2.selection.endColumn)
    );

    return {
      cursorIndex: patch1.cursorIndex, // Use first patch's index
      selection: mergedSelection,
      patch: this.combinePatchContent(patch1.patch, patch2.patch),
      preview: this.combinePreviewContent(patch1.preview, patch2.preview)
    };
  }

  /**
   * Get conflict type between two selections
   */
  private getConflictType(
    sel1: monaco.Selection, 
    sel2: monaco.Selection
  ): 'overlap' | 'adjacent' | 'dependency' | null {
    if (this.areOverlapping(sel1, sel2)) {
      return 'overlap';
    }
    
    if (this.areAdjacent(sel1, sel2)) {
      return 'adjacent';
    }
    
    if (this.haveDependency(sel1, sel2)) {
      return 'dependency';
    }
    
    return null;
  }

  /**
   * Check if selections are adjacent
   */
  private areAdjacent(sel1: monaco.Selection, sel2: monaco.Selection): boolean {
    return (sel1.endLineNumber === sel2.startLineNumber && sel1.endColumn === sel2.startColumn) ||
           (sel2.endLineNumber === sel1.startLineNumber && sel2.endColumn === sel1.startColumn);
  }

  /**
   * Check if selections have dependency (simplified heuristic)
   */
  private haveDependency(sel1: monaco.Selection, sel2: monaco.Selection): boolean {
    // This is a simplified check - in reality, you'd analyze the code semantically
    return Math.abs(sel1.startLineNumber - sel2.startLineNumber) <= 2;
  }

  /**
   * Attempt automatic conflict resolution
   */
  private attemptConflictResolution(conflict: any): {
    success: boolean;
    mergedPatch?: MultiCursorPatch;
  } {
    const { patch1, patch2, conflictType } = conflict;
    
    switch (conflictType) {
      case 'overlap':
        return {
          success: true,
          mergedPatch: this.mergeTwoPatches(patch1, patch2)
        };
      
      case 'adjacent':
        return {
          success: true,
          mergedPatch: this.combineAdjacentPatches(patch1, patch2)
        };
      
      default:
        return { success: false };
    }
  }

  /**
   * Combine adjacent patches
   */
  private combineAdjacentPatches(patch1: MultiCursorPatch, patch2: MultiCursorPatch): MultiCursorPatch {
    // Determine order
    const [first, second] = patch1.selection.startLineNumber <= patch2.selection.startLineNumber 
      ? [patch1, patch2] 
      : [patch2, patch1];
    
    const combinedSelection = new monaco.Selection(
      first.selection.startLineNumber,
      first.selection.startColumn,
      second.selection.endLineNumber,
      second.selection.endColumn
    );
    
    return {
      cursorIndex: first.cursorIndex,
      selection: combinedSelection,
      patch: this.combinePatchContent(first.patch, second.patch),
      preview: first.preview + second.preview
    };
  }

  /**
   * Helper methods
   */
  private getSelectionText(content: string, selection: monaco.Selection): string {
    const lines = content.split('\n');
    
    if (selection.startLineNumber === selection.endLineNumber) {
      const line = lines[selection.startLineNumber - 1] || '';
      return line.substring(selection.startColumn - 1, selection.endColumn - 1);
    }
    
    let result = '';
    for (let i = selection.startLineNumber; i <= selection.endLineNumber; i++) {
      const line = lines[i - 1] || '';
      if (i === selection.startLineNumber) {
        result += line.substring(selection.startColumn - 1) + '\n';
      } else if (i === selection.endLineNumber) {
        result += line.substring(0, selection.endColumn - 1);
      } else {
        result += line + '\n';
      }
    }
    
    return result;
  }

  private getOffsetFromPosition(content: string, line: number, column: number): number {
    const lines = content.split('\n');
    let offset = 0;
    
    for (let i = 0; i < line - 1; i++) {
      offset += (lines[i] || '').length + 1; // +1 for newline
    }
    
    return offset + column - 1;
  }

  private generateUnifiedPatch(original: string, modified: string): string {
    // Simplified patch generation
    return `--- original\n+++ modified\n@@ -1,${original.split('\n').length} +1,${modified.split('\n').length} @@\n` +
           original.split('\n').map(line => `-${line}`).join('\n') + '\n' +
           modified.split('\n').map(line => `+${line}`).join('\n');
  }

  private formatPreview(original: string, modified: string): string {
    return `Original:\n${original}\n\nModified:\n${modified}`;
  }

  private validatePatch(original: string, modified: string): boolean {
    return original !== modified && modified.trim().length > 0;
  }

  private validatePatchApplication(currentText: string, patchContent: string): boolean {
    // Basic validation - ensure patch is applicable
    return patchContent.trim().length > 0;
  }

  private async generateSmartPatch(
    selectedText: string,
    cursor: monaco.Selection,
    language: string,
    operation: string,
    cursorIndex: number
  ): Promise<MultiCursorPatch | null> {
    // This would integrate with AI services for smart operations
    // For now, return a simple transformation based on operation type
    
    let transformedText = selectedText;
    
    switch (operation) {
      case 'format':
        transformedText = this.formatCode(selectedText, language);
        break;
      case 'rename':
        transformedText = this.renameVariable(selectedText, `renamed${cursorIndex}`);
        break;
      default:
        return null;
    }
    
    if (transformedText === selectedText) {
      return null;
    }
    
    return {
      cursorIndex,
      selection: cursor,
      patch: this.generateUnifiedPatch(selectedText, transformedText),
      preview: transformedText
    };
  }

  private formatCode(code: string, language: string): string {
    // Basic formatting - in real implementation would use language-specific formatters
    return code.trim().replace(/\s+/g, ' ');
  }

  private renameVariable(code: string, newName: string): string {
    // Basic rename - in real implementation would use AST parsing
    return code.replace(/\b\w+\b/, newName);
  }

  private combinePatchContent(patch1: string, patch2: string): string {
    return patch1 + '\n' + patch2;
  }

  private combinePreviewContent(preview1: string, preview2: string): string {
    return preview1 + preview2;
  }

  /**
   * Clean up resources
   */
  dispose(): void {
    this.patchManager.cleanupBackups();
  }
}