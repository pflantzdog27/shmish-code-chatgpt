import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import * as fs from 'fs/promises';
import * as path from 'path';
import { 
  IPluginService, 
  IPluginRegistry,
  IPluginSandboxFactory,
  LoadedPlugin, 
  PluginManifest, 
  PluginTool,
  PluginExecutionResult,
  ValidationResult,
  PluginStreamingLogs
} from './interfaces.js';

@injectable()
export class PluginService implements IPluginService {
  private pluginsFolder: string;
  private initialized = false;

  constructor(
    @inject(TYPES.PluginRegistry) private registry: IPluginRegistry,
    @inject(TYPES.PluginSandboxFactory) private sandboxFactory: IPluginSandboxFactory,
    @inject(TYPES.PluginStreamingLogs) private streamingLogs: PluginStreamingLogs
  ) {
    this.pluginsFolder = path.resolve(process.cwd(), 'plugins');
  }

  async discoverPlugins(): Promise<LoadedPlugin[]> {
    try {
      // Ensure plugins directory exists
      await fs.mkdir(this.pluginsFolder, { recursive: true });
      
      const entries = await fs.readdir(this.pluginsFolder, { withFileTypes: true });
      const pluginDirs = entries.filter(entry => entry.isDirectory());
      
      const loadedPlugins: LoadedPlugin[] = [];
      
      for (const dir of pluginDirs) {
        try {
          const pluginPath = path.join(this.pluginsFolder, dir.name);
          const plugin = await this.loadPlugin(pluginPath);
          loadedPlugins.push(plugin);
        } catch (error) {
          console.error(`Failed to load plugin from ${dir.name}:`, error);
        }
      }

      this.initialized = true;
      return loadedPlugins;

    } catch (error) {
      throw new Error(`Failed to discover plugins: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async loadPlugin(pluginPath: string): Promise<LoadedPlugin> {
    try {
      // Read manifest
      const manifestPath = path.join(pluginPath, 'manifest.json');
      const manifestContent = await fs.readFile(manifestPath, 'utf-8');
      const manifest: PluginManifest = JSON.parse(manifestContent);

      // Validate manifest
      const validation = this.validatePluginManifest(manifest);
      if (!validation.valid) {
        throw new Error(`Invalid manifest: ${validation.errors.join(', ')}`);
      }

      // Check if entry file exists
      const entryPath = path.join(pluginPath, manifest.entry);
      await fs.access(entryPath);

      // Generate plugin ID
      const pluginId = `${manifest.name}@${manifest.version}`;

      // Create loaded plugin
      const loadedPlugin: LoadedPlugin = {
        manifest,
        path: pluginPath,
        id: pluginId,
        loaded: new Date(),
        active: true
      };

      // Create sandbox
      loadedPlugin.sandbox = await this.sandboxFactory.createSandbox(loadedPlugin);

      // Register plugin
      this.registry.registerPlugin(loadedPlugin);

      return loadedPlugin;

    } catch (error) {
      throw new Error(`Failed to load plugin from ${pluginPath}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async unloadPlugin(pluginId: string): Promise<void> {
    const plugin = this.registry.getPlugin(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`);
    }

    // Dispose sandbox
    if (plugin.sandbox) {
      await plugin.sandbox.dispose();
    }

    // Unregister from registry
    this.registry.unregisterPlugin(pluginId);

    // Clear logs
    this.streamingLogs.clearLogs(pluginId);
  }

  async executePlugin(pluginId: string, toolName: string, parameters: any): Promise<PluginExecutionResult> {
    const plugin = this.registry.getPlugin(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`);
    }

    if (!plugin.active) {
      throw new Error(`Plugin ${pluginId} is not active`);
    }

    if (!plugin.sandbox) {
      throw new Error(`Plugin ${pluginId} sandbox not initialized`);
    }

    // Check if tool exists
    const tool = plugin.manifest.tools.find(t => t.name === toolName);
    if (!tool) {
      throw new Error(`Tool ${toolName} not found in plugin ${pluginId}`);
    }

    // Execute in sandbox
    const result = await plugin.sandbox.execute(toolName, parameters);

    // Stream logs
    for (const log of result.logs) {
      this.streamingLogs.addLog(pluginId, log);
    }

    return result;
  }

  getLoadedPlugins(): LoadedPlugin[] {
    return this.registry.getAllPlugins();
  }

  getPluginTools(pluginId: string): PluginTool[] {
    return this.registry.getToolsByPlugin(pluginId);
  }

  validatePluginManifest(manifest: any): ValidationResult {
    const errors: string[] = [];

    // Required fields
    if (!manifest.name || typeof manifest.name !== 'string') {
      errors.push('name is required and must be a string');
    }

    if (!manifest.version || typeof manifest.version !== 'string') {
      errors.push('version is required and must be a string');
    }

    if (!manifest.description || typeof manifest.description !== 'string') {
      errors.push('description is required and must be a string');
    }

    if (!manifest.author || typeof manifest.author !== 'string') {
      errors.push('author is required and must be a string');
    }

    if (!manifest.entry || typeof manifest.entry !== 'string') {
      errors.push('entry is required and must be a string');
    }

    if (!manifest.tools || !Array.isArray(manifest.tools)) {
      errors.push('tools is required and must be an array');
    } else {
      // Validate tools
      for (let i = 0; i < manifest.tools.length; i++) {
        const tool = manifest.tools[i];
        const toolPrefix = `tools[${i}]`;

        if (!tool.name || typeof tool.name !== 'string') {
          errors.push(`${toolPrefix}.name is required and must be a string`);
        }

        if (!tool.description || typeof tool.description !== 'string') {
          errors.push(`${toolPrefix}.description is required and must be a string`);
        }

        if (!tool.handler || typeof tool.handler !== 'string') {
          errors.push(`${toolPrefix}.handler is required and must be a string`);
        }

        if (!tool.schema || typeof tool.schema !== 'object') {
          errors.push(`${toolPrefix}.schema is required and must be an object`);
        } else {
          // Basic schema validation
          if (tool.schema.type !== 'object') {
            errors.push(`${toolPrefix}.schema.type must be 'object'`);
          }
          
          if (!tool.schema.properties || typeof tool.schema.properties !== 'object') {
            errors.push(`${toolPrefix}.schema.properties is required and must be an object`);
          }
        }
      }
    }

    // Optional fields validation
    if (manifest.timeout && (typeof manifest.timeout !== 'number' || manifest.timeout <= 0)) {
      errors.push('timeout must be a positive number if provided');
    }

    if (manifest.environment && typeof manifest.environment !== 'object') {
      errors.push('environment must be an object if provided');
    }

    if (manifest.permissions) {
      const permissions = manifest.permissions;
      
      if (permissions.filesystem) {
        if (permissions.filesystem.read && !Array.isArray(permissions.filesystem.read)) {
          errors.push('permissions.filesystem.read must be an array if provided');
        }
        if (permissions.filesystem.write && !Array.isArray(permissions.filesystem.write)) {
          errors.push('permissions.filesystem.write must be an array if provided');
        }
      }

      if (permissions.network) {
        if (permissions.network.allowedHosts && !Array.isArray(permissions.network.allowedHosts)) {
          errors.push('permissions.network.allowedHosts must be an array if provided');
        }
        if (permissions.network.allowedPorts && !Array.isArray(permissions.network.allowedPorts)) {
          errors.push('permissions.network.allowedPorts must be an array if provided');
        }
      }

      if (permissions.commands && !Array.isArray(permissions.commands)) {
        errors.push('permissions.commands must be an array if provided');
      }

      if (permissions.environment && !Array.isArray(permissions.environment)) {
        errors.push('permissions.environment must be an array if provided');
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  async reloadPlugin(pluginId: string): Promise<LoadedPlugin> {
    const plugin = this.registry.getPlugin(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`);
    }

    const pluginPath = plugin.path;
    
    // Unload existing plugin
    await this.unloadPlugin(pluginId);
    
    // Reload plugin
    return await this.loadPlugin(pluginPath);
  }

  async activatePlugin(pluginId: string): Promise<void> {
    const plugin = this.registry.getPlugin(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`);
    }

    plugin.active = true;
  }

  async deactivatePlugin(pluginId: string): Promise<void> {
    const plugin = this.registry.getPlugin(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`);
    }

    plugin.active = false;
  }

  getPluginById(pluginId: string): LoadedPlugin | undefined {
    return this.registry.getPlugin(pluginId);
  }

  findPluginByTool(toolName: string): LoadedPlugin | undefined {
    return this.registry.findPluginByTool(toolName);
  }

  async initialize(): Promise<void> {
    if (!this.initialized) {
      await this.discoverPlugins();
    }
  }
}