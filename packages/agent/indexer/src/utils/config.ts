import { IndexConfig, IndexConfigSchema } from '../types/index.js';
import * as path from 'path';

/**
 * Create a default indexing configuration
 */
export function createDefaultConfig(rootPath: string): IndexConfig {
  const config: IndexConfig = {
    rootPath: path.resolve(rootPath),
    includePaths: ['**/*'],
    excludePaths: [
      'node_modules/**',
      '.git/**',
      'dist/**',
      'build/**',
      'coverage/**',
      '**/*.log',
      '**/.DS_Store',
    ],
    respectGitignore: true,
    maxFileSize: 1024 * 1024, // 1MB
    chunkSize: 1000,
    chunkOverlap: 200,
    supportedLanguages: [
      'typescript',
      'javascript', 
      'python',
      'go',
      'rust',
      'java',
      'cpp',
      'c',
      'csharp'
    ],
    embeddingProvider: 'openai',
    embeddingModel: 'text-embedding-3-large',
  };

  return config;
}

/**
 * Validate indexing configuration
 */
export function validateConfig(config: Partial<IndexConfig>): string[] {
  try {
    IndexConfigSchema.parse(config);
    return [];
  } catch (error) {
    if (error instanceof Error) {
      return [error.message];
    }
    return ['Invalid configuration'];
  }
}

/**
 * Merge multiple configurations with defaults
 */
export function mergeConfigs(...configs: Partial<IndexConfig>[]): IndexConfig {
  const rootPath = configs.find(c => c.rootPath)?.rootPath || process.cwd();
  const defaultConfig = createDefaultConfig(rootPath);
  
  return configs.reduce((merged, config) => {
    return { ...merged, ...config };
  }, defaultConfig);
}

/**
 * Create configuration for specific project types
 */
export function createProjectConfig(projectType: 'node' | 'python' | 'go' | 'rust', rootPath: string): IndexConfig {
  const baseConfig = createDefaultConfig(rootPath);

  switch (projectType) {
    case 'node':
      return {
        ...baseConfig,
        supportedLanguages: ['typescript', 'javascript'],
        excludePaths: [
          ...baseConfig.excludePaths,
          'node_modules/**',
          'dist/**',
          'build/**',
          '.next/**',
          '*.d.ts',
        ],
        includePaths: ['src/**/*', 'lib/**/*', '*.ts', '*.js'],
      };

    case 'python':
      return {
        ...baseConfig,
        supportedLanguages: ['python'],
        excludePaths: [
          ...baseConfig.excludePaths,
          '__pycache__/**',
          '*.pyc',
          'venv/**',
          '.venv/**',
          'env/**',
        ],
        includePaths: ['**/*.py'],
      };

    case 'go':
      return {
        ...baseConfig,
        supportedLanguages: ['go'],
        excludePaths: [
          ...baseConfig.excludePaths,
          'vendor/**',
        ],
        includePaths: ['**/*.go'],
      };

    case 'rust':
      return {
        ...baseConfig,
        supportedLanguages: ['rust'],
        excludePaths: [
          ...baseConfig.excludePaths,
          'target/**',
          'Cargo.lock',
        ],
        includePaths: ['src/**/*.rs', 'examples/**/*.rs'],
      };

    default:
      return baseConfig;
  }
}

/**
 * Get configuration from environment variables
 */
export function configFromEnv(): Partial<IndexConfig> {
  const config: Partial<IndexConfig> = {};

  if (process.env.INDEX_ROOT_PATH) {
    config.rootPath = process.env.INDEX_ROOT_PATH;
  }

  if (process.env.INDEX_CHUNK_SIZE) {
    config.chunkSize = parseInt(process.env.INDEX_CHUNK_SIZE, 10);
  }

  if (process.env.INDEX_CHUNK_OVERLAP) {
    config.chunkOverlap = parseInt(process.env.INDEX_CHUNK_OVERLAP, 10);
  }

  if (process.env.INDEX_MAX_FILE_SIZE) {
    config.maxFileSize = parseInt(process.env.INDEX_MAX_FILE_SIZE, 10);
  }

  if (process.env.EMBEDDING_PROVIDER) {
    config.embeddingProvider = process.env.EMBEDDING_PROVIDER;
  }

  if (process.env.EMBEDDING_MODEL) {
    config.embeddingModel = process.env.EMBEDDING_MODEL;
  }

  if (process.env.INDEX_LANGUAGES) {
    config.supportedLanguages = process.env.INDEX_LANGUAGES.split(',').map(s => s.trim());
  }

  if (process.env.INDEX_RESPECT_GITIGNORE) {
    config.respectGitignore = process.env.INDEX_RESPECT_GITIGNORE === 'true';
  }

  return config;
}

/**
 * Save configuration to file
 */
export async function saveConfig(config: IndexConfig, filePath: string): Promise<void> {
  const fs = await import('fs/promises');
  const content = JSON.stringify(config, null, 2);
  await fs.writeFile(filePath, content, 'utf-8');
}

/**
 * Load configuration from file
 */
export async function loadConfig(filePath: string): Promise<IndexConfig> {
  const fs = await import('fs/promises');
  const content = await fs.readFile(filePath, 'utf-8');
  const config = JSON.parse(content);
  
  const validation = validateConfig(config);
  if (validation.length > 0) {
    throw new Error(`Invalid configuration: ${validation.join(', ')}`);
  }
  
  return IndexConfigSchema.parse(config);
}

/**
 * Create a minimal config for testing
 */
export function createTestConfig(rootPath: string, overrides: Partial<IndexConfig> = {}): IndexConfig {
  return {
    ...createDefaultConfig(rootPath),
    embeddingProvider: 'mock', // Use mock provider for testing
    chunkSize: 500, // Smaller chunks for testing
    maxFileSize: 10 * 1024, // 10KB limit for tests
    ...overrides,
  };
}