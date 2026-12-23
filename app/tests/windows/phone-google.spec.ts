import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { type Page } from '@playwright/test';
import { companion, startAtHome, browseAtHome, visit } from '../home.ts';
import { DriveExample } from '../drive.ts';
import { GoogleExample, webClient, photosScope } from '../google.ts';
import { test, offerPairing, pair } from './phones.ts';
import { expect, household, button, action, top, nav } from './fixtures.ts';

test.use({
  hasTouch: true,
  viewport: { width: 320, height: 700 },
  serviceWorkers: 'allow',
  proxy: { server: 'http://127.0.0.1:1', bypass: '127.0.0.1,localhost' },
});

async function allow(
  wall: Page,
  phone: Page,
  google: GoogleExample,
  drive = false,
  photos = false,
  home?: string,
) {
  await household(wall);
  if (home) {
    await startAtHome(wall, home);
    await browseAtHome(phone, home);
  }
  const address = home ? companion : await offerPairing(wall);
  await pair(wall, phone, address, photos);
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  const reserve = () =>
    phone.evaluate(async () => {
      const token = localStorage.getItem('family-calendar.browser');
      return (
        await fetch('/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, action: 'beginGoogle', purpose: 'calendars' }),
        })
      ).json();
    });
  expect(await reserve()).toEqual({ status: 'forbidden' });
  await action(wall, 'Allow setup on Kitchen phone').click();
  if (drive) await top(wall).getByLabel('Allow connecting the owner’s Drive').check();
  await action(wall, 'Allow for 10 minutes').click();
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(phone, 'Household setup').click();
  const redirects = await google.phoneConsent(phone, address);
  const start = async (target = 'calendars', first = true) => {
    if (target === 'Google Photos') await phone.getByText('Slideshow photos', { exact: true }).click();
    if (target === 'Drive') await phone.getByText('Google Drive', { exact: true }).click();
    await button(phone, 'Connect ' + target + ' on this phone').click();
    if (first) {
      await expect(phone.getByText(address + 'google-return')).toBeVisible();
      await phone.getByLabel('Web client file').setInputFiles({
        name: 'web.json',
        mimeType: 'application/json',
        buffer: Buffer.from(
          JSON.stringify({ web: { ...webClient, redirect_uris: [address + 'google-return'] } }),
        ),
      });
    }
    await button(phone, 'Continue to Google').click();
  };
  return { address, redirects, start, reserve };
}

test('a phone signs in and selects read-only calendars, with no client selection or approval at the PC after pairing', async ({
  calendar,
  phone,
  google,
}) => {
  const wall = calendar.page;
  const { start, address, redirects, reserve } = await allow(wall, phone, google);
  const replies: string[] = [];
  phone.on('response', async (res) => {
    if (res.url().startsWith(address) && res.headers()['content-type']?.includes('application/json'))
      replies.push(await res.text().catch(() => ''));
  });
  await start();
  const school = phone.getByRole('checkbox', { name: 'School calendar' });
  await expect(school).toBeVisible();
  expect(google.scopes.split(' ').sort()).toEqual([
    'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
    'https://www.googleapis.com/auth/calendar.events.readonly',
  ]);
  expect(phone.url()).toBe(address);
  expect((await phone.request.get(redirects[0] + '&code=again')).status()).toBe(400);
  await expect(button(phone, 'Share selected calendars')).toBeDisabled();
  await expect(phone.getByRole('checkbox', { name: 'Alex’s calendar' })).not.toBeChecked();
  expect(google.requests.filter((r) => r.url.pathname.endsWith('/events'))).toHaveLength(0);
  await school.check();
  await button(phone, 'Share selected calendars').click();
  await expect(phone.getByText('Calendar connected', { exact: true })).toBeVisible({ timeout: 12000 });
  await button(phone, 'Finish setup').click();
  await expect(button(phone, 'Household setup')).toHaveCount(0);
  expect(await reserve()).toEqual({ status: 'forbidden' });
  expect(
    await phone.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie])),
  ).not.toMatch(
    /@example|fake-access|fake-refresh|WEB-SECRET|School calendar|Alex’s calendar|test\+code/,
  );
  expect(replies.join('')).not.toMatch(/@example|fake-access|fake-refresh|WEB-SECRET|test\+code/);
  await calendar.restart();
  const p = calendar.page;
  await expect
    .poll(() => google.requests.filter((r) => r.url.pathname.endsWith('/events')).length)
    .toBeGreaterThanOrEqual(2);
  expect(
    google.requests
      .filter((r) => r.url.pathname.endsWith('/events'))
      .every((r) => decodeURIComponent(r.url.pathname).includes('school@group.calendar.google.com')),
  ).toBeTruthy();
  expect(
    google.requests.some(
      (r) => r.body.includes('grant_type=refresh_token') && r.body.includes(webClient.client_id),
    ),
  ).toBeTruthy();
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Google calendars/ })
    .click();
  await expect(top(p)).toContainText('School calendar');
  await expect(top(p)).toContainText('View only');
  await expect(top(p)).not.toContainText('Alex’s calendar');
  await expect(top(p).getByRole('button', { name: /Disconnect alex/ })).toBeVisible();
});
test('declined consent can be retried and ending setup invalidates even an approved browser before it returns', async ({
  calendar,
  phone,
  google,
  guest,
}) => {
  const { start, address, redirects } = await allow(calendar.page, phone, google);
  google.signIn = 'deny';
  await start();
  await expect(phone.getByRole('alert')).toContainText('canceled');
  await button(phone, 'Back to setup').click();
  google.signIn = 'wait';
  await start();
  await expect(phone.getByText('Waiting for consent')).toBeVisible();
  const url = redirects.at(-1)! + '&code=4%2Ftest%2Bcode%3D';
  expect((await guest.request.get(url)).status()).toBe(400);
  expect((await phone.request.get(url.replace(/state=[^&]+/, 'state=unrelated'))).status()).toBe(400);
  const wall = calendar.page;
  await button(wall, 'Settings').click();
  await top(wall)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await action(wall, 'End setup').click();
  await expect(action(wall, 'Allow setup on Kitchen phone')).toBeVisible();
  expect((await phone.request.get(url)).status()).toBe(400);
  await phone.goto(address);
  await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
  await expect(button(phone, 'Household setup')).toHaveCount(0);
  expect(google.requests).toEqual([]);
});
test('a setup phone cannot link Drive without separate permission even through a direct request', async ({
  calendar,
  phone,
  google,
}) => {
  await allow(calendar.page, phone, google);
  await phone.getByText('Google Drive', { exact: true }).click();
  await expect(button(phone, 'Connect Drive on this phone')).toHaveCount(0);
  expect(
    await phone.evaluate(async () =>
      (
        await fetch('/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'beginGoogle',
            purpose: 'drive',
            token: localStorage.getItem('family-calendar.browser'),
          }),
        })
      ).json(),
    ),
  ).toEqual({ status: 'forbidden' });
  expect(google.requests).toEqual([]);
});
test('the approved owner can privately connect Drive on the phone and opt in before sending any history', async ({
  calendar,
  phone,
  google,
}) => {
  const drive = new DriveExample(google);
  const { start } = await allow(calendar.page, phone, google, true);
  await start('Drive');
  await expect(button(phone, 'Connect owner’s Drive')).toBeVisible();
  expect(google.scopes).toBe('https://www.googleapis.com/auth/drive.file');
  expect(drive.created).toBe(0);
  expect(google.requests.filter((r) => r.url.host !== 'oauth2.googleapis.com')).toHaveLength(0);
  await button(phone, 'Connect owner’s Drive').click();
  await expect(phone.getByText('Drive connected', { exact: true })).toBeVisible({ timeout: 13500 });
  expect(drive.created).toBe(1);
  await expect.poll(() => drive.report, { timeout: 12500 }).toContain('Groceries');
  expect(
    await phone.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie])),
  ).not.toMatch(/@example|fake-access|fake-refresh|WEB-SECRET|household-folder/);
  await start('calendars', false);
  await expect(phone.getByRole('checkbox', { name: 'School calendar' })).toBeVisible();
  await button(phone, 'Back to setup').click();
  await button(phone, 'Finish setup').click();
  await calendar.restart();
  await expect
    .poll(
      () =>
        google.requests.filter(
          (r) => r.body.includes('grant_type=refresh_token') && r.body.includes(webClient.client_id),
        ).length,
    )
    .toBeGreaterThan(0);
  expect(drive.created).toBe(1);
});
test('an approved setup phone chooses photos in Google Picker and confirms before Windows downloads protected copies', async ({
  calendar,
  phone,
  google,
  folder,
}) => {
  test.setTimeout(74000);
  const { start, address } = await allow(calendar.page, phone, google, false, true);
  const payloads: Promise<string>[] = [];
  phone.on('response', (r) => {
    if (r.url().startsWith(address) && r.headers()['content-type']?.includes('application/json'))
      payloads.push(r.text().catch(() => ''));
  });
  await start('Google Photos');
  await expect(phone.getByRole('link', { name: 'Choose in Google Photos' })).toBeVisible();
  expect(google.scopes).toBe(photosScope);
  const next = phone.context().waitForEvent('page');
  await phone.getByRole('link', { name: 'Choose in Google Photos' }).click();
  const picker = await next;
  await expect(picker.getByText('Your selection is complete')).toBeVisible();
  await picker.close();
  await expect(button(phone, 'Add selected photos')).toBeEnabled({ timeout: 14000 });
  await expect(phone.getByText(/3 photos selected/)).toBeVisible();
  const downloaded = () =>
    google.requests.filter((r) => r.url.host === 'lh3.googleusercontent.com').length;
  expect(downloaded()).toBe(0);
  await button(phone, 'Add selected photos').click();
  await expect(phone.getByText('Album ready', { exact: true })).toBeVisible({ timeout: 20000 });
  await expect(phone.getByText(/2 Google photos added/)).toBeVisible();
  expect(downloaded()).toBe(3);
  await expect
    .poll(
      () =>
        google.requests.filter((r) => r.method === 'DELETE' && r.url.pathname === '/v1/sessions/pick-id')
          .length,
    )
    .toBe(1);
  await button(phone, 'Finish setup').click();
  expect(JSON.stringify(await phone.context().storageState({ indexedDB: true }))).not.toMatch(
    /WEB-SECRET|fake-access|picker\/selection|googleusercontent|personal-original|fake-refresh/,
  );
  const received = (await Promise.all(payloads)).join('\n');
  expect(received).toContain('googleOptions');
  expect(received).toContain('photoProgress');
  // Firefox keeps the sign-in response available across navigation. Only
  // this public client ID in Google's authorization URL is expected. Keep
  // rejecting all media hosts and check persisted storage without exceptions.
  const login = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=' + webClient.client_id;
  expect(received.replaceAll(login, '')).not.toMatch(
    /WEB-SECRET|fake-access|googleusercontent|personal-original|fake-refresh/,
  );
  const stored = await readFile(path.join(folder, 'Data', 'family.json'), 'utf8');
  expect(JSON.parse(stored).photos).toHaveLength(0);
  expect(stored).not.toMatch(/fake-access|personal-original|googleusercontent/);
  const dir = path.join(folder, 'Google', 'Pictures');
  const files = await readdir(dir);
  expect(files).toHaveLength(2);
  for (const f of files) expect((await readFile(path.join(dir, f))).readUInt16BE(0)).not.toBe(0xffd8);
  const wall = await calendar.restart();
  await nav(wall, 'Photos');
  await expect(top(wall).locator('.slide')).toHaveAttribute(
    'src',
    /^https:\/\/album\.calendar\.example\//,
  );
  expect(google.requests.filter((r) => r.body.includes('grant_type=refresh_token'))).toHaveLength(0);
});

test('calendar setup alone cannot grant permission to add Google photos', async ({
  calendar,
  phone,
  google,
}) => {
  await allow(calendar.page, phone, google);
  await phone.getByText('Slideshow photos', { exact: true }).click();
  await expect(button(phone, 'Connect Google Photos on this phone')).toHaveCount(0);
  const response = await phone.evaluate(async () =>
    (
      await fetch('/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'beginGoogle',
          purpose: 'photos',
          token: localStorage.getItem('family-calendar.browser'),
        }),
      })
    ).json(),
  );
  expect(response).toEqual({ status: 'forbidden' });
  expect(google.requests).toEqual([]);
});

test('an owner can link the selected shopping sheet on the phone without entering anything on Windows', async ({
  calendar,
  phone,
  google,
}) => {
  const drive = new DriveExample(google);
  const previous = google.answer.bind(google);
  const rows = [
    ['Family Calendar groceries 1'],
    [
      JSON.stringify({
        device: 'shopper',
        n: 1,
        kind: 'add',
        item: { id: 'pear', title: 'Asian pear', quantity: '2', group: 'Fruit', done: false },
      }),
    ],
  ];
  let owned = false;
  google.answer = async (req) => {
    if (req.url.host === 'www.googleapis.com' && req.url.pathname === '/drive/v3/files/basket')
      return {
        data: {
          id: 'basket',
          mimeType: 'application/vnd.google-apps.spreadsheet',
          ownedByMe: owned,
          permissions: [{ id: 'admin', type: 'user', role: 'owner' }],
          trashed: false,
        },
      };
    if (req.url.host !== 'sheets.googleapis.com') return previous(req);
    expect(req.method).toBe('GET');
    expect(req.headers.authorization).toBe('Bearer fake-access-' + google.account);
    return { data: { values: rows } };
  };
  const { start } = await allow(calendar.page, phone, google, true);
  await start('Drive');
  await phone
    .getByLabel('Shopping sheet link (optional)')
    .fill('https://docs.google.com/spreadsheets/d/basket/edit');
  await button(phone, 'Connect owner’s Drive').click();
  await expect(phone.getByRole('alert')).toContainText('owner');
  expect(drive.created).toBe(0);
  owned = true;
  await button(phone, 'Connect owner’s Drive').click();
  await expect(phone.getByText('Drive connected', { exact: true })).toBeVisible({ timeout: 13000 });
  await button(phone, 'Finish setup').click();
  await expect.poll(() => drive.report, { timeout: 22000 }).toContain('Asian pear');
  expect(await phone.evaluate(() => !!navigator.serviceWorker.controller)).toBeTruthy();
  const cacheUrls = await phone.evaluate(async () =>
    (
      await Promise.all(
        (await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)),
      )
    ).flat(),
  );
  expect(cacheUrls.join('')).not.toMatch(/google-return|google\/start|exchange|web\.json/);
  expect(drive.created).toBe(1);
});
test('canceling Google Photos mid-transfer discards the staged picture and closes the selection', async ({
  calendar,
  phone,
  google,
  folder,
}) => {
  test.setTimeout(75000);
  const { start } = await allow(calendar.page, phone, google, false, true);
  google.photoNames = ['lake', 'forest'];
  let release!: () => void;
  google.holdForest = new Promise<void>((done) => (release = done));
  const dir = path.join(folder, 'Google', 'Pictures');
  try {
    await start('Google Photos');
    const opened = phone.context().waitForEvent('page');
    await phone.getByRole('link', { name: 'Choose in Google Photos' }).click();
    const child = await opened;
    await expect(child.getByText('Your selection is complete')).toBeVisible();
    await child.close();
    await button(phone, 'Add selected photos').click();
    await expect.poll(() => readdir(dir).catch(() => []), { timeout: 13000 }).toHaveLength(1);
    await expect(phone.getByRole('status').filter({ hasText: 'Preparing photo 2' })).toBeVisible();
    await button(phone, 'Back to setup').click();
    await expect(button(phone, 'Finish setup')).toBeVisible();
    await button(phone, 'Finish setup').click();
  } finally {
    release();
  }
  await expect
    .poll(() => google.requests.filter((r) => r.method === 'DELETE').length, { timeout: 9000 })
    .toBe(1);
  await expect.poll(() => readdir(dir)).toHaveLength(0);
  expect(
    JSON.parse(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8')).photos,
  ).toHaveLength(0);
});

test.describe('phone setup over home HTTPS', () => {
  test.use({ serviceWorkers: 'block' });
  test('the browser returns to its exact home address and saves only a selected calendar', async ({
    calendar,
    folder,
    google,
    phone,
  }) => {
    const { start, redirects } = await allow(calendar.page, phone, google, false, false, folder);
    expect(await phone.evaluate(() => window.isSecureContext)).toBe(true);
    await start();
    const school = phone.getByRole('checkbox', { name: 'School calendar' });
    await expect(school).toBeVisible({ timeout: 12000 });
    expect(redirects).toHaveLength(1);
    expect(redirects[0]).toMatch(/^https:\/\/cedar\.test:8748\/google-return\?state=/);
    expect(phone.url()).toBe(companion);
    expect((await visit(folder, redirects[0] + '&code=again')).status).toBe(400);
    await school.check();
    await button(phone, 'Share selected calendars').click();
    await expect(phone.getByText('Calendar connected', { exact: true })).toBeVisible({ timeout: 12000 });
    await button(phone, 'Finish setup').click();
    expect(
      await phone.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie])),
    ).not.toMatch(/@example|fake-access|fake-refresh|WEB-SECRET|test\+code/);
    expect(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
      true,
    );
    await button(calendar.page, 'Settings').click();
    await top(calendar.page)
      .getByRole('button', { name: /^Google calendars/ })
      .click();
    await expect(top(calendar.page)).toContainText('School calendar');
    await expect(top(calendar.page)).not.toContainText('Alex’s calendar');
  });
});
