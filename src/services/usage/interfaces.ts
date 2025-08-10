import { LLMProviderType } from '../../providers/llm/interfaces.js';

export type ProviderType = LLMProviderType;

export interface UsageMetrics {
  requests: number;
  tokens: {
    prompt: number;
    completion: number;
    total: number;
  };
  cost: {
    estimated: number;
    currency: 'USD';
  };
  provider: ProviderType;
  model: string;
  timestamp: Date;
}

export interface DailyUsage {
  date: string; // YYYY-MM-DD format
  total: UsageMetrics;
  byProvider: Record<ProviderType, UsageMetrics>;
  byModel: Record<string, UsageMetrics>;
}

export interface UsageLimits {
  perMinute: {
    requests: number;
    tokens: number;
    cost: number;
    enabled: boolean;
  };
  perDay: {
    requests: number;
    tokens: number;
    cost: number;
    enabled: boolean;
  };
}

export interface UsageWindow {
  minute: UsageMetrics[];
  day: UsageMetrics[];
}

export interface AnonymizedStats {
  sessionId: string;
  toolCalls: number;
  avgResponseTime: number;
  errorRate: number;
  popularModels: Record<string, number>;
  dailySessions: number;
  createdAt: Date;
}

export interface UsageGraph24h {
  hours: Array<{
    hour: number; // 0-23
    requests: number;
    tokens: number;
    cost: number;
  }>;
}

export interface CostEstimate {
  inputCostPer1k: number;
  outputCostPer1k: number;
}

export interface IUsageService {
  // Tracking
  recordUsage(usage: UsageMetrics): Promise<void>;
  getCurrentUsage(timeWindow: 'minute' | 'hour' | 'day'): Promise<UsageMetrics>;
  getDailyUsage(date?: string): Promise<DailyUsage>;
  get24HourGraph(): Promise<UsageGraph24h>;
  
  // Limits
  checkLimits(usage: UsageMetrics): Promise<{ allowed: boolean; reason?: string }>;
  getLimits(): Promise<UsageLimits>;
  setLimits(limits: UsageLimits): Promise<void>;
  
  // Cost estimation
  estimateCost(tokens: { prompt: number; completion: number }, provider: ProviderType, model: string): number;
  
  // Analytics & Export
  getAnonymizedStats(): Promise<AnonymizedStats>;
  exportUsageData(): Promise<string>;
  resetUsageData(): Promise<void>;
}