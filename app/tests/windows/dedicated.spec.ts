import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { launchNative } from '../native.ts';
import { client, test as googleTest } from '../google.ts';
import { test, expect, action, button, field, household, section, setting, top } from './fixtures.ts';

const exe = path.resolve('.test-build', 'Family Calendar.exe');
// The test program keeps these values in a file. It has no code to change Windows itself.
const windows = async (folder: string) =>
  JSON.parse(await readFile(path.join(folder, 'test-windows.json'), 'utf8'));
const run = (folder: string, ...args: string[]) =>
  new Promise<number>((resolve) => {
    execFile(
      exe,
      args,
      { env: { ...process.env, FAMILY_CALENDAR_TEST_DATA: folder }, timeout: 40_000 },
      (error) => resolve(error ? Number(error.code ?? -1) : 0),
    );
  });

test('a dedicated display changes Windows once and puts the original settings back', async ({
  folder,
}) => {
  expect(await run(folder, '--dedicated', 'on')).toBe(0);
  expect(await run(folder, '--dedicated', 'on')).toBe(0);
  expect(await windows(folder)).toMatchObject({
    sleep: 0,
    hibernate: 0,
    powerButton: 0,
    lid: 0,
    launch: `"${exe}"`,
  });
  // The owner picks another value later. Returning to normal leaves it alone.
  await writeFile(
    path.join(folder, 'test-windows.json'),
    JSON.stringify({ ...(await windows(folder)), hibernate: 600, powerButton: 3 }),
  );
  const restored = { sleep: 1800, hibernate: 600, powerButton: 3, lid: 1, launch: null };
  expect(await run(folder, '--dedicated', 'off')).toBe(0);
  expect(await windows(folder)).toMatchObject(restored);
  expect(await run(folder, '--dedicated', 'off')).toBe(0);
  expect(await windows(folder)).toMatchObject(restored);
});

test('a dedicated display leaves alone settings it has no original value for', async ({ folder }) => {
  const scheme = '381b4222-f694-41f0-9685-ff5bb260df2e';
  const save = (name: string, value: object) =>
    writeFile(path.join(folder, name), JSON.stringify({ scheme, ...value }));
  // Version 0.6.0 recorded only the timers. Its display keeps working after an update.
  await save('dedicated-display.json', { sleep: 1800, hibernate: 10800 });
  await save('test-windows.json', {
    sleep: 0,
    hibernate: 0,
    powerButton: 1,
    lid: 1,
    launch: `"${exe}"`,
  });
  expect(await run(folder, '--dedicated', 'on')).toBe(0);
  expect(await windows(folder)).toMatchObject({ sleep: 0, powerButton: 1, lid: 1 });
  expect(await run(folder, '--dedicated', 'off')).toBe(0);
  expect(await windows(folder)).toMatchObject({ sleep: 1800, hibernate: 10800, powerButton: 1, lid: 1 });
  // This PC has no lid setting at all.
  await save('test-windows.json', { sleep: 900, hibernate: 0, powerButton: 1 });
  expect(await run(folder, '--dedicated', 'on')).toBe(0);
  expect(await windows(folder)).toMatchObject({ sleep: 0, powerButton: 0, lid: null });
  expect(await run(folder, '--dedicated', 'off')).toBe(0);
  expect(await windows(folder)).toMatchObject({ sleep: 900, powerButton: 1, lid: null });
});

test('Settings turns the dedicated display on with awake hours, then returns the PC to normal', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p);
  await button(p, 'Settings').click();
  await setting(p, 'Dedicated display');
  // Windows opens its own page for this. The dialog stays here.
  await action(p, 'Set active hours in Windows').click();
  await action(p, 'Make this PC a family calendar').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  await expect(top(p).getByRole('button', { name: /^Dedicated display/ })).toContainText('On');
  await section(p, 'Display').click();
  await expect(top(p).getByRole('button', { name: /^Awake hours/ })).toContainText('7:00 AM – 9:00 PM');
  expect(await windows(folder)).toMatchObject({ sleep: 0, hibernate: 0, powerButton: 0, lid: 0 });
  p = await calendar.restart();
  await button(p, 'Settings').click();
  await setting(p, 'Dedicated display');
  await action(p, 'Return this PC to normal').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  expect(await windows(folder)).toMatchObject({
    sleep: 1800,
    hibernate: 10800,
    powerButton: 1,
    lid: 1,
    launch: null,
  });
});

test('a dedicated display reopens after a crash and stays closed after a normal close', async ({
  folder,
}) => {
  expect(await run(folder, '--dedicated', 'on')).toBe(0);
  const first = await launchNative(folder);
  const portFile = path.join(folder, 'WebView', 'EBWebView', 'DevToolsActivePort');
  const before = await readFile(portFile, 'utf8');
  const exited = once(first.child, 'exit');
  first.child.kill();
  await exited;
  await first.close();
  await expect
    .poll(() => readFile(portFile, 'utf8').catch(() => before), { timeout: 25_000 })
    .not.toBe(before);
  const port = (await readFile(portFile, 'utf8')).split(/\r?\n/)[0];
  const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
  const page = browser.contexts()[0].pages()[0];
  await page.getByRole('navigation').waitFor();
  const open = () =>
    fetch('http://127.0.0.1:' + port + '/json/version').then(
      () => true,
      () => false,
    );
  const after = await readFile(portFile, 'utf8');
  await page
    .evaluate(() => (window as any).chrome.webview.postMessage({ id: 999999, action: 'testClose' }))
    .catch(() => {});
  await expect.poll(open, { timeout: 15_000 }).toBe(false);
  await browser.close().catch(() => {});
  // Long enough for the guard to have started another window by mistake.
  await new Promise((resolve) => setTimeout(resolve, 4000));
  expect(await readFile(portFile, 'utf8').catch(() => after)).toBe(after);
});

test('setup closes only the copy it is about to replace', async ({ folder }) => {
  // Use a separate copy so this never reaches another test's window.
  const installed = path.join(folder, 'Installed');
  const copy = path.join(installed, 'Family Calendar.exe');
  await mkdir(installed);
  await copyFile(exe, copy);
  const app = await launchNative(folder, true, copy);
  try {
    expect(await run(folder, '--close', path.join(folder, 'Elsewhere'))).toBe(0);
    await expect(button(app.page, 'Settings')).toBeVisible();
    expect(app.child.exitCode).toBeNull();
    expect(await run(folder, '--close', installed)).toBe(0);
    await expect.poll(() => app.child.exitCode).toBe(0);
  } finally {
    await app.close();
  }
});

googleTest(
  'setup goes from an empty PC to a Google calendar without a client file',
  async ({ folder, google }) => {
    await writeFile(path.join(folder, 'google-included.json'), JSON.stringify(client));
    expect(await run(folder, '--dedicated', 'on')).toBe(0);
    let app = await launchNative(folder, true, exe, false, ['--setup']);
    try {
      let p = app.page;
      await expect(top(p)).toHaveAccessibleName('Set up your household');
      // Closing the window early keeps setup waiting for the next launch.
      await app.close();
      app = await launchNative(folder);
      p = app.page;
      await field(p, 'Household name').fill('Rivera family');
      await field(p, 'Person 1').fill('Alex');
      await action(p, 'Create household').click();
      await expect(top(p)).toHaveAccessibleName('Finish setting up');
      await expect(top(p).getByRole('button', { name: /^Awake hours/ })).toContainText(
        '7:00 AM – 9:00 PM',
      );
      await top(p)
        .getByRole('button', { name: /^Google calendars/ })
        .click();
      await expect(action(p, 'Choose client file')).toHaveCount(0);
      await action(p, 'Connect a Google account').click();
      await expect(top(p)).toContainText(google.account);
      await action(p, 'Add Alex’s calendar').click();
      await action(p, 'Show calendar').click();
      await expect(top(p)).toHaveAccessibleName('Google calendars');
      await action(p, 'Close').click();
      await expect(top(p).getByRole('button', { name: /^Google calendars/ })).toContainText('1 shown');
      await action(p, 'Open the calendar').click();
      await expect(p.locator('dialog')).toHaveCount(0);
      await app.close();
      app = await launchNative(folder, true, exe, false, ['--setup']);
      await expect(app.page.locator('.home-heading')).toContainText('Rivera family');
      await expect(app.page.locator('dialog')).toHaveCount(0);
      expect(app.errors).toEqual([]);
    } finally {
      await app.close();
    }
  },
);

googleTest(
  'a household can keep its own Google project or return to the included sign-in',
  async ({ calendar, folder, google }) => {
    // Start with the household’s own client, as an existing display would.
    const own = {
      installed: { ...client.installed, client_id: '999-own.apps.googleusercontent.com' },
    };
    await writeFile(path.join(folder, 'google-client.json'), JSON.stringify(own));
    let p = calendar.page;
    await household(p);
    await button(p, 'Settings').click();
    await setting(p, 'Google calendars');
    await action(p, 'Choose client file').click();
    await expect(action(p, 'Connect a Google account')).toBeVisible();
    await writeFile(path.join(folder, 'google-included.json'), JSON.stringify(client));
    p = await calendar.restart();
    await button(p, 'Settings').click();
    await setting(p, 'Google calendars');
    await action(p, 'Use your own Google project').click();
    await expect(top(p)).toContainText('signs in with your own Google project');
    await action(p, 'Use the included sign-in').click();
    await expect(top(p)).toContainText('already includes Google sign-in');
    await action(p, 'Close').click();
    await action(p, 'Connect a Google account').click();
    // The simulated Google only accepts the included client.
    await expect(top(p)).toContainText(google.account);
  },
);
