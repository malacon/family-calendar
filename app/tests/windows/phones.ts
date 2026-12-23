import type { Page } from '@playwright/test';
import { test as base } from '../google.ts';
import { expect, button, top, action, field } from './fixtures.ts';

export const test = base.extend<{ phone: Page; guest: Page }>({
  channel: async ({ browserName }, use) => {
    await use(browserName === 'chromium' ? 'msedge' : undefined);
  },
  phone: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(10000);
    await use(page);
    expect(errors).toEqual([]);
  },
  guest: async ({ browser }, use) => {
    const page = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true });
    page.setDefaultTimeout(10000);
    try {
      await use(page);
    } finally {
      await page.close();
    }
  },
});

export async function offerPairing(wall: Page) {
  await button(wall, 'Settings').click();
  await top(wall)
    .getByRole('button', { name: /^Phone companion/ })
    .click();
  await action(wall, 'Start sharing').click();
  await expect(top(wall).getByRole('img', { name: 'Scan to open the companion' })).toBeVisible();
  const address = await top(wall).getByLabel('Companion address').innerText();
  expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
  return address;
}

export async function pair(wall: Page, phone: Page, address: string, photos = false) {
  await phone.goto(address);
  await phone.getByLabel('Device name').fill('Kitchen phone');
  await button(phone, 'Request pairing').click();
  const code = phone.getByLabel('Pairing code');
  await expect(code).toHaveText(/^\d{6}$/);
  await expect(top(wall).getByLabel('Pairing code')).toHaveText(await code.innerText());
  await expect(top(wall)).toContainText('Kitchen phone');
  if (photos) await field(wall, 'Allow recipe and album photos').check();
  await action(wall, 'Approve device').click();
}

// iPhone copies cookies once at Add to Home Screen. The icon starts with
// its own storage, service worker and browser locks.
export async function openIcon(tab: Page, icon: Page) {
  await icon.context().addCookies(await tab.context().cookies(tab.url()));
  await icon.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await icon.goto(tab.url());
}
