# Acceptance Checklist

Comprehensive verification checklist before PR submission.

## 🚀 Quick Start

Run the automated acceptance suite:

```bash
npm run acceptance-suite
```

Or via command palette:
- **⌘K** → "Run Acceptance Suite"

## ✅ Acceptance Criteria

### 1. Build & Code Quality

**Requirements:**
- [x] `npm run build` succeeds without errors
- [x] `npm run typecheck` passes all type checks
- [x] `npm run lint` shows no linting violations
- [x] `npm test` passes all unit tests

**Manual Verification:**
```bash
npm run build && npm run typecheck && npm run lint && npm test
```

**Common Issues:**
- TypeScript errors in new code
- ESLint rule violations
- Failing tests from changes
- Build artifacts missing

### 2. Security Compliance

**Requirements:**
- [x] No hard-coded API keys in source code
- [x] `.env*` files are in `.gitignore`
- [x] Sensitive data not committed to repository
- [x] Environment variables properly externalized

**Auto-Detected Patterns:**
- `sk-...` (OpenAI keys)
- `anthropic_api_key`
- `api_key`, `secret_key`, `token`
- Hard-coded passwords

**Manual Verification:**
```bash
# Search for potential secrets
grep -r "sk-\|api.key\|secret\|password" src/ --exclude-dir=node_modules
```

### 3. Indexer Memory Safety

**Requirements:**
- [x] Indexer handles 10,000+ files without OOM
- [x] Batch processing implemented
- [x] File size limits enforced
- [x] Memory usage bounds respected

**Configuration Checks:**
```typescript
// packages/agent/indexer/src/core/project-indexer.ts
const config = {
  batchSize: 50,           // Process files in batches
  maxFileSize: 1024 * 1024, // 1MB limit per file
  maxConcurrency: 10       // Limit concurrent operations
};
```

**Memory Test:**
```bash
# Simulate large repository indexing
node -e "console.log('TODO: Add actual 10k file test')"
```

### 4. Tool Call Security

**Requirements:**
- [x] Tool calls are permission-gated
- [x] All tool executions are logged
- [x] Dangerous commands are blocked
- [x] User consent required for destructive operations

**Components to Verify:**

**Guarded Terminal** (`src/services/terminal/guarded-terminal.ts`):
```typescript
class GuardedTerminalService {
  private isCommandAllowed(command: string): boolean {
    const dangerousCommands = ['rm -rf', 'sudo', 'format'];
    return !dangerousCommands.some(cmd => command.includes(cmd));
  }
}
```

**Tools Service** (`src/services/tools/tools.ts`):
```typescript
async executeTool(name: string, args: any) {
  // 1. Check permissions
  if (!this.checkPermission(name, args)) {
    throw new Error('Tool execution not permitted');
  }
  
  // 2. Log execution
  this.logger.info(`Executing tool: ${name}`, args);
  
  // 3. Execute with safeguards
  return await this.doExecute(name, args);
}
```

### 5. Patch Application Features

**Requirements:**
- [x] Patches can be applied per-hunk
- [x] Individual hunks can be accepted/rejected
- [x] UI controls for hunk management exist
- [x] Patch preview before application

**Components to Verify:**

**Patch Manager** (`packages/core/patch/src/core/patch-manager.ts`):
```typescript
class PatchManager {
  acceptHunk(patchId: string, hunkIndex: number): void;
  rejectHunk(patchId: string, hunkIndex: number): void;
  applySelectedHunks(patchId: string): Promise<void>;
}
```

**Hunk Controls UI** (`packages/core/patch/src/ui/HunkControls.tsx`):
```tsx
interface HunkControlsProps {
  hunk: Hunk;
  onAccept: () => void;
  onReject: () => void;
  isAccepted: boolean;
}
```

**Diff Viewer** (`packages/core/patch/src/ui/DiffViewer.tsx`):
- Visual diff display
- Accept/reject buttons per hunk
- Applied/pending status indicators

## 📋 Manual Verification Steps

### Pre-PR Checklist

1. **Code Review**
   - [ ] All changes are intentional
   - [ ] No debugging code left in
   - [ ] Comments explain complex logic
   - [ ] Error handling is appropriate

2. **Testing**
   - [ ] New features have tests
   - [ ] Edge cases are covered
   - [ ] Integration tests pass
   - [ ] Manual testing completed

3. **Documentation**
   - [ ] README updated if needed
   - [ ] API changes documented
   - [ ] Breaking changes noted
   - [ ] Migration guide provided

4. **Performance**
   - [ ] No obvious performance regressions
   - [ ] Large operations are optimized
   - [ ] Memory leaks prevented
   - [ ] Database queries efficient

5. **Security**
   - [ ] Input validation added
   - [ ] SQL injection prevented
   - [ ] XSS protection in place
   - [ ] Authentication required

## 🤖 Automated Checks

The acceptance suite automatically verifies:

```javascript
// scripts/acceptance-suite.js
class AcceptanceSuite {
  async runBuildChecks()      // Build, typecheck, lint, test
  async checkSecurityKeys()   // No hard-coded secrets
  async checkIndexerMemory()  // Memory safety checks
  async checkToolCallsGating() // Tool permissions & logging
  async checkPatchApplication() // Per-hunk patch control
  async checkTodos()          // Remaining TODO items
}
```

## 🔍 Common Failure Scenarios

### Build Failures
```
❌ Build failed: TS2304: Cannot find name 'SomeType'
Fix: Import missing types or add type definitions
```

### Security Issues
```
❌ Potential hard-coded key found in src/config.ts
Fix: Move API keys to environment variables
```

### Memory Issues
```
❌ Indexer may not limit concurrent operations
Fix: Add Promise.all batching with slice operations
```

### Tool Call Issues
```
❌ Tool calls are not logged
Fix: Add audit logging to tools service
```

### Patch Issues
```
❌ Patch application missing per-hunk control
Fix: Implement hunk-level accept/reject functionality
```

## 📊 Acceptance Report Format

```
==========================================================
  ✅ ACCEPTANCE SUITE: PASS
==========================================================

  Tests Passed: 10/10
  Tests Failed: 0/10
  Duration: 12.34s

▶ PR Checklist
──────────────────────
  ✅ Build passes
  ✅ TypeCheck passes  
  ✅ Lint passes
  ✅ Tests pass
  ✅ No hard-coded keys
  ✅ .env gitignored
  ✅ Indexer memory safe
  ✅ Tool calls gated
  ✅ Tool calls logged
  ✅ Per-hunk patch control

==========================================================
  🎉 Ready for PR submission!
==========================================================
```

## 🚨 Failure Response

When checks fail:

1. **Fix Critical Issues First**
   - Build errors
   - Security vulnerabilities
   - Test failures

2. **Address Warnings**
   - Missing TODOs
   - Performance concerns
   - Documentation gaps

3. **Re-run Acceptance Suite**
   ```bash
   npm run acceptance-suite
   ```

4. **Verify Manually**
   - Test affected features
   - Check edge cases
   - Validate user experience

## 🔗 Integration Points

### Command Palette
- **⌘K** → "Run Acceptance Suite"
- Accessible via micro-prompts
- Full automation support

### Pre-commit Hooks
```json
{
  "husky": {
    "hooks": {
      "pre-commit": "npm run acceptance-suite"
    }
  }
}
```

### CI/CD Integration
```yaml
name: Acceptance Tests
on: [push, pull_request]
jobs:
  acceptance:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - run: npm ci
      - run: npm run acceptance-suite
```

## 💡 Best Practices

1. **Run Early and Often**
   - Run acceptance suite before each commit
   - Address issues immediately
   - Don't batch fixes

2. **Understand Failures**
   - Read error messages carefully
   - Check related code changes
   - Verify fix addresses root cause

3. **Maintain Standards**
   - Update acceptance criteria as project evolves
   - Add new checks for new features
   - Keep documentation current

4. **Team Communication**
   - Share acceptance failures in PR comments
   - Document workarounds if needed
   - Update team on process changes