import { test as base, expect, type Page } from '@playwright/test';
import { clearTestFolder, launchNative, testFolder } from '../native.ts';

type Fixture = {
  folder: string;
  calendar: {
    page: Page;
    restart: (crash?: boolean) => Promise<Page>;
    errors: string[];
  };
};
export const test = base.extend<Fixture>({
  folder: async ({}, use) => {
    const folder = await testFolder();
    try {
      await use(folder);
    } finally {
      await clearTestFolder(folder);
    }
  },
  calendar: async ({ folder }, use, info) => {
    let app = await launchNative(folder);
    const errors: string[] = [];
    try {
      await app.page.getByRole('navigation').waitFor();
      await use({
        get page() {
          return app.page;
        },
        get errors() {
          return [...errors, ...app.errors];
        },
        async restart(crash = false) {
          errors.push(...app.errors);
          if (crash) {
            const exited = new Promise<void>((resolve) => app.child.once('exit', () => resolve()));
            app.child.kill();
            await exited;
          }
          await app.close();
          app = await launchNative(folder);
          return app.page;
        },
      });
      expect([...errors, ...app.errors]).toEqual([]);
    } finally {
      if (info.status !== info.expectedStatus && !app.page.isClosed()) {
        const image = await app.page.screenshot({ timeout: 4000 }).catch(() => undefined);
        if (image) await info.attach('Screen on failure', { body: image, contentType: 'image/png' });
      }
      await app.close();
    }
  },
});
export { expect };

export const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
export const top = (p: Page) => p.locator('dialog[open]').last();
export const action = (p: Page, name: string) => top(p).getByRole('button', { name, exact: true });
export const field = (p: Page, label: string) => top(p).getByLabel(label, { exact: true });
const settings = {
  Household: [
    'Family members',
    'Name & servings',
    'Weather location',
    'Dedicated display',
    'Updates',
    'Administrator PIN',
  ],
  Display: ['Opening view', 'Awake hours', 'Slideshow timing', 'Photo album', 'Voice commands'],
  Phones: ['Phone companion', 'Paired devices', 'Family lists', 'Grocery activity'],
  Connections: ['Google calendars', 'Calendar links', 'Google Drive', 'Cookbook reader'],
  'Backup & demo': ['Backup & recovery', 'Earlier on this PC', 'Switch to demo', 'Reset demo'],
};
export const section = (p: Page, name: keyof typeof settings) =>
  top(p)
    .getByRole('group', { name: 'Settings sections' })
    .getByRole('button', { name: new RegExp('^' + name) });
// Open one row from Settings, starting with whichever section holds it.
export async function setting(p: Page, name: string) {
  const [group] = Object.entries(settings).find(([, rows]) => rows.includes(name))!;
  await section(p, group as keyof typeof settings).click();
  await top(p)
    .getByRole('region', { name: group, exact: true })
    .getByRole('button', { name: new RegExp('^' + name) })
    .click();
}
// Clock and week start save on tap.
export async function choose(p: Page, title: string, choice: string) {
  await section(p, 'Display').click();
  const option = top(p)
    .getByRole('group', { name: title, exact: true })
    .getByRole('button', { name: choice, exact: true });
  await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
}
export const nav = (p: Page, name: string) =>
  p.getByRole('navigation').getByRole('button', { name, exact: true }).click();
export async function tap(p: Page, x: number, y: number) {
  const session = await p.context().newCDPSession(p);
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await session.detach();
  }
}
export async function freeze(p: Page, time = '2026-12-22T10:15:00') {
  await p.clock.install({ time: new Date(time) });
  await p.reload();
  await p.getByRole('navigation').waitFor();
  await p.clock.pauseAt(new Date(new Date(time).getTime() + 5000));
}
export async function household(p: Page, name = 'Our household', names = ['Alex', 'Devon']) {
  await button(p, 'Settings').click();
  await action(p, 'Use my household').click();
  await field(p, 'Household name').fill(name);
  for (const [i, person] of names.entries()) {
    if (i) await action(p, 'Add person').click();
    await field(p, 'Person ' + (i + 1)).fill(person);
  }
  await action(p, 'Create household').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.home-heading')).toContainText(name);
}
