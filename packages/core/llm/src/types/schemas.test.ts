import { describe, it, expect } from 'vitest';
import { 
  LLMConfigSchema, 
  MessageSchema, 
  LLMRequestSchema, 
  LLMResponseSchema,
  ToolSchema,
  UsageSchema 
} from '../types/index.js';

describe('Schema Validation', () => {
  describe('LLMConfigSchema', () => {
    it('should validate valid config', () => {
      const config = {
        model: 'gpt-4',
        apiKey: 'sk-test',
        maxTokens: 1000,
        temperature: 0.7,
      };

      expect(() => LLMConfigSchema.parse(config)).not.toThrow();
    });

    it('should apply defaults', () => {
      const config = {
        model: 'gpt-4',
        apiKey: 'sk-test',
      };

      const parsed = LLMConfigSchema.parse(config);
      expect(parsed.maxTokens).toBe(4096);
      expect(parsed.temperature).toBe(0.7);
    });

    it('should reject invalid temperature', () => {
      const config = {
        model: 'gpt-4',
        apiKey: 'sk-test',
        temperature: 3, // Invalid: > 2
      };

      expect(() => LLMConfigSchema.parse(config)).toThrow();
    });

    it('should reject negative maxTokens', () => {
      const config = {
        model: 'gpt-4',
        apiKey: 'sk-test',
        maxTokens: -100,
      };

      expect(() => LLMConfigSchema.parse(config)).toThrow();
    });
  });

  describe('MessageSchema', () => {
    it('should validate user message', () => {
      const message = {
        role: 'user',
        content: 'Hello',
      };

      expect(() => MessageSchema.parse(message)).not.toThrow();
    });

    it('should validate assistant message with tool calls', () => {
      const message = {
        role: 'assistant',
        content: 'I need to call a function',
        toolCalls: [{
          id: 'call_123',
          type: 'function',
          function: {
            name: 'get_weather',
            arguments: '{"location": "NYC"}',
          },
        }],
      };

      expect(() => MessageSchema.parse(message)).not.toThrow();
    });

    it('should validate tool message', () => {
      const message = {
        role: 'tool',
        content: 'Weather data',
        toolCallId: 'call_123',
      };

      expect(() => MessageSchema.parse(message)).not.toThrow();
    });

    it('should reject invalid role', () => {
      const message = {
        role: 'invalid',
        content: 'Hello',
      };

      expect(() => MessageSchema.parse(message)).toThrow();
    });
  });

  describe('ToolSchema', () => {
    it('should validate tool definition', () => {
      const tool = {
        type: 'function',
        function: {
          name: 'get_weather',
          description: 'Get current weather',
          parameters: {
            type: 'object',
            properties: {
              location: { type: 'string' },
            },
            required: ['location'],
          },
        },
      };

      expect(() => ToolSchema.parse(tool)).not.toThrow();
    });

    it('should reject invalid type', () => {
      const tool = {
        type: 'invalid',
        function: {
          name: 'test',
          description: 'test',
          parameters: { type: 'object', properties: {} },
        },
      };

      expect(() => ToolSchema.parse(tool)).toThrow();
    });
  });

  describe('LLMRequestSchema', () => {
    it('should validate basic request', () => {
      const request = {
        messages: [{
          role: 'user',
          content: 'Hello',
        }],
      };

      const parsed = LLMRequestSchema.parse(request);
      expect(parsed.stream).toBe(false); // Default value
    });

    it('should validate request with tools', () => {
      const request = {
        messages: [{ role: 'user', content: 'Hello' }],
        tools: [{
          type: 'function',
          function: {
            name: 'test_func',
            description: 'Test function',
            parameters: { type: 'object', properties: {} },
          },
        }],
        stream: true,
      };

      expect(() => LLMRequestSchema.parse(request)).not.toThrow();
    });
  });

  describe('UsageSchema', () => {
    it('should validate usage stats', () => {
      const usage = {
        promptTokens: 100,
        completionTokens: 50,
        totalTokens: 150,
      };

      expect(() => UsageSchema.parse(usage)).not.toThrow();
    });

    it('should reject negative values', () => {
      const usage = {
        promptTokens: -10,
        completionTokens: 50,
        totalTokens: 150,
      };

      expect(() => UsageSchema.parse(usage)).toThrow();
    });
  });

  describe('LLMResponseSchema', () => {
    it('should validate basic response', () => {
      const response = {
        id: 'resp_123',
        model: 'gpt-4',
        content: 'Hello world',
        usage: {
          promptTokens: 10,
          completionTokens: 5,
          totalTokens: 15,
        },
      };

      expect(() => LLMResponseSchema.parse(response)).not.toThrow();
    });

    it('should validate response with tool calls', () => {
      const response = {
        id: 'resp_123',
        model: 'gpt-4',
        content: '',
        finishReason: 'tool_calls',
        toolCalls: [{
          id: 'call_123',
          type: 'function',
          function: {
            name: 'test_func',
            arguments: '{}',
          },
        }],
        usage: {
          promptTokens: 10,
          completionTokens: 5,
          totalTokens: 15,
        },
      };

      expect(() => LLMResponseSchema.parse(response)).not.toThrow();
    });
  });
});