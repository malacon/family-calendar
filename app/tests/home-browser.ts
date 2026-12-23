// Optional Windows acceptance check. Use only Playwright's private Firefox build,
// an isolated certificate database and a loopback listener. No machine policies,
// hosts-file edit, browser trust exception or installed calendar are involved.
import { firefox, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { clearTestFolder, launchNative, testFolder } from './native.ts';
import { action, button, expect, top, nav } from './windows/fixtures.ts';
import { companion, homeName, installer, homeNetwork } from './home.ts';
import { GoogleExample, webClient } from './google.ts';
import { scan } from './scan.ts';
import { openSheet, shoppingCloud } from './shop.ts';

async function example(p: Page, name: string, dialog = false) {
  if (!process.argv.includes('--illustrate')) return;
  await mkdir('.cache/home-demo', { recursive: true });
  await p.mouse.move(1, 1);
  await (dialog ? top(p) : p).screenshot({
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
    path: '.cache/home-demo/' + name + '.png',
    style: dialog ? 'dialog::backdrop { background:var(--paper)!important; }' : undefined,
  });
}
async function temporaryBrowser(folder: string) {
  const original = firefox.executablePath();
  if (
    !/^firefox-\d+$/i.test(path.basename(path.dirname(path.dirname(original)))) ||
    path.basename(original) !== 'firefox.exe'
  )
    throw Error('Use the Windows Firefox build downloaded by Playwright.');
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'RemoteSigned',
      '-File',
      'tests/firefox-authority.ps1',
      '-Trial',
      folder,
      '-Firefox',
      original,
    ],
    { windowsHide: true, stdio: 'inherit' },
  );
  const roaming = path.join(folder, 'app-data'),
    local = path.join(folder, 'local-data');
  await mkdir(roaming);
  await mkdir(local);
  return firefox.launchPersistentContext(path.join(folder, 'client'), {
    env: { ...process.env, APPDATA: roaming, LOCALAPPDATA: local },
    headless: true,
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    proxy: { server: 'http://127.0.0.1:1', bypass: homeName },
    firefoxUserPrefs: { 'network.dns.localDomains': homeName, 'network.trr.mode': 5 },
  });
}

async function checkCalendarConsent(phone: Page, google: GoogleExample) {
  await button(phone, 'Household setup').click();
  const redirect = companion + 'google-return';
  const redirects = await google.phoneConsent(phone, companion);
  await button(phone, 'Connect calendars on this phone').click();
  await expect(phone.getByText(redirect)).toBeVisible();
  await phone.getByLabel('Web client file').setInputFiles({
    name: 'web.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ web: { ...webClient, redirect_uris: [redirect] } })),
  });
  await button(phone, 'Continue to Google').click();
  const school = phone.getByRole('checkbox', { name: 'School calendar' });
  await expect(school).toBeVisible({ timeout: 16000 });
  expect(redirects.length).toBe(1);
  expect(redirects[0].startsWith(redirect + '?state=')).toBe(true);
  expect(phone.url()).toBe(companion);
  await school.check();
  await button(phone, 'Share selected calendars').click();
  await expect(phone.getByText('Calendar connected', { exact: true })).toBeVisible({ timeout: 15000 });
  await button(phone, 'Finish setup').click();
  await button(phone, 'Shopping').click();
  await phone.context().unrouteAll({ behavior: 'wait' });
  console.log(
    'A simulated Google grant returned to the active HTTPS site in Firefox and saved the selected calendar.',
  );
}

async function check(folder: string, google: GoogleExample) {
  await homeNetwork(folder);
  const app = await launchNative(folder);
  const wall = app.page;
  let closed = false;
  let context: Awaited<ReturnType<typeof temporaryBrowser>> | undefined;
  let cloud: Awaited<ReturnType<typeof shoppingCloud>> | undefined;
  try {
    await wall.setViewportSize({ width: 1366, height: 940 });
    await button(wall, 'Settings').click();
    await action(wall, 'Use my household').click();
    await action(wall, 'Set up on a phone').click();
    await action(wall, 'Start sharing').click();
    await top(wall)
      .getByRole('checkbox', { name: /I agree/ })
      .check();
    await action(wall, 'Create address and share').click();
    await expect(top(wall).getByLabel('Companion address')).toHaveText(companion, { timeout: 16000 });
    const link = await scan(top(wall).getByRole('img', { name: 'Scan to open the companion' }));
    if (link !== companion) throw Error('Unexpected trial address');
    await example(wall, 'scan', true);
    context = await temporaryBrowser(folder);
    const phone = context.pages()[0];
    context.setDefaultTimeout(15000);
    const errors: string[] = [];
    phone.on('pageerror', (e) => errors.push(e.message));
    const first = await phone.goto(link);
    expect(first?.status()).toBe(200);
    expect(first?.fromServiceWorker()).toBe(false);
    expect((await first?.securityDetails())?.issuer).toMatch(/Family Calendar temporary test CA/);
    expect(await phone.evaluate(() => window.isSecureContext)).toBe(true);
    console.log('Firefox verified the home site over HTTPS with no request interception.');
    await phone.getByLabel('Device name').fill('Kitchen phone');
    await button(phone, 'Request pairing').click();
    const code = phone.getByLabel('Pairing code');
    await expect(code).toHaveText(/^\d{6}$/);
    await expect(top(wall).getByLabel('Pairing code')).toHaveText((await code.textContent()) ?? '');
    await example(phone, 'phone');
    await example(wall, 'compare', true);
    await action(wall, 'Approve device').click();
    await phone.getByLabel('Household name').fill('Rivera family');
    await phone.getByLabel('Person 1', { exact: true }).fill('Alex');
    await button(phone, 'Create household').click();
    await expect(wall.locator('.home-heading')).toContainText('Rivera family', { timeout: 15000 });
    await expect(phone.getByText('Available offline')).toBeVisible({ timeout: 16000 });
    await checkCalendarConsent(phone, google);
    await button(wall, 'Settings').click();
    await top(wall)
      .getByRole('button', { name: /^Phone companion/ })
      .click();
    await action(wall, 'Stop sharing').click();
    await expect(action(wall, 'Start sharing')).toBeEnabled();
    await phone.reload();
    await phone.getByLabel('Grocery item').fill('Limes');
    await button(phone, 'Add item').click();
    await expect(phone.getByRole('status')).toHaveText(/pending/i);
    await action(wall, 'Start sharing').click();
    await expect(top(wall).getByLabel('Companion address')).toHaveText(companion);
    await action(wall, 'Close').click();
    await action(wall, 'Close').click();
    await expect(phone.getByRole('status')).toHaveText('Synced', { timeout: 20000 });
    await nav(wall, 'Lists');
    await expect(wall.getByRole('checkbox', { name: /Limes/ })).toBeVisible();
    console.log(
      'After a cold page reload with sharing off, the paired phone kept an offline change and delivered it on return.',
    );
    expect(errors).toEqual([]);
    // Keep the first window in the persistent profile, clear its navigation.
    await phone.goto('about:blank');
    await nav(wall, 'Home');
    await button(wall, 'Settings').click();
    await top(wall)
      .getByRole('button', { name: /^Google Drive/ })
      .click();
    await action(wall, 'Install Family lists').click();
    await action(wall, 'Show installation code').click();
    await expect(top(wall).getByLabel('Family lists address')).toHaveText(installer);
    cloud = await shoppingCloud();
    await cloud.stopHosting();
    const lists = await cloud.phone(context, 'parent', undefined, installer);
    expect(await lists.evaluate(() => localStorage.getItem('family-calendar.browser'))).toBeNull();
    await lists
      .getByLabel('Web client ID')
      .filter({ visible: true })
      .fill('12345-household.apps.googleusercontent.com');
    await lists
      .getByLabel('Picker browser key')
      .filter({ visible: true })
      .fill('AIza' + 'x'.repeat(35));
    await openSheet(lists);
    await expect(lists.getByText('Available offline')).toBeVisible({ timeout: 15000 });
    await action(wall, 'End installation').click();
    expect(app.errors).toEqual([]);
    await app.close();
    closed = true;
    await lists.reload();
    await expect(lists.getByRole('heading', { name: 'Groceries' })).toBeVisible();
    await button(lists, 'Continue with Google').click();
    await expect(lists.getByRole('status')).toHaveText('Synced');
    await lists.getByLabel('Grocery item').fill('Peaches');
    await button(lists, 'Add item').click();
    await expect(lists.getByRole('status')).toHaveText('Synced');
    expect(JSON.stringify(cloud.sheets.rows)).toContain('Peaches');
    console.log(
      'On the independent installation origin Firefox reopened Family lists with the PC off and sent a purchase to the test sheet.',
    );
  } finally {
    try {
      if (!closed) await app.close();
    } finally {
      try {
        await cloud?.close();
      } finally {
        await context?.close();
      }
    }
  }
}
const folder = await testFolder();
try {
  const google = new GoogleExample();
  await google.start(folder);
  try {
    await check(folder, google);
  } finally {
    await google.stop();
  }
} finally {
  await clearTestFolder(folder);
}
