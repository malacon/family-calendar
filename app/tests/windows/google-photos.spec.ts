import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test, photosScope } from '../google.ts';
import { expect, top, action, nav, household, field } from './fixtures.ts';

test('Google Photos Picker imports only the selected pictures, protects offline copies, and closes its session', async ({
  calendar,
  google,
  folder,
}) => {
  let p = calendar.page;
  await household(p);
  await nav(p, 'Photos');
  await action(p, 'Manage album').click();
  await action(p, 'Google Photos').click();
  await action(p, 'Choose client file').click();
  await expect(top(p)).toContainText('offline');
  await expect(top(p)).toContainText('backups');
  await action(p, 'Choose in Google Photos').click();
  await expect(top(p)).toHaveAccessibleName('Photo album', { timeout: 15000 });
  await expect(top(p).getByRole('status')).toContainText('2 Google photos');
  await expect(top(p).getByRole('status')).toContainText('1 skipped');
  await expect(top(p).locator('.photo-list button')).toHaveCount(2);
  expect(google.scopes).toBe(photosScope);
  expect(
    google.requests.filter((r) => r.method === 'DELETE' && r.url.pathname === '/v1/sessions/pick-id'),
  ).toHaveLength(1);
  expect(google.requests.filter((r) => r.url.host === 'lh3.googleusercontent.com')).toHaveLength(3);
  const state = await readFile(path.join(folder, 'Data', 'family.json'), 'utf8');
  expect(state).not.toContain('personal-original');
  expect(state).not.toContain('googleusercontent.com');
  expect(state).not.toContain('fake-access-');
  expect(JSON.parse(state).photos).toHaveLength(0);
  expect(await readdir(path.join(folder, 'Data', 'Pictures'))).toHaveLength(0);
  const dir = path.join(folder, 'Google', 'Pictures');
  const files = await readdir(dir);
  expect(files).toHaveLength(2);
  for (const file of files) {
    const bytes = await readFile(path.join(dir, file));
    expect(bytes[0] === 255 && bytes[1] === 216).toBe(false);
  }
  p = await calendar.restart();
  await nav(p, 'Photos');
  await expect(top(p).locator('.slide')).toHaveAttribute('src', /^https:\/\/album\.calendar\.example\//);
  await expect
    .poll(() =>
      top(p)
        .locator('.slide')
        .evaluate((e) => (e as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  expect(google.pickCount).toBe(1);
});

test('a private caption survives restart and removing a Google picture deletes its protected copy only', async ({
  calendar,
  google,
  folder,
}) => {
  let p = calendar.page;
  google.photoNames = ['lake'];
  await household(p);
  await nav(p, 'Photos');
  await action(p, 'Manage album').click();
  await top(p).locator('input[type=file]').setInputFiles('assets/forest.jpg');
  await expect(top(p).getByRole('status')).toHaveText('1 photo added');
  await action(p, 'Google Photos').click();
  await action(p, 'Choose client file').click();
  await action(p, 'Choose in Google Photos').click();
  await expect(top(p).locator('.photo-list button')).toHaveCount(2);
  await action(p, 'Edit Google photo').click();
  await field(p, 'Caption (optional)').fill('At the lake');
  await action(p, 'Save').click();
  await expect(action(p, 'Edit At the lake')).toBeVisible();
  p = await calendar.restart();
  await nav(p, 'Photos');
  await action(p, 'Manage album').click();
  await action(p, 'Edit At the lake').click();
  await action(p, 'Delete').click();
  await expect(top(p)).toContainText('Google Photos');
  await action(p, 'Remove').click();
  await expect(top(p).locator('.photo-list button')).toHaveCount(1);
  expect(await readdir(path.join(folder, 'Google', 'Pictures'))).toHaveLength(0);
  expect(await readdir(path.join(folder, 'Data', 'Pictures'))).toHaveLength(1);
  expect(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8')).not.toContain('At the lake');
  expect(
    google.requests.filter((r) => r.method === 'DELETE' && !r.url.pathname.startsWith('/v1/sessions/')),
  ).toHaveLength(0);
});

test('replacing the Google selection is all-or-nothing and does not replace file imports', async ({
  calendar,
  google,
  folder,
}) => {
  const p = calendar.page;
  google.photoNames = ['lake', 'forest'];
  await household(p);
  await nav(p, 'Photos');
  await action(p, 'Manage album').click();
  await top(p).locator('input[type=file]').setInputFiles('assets/pasta.jpg');
  await expect(top(p).getByRole('status')).toHaveText('1 photo added');
  await action(p, 'Google Photos').click();
  await action(p, 'Choose client file').click();
  await action(p, 'Choose in Google Photos').click();
  await expect(top(p).locator('.photo-list button')).toHaveCount(3);
  const dir = path.join(folder, 'Google', 'Pictures');
  const before = await readdir(dir);
  await action(p, 'Google Photos').click();
  await top(p).getByRole('checkbox', { name: 'Replace the Google selection' }).check();
  google.photoNames = ['peaks', 'unavailable'];
  await action(p, 'Choose in Google Photos').click();
  await expect(top(p).getByRole('alert')).toBeVisible();
  expect(await readdir(dir)).toEqual(before);
  google.photoNames = ['peaks'];
  await action(p, 'Choose in Google Photos').click();
  await expect(top(p).locator('.photo-list button')).toHaveCount(2);
  await expect(top(p).getByRole('button', { name: 'Edit photo', exact: true })).toHaveCount(1);
  const after = await readdir(dir);
  expect(after).toHaveLength(1);
  expect(before).not.toContain(after[0]);
  expect(
    google.requests.filter((r) => r.method === 'DELETE' && r.url.pathname === '/v1/sessions/pick-id'),
  ).toHaveLength(3);
});

test('restart removes uncommitted pictures from an interrupted import but keeps the previous selection', async ({
  calendar,
  folder,
  google,
}) => {
  let p = calendar.page;
  await household(p);
  await nav(p, 'Photos');
  await action(p, 'Manage album').click();
  await action(p, 'Google Photos').click();
  await action(p, 'Choose client file').click();
  google.photoNames = ['peaks'];
  await action(p, 'Choose in Google Photos').click();
  await expect(top(p).locator('.photo-list button')).toHaveCount(1);
  const dir = path.join(folder, 'Google', 'Pictures');
  const original = await readdir(dir);
  let resume!: () => void;
  google.photoNames = ['lake', 'forest'];
  google.holdForest = new Promise<void>((resolve) => {
    resume = resolve;
  });
  try {
    await action(p, 'Google Photos').click();
    await top(p).getByRole('checkbox', { name: 'Replace the Google selection' }).check();
    await action(p, 'Choose in Google Photos').click();
    await expect(top(p)).toContainText('Preparing photo 2 of 2');
    await expect.poll(() => readdir(dir)).toHaveLength(2);
    p = await calendar.restart(true);
  } finally {
    resume();
  }
  await nav(p, 'Photos');
  await action(p, 'Manage album').click();
  await expect(top(p).locator('.photo-list button')).toHaveCount(1);
  await expect.poll(() => readdir(dir), { timeout: 2300 }).toEqual(original);
});
