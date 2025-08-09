import 'reflect-metadata';
import { Container } from 'inversify';
import { TYPES } from './types.js';
import { ILLMProvider } from '../providers/llm/interfaces.js';
import { AnthropicProvider } from '../providers/llm/anthropic.js';
import { OpenAIProvider } from '../providers/llm/openai.js';
import { LLMProviderFactory } from '../providers/llm/factory.js';
import { IIndexingService } from '../services/indexing/interfaces.js';
import { VectorIndexingService } from '../services/indexing/vector-indexing.js';
import { ITerminalService } from '../services/terminal/interfaces.js';
import { TerminalService } from '../services/terminal/terminal.js';
import { IGitService } from '../services/git/interfaces.js';
import { GitService } from '../services/git/git.js';
import { IThemeService } from '../services/theme/interfaces.js';
import { ThemeService } from '../services/theme/theme.js';
import { IExtensionManager } from '../extensions/interfaces.js';
import { ExtensionManager } from '../extensions/manager.js';
import { IDiffService } from '../services/diff/interfaces.js';
import { DiffService } from '../services/diff/diff.js';
import { IChatService } from '../services/chat/interfaces.js';
import { ChatService } from '../services/chat/chat.js';
import { IToolsService } from '../services/tools/interfaces.js';
import { ToolsService } from '../services/tools/tools.js';
import { ToolResolver } from '../services/tools/resolver.js';
import { PromptService } from '../services/prompt/prompt.js';

const container = new Container();

container.bind<ILLMProvider>(TYPES.AnthropicProvider).to(AnthropicProvider);
container.bind<ILLMProvider>(TYPES.OpenAIProvider).to(OpenAIProvider);
container.bind<LLMProviderFactory>(TYPES.LLMProviderFactory).to(LLMProviderFactory);

container.bind<IIndexingService>(TYPES.IndexingService).to(VectorIndexingService).inSingletonScope();
container.bind<ITerminalService>(TYPES.TerminalService).to(TerminalService).inSingletonScope();
container.bind<IGitService>(TYPES.GitService).to(GitService).inSingletonScope();
container.bind<IThemeService>(TYPES.ThemeService).to(ThemeService).inSingletonScope();
container.bind<IExtensionManager>(TYPES.ExtensionManager).to(ExtensionManager).inSingletonScope();
container.bind<IDiffService>(TYPES.DiffService).to(DiffService).inSingletonScope();
container.bind<IChatService>(TYPES.ChatService).to(ChatService).inSingletonScope();
container.bind<IToolsService>(TYPES.ToolsService).to(ToolsService).inSingletonScope();
container.bind<ToolResolver>(TYPES.ToolResolver).to(ToolResolver).inSingletonScope();
container.bind<PromptService>(TYPES.PromptService).to(PromptService).inSingletonScope();

export { container };