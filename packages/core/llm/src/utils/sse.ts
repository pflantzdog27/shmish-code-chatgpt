import { SSEData, SSEOptions } from '../types/index.js';

export class SSEFormatter {
  /**
   * Format data as Server-Sent Event string
   */
  static format(data: SSEData): string {
    let formatted = '';

    if (data.event) {
      formatted += `event: ${data.event}\n`;
    }

    if (data.id) {
      formatted += `id: ${data.id}\n`;
    }

    if (data.retry !== undefined) {
      formatted += `retry: ${data.retry}\n`;
    }

    // Handle multi-line data
    const lines = data.data.split('\n');
    for (const line of lines) {
      formatted += `data: ${line}\n`;
    }

    formatted += '\n'; // Empty line to signal end of event
    return formatted;
  }

  /**
   * Create a formatted SSE stream chunk
   */
  static chunk(data: any, event?: string, id?: string): string {
    const sseData: SSEData = {
      data: JSON.stringify(data),
    };
    if (event !== undefined) sseData.event = event;
    if (id !== undefined) sseData.id = id;
    return SSEFormatter.format(sseData);
  }

  /**
   * Create a done event to signal stream end
   */
  static done(id?: string): string {
    const sseData: SSEData = {
      event: 'done',
      data: '[DONE]',
    };
    if (id !== undefined) sseData.id = id;
    return SSEFormatter.format(sseData);
  }

  /**
   * Create an error event
   */
  static error(error: Error, id?: string): string {
    const sseData: SSEData = {
      event: 'error',
      data: JSON.stringify({
        error: error.message,
        type: error.name,
        code: (error as any).code,
      }),
    };
    if (id !== undefined) sseData.id = id;
    return SSEFormatter.format(sseData);
  }
}

export class SSEStream {
  private readonly headers: Record<string, string>;
  private readonly options: SSEOptions;

  constructor(options: SSEOptions = {}) {
    this.options = options;
    this.headers = {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control',
      ...options.headers,
    };
  }

  get retryInterval(): number | undefined {
    return this.options.retry;
  }

  getHeaders(): Record<string, string> {
    return { ...this.headers };
  }

  /**
   * Create an async generator that formats chunks as SSE
   */
  async *formatStream<T>(
    source: AsyncGenerator<T>,
    eventName?: string
  ): AsyncGenerator<string> {
    let id = 0;

    try {
      for await (const chunk of source) {
        yield SSEFormatter.chunk(chunk, eventName, String(id++));
      }
    } catch (error) {
      yield SSEFormatter.error(error as Error, String(id++));
    } finally {
      yield SSEFormatter.done(String(id++));
    }
  }

  /**
   * Keep connection alive with periodic ping
   */
  async *withKeepAlive<T>(
    source: AsyncGenerator<T>,
    intervalMs: number = 30000
  ): AsyncGenerator<T> {
    let lastActivity = Date.now();
    const keepAliveInterval = setInterval(() => {
      if (Date.now() - lastActivity > intervalMs) {
        // This would ideally send a ping, but we can't yield from setInterval
        // The actual implementation would need to be handled by the consumer
      }
    }, intervalMs);

    try {
      for await (const chunk of source) {
        lastActivity = Date.now();
        yield chunk;
      }
    } finally {
      clearInterval(keepAliveInterval);
    }
  }

  /**
   * Create a ping event to keep connection alive
   */
  static ping(): string {
    return SSEFormatter.format({
      event: 'ping',
      data: 'ping',
    });
  }
}

export class SSEParser {
  /**
   * Parse SSE formatted string into structured data
   */
  static parse(sseString: string): SSEData[] {
    const events: SSEData[] = [];
    const lines = sseString.split('\n');
    let currentEvent: Partial<SSEData> = {};
    let dataLines: string[] = [];

    for (const line of lines) {
      if (line.trim() === '') {
        // Empty line signals end of event
        if (dataLines.length > 0 || currentEvent.event || currentEvent.id) {
          const eventData: SSEData = {
            data: dataLines.join('\n'),
          };
          if (currentEvent.event !== undefined) eventData.event = currentEvent.event;
          if (currentEvent.id !== undefined) eventData.id = currentEvent.id;
          if (currentEvent.retry !== undefined) eventData.retry = currentEvent.retry;
          events.push(eventData);
        }
        currentEvent = {};
        dataLines = [];
        continue;
      }

      const colonIndex = line.indexOf(':');
      if (colonIndex === -1) continue;

      const field = line.slice(0, colonIndex).trim();
      const value = line.slice(colonIndex + 1).trim();

      switch (field) {
        case 'event':
          currentEvent.event = value;
          break;
        case 'data':
          dataLines.push(value);
          break;
        case 'id':
          currentEvent.id = value;
          break;
        case 'retry':
          currentEvent.retry = parseInt(value, 10);
          break;
      }
    }

    return events;
  }

  /**
   * Check if data represents a done event
   */
  static isDone(data: SSEData): boolean {
    return data.event === 'done' || data.data === '[DONE]';
  }

  /**
   * Check if data represents an error event
   */
  static isError(data: SSEData): boolean {
    return data.event === 'error';
  }
}