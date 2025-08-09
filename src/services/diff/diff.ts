import { injectable } from 'inversify';
import { createPatch, applyPatch, parsePatch } from 'diff';
import { IDiffService, InlineEdit, DiffPreview, DiffHunk, DiffLine, DiffStats, ValidationResult } from './interfaces.js';

@injectable()
export class DiffService implements IDiffService {
  createPatch(original: string, modified: string, fileName: string = 'file'): string {
    return createPatch(fileName, original, modified, 'original', 'modified');
  }

  applyPatch(original: string, patch: string): string {
    const result = applyPatch(original, patch);
    if (result === false) {
      throw new Error('Failed to apply patch');
    }
    return result;
  }

  createInlineEdit(original: string, edit: InlineEdit): string {
    const lines = original.split('\n');
    
    if (edit.startLine < 1 || edit.startLine > lines.length) {
      throw new Error(`Invalid start line: ${edit.startLine}`);
    }
    
    if (edit.endLine < edit.startLine || edit.endLine > lines.length) {
      throw new Error(`Invalid end line: ${edit.endLine}`);
    }

    const before = lines.slice(0, edit.startLine - 1);
    const after = lines.slice(edit.endLine);
    const replacementLines = edit.replacement.split('\n');

    return [...before, ...replacementLines, ...after].join('\n');
  }

  previewEdit(original: string, edit: InlineEdit): DiffPreview {
    const modified = this.createInlineEdit(original, edit);
    const patch = this.createPatch(original, modified);
    const hunks = this.parsePatchToHunks(patch);
    const stats = this.calculateStats(hunks);

    return {
      original,
      modified,
      hunks,
      stats,
    };
  }

  validateEdit(original: string, edit: InlineEdit): ValidationResult {
    const errors: string[] = [];
    const lines = original.split('\n');

    if (edit.startLine < 1) {
      errors.push('Start line must be >= 1');
    }

    if (edit.startLine > lines.length) {
      errors.push(`Start line ${edit.startLine} exceeds file length ${lines.length}`);
    }

    if (edit.endLine < edit.startLine) {
      errors.push('End line must be >= start line');
    }

    if (edit.endLine > lines.length) {
      errors.push(`End line ${edit.endLine} exceeds file length ${lines.length}`);
    }

    if (edit.replacement === undefined || edit.replacement === null) {
      errors.push('Replacement text is required');
    }

    return {
      valid: errors.length === 0,
      errors: errors.length > 0 ? errors : undefined,
    };
  }

  private parsePatchToHunks(patch: string): DiffHunk[] {
    const parsed = parsePatch(patch);
    if (parsed.length === 0 || !parsed[0].hunks) {
      return [];
    }

    return parsed[0].hunks.map(hunk => {
      const lines: DiffLine[] = [];
      let oldLine = hunk.oldStart;
      let newLine = hunk.newStart;

      for (const line of hunk.lines) {
        if (line.startsWith('+')) {
          lines.push({
            type: 'add',
            content: line.substring(1),
            newLineNumber: newLine++,
          });
        } else if (line.startsWith('-')) {
          lines.push({
            type: 'remove',
            content: line.substring(1),
            oldLineNumber: oldLine++,
          });
        } else {
          lines.push({
            type: 'context',
            content: line.substring(1),
            oldLineNumber: oldLine++,
            newLineNumber: newLine++,
          });
        }
      }

      return {
        oldStart: hunk.oldStart,
        oldLines: hunk.oldLines,
        newStart: hunk.newStart,
        newLines: hunk.newLines,
        lines,
      };
    });
  }

  private calculateStats(hunks: DiffHunk[]): DiffStats {
    let additions = 0;
    let deletions = 0;

    for (const hunk of hunks) {
      for (const line of hunk.lines) {
        if (line.type === 'add') additions++;
        if (line.type === 'remove') deletions++;
      }
    }

    return {
      additions,
      deletions,
      changes: Math.max(additions, deletions),
    };
  }
}