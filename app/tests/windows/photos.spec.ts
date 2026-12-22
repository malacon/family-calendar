import path from 'node:path';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { test, expect, action, nav, top } from './fixtures.ts';
import { parseCalendar } from '../../src/domain/model.ts';

test('a tall photo fits the landscape frame, and a crop preference survives restart', async ({
  calendar,
}) => {
  let p = calendar.page;
  const data = await p.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 420;
    canvas.height = 870;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#536d7a';
    context.fillRect(0, 0, 420, 870);
    return canvas.toDataURL();
  });
  const portrait = {
    name: 'tall.png',
    mimeType: 'image/png',
    buffer: Buffer.from(data.split(',')[1], 'base64'),
  };
  await nav(p, 'Photos');
  await action(p, 'Manage album').click();
  const upload = () => top(p).locator('input[type=file]').setInputFiles(portrait);
  await upload();
  await expect(top(p).getByRole('status')).toHaveText('1 photo added');
  await upload();
  await expect(top(p).getByRole('status')).toHaveText('Already in your album.');
  await expect(top(p).locator('.photo-list button')).toHaveCount(1);
  await action(p, 'Play slideshow').click();
  await expect(top(p).locator('.slide')).toHaveCSS('object-fit', 'contain');
  await expect(top(p).locator('.slide-mat')).toBeVisible();
  await expect(action(p, 'Next photo')).toHaveCount(0);
  await action(p, 'Full screen').click();
  await expect(action(p, 'Exit full screen')).toBeVisible();
  await p.keyboard.press('F11');
  await expect(action(p, 'Full screen')).toBeVisible();
  await action(p, 'Manage album').click();
  await top(p)
    .getByRole('checkbox', { name: /Crop my photos/ })
    .check();
  await action(p, 'Play slideshow').click();
  await expect(top(p).locator('.slide')).toHaveCSS('object-fit', 'cover');
  p = await calendar.restart();
  await nav(p, 'Photos');
  await expect(top(p).locator('.slide')).toHaveCSS('object-fit', 'cover');
  await expect
    .poll(() =>
      top(p)
        .locator('.slide')
        .evaluate((i) => (i as HTMLImageElement).naturalHeight),
    )
    .toBe(870);
});

test('one bad file in a photo selection does not discard valid pictures or persist filenames', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  await nav(p, 'Photos');
  await action(p, 'Manage album').click();
  const file = path.join(folder, 'Data', 'demo.json');
  const before = await readFile(file, 'utf8');
  const photo = {
    name: 'trip-original.jpg',
    mimeType: 'image/jpeg',
    buffer: await readFile('assets/lake.jpg'),
  };
  const bad = { name: 'unreadable.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no picture') };
  const input = top(p).locator('input[type=file]');
  await input.setInputFiles([bad]);
  await expect(top(p).getByRole('status')).toHaveText('1 skipped');
  expect(await readFile(file, 'utf8')).toBe(before);
  await input.setInputFiles([
    photo,
    bad,
    { ...photo, name: 'same-photo.jpg' },
    { ...photo, name: 'other-original.jpg', buffer: await readFile('assets/forest.jpg') },
  ]);
  await expect(top(p).getByRole('status')).toHaveText(
    '2 photos added · 1 already in the album · 1 skipped',
  );
  await expect(top(p).locator('.photo-list button')).toHaveCount(2);
  await action(p, 'Review skipped photos').click();
  await expect(top(p)).toContainText('unreadable.jpg');
  await expect(top(p)).toContainText('could not be opened');
  await action(p, 'Close').click();
  const saved = await readFile(file, 'utf8');
  expect(saved).not.toContain('.jpg');
  expect(parseCalendar(saved).photos).toHaveLength(2);
  expect(await readdir(path.join(folder, 'Data', 'Pictures'))).toHaveLength(2);
  expect(await readFile(path.join(folder, 'Data', 'Recovery', 'demo-previous.json'), 'utf8')).toBe(
    before,
  );
  await action(p, 'Play slideshow').click();
  await expect(top(p).locator('.slide')).toHaveAttribute('src', /pictures\.calendar\.example/);
});

test('a damaged photo is skipped and can be removed without getting stuck', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await nav(p, 'Photos');
  await action(p, 'Manage album').click();
  await top(p).locator('input[type=file]').setInputFiles(path.resolve('assets/lake.jpg'));
  await expect(top(p).getByRole('status')).toHaveText('1 photo added');
  const data = parseCalendar(await readFile(path.join(folder, 'Data', 'demo.json'), 'utf8'));
  await writeFile(path.join(folder, 'Data', 'Pictures', data.photos[0].id + '.jpg'), 'Unreadable');
  p = await calendar.restart();
  await nav(p, 'Photos');
  await expect(top(p).getByText('Some photos are unavailable')).toBeVisible();
  await expect(top(p).locator('.slide')).toHaveAttribute('src', /assets\/lake/);
  await action(p, 'Manage album').click();
  await expect(top(p).getByText('Photo unavailable')).toBeVisible();
  await action(p, 'Edit photo').click();
  await action(p, 'Delete').click();
  await action(p, 'Remove').click();
  await expect(top(p)).toContainText('0 of 100 local photos');
  await action(p, 'Play slideshow').click();
  await expect(top(p).locator('.slide')).toHaveAttribute('src', /assets\/lake/);
  await expect(top(p).getByText('Some photos are unavailable')).toHaveCount(0);
});
