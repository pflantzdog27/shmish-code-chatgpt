import { describe, it, expect, beforeEach } from 'vitest';
import { UsageMeter } from '../utils/usage-meter.js';

describe('UsageMeter', () => {
  let usageMeter: UsageMeter;

  beforeEach(() => {
    usageMeter = new UsageMeter();
  });

  describe('basic tracking', () => {
    it('should start with zero usage', () => {
      const stats = usageMeter.getStats();
      
      expect(stats.totalRequests).toBe(0);
      expect(stats.totalInputTokens).toBe(0);
      expect(stats.totalOutputTokens).toBe(0);
      expect(stats.totalTokens).toBe(0);
      expect(stats.averageInputTokens).toBe(0);
      expect(stats.averageOutputTokens).toBe(0);
    });

    it('should track single request usage', () => {
      usageMeter.recordUsage({
        inputTokens: 100,
        outputTokens: 50,
        model: 'gpt-4',
        provider: 'openai',
      });

      const stats = usageMeter.getStats();
      
      expect(stats.totalRequests).toBe(1);
      expect(stats.totalInputTokens).toBe(100);
      expect(stats.totalOutputTokens).toBe(50);
      expect(stats.totalTokens).toBe(150);
      expect(stats.averageInputTokens).toBe(100);
      expect(stats.averageOutputTokens).toBe(50);
    });

    it('should accumulate usage across multiple requests', () => {
      usageMeter.recordUsage({
        inputTokens: 100,
        outputTokens: 50,
        model: 'gpt-4',
        provider: 'openai',
      });

      usageMeter.recordUsage({
        inputTokens: 200,
        outputTokens: 100,
        model: 'claude-3',
        provider: 'anthropic',
      });

      const stats = usageMeter.getStats();
      
      expect(stats.totalRequests).toBe(2);
      expect(stats.totalInputTokens).toBe(300);
      expect(stats.totalOutputTokens).toBe(150);
      expect(stats.totalTokens).toBe(450);
      expect(stats.averageInputTokens).toBe(150);
      expect(stats.averageOutputTokens).toBe(75);
    });
  });

  describe('provider tracking', () => {
    beforeEach(() => {
      usageMeter.recordUsage({
        inputTokens: 100,
        outputTokens: 50,
        model: 'gpt-4',
        provider: 'openai',
      });

      usageMeter.recordUsage({
        inputTokens: 200,
        outputTokens: 75,
        model: 'claude-3-sonnet',
        provider: 'anthropic',
      });

      usageMeter.recordUsage({
        inputTokens: 150,
        outputTokens: 80,
        model: 'gpt-3.5-turbo',
        provider: 'openai',
      });
    });

    it('should track usage by provider', () => {
      const stats = usageMeter.getStats();
      
      expect(stats.byProvider).toBeDefined();
      expect(stats.byProvider.openai).toEqual({
        requests: 2,
        inputTokens: 250,
        outputTokens: 130,
        totalTokens: 380,
      });
      expect(stats.byProvider.anthropic).toEqual({
        requests: 1,
        inputTokens: 200,
        outputTokens: 75,
        totalTokens: 275,
      });
    });

    it('should track usage by model', () => {
      const stats = usageMeter.getStats();
      
      expect(stats.byModel).toBeDefined();
      expect(stats.byModel['gpt-4']).toEqual({
        requests: 1,
        inputTokens: 100,
        outputTokens: 50,
        totalTokens: 150,
      });
      expect(stats.byModel['claude-3-sonnet']).toEqual({
        requests: 1,
        inputTokens: 200,
        outputTokens: 75,
        totalTokens: 275,
      });
      expect(stats.byModel['gpt-3.5-turbo']).toEqual({
        requests: 1,
        inputTokens: 150,
        outputTokens: 80,
        totalTokens: 230,
      });
    });
  });

  describe('session tracking', () => {
    it('should track session start time', () => {
      const startTime = Date.now();
      usageMeter.recordUsage({
        inputTokens: 100,
        outputTokens: 50,
        model: 'gpt-4',
        provider: 'openai',
      });

      const stats = usageMeter.getStats();
      
      expect(stats.sessionStartTime).toBeDefined();
      expect(stats.sessionStartTime!.getTime()).toBeGreaterThanOrEqual(startTime);
    });

    it('should calculate session duration', () => {
      usageMeter.recordUsage({
        inputTokens: 100,
        outputTokens: 50,
        model: 'gpt-4',
        provider: 'openai',
      });

      // Wait a bit to ensure some time passes
      const stats = usageMeter.getStats();
      
      expect(stats.sessionDurationMs).toBeGreaterThanOrEqual(0);
    });

    it('should track last request time', () => {
      const beforeTime = Date.now();
      
      usageMeter.recordUsage({
        inputTokens: 100,
        outputTokens: 50,
        model: 'gpt-4',
        provider: 'openai',
      });

      const afterTime = Date.now();
      const stats = usageMeter.getStats();
      
      expect(stats.lastRequestTime).toBeDefined();
      expect(stats.lastRequestTime!.getTime()).toBeGreaterThanOrEqual(beforeTime);
      expect(stats.lastRequestTime!.getTime()).toBeLessThanOrEqual(afterTime);
    });
  });

  describe('rolling statistics', () => {
    it('should track rolling averages', () => {
      // Add several requests to test rolling averages
      for (let i = 1; i <= 10; i++) {
        usageMeter.recordUsage({
          inputTokens: i * 100,
          outputTokens: i * 50,
          model: 'gpt-4',
          provider: 'openai',
        });
      }

      const stats = usageMeter.getStats();
      
      expect(stats.rollingAverages).toBeDefined();
      expect(stats.rollingAverages.last5Requests).toBeDefined();
      expect(stats.rollingAverages.last10Requests).toBeDefined();
      
      // Last 5 requests: 6-10, average input should be 800 tokens
      expect(stats.rollingAverages.last5Requests.averageInputTokens).toBe(800);
      
      // Last 10 requests: 1-10, average input should be 550 tokens
      expect(stats.rollingAverages.last10Requests.averageInputTokens).toBe(550);
    });

    it('should handle fewer requests than rolling window', () => {
      usageMeter.recordUsage({
        inputTokens: 100,
        outputTokens: 50,
        model: 'gpt-4',
        provider: 'openai',
      });

      const stats = usageMeter.getStats();
      
      // Should still provide rolling stats even with fewer requests
      expect(stats.rollingAverages.last5Requests.averageInputTokens).toBe(100);
      expect(stats.rollingAverages.last10Requests.averageInputTokens).toBe(100);
    });
  });

  describe('reset functionality', () => {
    beforeEach(() => {
      usageMeter.recordUsage({
        inputTokens: 100,
        outputTokens: 50,
        model: 'gpt-4',
        provider: 'openai',
      });
    });

    it('should reset all statistics', () => {
      let stats = usageMeter.getStats();
      expect(stats.totalRequests).toBe(1);

      usageMeter.reset();
      
      stats = usageMeter.getStats();
      expect(stats.totalRequests).toBe(0);
      expect(stats.totalInputTokens).toBe(0);
      expect(stats.totalOutputTokens).toBe(0);
      expect(stats.sessionStartTime).toBeNull();
      expect(stats.lastRequestTime).toBeNull();
    });

    it('should clear provider statistics', () => {
      usageMeter.reset();
      
      const stats = usageMeter.getStats();
      expect(Object.keys(stats.byProvider)).toHaveLength(0);
      expect(Object.keys(stats.byModel)).toHaveLength(0);
    });
  });

  describe('export/import functionality', () => {
    beforeEach(() => {
      usageMeter.recordUsage({
        inputTokens: 100,
        outputTokens: 50,
        model: 'gpt-4',
        provider: 'openai',
      });

      usageMeter.recordUsage({
        inputTokens: 200,
        outputTokens: 75,
        model: 'claude-3-sonnet',
        provider: 'anthropic',
      });
    });

    it('should export usage data', () => {
      const exported = usageMeter.export();
      
      expect(exported).toBeDefined();
      expect(exported.totalRequests).toBe(2);
      expect(exported.totalInputTokens).toBe(300);
      expect(exported.totalOutputTokens).toBe(125);
      expect(exported.byProvider.openai).toBeDefined();
      expect(exported.byProvider.anthropic).toBeDefined();
    });

    it('should import usage data', () => {
      const exported = usageMeter.export();
      
      const newMeter = new UsageMeter();
      newMeter.import(exported);
      
      const stats = newMeter.getStats();
      
      expect(stats.totalRequests).toBe(2);
      expect(stats.totalInputTokens).toBe(300);
      expect(stats.totalOutputTokens).toBe(125);
      expect(stats.byProvider.openai).toEqual({
        requests: 1,
        inputTokens: 100,
        outputTokens: 50,
        totalTokens: 150,
      });
    });

    it('should preserve session times on export/import', () => {
      const exported = usageMeter.export();
      const originalStartTime = exported.sessionStartTime;
      
      const newMeter = new UsageMeter();
      newMeter.import(exported);
      
      const stats = newMeter.getStats();
      expect(stats.sessionStartTime).toEqual(originalStartTime);
    });
  });

  describe('cost estimation', () => {
    it('should estimate costs for known models', () => {
      usageMeter.recordUsage({
        inputTokens: 1000,
        outputTokens: 500,
        model: 'gpt-4',
        provider: 'openai',
      });

      const stats = usageMeter.getStats();
      
      expect(stats.estimatedCost).toBeDefined();
      expect(stats.estimatedCost.total).toBeGreaterThan(0);
      expect(stats.estimatedCost.byProvider.openai).toBeGreaterThan(0);
    });

    it('should handle unknown models gracefully', () => {
      usageMeter.recordUsage({
        inputTokens: 1000,
        outputTokens: 500,
        model: 'unknown-model',
        provider: 'unknown',
      });

      const stats = usageMeter.getStats();
      
      // Should not crash, might have zero cost for unknown models
      expect(stats.estimatedCost).toBeDefined();
      expect(stats.estimatedCost.total).toBeGreaterThanOrEqual(0);
    });
  });

  describe('streaming support', () => {
    it('should handle streaming usage updates', () => {
      // Simulate streaming where tokens are added incrementally
      usageMeter.recordUsage({
        inputTokens: 100,
        outputTokens: 0, // Start with no output
        model: 'gpt-4',
        provider: 'openai',
        streaming: true,
      });

      // Add streaming chunks
      usageMeter.recordUsage({
        inputTokens: 0,
        outputTokens: 25,
        model: 'gpt-4',
        provider: 'openai',
        streaming: true,
      });

      usageMeter.recordUsage({
        inputTokens: 0,
        outputTokens: 25,
        model: 'gpt-4',
        provider: 'openai',
        streaming: true,
      });

      const stats = usageMeter.getStats();
      
      expect(stats.totalInputTokens).toBe(100);
      expect(stats.totalOutputTokens).toBe(50);
    });
  });

  describe('error handling', () => {
    it('should handle negative token counts', () => {
      expect(() => {
        usageMeter.recordUsage({
          inputTokens: -100,
          outputTokens: 50,
          model: 'gpt-4',
          provider: 'openai',
        });
      }).not.toThrow();

      // Should probably clamp to zero or handle gracefully
      const stats = usageMeter.getStats();
      expect(stats.totalInputTokens).toBeGreaterThanOrEqual(0);
    });

    it('should handle missing model or provider', () => {
      expect(() => {
        usageMeter.recordUsage({
          inputTokens: 100,
          outputTokens: 50,
          model: '',
          provider: '',
        });
      }).not.toThrow();
    });

    it('should handle very large token counts', () => {
      expect(() => {
        usageMeter.recordUsage({
          inputTokens: Number.MAX_SAFE_INTEGER,
          outputTokens: Number.MAX_SAFE_INTEGER,
          model: 'gpt-4',
          provider: 'openai',
        });
      }).not.toThrow();
    });
  });
});