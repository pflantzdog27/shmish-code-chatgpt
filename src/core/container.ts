import 'reflect-metadata';
import { Container } from 'inversify';
import { TYPES } from './types.js';
import { ILLMProvider } from '../providers/llm/interfaces.js';
import { AnthropicProvider } from '../providers/llm/anthropic.js';
import { OpenAIProvider } from '../providers/llm/openai.js';
import { LLMProviderFactory } from '../providers/llm/factory.js';
import { IIndexingService } from '../services/indexing/interfaces.js';
import { VectorIndexingService } from '../services/indexing/vector-indexing.js';
import { ITerminalService, IGuardedTerminal } from '../services/terminal/interfaces.js';
import { TerminalService } from '../services/terminal/terminal.js';
import { GuardedTerminalService } from '../services/terminal/guarded-terminal.js';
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
import { ITerminalApi, TerminalApiService } from '../services/api/terminal-api.js';
import { IGitApi, GitApiService } from '../services/api/git-api.js';
import { TerminalTools } from '../services/tools/terminal-tools.js';
import { GitTools } from '../services/tools/git-tools.js';
import { ISecureStorageService, ISettingsService } from '../services/storage/interfaces.js';
import { SecureStorageService } from '../services/storage/secure-storage.js';
import { SettingsService } from '../services/storage/settings.js';
import { IContextBuilder, ITokenEstimator, ISalienceCalculator } from '../services/context/interfaces.js';
import { ContextBuilder } from '../services/context/context-builder.js';
import { TokenEstimator } from '../services/context/token-estimator.js';
import { SalienceCalculator } from '../services/context/salience-calculator.js';
import { ILSPDiagnosticsService, IAIFixService, IFixWorkflowService } from '../services/lsp/interfaces.js';
import { LSPDiagnosticsService } from '../services/lsp/diagnostics-service.js';
import { AIFixService } from '../services/lsp/ai-fix-service.js';
import { FixWorkflowService } from '../services/lsp/fix-workflow-service.js';
import { IFixChatIntegration, FixChatIntegration } from '../services/lsp/fix-chat-integration.js';
import { IPluginService, IPluginRegistry, IPluginSandboxFactory, PluginStreamingLogs } from '../services/plugins/interfaces.js';
import { PluginService } from '../services/plugins/plugin-service.js';
import { PluginRegistry } from '../services/plugins/plugin-registry.js';
import { PluginSandboxFactory } from '../services/plugins/plugin-sandbox.js';
import { PluginStreamingLogsService } from '../services/plugins/streaming-logs.js';
import { ICommandPaletteService, IFuzzySearchService } from '../services/command-palette/interfaces.js';
import { CommandPaletteService } from '../services/command-palette/command-service.js';
import { CommandPaletteController } from '../services/command-palette/command-palette-controller.js';
import { FuzzySearchService } from '../services/command-palette/fuzzy-search.js';
import { KeyboardShortcutsService } from '../services/command-palette/keyboard-shortcuts.js';
import { QuickActionsService } from '../services/command-palette/quick-actions.js';
import { ChatPresetsService } from '../services/command-palette/chat-presets.js';
import { CommandIntegrationsService } from '../services/command-palette/command-integrations.js';
import { MicroPromptsService } from '../services/command-palette/micro-prompts.js';
import { IUsageService } from '../services/usage/interfaces.js';
import { UsageService } from '../services/usage/usage-service.js';

const container = new Container();

container.bind<ILLMProvider>(TYPES.AnthropicProvider).to(AnthropicProvider);
container.bind<ILLMProvider>(TYPES.OpenAIProvider).to(OpenAIProvider);
container.bind<LLMProviderFactory>(TYPES.LLMProviderFactory).to(LLMProviderFactory);

container.bind<IIndexingService>(TYPES.IndexingService).to(VectorIndexingService).inSingletonScope();
container.bind<ITerminalService>(TYPES.TerminalService).to(TerminalService).inSingletonScope();
container.bind<IGuardedTerminal>(TYPES.GuardedTerminal).to(GuardedTerminalService).inSingletonScope();
container.bind<IGitService>(TYPES.GitService).to(GitService).inSingletonScope();
container.bind<IThemeService>(TYPES.ThemeService).to(ThemeService).inSingletonScope();
container.bind<IExtensionManager>(TYPES.ExtensionManager).to(ExtensionManager).inSingletonScope();
container.bind<IDiffService>(TYPES.DiffService).to(DiffService).inSingletonScope();
container.bind<IChatService>(TYPES.ChatService).to(ChatService).inSingletonScope();
container.bind<IToolsService>(TYPES.ToolsService).to(ToolsService).inSingletonScope();
container.bind<ToolResolver>(TYPES.ToolResolver).to(ToolResolver).inSingletonScope();
container.bind<PromptService>(TYPES.PromptService).to(PromptService).inSingletonScope();

// API Services
container.bind<ITerminalApi>(TYPES.TerminalApi).to(TerminalApiService).inSingletonScope();
container.bind<IGitApi>(TYPES.GitApi).to(GitApiService).inSingletonScope();

// Tool Services
container.bind<TerminalTools>(TYPES.TerminalTools).to(TerminalTools).inSingletonScope();
container.bind<GitTools>(TYPES.GitTools).to(GitTools).inSingletonScope();

// Storage Services
container.bind<ISecureStorageService>(TYPES.SecureStorage).to(SecureStorageService).inSingletonScope();
container.bind<ISettingsService>(TYPES.SettingsService).to(SettingsService).inSingletonScope();

// Context Services
container.bind<IContextBuilder>(TYPES.ContextBuilder).to(ContextBuilder).inSingletonScope();
container.bind<ITokenEstimator>(TYPES.TokenEstimator).to(TokenEstimator).inSingletonScope();
container.bind<ISalienceCalculator>(TYPES.SalienceCalculator).to(SalienceCalculator).inSingletonScope();

// LSP and AI Fix Services
container.bind<ILSPDiagnosticsService>(TYPES.LSPDiagnosticsService).to(LSPDiagnosticsService).inSingletonScope();
container.bind<IAIFixService>(TYPES.AIFixService).to(AIFixService).inSingletonScope();
container.bind<IFixWorkflowService>(TYPES.FixWorkflowService).to(FixWorkflowService).inSingletonScope();
container.bind<IFixChatIntegration>(TYPES.FixChatIntegration).to(FixChatIntegration).inSingletonScope();

// Plugin Services
container.bind<IPluginService>(TYPES.PluginService).to(PluginService).inSingletonScope();
container.bind<IPluginRegistry>(TYPES.PluginRegistry).to(PluginRegistry).inSingletonScope();
container.bind<IPluginSandboxFactory>(TYPES.PluginSandboxFactory).to(PluginSandboxFactory).inSingletonScope();
container.bind<PluginStreamingLogs>(TYPES.PluginStreamingLogs).to(PluginStreamingLogsService).inSingletonScope();

// Command Palette Services
container.bind<ICommandPaletteService>(TYPES.CommandPaletteService).to(CommandPaletteService).inSingletonScope();
container.bind<CommandPaletteController>(TYPES.CommandPaletteController).to(CommandPaletteController).inSingletonScope();
container.bind<IFuzzySearchService>(TYPES.FuzzySearchService).to(FuzzySearchService).inSingletonScope();
container.bind<KeyboardShortcutsService>(TYPES.KeyboardShortcutsService).to(KeyboardShortcutsService).inSingletonScope();
container.bind<QuickActionsService>(TYPES.QuickActionsService).to(QuickActionsService).inSingletonScope();
container.bind<ChatPresetsService>(TYPES.ChatPresetsService).to(ChatPresetsService).inSingletonScope();
container.bind<CommandIntegrationsService>(TYPES.CommandIntegrationsService).to(CommandIntegrationsService).inSingletonScope();
container.bind<MicroPromptsService>(TYPES.MicroPromptsService).to(MicroPromptsService).inSingletonScope();

// Usage Services
container.bind<IUsageService>(TYPES.UsageService).to(UsageService).inSingletonScope();

export { container };