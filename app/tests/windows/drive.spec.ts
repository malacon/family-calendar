import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { expect, button, top, action, nav, field } from './fixtures.ts';
import { test, configure, closeCalendarSettings } from '../google.ts';
import { DriveExample } from '../drive.ts';

async function driveSettings(p: Page) {
  await button(p, 'Settings').click();
  await top(p)
    .getByRole('button', { name: /^Google Drive/ })
    .click();
  await expect(top(p)).toHaveAccessibleName('Google Drive');
}
async function close(p: Page) {
  await action(p, 'Close').click();
  await action(p, 'Close').click();
}

test('Drive has its own narrow grant, publishes verified grocery edits and reads a late device after restart', async ({
  calendar,
  folder,
  google,
}) => {
  const drive = new DriveExample(google);
  let p = calendar.page;
  await configure(p);
  await closeCalendarSettings(p);
  await nav(p, 'Lists');
  await button(p, 'Item').click();
  await field(p, 'Item').fill('Pears');
  await action(p, 'Add item').click();
  await nav(p, 'Home');
  expect(drive.writes).toBe(0);
  await driveSettings(p);
  await action(p, 'Connect Google Drive').click();
  await expect(top(p)).toContainText('Groceries synced', { timeout: 15000 });
  expect(google.scopes).toBe('https://www.googleapis.com/auth/drive.file');
  expect(drive.changes).toHaveLength(1);
  expect(drive.report).toContain('- [ ] Pears');
  expect(drive.report).not.toContain('Devon');
  expect(drive.changes[0].contents).not.toContain('fake-refresh');
  expect((await readFile(path.join(folder, 'Google', 'connections.bin'))).toString()).not.toContain(
    'fake-refresh',
  );
  await close(p);
  await nav(p, 'Lists');
  await p.getByRole('checkbox', { name: /Pears/ }).check();
  await expect.poll(() => drive.report, { timeout: 16000 }).toContain('- [x] Pears');
  expect(drive.changes).toHaveLength(2);
  drive.add(
    'changes-another-1-1.json',
    'application/json',
    JSON.stringify({
      version: 1,
      changes: [
        {
          kind: 'add',
          device: 'another',
          n: 1,
          item: { id: 'apples', title: 'Apples', quantity: '3', group: 'Produce', done: false },
        },
      ],
    }),
  );
  p = await calendar.restart();
  await nav(p, 'Lists');
  await expect(p.getByRole('checkbox', { name: /Apples/ })).toBeVisible({ timeout: 16000 });
  await expect(p.getByRole('checkbox', { name: /Pears/ })).toBeChecked();
  expect(drive.reads).toBeGreaterThanOrEqual(3);
  expect(drive.changes).toHaveLength(3);
  await nav(p, 'Home');
  await driveSettings(p);
  await action(p, 'Disconnect Drive').click();
  await action(p, 'Disconnect').click();
  await expect(action(p, 'Connect Google Drive')).toBeVisible();
  expect(drive.changes).toHaveLength(3);
});

test('Drive consent and rate limits leave local groceries editable, then a token refresh recovers them', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const drive = new DriveExample(google);
  await configure(p);
  await closeCalendarSettings(p);
  await driveSettings(p);
  google.signIn = 'deny';
  await action(p, 'Connect Google Drive').click();
  await expect(top(p).getByRole('alert')).toBeVisible();
  expect(drive.writes).toBe(0);
  google.signIn = 'approve';
  await action(p, 'Connect Google Drive').click();
  await expect(top(p)).toContainText('Groceries synced', { timeout: 13000 });
  drive.failure = 429;
  await action(p, 'Sync now').click();
  await expect(top(p)).toContainText('Drive sync paused');
  await expect(top(p)).toContainText('Google is busy');
  await close(p);
  await nav(p, 'Lists');
  await button(p, 'Item').click();
  await field(p, 'Item').fill('Cherries');
  await action(p, 'Add item').click();
  await expect(button(p, 'Edit Cherries')).toBeVisible();
  await nav(p, 'Home');
  await driveSettings(p);
  await expect(top(p)).toContainText('Drive sync paused');
  expect(drive.changes).toHaveLength(0);
  drive.failure = 0;
  drive.revokeOnce = true;
  await action(p, 'Sync now').click();
  await expect(top(p)).toContainText('Groceries synced', { timeout: 13000 });
  expect(drive.changes).toHaveLength(1);
  expect(drive.report).toContain('Cherries');
  expect(
    google.requests.some(
      (r) => r.url.host === 'oauth2.googleapis.com' && r.body.includes('grant_type=refresh_token'),
    ),
  ).toBe(true);
});

test('a changed Drive batch stays blocked after restart and a local list never gets replaced by altered content', async ({
  calendar,
  google,
}) => {
  const drive = new DriveExample(google);
  let p = calendar.page;
  await configure(p);
  await closeCalendarSettings(p);
  await nav(p, 'Lists');
  await button(p, 'Item').click();
  await field(p, 'Item').fill('Plums');
  await action(p, 'Add item').click();
  await nav(p, 'Home');
  await driveSettings(p);
  await action(p, 'Connect Google Drive').click();
  await expect(top(p)).toContainText('Groceries synced', { timeout: 13000 });
  const file = drive.changes[0];
  const writes = drive.writes;
  file.meta.version = '2';
  const contents = JSON.parse(file.contents);
  contents.changes.push({
    kind: 'edit',
    device: 'initial',
    n: 2,
    item: { id: contents.changes[0].item.id, title: 'Oranges' },
  });
  file.contents = JSON.stringify(contents);
  p = await calendar.restart();
  await driveSettings(p);
  await expect(top(p)).toContainText('change file was changed', { timeout: 13000 });
  expect(drive.writes).toBe(writes);
  await close(p);
  await nav(p, 'Lists');
  await expect(button(p, 'Edit Plums')).toBeVisible();
  await expect(button(p, 'Edit Oranges')).toHaveCount(0);
});

test('after Drive authorization expires only the owner can reconnect to the original folder without a new copy', async ({
  calendar,
  google,
}) => {
  const drive = new DriveExample(google);
  const p = calendar.page;
  await configure(p);
  await closeCalendarSettings(p);
  await driveSettings(p);
  await action(p, 'Connect Google Drive').click();
  await expect(top(p)).toContainText('Groceries synced', { timeout: 14000 });
  google.revoke = true;
  drive.revokeOnce = true;
  await action(p, 'Sync now').click();
  await expect(top(p)).toContainText('Drive sync paused');
  const writes = drive.writes;
  google.revoke = false;
  drive.owned = false;
  await action(p, 'Reconnect Drive').click();
  await expect(top(p).getByRole('alert')).toContainText('owner');
  expect(drive.created).toBe(1);
  expect(drive.writes).toBe(writes);
  drive.owned = true;
  await action(p, 'Reconnect Drive').click();
  await expect(top(p)).toContainText('Groceries synced');
  expect(drive.created).toBe(1);
  await close(p);
  await nav(p, 'Lists');
  await button(p, 'Item').click();
  await field(p, 'Item').fill('Radishes');
  await action(p, 'Add item').click();
  await expect.poll(() => drive.report, { timeout: 15000 }).toContain('Radishes');
});

test('Drive remembers a remote purchase and removal after restart even when the shopping list looks unchanged', async ({
  calendar,
  google,
}) => {
  const drive = new DriveExample(google);
  let p = calendar.page;
  await configure(p);
  await closeCalendarSettings(p);
  await driveSettings(p);
  await action(p, 'Connect Google Drive').click();
  await expect(top(p)).toContainText('Groceries synced', { timeout: 13000 });
  const before = drive.writes;
  drive.add(
    'changes-visitor-1-2.json',
    'application/json',
    JSON.stringify({
      version: 1,
      changes: [
        {
          kind: 'add',
          device: 'visitor',
          n: 1,
          item: { id: 'lime', title: 'Lime', quantity: '1', group: '', done: false },
        },
        { kind: 'remove', device: 'visitor', n: 2, item: { id: 'lime' } },
      ],
    }),
  );
  await action(p, 'Sync now').click();
  await expect.poll(() => drive.reads).toBe(1);
  await expect(top(p)).toContainText('Groceries synced');
  expect(drive.writes).toBe(before);
  drive.changes[0].meta.version = '2';
  p = await calendar.restart();
  await driveSettings(p);
  await expect(top(p)).toContainText('change file was changed', { timeout: 6000 });
  expect(drive.writes).toBe(before);
});

test('Drive refuses to overwrite a different file named Groceries.md after Windows restarts', async ({
  calendar,
  google,
}) => {
  const drive = new DriveExample(google);
  let p = calendar.page;
  await configure(p);
  await closeCalendarSettings(p);
  await driveSettings(p);
  await action(p, 'Connect Google Drive').click();
  await expect(top(p)).toContainText('Groceries synced', { timeout: 13000 });
  const report = [...drive.files.values()].find((f) => f.meta.name === 'Groceries.md')!;
  report.meta.name = 'Old shopping list.md';
  drive.add('Groceries.md', 'text/markdown', 'My own document');
  const writes = drive.writes;
  p = await calendar.restart();
  await driveSettings(p);
  await expect(top(p)).toContainText('original Groceries.md', { timeout: 5500 });
  expect(drive.report).toBe('My own document');
  expect(drive.writes).toBe(writes);
});

test('an interrupted first Markdown upload retries the same Drive file after a restart', async ({
  calendar,
  google,
}) => {
  const drive = new DriveExample(google);
  let p = calendar.page;
  await configure(p);
  await closeCalendarSettings(p);
  drive.loseFirstReport = true;
  await driveSettings(p);
  await action(p, 'Connect Google Drive').click();
  await expect(top(p)).toContainText('Drive sync paused', { timeout: 15000 });
  const first = [...drive.files.values()].find((f) => f.meta.name === 'Groceries.md')!;
  expect(first).toBeTruthy();
  p = await calendar.restart();
  await driveSettings(p);
  await expect(top(p)).toContainText('Groceries synced', { timeout: 8000 });
  await close(p);
  await nav(p, 'Lists');
  await button(p, 'Item').click();
  await field(p, 'Item').fill('Honeydew');
  await action(p, 'Add item').click();
  await expect.poll(() => first.contents, { timeout: 15000 }).toContain('Honeydew');
  expect(drive.reservations).toBe(1);
  expect([...drive.files.values()].filter((f) => f.meta.name === 'Groceries.md')).toHaveLength(1);
});

test('a remote purchase during a list rename or quantity edit survives both saves', async ({
  calendar,
  google,
}) => {
  let p = calendar.page;
  const drive = new DriveExample(google);
  await p.clock.install();
  await configure(p);
  await closeCalendarSettings(p);
  await driveSettings(p);
  await action(p, 'Connect Google Drive').click();
  await expect(top(p)).toContainText('Groceries synced', { timeout: 14000 });
  await close(p);
  await nav(p, 'Lists');
  await button(p, 'Edit list').click();
  drive.add(
    'changes-car-1-1.json',
    'application/json',
    JSON.stringify({
      version: 1,
      changes: [
        {
          kind: 'add',
          device: 'car',
          n: 1,
          item: { id: 'apricots', title: 'Apricots', quantity: '2', group: '', done: false },
        },
      ],
    }),
  );
  await p.clock.fastForward(65000);
  await expect.poll(() => drive.report, { timeout: 8000 }).toContain('Apricots');
  await field(p, 'List name').fill('Saturday groceries');
  await action(p, 'Save').click();
  await expect(button(p, 'Edit Apricots')).toBeVisible({ timeout: 6000 });
  await button(p, 'Edit Apricots').click();
  drive.add(
    'changes-car-2-2.json',
    'application/json',
    JSON.stringify({
      version: 1,
      changes: [
        {
          kind: 'edit',
          device: 'car',
          n: 2,
          item: { id: 'apricots', done: true },
        },
      ],
    }),
  );
  await p.clock.fastForward(65000);
  await expect.poll(() => drive.report, { timeout: 8500 }).toContain('[x]');
  await field(p, 'Quantity (optional)').fill('4');
  await action(p, 'Save changes').click();
  await expect(p.getByRole('checkbox', { name: /Apricots/ })).toBeChecked({ timeout: 4500 });
  p = await calendar.restart();
  await nav(p, 'Lists');
  await expect(p.getByRole('checkbox', { name: /Apricots/ })).toBeChecked();
  await button(p, 'Edit Apricots').click();
  await expect(field(p, 'Quantity (optional)')).toHaveValue('4');
});
