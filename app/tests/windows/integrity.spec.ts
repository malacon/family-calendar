import { readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCalendar } from '../../src/domain/model.ts';
import { test, expect, action, button, field, nav, top } from './fixtures.ts';
import type { Page } from '@playwright/test';

async function exportDemo(p: Page, folder: string) {
  await button(p, 'Settings').click();
  await top(p).getByText('Backup & recovery').click();
  await action(p, 'Save backup').click();
  await expect(top(p).getByRole('status')).toHaveText('Backup saved.');
  const file = path.join(folder, 'Data', 'demo.json');
  const transfer = path.join(folder, 'transfer.familycalendar');
  return { file, transfer, before: await readFile(file, 'utf8'), copy: await readFile(transfer) };
}

test('an outside change cannot be overwritten by a stale draft or a new backup', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  const { file, transfer, before, copy } = await exportDemo(p, folder);
  const external = before.replace('Baker family', 'Jones family');
  expect(external.length).toEqual(before.length);
  expect(external).not.toBe(before);
  await writeFile(file, external);
  await action(p, 'Save backup').click();
  await expect(top(p).getByRole('alert')).toContainText('changed outside');
  expect((await readFile(transfer)).equals(copy)).toBe(true);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await nav(p, 'Lists');
  await button(p, 'List').click();
  await field(p, 'List name').fill('New draft');
  await action(p, 'Create list').click();
  await expect(top(p).getByRole('alert')).toContainText('changed outside');
  await expect(field(p, 'List name')).toHaveValue('New draft');
  expect(await readFile(file, 'utf8')).toBe(external);
  await rename(file, path.join(folder, 'outside.json'));
  await action(p, 'Create list').click();
  await expect(top(p).getByRole('alert')).toContainText('changed outside');
  await expect(field(p, 'List name')).toHaveValue('New draft');
  expect(await readdir(path.dirname(file))).not.toContain('demo.json');
  await rename(path.join(folder, 'outside.json'), file);
  await action(p, 'Cancel').click();
  p = await calendar.restart();
  await expect(p.locator('.home-heading')).toContainText('Jones family');
  await p.getByRole('checkbox', { name: /Unload dishwasher/ }).click();
  await expect(p.locator('.home-chores')).toContainText('2 of 3 done');
  expect(await readFile(path.join(folder, 'Data', 'Recovery', 'demo-previous.json'), 'utf8')).toBe(
    external,
  );
});

test('an unlabelled, ambiguous or incomplete archive leaves both calendar and photos untouched', async ({
  calendar,
  folder,
}) => {
  const p = calendar.page;
  const data = path.join(folder, 'Data');
  await nav(p, 'Photos');
  await action(p, 'Manage album').click();
  await top(p)
    .locator('input[type=file]')
    .setInputFiles([path.resolve('assets/peaks.jpg'), path.resolve('assets/forest.jpg')]);
  await expect(top(p).getByRole('status')).toContainText('2 photos added');
  await action(p, 'Close').click();
  const { file, transfer, before, copy } = await exportDemo(p, folder);
  const [first, second] = parseCalendar(before).photos;
  const firstPhoto = path.join(data, 'Pictures', first.id + '.jpg');
  await rename(firstPhoto, path.join(folder, 'outside.jpg'));
  // Rename entries in both ZIP headers without affecting their compressed payloads.
  const renameEntry = async (oldName: string, newName: string) => {
    const changed = Buffer.from(copy.toString('latin1').replaceAll(oldName, newName), 'latin1');
    expect(changed.length).toBe(copy.length);
    expect(changed.equals(copy)).toBe(false);
    await writeFile(transfer, changed);
    await action(p, 'Restore file').click();
  };
  await renameEntry('workspace.txt', 'malformed.txt');
  await expect(top(p).getByRole('alert')).toContainText('does not identify');
  await renameEntry(second.id, first.id);
  await expect(top(p).getByRole('alert')).toContainText('duplicate files');
  await renameEntry(second.id, 'f'.repeat(64));
  await expect(top(p)).toHaveAccessibleName('Restore this calendar?');
  await action(p, 'Restore').click();
  await expect(top(p).getByRole('alert')).toContainText('picture is missing');
  expect(await readFile(file, 'utf8')).toBe(before);
  expect(await readdir(path.join(data, 'Pictures'))).toEqual([second.id + '.jpg']);
  await writeFile(transfer, copy);
  await action(p, 'Restore file').click();
  await action(p, 'Restore').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  expect((await readFile(firstPhoto)).equals(await readFile(path.join(folder, 'outside.jpg')))).toBe(
    true,
  );
});
