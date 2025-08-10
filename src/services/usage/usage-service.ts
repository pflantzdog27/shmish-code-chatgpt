import { injectable } from 'inversify';
import {
  IUsageService,
  UsageMetrics,
  DailyUsage,
  UsageLimits,
  UsageWindow,
  AnonymizedStats,
  UsageGraph24h,
  CostEstimate,
  ProviderType
} from './interfaces.js';
import { ISecureStorageService } from '../storage/interfaces.js';

@injectable()
export class UsageService implements IUsageService {
  private readonly USAGE_KEY = 'usage_metrics';
  private readonly LIMITS_KEY = 'usage_limits';
  private readonly STATS_KEY = 'anonymized_stats';
  
  private usageWindow: UsageWindow = {
    minute: [],
    day: []
  };
  
  private sessionId: string;
  private sessionStart: Date;

  private costTable: Record<ProviderType, Record<string, CostEstimate>> = {
    anthropic: {
      'claude-3-5-sonnet-20241022': { inputCostPer1k: 0.003, outputCostPer1k: 0.015 },
      'claude-3-5-haiku-20241022': { inputCostPer1k: 0.001, outputCostPer1k: 0.005 },
      'claude-3-opus-20240229': { inputCostPer1k: 0.015, outputCostPer1k: 0.075 },
      'claude-3-sonnet-20240229': { inputCostPer1k: 0.003, outputCostPer1k: 0.015 },
      'claude-3-haiku-20240307': { inputCostPer1k: 0.00025, outputCostPer1k: 0.00125 }
    },
    openai: {
      'gpt-4': { inputCostPer1k: 0.03, outputCostPer1k: 0.06 },
      'gpt-4-turbo': { inputCostPer1k: 0.01, outputCostPer1k: 0.03 },
      'gpt-4o': { inputCostPer1k: 0.005, outputCostPer1k: 0.015 },
      'gpt-4o-mini': { inputCostPer1k: 0.00015, outputCostPer1k: 0.0006 },
      'gpt-3.5-turbo': { inputCostPer1k: 0.001, outputCostPer1k: 0.002 }
    }
  };

  constructor(private storageService: ISecureStorageService) {
    this.sessionId = this.generateSessionId();
    this.sessionStart = new Date();
    this.loadUsageWindow();
    this.startWindowCleanup();
  }

  async recordUsage(usage: UsageMetrics): Promise<void> {
    // Add to current windows
    this.usageWindow.minute.push(usage);
    this.usageWindow.day.push(usage);
    
    // Save to daily usage
    await this.saveDailyUsage(usage);
    
    // Clean old data
    this.cleanUsageWindow();
  }

  async getCurrentUsage(timeWindow: 'minute' | 'hour' | 'day'): Promise<UsageMetrics> {
    const now = Date.now();
    let windowMs: number;
    
    switch (timeWindow) {
      case 'minute':
        windowMs = 60 * 1000;
        break;
      case 'hour':
        windowMs = 60 * 60 * 1000;
        break;
      case 'day':
        windowMs = 24 * 60 * 60 * 1000;
        break;
    }
    
    const windowData = this.usageWindow[timeWindow === 'minute' ? 'minute' : 'day']
      .filter(metric => now - metric.timestamp.getTime() <= windowMs);
    
    return this.aggregateUsage(windowData);
  }

  async getDailyUsage(date?: string): Promise<DailyUsage> {
    const targetDate = date || new Date().toISOString().split('T')[0];
    const stored = await this.storageService.getItem(`${this.USAGE_KEY}_${targetDate}`);
    
    if (stored) {
      const parsed = JSON.parse(stored);
      // Convert date strings back to Date objects
      parsed.total.timestamp = new Date(parsed.total.timestamp);
      for (const provider in parsed.byProvider) {
        parsed.byProvider[provider].timestamp = new Date(parsed.byProvider[provider].timestamp);
      }
      for (const model in parsed.byModel) {
        parsed.byModel[model].timestamp = new Date(parsed.byModel[model].timestamp);
      }
      return parsed;
    }
    
    return {
      date: targetDate,
      total: this.createEmptyUsage(),
      byProvider: {} as Record<ProviderType, UsageMetrics>,
      byModel: {}
    };
  }

  async get24HourGraph(): Promise<UsageGraph24h> {
    const now = new Date();
    const hours: UsageGraph24h['hours'] = [];
    
    for (let i = 23; i >= 0; i--) {
      const hour = new Date(now.getTime() - i * 60 * 60 * 1000);
      const hourStart = new Date(hour.getFullYear(), hour.getMonth(), hour.getDate(), hour.getHours());
      const hourEnd = new Date(hourStart.getTime() + 60 * 60 * 1000);
      
      const hourData = this.usageWindow.day.filter(metric => 
        metric.timestamp >= hourStart && metric.timestamp < hourEnd
      );
      
      const aggregated = this.aggregateUsage(hourData);
      
      hours.push({
        hour: hour.getHours(),
        requests: aggregated.requests,
        tokens: aggregated.tokens.total,
        cost: aggregated.cost.estimated
      });
    }
    
    return { hours };
  }

  async checkLimits(usage: UsageMetrics): Promise<{ allowed: boolean; reason?: string }> {
    const limits = await this.getLimits();
    
    // Check minute limits
    if (limits.perMinute.enabled) {
      const minuteUsage = await this.getCurrentUsage('minute');
      
      if (minuteUsage.requests + usage.requests > limits.perMinute.requests) {
        return { allowed: false, reason: `Exceeds per-minute request limit of ${limits.perMinute.requests}` };
      }
      
      if (minuteUsage.tokens.total + usage.tokens.total > limits.perMinute.tokens) {
        return { allowed: false, reason: `Exceeds per-minute token limit of ${limits.perMinute.tokens}` };
      }
      
      if (minuteUsage.cost.estimated + usage.cost.estimated > limits.perMinute.cost) {
        return { allowed: false, reason: `Exceeds per-minute cost limit of $${limits.perMinute.cost}` };
      }
    }
    
    // Check daily limits
    if (limits.perDay.enabled) {
      const dayUsage = await this.getCurrentUsage('day');
      
      if (dayUsage.requests + usage.requests > limits.perDay.requests) {
        return { allowed: false, reason: `Exceeds daily request limit of ${limits.perDay.requests}` };
      }
      
      if (dayUsage.tokens.total + usage.tokens.total > limits.perDay.tokens) {
        return { allowed: false, reason: `Exceeds daily token limit of ${limits.perDay.tokens}` };
      }
      
      if (dayUsage.cost.estimated + usage.cost.estimated > limits.perDay.cost) {
        return { allowed: false, reason: `Exceeds daily cost limit of $${limits.perDay.cost}` };
      }
    }
    
    return { allowed: true };
  }

  async getLimits(): Promise<UsageLimits> {
    const stored = await this.storageService.getItem(this.LIMITS_KEY);
    
    if (stored) {
      return JSON.parse(stored);
    }
    
    // Default limits
    return {
      perMinute: {
        requests: 60,
        tokens: 50000,
        cost: 1.0,
        enabled: false
      },
      perDay: {
        requests: 1000,
        tokens: 500000,
        cost: 10.0,
        enabled: false
      }
    };
  }

  async setLimits(limits: UsageLimits): Promise<void> {
    await this.storageService.setItem(this.LIMITS_KEY, JSON.stringify(limits));
  }

  estimateCost(tokens: { prompt: number; completion: number }, provider: ProviderType, model: string): number {
    const costs = this.costTable[provider]?.[model];
    if (!costs) {
      return 0;
    }
    
    const inputCost = (tokens.prompt / 1000) * costs.inputCostPer1k;
    const outputCost = (tokens.completion / 1000) * costs.outputCostPer1k;
    
    return inputCost + outputCost;
  }

  async getAnonymizedStats(): Promise<AnonymizedStats> {
    const stored = await this.storageService.getItem(this.STATS_KEY);
    
    if (stored) {
      const parsed = JSON.parse(stored);
      parsed.createdAt = new Date(parsed.createdAt);
      return parsed;
    }
    
    return {
      sessionId: this.sessionId,
      toolCalls: 0,
      avgResponseTime: 0,
      errorRate: 0,
      popularModels: {},
      dailySessions: 1,
      createdAt: this.sessionStart
    };
  }

  async exportUsageData(): Promise<string> {
    const last30Days = [];
    const now = new Date();
    
    for (let i = 0; i < 30; i++) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dateStr = date.toISOString().split('T')[0];
      const dailyUsage = await this.getDailyUsage(dateStr);
      last30Days.push(dailyUsage);
    }
    
    const stats = await this.getAnonymizedStats();
    const limits = await this.getLimits();
    
    const exportData = {
      exportDate: new Date().toISOString(),
      sessionId: this.sessionId,
      last30Days,
      anonymizedStats: stats,
      limits,
      disclaimer: 'This data contains no personal information or conversation content'
    };
    
    return JSON.stringify(exportData, null, 2);
  }

  async resetUsageData(): Promise<void> {
    // Clear all daily usage data
    const keys = [];
    for (let i = 0; i < 30; i++) {
      const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const dateStr = date.toISOString().split('T')[0];
      keys.push(`${this.USAGE_KEY}_${dateStr}`);
    }
    
    for (const key of keys) {
      await this.storageService.removeItem(key);
    }
    
    await this.storageService.removeItem(this.STATS_KEY);
    
    // Reset in-memory data
    this.usageWindow = { minute: [], day: [] };
    this.sessionId = this.generateSessionId();
    this.sessionStart = new Date();
  }

  private async saveDailyUsage(usage: UsageMetrics): Promise<void> {
    const date = new Date().toISOString().split('T')[0];
    const dailyUsage = await this.getDailyUsage(date);
    
    // Update totals
    dailyUsage.total = this.mergeUsage(dailyUsage.total, usage);
    
    // Update by provider
    if (!dailyUsage.byProvider[usage.provider]) {
      dailyUsage.byProvider[usage.provider] = this.createEmptyUsage();
    }
    dailyUsage.byProvider[usage.provider] = this.mergeUsage(
      dailyUsage.byProvider[usage.provider], 
      usage
    );
    
    // Update by model
    if (!dailyUsage.byModel[usage.model]) {
      dailyUsage.byModel[usage.model] = this.createEmptyUsage();
    }
    dailyUsage.byModel[usage.model] = this.mergeUsage(
      dailyUsage.byModel[usage.model], 
      usage
    );
    
    await this.storageService.setItem(
      `${this.USAGE_KEY}_${date}`, 
      JSON.stringify(dailyUsage)
    );
  }

  private createEmptyUsage(): UsageMetrics {
    return {
      requests: 0,
      tokens: { prompt: 0, completion: 0, total: 0 },
      cost: { estimated: 0, currency: 'USD' },
      provider: 'anthropic',
      model: '',
      timestamp: new Date()
    };
  }

  private mergeUsage(existing: UsageMetrics, additional: UsageMetrics): UsageMetrics {
    return {
      requests: existing.requests + additional.requests,
      tokens: {
        prompt: existing.tokens.prompt + additional.tokens.prompt,
        completion: existing.tokens.completion + additional.tokens.completion,
        total: existing.tokens.total + additional.tokens.total
      },
      cost: {
        estimated: existing.cost.estimated + additional.cost.estimated,
        currency: 'USD'
      },
      provider: additional.provider,
      model: additional.model,
      timestamp: new Date()
    };
  }

  private aggregateUsage(usageData: UsageMetrics[]): UsageMetrics {
    if (usageData.length === 0) {
      return this.createEmptyUsage();
    }
    
    return usageData.reduce((acc, usage) => this.mergeUsage(acc, usage), this.createEmptyUsage());
  }

  private cleanUsageWindow(): void {
    const now = Date.now();
    const minuteThreshold = now - (60 * 1000);
    const dayThreshold = now - (24 * 60 * 60 * 1000);
    
    this.usageWindow.minute = this.usageWindow.minute.filter(
      metric => metric.timestamp.getTime() > minuteThreshold
    );
    
    this.usageWindow.day = this.usageWindow.day.filter(
      metric => metric.timestamp.getTime() > dayThreshold
    );
  }

  private async loadUsageWindow(): Promise<void> {
    // Load current day's usage into window
    const dailyUsage = await this.getDailyUsage();
    
    // Convert daily usage to individual metrics for windowing
    // This is a simplified approach - in a real implementation,
    // you might store more granular timestamps
    const now = new Date();
    if (dailyUsage.total.requests > 0) {
      this.usageWindow.day.push({
        ...dailyUsage.total,
        timestamp: now
      });
    }
  }

  private startWindowCleanup(): void {
    // Clean up old data every minute
    setInterval(() => {
      this.cleanUsageWindow();
    }, 60 * 1000);
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substring(2)}`;
  }
}