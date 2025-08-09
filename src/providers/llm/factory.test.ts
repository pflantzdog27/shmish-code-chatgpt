import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LLMProviderFactory } from './factory.js';
import { ILLMProvider } from './interfaces.js';

const mockAnthropicProvider: ILLMProvider = {
  name: 'anthropic',
  initialize: vi.fn(),
  chat: vi.fn(),
  stream: vi.fn(),
  getModels: vi.fn(),
  validateConfig: vi.fn().mockReturnValue(true),
};

const mockOpenAIProvider: ILLMProvider = {
  name: 'openai',
  initialize: vi.fn(),
  chat: vi.fn(),
  stream: vi.fn(),
  getModels: vi.fn(),
  validateConfig: vi.fn().mockReturnValue(false),
};

describe('LLMProviderFactory', () => {
  let factory: LLMProviderFactory;

  beforeEach(() => {
    factory = new LLMProviderFactory(mockAnthropicProvider, mockOpenAIProvider);
  });

  it('should return anthropic provider', () => {
    const provider = factory.getProvider('anthropic');
    expect(provider).toBe(mockAnthropicProvider);
  });

  it('should return openai provider', () => {
    const provider = factory.getProvider('openai');
    expect(provider).toBe(mockOpenAIProvider);
  });

  it('should throw error for unknown provider', () => {
    expect(() => factory.getProvider('unknown' as any)).toThrow('Unknown provider type');
  });

  it('should return available providers', async () => {
    const available = await factory.getAvailableProviders();
    expect(available).toEqual(['anthropic']);
    expect(mockAnthropicProvider.validateConfig).toHaveBeenCalled();
    expect(mockOpenAIProvider.validateConfig).toHaveBeenCalled();
  });
});