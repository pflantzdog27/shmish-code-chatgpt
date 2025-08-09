import { describe, it, expect, beforeEach } from 'vitest';
import { UsageMeter } from './usage-meter.js';
import { Usage } from '../types/index.js';

describe('UsageMeter', () => {
  let meter: UsageMeter;

  beforeEach(() => {
    meter = new UsageMeter();
  });

  describe('recordUsage', () => {
    it('should record usage correctly', () => {
      const usage: Usage = {
        promptTokens: 100,
        completionTokens: 50,
        totalTokens: 150,
      };

      meter.recordUsage(usage);

      const stats = meter.getStats();
      expect(stats.requestCount).toBe(1);
      expect(stats.totalPromptTokens).toBe(100);
      expect(stats.totalCompletionTokens).toBe(50);
      expect(stats.totalTokens).toBe(150);
    });

    it('should accumulate multiple usage records', () => {
      const usage1: Usage = { promptTokens: 100, completionTokens: 50, totalTokens: 150 };
      const usage2: Usage = { promptTokens: 200, completionTokens: 75, totalTokens: 275 };

      meter.recordUsage(usage1);
      meter.recordUsage(usage2);

      const stats = meter.getStats();
      expect(stats.requestCount).toBe(2);
      expect(stats.totalPromptTokens).toBe(300);
      expect(stats.totalCompletionTokens).toBe(125);
      expect(stats.totalTokens).toBe(425);
    });
  });

  describe('getAverageTokensPerRequest', () => {
    it('should calculate average correctly', () => {
      meter.recordUsage({ promptTokens: 100, completionTokens: 50, totalTokens: 150 });
      meter.recordUsage({ promptTokens: 200, completionTokens: 100, totalTokens: 300 });

      expect(meter.getAverageTokensPerRequest()).toBe(225);
    });

    it('should return 0 for no requests', () => {
      expect(meter.getAverageTokensPerRequest()).toBe(0);
    });
  });

  describe('reset', () => {
    it('should reset all statistics', () => {
      meter.recordUsage({ promptTokens: 100, completionTokens: 50, totalTokens: 150 });
      
      meter.reset();

      const stats = meter.getStats();
      expect(stats.requestCount).toBe(0);
      expect(stats.totalPromptTokens).toBe(0);
      expect(stats.totalCompletionTokens).toBe(0);
      expect(stats.totalTokens).toBe(0);
    });
  });

  describe('exportStats and importStats', () => {
    it('should export and import stats correctly', () => {
      const usage: Usage = { promptTokens: 100, completionTokens: 50, totalTokens: 150 };
      meter.recordUsage(usage);

      const exported = meter.exportStats();
      const newMeter = new UsageMeter();
      newMeter.importStats(exported);

      const originalStats = meter.getStats();
      const importedStats = newMeter.getStats();

      expect(importedStats.requestCount).toBe(originalStats.requestCount);
      expect(importedStats.totalPromptTokens).toBe(originalStats.totalPromptTokens);
      expect(importedStats.totalCompletionTokens).toBe(originalStats.totalCompletionTokens);
      expect(importedStats.totalTokens).toBe(originalStats.totalTokens);
    });

    it('should throw error for invalid JSON', () => {
      const newMeter = new UsageMeter();
      expect(() => newMeter.importStats('invalid json')).toThrow('Invalid usage stats JSON');
    });
  });
});