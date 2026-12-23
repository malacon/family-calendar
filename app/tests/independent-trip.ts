import { chromium, expect, type Page } from '@playwright/test';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { shoppingCloud, openSheet, phoneOptions } from './shop.ts';
import { testFolder, clearTestFolder } from './native.ts';
import { button } from './windows/fixtures.ts';

// No display process. Stop the installation site and do not bring it back.
// Follow two browser sessions through a simulated Google grant's normal expiry.
const quick = process.argv.includes('--quick');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const cloud = await shoppingCloud(quick ? 108 : 3600);
const profile = await testFolder();
// A real process restart tests the service worker and IndexedDB on disk. Keep
// the owner in a different process and never open an existing browser profile.
async function launchShopper(offline: boolean) {
  const context = await chromium.launchPersistentContext(profile, {
    ...phoneOptions,
    channel: 'msedge',
    headless: true,
    offline,
  });
  try {
    return await cloud.phone(context, 'shopper');
  } catch (error) {
    await context.close();
    throw error;
  }
}
const began = Date.now();
const tick = (text: string) => console.log(new Date().toISOString(), text);
const at = (milliseconds: number) => delay(Math.max(0, began + milliseconds - Date.now()));
const settled = async (p: Page) =>
  expect(p.getByRole('status')).toHaveText('Synced', { timeout: 16000 });
const add = async (p: Page, title: string) => {
  await p.getByLabel('Grocery item').fill(title);
  await button(p, 'Add item').click();
};
try {
  const owner = await cloud.phone(browser, 'parent');
  let shopper = await launchShopper(false);
  await openSheet(owner);
  await openSheet(shopper);
  for (const p of [owner, shopper]) {
    await settled(p);
    await expect(p.getByText('Available offline')).toBeVisible();
  }
  await cloud.stopHosting();
  const milk = (p: Page) => p.getByRole('checkbox', { name: 'Milk' });
  const first = Date.now();
  await add(owner, 'Milk');
  await expect(milk(shopper)).toBeVisible({ timeout: 18000 });
  const firstMs = Date.now() - first;
  await shopper.context().setOffline(true);
  await milk(shopper).check();
  await add(shopper, 'Bananas');
  const offline = async () => {
    await expect(shopper.getByRole('status')).toContainText('2 pending');
    await expect(shopper.getByText('Available offline')).toBeVisible();
  };
  await offline();
  await button(owner, 'Edit Milk').click();
  await owner.getByLabel('Item quantity').fill('2 cartons');
  await button(owner, 'Save changes').click();
  await settled(owner);
  tick('Both app copies cached, installation stopped, two changes pending.');
  const count = quick ? 3 : 12;
  const period = quick ? 16000 : 290000;
  for (let i = 1; i <= count; i++) {
    await at(period * i);
    await add(owner, 'Shelf item ' + i);
    await settled(owner);
    if (i % 3 === 0) {
      await shopper.context().close();
      shopper = await launchShopper(true);
    } else await shopper.reload();
    assert.equal(await shopper.evaluate(() => navigator.onLine), false);
    await offline();
    await expect(milk(shopper)).toBeChecked();
    await expect(shopper.getByRole('checkbox', { name: 'Bananas' })).toHaveCount(1);
    const action = i % 3 === 0 ? 'process restart' : 'reload';
    tick('Offline ' + action + ' ' + i + ' still has both edits. Owner is up to date.');
  }
  const signIn = button(owner, 'Continue with Google');
  await expect(signIn).toBeVisible({ timeout: quick ? 95000 : 190000 });
  const before = cloud.sheets.rows.length;
  await add(owner, 'Tea');
  await expect(owner.getByRole('status')).toContainText('Sign in · 1 pending');
  assert.equal(cloud.sheets.rows.length, before);
  await signIn.click();
  await settled(owner);
  tick('Owner grant expired and was renewed. Purchase survived.');
  cloud.sheets.lost = true;
  await shopper.context().setOffline(false);
  await button(shopper, 'Continue with Google').click();
  await expect(shopper.getByRole('status')).toContainText('Paused');
  const acknowledged = cloud.sheets.rows.length;
  const resume = Date.now();
  await button(shopper, 'Sync now').click();
  await settled(shopper);
  await expect(milk(owner)).toBeChecked({ timeout: 18000 });
  await expect(shopper.getByText('2 cartons')).toBeVisible();
  const rejoinMs = Date.now() - resume;
  for (const p of [shopper, owner]) {
    await expect(p.getByRole('checkbox')).toHaveCount(count + 3);
    await expect(p.getByRole('checkbox', { name: 'Tea' })).toHaveCount(1);
    await expect(p.getByRole('checkbox', { name: 'Bananas' })).toHaveCount(1);
    assert.ok(
      !JSON.stringify(await p.context().storageState({ indexedDB: true })).includes('sample-private-'),
    );
  }
  assert.equal(cloud.sheets.rows.length, acknowledged);
  assert.equal(acknowledged, count + 6);
  console.log(
    JSON.stringify({
      seconds: (Date.now() - began) / 1000,
      firstMs,
      rejoinMs,
      offlineReloads: count - Math.floor(count / 3),
      offlineProcessRestarts: Math.floor(count / 3),
      items: count + 3,
      changeRows: acknowledged - 1,
    }),
  );
} finally {
  try {
    await cloud.close();
  } finally {
    try {
      await browser.close();
    } finally {
      await clearTestFolder(profile);
    }
  }
}
