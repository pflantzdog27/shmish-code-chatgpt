import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { container } from './core/container.js';
import { TYPES } from './core/types.js';
import { IChatService } from './services/chat/interfaces.js';
import { ITerminalService } from './services/terminal/interfaces.js';
import { IGitService } from './services/git/interfaces.js';
import { IThemeService } from './services/theme/interfaces.js';
import { IIndexingService } from './services/indexing/interfaces.js';
import { IDiffService } from './services/diff/interfaces.js';
import { IExtensionManager } from './extensions/interfaces.js';
import { LLMProviderFactory } from './providers/llm/factory.js';

dotenv.config();

async function main() {
  console.log('Initializing Shmish Code Assistant...');

  const chatService = container.get<IChatService>(TYPES.ChatService);
  const themeService = container.get<IThemeService>(TYPES.ThemeService);
  // Services are initialized and available through DI container
  console.log('Services initialized:', {
    terminal: !!container.get<ITerminalService>(TYPES.TerminalService),
    git: !!container.get<IGitService>(TYPES.GitService),
    indexing: !!container.get<IIndexingService>(TYPES.IndexingService),
    diff: !!container.get<IDiffService>(TYPES.DiffService),
    extensions: !!container.get<IExtensionManager>(TYPES.ExtensionManager),
  });
  const providerFactory = container.get<LLMProviderFactory>(TYPES.LLMProviderFactory);

  const availableProviders = await providerFactory.getAvailableProviders();
  console.log('Available LLM providers:', availableProviders);

  const currentTheme = themeService.getCurrentTheme();
  console.log(`Theme: ${currentTheme.name} (${currentTheme.type})`);

  if (process.env.TELEMETRY_ENABLED !== 'true') {
    console.log('Telemetry is disabled');
  }

  const extensionDir = process.env.EXTENSION_DIR || './extensions';
  if (process.env.EXTENSION_AUTO_LOAD === 'true') {
    console.log('Auto-loading extensions from:', extensionDir);
  }

  console.log('\nShmish Code Assistant is ready!');
  console.log('Available services:');
  console.log('- Chat with LLM (Anthropic/OpenAI)');
  console.log('- Inline code editing with diff preview');
  console.log('- Repository indexing with RAG');
  console.log('- Terminal command execution');
  console.log('- Git integration');
  console.log('- Theme switching (light/dark)');
  console.log('- Extension API');

  const response = await chatService.sendMessage('Hello! What can you help me with today?');
  console.log('\nAssistant:', response.content);
}

main().catch(console.error);