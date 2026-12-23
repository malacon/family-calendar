import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { checkScreen } from './accessibility.ts';

test.use({ channel: 'msedge' });

test('the portable setup guide works offline with its phone, cookbook, Google and privacy instructions', async ({
  page,
}) => {
  const unexpected: string[] = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) unexpected.push(r.url());
  });
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(path.resolve('.test-build', 'Start here.html')).href);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set up Family Calendar');
  await expect(page.locator('body')).toContainText('Save backup');
  await expect(page.locator('body')).toContainText('Set up on a phone');
  await expect(page.locator('main img')).toHaveCount(11);
  await page.getByText('Check the linked phone on Windows').click();
  await expect(page.getByRole('img', { name: /Kitchen phone listed once/ })).toBeVisible();
  await page.getByText('See the reader setup, confirmation and draft').click();
  await expect(page.getByRole('img', { name: /editable transcription/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /review the home address/i })).toBeVisible();
  await expect(page.locator('main')).toContainText('public DNS');
  await expect(page.locator('main')).toContainText('Remove address');
  await expect(page.locator('main')).toContainText('Private network');
  await expect(page.locator('main')).not.toContainText(/Tailscale|MagicDNS|Funnel|\.ts\.net\b/i);
  await expect(page.getByRole('img', { name: /shared shopping sheet/i })).toBeVisible();
  await expect(page.getByRole('img', { name: /assigned chores/i })).toBeVisible();
  for (const action of ['Copy redirect URI', 'Copy origin', 'Copy website rule'])
    await expect(page.locator('main')).toContainText(action);
  await expect(page.locator('main')).toContainText('Show installation code');
  await expect(page.locator('main')).toContainText('/google-return');
  await expect(page.locator('main')).toContainText('setup-offline.ps1');
  const duplicates = await page.locator('[id]').evaluateAll((els) => {
    const values = els.map((e) => e.id);
    return values.filter((v, i) => values.indexOf(v) !== i);
  });
  expect(duplicates).toEqual([]);
  expect(
    await page
      .locator('main img')
      .evaluateAll((nodes) =>
        nodes.every((img) => (img as HTMLImageElement).naturalWidth > 250 && img.getAttribute('alt')),
      ),
  ).toBeTruthy();
  await expect(page.locator('script, iframe, form')).toHaveCount(0);
  const broken = await page
    .locator('a')
    .evaluateAll((links) =>
      links
        .map((a) => a.getAttribute('href') || '')
        .filter(
          (href) =>
            !href.startsWith('https://') &&
            !(href.startsWith('#') && document.getElementById(href.slice(1))),
        ),
    );
  expect(broken).toEqual([]);
  for (const width of [320, 768, 1366]) {
    await page.setViewportSize({ width, height: 768 });
    if (width === 320) {
      const option = page.getByText('Check items off together', { exact: true });
      expect((await option.boundingBox())!.width).toBeGreaterThan(240);
      await checkScreen(page, 'Offline setup guide on a phone');
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBe(0);
  }
  const index = page.getByRole('navigation');
  await index.getByRole('link', { name: 'Pair a phone' }).click();
  await expect(page.locator(':target')).toContainText('Pair a phone');
  await index.getByRole('link', { name: 'Google setup' }).click();
  await expect(page.locator(':target')).toContainText('Set up Google');
  await index.getByRole('link', { name: 'Family lists' }).click();
  await expect(page.locator(':target')).toContainText('Family lists');
  await index.getByRole('link', { name: 'Offline tools' }).click();
  await expect(page.locator(':target')).toContainText('Offline');
  await index.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.locator(':target')).toContainText('Family Calendar privacy notice');
  await checkScreen(page, 'Offline setup guide');
  expect(unexpected).toEqual([]);
});
