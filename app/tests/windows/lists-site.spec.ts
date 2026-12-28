import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect, test, type Page } from '@playwright/test';
import { openSheet, shoppingCloud } from '../shop.ts';
import { button } from './fixtures.ts';

test.use({ channel: 'msedge' });
const run = promisify(execFile);
const site = 'https://lists.craigbaker.dev/';
const project = {
  clientId: '12345-household.apps.googleusercontent.com',
  apiKey: 'AIza' + 'x'.repeat(35),
};
const types: Record<string, string> = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
};
const build = async (settings: object, folder: string) => {
  const file = path.join(folder, 'project.json');
  await writeFile(file, JSON.stringify(settings));
  return run(process.execPath, ['scripts/lists-site.mjs', file, path.join(folder, 'site')]);
};

async function serveSite(page: Page, folder: string, address = site) {
  await build(project, folder);
  await page.route(/^https:/, async (route) => {
    const url = new URL(route.request().url());
    if (url.origin + '/' !== address) return route.abort();
    const name = url.pathname.slice(1) || 'index.html';
    await route.fulfill({
      body: await readFile(path.join(folder, 'site', name)),
      contentType: types[name.split('.').at(-1)!] ?? 'application/octet-stream',
    });
  });
}

test('the shared Family lists site needs no Google project from a household', async ({ page }, info) => {
  await serveSite(page, info.outputPath());
  await page.goto(site);
  await expect(button(page, 'Continue with Google')).toBeEnabled();
  await expect(page.getByText('Google setup')).toHaveCount(0);
  await expect(page.getByText(/Check with the owner/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
    'href',
    'https://craigbaker.dev/familycalendar/privacy',
  );
});

test('first sign-in becomes available after reconnecting without a reload', async ({ page }, info) => {
  await serveSite(page, info.outputPath());
  // The installed app can open offline, but its public Google settings need the network.
  await page.route(site + 'config.json', (route) => route.abort('internetdisconnected'), { times: 1 });
  await page.context().setOffline(true);
  await page.goto(site);
  const login = button(page, 'Continue with Google');
  await expect(login).toBeDisabled();
  await expect(page.getByText('Google setup')).toHaveCount(0);
  await button(page, 'My day').click();
  await page.context().setOffline(false);
  await expect(login).toBeEnabled();
  await expect(page.getByRole('heading', { name: 'Your week, on hand' })).toBeVisible();
  await expect(page.getByText('Google setup')).toHaveCount(0);
});

test('a phone can retry sign-in setup if the browser misses the reconnect', async ({ page }, info) => {
  await serveSite(page, info.outputPath());
  await page.route(site + 'config.json', (route) => route.abort('internetdisconnected'), { times: 1 });
  await page.goto(site);
  await expect(button(page, 'Continue with Google')).toBeDisabled();
  await button(page, 'Retry sign-in setup').click();
  await expect(button(page, 'Continue with Google')).toBeEnabled();
});

test('the installed app can open its first shopping sheet after an offline restart', async ({
  browser,
}) => {
  const cloud = await shoppingCloud();
  try {
    const phone = await cloud.phone(browser, 'member');
    await expect(button(phone, 'Continue with Google')).toBeEnabled();
    await phone.waitForFunction(() => !!navigator.serviceWorker.controller);
    await phone.context().setOffline(true);
    await phone.reload();
    await expect(button(phone, 'Continue with Google')).toBeDisabled();
    await phone.context().setOffline(false);
    await openSheet(phone);
    await expect(phone.getByText('Available offline')).toBeVisible();
  } finally {
    await cloud.close();
  }
});

test('late settings from a household site leave a manual setup draft alone', async ({ page }, info) => {
  const address = 'https://household.test/';
  const settings = address + 'config.json';
  await serveSite(page, info.outputPath(), address);
  await page.route(settings, (route) => route.abort('internetdisconnected'), { times: 1 });
  await page.context().setOffline(true);
  await page.goto(address);
  const client = page.getByLabel('Web client ID');
  await expect(client).toBeVisible();
  let release!: () => void;
  const pending = new Promise<void>((resolve) => (release = resolve));
  await page.route(settings, async (route) => {
    await pending;
    await route.fallback();
  });
  const request = page.waitForRequest(settings);
  await page.context().setOffline(false);
  await request;
  await client.fill('12345-draft');
  const response = page.waitForResponse(settings);
  release();
  await (await response).finished();
  await expect(client).toBeVisible();
  await expect(client).toHaveValue('12345-draft');
});

test('the shared site only accepts the two public settings', async ({}, info) => {
  const folder = info.outputPath();
  for (const settings of [
    { ...project, client_secret: 'private' },
    { ...project, apiKey: 'GOCSPX-private' },
    { clientId: project.clientId },
  ])
    await expect(build(settings, folder)).rejects.toThrow(/must hold only/);
});
