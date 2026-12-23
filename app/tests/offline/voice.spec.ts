import { access, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, nav, button, household, freeze } from '../windows/fixtures.ts';
import { reply, turnOn, simulated } from '../voice/actions.ts';
import { addDays, fmt } from '../../src/domain/dates.ts';

test.beforeEach(async ({ folder }) => {
  for (const f of ['whisper-cli.exe', 'ggml-base.en.bin']) {
    await access('.cache/offline-tools/whisper-v1.9.2/' + f).catch(() => {
      throw Error('Prepare the Voice pack with scripts/setup-offline.ps1 -Pack Voice -TestTools first.');
    });
  }
  await writeFile(path.join(folder, 'use-test-packs'), '');
});

async function play(p: Page, clip: string, confirm = false) {
  await simulated(p, 'sample', clip);
  await button(p, confirm ? 'Answer by voice' : 'Speak').click();
}

test('prerecorded commands use native Whisper for dates, meals and chores, and reject silence and unrelated speech', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p, '2027-12-31T13:20:00');
  await expect(button(p, 'Speak')).toHaveCount(0);
  await turnOn(p);
  const outbound: string[] = [];
  await p.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname.endsWith('calendar.example')) return route.continue();
    outbound.push(url.hostname);
    return route.abort();
  });
  await play(p, 'tomorrow');
  await expect(p.getByRole('region', { name: 'Selected day' })).toContainText(
    fmt(addDays('2027-12-31', 1)),
  );
  await play(p, 'week');
  await expect(button(p, 'Week')).toHaveAttribute('aria-pressed', 'true');
  await play(p, 'dinner');
  await expect(reply(p)).toContainText(/No dinner planned|6:30/);
  await play(p, 'chores');
  await expect(reply(p)).toContainText(/Practice piano/);
  for (const name of ['quiet', 'other']) {
    await play(p, name);
    await expect(reply(p)).toContainText('didn’t catch a command');
    await expect(button(p, 'Confirm')).toHaveCount(0);
    await button(p, 'Dismiss voice reply').click();
  }
  expect(outbound).toEqual([]);
});

test('two real milk commands, spoken cancel and yes persist one confirmed item on a fresh household', async ({
  calendar,
}) => {
  const p = calendar.page;
  await household(p);
  await turnOn(p);
  await play(p, 'put');
  await expect(reply(p)).toContainText(/Add Milk to Groceries/);
  await play(p, 'cancel', true);
  await expect(reply(p)).toContainText('Canceled');
  await nav(p, 'Lists');
  await expect(p.getByRole('checkbox', { name: /Milk/ })).toHaveCount(0);
  await play(p, 'add');
  await expect(reply(p)).toContainText(/Add Milk to Groceries/);
  await play(p, 'yes', true);
  await expect(reply(p)).toContainText('Added Milk');
  const next = await calendar.restart();
  await nav(next, 'Lists');
  await expect(next.getByRole('checkbox', { name: /Milk/ })).toHaveCount(1);
});
test('the Windows wake grammar can start a real Whisper command and synthesize a response to memory', async ({
  calendar,
}) => {
  const p = calendar.page;
  await p.context().setOffline(true);
  await simulated(p, 'sample', 'add');
  await turnOn(p, true, true);
  await expect(reply(p)).toContainText(/Add Milk|already on Groceries/, { timeout: 20000 });
  await expect(reply(p).locator('strong')).toHaveText('Demo · Microphone off', { timeout: 15000 });
  await expect(reply(p)).not.toContainText('replies are unavailable');
  await button(p, 'Turn voice off').click();
  await expect(button(p, 'Stop wake listening')).toHaveCount(0);
  await expect(button(p, 'Speak')).toHaveCount(0);
});

test('a pre-recorded command can finish a chore by name and a second request keeps it done', async ({
  calendar,
}) => {
  const p = calendar.page;
  await household(p);
  await nav(p, 'Family');
  await button(p, 'Chore').click();
  const dialog = p.locator('dialog[open]').last();
  await dialog.getByLabel('Chore', { exact: true }).fill('Feed the fish');
  await dialog.getByRole('button', { name: 'Add chore' }).click();
  await nav(p, 'Home');
  await turnOn(p);
  await play(p, 'finish');
  await expect(reply(p)).toContainText(/complete for Alex/);
  await button(p, 'Confirm').click();
  await expect(p.getByRole('checkbox', { name: /Feed the fish/ })).toBeChecked();
  await play(p, 'finish');
  await expect(reply(p)).toContainText('already complete');
  await nav(p, 'Family');
  await expect(p.getByRole('checkbox', { name: /Feed the fish/ })).toBeChecked();
});
type Stats = {
  clock: number;
  cpu: number;
  ram: number;
  cores: number;
  checks: number;
  endpoints: number;
  peak: number;
  hostSockets: number;
  running: boolean;
};
async function measure(p: Page, start = false): Promise<Stats> {
  return p.evaluate((start) => {
    const api = (window as any).chrome.webview;
    const id = 723921;
    return new Promise<Stats>((resolve, reject) => {
      function response({ data }: MessageEvent) {
        if (data.id !== id) return;
        api.removeEventListener('message', response);
        if (data.error) reject(Error(data.error));
        else resolve(data.result);
      }
      api.addEventListener('message', response);
      api.postMessage({ action: 'testVoiceStats', id, value: start });
    });
  }, start);
}

test('a real command stays local, leaves the app responsive and uses a bounded worker', async ({
  calendar,
}, info) => {
  const p = calendar.page;
  const idle = async () => {
    const before = await measure(p);
    await new Promise((resolve) => setTimeout(resolve, 6000));
    const after = await measure(p);
    return {
      cpuPercent:
        Math.round(((after.cpu - before.cpu) * 10000) / (after.clock - before.clock) / after.cores) /
        100,
      elapsed: after.clock - before.clock,
      hostMiB: Math.round(after.ram / 1048576),
      sockets: after.hostSockets,
    };
  };
  const baseline = await idle();
  await turnOn(p);
  const tap = await idle();
  await measure(p, true);
  await play(p, 'add');
  await expect(reply(p)).toContainText('Checking the command');
  const began = performance.now();
  await nav(p, 'Meals');
  await expect(button(p, 'Cookbooks')).toBeVisible();
  const interruptedMs = Math.round(performance.now() - began);
  await expect(reply(p)).toHaveCount(0);
  await nav(p, 'Home');
  await play(p, 'dinner');
  await expect(reply(p)).toContainText(/No dinner planned|6:30/, { timeout: 20000 });
  const end = await measure(p);
  expect(end.checks).toBeGreaterThan(0);
  expect(end.endpoints).toBe(0);
  expect(end.hostSockets).toBe(0);
  expect(end.running).toBe(false);
  await button(p, 'Turn voice off').click();
  await simulated(p, 'silence');
  await turnOn(p, false, true);
  await expect(button(p, 'Stop wake listening')).toBeVisible();
  const wake = await idle();
  await expect(button(p, 'Stop wake listening')).toBeVisible();
  await button(p, 'Stop wake listening').click();
  await expect.poll(async () => (await measure(p)).running).toBe(false);
  const stats = {
    baseline,
    tap,
    wake,
    interruptedMs,
    checks: end.checks,
    peakMiB: Math.round(end.peak / 1048576),
    endpoints: end.endpoints,
  };
  console.log(JSON.stringify(stats));
  await info.attach('voice-metrics', {
    body: JSON.stringify(stats, null, 2),
    contentType: 'application/json',
  });
});

test('a paced recording can be stopped before the voice gate closes, without a late proposal', async ({
  calendar,
}) => {
  const p = calendar.page;
  await p.context().setOffline(true);
  await turnOn(p);
  await measure(p, true);
  await simulated(p, 'paced', 'add');
  await button(p, 'Speak').click();
  await expect(reply(p)).toContainText('Listening');
  await expect
    .poll(async () => (await measure(p)).checks, { timeout: 1600, intervals: [50, 120, 200] })
    .toBeGreaterThan(0);
  await expect(reply(p)).toContainText('Listening');
  await button(p, 'Stop voice').click();
  await expect.poll(async () => (await measure(p)).running).toBe(false);
  await play(p, 'dinner');
  await expect(reply(p)).toContainText(/No dinner planned|6:30/);
  await expect(button(p, 'Confirm')).toHaveCount(0);
  const end = await measure(p);
  expect(end.endpoints).toBe(0);
});

test('paced speech reaches a visible dinner answer, chore answer and grocery reply with browser networking off', async ({
  calendar,
}, info) => {
  const p = calendar.page;
  await p.context().setOffline(true);
  await turnOn(p);
  const timings: { pass: number; clip: string; frameMs: number; endToReplyMs: number }[] = [];
  for (let pass = 1; pass <= 3; pass++) {
    for (const [clip, answer] of [
      ['dinner', /dinner|6:30/i],
      ['chores', /Practice piano/],
      ['add', /Add Milk|already on Groceries/],
    ] as const) {
      const throughSpeech = await simulated(p, 'paced', clip);
      expect(throughSpeech).toBeGreaterThan(0);
      await expect(reply(p)).toHaveCount(0);
      const speak = button(p, 'Speak');
      // Measure with the WebView's own monotonic clock. Stop on the frame
      // after a reply is laid out. A Playwright assertion alone would time
      // the driver's polling interval instead of the household's wait.
      await speak.evaluate((element) => {
        element.addEventListener(
          'click',
          () => {
            const mark = 'voice-to-reply';
            performance.clearMeasures(mark);
            const start = performance.now();
            const frame = () => {
              const answer = document.querySelector(
                '[aria-label="Voice commands"] p[aria-live="polite"]',
              );
              if (answer?.textContent && answer.getClientRects().length) {
                requestAnimationFrame(() => performance.measure(mark, { start }));
              } else if (performance.now() - start < 27000) requestAnimationFrame(frame);
            };
            requestAnimationFrame(frame);
          },
          { capture: true, once: true },
        );
      });
      await speak.click();
      await expect(reply(p)).toContainText(answer);
      await p.waitForFunction(() => performance.getEntriesByName('voice-to-reply').length === 1);
      const frameMs = await p.evaluate(() =>
        Math.round(performance.getEntriesByName('voice-to-reply')[0].duration),
      );
      expect(frameMs).toBeGreaterThan(0);
      const endToReplyMs = frameMs - throughSpeech!;
      expect(endToReplyMs).toBeGreaterThanOrEqual(590);
      timings.push({ pass, clip, frameMs, endToReplyMs });
      await button(p, 'Dismiss voice reply').click();
    }
  }
  await nav(p, 'Lists');
  await expect(p.getByRole('checkbox', { name: /Milk/ })).toHaveCount(1);
  // The recorded duration includes the same silence threshold as live input.
  // Remove only the interval through the last voiced frame from the estimate.
  console.log('Visible replies, ms', JSON.stringify(timings));
  await info.attach('visible-replies', {
    body: JSON.stringify(timings, null, 2),
    contentType: 'application/json',
  });
});
