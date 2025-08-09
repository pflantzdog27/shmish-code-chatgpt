import { Usage, UsageStats, UsageStatsSchema } from '../types/index.js';

export class UsageMeter {
  private stats: UsageStats;

  constructor() {
    this.stats = {
      requestCount: 0,
      totalPromptTokens: 0,
      totalCompletionTokens: 0,
      totalTokens: 0,
      sessionStart: new Date(),
      lastRequest: new Date(),
    };
  }

  recordUsage(usage: Usage): void {
    this.stats.requestCount += 1;
    this.stats.totalPromptTokens += usage.promptTokens;
    this.stats.totalCompletionTokens += usage.completionTokens;
    this.stats.totalTokens += usage.totalTokens;
    this.stats.lastRequest = new Date();
  }

  getStats(): UsageStats {
    return { ...this.stats };
  }

  reset(): void {
    this.stats = {
      requestCount: 0,
      totalPromptTokens: 0,
      totalCompletionTokens: 0,
      totalTokens: 0,
      sessionStart: new Date(),
      lastRequest: new Date(),
    };
  }

  getSessionDuration(): number {
    return this.stats.lastRequest.getTime() - this.stats.sessionStart.getTime();
  }

  getAverageTokensPerRequest(): number {
    return this.stats.requestCount > 0 ? this.stats.totalTokens / this.stats.requestCount : 0;
  }

  getTokensPerMinute(): number {
    const durationMinutes = this.getSessionDuration() / (1000 * 60);
    return durationMinutes > 0 ? this.stats.totalTokens / durationMinutes : 0;
  }

  exportStats(): string {
    return JSON.stringify(this.stats, null, 2);
  }

  importStats(statsJson: string): void {
    try {
      const parsed = JSON.parse(statsJson);
      // Convert date strings back to Date objects
      if (parsed.sessionStart) parsed.sessionStart = new Date(parsed.sessionStart);
      if (parsed.lastRequest) parsed.lastRequest = new Date(parsed.lastRequest);
      
      this.stats = UsageStatsSchema.parse(parsed);
    } catch (error) {
      throw new Error(`Invalid usage stats JSON: ${error}`);
    }
  }
}