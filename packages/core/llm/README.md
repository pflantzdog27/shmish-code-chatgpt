# @shmish/core-llm

A comprehensive TypeScript LLM client library with multi-provider support, streaming capabilities, usage metering, and server-sent events integration.

## Features

- **Multi-Provider Support**: Anthropic Claude and OpenAI GPT with unified interface
- **Streaming Support**: Real-time response streaming with Server-Sent Events
- **Usage Metering**: Token tracking with rolling session counters
- **Type Safety**: Full TypeScript support with Zod schema validation
- **Tool Calling**: Function calling support for both providers
- **Error Handling**: Comprehensive error types with provider-specific handling
- **Extensible**: Clean architecture for easy provider additions

## Installation

```bash
npm install @shmish/core-llm
```

## Quick Start

### Basic Usage

```typescript
import { LLMClientFactory, LLMConfig } from '@shmish/core-llm';

// Create an Anthropic client
const config: LLMConfig = {
  model: 'claude-3-5-sonnet-20241022',
  apiKey: process.env.ANTHROPIC_API_KEY!,
  maxTokens: 4096,
  temperature: 0.7,
};

const client = LLMClientFactory.create('anthropic', config);

// Send a chat message
const response = await client.chat([
  { role: 'user', content: 'Hello! How are you?' }
]);

console.log(response.content);
console.log('Tokens used:', response.usage);
```

### Auto-Detection from Model Name

```typescript
import { LLMClientFactory } from '@shmish/core-llm';

// Automatically detect provider from model name
const client = LLMClientFactory.createFromModel('gpt-4-turbo', {
  apiKey: process.env.OPENAI_API_KEY!,
  maxTokens: 2000,
  temperature: 0.5,
});
```

### Streaming Responses

```typescript
const request = {
  messages: [
    { role: 'user', content: 'Tell me a story' }
  ],
  model: 'claude-3-5-sonnet-20241022',
  stream: true,
};

for await (const chunk of client.stream(request)) {
  if (chunk.delta.content) {
    process.stdout.write(chunk.delta.content);
  }
  
  if (chunk.finishReason) {
    console.log('\nUsage:', chunk.usage);
  }
}
```

### Tool Calling

```typescript
const tools = [
  {
    type: 'function' as const,
    function: {
      name: 'get_weather',
      description: 'Get current weather for a location',
      parameters: {
        type: 'object',
        properties: {
          location: {
            type: 'string',
            description: 'City name',
          },
        },
        required: ['location'],
      },
    },
  },
];

const response = await client.toolCall([
  { role: 'user', content: 'What\'s the weather in Paris?' }
], tools);

if (response.toolCalls) {
  for (const toolCall of response.toolCalls) {
    const args = JSON.parse(toolCall.function.arguments);
    console.log(`Calling ${toolCall.function.name} with:`, args);
  }
}
```

## Server-Sent Events Streaming

### HTTP Endpoint Integration

```typescript
import express from 'express';
import { createSSEEndpoint, LLMClientFactory } from '@shmish/core-llm';

const app = express();
app.use(express.json());

const client = LLMClientFactory.create('anthropic', config);

// Create SSE endpoint
app.post('/api/chat/stream', createSSEEndpoint(client));

app.listen(3000);
```

### Custom SSE Handler

```typescript
import { SSEHandler } from '@shmish/core-llm';

const handler = new SSEHandler(client);

// Stream with events
handler.on('chunk', (chunk) => {
  console.log('Received chunk:', chunk);
});

handler.on('done', () => {
  console.log('Stream completed');
});

handler.on('error', (error) => {
  console.error('Stream error:', error);
});

await handler.streamWithEvents(request);
```

### Client-Side SSE Consumption

```typescript
import { SSEClient } from '@shmish/core-llm';

const sseClient = new SSEClient('http://localhost:3000/api');

for await (const chunk of sseClient.stream('/chat/stream', request)) {
  console.log('Received:', chunk);
}
```

## Usage Metering

```typescript
// Get current usage statistics
const stats = client.getUsageStats();
console.log('Requests made:', stats.requestCount);
console.log('Total tokens:', stats.totalTokens);
console.log('Average tokens per request:', stats.totalTokens / stats.requestCount);

// Reset usage statistics
client.resetUsageStats();

// Access usage meter directly
import { UsageMeter } from '@shmish/core-llm';

const meter = new UsageMeter();
meter.recordUsage({
  promptTokens: 100,
  completionTokens: 50,
  totalTokens: 150,
});

console.log('Tokens per minute:', meter.getTokensPerMinute());
console.log('Session duration:', meter.getSessionDuration());

// Export/import usage data
const exported = meter.exportStats();
const newMeter = new UsageMeter();
newMeter.importStats(exported);
```

## Configuration

### LLM Config Options

```typescript
interface LLMConfig {
  model: string;           // Model name (e.g., 'gpt-4', 'claude-3-sonnet')
  apiKey: string;          // API key for the provider
  baseURL?: string;        // Custom API endpoint (optional)
  maxTokens?: number;      // Maximum tokens in response (default: 4096)
  temperature?: number;    // Sampling temperature 0-2 (default: 0.7)
}
```

### Supported Models

**Anthropic:**
- `claude-3-5-sonnet-20241022`
- `claude-3-5-haiku-20241022`  
- `claude-3-opus-20240229`
- `claude-3-sonnet-20240229`
- `claude-3-haiku-20240307`

**OpenAI:**
- `gpt-4-turbo-preview`
- `gpt-4-turbo`
- `gpt-4`
- `gpt-3.5-turbo`
- `o1-preview`
- `o1-mini`

## Error Handling

```typescript
import { 
  LLMError, 
  AuthenticationError, 
  RateLimitError, 
  ValidationError 
} from '@shmish/core-llm';

try {
  const response = await client.chat(messages);
} catch (error) {
  if (error instanceof AuthenticationError) {
    console.error('Invalid API key');
  } else if (error instanceof RateLimitError) {
    console.error('Rate limit exceeded');
  } else if (error instanceof ValidationError) {
    console.error('Invalid request:', error.message);
  } else if (error instanceof LLMError) {
    console.error(`LLM Error [${error.code}]:`, error.message);
  } else {
    console.error('Unknown error:', error);
  }
}
```

## Advanced Examples

### Custom SSE Formatting

```typescript
import { SSEFormatter, SSEStream } from '@shmish/core-llm';

const stream = new SSEStream({
  headers: { 'X-Custom-Header': 'value' },
});

async function* customStream() {
  yield { message: 'Starting...' };
  yield { message: 'Processing...' };
  yield { message: 'Complete!' };
}

for await (const formatted of stream.formatStream(customStream(), 'progress')) {
  console.log(formatted);
}
```

### Health Checks

```typescript
const isHealthy = await client.healthCheck();
if (!isHealthy) {
  console.error('LLM client is not responding');
}
```

### Batch Processing

```typescript
const conversations = [
  [{ role: 'user', content: 'Hello' }],
  [{ role: 'user', content: 'How are you?' }],
  [{ role: 'user', content: 'Tell me a joke' }],
];

const responses = await Promise.all(
  conversations.map(messages => client.chat(messages))
);

const totalUsage = responses.reduce(
  (total, response) => ({
    promptTokens: total.promptTokens + response.usage.promptTokens,
    completionTokens: total.completionTokens + response.usage.completionTokens,
    totalTokens: total.totalTokens + response.usage.totalTokens,
  }),
  { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
);

console.log('Total usage across all requests:', totalUsage);
```

## Testing

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run specific test file
npm test -- usage-meter.test.ts
```

## API Reference

### LLMClient Interface

```typescript
interface LLMClient {
  readonly provider: ProviderType;
  readonly config: LLMConfig;

  complete(request: LLMRequest): Promise<LLMResponse>;
  chat(messages: Message[], options?: Partial<LLMRequest>): Promise<LLMResponse>;
  toolCall(messages: Message[], tools: Tool[], options?: Partial<LLMRequest>): Promise<LLMResponse>;
  stream(request: LLMRequest): AsyncGenerator<StreamChunk>;
  
  getUsageStats(): UsageStats;
  resetUsageStats(): void;
  healthCheck(): Promise<boolean>;
}
```

### Core Types

See the [type definitions](./src/types/index.ts) for complete TypeScript interfaces.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Add tests for new functionality
4. Ensure all tests pass: `npm test`
5. Submit a pull request

## License

MIT License - see [LICENSE](./LICENSE) for details.

## Support

For issues and questions:
- Open an issue on GitHub
- Check the [examples](./examples) directory
- Review the test files for usage patterns