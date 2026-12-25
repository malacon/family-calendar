import { chromium, type Browser, type Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const exe = path.resolve('.test-build', 'Family Calendar.exe');

export async function testFolder() {
  return mkdtemp(path.join(tmpdir(), 'family-calendar-qa-'));
}

export async function clearTestFolder(folder: string) {
  const target = path.resolve(folder);
  if (
    path.dirname(target) !== path.resolve(tmpdir()) ||
    !/^family-calendar-qa-[a-z0-9]{6}$/i.test(path.basename(target))
  ) {
    throw Error('Unexpected test folder');
  }
  await rm(target, { force: true, recursive: true, maxRetries: 8, retryDelay: 250 });
}

// Only the TEST_BUILD executable uses this profile and test-only file dialogs.
// Start WebView2 offscreen and connect to the fresh profile's ephemeral CDP port.
export async function launchNative(
  folder: string,
  touch = true,
  binary = exe,
  allowThrottling = false,
  args: string[] = [],
) {
  const activePort = path.join(folder, 'WebView', 'EBWebView', 'DevToolsActivePort');
  await rm(activePort, { force: true });
  const child = spawn(binary, args, {
    env: {
      ...process.env,
      FAMILY_CALENDAR_TEST_DATA: folder,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        '--remote-debugging-port=0' +
        (allowThrottling
          ? ''
          : ' --disable-background-timer-throttling --disable-renderer-backgrounding'),
    },
    windowsHide: true,
    stdio: 'ignore',
  });
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
  let browser: Browser | undefined;
  let page: Page | undefined;
  const errors: string[] = [];
  const close = async () => {
    if (page && !page.isClosed()) {
      await page
        .evaluate(() => {
          const api = (window as any).chrome?.webview;
          api?.postMessage({ id: 999999, action: 'testClose' });
        })
        .catch(() => {});
    }
    if (browser) await browser.close().catch(() => {});
    await Promise.race([exited, delay(3500, undefined, { ref: false })]);
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await exited;
    }
  };
  try {
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline && !page && child.exitCode === null) {
      if (!browser) {
        const address = await readFile(activePort, 'utf8').catch(() => '');
        const port = address.split(/\r?\n/)[0];
        if (port && /^\d+$/.test(port)) {
          browser = await chromium
            .connectOverCDP('http://127.0.0.1:' + port, { timeout: 3000 })
            .catch(() => undefined);
        }
      }
      page = browser
        ?.contexts()[0]
        ?.pages()
        .find((p) => p.url().startsWith('https://calendar.example/'));
      if (!page) await delay(75);
    }
    if (!page || !browser) {
      const detail = await readFile(path.join(folder, 'startup-error.txt'), 'utf8').catch(() => '');
      throw Error(
        detail || 'Could not connect to the isolated Windows build. Run the test build first.',
      );
    }
    page.setDefaultTimeout(6500);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    if (touch) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 10 });
    }
    return { child, folder, page, browser, errors, close };
  } catch (error) {
    await close();
    throw error;
  }
}
