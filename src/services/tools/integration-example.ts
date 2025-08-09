import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IChatService } from '../chat/interfaces.js';
import { ToolResolver, LLMToolCall } from './resolver.js';
import { PromptService } from '../prompt/prompt.js';

/**
 * Example integration showing how to use the tool registry with LLM providers
 */
@injectable()
export class VibeCodeAssistant {
  constructor(
    @inject(TYPES.ChatService) private chatService: IChatService,
    @inject(TYPES.ToolResolver) private toolResolver: ToolResolver,
    @inject(TYPES.PromptService) private promptService: PromptService
  ) {}

  async processUserMessage(message: string): Promise<{
    response: string;
    toolCalls?: LLMToolCall[];
    toolResults?: Record<string, string>;
  }> {
    // Note: Current ChatService interface doesn't support tools directly
    // This would need to be enhanced to support tool calling
    const llmResponse = await this.chatService.sendMessage(message);

    // Process tool calls if any
    if (llmResponse.toolCalls && llmResponse.toolCalls.length > 0) {
      const toolResults = await this.toolResolver.resolveToolCalls(llmResponse.toolCalls);
      
      // Format results for display
      const formattedResults: Record<string, string> = {};
      for (let i = 0; i < llmResponse.toolCalls.length; i++) {
        const toolCall = llmResponse.toolCalls[i];
        const result = toolResults.responses[i];
        formattedResults[toolCall.id] = this.toolResolver.formatToolResponse(
          JSON.parse(result.content),
          toolCall.function.name
        );
      }

      return {
        response: llmResponse.content,
        toolCalls: llmResponse.toolCalls,
        toolResults: formattedResults
      };
    }

    return {
      response: llmResponse.content
    };
  }

  async searchAndPatch(query: string, patchDescription: string): Promise<string> {
    // Example workflow: search for code, then propose a patch
    
    // 1. Search for relevant code
    const searchCall: LLMToolCall = {
      id: 'search_1',
      type: 'function',
      function: {
        name: 'search_code',
        arguments: JSON.stringify({ query })
      }
    };

    const searchResult = await this.toolResolver.resolveToolCalls([searchCall]);
    const searchData = JSON.parse(searchResult.responses[0].content);

    if (!searchData || searchData.length === 0) {
      return 'No relevant code found for the query.';
    }

    // 2. Read the first matching file to understand context
    const firstMatch = searchData[0];
    const fileCall: LLMToolCall = {
      id: 'open_1',
      type: 'function',
      function: {
        name: 'open_file',
        arguments: JSON.stringify({ path: firstMatch.filePath })
      }
    };

    await this.toolResolver.resolveToolCalls([fileCall]);
    // File content loaded for context

    // 3. Show the diff proposal prompt
    const diffPrompt = this.promptService.formatDiffPrompt(
      firstMatch.filePath,
      `// Example diff based on: ${patchDescription}`
    );

    return `Found code in ${firstMatch.filePath}:${firstMatch.line}

${diffPrompt}

File context loaded. Ready to create precise patch.`;
  }

  getSystemPromptForProvider(): string {
    return this.promptService.getSystemPrompt();
  }
}