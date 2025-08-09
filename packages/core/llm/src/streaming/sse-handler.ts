import { EventEmitter } from 'eventemitter3';
import { LLMClient, StreamChunk, LLMRequest } from '../types/index.js';
import { SSEFormatter, SSEStream } from '../utils/sse.js';

export interface SSEHandlerEvents {
  chunk: (chunk: StreamChunk) => void;
  done: () => void;
  error: (error: Error) => void;
}

export class SSEHandler extends EventEmitter<SSEHandlerEvents> {
  private readonly client: LLMClient;
  private readonly sseStream: SSEStream;
  private isStreaming = false;

  constructor(client: LLMClient, sseOptions = {}) {
    super();
    this.client = client;
    this.sseStream = new SSEStream(sseOptions);
  }

  /**
   * Start streaming and format as SSE
   */
  async *streamAsSSE(request: LLMRequest): AsyncGenerator<string, void, unknown> {
    if (this.isStreaming) {
      throw new Error('Already streaming. Only one stream allowed at a time.');
    }

    this.isStreaming = true;

    try {
      const stream = this.client.stream(request);
      yield* this.sseStream.formatStream(stream, 'chunk');
    } catch (error) {
      this.emit('error', error as Error);
      yield SSEFormatter.error(error as Error);
    } finally {
      this.isStreaming = false;
      this.emit('done');
    }
  }

  /**
   * Stream with event emission
   */
  async streamWithEvents(request: LLMRequest): Promise<void> {
    if (this.isStreaming) {
      throw new Error('Already streaming. Only one stream allowed at a time.');
    }

    this.isStreaming = true;

    try {
      const stream = this.client.stream(request);

      for await (const chunk of stream) {
        this.emit('chunk', chunk);
      }

      this.emit('done');
    } catch (error) {
      this.emit('error', error as Error);
    } finally {
      this.isStreaming = false;
    }
  }

  /**
   * Get SSE headers
   */
  getSSEHeaders(): Record<string, string> {
    return this.sseStream.getHeaders();
  }

  /**
   * Check if currently streaming
   */
  get streaming(): boolean {
    return this.isStreaming;
  }

  /**
   * Stop streaming (if supported by the underlying client)
   */
  stop(): void {
    // This would need to be implemented based on the specific client capabilities
    // For now, we just mark as not streaming
    this.isStreaming = false;
  }
}

/**
 * Utility class for handling HTTP SSE responses
 */
export class SSEResponse {
  private readonly response: Response;
  private readonly reader: ReadableStreamDefaultReader<Uint8Array>;
  private readonly decoder = new TextDecoder();

  constructor(response: Response) {
    this.response = response;
    if (!response.body) {
      throw new Error('Response body is required for SSE');
    }
    this.reader = response.body.getReader();
  }

  get status(): number {
    return this.response.status;
  }

  get headers(): Headers {
    return this.response.headers;
  }

  /**
   * Parse SSE stream into chunks
   */
  async *parseStream(): AsyncGenerator<StreamChunk, void, unknown> {
    try {
      let buffer = '';

      while (true) {
        const { done, value } = await this.reader.read();
        
        if (done) break;

        buffer += this.decoder.decode(value, { stream: true });
        
        // Process complete lines
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep the last incomplete line

        for (const line of lines) {
          if (line.trim() === '') continue;

          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            
            if (data === '[DONE]') {
              return;
            }

            try {
              const chunk = JSON.parse(data) as StreamChunk;
              yield chunk;
            } catch (error) {
              console.warn('Failed to parse SSE data:', data, error);
            }
          }
        }
      }
    } finally {
      this.reader.releaseLock();
    }
  }

  /**
   * Close the stream
   */
  close(): void {
    this.reader.cancel();
  }
}

/**
 * Create an SSE endpoint handler for Express.js
 */
export function createSSEEndpoint(client: LLMClient) {
  return async (req: any, res: any) => {
    const handler = new SSEHandler(client);

    // Set SSE headers
    const headers = handler.getSSEHeaders();
    for (const [key, value] of Object.entries(headers)) {
      res.setHeader(key, value);
    }

    try {
      // Parse request body
      const request = req.body as LLMRequest;

      // Stream the response
      for await (const sseData of handler.streamAsSSE(request)) {
        res.write(sseData);
      }
    } catch (error) {
      res.write(SSEFormatter.error(error as Error));
    } finally {
      res.end();
    }
  };
}

/**
 * Create a fetch-compatible SSE client
 */
export class SSEClient {
  private readonly baseURL: string;
  private readonly headers: Record<string, string>;

  constructor(baseURL: string, headers: Record<string, string> = {}) {
    this.baseURL = baseURL;
    this.headers = headers;
  }

  /**
   * Make an SSE request and return a stream of chunks
   */
  async *stream(
    endpoint: string, 
    request: LLMRequest
  ): AsyncGenerator<StreamChunk, void, unknown> {
    const response = await fetch(`${this.baseURL}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream',
        ...this.headers,
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const sseResponse = new SSEResponse(response);
    yield* sseResponse.parseStream();
  }
}