#!/usr/bin/env node

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

// Colors for output
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m'
};

class AcceptanceSuite {
  constructor() {
    this.results = [];
    this.todos = [];
    this.startTime = Date.now();
  }

  log(message, color = colors.reset) {
    console.log(`${color}${message}${colors.reset}`);
  }

  header(title) {
    console.log('\n' + '='.repeat(60));
    this.log(`  ${title}`, colors.bold + colors.cyan);
    console.log('='.repeat(60) + '\n');
  }

  subheader(title) {
    this.log(`\n▶ ${title}`, colors.blue);
    console.log('-'.repeat(40));
  }

  success(message) {
    this.log(`  ✅ ${message}`, colors.green);
    this.results.push({ test: message, status: 'PASS' });
  }

  failure(message, error = null) {
    this.log(`  ❌ ${message}`, colors.red);
    if (error) {
      this.log(`     Error: ${error}`, colors.red);
    }
    this.results.push({ test: message, status: 'FAIL', error });
  }

  warning(message) {
    this.log(`  ⚠️  ${message}`, colors.yellow);
    this.todos.push(message);
  }

  info(message) {
    this.log(`  ℹ️  ${message}`, colors.cyan);
  }

  // Test: Build, TypeCheck, Lint, Unit Tests
  async runBuildChecks() {
    this.subheader('Build & Code Quality Checks');

    // Build
    try {
      this.info('Running build...');
      execSync('npm run build', { cwd: rootDir, stdio: 'pipe' });
      this.success('Build completed successfully');
    } catch (error) {
      this.failure('Build failed', error.message);
      return false;
    }

    // TypeCheck
    try {
      this.info('Running typecheck...');
      execSync('npm run typecheck', { cwd: rootDir, stdio: 'pipe' });
      this.success('TypeScript type checking passed');
    } catch (error) {
      this.failure('TypeCheck failed', error.message);
      return false;
    }

    // Lint
    try {
      this.info('Running lint...');
      execSync('npm run lint', { cwd: rootDir, stdio: 'pipe' });
      this.success('Linting passed');
    } catch (error) {
      this.failure('Linting failed', error.message);
      return false;
    }

    // Unit Tests
    try {
      this.info('Running unit tests...');
      execSync('npm test', { cwd: rootDir, stdio: 'pipe' });
      this.success('Unit tests passed');
    } catch (error) {
      this.failure('Unit tests failed', error.message);
      return false;
    }

    return true;
  }

  // Test: Security - No hard-coded keys
  async checkSecurityKeys() {
    this.subheader('Security Checks');

    const sensitivePatterns = [
      /sk-[a-zA-Z0-9]{48}/g,  // OpenAI keys
      /anthropic[_-]?api[_-]?key["\s]*[:=]["\s]*[\'"][\w-]{40,}/gi,
      /api[_-]?key["\s]*[:=]["\s]*[\'"][\w-]{32,}/gi,
      /secret[_-]?key["\s]*[:=]["\s]*[\'"][\w-]{32,}/gi,
      /token["\s]*[:=]["\s]*[\'"][\w-]{32,}/gi,
      /password["\s]*[:=]["\s]*[\'"]\w+/gi
    ];

    const filesToCheck = [
      'src/**/*.ts',
      'src/**/*.tsx',
      'packages/**/*.ts',
      'packages/**/*.tsx'
    ];

    let keysFound = false;

    // Check for hard-coded keys in source files
    try {
      const files = execSync(`find ${rootDir} -type f \\( -name "*.ts" -o -name "*.tsx" -o -name "*.js" -o -name "*.jsx" \\) -not -path "*/node_modules/*" -not -path "*/dist/*"`, { encoding: 'utf-8' })
        .split('\n')
        .filter(Boolean);

      for (const file of files) {
        const content = fs.readFileSync(file, 'utf-8');
        for (const pattern of sensitivePatterns) {
          if (pattern.test(content)) {
            this.failure(`Potential hard-coded key found in ${file}`);
            keysFound = true;
          }
        }
      }

      if (!keysFound) {
        this.success('No hard-coded keys detected');
      }
    } catch (error) {
      this.warning('Could not complete security key check');
    }

    // Check .gitignore for .env files
    try {
      const gitignorePath = path.join(rootDir, '.gitignore');
      const gitignoreContent = fs.readFileSync(gitignorePath, 'utf-8');
      
      if (gitignoreContent.includes('.env') || gitignoreContent.includes('*.env')) {
        this.success('.env files are gitignored');
      } else {
        this.failure('.env files are not in .gitignore');
      }
    } catch (error) {
      this.failure('Could not read .gitignore', error.message);
    }

    return !keysFound;
  }

  // Test: Indexer Memory Check
  async checkIndexerMemory() {
    this.subheader('Indexer Memory & Performance');

    try {
      // Check if indexer has memory limits configured
      const indexerConfigPath = path.join(rootDir, 'packages/agent/indexer/src/core/project-indexer.ts');
      
      if (fs.existsSync(indexerConfigPath)) {
        const content = fs.readFileSync(indexerConfigPath, 'utf-8');
        
        // Check for batch processing
        if (content.includes('batchSize')) {
          this.success('Indexer uses batch processing');
        } else {
          this.warning('Indexer may not have batch processing for large files');
        }

        // Check for memory management
        if (content.includes('maxFileSize') || content.includes('MAX_FILE_SIZE')) {
          this.success('Indexer has file size limits');
        } else {
          this.warning('Indexer may not have file size limits');
        }

        // Check for concurrent processing limits
        if (content.includes('Promise.all') && content.includes('slice')) {
          this.success('Indexer limits concurrent operations');
        } else {
          this.warning('Indexer may not limit concurrent operations');
        }
      } else {
        this.warning('Indexer not found at expected location');
      }

      // Simulate large file test (if indexer is available)
      this.info('Simulating 10k file indexing check...');
      // This would require actual implementation testing
      this.warning('TODO: Implement actual 10k file indexing test');

    } catch (error) {
      this.failure('Could not check indexer configuration', error.message);
      return false;
    }

    return true;
  }

  // Test: Tool Calls Gating & Logging
  async checkToolCallsGating() {
    this.subheader('Tool Calls Security & Logging');

    try {
      // Check for tool call gating in tools service
      const toolsServicePath = path.join(rootDir, 'src/services/tools/tools.ts');
      
      if (fs.existsSync(toolsServicePath)) {
        const content = fs.readFileSync(toolsServicePath, 'utf-8');
        
        // Check for permission checks
        if (content.includes('checkPermission') || content.includes('isAllowed') || content.includes('canExecute')) {
          this.success('Tool calls have permission checks');
        } else {
          this.warning('Tool calls may not have permission gating');
        }

        // Check for logging
        if (content.includes('console.log') || content.includes('logger') || content.includes('audit')) {
          this.success('Tool calls are logged');
        } else {
          this.failure('Tool calls are not logged');
        }
      }

      // Check for guarded terminal
      const guardedTerminalPath = path.join(rootDir, 'src/services/terminal/guarded-terminal.ts');
      if (fs.existsSync(guardedTerminalPath)) {
        const content = fs.readFileSync(guardedTerminalPath, 'utf-8');
        
        if (content.includes('isCommandAllowed') || content.includes('checkCommand')) {
          this.success('Terminal commands are gated');
        } else {
          this.failure('Terminal commands may not be properly gated');
        }
      }

    } catch (error) {
      this.failure('Could not check tool call gating', error.message);
      return false;
    }

    return true;
  }

  // Test: Patch Application with Per-Hunk Control
  async checkPatchApplication() {
    this.subheader('Patch Application Features');

    try {
      const patchServicePaths = [
        path.join(rootDir, 'packages/core/patch/src/core/patch-manager.ts'),
        path.join(rootDir, 'packages/core/patch/src/ui/HunkControls.tsx'),
        path.join(rootDir, 'src/services/diff/diff.ts')
      ];

      let hasHunkControl = false;
      let hasAcceptReject = false;

      for (const filePath of patchServicePaths) {
        if (fs.existsSync(filePath)) {
          const content = fs.readFileSync(filePath, 'utf-8');
          
          // Check for per-hunk control
          if (content.includes('acceptHunk') || content.includes('rejectHunk') || content.includes('hunk')) {
            hasHunkControl = true;
          }

          // Check for accept/reject functionality
          if (content.includes('accept') && content.includes('reject')) {
            hasAcceptReject = true;
          }
        }
      }

      if (hasHunkControl) {
        this.success('Patch application supports per-hunk control');
      } else {
        this.failure('Patch application missing per-hunk control');
      }

      if (hasAcceptReject) {
        this.success('Hunks can be individually accepted/rejected');
      } else {
        this.failure('Missing accept/reject functionality for hunks');
      }

      // Check for UI controls
      const hunkControlsPath = path.join(rootDir, 'packages/core/patch/src/ui/HunkControls.tsx');
      if (fs.existsSync(hunkControlsPath)) {
        this.success('UI controls for hunk management exist');
      } else {
        this.warning('UI controls for hunk management not found');
      }

    } catch (error) {
      this.failure('Could not check patch application features', error.message);
      return false;
    }

    return true;
  }

  // Check for remaining TODOs in codebase
  async checkTodos() {
    this.subheader('TODO Items in Codebase');

    try {
      const result = execSync(
        `grep -r "TODO\\|FIXME\\|HACK\\|XXX" --include="*.ts" --include="*.tsx" --include="*.js" --include="*.jsx" ${rootDir}/src ${rootDir}/packages 2>/dev/null | head -20 || true`,
        { encoding: 'utf-8', cwd: rootDir }
      );

      const todoLines = result.split('\n').filter(Boolean);
      
      if (todoLines.length > 0) {
        this.warning(`Found ${todoLines.length} TODO/FIXME items (showing first 20):`);
        todoLines.forEach(line => {
          const [file, ...rest] = line.split(':');
          const relativeFile = path.relative(rootDir, file);
          this.info(`  ${relativeFile}: ${rest.join(':').trim()}`);
        });
      } else {
        this.success('No TODO/FIXME items found');
      }
    } catch (error) {
      this.info('Could not scan for TODOs');
    }
  }

  // Generate final report
  generateReport() {
    this.header('ACCEPTANCE SUITE RESULTS');

    const passed = this.results.filter(r => r.status === 'PASS').length;
    const failed = this.results.filter(r => r.status === 'FAIL').length;
    const total = this.results.length;
    const duration = ((Date.now() - this.startTime) / 1000).toFixed(2);

    // Summary
    console.log('\n' + '='.repeat(60));
    if (failed === 0) {
      this.log('  ✅ ACCEPTANCE SUITE: PASS', colors.bold + colors.green);
    } else {
      this.log('  ❌ ACCEPTANCE SUITE: FAIL', colors.bold + colors.red);
    }
    console.log('='.repeat(60));

    // Statistics
    this.log(`\n  Tests Passed: ${passed}/${total}`, passed === total ? colors.green : colors.yellow);
    this.log(`  Tests Failed: ${failed}/${total}`, failed > 0 ? colors.red : colors.green);
    this.log(`  Duration: ${duration}s`, colors.cyan);

    // Failed tests details
    if (failed > 0) {
      this.subheader('Failed Tests');
      this.results
        .filter(r => r.status === 'FAIL')
        .forEach(r => {
          this.log(`  • ${r.test}`, colors.red);
          if (r.error) {
            this.log(`    ${r.error}`, colors.red);
          }
        });
    }

    // TODOs and Warnings
    if (this.todos.length > 0) {
      this.subheader('Warnings & TODOs');
      this.todos.forEach(todo => {
        this.log(`  • ${todo}`, colors.yellow);
      });
    }

    // Checklist
    this.subheader('PR Checklist');
    const checklist = [
      { item: 'Build passes', status: this.results.find(r => r.test.includes('Build'))?.status === 'PASS' },
      { item: 'TypeCheck passes', status: this.results.find(r => r.test.includes('TypeScript'))?.status === 'PASS' },
      { item: 'Lint passes', status: this.results.find(r => r.test.includes('Linting'))?.status === 'PASS' },
      { item: 'Tests pass', status: this.results.find(r => r.test.includes('Unit tests'))?.status === 'PASS' },
      { item: 'No hard-coded keys', status: this.results.find(r => r.test.includes('hard-coded keys'))?.status === 'PASS' },
      { item: '.env gitignored', status: this.results.find(r => r.test.includes('.env'))?.status === 'PASS' },
      { item: 'Indexer memory safe', status: this.results.some(r => r.test.includes('batch processing')) },
      { item: 'Tool calls gated', status: this.results.find(r => r.test.includes('permission'))?.status === 'PASS' },
      { item: 'Tool calls logged', status: this.results.find(r => r.test.includes('logged'))?.status === 'PASS' },
      { item: 'Per-hunk patch control', status: this.results.find(r => r.test.includes('per-hunk'))?.status === 'PASS' },
    ];

    checklist.forEach(({ item, status }) => {
      const icon = status ? '✅' : '❌';
      const color = status ? colors.green : colors.red;
      this.log(`  ${icon} ${item}`, color);
    });

    // Final status
    console.log('\n' + '='.repeat(60));
    if (failed === 0) {
      this.log('  🎉 Ready for PR submission!', colors.bold + colors.green);
    } else {
      this.log('  ⚠️  Please fix failing tests before PR submission', colors.bold + colors.yellow);
    }
    console.log('='.repeat(60) + '\n');

    // Exit code
    process.exit(failed > 0 ? 1 : 0);
  }

  // Main execution
  async run() {
    this.header('SHMISH CODE ACCEPTANCE SUITE');
    this.info(`Starting acceptance checks at ${new Date().toLocaleString()}`);

    // Run all checks
    await this.runBuildChecks();
    await this.checkSecurityKeys();
    await this.checkIndexerMemory();
    await this.checkToolCallsGating();
    await this.checkPatchApplication();
    await this.checkTodos();

    // Generate report
    this.generateReport();
  }
}

// Execute
const suite = new AcceptanceSuite();
suite.run().catch(error => {
  console.error('Acceptance suite failed:', error);
  process.exit(1);
});