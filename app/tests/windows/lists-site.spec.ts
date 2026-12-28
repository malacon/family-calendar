import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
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

test('the shared Family lists site needs no Google project from a household', async ({ page }, info) => {
  const folder = info.outputPath();
  await build(project, folder);
  await page.route(/^https:/, async (route) => {
    const url = new URL(route.request().url());
    if (url.origin + '/' !== site) return route.abort();
    const name = url.pathname.slice(1) || 'index.html';
    await route.fulfill({
      body: await readFile(path.join(folder, 'site', name)),
      contentType: types[name.split('.').at(-1)!] ?? 'application/octet-stream',
    });
  });
  await page.goto(site);
  await expect(button(page, 'Continue with Google')).toBeEnabled();
  await expect(page.getByText('Google setup')).toHaveCount(0);
  await expect(page.getByText(/Check with the owner/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
    'href',
    'https://craigbaker.dev/familycalendar/privacy',
  );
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
