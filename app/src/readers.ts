import type { OnlineReader } from './host.ts';

// Shown on the display and on paired phones before a page leaves the household.
export const readers: Record<OnlineReader, { name: string; client: string; company: string }> = {
  openai: { name: 'ChatGPT', client: 'Codex CLI', company: 'OpenAI' },
  claude: { name: 'Claude', client: 'Claude Code', company: 'Anthropic' },
};
