import { injectable, inject } from 'inversify';
import { TYPES } from '../../core/types.js';
import { IToolsService, ToolCallRequest, ToolCallResult } from './interfaces.js';
import { toolSchemas, ToolName } from './schema.js';

export interface LLMToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface LLMToolResponse {
  tool_call_id: string;
  role: 'tool';
  content: string;
}

export interface ResolverResult {
  success: boolean;
  responses: LLMToolResponse[];
  errors: string[];
}

@injectable()
export class ToolResolver {
  constructor(
    @inject(TYPES.ToolsService) private toolsService: IToolsService
  ) {}

  getAvailableTools(): Array<{ type: 'function'; function: any }> {
    return Object.values(toolSchemas).map(schema => ({
      type: 'function' as const,
      function: {
        name: schema.name,
        description: schema.description,
        parameters: schema.parameters
      }
    }));
  }

  async resolveToolCalls(toolCalls: LLMToolCall[]): Promise<ResolverResult> {
    const responses: LLMToolResponse[] = [];
    const errors: string[] = [];

    for (const toolCall of toolCalls) {
      try {
        const result = await this.resolveToolCall(toolCall);
        responses.push({
          tool_call_id: toolCall.id,
          role: 'tool',
          content: JSON.stringify(result.data || { error: result.error })
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        errors.push(`Tool ${toolCall.function.name}: ${errorMessage}`);
        responses.push({
          tool_call_id: toolCall.id,
          role: 'tool',
          content: JSON.stringify({ error: errorMessage })
        });
      }
    }

    return {
      success: errors.length === 0,
      responses,
      errors
    };
  }

  private async resolveToolCall(toolCall: LLMToolCall): Promise<ToolCallResult> {
    const { function: { name, arguments: argsString } } = toolCall;

    if (!(name in toolSchemas)) {
      throw new Error(`Unknown tool: ${name}`);
    }

    let parameters: Record<string, any>;
    try {
      parameters = JSON.parse(argsString);
    } catch (error) {
      throw new Error(`Invalid JSON arguments: ${error}`);
    }

    const request: ToolCallRequest = {
      toolName: name as ToolName,
      parameters
    };

    return await this.toolsService.executeTool(request);
  }

  formatToolResponse(result: ToolCallResult, toolName: string): string {
    if (!result.success) {
      return `Error: ${result.error}`;
    }

    switch (toolName) {
      case 'search_code':
        const searchResults = result.data as Array<any>;
        return searchResults.map(r => `${r.filePath}:${r.line} - ${r.snippet}`).join('\n');
      
      case 'apply_patch':
        const patchResult = result.data as any;
        return patchResult.success ? 'Patch applied successfully' : `Patch failed: ${patchResult.error}`;
      
      case 'git_status':
        const status = result.data as any;
        return `Branch: ${status.branch}\nStaged: ${status.staged.join(', ')}\nModified: ${status.unstaged.join(', ')}\nUntracked: ${status.untracked.join(', ')}`;
      
      case 'run_cmd':
        const cmdResult = result.data as any;
        return `Exit code: ${cmdResult.exitCode}\nStdout: ${cmdResult.stdout}\nStderr: ${cmdResult.stderr}`;
      
      default:
        return JSON.stringify(result.data, null, 2);
    }
  }
}