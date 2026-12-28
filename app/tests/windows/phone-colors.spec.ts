import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import path from 'node:path';
import jsQR from 'jsqr';
import { companion, startAtHome, browseAtHome, visit } from '../home.ts';
import { showCalendar, webClient, openCalendarSettings } from '../google.ts';
import { test } from './phones.ts';
import { action, expect, household, top } from './fixtures.ts';
import type { Page } from '@playwright/test';

test.use({
  hasTouch: true,
  viewport: { width: 320, height: 700 },
  proxy: { server: 'http://127.0.0.1:1', bypass: '127.0.0.1,localhost' },
});

async function scan(wall: Page) {
  const qr = top(wall).getByRole('img', { name: 'Scan for calendar colors' });
  await expect(qr).toBeVisible();
  const pixels = await qr.evaluate(async (node) => {
    const image = new Image();
    const svg = node.cloneNode(true) as SVGElement;
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('width', '235');
    svg.setAttribute('height', '235');
    image.src = URL.createObjectURL(new Blob([svg.outerHTML], { type: 'image/svg+xml' }));
    await image.decode();
    URL.revokeObjectURL(image.src);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 235;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 235, 235);
    ctx.drawImage(image, 0, 0);
    return Array.from(ctx.getImageData(0, 0, 235, 235).data);
  });
  const url = jsQR(Uint8ClampedArray.from(pixels), 235, 235)?.data;
  expect(url).toMatch(/^https:\/\/cedar\.test:8748\/google-colors\//);
  return url!;
}

async function prepare(wall: Page, phone: Page, folder: string, email: string, temporary = false) {
  await household(wall);
  await startAtHome(wall, folder);
  if (temporary) {
    await action(wall, 'Stop sharing').click();
    await expect(action(wall, 'Start sharing')).toBeVisible();
  }
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await browseAtHome(phone, folder);
  await openCalendarSettings(wall);
  await action(wall, 'Choose client file').click();
  await action(wall, 'Connect a Google account').click();
  await showCalendar(wall, 'Alex’s calendar', 'Alex');
  await action(wall, 'Family calendars').click();
  await action(wall, 'Sync calendar colors').click();
  await action(wall, 'Use phone for ' + email).click();
  await expect(top(wall)).toContainText(companion + 'google-return');
}

async function importClient(wall: Page, folder: string, redirect = companion + 'google-return') {
  await writeFile(
    path.join(folder, 'google-web-client.json'),
    JSON.stringify({ web: { ...webClient, redirect_uris: [redirect] } }),
  );
  await action(wall, 'Choose Web client file').click();
}

test('a protected Web client for this display offers a QR before the first account consents', async ({
  calendar,
  phone,
  folder,
  google,
}) => {
  const dir = path.join(folder, 'Google');
  await mkdir(dir, { recursive: true });
  const config = JSON.stringify({ web: { ...webClient, redirect_uris: [companion + 'google-return'] } });
  await promisify(execFile)(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Security
    $plain = [Text.Encoding]::UTF8.GetBytes($env:TEST_WEB_CLIENT)
    $protected = [Security.Cryptography.ProtectedData]::Protect($plain, $null, 'CurrentUser')
    [IO.File]::WriteAllBytes((Join-Path $pwd 'phone-colors.bin'), $protected)
  `,
    ],
    { cwd: dir, env: { ...process.env, TEST_WEB_CLIENT: config } },
  );
  await prepare(calendar.page, phone, folder, google.account);
  const url = await scan(calendar.page);
  expect((await visit(folder, url)).status).toBe(200);
  expect(google.calendarColors.size).toBe(0);
  await action(calendar.page, 'Close').click();
  expect((await visit(folder, url)).status).toBe(410);
});

test('scan a color-only QR on home HTTPS, approve Google and keep syncing after restart', async ({
  calendar,
  phone,
  folder,
  google,
}) => {
  const wall = calendar.page;
  await prepare(wall, phone, folder, google.account);
  await importClient(wall, folder);
  const url = await scan(wall);
  expect(url).not.toContain(google.account);
  await google.phoneConsent(phone, companion);
  await phone.goto(url);
  await phone.getByRole('link', { name: 'Continue to Google' }).click();
  await expect(phone.getByRole('heading', { name: 'Return to the display' })).toBeVisible({
    timeout: 20000,
  });
  await expect(top(wall)).toContainText('1 of 1 synced');
  expect(google.scopes).toBe('https://www.googleapis.com/auth/calendar.calendarlist');
  expect(google.calendarColors.get(google.account + '/' + google.account)).toBe('#2459c6');
  expect((await visit(folder, url)).status).toBe(410);
  google.calendarColors.clear();
  await calendar.restart();
  await expect.poll(() => google.calendarColors.size, { timeout: 15000 }).toBe(1);
  expect(
    google.requests.some(
      (r) => r.body.includes('grant_type=refresh_token') && r.body.includes(webClient.client_id),
    ),
  ).toBe(true);
});

test('reject a different home address and invalidate an open Google sign-in on close', async ({
  calendar,
  phone,
  folder,
  google,
}) => {
  const wall = calendar.page;
  await prepare(wall, phone, folder, google.account);
  await importClient(wall, folder, 'https://other.test/google-return');
  await expect(top(wall)).toContainText('exact redirect URI');
  await action(wall, 'Start again').click();
  await importClient(wall, folder);
  const url = await scan(wall);
  google.signIn = 'wait';
  const redirects = await google.phoneConsent(phone, companion);
  await phone.goto(url);
  await phone.getByRole('link', { name: 'Continue to Google' }).click();
  await expect(phone.getByText('Waiting for consent')).toBeVisible();
  await action(wall, 'Close').click();
  await expect(action(wall, 'Use phone for ' + google.account)).toBeVisible();
  expect((await visit(folder, url)).status).toBe(410);
  const cookie = (await phone.context().cookies(redirects[0])).find((c) => c.name === 'family-consent');
  expect(cookie).toMatchObject({ secure: true, httpOnly: true });
  const result = await visit(folder, redirects[0] + '&code=4%2Ftest%2Bcode%3D', {
    cookie: 'family-consent=' + cookie!.value,
  });
  expect(result.status).toBe(400);
  expect(google.calendarColors.size).toBe(0);
});

test('a different Google account cannot grant color access for the selected person', async ({
  calendar,
  phone,
  folder,
  google,
}) => {
  const wall = calendar.page;
  await prepare(wall, phone, folder, google.account);
  await importClient(wall, folder);
  const url = await scan(wall);
  google.account = 'devon@example.test';
  await google.phoneConsent(phone, companion);
  await phone.goto(url);
  await phone.getByRole('link', { name: 'Continue to Google' }).click();
  await expect(top(wall)).toContainText('Choose the same Google account', { timeout: 15000 });
  await action(wall, 'Close').click();
  await expect(top(wall)).not.toContainText(google.account);
  expect(google.calendarColors.size).toBe(0);
});

test('private sharing started for a code stops when the wall closes it', async ({
  calendar,
  phone,
  folder,
  google,
}) => {
  const wall = calendar.page;
  await prepare(wall, phone, folder, google.account, true);
  await expect(top(wall)).toContainText('Private sharing started for this sign-in');
  await importClient(wall, folder);
  const url = await scan(wall);
  expect((await visit(folder, url)).status).toBe(200);
  await action(wall, 'Close').click();
  await expect
    .poll(async () =>
      visit(folder, url).then(
        (r) => String(r.status),
        (e) => e.code,
      ),
    )
    .toBe('ECONNREFUSED');
  expect(google.calendarColors.size).toBe(0);
});
