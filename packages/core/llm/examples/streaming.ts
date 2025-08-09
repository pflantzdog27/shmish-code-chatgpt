import { LLMClientFactory, LLMConfig, SSEHandler } from '../src/index.js';

async function basicStreamingExample() {
  console.log('=== Basic Streaming Example ===\n');

  const config: LLMConfig = {
    model: 'claude-3-5-sonnet-20241022',
    apiKey: process.env.ANTHROPIC_API_KEY || 'your-api-key-here',
    maxTokens: 500,
    temperature: 0.7,
  };

  const client = LLMClientFactory.create('anthropic', config);

  try {
    console.log('Streaming response for: "Write a haiku about coding"\n');

    const request = {
      messages: [
        { role: 'user', content: 'Write a haiku about coding' }
      ],
      model: config.model,
      stream: true,
    };

    let fullResponse = '';
    
    for await (const chunk of client.stream(request)) {
      if (chunk.delta.content) {
        process.stdout.write(chunk.delta.content);
        fullResponse += chunk.delta.content;
      }
      
      if (chunk.finishReason) {
        console.log('\n\nStream completed!');
        console.log('Finish reason:', chunk.finishReason);
        if (chunk.usage) {
          console.log('Usage:', chunk.usage);
        }
      }
    }

    console.log('\nFull response length:', fullResponse.length);

  } catch (error) {
    console.error('Streaming error:', error);
  }
}

async function sseHandlerExample() {
  console.log('\n=== SSE Handler Example ===\n');

  const config: LLMConfig = {
    model: 'gpt-4-turbo-preview',
    apiKey: process.env.OPENAI_API_KEY || 'your-api-key-here',
    maxTokens: 300,
    temperature: 0.8,
  };

  const client = LLMClientFactory.create('openai', config);
  const handler = new SSEHandler(client);

  // Set up event listeners
  handler.on('chunk', (chunk) => {
    if (chunk.delta.content) {
      process.stdout.write(chunk.delta.content);
    }
  });

  handler.on('done', () => {
    console.log('\n\nSSE stream completed!');
  });

  handler.on('error', (error) => {
    console.error('\nSSE error:', error.message);
  });

  try {
    console.log('Streaming with SSE handler: "Tell me a short joke"\n');

    await handler.streamWithEvents({
      messages: [
        { role: 'user', content: 'Tell me a short joke' }
      ],
      stream: true,
    });

  } catch (error) {
    console.error('Handler error:', error);
  }
}

async function formattedSSEExample() {
  console.log('\n=== Formatted SSE Output Example ===\n');

  const config: LLMConfig = {
    model: 'claude-3-5-sonnet-20241022',
    apiKey: process.env.ANTHROPIC_API_KEY || 'your-api-key-here',
    maxTokens: 200,
    temperature: 0.6,
  };

  const client = LLMClientFactory.create('anthropic', config);
  const handler = new SSEHandler(client);

  try {
    console.log('Raw SSE formatted output:\n');

    const request = {
      messages: [
        { role: 'user', content: 'Count from 1 to 5' }
      ],
      stream: true,
    };

    let eventCount = 0;
    for await (const sseData of handler.streamAsSSE(request)) {
      console.log(`--- Event ${++eventCount} ---`);
      console.log(sseData);
    }

  } catch (error) {
    console.error('Formatted SSE error:', error);
  }
}

async function main() {
  await basicStreamingExample();
  
  if (process.env.OPENAI_API_KEY) {
    await sseHandlerExample();
  } else {
    console.log('\n=== Skipping OpenAI examples (no API key) ===\n');
  }
  
  await formattedSSEExample();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}