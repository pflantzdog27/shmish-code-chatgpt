import { injectable } from 'inversify';
import { IPluginRegistry, LoadedPlugin, PluginTool } from './interfaces.js';

@injectable()
export class PluginRegistry implements IPluginRegistry {
  private plugins: Map<string, LoadedPlugin> = new Map();
  private toolToPluginMap: Map<string, string> = new Map();

  registerPlugin(plugin: LoadedPlugin): void {
    this.plugins.set(plugin.id, plugin);
    
    // Map tools to plugin
    for (const tool of plugin.manifest.tools) {
      this.toolToPluginMap.set(tool.name, plugin.id);
    }
  }

  unregisterPlugin(pluginId: string): void {
    const plugin = this.plugins.get(pluginId);
    if (plugin) {
      // Remove tool mappings
      for (const tool of plugin.manifest.tools) {
        this.toolToPluginMap.delete(tool.name);
      }
      this.plugins.delete(pluginId);
    }
  }

  getPlugin(pluginId: string): LoadedPlugin | undefined {
    return this.plugins.get(pluginId);
  }

  getAllPlugins(): LoadedPlugin[] {
    return Array.from(this.plugins.values());
  }

  getToolsByPlugin(pluginId: string): PluginTool[] {
    const plugin = this.plugins.get(pluginId);
    return plugin ? plugin.manifest.tools : [];
  }

  findPluginByTool(toolName: string): LoadedPlugin | undefined {
    const pluginId = this.toolToPluginMap.get(toolName);
    return pluginId ? this.plugins.get(pluginId) : undefined;
  }

  getActivePlugins(): LoadedPlugin[] {
    return Array.from(this.plugins.values()).filter(plugin => plugin.active);
  }

  getPluginStats(): { total: number; active: number; tools: number } {
    const plugins = Array.from(this.plugins.values());
    return {
      total: plugins.length,
      active: plugins.filter(p => p.active).length,
      tools: plugins.reduce((sum, p) => sum + p.manifest.tools.length, 0)
    };
  }
}