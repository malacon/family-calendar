import { chromium, firefox, webkit, expect, type Browser, type Page } from '@playwright/test';
import assert from 'node:assert/strict';
import { button } from './windows/fixtures.ts';
import { shoppingCloud, openSheet } from './shop.ts';

// One shopping sheet, two simulated Google accounts, three independent device
// histories. No calendar process. Keep all Google traffic inside the test.
const browsers: Browser[] = [];
const cloud = await shoppingCloud();
const item = (p: Page, name: string) => p.getByRole('checkbox', { name, exact: true });
const settled = (p: Page) => expect(p.getByRole('status')).toHaveText('Synced', { timeout: 22000 });
async function add(p: Page, name: string) {
  await p.getByLabel('Grocery item').fill(name);
  await button(p, 'Add item').click();
}
async function quantity(p: Page, name: string, amount: string) {
  await button(p, 'Edit ' + name).click();
  await p.getByLabel('Item quantity').fill(amount);
  await button(p, 'Save changes').click();
}
try {
  browsers.push(await chromium.launch({ channel: 'msedge' }));
  browsers.push(await webkit.launch());
  browsers.push(await firefox.launch());
  const owner = await cloud.phone(browsers[0], 'parent');
  const buyer = await cloud.phone(browsers[1], 'member');
  const laptop = await cloud.phone(browsers[2], 'parent');
  const all = [owner, buyer, laptop];
  for (const p of all) {
    await openSheet(p);
    await expect(p.getByText('Available offline')).toBeVisible();
    await settled(p);
  }
  await cloud.stopHosting();
  await add(owner, 'Rice');
  await settled(owner);
  await add(owner, 'Tea');
  await settled(owner);
  await Promise.all(all.map((p) => expect(item(p, 'Tea')).toBeVisible({ timeout: 22000 })));
  console.log('Three browser engines received the shopping list after installation ended.');
  await buyer.context().setOffline(true);
  cloud.sheets.offlineAccounts.add('member');
  await item(buyer, 'Rice').check();
  await quantity(buyer, 'Tea', '1 box');
  await add(buyer, 'Figs');
  await expect(buyer.getByRole('status')).toContainText('3 pending');
  await button(laptop, 'Edit Rice').click();
  await laptop.getByLabel('Item name').fill('Brown rice');
  await quantity(owner, 'Rice', '2½ lb');
  await settled(owner);
  await button(owner, 'Edit Tea').click();
  owner.once('dialog', (d) => d.accept());
  await button(owner, 'Remove item').click();
  await settled(owner);
  await add(owner, 'Lentils');
  await settled(owner);
  await button(laptop, 'Sync now').click();
  await settled(laptop);
  await expect(laptop.getByLabel('Item name')).toHaveValue('Brown rice');
  await button(laptop, 'Save changes').click();
  await settled(laptop);
  await expect(laptop.getByText('2½ lb', { exact: true })).toBeVisible();
  console.log('The open Firefox rename kept the new quantity from Edge.');
  cloud.sheets.lost = true;
  cloud.sheets.offlineAccounts.delete('member');
  await buyer.context().setOffline(false);
  await expect(buyer.getByRole('status')).toContainText('Paused', { timeout: 19000 });
  const acknowledged = cloud.sheets.rows.length;
  await button(buyer, 'Sync now').click();
  await settled(buyer);
  for (const p of all) {
    await expect(item(p, 'Brown rice')).toBeChecked({ timeout: 22000 });
    await expect(p.getByText('2½ lb', { exact: true })).toBeVisible();
    await expect(item(p, 'Tea')).toHaveCount(0);
    await expect(item(p, 'Figs')).toHaveCount(1);
    await expect(item(p, 'Lentils')).toHaveCount(1);
    await expect(p.getByRole('checkbox')).toHaveCount(3);
    await settled(p);
  }
  assert.equal(cloud.sheets.rows.length, acknowledged);
  const entries = cloud.sheets.rows.slice(1).map(([raw]) => JSON.parse(raw));
  assert.equal(entries.length, 9);
  assert.equal(new Set(entries.map((r) => r.device)).size, 3);
  assert.equal(new Set(entries.map((r) => r.device + ':' + r.n)).size, 9);
  console.log(
    'Three devices on two accounts agreed on three purchases after nine distinct changes. The late WebKit edit could not revive removed tea.',
  );
} finally {
  try {
    await cloud.close();
  } finally {
    await Promise.all(browsers.map((b) => b.close()));
  }
}
