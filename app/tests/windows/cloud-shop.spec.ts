import { expect } from '@playwright/test';
import { test } from './phones.ts';
import { button } from './fixtures.ts';
import { openSheet, shoppingCloud } from '../shop.ts';

test('two Google accounts share groceries while Windows is off and keep offline edits after a reload', async ({
  browser,
}) => {
  const cloud = await shoppingCloud();
  try {
    const first = await cloud.phone(browser, 'parent');
    const second = await cloud.phone(browser, 'member');
    await openSheet(first);
    await openSheet(second);
    await first.getByLabel('Grocery item').fill('Milk');
    await button(first, 'Add item').click();
    await expect(first.getByRole('status')).toHaveText('Synced');
    const milk = second.getByRole('checkbox', { name: 'Milk' });
    await expect(milk).toBeVisible({ timeout: 13000 });
    await expect(second.getByText('Available offline')).toBeVisible();
    await cloud.stopHosting();
    cloud.sheets.offlineAccounts.add('member');
    await second.context().setOffline(true);
    await milk.check();
    await expect(second.getByRole('status')).toContainText('1 pending');
    await expect(second.getByText('Available offline')).toBeVisible();
    // Firefox and WebKit on Windows fail navigation during offline emulation.
    // The site is shut down and this account cannot reach the simulated API.
    if (browser.browserType().name() !== 'chromium') await second.context().setOffline(false);
    await second.reload();
    await expect(milk).toBeChecked();
    await button(first, 'Edit Milk').click();
    await first.getByLabel('Item quantity').fill('2 cartons');
    await button(first, 'Save changes').click();
    await expect(first.getByRole('status')).toHaveText('Synced');
    cloud.sheets.offlineAccounts.delete('member');
    await second.context().setOffline(false);
    await button(second, 'Continue with Google').click();
    await expect(second.getByText('2 cartons')).toBeVisible();
    await expect(first.getByRole('checkbox', { name: 'Milk' })).toBeChecked({ timeout: 13000 });
    expect([...cloud.sheets.writers].sort()).toEqual(['member', 'parent']);
    expect(JSON.stringify(cloud.sheets.rows)).not.toContain('sample-private-');
    const storage = JSON.stringify(await second.context().storageState({ indexedDB: true }));
    expect(storage).not.toContain('sample-private-');
    expect(storage).not.toContain('family-calendar.browser');
  } finally {
    await cloud.close();
  }
});
test('creating a sheet, retrying a lost append and refusing a different account preserve the local trip', async ({
  browser,
}) => {
  const cloud = await shoppingCloud();
  try {
    const p = await cloud.phone(browser, 'parent');
    await button(p, 'Continue with Google').click();
    await button(p, 'Create shopping sheet').click();
    await button(p, 'Use this shopping sheet').click();
    await expect(p.getByRole('status')).toHaveText('Synced');
    expect(cloud.sheets.created).toBe(true);
    cloud.sheets.lost = true;
    await p.getByLabel('Grocery item').fill('Pasta');
    await button(p, 'Add item').click();
    await expect(p.getByRole('status')).toContainText('1 pending');
    await expect(p.getByRole('alert')).toBeVisible();
    await button(p, 'Sync now').click();
    await expect(p.getByRole('status')).toHaveText('Synced');
    expect(cloud.sheets.rows).toHaveLength(2);
    cloud.sheets.revoked = true;
    await p.getByRole('checkbox', { name: 'Pasta' }).check();
    await expect(p.getByRole('status')).toContainText('Sign in · 1 pending');
    cloud.sheets.revoked = false;
    cloud.sheets.switchAccount = true;
    await button(p, 'Continue with Google').click();
    await expect(p.getByRole('alert')).toContainText('not been sent');
    expect(cloud.sheets.rows).toHaveLength(2);
    await p.reload();
    await expect(p.getByRole('checkbox', { name: 'Pasta' })).toBeChecked();
    cloud.sheets.switchAccount = false;
    await button(p, 'Continue with Google').click();
    await expect(p.getByRole('status')).toHaveText('Synced');
    expect(cloud.sheets.rows).toHaveLength(3);
    await p.getByText('Sharing & account').click();
    await button(p, 'End Google session').click();
    p.once('dialog', (d) => d.accept());
    await button(p, 'Forget shopping list').click();
    await expect(p.getByRole('heading', { name: 'Your groceries, anywhere' })).toBeVisible();
    expect(JSON.stringify(await p.context().storageState({ indexedDB: true }))).not.toContain('Pasta');
  } finally {
    await cloud.close();
  }
});
test('a broadly shared file cannot receive new purchases and local changes survive the pause', async ({
  browser,
}) => {
  const cloud = await shoppingCloud();
  try {
    const buyer = await cloud.phone(browser, 'parent');
    await openSheet(buyer);
    cloud.sheets.publicLink = true;
    await buyer.getByLabel('Grocery item').fill('Birthday candles');
    await button(buyer, 'Add item').click();
    await expect(buyer.getByRole('alert')).toContainText('named people');
    expect(cloud.sheets.rows).toHaveLength(1);
    await buyer.reload();
    await expect(buyer.getByRole('checkbox', { name: 'Birthday candles' })).toBeVisible();
    cloud.sheets.publicLink = false;
    await button(buyer, 'Continue with Google').click();
    await expect(buyer.getByRole('status')).toHaveText('Synced');
    expect(cloud.sheets.rows).toHaveLength(2);
  } finally {
    await cloud.close();
  }
});

test('ending Google access during a read stops the pending upload and leaves the phone copy intact', async ({
  browser,
}) => {
  const cloud = await shoppingCloud();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    const p = await cloud.phone(browser, 'parent');
    await openSheet(p);
    await expect(p.getByRole('status')).toHaveText('Synced');
    let started = false;
    cloud.sheets.waitForRead = () => {
      started = true;
      return gate;
    };
    await p.getByLabel('Grocery item').fill('Flour');
    await button(p, 'Add item').click();
    await expect.poll(() => started).toBe(true);
    await p.getByText('Sharing & account').click();
    await button(p, 'End Google session').click({ timeout: 2800 });
    await expect(p.getByRole('status')).toContainText('Sign in · 1 pending');
    release();
    await p.reload();
    await expect(p.getByRole('checkbox', { name: 'Flour' })).toBeVisible();
    expect(cloud.sheets.rows).toHaveLength(1);
    await button(p, 'Continue with Google').click();
    await expect(p.getByRole('status')).toHaveText('Synced');
    expect(cloud.sheets.rows).toHaveLength(2);
  } finally {
    release();
    await cloud.close();
  }
});
