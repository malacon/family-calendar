import { chromium, type Browser, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { launchNative } from '../native.ts';
import { test, expect, button, field, nav } from './fixtures.ts';

// Connect only to the replacement WebView of the throwaway Windows profile.
// Its process and debugging port may both change after a runtime failure.
async function recoveredPage(folder: string) {
  const address = path.join(folder, 'WebView', 'EBWebView', 'DevToolsActivePort');
  const deadline = Date.now() + 22000;
  let browser: Browser | undefined;
  while (Date.now() < deadline) {
    const port = (await readFile(address, 'utf8').catch(() => '')).split(/\r?\n/)[0];
    if (/^\d+$/.test(port) && !browser?.isConnected()) {
      browser = await chromium
        .connectOverCDP('http://127.0.0.1:' + port, { timeout: 1500 })
        .catch(() => undefined);
    }
    const page = browser
      ?.contexts()[0]
      ?.pages()
      .find((p) => p.url().startsWith('https://calendar.example/'));
    if (page && browser) return { page, browser };
    await delay(150);
  }
  await browser?.close().catch(() => {});
  throw new Error(
    await readFile(path.join(folder, 'startup-error.txt'), 'utf8').catch(() => 'No replacement display'),
  );
}

for (const target of ['Page', 'Browser'] as const) {
  test(
    'a stopped ' + target + ' process recovers inside the Windows app and flags an interrupted edit',
    async ({ folder }) => {
      test.setTimeout(60_000);
      const app = await launchNative(folder);
      let recovered: { page: Page; browser: Browser } | undefined;
      try {
        const p = app.page;
        await p.getByRole('checkbox', { name: /Unload dishwasher/ }).check();
        await expect(p.locator('.home-chores')).toContainText('2 of 3 done');
        await nav(p, 'Lists');
        await button(p, 'List').click();
        await field(p, 'List name').fill('Unsaved change');
        await field(p, 'Family note (optional)').fill('Draft location');
        const file = path.join(folder, 'Data', 'demo.json');
        const saved = await readFile(file, 'utf8');
        // This inspector is attached to only our isolated test application.
        const session =
          target === 'Browser'
            ? await app.browser.newBrowserCDPSession()
            : await p.context().newCDPSession(p);
        // Playwright's waitForEvent('close') rejects on the intentional renderer
        // crash before the host has disposed the old WebView. Listen for disposal.
        const closed = new Promise<void>((resolve) => p.once('close', () => resolve()));
        void session.send(target === 'Page' ? 'Page.crash' : 'Browser.crash').catch(() => {});
        await closed;
        recovered = await recoveredPage(folder);
        const next = recovered.page;
        await expect(next.getByRole('alert')).toContainText('restarted during an edit');
        await expect(next.locator('.home-chores')).toContainText('2 of 3 done');
        expect(app.child.exitCode).toBeNull();
        expect(await readFile(file, 'utf8')).toBe(saved);
        await button(next, 'Dismiss error').click();
        await next.getByRole('checkbox', { name: /Unload dishwasher/ }).uncheck();
        await expect(next.locator('.home-chores')).toContainText('1 of 3 done');
      } finally {
        if (recovered) {
          await recovered.page
            .evaluate(() =>
              (window as any).chrome.webview.postMessage({ id: 99123, action: 'testClose' }),
            )
            .catch(() => {});
          await recovered.browser.close().catch(() => {});
        }
        await app.close();
      }
    },
  );
}
