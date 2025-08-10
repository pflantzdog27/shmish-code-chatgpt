import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LLMProviderFactory } from './factory.js';
import { ILLMProvider } from './interfaces.js';
import { ISettingsService } from '../../services/storage/interfaces.js';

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

const mockSettingsService: Partial<ISettingsService> = {
  isDryRunMode: vi.fn().mockResolvedValue(false),
};

describe('LLMProviderFactory', () => {
  let factory: LLMProviderFactory;

  beforeEach(() => {
    factory = new LLMProviderFactory(mockAnthropicProvider, mockOpenAIProvider, mockSettingsService as ISettingsService);
  });

  it('should return anthropic provider', async () => {
    const provider = await factory.getProvider('anthropic');
    expect(provider).toBe(mockAnthropicProvider);
  });

  it('should return openai provider', async () => {
    const provider = await factory.getProvider('openai');
    expect(provider).toBe(mockOpenAIProvider);
  });

  it('should throw error for unknown provider', async () => {
    await expect(factory.getProvider('unknown' as any)).rejects.toThrow('Unknown provider type');
  });

  it('should return available providers', async () => {
    const available = await factory.getAvailableProviders();
    expect(available).toEqual(['anthropic']);
    expect(mockAnthropicProvider.validateConfig).toHaveBeenCalled();
    expect(mockOpenAIProvider.validateConfig).toHaveBeenCalled();
  });
});