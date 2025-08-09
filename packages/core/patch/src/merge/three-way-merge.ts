import { diffLines, diffWordsWithSpace } from 'diff';
import { MergeConflict, MergeResult } from '../types/index.js';

export class ThreeWayMerge {
  /**
   * Performs a 3-way merge between base, ours, and theirs content
   * Attempts to automatically resolve conflicts where possible
   */
  static merge(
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
    const baseLines = base.split('\n');
    const ourLines = ours.split('\n');
    const theirLines = theirs.split('\n');

    // Get diffs from base to both versions
    const ourDiff = diffLines(base, ours, { 
      ignoreWhitespace: options.ignoreWhitespace 
    });
    const theirDiff = diffLines(base, theirs, { 
      ignoreWhitespace: options.ignoreWhitespace 
    });

    const conflicts: MergeConflict[] = [];
    const result: string[] = [];
    let autoResolved = 0;

    // Process diffs line by line
    let baseLineIndex = 0;
    let ourLineIndex = 0;
    let theirLineIndex = 0;

    const ourDiffIndex = 0;
    const theirDiffIndex = 0;

    // Simplified merge algorithm
    const mergeResult = this.performLineMerge(
      baseLines,
      ourLines,
      theirLines,
      options
    );

    return {
      success: mergeResult.conflicts.length === 0,
      content: mergeResult.content,
      conflicts: mergeResult.conflicts,
      stats: {
        totalLines: mergeResult.content.split('\n').length,
        conflictLines: mergeResult.conflicts.length,
        autoResolved: mergeResult.autoResolved
      }
    };
  }

  /**
   * Performs line-by-line merge with conflict detection
   */
  private static performLineMerge(
    baseLines: string[],
    ourLines: string[],
    theirLines: string[],
    options: any
  ): { content: string; conflicts: MergeConflict[]; autoResolved: number } {
    const result: string[] = [];
    const conflicts: MergeConflict[] = [];
    let autoResolved = 0;

    const maxLength = Math.max(baseLines.length, ourLines.length, theirLines.length);

    for (let i = 0; i < maxLength; i++) {
      const baseLine = baseLines[i] || '';
      const ourLine = ourLines[i] || '';
      const theirLine = theirLines[i] || '';

      // No conflict if all lines are the same
      if (baseLine === ourLine && ourLine === theirLine) {
        result.push(baseLine);
        continue;
      }

      // One side unchanged - use the changed version
      if (baseLine === ourLine && baseLine !== theirLine) {
        result.push(theirLine);
        autoResolved++;
        continue;
      }

      if (baseLine === theirLine && baseLine !== ourLine) {
        result.push(ourLine);
        autoResolved++;
        continue;
      }

      // Both sides changed - check if changes are identical
      if (ourLine === theirLine) {
        result.push(ourLine);
        autoResolved++;
        continue;
      }

      // Conflict detected
      const conflict: MergeConflict = {
        line: result.length,
        base: baseLine,
        ours: ourLine,
        theirs: theirLine
      };

      // Try automatic resolution strategies
      if (options.autoResolve) {
        const resolved = this.tryAutoResolve(conflict, options);
        if (resolved) {
          result.push(resolved);
          conflict.resolved = resolved;
          autoResolved++;
        } else {
          // Add conflict markers
          result.push('<<<<<<< ours');
          result.push(ourLine);
          result.push('=======');
          result.push(theirLine);
          result.push('>>>>>>> theirs');
        }
      } else if (options.favorOurs) {
        result.push(ourLine);
        conflict.resolved = ourLine;
      } else if (options.favorTheirs) {
        result.push(theirLine);
        conflict.resolved = theirLine;
      } else {
        // Add conflict markers
        result.push('<<<<<<< ours');
        result.push(ourLine);
        result.push('=======');
        result.push(theirLine);
        result.push('>>>>>>> theirs');
      }

      conflicts.push(conflict);
    }

    return {
      content: result.join('\n'),
      conflicts,
      autoResolved
    };
  }

  /**
   * Attempts to automatically resolve conflicts using heuristics
   */
  private static tryAutoResolve(
    conflict: MergeConflict,
    options: any
  ): string | null {
    const { base, ours, theirs } = conflict;

    // If one side is just whitespace changes
    if (options.ignoreWhitespace) {
      const oursTrimmed = ours.trim();
      const theirsTrimmed = theirs.trim();
      const baseTrimmed = base.trim();

      if (oursTrimmed === theirsTrimmed) {
        // Prefer the version with better formatting
        return ours.length > theirs.length ? ours : theirs;
      }

      if (oursTrimmed === baseTrimmed) return theirs;
      if (theirsTrimmed === baseTrimmed) return ours;
    }

    // Additive changes (both sides added content to empty line)
    if (base === '' && ours !== '' && theirs !== '') {
      // Try to combine additions
      if (ours.includes(theirs) || theirs.includes(ours)) {
        return ours.length > theirs.length ? ours : theirs;
      }
    }

    // Import/require statement merging
    if (this.isImportStatement(ours) && this.isImportStatement(theirs)) {
      return this.mergeImports(ours, theirs);
    }

    // Simple word-level merge for small changes
    if (ours.length < 100 && theirs.length < 100) {
      const wordDiff = this.tryWordMerge(base, ours, theirs);
      if (wordDiff) return wordDiff;
    }

    return null;
  }

  private static isImportStatement(line: string): boolean {
    const trimmed = line.trim();
    return trimmed.startsWith('import ') || 
           trimmed.startsWith('const ') || 
           trimmed.startsWith('require(');
  }

  private static mergeImports(ours: string, theirs: string): string | null {
    // Simple import merging - prefer the longer/more specific import
    return ours.length > theirs.length ? ours : theirs;
  }

  private static tryWordMerge(base: string, ours: string, theirs: string): string | null {
    const wordDiff = diffWordsWithSpace(base, ours);
    const theirWordDiff = diffWordsWithSpace(base, theirs);

    // If changes don't overlap, try to combine them
    // This is a simplified implementation
    let hasOverlap = false;
    
    // Check for overlapping changes (simplified)
    for (const change1 of wordDiff) {
      for (const change2 of theirWordDiff) {
        if (change1.value === change2.value && 
            (change1.added || change1.removed) && 
            (change2.added || change2.removed)) {
          hasOverlap = true;
          break;
        }
      }
    }

    if (!hasOverlap) {
      // Try to apply both changes
      let result = base;
      // Apply our changes first
      // Apply their changes second
      // This is a simplified approach - full implementation would be more complex
      return ours + ' ' + theirs.replace(base, '').trim();
    }

    return null;
  }

  /**
   * Resolves conflicts by accepting one side completely
   */
  static resolveConflicts(
    content: string,
    resolution: 'ours' | 'theirs' | 'manual',
    manualResolutions?: Record<number, string>
  ): string {
    const lines = content.split('\n');
    const result: string[] = [];
    let inConflict = false;
    let conflictLines: string[] = [];
    let conflictIndex = 0;

    for (const line of lines) {
      if (line.startsWith('<<<<<<<')) {
        inConflict = true;
        conflictLines = [];
        continue;
      }

      if (line.startsWith('>>>>>>>')) {
        inConflict = false;
        
        if (resolution === 'manual' && manualResolutions?.[conflictIndex]) {
          result.push(manualResolutions[conflictIndex]);
        } else {
          // Find separator and resolve
          const separatorIndex = conflictLines.findIndex(l => l.startsWith('======='));
          if (separatorIndex !== -1) {
            const ourLines = conflictLines.slice(0, separatorIndex);
            const theirLines = conflictLines.slice(separatorIndex + 1);
            
            if (resolution === 'ours') {
              result.push(...ourLines);
            } else if (resolution === 'theirs') {
              result.push(...theirLines);
            }
          }
        }
        
        conflictIndex++;
        continue;
      }

      if (inConflict) {
        conflictLines.push(line);
      } else {
        result.push(line);
      }
    }

    return result.join('\n');
  }
}