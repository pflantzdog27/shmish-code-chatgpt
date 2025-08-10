#!/usr/bin/env node

const fs = require('fs');
const { execSync } = require('child_process');

// Colors for output
const colors = {
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m'
};

const log = {
  info: (msg) => console.log(`${colors.blue}[INFO]${colors.reset} ${msg}`),
  success: (msg) => console.log(`${colors.green}[SUCCESS]${colors.reset} ${msg}`),
  warning: (msg) => console.log(`${colors.yellow}[WARNING]${colors.reset} ${msg}`),
  error: (msg) => console.log(`${colors.red}[ERROR]${colors.reset} ${msg}`)
};

function showUsage() {
  console.log(`
Usage: node generate-changelog.js [OPTIONS]

Options:
  -h, --help          Show this help message
  -f, --from <tag>    Generate changelog from this tag (default: last tag)
  -t, --to <tag>      Generate changelog to this tag (default: HEAD)
  -o, --output <file> Output file (default: CHANGELOG.md)
  --template <file>   Use custom template file
  --append            Append to existing changelog instead of replacing
  --dry-run           Show what would be generated without writing files

Examples:
  node generate-changelog.js                 # Generate from last tag to HEAD
  node generate-changelog.js --from v1.0.0   # Generate from v1.0.0 to HEAD
  node generate-changelog.js --to v1.2.0     # Generate from last tag to v1.2.0
  node generate-changelog.js --append        # Append to existing changelog
  node generate-changelog.js --dry-run       # Preview changes
`);
}

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    from: null,
    to: 'HEAD',
    output: 'CHANGELOG.md',
    template: null,
    append: false,
    dryRun: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    
    switch (arg) {
      case '-h':
      case '--help':
        showUsage();
        process.exit(0);
        break;
      
      case '-f':
      case '--from':
        if (i + 1 < args.length) {
          options.from = args[++i];
        } else {
          log.error(`${arg} requires a value`);
          process.exit(1);
        }
        break;
      
      case '-t':
      case '--to':
        if (i + 1 < args.length) {
          options.to = args[++i];
        } else {
          log.error(`${arg} requires a value`);
          process.exit(1);
        }
        break;
      
      case '-o':
      case '--output':
        if (i + 1 < args.length) {
          options.output = args[++i];
        } else {
          log.error(`${arg} requires a value`);
          process.exit(1);
        }
        break;
      
      case '--template':
        if (i + 1 < args.length) {
          options.template = args[++i];
        } else {
          log.error(`${arg} requires a value`);
          process.exit(1);
        }
        break;
      
      case '--append':
        options.append = true;
        break;
      
      case '--dry-run':
        options.dryRun = true;
        break;
      
      default:
        log.error(`Unknown option: ${arg}`);
        showUsage();
        process.exit(1);
    }
  }

  return options;
}

function execCommand(command) {
  try {
    return execSync(command, { encoding: 'utf8' }).trim();
  } catch (error) {
    log.error(`Command failed: ${command}`);
    log.error(error.message);
    process.exit(1);
  }
}

function getLastTag() {
  try {
    return execSync('git describe --tags --abbrev=0', { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

function getAllTags() {
  try {
    const output = execSync('git tag --sort=-version:refname', { encoding: 'utf8' }).trim();
    return output ? output.split('\n') : [];
  } catch {
    return [];
  }
}

function getCommitsBetween(from, to) {
  const range = from ? `${from}..${to}` : to;
  const command = `git log ${range} --pretty=format:"%H|%s|%an|%ad" --date=short`;
  
  try {
    const output = execCommand(command);
    return output.split('\n').map(line => {
      const [hash, subject, author, date] = line.split('|');
      return { hash, subject, author, date };
    });
  } catch {
    return [];
  }
}

function categorizeCommit(commit) {
  const subject = commit.subject.toLowerCase();
  
  // Conventional commit patterns
  if (subject.match(/^feat(\(.+\))?:/)) {
    return 'features';
  }
  if (subject.match(/^fix(\(.+\))?:/)) {
    return 'fixes';
  }
  if (subject.match(/^docs(\(.+\))?:/)) {
    return 'documentation';
  }
  if (subject.match(/^style(\(.+\))?:/)) {
    return 'style';
  }
  if (subject.match(/^refactor(\(.+\))?:/)) {
    return 'refactoring';
  }
  if (subject.match(/^perf(\(.+\))?:/)) {
    return 'performance';
  }
  if (subject.match(/^test(\(.+\))?:/)) {
    return 'testing';
  }
  if (subject.match(/^build(\(.+\))?:/)) {
    return 'build';
  }
  if (subject.match(/^ci(\(.+\))?:/)) {
    return 'ci';
  }
  if (subject.match(/^chore(\(.+\))?:/)) {
    return 'maintenance';
  }
  
  // Other patterns
  if (subject.includes('breaking') || subject.includes('!:')) {
    return 'breaking';
  }
  if (subject.includes('security')) {
    return 'security';
  }
  if (subject.includes('deprecat')) {
    return 'deprecated';
  }
  
  return 'other';
}

function groupCommitsByCategory(commits) {
  const categories = {
    breaking: { title: '💥 Breaking Changes', commits: [] },
    security: { title: '🔒 Security', commits: [] },
    features: { title: '✨ Features', commits: [] },
    fixes: { title: '🐛 Bug Fixes', commits: [] },
    performance: { title: '⚡ Performance', commits: [] },
    refactoring: { title: '♻️ Refactoring', commits: [] },
    documentation: { title: '📚 Documentation', commits: [] },
    testing: { title: '🧪 Testing', commits: [] },
    build: { title: '👷 Build System', commits: [] },
    ci: { title: '🔧 CI/CD', commits: [] },
    style: { title: '💄 Style', commits: [] },
    deprecated: { title: '⚠️ Deprecated', commits: [] },
    maintenance: { title: '🧹 Maintenance', commits: [] },
    other: { title: '📦 Other', commits: [] }
  };

  commits.forEach(commit => {
    const category = categorizeCommit(commit);
    categories[category].commits.push(commit);
  });

  return categories;
}

function formatCommitMessage(commit) {
  // Clean up conventional commit prefixes
  let message = commit.subject
    .replace(/^(feat|fix|docs|style|refactor|perf|test|build|ci|chore)(\(.+\))?:\s*/, '')
    .replace(/^(add|update|remove|fix|improve)\s+/i, '');

  // Capitalize first letter
  message = message.charAt(0).toUpperCase() + message.slice(1);
  
  // Add period if not present
  if (!message.match(/[.!?]$/)) {
    message += '.';
  }

  return message;
}

function generateChangelogSection(fromTag, toTag, commits) {
  const categories = groupCommitsByCategory(commits);
  const sections = [];

  // Generate header
  const version = toTag === 'HEAD' ? 'Unreleased' : toTag.replace(/^v/, '');
  const date = toTag === 'HEAD' ? new Date().toISOString().split('T')[0] : '';
  const compareUrl = fromTag ? `[${version}]: https://github.com/yourusername/yourrepo/compare/${fromTag}...${toTag}` : '';
  
  sections.push(`## [${version}]${date ? ` - ${date}` : ''}`);
  sections.push('');

  // Add categories with commits
  Object.entries(categories).forEach(([key, category]) => {
    if (category.commits.length > 0) {
      sections.push(`### ${category.title}`);
      sections.push('');
      
      category.commits.forEach(commit => {
        const message = formatCommitMessage(commit);
        const shortHash = commit.hash.substring(0, 7);
        sections.push(`- ${message} ([${shortHash}](https://github.com/yourusername/yourrepo/commit/${commit.hash}))`);
      });
      
      sections.push('');
    }
  });

  if (compareUrl) {
    sections.push(compareUrl);
    sections.push('');
  }

  return sections.join('\n');
}

function loadTemplate(templatePath) {
  try {
    return fs.readFileSync(templatePath, 'utf8');
  } catch (error) {
    log.error(`Failed to load template: ${templatePath}`);
    process.exit(1);
  }
}

function getDefaultTemplate() {
  return `# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

`;
}

function main() {
  const options = parseArgs();

  // Check if we're in a git repository
  try {
    execCommand('git rev-parse --git-dir');
  } catch {
    log.error('Not in a git repository');
    process.exit(1);
  }

  // Determine from tag
  if (!options.from) {
    options.from = getLastTag();
    if (!options.from) {
      log.info('No previous tags found, generating changelog from first commit');
    } else {
      log.info(`Using last tag as starting point: ${options.from}`);
    }
  }

  // Get commits
  const commits = getCommitsBetween(options.from, options.to);
  
  if (commits.length === 0) {
    log.warning(`No commits found between ${options.from || 'beginning'} and ${options.to}`);
    process.exit(0);
  }

  log.info(`Found ${commits.length} commits to process`);

  // Generate changelog section
  const changelogSection = generateChangelogSection(options.from, options.to, commits);

  // Prepare final content
  let finalContent;
  
  if (options.append && fs.existsSync(options.output)) {
    // Append to existing changelog
    const existingContent = fs.readFileSync(options.output, 'utf8');
    
    // Find where to insert (after the header but before the first version)
    const lines = existingContent.split('\n');
    let insertIndex = 0;
    
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith('## [') && lines[i] !== '## [Unreleased]') {
        insertIndex = i;
        break;
      }
    }
    
    if (insertIndex === 0) {
      // No version sections found, append at the end
      finalContent = existingContent + '\n' + changelogSection;
    } else {
      // Insert before the first version
      lines.splice(insertIndex, 0, changelogSection);
      finalContent = lines.join('\n');
    }
  } else {
    // Create new changelog
    const template = options.template ? loadTemplate(options.template) : getDefaultTemplate();
    finalContent = template + changelogSection;
  }

  if (options.dryRun) {
    console.log('');
    log.info('Generated changelog content:');
    console.log('─'.repeat(50));
    console.log(changelogSection);
    console.log('─'.repeat(50));
    log.warning('DRY RUN - No files were modified');
    return;
  }

  // Write changelog
  try {
    fs.writeFileSync(options.output, finalContent);
    log.success(`Changelog generated: ${options.output}`);
  } catch (error) {
    log.error(`Failed to write changelog: ${error.message}`);
    process.exit(1);
  }

  // Show summary
  console.log('');
  log.info('Changelog generation summary:');
  console.log(`  Range: ${options.from || 'beginning'} → ${options.to}`);
  console.log(`  Commits processed: ${commits.length}`);
  console.log(`  Output: ${options.output}`);
  console.log(`  Mode: ${options.append ? 'append' : 'replace'}`);
}

if (require.main === module) {
  main();
}

module.exports = { main, parseArgs, categorizeCommit, formatCommitMessage };