import { copyFile, mkdir, readFile, readdir, rename, rmdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, action, button, field, household, nav, top } from './fixtures.ts';
import { parseCalendar } from '../../src/domain/model.ts';

test('a blocked write keeps the draft and the original file, then recovers on retry', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  const file = path.join(folder, 'Data', 'demo.json');
  const before = await readFile(file, 'utf8');
  const blocker = path.join(folder, 'Data', 'Recovery', 'demo-previous.json');
  await mkdir(blocker);
  await nav(p, 'Lists');
  await button(p, 'List').click();
  await field(p, 'List name').fill('Recover this list');
  await action(p, 'Create list').click();
  await expect(top(p).getByRole('alert')).toBeVisible();
  await expect(field(p, 'List name')).toHaveValue('Recover this list');
  expect(await readFile(file, 'utf8')).toBe(before);
  await rmdir(blocker);
  await action(p, 'Create list').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  const restored = parseCalendar(await readFile(file, 'utf8'));
  expect(restored.lists.filter((e) => e.name === 'Recover this list')).toHaveLength(1);
  expect(await readFile(blocker, 'utf8')).toBe(before);
  expect((await readdir(path.dirname(file))).some((name) => name.endsWith('.tmp'))).toBe(false);
});

test('a damaged calendar never silently reseeds and can recover from the last good save', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  const file = path.join(folder, 'Data', 'demo.json');
  await nav(p, 'Lists');
  await button(p, 'List').click();
  await field(p, 'List name').fill('Keep this list');
  await action(p, 'Create list').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await nav(p, 'Home');
  await p.getByRole('checkbox', { name: /Unload dishwasher/ }).click();
  await expect(p.locator('.home-chores')).toContainText('2 of 3 done');
  await writeFile(file, '{"broken data":"');
  p = await calendar.restart();
  await expect(p.getByText('This calendar file could not be read.')).toBeVisible();
  expect(await readFile(file, 'utf8')).toBe('{"broken data":"');
  await p.getByRole('button', { name: /Previous save/ }).click();
  await button(p, 'Replace with this copy').click();
  await expect(p.getByRole('navigation')).toBeVisible();
  const restored = parseCalendar(await readFile(file, 'utf8'));
  expect(restored.lists.some((e) => e.name === 'Keep this list')).toBe(true);
});

test('daily history keeps seven snapshots, plus the immediately previous save', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  const file = path.join(folder, 'Data', 'demo.json');
  const history = path.join(folder, 'Data', 'Recovery');
  for (let i = 1; i <= 9; i++) {
    await copyFile(file, path.join(history, 'demo-2022-01-0' + i + '.json'));
  }
  await p.getByRole('checkbox', { name: /Unload dishwasher/ }).click();
  await expect(p.locator('.home-chores')).toContainText('2 of 3 done');
  const files = await readdir(history);
  expect(files).toHaveLength(8);
  expect(files).toContain('demo-previous.json');
  expect(files).not.toContain('demo-2022-01-03.json');
  await button(p, 'Settings').click();
  await top(p).getByText('Backup & recovery').click();
  await top(p)
    .getByText(/Previous save/)
    .click();
  await action(p, 'Restore').click();
  await expect(p.locator('.home-chores')).toContainText('1 of 3 done');
});

test('export and restore a local album with its source calendar, caption and photo bytes', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p);
  await nav(p, 'Photos');
  await button(p, 'Manage album').click();
  await top(p)
    .locator('input[type=file]')
    .setInputFiles([path.resolve('assets/lake.jpg'), path.resolve('assets/peaks.jpg')]);
  await expect(top(p).getByRole('status')).toContainText('2 photos added');
  await expect(top(p).getByRole('checkbox', { name: 'Include sample landscapes' })).not.toBeChecked();
  await top(p).locator('.photo-list button').first().click();
  await field(p, 'Caption (optional)').fill('Hiking day');
  await action(p, 'Save').click();
  await expect(top(p)).toHaveAccessibleName('Photo album');
  await action(p, 'Play slideshow').click();
  await expect(p.locator('.caption')).toHaveText('Hiking day');
  await button(p, 'Pause slideshow').click();
  await button(p, 'Next photo').click();
  await expect(p.locator('.caption')).toHaveCount(0);
  await button(p, 'Previous photo').click();
  await expect(p.locator('.caption')).toHaveText('Hiking day');
  await button(p, 'Back to Home').click();
  await button(p, 'Settings').click();
  await top(p).getByText('Backup & recovery').click();
  await action(p, 'Save backup').click();
  await expect(top(p).getByRole('status')).toHaveText('Backup saved.');
  const backup = path.join(folder, 'transfer.familycalendar');
  expect((await stat(backup)).size).toBeGreaterThan(100000);
  await action(p, 'Close').click();
  await expect(top(p)).toHaveAccessibleName('Settings');
  await action(p, 'Close').click();
  const dataPath = path.join(folder, 'Data', 'family.json');
  const before = parseCalendar(await readFile(dataPath, 'utf8'));
  const photo = path.join(folder, 'Data', 'Pictures', before.photos[0].id + '.jpg');
  const bytes = await readFile(photo);
  await rename(photo, path.join(folder, 'removed.jpg'));
  await nav(p, 'Lists');
  await button(p, 'List').click();
  await field(p, 'List name').fill('Added after export');
  await action(p, 'Create list').click();
  await expect(p.getByText('Added after export').first()).toBeVisible();
  await nav(p, 'Home');
  await button(p, 'Settings').click();
  await top(p).getByText('Backup & recovery').click();
  await action(p, 'Restore file').click();
  await expect(top(p)).toContainText('2 photos');
  await action(p, 'Restore').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  expect((await readFile(photo)).equals(bytes)).toBe(true);
  expect(parseCalendar(await readFile(dataPath, 'utf8'))).toEqual(before);
  p = await calendar.restart();
  await expect(p.locator('.today-panel')).toContainText('No events planned');
  await nav(p, 'Photos');
  await expect(p.locator('.caption')).toHaveText('Hiking day');
  await expect
    .poll(() => p.locator('.slide').evaluate((img) => (img as HTMLImageElement).naturalWidth))
    .toBe(1100);
});

test('invalid backup cannot replace a good calendar', async ({ calendar, folder }) => {
  const p = calendar.page;
  const dataPath = path.join(folder, 'Data', 'demo.json');
  const current = await readFile(dataPath, 'utf8');
  await writeFile(path.join(folder, 'transfer.familycalendar'), 'Not a calendar');
  await button(p, 'Settings').click();
  await top(p).getByText('Backup & recovery').click();
  await action(p, 'Restore file').click();
  await expect(top(p).getByRole('alert')).toBeVisible();
  expect(await readFile(dataPath, 'utf8')).toBe(current);
  // A failed parser should release the file immediately so it can be moved or replaced.
  await rename(path.join(folder, 'transfer.familycalendar'), path.join(folder, 'bad-export'));
});

test('a fresh PC can restore a household directly, without placing it in Demo', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p, 'Orchard House');
  await nav(p, 'Lists');
  await button(p, 'List').click();
  await field(p, 'List name').fill('Welcome home');
  await action(p, 'Create list').click();
  await nav(p, 'Home');
  await button(p, 'Settings').click();
  await top(p).getByText('Backup & recovery').click();
  await action(p, 'Save backup').click();
  await expect(top(p).getByRole('status')).toHaveText('Backup saved.');
  // Simulate a fresh profile, leaving the exported backup outside of Data.
  await rename(path.join(folder, 'Data'), path.join(folder, 'old-profile'));
  p = await calendar.restart();
  await button(p, 'Settings').click();
  await top(p).getByText('Backup & recovery').click();
  await action(p, 'Restore file').click();
  await expect(top(p).getByRole('alert')).toContainText('household backup');
  await action(p, 'Close').click();
  await action(p, 'Use my household').click();
  await action(p, 'Restore a household backup').click();
  await expect(top(p)).toContainText('Orchard House');
  await action(p, 'Cancel').click();
  await expect(top(p)).toHaveAccessibleName('Set up your household');
  expect(await readdir(path.join(folder, 'Data'))).not.toContain('family.json');
  await action(p, 'Restore a household backup').click();
  await action(p, 'Restore').click();
  await expect(p.locator('.home-heading')).toContainText('Orchard House');
  await nav(p, 'Lists');
  await expect(p.getByText('Welcome home').first()).toBeVisible();
  expect(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8')).toEqual(
    await readFile(path.join(folder, 'old-profile', 'family.json'), 'utf8'),
  );
  expect(await readFile(path.join(folder, 'Data', 'demo.json'), 'utf8')).not.toContain('Welcome home');
});

test('a broken profile selector and a missing calendar with only a daily copy both recover', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await household(p, 'Juniper');
  await nav(p, 'Lists');
  await button(p, 'List').click();
  await field(p, 'List name').fill('Household list');
  await action(p, 'Create list').click();
  await expect(p.getByText('Household list').first()).toBeVisible();
  const data = path.join(folder, 'Data');
  await writeFile(path.join(data, 'active.txt'), 'lost preference');
  p = await calendar.restart();
  await expect(p.locator('.home-heading')).toContainText('Juniper');
  await button(p, 'Settings').click();
  await action(p, 'Switch to demo').click();
  await expect(p.locator('.demo-mark')).toBeVisible();
  await rename(path.join(data, 'family.json'), path.join(folder, 'moved-calendar'));
  await rename(path.join(data, 'Recovery', 'family-previous.json'), path.join(folder, 'moved-previous'));
  await button(p, 'Settings').click();
  await action(p, 'Use my household').click();
  await expect(p.getByText(/calendar file is missing/)).toBeVisible();
  await button(p, 'Go back').click();
  await expect(p.locator('.demo-mark')).toBeVisible();
  await button(p, 'Settings').click();
  await action(p, 'Use my household').click();
  await p.getByRole('button', { name: /Daily copy/ }).click();
  await button(p, 'Replace with this copy').click();
  await expect(p.locator('.home-heading')).toContainText('Juniper');
  p = await calendar.restart();
  await expect(p.locator('.home-heading')).toContainText('Juniper');
});

test('a damaged JPEG does not replace a good export, and adding the original again repairs it', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  const transfer = path.join(folder, 'transfer.familycalendar');
  const upload = async () => {
    await nav(p, 'Photos');
    await action(p, 'Manage album').click();
    await top(p).locator('input[type=file]').setInputFiles(path.resolve('assets/peaks.jpg'));
    await expect(top(p).getByRole('status')).toContainText(/added|Already/);
    await action(p, 'Close').click();
  };
  const saveCopy = async () => {
    await button(p, 'Settings').click();
    await top(p).getByText('Backup & recovery').click();
    await action(p, 'Save backup').click();
  };
  await upload();
  await saveCopy();
  await expect(top(p).getByRole('status')).toHaveText('Backup saved.');
  const before = await readFile(transfer);
  const photos = path.join(folder, 'Data', 'Pictures');
  const image = path.join(photos, (await readdir(photos))[0]);
  const bytes = await readFile(image);
  const broken = Buffer.from(bytes);
  broken[broken.length - 20] ^= 0xff;
  await writeFile(image, broken);
  await action(p, 'Save backup').click();
  await expect(top(p).getByRole('alert')).toContainText('picture is missing or damaged');
  await expect(top(p).getByRole('status')).toHaveCount(0);
  expect((await readFile(transfer)).equals(before)).toBe(true);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await upload();
  expect((await readFile(image)).equals(bytes)).toBe(true);
  await saveCopy();
  await expect(top(p).getByRole('status')).toHaveText('Backup saved.');
});
