import * as fs from 'fs/promises';
import * as path from 'path';
import { glob } from 'fast-glob';
import ignore from 'ignore';
import { lookup as mimeTypeLookup } from 'mime-types';
import { FileInfo, IndexConfig } from '../types/index.js';

export class ProjectWalker {
  private config: IndexConfig;
  private ignoreFilter: ReturnType<typeof ignore> | null = null;

  constructor(config: IndexConfig) {
    this.config = config;
  }

  /**
   * Initialize the walker by loading ignore patterns
   */
  async initialize(): Promise<void> {
    if (this.config.respectGitignore) {
      this.ignoreFilter = await this.loadIgnorePatterns();
    }
  }

  /**
   * Walk the project directory and return all eligible files
   */
  async walk(): Promise<FileInfo[]> {
    const files: FileInfo[] = [];
    
    // Use fast-glob to find all files matching include patterns
    const globPatterns = this.config.includePaths.map(pattern => 
      path.resolve(this.config.rootPath, pattern)
    );

    const foundFiles = await glob(globPatterns, {
      ignore: this.config.excludePaths,
      absolute: true,
      dot: false, // Don't include hidden files by default
      followSymbolicLinks: false,
      suppressErrors: true,
    });

    for (const filePath of foundFiles) {
      try {
        const relativePath = path.relative(this.config.rootPath, filePath);
        
        // Apply gitignore filtering
        if (this.ignoreFilter && this.ignoreFilter.ignores(relativePath)) {
          continue;
        }

        // Check file size
        const stats = await fs.stat(filePath);
        if (stats.size > this.config.maxFileSize) {
          continue;
        }

        // Skip directories
        if (stats.isDirectory()) {
          continue;
        }

        const language = this.detectLanguage(filePath);
        
        // Skip unsupported languages
        if (!this.config.supportedLanguages.includes(language)) {
          continue;
        }

        const fileInfo: FileInfo = {
          path: filePath,
          relativePath,
          size: stats.size,
          lastModified: stats.mtime,
          language,
          mimeType: mimeTypeLookup(filePath) || undefined,
          encoding: 'utf-8',
        };

        files.push(fileInfo);
      } catch (error) {
        // Skip files that can't be accessed
        console.warn(`Skipping file ${filePath}: ${error}`);
      }
    }

    return files;
  }

  /**
   * Get file count without fully walking (for progress estimation)
   */
  async estimateFileCount(): Promise<number> {
    const globPatterns = this.config.includePaths.map(pattern => 
      path.resolve(this.config.rootPath, pattern)
    );

    const files = await glob(globPatterns, {
      ignore: this.config.excludePaths,
      onlyFiles: true,
      suppressErrors: true,
    });

    let count = 0;
    for (const filePath of files) {
      const relativePath = path.relative(this.config.rootPath, filePath);
      
      if (this.ignoreFilter && this.ignoreFilter.ignores(relativePath)) {
        continue;
      }

      const language = this.detectLanguage(filePath);
      if (this.config.supportedLanguages.includes(language)) {
        count++;
      }
    }

    return count;
  }

  /**
   * Check if a file has been modified since last index
   */
  async isFileModified(filePath: string, lastIndexed?: Date): Promise<boolean> {
    if (!lastIndexed) {
      return true;
    }

    try {
      const stats = await fs.stat(filePath);
      return stats.mtime > lastIndexed;
    } catch {
      return false; // File doesn't exist
    }
  }

  /**
   * Read file content with proper encoding detection
   */
  async readFile(fileInfo: FileInfo): Promise<string> {
    try {
      const buffer = await fs.readFile(fileInfo.path);
      
      // Simple encoding detection - assume UTF-8 for now
      // In production, you might want to use a proper encoding detection library
      const content = buffer.toString(fileInfo.encoding as BufferEncoding);
      
      // Validate that content is readable (not binary)
      if (this.isBinaryContent(content)) {
        throw new Error('File appears to be binary');
      }

      return content;
    } catch (error) {
      throw new Error(`Failed to read file ${fileInfo.path}: ${error}`);
    }
  }

  /**
   * Load .gitignore patterns and custom excludes
   */
  private async loadIgnorePatterns(): Promise<ReturnType<typeof ignore>> {
    const ig = ignore();

    // Load .gitignore
    try {
      const gitignorePath = path.join(this.config.rootPath, '.gitignore');
      const gitignoreContent = await fs.readFile(gitignorePath, 'utf-8');
      ig.add(gitignoreContent);
    } catch {
      // No .gitignore file, continue
    }

    // Load custom excludes
    ig.add(this.config.excludePaths);

    // Add common patterns that should always be ignored
    ig.add([
      'node_modules/**',
      '.git/**',
      '**/*.log',
      'dist/**',
      'build/**',
      'coverage/**',
      '.nyc_output/**',
      '**/.DS_Store',
      '**/Thumbs.db',
      '**/*.tmp',
      '**/*.temp',
    ]);

    return ig;
  }

  /**
   * Detect programming language from file path
   */
  private detectLanguage(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    const basename = path.basename(filePath).toLowerCase();

    // Extension-based detection
    const extensionMap: Record<string, string> = {
      '.ts': 'typescript',
      '.tsx': 'typescript',
      '.js': 'javascript',
      '.jsx': 'javascript',
      '.mjs': 'javascript',
      '.cjs': 'javascript',
      '.py': 'python',
      '.pyx': 'python',
      '.pyi': 'python',
      '.go': 'go',
      '.rs': 'rust',
      '.java': 'java',
      '.kt': 'kotlin',
      '.scala': 'scala',
      '.cpp': 'cpp',
      '.cxx': 'cpp',
      '.cc': 'cpp',
      '.c': 'c',
      '.h': 'c',
      '.hpp': 'cpp',
      '.cs': 'csharp',
      '.rb': 'ruby',
      '.php': 'php',
      '.swift': 'swift',
      '.sh': 'shell',
      '.bash': 'shell',
      '.zsh': 'shell',
      '.sql': 'sql',
      '.md': 'markdown',
      '.mdx': 'markdown',
      '.yml': 'yaml',
      '.yaml': 'yaml',
      '.json': 'json',
      '.xml': 'xml',
      '.html': 'html',
      '.css': 'css',
      '.scss': 'scss',
      '.sass': 'sass',
      '.less': 'less',
    };

    if (extensionMap[ext]) {
      return extensionMap[ext];
    }

    // Filename-based detection
    const filenameMap: Record<string, string> = {
      'dockerfile': 'dockerfile',
      'makefile': 'makefile',
      'cmakelists.txt': 'cmake',
      'package.json': 'json',
      'tsconfig.json': 'json',
      'cargo.toml': 'toml',
    };

    if (filenameMap[basename]) {
      return filenameMap[basename];
    }

    return 'text';
  }

  /**
   * Check if content appears to be binary
   */
  private isBinaryContent(content: string): boolean {
    // Simple heuristic: if content has null bytes or too many non-printable chars
    const nullBytes = content.indexOf('\0');
    if (nullBytes !== -1) {
      return true;
    }

    // Check for high ratio of non-printable characters
    const nonPrintable = content.match(/[\x00-\x08\x0E-\x1F\x7F-\xFF]/g);
    const ratio = nonPrintable ? nonPrintable.length / content.length : 0;
    
    return ratio > 0.1; // More than 10% non-printable
  }
}