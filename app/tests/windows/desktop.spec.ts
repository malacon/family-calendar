import { execFile } from 'node:child_process';
import { copyFile, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import path from 'node:path';
import { test, expect, button, action, top, field, nav, freeze, setting } from './fixtures.ts';
import { launchNative } from '../native.ts';

test('a new display opens full screen, and a deliberate windowed choice survives restart', async ({
  calendar,
}) => {
  const p = calendar.page;
  await expect(button(p, 'Exit full screen')).toBeVisible({ timeout: 2200 });
  expect(await p.evaluate(() => innerWidth === screen.width && innerHeight === screen.height)).toBe(
    true,
  );
  await p.keyboard.press('Escape');
  await expect(button(p, 'Full screen')).toBeVisible();
  await button(p, 'Settings').click();
  await setting(p, 'Opening view');
  const pref = field(p, 'Open in full screen');
  await expect(pref).toBeChecked();
  await pref.uncheck();
  await action(p, 'Save').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  const next = await calendar.restart();
  await expect(button(next, 'Full screen')).toBeVisible();
  await next.keyboard.press('F11');
  await expect(button(next, 'Exit full screen')).toBeVisible();
});

test('a single executable starts in an empty folder and restores its files without changing saved data', async ({
  folder,
}) => {
  const exe = path.join(folder, 'Family Calendar.exe');
  await copyFile(path.resolve('.test-build', 'Family Calendar.exe'), exe);
  expect(await readdir(folder)).toEqual(['Family Calendar.exe']);
  let instance = await launchNative(folder, true, exe);
  try {
    await instance.page.getByRole('checkbox', { name: /Unload dishwasher/ }).click();
    await expect(instance.page.locator('.home-chores')).toContainText('2 of 3 done');
    expect(instance.errors).toEqual([]);
  } finally {
    await instance.close();
  }
  const dashboard = path.join(folder, 'Runtime', 'dashboard');
  const image = path.join(dashboard, 'assets', 'lake.webp');
  const js = path.join(dashboard, 'build', 'dashboard.js');
  const profile = path.join(folder, 'Data', 'demo.json');
  const before = await Promise.all([image, js, profile].map((file) => readFile(file)));
  await rename(image, path.join(folder, 'missing.webp'));
  // Same length: detecting this requires checking the contents.
  await writeFile(js, Buffer.alloc(before[1].length, 32));
  instance = await launchNative(folder, true, exe);
  try {
    await expect(instance.page.locator('.home-chores')).toContainText('2 of 3 done');
    const after = await Promise.all([image, js, profile].map((file) => readFile(file)));
    expect(after.every((file, i) => file.equals(before[i]))).toBe(true);
    expect(instance.errors).toEqual([]);
  } finally {
    await instance.close();
  }
});

test('the Windows window remembers expanded weekly launch and full screen, Esc restores a normal window', async ({
  calendar,
}) => {
  let p = calendar.page;
  await button(p, 'Settings').click();
  await setting(p, 'Opening view');
  await field(p, 'Open the app to').selectOption('Week');
  await field(p, 'Hide the menu on opening').check();
  await field(p, 'Open in full screen').check();
  await action(p, 'Save').click();
  await setting(p, 'Awake hours');
  await expect(field(p, 'Keep the screen awake while plugged in')).not.toBeChecked();
  await action(p, 'Cancel').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  p = await calendar.restart();
  await expect(button(p, 'Show menu')).toBeVisible();
  await expect(p.locator('.week-wall')).toBeVisible();
  await expect(p.getByRole('navigation')).toHaveCount(0);
  await expect
    .poll(() => p.evaluate(() => innerWidth === screen.width && innerHeight === screen.height))
    .toBe(true);
  await p.keyboard.press('Escape');
  await expect(p.getByRole('navigation')).toBeVisible();
  await nav(p, 'Home');
  await expect(button(p, 'Exit full screen')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(button(p, 'Full screen')).toBeVisible();
  await p.keyboard.press('F11');
  await expect(button(p, 'Exit full screen')).toBeVisible();
  await button(p, 'Exit full screen').click();
  await expect(button(p, 'Full screen')).toBeVisible();
});

test('launching a second copy signals the first without losing a draft', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await nav(p, 'Lists');
  await button(p, 'List').click();
  await field(p, 'List name').fill('Existing window');
  await promisify(execFile)(path.resolve('.test-build', 'Family Calendar.exe'), [], {
    env: { ...process.env, FAMILY_CALENDAR_TEST_DATA: folder },
    timeout: 7000,
    windowsHide: true,
  });
  await expect(field(p, 'List name')).toHaveValue('Existing window');
  await action(p, 'Create list').click();
  await expect(p.getByText('Existing window').first()).toBeVisible();
});

test('display hours span midnight and release the request on battery, background and windowed use', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p, '2026-12-31T21:59:00');
  // Ask the native test host to simulate foreground and AC state. The test
  // executable has no power-management API, so this never holds the real PC.
  const power = (inFront = true, pluggedIn = true) =>
    p.evaluate(
      ({ inFront, pluggedIn }) => {
        const webview = (window as any).chrome.webview;
        const id = 900001;
        return new Promise<{ requested: boolean; held: boolean }>((resolve) => {
          function receive({ data }: MessageEvent) {
            if (data.id !== id) return;
            webview.removeEventListener('message', receive);
            resolve(data.result);
          }
          webview.addEventListener('message', receive);
          webview.postMessage({ id, action: 'testPower', inFront, pluggedIn });
        });
      },
      { inFront, pluggedIn },
    );
  const off = { requested: false, held: false };
  const on = { requested: true, held: true };
  await button(p, 'Settings').click();
  await setting(p, 'Slideshow timing');
  await field(p, 'Start photos after inactivity').selectOption('0');
  await action(p, 'Save').click();
  await setting(p, 'Awake hours');
  await field(p, 'Keep the screen awake while plugged in').check();
  await field(p, 'Limit to certain hours').check();
  await field(p, 'From').fill('22:00');
  await field(p, 'Until').fill('22:00');
  await action(p, 'Save').click();
  await expect(top(p).getByRole('alert')).toContainText('different start and end times');
  await field(p, 'Until').fill('06:00');
  await action(p, 'Save').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  await action(p, 'Close').click();
  await expect(button(p, 'Exit full screen')).toBeVisible();
  await p.clock.runFor(100);
  await expect.poll(() => power()).toEqual(off);
  await p.clock.fastForward(60_000);
  await p.clock.runFor(100);
  await expect.poll(() => power()).toEqual(on);
  expect(await power(true, false)).toEqual({ requested: true, held: false });
  expect(await power(false, true)).toEqual({ requested: true, held: false });
  expect(await power()).toEqual(on);
  await p.clock.fastForward(2 * 60 * 60_000);
  await p.clock.runFor(100);
  await expect(p.locator('h1')).toHaveText('Friday, January 1');
  expect(await power()).toEqual(on);
  await button(p, 'Exit full screen').click();
  await p.clock.runFor(100);
  await expect.poll(() => power()).toEqual(off);
  await button(p, 'Full screen').click();
  await p.clock.runFor(100);
  await expect.poll(() => power()).toEqual(on);
  await p.clock.fastForward(6 * 60 * 60_000);
  await p.clock.runFor(100);
  await expect.poll(() => power()).toEqual(off);
});

test('a cold reload with networking disabled loads only packaged resources and still saves', async ({
  calendar,
}) => {
  const p = calendar.page;
  const external = new Set<string>();
  p.on('request', (req) => {
    const url = new URL(req.url());
    if (!['calendar.example', 'pictures.calendar.example'].includes(url.hostname))
      external.add(url.href);
  });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
  await p.reload();
  await expect(p.locator('.home-heading')).toContainText('Baker family');
  await p.getByRole('checkbox', { name: /Unload dishwasher/ }).click();
  await expect(p.locator('.home-chores')).toContainText('2 of 3 done');
  for (const view of ['Calendar', 'Lists', 'Meals', 'Family', 'Photos']) {
    await nav(p, view);
    await p.evaluate(async () => {
      await Promise.all([...document.images].map((img) => img.decode()));
    });
  }
  expect([...external]).toEqual([]);
  await cdp.detach();
});
