# @shmish-code/patch

A comprehensive unified diff generation and patching system with 3-way merge capabilities, safety checks, and an interactive UI for patch review and application.

## Features

### Core Functionality
- ✅ **Unified Diff Generation** - Powered by `jsdiff` with customizable context lines
- ✅ **3-Way Merge** - Intelligent conflict resolution with auto-resolution heuristics  
- ✅ **Safety Checks** - Comprehensive validation to prevent destructive operations
- ✅ **Interactive UI** - React components for patch review with keyboard shortcuts
- ✅ **Backup Management** - Automatic backup creation and restoration
- ✅ **Line Ending Normalization** - CRLF/LF handling with preservation options

### Safety Features
- **Destructive Pattern Detection** - Identifies potentially harmful changes
- **Binary File Detection** - Prevents corruption of binary assets
- **Large Change Warnings** - Alerts for patches with significant modifications
- **Secret Detection** - Identifies potential credentials in patches
- **Path Validation** - Prevents path traversal and injection attacks

### UI Features
- **Side-by-Side Diff View** - Compare original vs modified content
- **Unified Diff View** - Traditional patch format display
- **Per-Hunk Accept/Reject** - Granular control over patch application
- **Keyboard Shortcuts** - Efficient navigation and operation
- **Safety Warning Display** - Visual alerts for risky operations

## Installation

```bash
npm install @shmish-code/patch
```

## Quick Start

### Basic Patch Creation and Application

```typescript
import { PatchManager, UnifiedDiffGenerator } from '@shmish-code/patch';

const patchManager = new PatchManager();

// Create a patch
const original = 'line 1\nline 2\nline 3';
const modified = 'line 1\nmodified line 2\nline 3';

const patch = patchManager.createPatch('example.txt', original, modified);

// Apply patch with safety checks
const result = await patchManager.applyPatch(
  patch, 
  patch.hunks.map(h => h.id) // Accept all hunks
);

if (result.success) {
  console.log('Patch applied successfully');
} else {
  console.error('Patch failed:', result.errors);
}
```

### 3-Way Merge

```typescript
const base = 'line 1\nline 2\nline 3';
const ours = 'modified 1\nline 2\nline 3';
const theirs = 'line 1\nline 2\nmodified 3';

const mergeResult = patchManager.performThreeWayMerge(base, ours, theirs, {
  autoResolve: true,
  ignoreWhitespace: true
});

if (mergeResult.success) {
  console.log('Merge successful:', mergeResult.content);
} else {
  console.log('Conflicts detected:', mergeResult.conflicts.length);
}
```

### Interactive UI Integration

```tsx
import React, { useState } from 'react';
import { DiffModal, PatchManager } from '@shmish-code/patch';

function PatchReviewComponent() {
  const [patchManager] = useState(() => new PatchManager());
  const [currentPatch, setCurrentPatch] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleApplyPatch = async (acceptedHunkIds) => {
    const result = await patchManager.applyPatch(currentPatch, acceptedHunkIds);
    return result;
  };

  const handleRevert = async () => {
    await patchManager.revertFile(currentPatch.filePath);
  };

  return (
    <DiffModal
      patch={currentPatch}
      isOpen={isModalOpen}
      onClose={() => setIsModalOpen(false)}
      onApply={handleApplyPatch}
      onRevert={handleRevert}
      showSideBySide={true}
    />
  );
}
```

## API Reference

### PatchManager

Main class for managing patches with safety checks and backup functionality.

#### Methods

**`createPatch(filePath, original, modified, options?)`**
- Creates a unified patch from original and modified content
- Returns: `UnifiedPatch`

**`applyPatch(patch, acceptedHunkIds, options?)`**
- Applies selected hunks from a patch with safety validation
- Returns: `Promise<ApplyPatchResult>`

**`checkSafety(patch, options?)`**
- Performs comprehensive safety checks on a patch
- Returns: `Promise<SafetyCheckResult>`

**`performThreeWayMerge(base, ours, theirs, options?)`**
- Executes 3-way merge with conflict resolution
- Returns: `MergeResult`

**`revertFile(filePath)`**
- Restores file from backup
- Returns: `Promise<boolean>`

### UnifiedDiffGenerator

Low-level diff generation utilities.

**`generatePatch(filePath, original, modified, options?)`**
- Generates unified patch with metadata
- Returns: `UnifiedPatch`

**`applyHunks(originalContent, hunks, acceptedHunkIds)`**
- Applies specific hunks to content
- Returns: `string`

### SafetyChecker

Validation and safety utilities.

**`checkPatch(patch, options?)`**
- Comprehensive patch safety validation
- Returns: `Promise<SafetyCheckResult>`

**`validateApply(filePath, expectedContent)`**
- Validates file state before patch application
- Returns: `Promise<ValidationResult>`

## UI Components

### DiffModal

Interactive modal for patch review and application.

```tsx
<DiffModal
  patch={patch}
  isOpen={true}
  onClose={() => {}}
  onApply={async (hunkIds) => await applyPatch(hunkIds)}
  onRevert={async () => await revertChanges()}
  showSideBySide={true}
/>
```

#### Props
- `patch: UnifiedPatch` - Patch to display
- `isOpen: boolean` - Modal visibility
- `onClose: () => void` - Close handler
- `onApply: (hunkIds: string[]) => Promise<ApplyPatchResult>` - Apply handler
- `onRevert?: () => void` - Optional revert handler
- `showSideBySide?: boolean` - View mode preference

#### Keyboard Shortcuts
- `↑/↓ or j/k` - Navigate hunks
- `Space/Enter` - Toggle hunk acceptance
- `Cmd/Ctrl+Enter` - Apply selected hunks
- `Escape` - Close modal
- `A` - Accept all hunks
- `R` - Reject all hunks

### DiffViewer

Core diff display component with side-by-side and unified views.

### HunkControls

Sidebar component for hunk navigation and control.

## Configuration Options

### PatchOptions

```typescript
interface PatchOptions {
  ignoreWhitespace?: boolean;    // Ignore whitespace changes
  ignoreCase?: boolean;          // Case-insensitive comparison
  contextLines?: number;         // Lines of context (default: 3)
  normalizeLineEndings?: boolean; // Convert CRLF ↔ LF
  preservePermissions?: boolean;  // Maintain file permissions
  requireConfirmation?: boolean;  // Force confirmation for all changes
}
```

### Merge Options

```typescript
interface MergeOptions {
  autoResolve?: boolean;    // Attempt automatic conflict resolution
  favorOurs?: boolean;      // Prefer our changes in conflicts
  favorTheirs?: boolean;    // Prefer their changes in conflicts
  ignoreWhitespace?: boolean; // Ignore whitespace in conflict detection
}
```

## Safety Features

### Automatic Detection

The system automatically detects and warns about:

- **Binary Files** - Prevents corruption of images, executables, etc.
- **Large Changes** - Changes exceeding 100 lines trigger confirmation
- **Destructive Patterns** - Deletion of exports, main functions, entire files
- **Suspicious Code** - `eval()`, `innerHTML`, environment variable modification
- **Potential Secrets** - API keys, passwords, tokens in patches
- **Path Issues** - Traversal attempts, absolute paths, shell injection

### Manual Safety Overrides

```typescript
// Force application despite safety warnings
const result = await patchManager.applyPatch(patch, hunkIds, {
  requireConfirmation: true  // Acknowledges risks
});
```

## Testing

Comprehensive test suite covering:

- ✅ Unified diff generation and application
- ✅ 3-way merge scenarios and conflict resolution
- ✅ Safety checks and validation
- ✅ EOF and line ending preservation
- ✅ Binary file handling
- ✅ Backup and restore functionality
- ✅ Error handling and edge cases

Run tests:
```bash
npm test
```

Run with coverage:
```bash
npm test -- --coverage
```

## Examples

### Advanced Patch Application

```typescript
import { PatchManager, SafetyChecker } from '@shmish-code/patch';

async function smartPatchApplication(filePath: string, original: string, modified: string) {
  const patchManager = new PatchManager();
  
  // Create patch with options
  const patch = patchManager.createPatch(filePath, original, modified, {
    contextLines: 5,
    normalizeLineEndings: true,
    ignoreWhitespace: true
  });
  
  // Check safety first
  const safetyResult = await patchManager.checkSafety(patch);
  
  if (safetyResult.destructive) {
    console.warn('Destructive changes detected:', safetyResult.warnings);
    
    // Show user warnings and get confirmation
    const userConfirmed = await getUserConfirmation(safetyResult.warnings);
    if (!userConfirmed) {
      return { success: false, reason: 'User cancelled due to safety concerns' };
    }
  }
  
  // Apply with backup
  const result = await patchManager.applyPatch(patch, patch.hunks.map(h => h.id), {
    requireConfirmation: safetyResult.requiresConfirmation
  });
  
  if (!result.success) {
    console.error('Patch failed, backup available for revert');
    return result;
  }
  
  console.log(`Applied ${result.appliedHunks.length} hunks successfully`);
  return result;
}
```

### Conflict Resolution Workflow

```typescript
function resolveConflicts(base: string, ours: string, theirs: string) {
  const patchManager = new PatchManager();
  
  // Attempt automatic merge
  let mergeResult = patchManager.performThreeWayMerge(base, ours, theirs, {
    autoResolve: true,
    ignoreWhitespace: true
  });
  
  if (mergeResult.success) {
    return mergeResult.content;
  }
  
  // Fallback strategies
  if (mergeResult.conflicts.length === 1) {
    // Single conflict - try word-level merge
    mergeResult = patchManager.performThreeWayMerge(base, ours, theirs, {
      favorOurs: true  // Or favorTheirs based on context
    });
  }
  
  if (!mergeResult.success) {
    // Manual resolution required
    console.log(`${mergeResult.conflicts.length} conflicts require manual resolution`);
    return showConflictResolutionUI(mergeResult);
  }
  
  return mergeResult.content;
}
```

## Contributing

The patch system is designed to be extensible and maintainable:

1. **Core Logic** - Well-tested algorithms in `src/generator/` and `src/merge/`
2. **Safety Checks** - Configurable validation in `src/safety/`
3. **UI Components** - Reusable React components in `src/ui/`
4. **Type Safety** - Comprehensive TypeScript definitions in `src/types/`

## License

MIT License - see LICENSE file for details.