import type { Page } from '@playwright/test';
import { action, button, field, top } from '../windows/fixtures.ts';

export async function simulated(p: Page, kind = 'simulate', command = '') {
  return p.evaluate(
    ({ kind, command }) => {
      const webview = (window as any).chrome.webview;
      const id = 812344;
      return new Promise<number | null>((resolve, reject) => {
        function receive({ data }: MessageEvent) {
          if (data.id !== id) return;
          webview.removeEventListener('message', receive);
          if (data.error) reject(Error(data.error));
          else resolve(data.result);
        }
        webview.addEventListener('message', receive);
        webview.postMessage({ id, action: 'testVoice', key: kind, content: command });
      });
    },
    { kind, command },
  );
}

export async function voiceSettings(p: Page) {
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Voice commands/ })
    .click();
}
export async function turnOn(p: Page, spoken = false, wake = false) {
  await voiceSettings(p);
  await field(p, 'Enable voice commands').check();
  if (spoken) await field(p, 'Read replies aloud').check();
  if (wake) await field(p, 'Listen for “Hey Calendar” until I close the app').check();
  await action(p, 'Save').click();
  await action(p, 'Close').click();
}
export async function say(p: Page, phrase: string, confirm = false) {
  await simulated(p, 'simulate', phrase);
  await button(p, confirm ? 'Answer by voice' : 'Speak').click();
}
export const reply = (p: Page) => p.getByRole('region', { name: 'Voice commands' });
