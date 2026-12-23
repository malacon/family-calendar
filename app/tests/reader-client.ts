import { execFileSync } from 'node:child_process';
import path from 'node:path';

// Windows allows 15 seconds for the native sign-in check. Leave time for
// the WebView to receive the result even on the client's first launch.
export const signInCheck = { timeout: 18_000 };

// Substitute a command-line client at the process boundary. TEST_BUILD only
// looks in the disposable profile, even on a PC with real subscriptions.
export function install(folder: string, client: 'codex' | 'claude') {
  execFileSync(
    path.join(process.env.WINDIR!, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    [
      '/nologo',
      '/codepage:65001',
      '/out:' + path.join(folder, client + '.exe'),
      path.resolve('tests/ReaderClient.cs'),
    ],
    { windowsHide: true, stdio: 'inherit' },
  );
}

export const chatGPT = 'Logged in using ChatGPT';
export function codexResponse(recipe: string) {
  return [
    { type: 'thread.started', thread_id: 'trial' },
    {
      type: 'item.completed',
      item: { type: 'error', severity: 'warning', message: 'Model metadata unavailable' },
    },
    { type: 'turn.started' },
    {
      type: 'item.completed',
      item: { id: 'item_0', type: 'agent_message', phase: 'final_answer', text: recipe },
    },
    { type: 'turn.completed', usage: { input_tokens: 843, output_tokens: 36 } },
  ]
    .map((event) => JSON.stringify(event))
    .join('\n');
}
