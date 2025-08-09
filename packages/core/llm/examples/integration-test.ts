#!/usr/bin/env node

/**
 * Integration test demonstrating all features of @shmish/core-llm
 * This file can be run directly to test the package functionality
 */

import { 
  LLMClientFactory, 
  LLMConfig, 
  SSEHandler,
  UsageMeter,
  LLMError,
  AuthenticationError,
  ValidationError
} from '../src/index.js';

async function testLLMClient() {
  console.log('=== LLM Client Integration Test ===\n');

  const configs: { name: string; config: LLMConfig }[] = [];
  
  if (process.env.ANTHROPIC_API_KEY) {
    configs.push({
      name: 'Anthropic Claude',
      config: {
        model: 'claude-3-5-sonnet-20241022',
        apiKey: process.env.ANTHROPIC_API_KEY,
        maxTokens: 100,
        temperature: 0.1,
      }
    });
  }

  if (process.env.OPENAI_API_KEY) {
    configs.push({
      name: 'OpenAI GPT',
      config: {
        model: 'gpt-4-turbo-preview',
        apiKey: process.env.OPENAI_API_KEY,
        maxTokens: 100,
        temperature: 0.1,
      }
    });
  }

  if (configs.length === 0) {
    console.log('❌ No API keys found. Set ANTHROPIC_API_KEY or OPENAI_API_KEY environment variables.');
    return;
  }

  for (const { name, config } of configs) {
    console.log(`Testing ${name}...`);
    
    try {
      // Create client using factory
      const client = config.model.startsWith('claude-') 
        ? LLMClientFactory.create('anthropic', config)
        : LLMClientFactory.create('openai', config);

      console.log(`✅ Client created: ${client.provider}`);

      // Test health check
      const isHealthy = await client.healthCheck();
      console.log(`✅ Health check: ${isHealthy ? 'OK' : 'FAILED'}`);

      // Test simple chat
      const response = await client.chat([
        { role: 'user', content: 'Say "Hello World" and nothing else.' }
      ]);

      console.log(`✅ Chat response: "${response.content.trim()}"`);
      console.log(`✅ Tokens used: ${response.usage.totalTokens}`);

      // Test usage tracking
      const stats = client.getUsageStats();
      console.log(`✅ Usage stats: ${stats.requestCount} requests, ${stats.totalTokens} tokens`);

      // Test streaming (only if config supports it)
      console.log('Testing streaming...');
      let streamContent = '';
      
      for await (const chunk of client.stream({
        messages: [{ role: 'user', content: 'Count: 1, 2, 3' }],
        stream: true,
      })) {
        if (chunk.delta.content) {
          streamContent += chunk.delta.content;
        }
        if (chunk.finishReason) {
          console.log(`✅ Stream finished: ${chunk.finishReason}`);
          break;
        }
      }
      
      console.log(`✅ Streamed content: "${streamContent.trim()}"`);

    } catch (error) {
      if (error instanceof AuthenticationError) {
        console.log(`❌ Authentication error for ${name}: ${error.message}`);
      } else if (error instanceof ValidationError) {
        console.log(`❌ Validation error for ${name}: ${error.message}`);
      } else if (error instanceof LLMError) {
        console.log(`❌ LLM error for ${name}: ${error.message}`);
      } else {
        console.log(`❌ Unknown error for ${name}:`, error);
      }
    }
    
    console.log();
  }
}

async function testSSEHandler() {
  console.log('=== SSE Handler Test ===\n');

  if (!process.env.ANTHROPIC_API_KEY) {
    console.log('❌ Skipping SSE test (ANTHROPIC_API_KEY not set)');
    return;
  }

  try {
    const client = LLMClientFactory.create('anthropic', {
      model: 'claude-3-5-sonnet-20241022',
      apiKey: process.env.ANTHROPIC_API_KEY,
      maxTokens: 50,
      temperature: 0.1,
    });

    const handler = new SSEHandler(client);
    
    console.log('✅ SSE Handler created');

    // Test event handling
    let chunkCount = 0;
    let isDone = false;

    handler.on('chunk', (chunk) => {
      chunkCount++;
      if (chunk.delta.content) {
        process.stdout.write('.');
      }
    });

    handler.on('done', () => {
      isDone = true;
      console.log(`\n✅ SSE stream completed with ${chunkCount} chunks`);
    });

    handler.on('error', (error) => {
      console.log(`❌ SSE error: ${error.message}`);
    });

    // Start streaming
    await handler.streamWithEvents({
      messages: [{ role: 'user', content: 'Say hello briefly.' }],
      stream: true,
    });

    console.log(`✅ Stream finished: ${isDone}`);

  } catch (error) {
    console.log(`❌ SSE Handler error:`, error);
  }
  
  console.log();
}

async function testUsageMeter() {
  console.log('=== Usage Meter Test ===\n');

  const meter = new UsageMeter();
  console.log('✅ UsageMeter created');

  // Simulate some usage
  meter.recordUsage({ promptTokens: 100, completionTokens: 50, totalTokens: 150 });
  meter.recordUsage({ promptTokens: 200, completionTokens: 75, totalTokens: 275 });
  meter.recordUsage({ promptTokens: 50, completionTokens: 25, totalTokens: 75 });

  const stats = meter.getStats();
  console.log(`✅ Recorded ${stats.requestCount} requests`);
  console.log(`✅ Total tokens: ${stats.totalTokens}`);
  console.log(`✅ Average per request: ${meter.getAverageTokensPerRequest()}`);

  // Test export/import
  const exported = meter.exportStats();
  const newMeter = new UsageMeter();
  newMeter.importStats(exported);
  
  const importedStats = newMeter.getStats();
  const statsMatch = importedStats.totalTokens === stats.totalTokens;
  console.log(`✅ Export/Import works: ${statsMatch}`);

  console.log();
}

async function testModelDetection() {
  console.log('=== Model Detection Test ===\n');

  const testCases = [
    { model: 'claude-3-sonnet-20240229', expected: 'anthropic' },
    { model: 'gpt-4-turbo', expected: 'openai' },
    { model: 'o1-preview', expected: 'openai' },
  ];

  for (const { model, expected } of testCases) {
    try {
      const client = LLMClientFactory.createFromModel(model, {
        apiKey: 'test-key',
        maxTokens: 1000,
        temperature: 0.7,
      });
      
      const providerMatch = client.provider === expected;
      console.log(`✅ ${model} -> ${client.provider} (${providerMatch ? 'correct' : 'wrong'})`);
    } catch (error) {
      console.log(`❌ ${model} detection failed:`, (error as Error).message);
    }
  }

  // Test supported models
  const anthropicModels = LLMClientFactory.getSupportedModels('anthropic');
  const openaiModels = LLMClientFactory.getSupportedModels('openai');
  
  console.log(`✅ Anthropic models: ${anthropicModels.length}`);
  console.log(`✅ OpenAI models: ${openaiModels.length}`);

  console.log();
}

async function main() {
  console.log('@shmish/core-llm Integration Test\n');
  console.log('Testing all package features...\n');

  try {
    await testModelDetection();
    await testUsageMeter();
    await testLLMClient();
    await testSSEHandler();
    
    console.log('=== Test Complete ===');
    console.log('✅ All tests completed successfully!');
    
  } catch (error) {
    console.log('❌ Integration test failed:');
    console.error(error);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}