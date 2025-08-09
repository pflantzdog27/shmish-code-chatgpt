import { LLMClientFactory, LLMConfig } from '../src/index.js';

async function basicUsageExample() {
  console.log('=== Basic Usage Example ===\n');

  // Create an Anthropic client
  const config: LLMConfig = {
    model: 'claude-3-5-sonnet-20241022',
    apiKey: process.env.ANTHROPIC_API_KEY || 'your-api-key-here',
    maxTokens: 1000,
    temperature: 0.7,
  };

  const client = LLMClientFactory.create('anthropic', config);

  try {
    // Simple chat
    console.log('1. Simple Chat:');
    const response = await client.chat([
      { role: 'user', content: 'Hello! Please introduce yourself briefly.' }
    ]);

    console.log('Response:', response.content);
    console.log('Usage:', response.usage);
    console.log();

    // Chat with system message
    console.log('2. Chat with System Message:');
    const systemResponse = await client.chat([
      { role: 'system', content: 'You are a helpful coding assistant.' },
      { role: 'user', content: 'Explain what TypeScript is in one sentence.' }
    ]);

    console.log('Response:', systemResponse.content);
    console.log();

    // Usage statistics
    console.log('3. Usage Statistics:');
    const stats = client.getUsageStats();
    console.log('Total requests:', stats.requestCount);
    console.log('Total tokens:', stats.totalTokens);
    console.log('Average tokens per request:', stats.totalTokens / stats.requestCount);

  } catch (error) {
    console.error('Error:', error);
  }
}

async function providerComparisonExample() {
  console.log('\n=== Provider Comparison Example ===\n');

  const prompt = 'Explain quantum computing in exactly 50 words.';

  // Anthropic
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const anthropic = LLMClientFactory.create('anthropic', {
        model: 'claude-3-5-sonnet-20241022',
        apiKey: process.env.ANTHROPIC_API_KEY,
        maxTokens: 100,
        temperature: 0.5,
      });

      const claudeResponse = await anthropic.chat([
        { role: 'user', content: prompt }
      ]);

      console.log('Claude Response:');
      console.log(claudeResponse.content);
      console.log('Tokens:', claudeResponse.usage.totalTokens);
      console.log();
    } catch (error) {
      console.log('Claude Error:', (error as Error).message);
    }
  }

  // OpenAI
  if (process.env.OPENAI_API_KEY) {
    try {
      const openai = LLMClientFactory.create('openai', {
        model: 'gpt-4-turbo-preview',
        apiKey: process.env.OPENAI_API_KEY,
        maxTokens: 100,
        temperature: 0.5,
      });

      const gptResponse = await openai.chat([
        { role: 'user', content: prompt }
      ]);

      console.log('GPT Response:');
      console.log(gptResponse.content);
      console.log('Tokens:', gptResponse.usage.totalTokens);
      console.log();
    } catch (error) {
      console.log('GPT Error:', (error as Error).message);
    }
  }
}

async function main() {
  await basicUsageExample();
  await providerComparisonExample();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}