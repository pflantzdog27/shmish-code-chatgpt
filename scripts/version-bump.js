#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Colors for output
const colors = {
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m'
};

// Helper functions
const log = {
  info: (msg) => console.log(`${colors.blue}[INFO]${colors.reset} ${msg}`),
  success: (msg) => console.log(`${colors.green}[SUCCESS]${colors.reset} ${msg}`),
  warning: (msg) => console.log(`${colors.yellow}[WARNING]${colors.reset} ${msg}`),
  error: (msg) => console.log(`${colors.red}[ERROR]${colors.reset} ${msg}`)
};

function showUsage() {
  console.log(`
Usage: node version-bump.js [OPTIONS] <version_type>

Version types:
  major     Bump major version (1.0.0 -> 2.0.0)
  minor     Bump minor version (1.0.0 -> 1.1.0)  
  patch     Bump patch version (1.0.0 -> 1.0.1)
  premajor  Bump to next major pre-release (1.0.0 -> 2.0.0-0)
  preminor  Bump to next minor pre-release (1.0.0 -> 1.1.0-0)
  prepatch  Bump to next patch pre-release (1.0.0 -> 1.0.1-0)
  prerelease Bump pre-release version (1.0.0-0 -> 1.0.0-1)

Options:
  -h, --help     Show this help message
  -n, --no-git   Don't create git commit and tag
  -d, --dry-run  Show what would be done without making changes
  --preid        Set pre-release identifier (default: beta)

Examples:
  node version-bump.js patch                    # 1.0.0 -> 1.0.1
  node version-bump.js minor                    # 1.0.0 -> 1.1.0
  node version-bump.js major                    # 1.0.0 -> 2.0.0
  node version-bump.js prerelease --preid=alpha # 1.0.0 -> 1.0.1-alpha.0
  node version-bump.js patch --dry-run          # Show what would happen
  node version-bump.js minor --no-git           # Bump version but don't commit
`);
}

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    noGit: false,
    dryRun: false,
    preid: 'beta',
    versionType: null
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    
    switch (arg) {
      case '-h':
      case '--help':
        showUsage();
        process.exit(0);
        break;
      
      case '-n':
      case '--no-git':
        options.noGit = true;
        break;
      
      case '-d':
      case '--dry-run':
        options.dryRun = true;
        break;
      
      case '--preid':
        if (i + 1 < args.length) {
          options.preid = args[++i];
        } else {
          log.error('--preid requires a value');
          process.exit(1);
        }
        break;
      
      default:
        if (arg.startsWith('--preid=')) {
          options.preid = arg.split('=')[1];
        } else if (['major', 'minor', 'patch', 'premajor', 'preminor', 'prepatch', 'prerelease'].includes(arg)) {
          if (options.versionType) {
            log.error('Multiple version types specified');
            process.exit(1);
          }
          options.versionType = arg;
        } else {
          log.error(`Unknown option: ${arg}`);
          showUsage();
          process.exit(1);
        }
        break;
    }
  }

  return options;
}

function execCommand(command, options = {}) {
  try {
    return execSync(command, { 
      encoding: 'utf8', 
      stdio: options.silent ? 'pipe' : 'inherit',
      ...options 
    }).trim();
  } catch (error) {
    if (!options.ignoreError) {
      throw error;
    }
    return null;
  }
}

function isGitRepo() {
  try {
    execCommand('git rev-parse --git-dir', { silent: true });
    return true;
  } catch {
    return false;
  }
}

function isWorkingDirClean() {
  try {
    const output = execCommand('git status --porcelain', { silent: true });
    return output.length === 0;
  } catch {
    return false;
  }
}

function getCurrentVersion() {
  try {
    const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    return packageJson.version;
  } catch (error) {
    log.error('Failed to read package.json');
    process.exit(1);
  }
}

function calculateNewVersion(versionType, preid) {
  try {
    let command = `npm version --no-git-tag-version ${versionType}`;
    if (versionType.startsWith('pre') || versionType === 'prerelease') {
      command += ` --preid=${preid}`;
    }
    
    const result = execCommand(command, { silent: true });
    return result.replace(/^v/, '');
  } catch (error) {
    log.error(`Failed to calculate new version: ${error.message}`);
    process.exit(1);
  }
}

function updateChangelog(version, versionType) {
  const changelogPath = 'CHANGELOG.md';
  
  if (!fs.existsSync(changelogPath)) {
    log.info('CHANGELOG.md not found, skipping changelog update');
    return;
  }

  try {
    const changelog = fs.readFileSync(changelogPath, 'utf8');
    const date = new Date().toISOString().split('T')[0];
    
    let entry;
    if (versionType.startsWith('pre')) {
      entry = `## [${version}] - ${date} - Pre-release\n\n### Added\n- Pre-release version ${version}\n\n`;
    } else {
      entry = `## [${version}] - ${date}\n\n### Added\n- Version ${version} release\n\n`;
    }
    
    // Find the first line that starts with ## (after the title)
    const lines = changelog.split('\n');
    let insertIndex = 1;
    
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].startsWith('## ')) {
        insertIndex = i;
        break;
      }
    }
    
    lines.splice(insertIndex, 0, entry);
    fs.writeFileSync(changelogPath, lines.join('\n'));
    
    log.info('Updated CHANGELOG.md');
  } catch (error) {
    log.warning(`Failed to update CHANGELOG.md: ${error.message}`);
  }
}

function createGitCommitAndTag(version) {
  try {
    // Stage files
    const filesToAdd = ['package.json'];
    if (fs.existsSync('package-lock.json')) {
      filesToAdd.push('package-lock.json');
    }
    if (fs.existsSync('CHANGELOG.md')) {
      filesToAdd.push('CHANGELOG.md');
    }
    
    execCommand(`git add ${filesToAdd.join(' ')}`);
    
    // Commit
    execCommand(`git commit -m "chore: bump version to ${version}"`);
    
    // Tag
    execCommand(`git tag -a "v${version}" -m "Version ${version}"`);
    
    log.success(`Created git commit and tag v${version}`);
    
    // Show next steps
    console.log('');
    log.info('Next steps:');
    console.log('  1. Review the changes: git show');
    console.log('  2. Push the changes: git push origin main');
    console.log(`  3. Push the tag: git push origin v${version}`);
    console.log('  4. Or push both: git push origin main --tags');
    
  } catch (error) {
    log.error(`Git operations failed: ${error.message}`);
    process.exit(1);
  }
}

function main() {
  const options = parseArgs();
  
  // Validate arguments
  if (!options.versionType) {
    log.error('Version type is required');
    showUsage();
    process.exit(1);
  }

  // Check if we're in a git repository
  if (!options.noGit && !isGitRepo()) {
    log.error('Not in a git repository. Use --no-git to skip git operations.');
    process.exit(1);
  }

  // Check if working directory is clean
  if (!options.noGit && !options.dryRun && !isWorkingDirClean()) {
    log.error('Working directory is not clean. Please commit or stash your changes.');
    process.exit(1);
  }

  // Check if package.json exists
  if (!fs.existsSync('package.json')) {
    log.error('package.json not found in current directory');
    process.exit(1);
  }

  // Get current version
  const currentVersion = getCurrentVersion();
  log.info(`Current version: ${currentVersion}`);

  // Calculate new version
  const newVersion = calculateNewVersion(options.versionType, options.preid);
  
  if (options.dryRun) {
    // Restore package.json for dry run
    execCommand('git checkout package.json package-lock.json', { ignoreError: true, silent: true });
  }

  log.info(`New version: ${newVersion}`);

  if (options.dryRun) {
    log.warning('DRY RUN - No changes made');
    process.exit(0);
  }

  // Update package-lock.json if it exists
  if (fs.existsSync('package-lock.json')) {
    log.info('Updating package-lock.json...');
    execCommand('npm install --package-lock-only', { silent: true });
  }

  // Update changelog
  updateChangelog(newVersion, options.versionType);

  // Git operations
  if (!options.noGit) {
    log.info('Creating git commit and tag...');
    createGitCommitAndTag(newVersion);
  }

  log.success(`Version bumped from ${currentVersion} to ${newVersion}`);

  // Show what files were modified
  console.log('');
  log.info('Modified files:');
  console.log('  - package.json');
  if (fs.existsSync('package-lock.json')) {
    console.log('  - package-lock.json');
  }
  if (fs.existsSync('CHANGELOG.md')) {
    console.log('  - CHANGELOG.md');
  }

  console.log('');
  log.success('Version bump completed successfully!');
}

if (require.main === module) {
  main();
}

module.exports = { main, parseArgs, getCurrentVersion, calculateNewVersion };