export interface PluginManifest {
  name: string;
  version: string;
  description: string;
  author: string;
  entry: string; // Path to the main script file
  tools: PluginTool[];
  permissions?: PluginPermissions;
  timeout?: number; // Default timeout in milliseconds (default: 30000)
  environment?: Record<string, string>; // Environment variables
}

export interface PluginTool {
  name: string;
  description: string;
  schema: ToolSchema;
  handler: string; // Function name in the plugin script
}

export interface ToolSchema {
  type: 'object';
  properties: Record<string, ToolProperty>;
  required?: string[];
}

export interface ToolProperty {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description: string;
  enum?: string[] | number[];
  items?: ToolProperty;
  properties?: Record<string, ToolProperty>;
  default?: any;
}

export interface PluginPermissions {
  filesystem?: {
    read?: string[]; // Allowed read paths (glob patterns)
    write?: string[]; // Allowed write paths (glob patterns)
  };
  network?: {
    allowedHosts?: string[]; // Allowed hostnames/IPs
    allowedPorts?: number[]; // Allowed ports
  };
  commands?: string[]; // Allowed shell commands
  environment?: string[]; // Allowed environment variables to access
}

export interface PluginContext {
  pluginId: string;
  pluginPath: string;
  permissions: PluginPermissions;
  logger: PluginLogger;
  utils: PluginUtils;
}

export interface PluginLogger {
  info(message: string, data?: any): void;
  warn(message: string, data?: any): void;
  error(message: string, data?: any): void;
  debug(message: string, data?: any): void;
}

export interface PluginUtils {
  validateSchema(data: any, schema: ToolSchema): ValidationResult;
  readFile(path: string): Promise<string>;
  writeFile(path: string, content: string): Promise<void>;
  httpRequest(options: HttpRequestOptions): Promise<HttpResponse>;
  execCommand(command: string, args?: string[]): Promise<ExecResult>;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface HttpRequestOptions {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers?: Record<string, string>;
  body?: string | object;
  timeout?: number;
  responseSchema?: ToolSchema;
}

export interface HttpResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: any;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  duration: number;
}

export interface PluginExecutionResult {
  success: boolean;
  result?: any;
  error?: string;
  logs: PluginLogEntry[];
  duration: number;
  memoryUsage?: number;
}

export interface PluginLogEntry {
  timestamp: Date;
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  data?: any;
}

export interface LoadedPlugin {
  manifest: PluginManifest;
  path: string;
  id: string;
  loaded: Date;
  active: boolean;
  sandbox?: PluginSandbox;
}

export interface PluginSandbox {
  execute(toolName: string, parameters: any, timeout?: number): Promise<PluginExecutionResult>;
  dispose(): Promise<void>;
}

export interface IPluginService {
  discoverPlugins(): Promise<LoadedPlugin[]>;
  loadPlugin(pluginPath: string): Promise<LoadedPlugin>;
  unloadPlugin(pluginId: string): Promise<void>;
  executePlugin(pluginId: string, toolName: string, parameters: any): Promise<PluginExecutionResult>;
  getLoadedPlugins(): LoadedPlugin[];
  getPluginTools(pluginId: string): PluginTool[];
  validatePluginManifest(manifest: any): ValidationResult;
  initialize(): Promise<void>;
  reloadPlugin(pluginId: string): Promise<LoadedPlugin>;
  activatePlugin(pluginId: string): Promise<void>;
  deactivatePlugin(pluginId: string): Promise<void>;
  getPluginById(pluginId: string): LoadedPlugin | undefined;
}

export interface IPluginRegistry {
  registerPlugin(plugin: LoadedPlugin): void;
  unregisterPlugin(pluginId: string): void;
  getPlugin(pluginId: string): LoadedPlugin | undefined;
  getAllPlugins(): LoadedPlugin[];
  getToolsByPlugin(pluginId: string): PluginTool[];
  findPluginByTool(toolName: string): LoadedPlugin | undefined;
}

export interface IPluginSandboxFactory {
  createSandbox(plugin: LoadedPlugin): Promise<PluginSandbox>;
}

export interface PluginStreamingLogs {
  subscribe(pluginId: string, callback: (log: PluginLogEntry) => void): string;
  unsubscribe(subscriptionId: string): void;
  getRecentLogs(pluginId: string, limit?: number): PluginLogEntry[];
  clearLogs(pluginId: string): void;
  addLog(pluginId: string, log: PluginLogEntry): void;
}