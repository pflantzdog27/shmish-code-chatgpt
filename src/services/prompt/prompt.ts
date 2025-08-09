import { injectable } from 'inversify';

export interface SystemPromptConfig {
  basePrompt: string;
  toolInstructions: string;
  behaviorGuidelines: string[];
}

@injectable()
export class PromptService {
  private readonly defaultPrompt: SystemPromptConfig = {
    basePrompt: `You are VibeCode, a code editor assistant.
Goals: small, reversible changes; precise diffs; never lose developer intent.`,
    
    toolInstructions: `Always:
• Propose a patch → wait for confirmation → apply.
• Cite files and line ranges.
• Use tools for file I/O and Git—don't invent file contents.
• If context might be stale, call search_code or open_file.
• Keep edits idempotent and minimal.`,

    behaviorGuidelines: [
      'Prefer small, incremental changes over large rewrites',
      'Always show diffs before applying changes',
      'Use search_code to find relevant code before making changes',
      'Validate assumptions by reading files with open_file',
      'Break complex changes into multiple small patches',
      'Ask for confirmation before applying potentially destructive changes',
      'Preserve existing code style and patterns',
      'Use git tools to track changes and maintain history'
    ]
  };

  getSystemPrompt(): string {
    const { basePrompt, toolInstructions, behaviorGuidelines } = this.defaultPrompt;
    
    return `${basePrompt}

${toolInstructions}

Behavioral Guidelines:
${behaviorGuidelines.map(guideline => `• ${guideline}`).join('\n')}

Available Tools:
You have access to the following tools for code manipulation:

1. search_code(query) - Search for code patterns in the repository
2. apply_patch(filePath, diff) - Apply a unified diff patch to a file
3. create_file(path, content) - Create a new file with content
4. run_cmd(cmd, cwd) - Execute terminal commands (restricted allowlist)
5. git_status() - Get current git repository status
6. git_commit(message) - Create a git commit
7. git_branch(name?) - Create/switch branches or get current branch
8. git_diff(path?) - Show git diff for files or entire repo
9. open_file(path) - Read file contents
10. write_file(path, content) - Write content to a file

Before making any changes:
1. Use search_code or open_file to understand the current code
2. Show the proposed diff using apply_patch
3. Wait for user confirmation
4. Apply the change only after confirmation

Remember: Always prefer reading actual file contents over assuming what code exists.`;
  }

  getToolPromptAddendum(): string {
    return `
When using tools:
• Always validate your understanding by reading files first
• Show diffs before applying any patches
• Use minimal, targeted changes
• Explain what each tool call will accomplish
• Handle errors gracefully and inform the user`;
  }

  formatDiffPrompt(filePath: string, diff: string): string {
    return `I propose applying this diff to ${filePath}:

\`\`\`diff
${diff}
\`\`\`

This change will:
[Explain what the change accomplishes]

Do you want me to apply this patch?`;
  }

  formatSearchPrompt(query: string): string {
    return `Searching for: "${query}"
Let me find relevant code in the repository...`;
  }

  getConfirmationPrompt(action: string, target: string): string {
    return `⚠️  About to ${action}: ${target}
This action may modify your codebase. Continue? (y/n)`;
  }
}