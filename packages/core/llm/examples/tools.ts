import { LLMClientFactory, LLMConfig, Tool, Message } from '../src/index.js';

// Mock tool implementations
const tools: Tool[] = [
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Get current weather information for a location',
      parameters: {
        type: 'object',
        properties: {
          location: {
            type: 'string',
            description: 'City name (e.g., "New York", "London")',
          },
          unit: {
            type: 'string',
            enum: ['celsius', 'fahrenheit'],
            description: 'Temperature unit',
          },
        },
        required: ['location'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'calculate',
      description: 'Perform basic mathematical calculations',
      parameters: {
        type: 'object',
        properties: {
          expression: {
            type: 'string',
            description: 'Mathematical expression to evaluate (e.g., "2 + 3 * 4")',
          },
        },
        required: ['expression'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_time',
      description: 'Get current time information',
      parameters: {
        type: 'object',
        properties: {
          timezone: {
            type: 'string',
            description: 'Timezone (e.g., "UTC", "America/New_York")',
          },
        },
      },
    },
  },
];

// Tool execution functions
async function executeWeatherTool(args: any) {
  const { location, unit = 'celsius' } = args;
  // Mock weather data
  const temp = unit === 'fahrenheit' ? 72 : 22;
  return {
    location,
    temperature: temp,
    unit,
    condition: 'Partly cloudy',
    humidity: '65%',
  };
}

async function executeCalculateTool(args: any) {
  const { expression } = args;
  try {
    // Simple math evaluation (in production, use a proper math parser)
    const result = eval(expression.replace(/[^0-9+\-*/().\s]/g, ''));
    return {
      expression,
      result,
    };
  } catch (error) {
    return {
      expression,
      error: 'Invalid mathematical expression',
    };
  }
}

async function executeTimeTool(args: any) {
  const { timezone = 'UTC' } = args;
  const now = new Date();
  return {
    timezone,
    datetime: now.toISOString(),
    unix_timestamp: now.getTime(),
  };
}

async function executeToolCall(toolName: string, args: any) {
  switch (toolName) {
    case 'get_weather':
      return executeWeatherTool(args);
    case 'calculate':
      return executeCalculateTool(args);
    case 'get_time':
      return executeTimeTool(args);
    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}

async function basicToolExample() {
  console.log('=== Basic Tool Calling Example ===\n');

  const config: LLMConfig = {
    model: 'claude-3-5-sonnet-20241022',
    apiKey: process.env.ANTHROPIC_API_KEY || 'your-api-key-here',
    maxTokens: 1000,
    temperature: 0.3,
  };

  const client = LLMClientFactory.create('anthropic', config);

  try {
    console.log('User: What\'s the weather like in Tokyo and what\'s 15 * 24?\n');

    const messages: Message[] = [
      {
        role: 'user',
        content: 'What\'s the weather like in Tokyo and what\'s 15 * 24?'
      }
    ];

    const response = await client.toolCall(messages, tools);

    console.log('Assistant response:', response.content);

    if (response.toolCalls) {
      console.log('\nTool calls made:');
      for (const toolCall of response.toolCalls) {
        console.log(`- ${toolCall.function.name}`);
        const args = JSON.parse(toolCall.function.arguments);
        console.log(`  Arguments:`, args);

        // Execute the tool
        const result = await executeToolCall(toolCall.function.name, args);
        console.log(`  Result:`, result);
        
        // Add tool result to conversation
        messages.push({
          role: 'assistant',
          content: response.content,
          toolCalls: response.toolCalls,
        });
        
        messages.push({
          role: 'tool',
          content: JSON.stringify(result),
          toolCallId: toolCall.id,
        });
      }

      // Get final response with tool results
      const finalResponse = await client.chat(messages);
      console.log('\nFinal assistant response:');
      console.log(finalResponse.content);
    }

    console.log('\nUsage:', response.usage);

  } catch (error) {
    console.error('Tool calling error:', error);
  }
}

async function multiStepToolExample() {
  console.log('\n=== Multi-Step Tool Conversation ===\n');

  const config: LLMConfig = {
    model: 'gpt-4-turbo-preview',
    apiKey: process.env.OPENAI_API_KEY || 'your-api-key-here',
    maxTokens: 1500,
    temperature: 0.3,
  };

  if (!process.env.OPENAI_API_KEY) {
    console.log('Skipping OpenAI example (no API key provided)');
    return;
  }

  const client = LLMClientFactory.create('openai', config);

  try {
    let messages: Message[] = [
      {
        role: 'system',
        content: 'You are a helpful assistant that can get weather, perform calculations, and tell time.'
      },
      {
        role: 'user',
        content: 'I need to know the current time, then calculate how many minutes until 3 PM if it\'s currently 2:30 PM.'
      }
    ];

    console.log('Starting multi-step conversation...\n');

    let step = 1;
    while (step <= 3) { // Limit to prevent infinite loops
      console.log(`--- Step ${step} ---`);
      
      const response = await client.toolCall(messages, tools);
      
      if (response.content) {
        console.log('Assistant:', response.content);
      }

      if (response.toolCalls) {
        // Add assistant message with tool calls
        messages.push({
          role: 'assistant',
          content: response.content,
          toolCalls: response.toolCalls,
        });

        // Execute tools and add results
        for (const toolCall of response.toolCalls) {
          console.log(`Executing tool: ${toolCall.function.name}`);
          const args = JSON.parse(toolCall.function.arguments);
          const result = await executeToolCall(toolCall.function.name, args);
          
          messages.push({
            role: 'tool',
            content: JSON.stringify(result),
            toolCallId: toolCall.id,
          });
        }
      } else {
        // No more tool calls, conversation is complete
        break;
      }

      step++;
    }

    // Get final summary
    const finalResponse = await client.chat([
      ...messages,
      { role: 'user', content: 'Please summarize what we accomplished.' }
    ]);

    console.log('\n--- Final Summary ---');
    console.log(finalResponse.content);

  } catch (error) {
    console.error('Multi-step tool error:', error);
  }
}

async function streamingToolExample() {
  console.log('\n=== Streaming with Tools Example ===\n');

  const config: LLMConfig = {
    model: 'claude-3-5-sonnet-20241022',
    apiKey: process.env.ANTHROPIC_API_KEY || 'your-api-key-here',
    maxTokens: 800,
    temperature: 0.4,
  };

  const client = LLMClientFactory.create('anthropic', config);

  try {
    console.log('Streaming: "What time is it and what\'s the weather in Paris?"\n');

    const request = {
      messages: [
        {
          role: 'user',
          content: 'What time is it and what\'s the weather in Paris?'
        }
      ],
      tools,
      stream: true,
    };

    let toolCalls: any[] = [];
    let content = '';

    for await (const chunk of client.stream(request)) {
      if (chunk.delta.content) {
        process.stdout.write(chunk.delta.content);
        content += chunk.delta.content;
      }

      if (chunk.delta.toolCalls) {
        toolCalls.push(...chunk.delta.toolCalls);
      }

      if (chunk.finishReason === 'tool_calls') {
        console.log('\n\nTool calls detected in stream:');
        for (const toolCall of toolCalls) {
          if (toolCall.function?.name) {
            console.log(`- ${toolCall.function.name}`);
          }
        }
        break;
      }

      if (chunk.finishReason === 'stop') {
        console.log('\n\nStream completed without tool calls');
        break;
      }
    }

  } catch (error) {
    console.error('Streaming tool error:', error);
  }
}

async function main() {
  await basicToolExample();
  await multiStepToolExample();
  await streamingToolExample();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}