import { test, offerPairing, pair } from './phones.ts';
import { scan } from '../scan.ts';
import { expect, button, action, nav, household, top } from './fixtures.ts';
import { launchNative } from '../native.ts';
import { openSheet, shoppingCloud } from '../shop.ts';
import type { Page } from '@playwright/test';
import { homeNetwork, installer, reservePort, visit } from '../home.ts';

async function showInstaller(p: Page) {
  await household(p);
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Google Drive/ })
    .click();
  await action(p, 'Install Family lists').click();
  await action(p, 'Show installation code').click();
}

test('install from the display, close Windows, reopen the cached app and keep shopping independently', async ({
  folder,
  browser,
}) => {
  test.setTimeout(95000);
  const cloud = await shoppingCloud();
  const wall = await launchNative(folder);
  let stopped = false;
  try {
    const p = wall.page;
    await showInstaller(p);
    await expect(p.getByRole('img', { name: 'Install Family lists on your phone' })).toBeVisible();
    const address = await top(p).getByLabel('Family lists address').innerText();
    expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
    const a = await cloud.phone(browser, 'parent', undefined, address);
    const b = await cloud.phone(browser, 'second', undefined, address);
    for (const path of [
      'phone.js',
      'phone-worker.js',
      'phone.html',
      'google-return?state=bad',
      'reader/eng.traineddata',
      '..%2FData%2Ffamily.json',
      'shop/config.json',
    ]) {
      expect((await a.request.get(address + path)).ok(), path).toBe(false);
    }
    for (const path of ['exchange', 'google/start']) {
      expect(
        (
          await a.request.post(address + path, {
            headers: { Origin: new URL(address).origin },
            data: { action: 'open' },
          })
        ).ok(),
        path,
      ).toBe(false);
    }
    expect(
      (await a.request.get(address, { headers: { 'X-Forwarded-Host': 'other.example' } })).ok(),
    ).toBe(false);
    for (const phone of [a, b]) {
      await phone
        .getByLabel('Web client ID')
        .filter({ visible: true })
        .fill('12345-household.apps.googleusercontent.com');
      await phone
        .getByLabel('Picker browser key')
        .filter({ visible: true })
        .fill('AIza' + 'x'.repeat(35));
      await openSheet(phone);
      await expect(phone.getByText('Available offline')).toBeVisible();
      await expect(phone.getByRole('status')).toHaveText('Synced');
    }
    await action(p, 'Close').click();
    await expect
      .poll(async () =>
        a.request.get(address, { timeout: 700 }).then(
          () => true,
          () => false,
        ),
      )
      .toBe(false);
    await action(p, 'Close').click();
    await action(p, 'Close').click();
    await nav(p, 'Home');
    await expect(p.getByLabel('Phone sharing on')).toHaveCount(0);
    expect(wall.errors).toEqual([]);
    await wall.close();
    stopped = true;
    await a.reload();
    await b.reload();
    for (const phone of [a, b]) {
      await expect(phone.getByRole('heading', { name: 'Groceries' })).toBeVisible();
      await button(phone, 'Continue with Google').click();
      await expect(phone.getByRole('status')).toHaveText('Synced');
    }
    await a.getByLabel('Grocery item').fill('Peppermint');
    await button(a, 'Add item').click();
    const added = b.getByRole('checkbox', { name: 'Peppermint' });
    await expect(added).toBeVisible({ timeout: 17000 });
    await added.check();
    await expect(a.getByRole('checkbox', { name: 'Peppermint' })).toBeChecked({ timeout: 17000 });
  } finally {
    if (!stopped) await wall.close();
    await cloud.close();
  }
});

test('installation uses a separate private origin and never takes over a reserved port', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await homeNetwork(folder);
  await showInstaller(p);
  await expect(top(p)).toContainText('Set up a home address');
  const release = await reservePort(8749);
  try {
    await top(p)
      .getByRole('checkbox', { name: /I agree/ })
      .check();
    await action(p, 'Create address and install').click();
    await expect(top(p).getByRole('alert')).toContainText('8749 is already in use', { timeout: 14000 });
    await expect(p.getByRole('img', { name: 'Install Family lists on your phone' })).toHaveCount(0);
  } finally {
    await release();
  }
  await action(p, 'Show installation code').click();
  await expect(top(p).getByLabel('Family lists address')).toHaveText(installer, { timeout: 14000 });
  const shown = top(p).getByRole('img', { name: 'Install Family lists on your phone' });
  expect(await scan(shown)).toBe(installer);
  const html = await visit(folder, installer);
  expect(html.status).toBe(200);
  expect(html.text).toContain('shop.webmanifest');
  expect((await visit(folder, installer, { Forwarded: 'proto=https' })).status).toBe(403);
  expect((await visit(folder, installer + 'phone.js')).status).toBe(404);
  expect(JSON.parse((await visit(folder, installer + 'config.json')).text)).toEqual({});
  for (const path of ['exchange', 'google/start']) {
    expect(
      (
        await visit(
          folder,
          installer + path,
          { Origin: new URL(installer).origin, 'Content-Type': 'application/json' },
          '{}',
        )
      ).status,
    ).toBe(403);
  }
  await action(p, 'End installation').click();
  await expect(p.getByRole('img', { name: 'Install Family lists on your phone' })).toHaveCount(0);
  await expect(visit(folder, installer)).rejects.toThrow();
});
test('ending installation leaves the private Companion and its existing pairing available', async ({
  calendar,
  phone,
}) => {
  const p = calendar.page;
  await household(p);
  const address = await offerPairing(p);
  await pair(p, phone, address);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Google Drive/ })
    .click();
  await action(p, 'Install Family lists').click();
  await action(p, 'Show installation code').click();
  const installer = await top(p).getByLabel('Family lists address').innerText();
  expect(new URL(installer).origin).not.toEqual(new URL(address).origin);
  expect((await phone.request.get(installer + 'phone.js')).status()).toBe(404);
  expect((await phone.request.get(address + 'shop.js')).status()).toBe(404);
  await action(p, 'End installation').click();
  for (let i = 0; i < 3; i++) await action(p, 'Close').click();
  await phone.getByLabel('Grocery item').fill('Red beans');
  await button(phone, 'Add item').click();
  await expect(phone.getByRole('status')).toHaveText('Synced');
  await nav(p, 'Lists');
  await expect(p.getByRole('checkbox', { name: /Red beans/ })).toBeVisible();
});
