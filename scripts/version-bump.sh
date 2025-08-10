#!/bin/bash

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Helper functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to show usage
show_usage() {
    cat << EOF
Usage: $0 [OPTIONS] <version_type>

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
  $0 patch                    # 1.0.0 -> 1.0.1
  $0 minor                    # 1.0.0 -> 1.1.0
  $0 major                    # 1.0.0 -> 2.0.0
  $0 prerelease --preid=alpha # 1.0.0 -> 1.0.1-alpha.0
  $0 patch --dry-run          # Show what would happen
  $0 minor --no-git           # Bump version but don't commit
EOF
}

# Parse command line arguments
NO_GIT=false
DRY_RUN=false
PREID="beta"
VERSION_TYPE=""

while [[ $# -gt 0 ]]; do
    case $1 in
        -h|--help)
            show_usage
            exit 0
            ;;
        -n|--no-git)
            NO_GIT=true
            shift
            ;;
        -d|--dry-run)
            DRY_RUN=true
            shift
            ;;
        --preid)
            PREID="$2"
            shift 2
            ;;
        --preid=*)
            PREID="${1#*=}"
            shift
            ;;
        major|minor|patch|premajor|preminor|prepatch|prerelease)
            if [[ -n "$VERSION_TYPE" ]]; then
                log_error "Multiple version types specified"
                exit 1
            fi
            VERSION_TYPE="$1"
            shift
            ;;
        *)
            log_error "Unknown option: $1"
            show_usage
            exit 1
            ;;
    esac
done

# Validate arguments
if [[ -z "$VERSION_TYPE" ]]; then
    log_error "Version type is required"
    show_usage
    exit 1
fi

# Check if we're in a git repository
if [[ "$NO_GIT" == false ]] && ! git rev-parse --git-dir > /dev/null 2>&1; then
    log_error "Not in a git repository. Use --no-git to skip git operations."
    exit 1
fi

# Check if working directory is clean
if [[ "$NO_GIT" == false ]] && [[ "$DRY_RUN" == false ]]; then
    if ! git diff-index --quiet HEAD --; then
        log_error "Working directory is not clean. Please commit or stash your changes."
        exit 1
    fi
fi

# Check if package.json exists
if [[ ! -f "package.json" ]]; then
    log_error "package.json not found in current directory"
    exit 1
fi

# Get current version
CURRENT_VERSION=$(node -p "require('./package.json').version")
log_info "Current version: $CURRENT_VERSION"

# Calculate new version
if [[ "$VERSION_TYPE" == "prerelease" ]] || [[ "$VERSION_TYPE" == pre* ]]; then
    NEW_VERSION=$(npm version --no-git-tag-version --preid="$PREID" "$VERSION_TYPE" | sed 's/^v//')
else
    NEW_VERSION=$(npm version --no-git-tag-version "$VERSION_TYPE" | sed 's/^v//')
fi

# Restore package.json if dry run
if [[ "$DRY_RUN" == true ]]; then
    git checkout package.json package-lock.json 2>/dev/null || true
fi

log_info "New version: $NEW_VERSION"

if [[ "$DRY_RUN" == true ]]; then
    log_warning "DRY RUN - No changes made"
    exit 0
fi

# Update package.json (already done by npm version, but let's be explicit)
log_info "Updating package.json..."

# Update package-lock.json if it exists
if [[ -f "package-lock.json" ]]; then
    log_info "Updating package-lock.json..."
    npm install --package-lock-only
fi

# Update version in other relevant files
log_info "Updating version references in other files..."

# Update CHANGELOG.md if it exists
if [[ -f "CHANGELOG.md" ]]; then
    log_info "Updating CHANGELOG.md..."
    # Add new version entry at the top
    if [[ "$VERSION_TYPE" == pre* ]]; then
        CHANGELOG_ENTRY="## [$NEW_VERSION] - $(date +%Y-%m-%d) - Pre-release\n\n### Added\n- Pre-release version $NEW_VERSION\n\n"
    else
        CHANGELOG_ENTRY="## [$NEW_VERSION] - $(date +%Y-%m-%d)\n\n### Added\n- Version $NEW_VERSION release\n\n"
    fi
    
    # Insert after the first heading
    sed -i '' "2i\\
$CHANGELOG_ENTRY" CHANGELOG.md
fi

# Git operations
if [[ "$NO_GIT" == false ]]; then
    log_info "Creating git commit and tag..."
    
    # Add changes
    git add package.json package-lock.json CHANGELOG.md 2>/dev/null || git add package.json
    
    # Commit changes
    git commit -m "chore: bump version to $NEW_VERSION"
    
    # Create git tag
    git tag -a "v$NEW_VERSION" -m "Version $NEW_VERSION"
    
    log_success "Created git commit and tag v$NEW_VERSION"
    
    # Show next steps
    echo ""
    log_info "Next steps:"
    echo "  1. Review the changes: git show"
    echo "  2. Push the changes: git push origin main"
    echo "  3. Push the tag: git push origin v$NEW_VERSION"
    echo "  4. Or push both: git push origin main --tags"
fi

log_success "Version bumped from $CURRENT_VERSION to $NEW_VERSION"

# Show what files were modified
echo ""
log_info "Modified files:"
echo "  - package.json"
[[ -f "package-lock.json" ]] && echo "  - package-lock.json"
[[ -f "CHANGELOG.md" ]] && echo "  - CHANGELOG.md"

echo ""
log_success "Version bump completed successfully!"