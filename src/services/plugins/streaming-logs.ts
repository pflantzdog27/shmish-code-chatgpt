import { injectable } from 'inversify';
import { EventEmitter } from 'events';
import { PluginStreamingLogs, PluginLogEntry } from './interfaces.js';

@injectable()
export class PluginStreamingLogsService implements PluginStreamingLogs {
  private eventEmitter = new EventEmitter();
  private logs: Map<string, PluginLogEntry[]> = new Map();
  private subscriptions: Map<string, { pluginId: string; callback: (log: PluginLogEntry) => void }> = new Map();

  subscribe(pluginId: string, callback: (log: PluginLogEntry) => void): string {
    const subscriptionId = `${pluginId}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    this.subscriptions.set(subscriptionId, { pluginId, callback });
    
    // Listen for log events for this plugin
    this.eventEmitter.on(`log:${pluginId}`, callback);

    return subscriptionId;
  }

  unsubscribe(subscriptionId: string): void {
    const subscription = this.subscriptions.get(subscriptionId);
    if (subscription) {
      this.eventEmitter.removeListener(`log:${subscription.pluginId}`, subscription.callback);
      this.subscriptions.delete(subscriptionId);
    }
  }

  addLog(pluginId: string, log: PluginLogEntry): void {
    // Store log
    if (!this.logs.has(pluginId)) {
      this.logs.set(pluginId, []);
    }
    
    const pluginLogs = this.logs.get(pluginId)!;
    pluginLogs.push(log);
    
    // Keep only last 10000 logs per plugin
    if (pluginLogs.length > 10000) {
      pluginLogs.splice(0, pluginLogs.length - 10000);
    }

    // Emit log event
    this.eventEmitter.emit(`log:${pluginId}`, log);
  }

  getRecentLogs(pluginId: string, limit: number = 100): PluginLogEntry[] {
    const logs = this.logs.get(pluginId) || [];
    return logs.slice(-limit);
  }

  clearLogs(pluginId: string): void {
    this.logs.set(pluginId, []);
  }

  getAllPluginIds(): string[] {
    return Array.from(this.logs.keys());
  }

  getLogStats(pluginId: string): { total: number; byLevel: Record<string, number> } {
    const logs = this.logs.get(pluginId) || [];
    const byLevel = logs.reduce((acc, log) => {
      acc[log.level] = (acc[log.level] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return { total: logs.length, byLevel };
  }

  searchLogs(pluginId: string, query: string, level?: string): PluginLogEntry[] {
    const logs = this.logs.get(pluginId) || [];
    return logs.filter(log => {
      const matchesLevel = !level || log.level === level;
      const matchesQuery = log.message.toLowerCase().includes(query.toLowerCase()) ||
                          JSON.stringify(log.data || '').toLowerCase().includes(query.toLowerCase());
      return matchesLevel && matchesQuery;
    });
  }
}