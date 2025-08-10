import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IPluginService } from './interfaces.js';
import { BaseTool } from '../tools/base-tool.js';

/**
 * Plugin-based tool that wraps plugin functionality as a tool
 */
export class PluginTool extends BaseTool {
  constructor(
    private pluginService: IPluginService,
    private pluginId: string,
    private toolName: string,
    name: string,
    description: string,
    schema: any
  ) {
    super(name, description, schema);
  }

  async execute(parameters: any): Promise<any> {
    try {
      const result = await this.pluginService.executePlugin(
        this.pluginId,
        this.toolName,
        parameters
      );

      if (!result.success) {
        throw new Error(result.error || 'Plugin execution failed');
      }

      return result.result;
    } catch (error) {
      throw new Error(`Plugin tool execution failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

/**
 * Service that integrates plugins with the existing tool system
 */
@injectable()
export class PluginToolsService {
  constructor(
    @inject(TYPES.PluginService) private pluginService: IPluginService
  ) {}

  /**
   * Get all plugin-based tools
   */
  async getPluginTools(): Promise<PluginTool[]> {
    const plugins = this.pluginService.getLoadedPlugins();
    const tools: PluginTool[] = [];

    for (const plugin of plugins) {
      if (!plugin.active) continue;

      for (const toolDef of plugin.manifest.tools) {
        const tool = new PluginTool(
          this.pluginService,
          plugin.id,
          toolDef.name,
          `plugin_${plugin.manifest.name}_${toolDef.name}`,
          toolDef.description,
          toolDef.schema
        );

        tools.push(tool);
      }
    }

    return tools;
  }

  /**
   * Get a specific plugin tool by name
   */
  async getPluginTool(toolName: string): Promise<PluginTool | undefined> {
    const tools = await this.getPluginTools();
    return tools.find(tool => tool.getName() === toolName);
  }

  /**
   * Check if a tool name belongs to a plugin
   */
  isPluginTool(toolName: string): boolean {
    return toolName.startsWith('plugin_');
  }

  /**
   * Get plugin information from a tool name
   */
  parsePluginToolName(toolName: string): { pluginName: string; toolName: string } | null {
    if (!this.isPluginTool(toolName)) return null;

    const match = toolName.match(/^plugin_([^_]+)_(.+)$/);
    if (!match) return null;

    return {
      pluginName: match[1],
      toolName: match[2]
    };
  }

  /**
   * Initialize plugin system and discover all plugins
   */
  async initialize(): Promise<void> {
    await this.pluginService.initialize();
  }

  /**
   * Get plugin execution stats
   */
  getPluginStats(): { totalPlugins: number; activePlugins: number; totalTools: number } {
    const plugins = this.pluginService.getLoadedPlugins();
    const activePlugins = plugins.filter(p => p.active);
    const totalTools = activePlugins.reduce((sum, p) => sum + p.manifest.tools.length, 0);

    return {
      totalPlugins: plugins.length,
      activePlugins: activePlugins.length,
      totalTools
    };
  }
}