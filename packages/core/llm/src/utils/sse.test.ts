import { describe, it, expect } from 'vitest';
import { SSEFormatter, SSEParser } from './sse.js';

describe('SSEFormatter', () => {
  describe('format', () => {
    it('should format basic SSE data', () => {
      const result = SSEFormatter.format({
        data: 'Hello World',
      });

      expect(result).toBe('data: Hello World\n\n');
    });

    it('should format SSE data with event and id', () => {
      const result = SSEFormatter.format({
        event: 'message',
        data: 'Hello World',
        id: '123',
      });

      expect(result).toBe('event: message\nid: 123\ndata: Hello World\n\n');
    });

    it('should format multi-line data', () => {
      const result = SSEFormatter.format({
        data: 'Line 1\nLine 2\nLine 3',
      });

      expect(result).toBe('data: Line 1\ndata: Line 2\ndata: Line 3\n\n');
    });

    it('should include retry field', () => {
      const result = SSEFormatter.format({
        data: 'Hello',
        retry: 5000,
      });

      expect(result).toBe('retry: 5000\ndata: Hello\n\n');
    });
  });

  describe('chunk', () => {
    it('should format data as JSON chunk', () => {
      const data = { message: 'Hello' };
      const result = SSEFormatter.chunk(data, 'update', '456');

      expect(result).toBe('event: update\nid: 456\ndata: {"message":"Hello"}\n\n');
    });
  });

  describe('done', () => {
    it('should create done event', () => {
      const result = SSEFormatter.done('789');

      expect(result).toBe('event: done\nid: 789\ndata: [DONE]\n\n');
    });
  });

  describe('error', () => {
    it('should create error event', () => {
      const error = new Error('Test error');
      const result = SSEFormatter.error(error, '999');

      expect(result).toContain('event: error');
      expect(result).toContain('id: 999');
      expect(result).toContain('Test error');
    });
  });
});

describe('SSEParser', () => {
  describe('parse', () => {
    it('should parse basic SSE string', () => {
      const sseString = 'data: Hello World\n\n';
      const result = SSEParser.parse(sseString);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        data: 'Hello World',
        event: undefined,
        id: undefined,
        retry: undefined,
      });
    });

    it('should parse SSE with event and id', () => {
      const sseString = 'event: message\nid: 123\ndata: Hello World\n\n';
      const result = SSEParser.parse(sseString);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        event: 'message',
        id: '123',
        data: 'Hello World',
        retry: undefined,
      });
    });

    it('should parse multi-line data', () => {
      const sseString = 'data: Line 1\ndata: Line 2\ndata: Line 3\n\n';
      const result = SSEParser.parse(sseString);

      expect(result).toHaveLength(1);
      expect(result[0].data).toBe('Line 1\nLine 2\nLine 3');
    });

    it('should parse multiple events', () => {
      const sseString = 'event: first\ndata: First message\n\nevent: second\ndata: Second message\n\n';
      const result = SSEParser.parse(sseString);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        event: 'first',
        data: 'First message',
        id: undefined,
        retry: undefined,
      });
      expect(result[1]).toEqual({
        event: 'second',
        data: 'Second message',
        id: undefined,
        retry: undefined,
      });
    });

    it('should parse retry field', () => {
      const sseString = 'retry: 5000\ndata: Hello\n\n';
      const result = SSEParser.parse(sseString);

      expect(result[0].retry).toBe(5000);
    });
  });

  describe('isDone', () => {
    it('should detect done event by event type', () => {
      const data = { event: 'done', data: 'anything' };
      expect(SSEParser.isDone(data)).toBe(true);
    });

    it('should detect done event by data content', () => {
      const data = { data: '[DONE]' };
      expect(SSEParser.isDone(data)).toBe(true);
    });

    it('should return false for non-done events', () => {
      const data = { event: 'message', data: 'Hello' };
      expect(SSEParser.isDone(data)).toBe(false);
    });
  });

  describe('isError', () => {
    it('should detect error events', () => {
      const data = { event: 'error', data: 'Error message' };
      expect(SSEParser.isError(data)).toBe(true);
    });

    it('should return false for non-error events', () => {
      const data = { event: 'message', data: 'Hello' };
      expect(SSEParser.isError(data)).toBe(false);
    });
  });
});