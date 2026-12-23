import type { Page } from '@playwright/test';
import { test, offerPairing, pair } from './phones.ts';
import { action, button, expect, household } from './fixtures.ts';
import { shoppingCloud, openSheet } from '../shop.ts';

// Intercept writes in this browser only. Never touch the computer's clipboard.
async function captureClipboard(page: Page) {
  const copies: string[] = [];
  await page.exposeFunction('testCopy', (text: string) => {
    copies.push(text);
  });
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: Reflect.get(window, 'testCopy') },
    });
  });
  return copies;
}

test('Google setup copies the exact origin and website rule even when the app lives in a subfolder', async ({
  browser,
}) => {
  const cloud = await shoppingCloud();
  try {
    const p = await cloud.phone(browser, 'parent');
    const copies = await captureClipboard(p);
    await expect(button(p, 'Continue with Google')).toBeEnabled();
    await p.getByText('Google setup', { exact: true }).click();
    await p.getByLabel('Picker browser key').fill('private-value-should-never-be-copied');
    await button(p, 'Copy origin').click();
    await expect(p.getByText('Origin copied.', { exact: true })).toBeVisible();
    await button(p, 'Copy website rule').click();
    await expect(p.getByText('Website rule copied.', { exact: true })).toBeVisible();
    expect(copies).toEqual([cloud.origin, cloud.origin + '/*']);
    await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await button(p, 'Copy origin').click();
    await expect(p.getByText('Select the address above and copy it.')).toBeVisible();
    await expect(p.getByText(cloud.origin, { exact: true })).toBeVisible();
    expect(copies).toHaveLength(2);
  } finally {
    await cloud.close();
  }
});

test('the paired phone copies only the Google redirect and leaves the client choice untouched', async ({
  calendar,
  phone,
}) => {
  const wall = calendar.page;
  await household(wall);
  const address = await offerPairing(wall);
  await pair(wall, phone, address);
  await action(wall, 'Allow setup on Kitchen phone').click();
  await action(wall, 'Allow for 10 minutes').click();
  await action(wall, 'Close').click();
  await action(wall, 'Close').click();
  await button(phone, 'Household setup').click();
  await button(phone, 'Connect calendars on this phone').click();
  await expect(phone.getByLabel('Web client file')).toBeVisible();
  const copies = await captureClipboard(phone);
  await button(phone, 'Copy redirect URI').click();
  await expect(phone.getByText('Redirect URI copied.', { exact: true })).toBeVisible();
  expect(copies).toEqual([address + 'google-return']);
  await expect(button(phone, 'Continue to Google')).toBeDisabled();
  await button(phone, 'Back to setup').click();
  await expect(button(phone, 'Finish setup')).toBeVisible();
});

test('a browser key field refuses a pasted secret and keeps damaged settings out of an offline list', async ({
  browser,
}) => {
  const cloud = await shoppingCloud();
  try {
    const p = await cloud.phone(browser, 'member');
    const login = button(p, 'Continue with Google');
    await expect(login).toBeEnabled();
    await p.getByText('Google setup', { exact: true }).click();
    const key = p.getByLabel('Picker browser key');
    await key.fill('GOCSPX-private-sample');
    await expect(login).toBeDisabled({ timeout: 2000 });
    await expect(p.getByRole('alert')).toContainText('browser key');
    await expect(p.getByRole('alert')).not.toContainText('GOCSPX');
    await key.fill('AIza' + 'x'.repeat(35));
    await openSheet(p);
    await expect(p.getByText('Available offline')).toBeVisible();
    await cloud.stopHosting();
    cloud.sheets.offlineAccounts.add('member');
    await p.context().setOffline(true);
    await p.getByLabel('Grocery item').fill('Pepper');
    await button(p, 'Add item').click();
    await expect(p.getByRole('status')).toContainText('1 pending');
    if (browser.browserType().name() !== 'chromium') await p.context().setOffline(false);
    for (const bad of [
      '{',
      JSON.stringify({
        clientId: '12345-household.apps.googleusercontent.com',
        apiKey: 'GOCSPX-private-sample',
      }),
    ]) {
      await p.evaluate((input) => localStorage.setItem('shopping.google.web', input), bad);
      await p.reload();
      await expect(p.getByRole('checkbox', { name: 'Pepper' })).toBeVisible();
      await expect(p.getByRole('status')).toContainText('1 pending');
      await expect(login).toBeDisabled();
      await expect(key).toHaveValue('');
      expect(await p.evaluate(() => localStorage.getItem('shopping.google.web'))).toBeNull();
    }
  } finally {
    await cloud.close();
  }
});
