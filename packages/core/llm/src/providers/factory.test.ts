import { describe, it, expect } from 'vitest';
import { LLMClientFactory } from './factory.js';
import { AnthropicClient } from './anthropic.js';
import { OpenAIClient } from './openai.js';

describe('LLMClientFactory', () => {
  const mockConfig = {
    model: 'test-model',
    apiKey: 'test-key',
    maxTokens: 1000,
    temperature: 0.5,
  };

  describe('create', () => {
    it('should create Anthropic client', () => {
      const client = LLMClientFactory.create('anthropic', {
        ...mockConfig,
        model: 'claude-3-sonnet-20240229',
      });

      expect(client).toBeInstanceOf(AnthropicClient);
      expect(client.provider).toBe('anthropic');
    });

    it('should create OpenAI client', () => {
      const client = LLMClientFactory.create('openai', {
        ...mockConfig,
        model: 'gpt-4',
      });

      expect(client).toBeInstanceOf(OpenAIClient);
      expect(client.provider).toBe('openai');
    });

    it('should throw error for unsupported provider', () => {
      expect(() => {
        LLMClientFactory.create('unsupported' as any, mockConfig);
      }).toThrow('Unsupported provider: unsupported');
    });
  });

  describe('createFromModel', () => {
    it('should create Anthropic client for Claude models', () => {
      const client = LLMClientFactory.createFromModel('claude-3-sonnet-20240229', {
        apiKey: 'test-key',
        maxTokens: 1000,
        temperature: 0.5,
      });

      expect(client).toBeInstanceOf(AnthropicClient);
    });

    it('should create OpenAI client for GPT models', () => {
      const client = LLMClientFactory.createFromModel('gpt-4', {
        apiKey: 'test-key',
        maxTokens: 1000,
        temperature: 0.5,
      });

      expect(client).toBeInstanceOf(OpenAIClient);
    });

    it('should create OpenAI client for O1 models', () => {
      const client = LLMClientFactory.createFromModel('o1-preview', {
        apiKey: 'test-key',
        maxTokens: 1000,
        temperature: 0.5,
      });

      expect(client).toBeInstanceOf(OpenAIClient);
    });

    it('should throw error for unknown model', () => {
      expect(() => {
        LLMClientFactory.createFromModel('unknown-model', {
          apiKey: 'test-key',
          maxTokens: 1000,
          temperature: 0.5,
        });
      }).toThrow('Cannot auto-detect provider for model: unknown-model');
    });
  });

  describe('getSupportedModels', () => {
    it('should return Anthropic models', () => {
      const models = LLMClientFactory.getSupportedModels('anthropic');
      
      expect(models).toContain('claude-3-5-sonnet-20241022');
      expect(models).toContain('claude-3-opus-20240229');
    });

    it('should return OpenAI models', () => {
      const models = LLMClientFactory.getSupportedModels('openai');
      
      expect(models).toContain('gpt-4');
      expect(models).toContain('gpt-3.5-turbo');
      expect(models).toContain('o1-preview');
    });

    it('should return empty array for unsupported provider', () => {
      const models = LLMClientFactory.getSupportedModels('unsupported' as any);
      expect(models).toEqual([]);
    });
  });

  describe('getDefaultConfig', () => {
    it('should return Anthropic default config', () => {
      const config = LLMClientFactory.getDefaultConfig('anthropic');
      
      expect(config.model).toBe('claude-3-5-sonnet-20241022');
      expect(config.maxTokens).toBe(4096);
      expect(config.temperature).toBe(0.7);
    });

    it('should return OpenAI default config', () => {
      const config = LLMClientFactory.getDefaultConfig('openai');
      
      expect(config.model).toBe('gpt-4-turbo-preview');
      expect(config.maxTokens).toBe(4096);
      expect(config.temperature).toBe(0.7);
    });

    it('should return empty config for unsupported provider', () => {
      const config = LLMClientFactory.getDefaultConfig('unsupported' as any);
      expect(config).toEqual({});
    });
  });
});