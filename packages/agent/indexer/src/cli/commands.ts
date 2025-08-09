#!/usr/bin/env node
import { Command } from 'commander';
import { ProjectIndexer } from '../indexer.js';
import { ProjectWalker } from '../walker/project-walker.js';
import { SQLiteStorage } from '../storage/sqlite-storage.js';
import { MockEmbeddingProvider, OpenAIEmbeddingProvider } from '../embeddings/openai-provider.js';
import { loadConfig } from '../utils/config.js';
import { join } from 'path';
import { writeFileSync, existsSync } from 'fs';

const program = new Command();

interface CLIOptions {
  config?: string;
  mock?: boolean;
  verbose?: boolean;
  output?: string;
  force?: boolean;
}

interface IndexOptions extends CLIOptions {
  exclude?: string[];
  include?: string[];
  languages?: string[];
  batchSize?: number;
}

interface SearchOptions extends CLIOptions {
  k?: number;
  threshold?: number;
  format?: 'json' | 'text';
}

async function createIndexer(options: CLIOptions) {
  const configPath = options.config || join(process.cwd(), 'indexer.config.js');
  const config = await loadConfig(configPath);
  
  if (options.verbose) {
    console.log('Config:', JSON.stringify(config, null, 2));
  }

  // Initialize storage
  const storage = new SQLiteStorage({
    dbPath: config.storage?.dbPath || './index.db',
    vectorDimensions: 1536,
  });

  await storage.initialize();

  // Initialize embedding provider
  const embeddingProvider = options.mock 
    ? new MockEmbeddingProvider()
    : new OpenAIEmbeddingProvider({
        apiKey: process.env.OPENAI_API_KEY || '',
        model: 'text-embedding-3-large',
        batchSize: 100,
      });

  return new ProjectIndexer(storage, embeddingProvider, config);
}

function setupLogging(verbose: boolean) {
  if (verbose) {
    // Override console.log to add timestamps
    const originalLog = console.log;
    console.log = (...args: any[]) => {
      originalLog(`[${new Date().toISOString()}]`, ...args);
    };
  }
}

program
  .name('shmish-indexer')
  .description('Code indexing CLI for semantic search')
  .version('1.0.0')
  .option('-c, --config <path>', 'Config file path')
  .option('-m, --mock', 'Use mock embedding provider (no API calls)')
  .option('-v, --verbose', 'Enable verbose logging')
  .hook('preAction', (thisCommand) => {
    const options = thisCommand.opts();
    setupLogging(options.verbose);
  });

// Index command
program
  .command('index')
  .description('Index a project directory')
  .argument('[directory]', 'Directory to index', process.cwd())
  .option('--exclude <patterns...>', 'Exclude patterns (glob)')
  .option('--include <patterns...>', 'Include patterns (glob)')
  .option('--languages <langs...>', 'Filter by languages')
  .option('--batch-size <size>', 'Embedding batch size', '50')
  .option('-f, --force', 'Force reindex (ignore modification times)')
  .option('-o, --output <file>', 'Output stats to JSON file')
  .action(async (directory: string, options: IndexOptions) => {
    try {
      console.log(`🚀 Starting indexing of: ${directory}`);
      
      const indexer = await createIndexer(options);
      
      // Configure indexer based on options
      const indexConfig = {
        rootPath: directory,
        excludePaths: options.exclude || [],
        includePaths: options.include || ['**/*'],
        maxFileSize: 1024 * 1024, // 1MB
        languages: options.languages,
        batchSize: parseInt(options.batchSize || '50'),
        force: options.force,
      };

      if (options.verbose) {
        console.log('Index config:', indexConfig);
      }

      const startTime = Date.now();
      const stats = await indexer.indexProject(indexConfig);
      const duration = Date.now() - startTime;

      console.log('\n✅ Indexing completed!');
      console.log(`📊 Stats:`);
      console.log(`  - Files indexed: ${stats.filesProcessed}`);
      console.log(`  - Chunks created: ${stats.chunksCreated}`);
      console.log(`  - Languages detected: ${stats.languages.join(', ')}`);
      console.log(`  - Duration: ${(duration / 1000).toFixed(2)}s`);

      if (stats.errors.length > 0) {
        console.log(`⚠️  Errors: ${stats.errors.length}`);
        if (options.verbose) {
          stats.errors.forEach(error => {
            console.log(`  - ${error.file}: ${error.message}`);
          });
        }
      }

      // Output stats to file if requested
      if (options.output) {
        const outputData = {
          ...stats,
          duration,
          config: indexConfig,
          timestamp: new Date().toISOString(),
        };
        writeFileSync(options.output, JSON.stringify(outputData, null, 2));
        console.log(`📁 Stats saved to: ${options.output}`);
      }

    } catch (error) {
      console.error('❌ Indexing failed:', error);
      process.exit(1);
    }
  });

// Search command
program
  .command('search')
  .description('Search the indexed code')
  .argument('<query>', 'Search query')
  .option('-k, --k <number>', 'Number of results to return', '10')
  .option('-t, --threshold <number>', 'Score threshold', '0.7')
  .option('-f, --format <format>', 'Output format (json|text)', 'text')
  .option('-o, --output <file>', 'Output results to file')
  .action(async (query: string, options: SearchOptions) => {
    try {
      console.log(`🔍 Searching for: "${query}"`);
      
      const indexer = await createIndexer(options);
      
      const results = await indexer.search({
        query,
        k: parseInt(options.k || '10'),
        scoreThreshold: parseFloat(options.threshold || '0.7'),
      });

      if (results.length === 0) {
        console.log('No results found.');
        return;
      }

      const output = options.format === 'json' 
        ? JSON.stringify(results, null, 2)
        : formatTextResults(results);

      if (options.output) {
        writeFileSync(options.output, output);
        console.log(`📁 Results saved to: ${options.output}`);
      } else {
        console.log('\n📋 Results:');
        console.log(output);
      }

    } catch (error) {
      console.error('❌ Search failed:', error);
      process.exit(1);
    }
  });

// Status command
program
  .command('status')
  .description('Show index status and statistics')
  .option('-f, --format <format>', 'Output format (json|text)', 'text')
  .option('-o, --output <file>', 'Output status to file')
  .action(async (options: { format?: string; output?: string } & CLIOptions) => {
    try {
      const indexer = await createIndexer(options);
      const stats = await indexer.getStats();

      const output = options.format === 'json'
        ? JSON.stringify(stats, null, 2)
        : formatStatusText(stats);

      if (options.output) {
        writeFileSync(options.output, output);
        console.log(`📁 Status saved to: ${options.output}`);
      } else {
        console.log(output);
      }

    } catch (error) {
      console.error('❌ Failed to get status:', error);
      process.exit(1);
    }
  });

// Clear command
program
  .command('clear')
  .description('Clear the index database')
  .option('-y, --yes', 'Skip confirmation prompt')
  .action(async (options: { yes?: boolean } & CLIOptions) => {
    try {
      if (!options.yes) {
        console.log('⚠️  This will permanently delete all indexed data.');
        console.log('Use --yes to confirm.');
        return;
      }

      const indexer = await createIndexer(options);
      await indexer.clear();
      
      console.log('✅ Index cleared successfully.');

    } catch (error) {
      console.error('❌ Failed to clear index:', error);
      process.exit(1);
    }
  });

// Config command
program
  .command('config')
  .description('Generate a sample configuration file')
  .argument('[path]', 'Config file path', './indexer.config.js')
  .option('-f, --force', 'Overwrite existing config file')
  .action(async (configPath: string, options: { force?: boolean }) => {
    if (existsSync(configPath) && !options.force) {
      console.log(`❌ Config file already exists: ${configPath}`);
      console.log('Use --force to overwrite.');
      return;
    }

    const sampleConfig = `// Indexer Configuration
export default {
  // Project settings
  excludePaths: [
    'node_modules/**',
    '.git/**',
    'dist/**',
    'build/**',
    '**/*.min.js',
    '**/*.bundle.js',
  ],
  
  includePaths: [
    '**/*.{js,ts,tsx,jsx,py,go,rs,java,cpp,c,h,hpp}',
  ],

  // File processing
  maxFileSize: 1024 * 1024, // 1MB
  batchSize: 50,

  // Storage configuration
  storage: {
    type: 'sqlite',
    dbPath: './code-index.db',
  },

  // Embedding configuration
  embeddings: {
    provider: 'openai',
    model: 'text-embedding-3-large',
    batchSize: 100,
  },

  // Chunking configuration
  chunking: {
    maxChunkSize: 1000,
    overlapSize: 100,
    respectSyntax: true,
  },
};`;

    writeFileSync(configPath, sampleConfig);
    console.log(`✅ Config file created: ${configPath}`);
    console.log('💡 Edit the file to customize your indexing settings.');
  });

function formatTextResults(results: any[]): string {
  return results.map((result, index) => {
    const lines = [
      `${index + 1}. ${result.filePath}:${result.lineSpan.start}-${result.lineSpan.end}`,
      `   Score: ${result.score.toFixed(3)} | Type: ${result.chunk.chunkType}`,
      `   ${result.chunk.content.split('\\n')[0].substring(0, 100)}...`,
      '',
    ];
    return lines.join('\\n');
  }).join('\\n');
}

function formatStatusText(stats: any): string {
  return `📊 Index Status

Files: ${stats.totalFiles || 0}
Chunks: ${stats.totalChunks || 0}
Size: ${formatBytes(stats.indexSize || 0)}
Last Updated: ${stats.lastIndexed ? new Date(stats.lastIndexed).toLocaleString() : 'Never'}

Languages:
${(stats.languages || []).map((lang: any) => 
  `  - ${lang.language}: ${lang.files} files, ${lang.chunks} chunks`
).join('\\n')}

Recent Errors: ${(stats.errors || []).length}`;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// Error handling
process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('❌ Unhandled rejection:', reason);
  process.exit(1);
});

export { program };

// Run CLI if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  program.parse();
}