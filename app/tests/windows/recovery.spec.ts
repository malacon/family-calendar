import { copyFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCalendar } from '../../src/domain/model.ts';
import { test, expect, action, button, household, setting } from './fixtures.ts';

test('a damaged household can be left safely on startup and during a profile switch', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p, 'Magnolia House');
  const data = path.join(folder, 'Data');
  const personal = path.join(data, 'family.json');
  const broken = '{"household":"Magnolia House"';
  const sample = await readFile(path.join(data, 'demo.json'), 'utf8');
  await writeFile(personal, broken);
  p = await calendar.restart();
  await button(p, 'Open Demo instead').click();
  await expect(p.locator('.demo-mark')).toBeVisible();
  expect(await readFile(personal, 'utf8')).toBe(broken);
  expect(await readFile(path.join(data, 'demo.json'), 'utf8')).toBe(sample);
  await button(p, 'Settings').click();
  await action(p, 'Use my household').click();
  await button(p, 'Go back').click();
  await expect(p.locator('.demo-mark')).toBeVisible();
  expect(await readFile(personal, 'utf8')).toBe(broken);
  p = await calendar.restart();
  await expect(p.locator('.demo-mark')).toBeVisible();
});

test('fresh samples need explicit confirmation if the only Demo file is broken', async ({
  calendar,
  folder,
}) => {
  const data = path.join(folder, 'Data');
  const sample = path.join(data, 'demo.json');
  const broken = 'incomplete sample data';
  await writeFile(sample, broken);
  const p = await calendar.restart();
  await button(p, 'Review a fresh Demo').click();
  await expect(p.getByText(/fresh sample plans/)).toBeVisible();
  await expect(button(p, 'Open my household')).toHaveCount(0);
  await button(p, 'Cancel').click();
  expect(await readFile(sample, 'utf8')).toBe(broken);
  await button(p, 'Review a fresh Demo').click();
  await button(p, 'Replace with this copy').click();
  await expect(p.locator('.demo-mark')).toBeVisible();
  expect(parseCalendar(await readFile(sample, 'utf8')).events.length).toBeGreaterThan(0);
  expect(await readFile(path.join(data, 'Recovery', 'demo-previous.json'), 'utf8')).toBe(broken);
});

test('all eight recovery options and the household switch are reachable on a short display', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p, 'Magnolia House');
  await button(p, 'Settings').click();
  await setting(p, 'Switch to demo');
  await expect(p.locator('.demo-mark')).toBeVisible();
  const data = path.join(folder, 'Data');
  const demo = path.join(data, 'demo.json');
  const personal = await readFile(path.join(data, 'family.json'), 'utf8');
  for (const key of ['previous', ...Array.from({ length: 7 }, (_, i) => '2022-03-0' + (i + 1))]) {
    await copyFile(demo, path.join(data, 'Recovery', 'demo-' + key + '.json'));
  }
  await writeFile(demo, 'incomplete');
  p = await calendar.restart();
  await p.setViewportSize({ width: 960, height: 540 });
  const options = p.locator('.recovery-history button');
  await expect(options).toHaveCount(8);
  await expect(button(p, 'Try again')).toBeInViewport();
  await options.last().click();
  await expect(button(p, 'Replace with this copy')).toBeInViewport();
  await button(p, 'Cancel').click();
  await button(p, 'Open my household').click();
  await expect(p.locator('.home-heading')).toContainText('Magnolia House');
  expect(await readFile(demo, 'utf8')).toBe('incomplete');
  expect(await readFile(path.join(data, 'family.json'), 'utf8')).toBe(personal);
});
