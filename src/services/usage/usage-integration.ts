import { IUsageService, UsageMetrics, ProviderType } from './interfaces.js';
import { ChatResponse } from '../../providers/llm/interfaces.js';

export class UsageIntegration {
  constructor(private usageService: IUsageService) {}

  async recordChatResponse(
    response: ChatResponse,
    provider: ProviderType,
    model: string
  ): Promise<void> {
    if (!response.usage) {
      return;
    }

    const cost = this.usageService.estimateCost(
      {
        prompt: response.usage.promptTokens,
        completion: response.usage.completionTokens
      },
      provider,
      model
    );

    const usage: UsageMetrics = {
      requests: 1,
      tokens: {
        prompt: response.usage.promptTokens,
        completion: response.usage.completionTokens,
        total: response.usage.totalTokens
      },
      cost: {
        estimated: cost,
        currency: 'USD'
      },
      provider,
      model,
      timestamp: new Date()
    };

    await this.usageService.recordUsage(usage);
  }

  async checkLimitsBeforeRequest(
    estimatedTokens: { prompt: number; completion: number },
    provider: ProviderType,
    model: string
  ): Promise<{ allowed: boolean; reason?: string }> {
    const cost = this.usageService.estimateCost(estimatedTokens, provider, model);
    
    const usage: UsageMetrics = {
      requests: 1,
      tokens: {
        prompt: estimatedTokens.prompt,
        completion: estimatedTokens.completion,
        total: estimatedTokens.prompt + estimatedTokens.completion
      },
      cost: {
        estimated: cost,
        currency: 'USD'
      },
      provider,
      model,
      timestamp: new Date()
    };

    return await this.usageService.checkLimits(usage);
  }
}