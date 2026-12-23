import { test } from './phones.ts';
import { launchNative } from '../native.ts';
import { shoppingCloud } from '../shop.ts';
import { button, action, nav, top, expect } from './fixtures.ts';
import { personalExample, shareDay } from '../personal.ts';

test('the display publishes only approved chores, pauses on broader sharing and never follows a changed editor', async ({
  calendar,
  google,
}) => {
  test.setTimeout(95000);
  const { state, archive } = personalExample(google);
  state.broad = true;
  const p = calendar.page;
  await shareDay(p);
  await expect(top(p)).toContainText('Keep the personal sheet restricted', { timeout: 16000 });
  expect(state.writes).toBe(0);
  state.broad = false;
  await action(p, 'Sync now').click();
  await expect(top(p)).toContainText('Personal week synced', { timeout: 16000 });
  expect(state.plan).toContain('Feed the fish');
  expect(state.plan).not.toMatch(/Tax returns|Devon|Alex|Our household|Groceries/);
  expect(archive.report).not.toMatch(/Feed the fish|Tax returns/);
  const { days } = JSON.parse(state.plan);
  expect(days).toHaveLength(7);
  const check = { id: 'phone-change', task: days[0].chores[0].task, day: days[0].day, done: true };
  state.editor = 'new-editor';
  state.rows.push([JSON.stringify(check)]);
  await action(p, 'Sync now').click();
  await expect(top(p)).toContainText('The editor changed', { timeout: 16000 });
  expect(state.writes).toBe(1);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await nav(p, 'Family');
  await expect(p.getByRole('checkbox', { name: 'Feed the fish' })).not.toBeChecked();
  state.editor = 'alex-user';
  const next = await calendar.restart();
  await nav(next, 'Family');
  await expect(next.getByRole('checkbox', { name: 'Feed the fish' })).toBeChecked({ timeout: 18000 });
  await expect(next.getByRole('checkbox', { name: 'Tax returns' })).not.toBeChecked();
  await expect.poll(() => state.writes, { timeout: 15000 }).toBe(2);
  await nav(next, 'Home');
  await button(next, 'Settings').click();
  await top(next)
    .getByRole('button', { name: /^Google Drive/ })
    .click();
  await action(next, 'Unlink personal sheet').click();
  await action(next, 'Unlink').click();
  await expect(action(next, 'Share a personal week')).toBeVisible();
  state.rows.push([JSON.stringify({ ...check, id: 'undo', done: false })]);
  const again = await calendar.restart();
  await nav(again, 'Family');
  await expect(again.getByRole('checkbox', { name: 'Feed the fish' })).toBeChecked();
  await nav(again, 'Home');
  await button(again, 'Settings').click();
  await top(again)
    .getByRole('button', { name: /^Google Drive/ })
    .click();
  await expect(action(again, 'Unlink personal sheet')).toHaveCount(0);
});
test('two accounts can see the same personal checkmarks while Windows is closed, then the display catches up', async ({
  folder,
  google,
  browser,
}) => {
  test.setTimeout(110000);
  const { state } = personalExample(google);
  const first = await launchNative(folder);
  try {
    await shareDay(first.page);
    await expect(top(first.page)).toContainText('Personal week synced', { timeout: 18000 });
    expect(first.errors).toEqual([]);
  } finally {
    await first.close();
  }
  const cloud = await shoppingCloud();
  try {
    const a = await cloud.phone(browser, 'parent', state);
    const b = await cloud.phone(browser, 'alex-user', state);
    for (const p of [a, b]) {
      await button(p, 'My day').click();
      await button(p, 'Continue with Google').click();
      await button(p, 'Choose personal sheet').click();
      await button(p, 'Keep my week on this phone').click();
      await expect(p.getByRole('checkbox', { name: 'Feed the fish' })).toBeVisible();
      await expect(p.getByText('Available offline')).toBeVisible();
      await expect(p.getByRole('checkbox', { name: 'Tax returns' })).toHaveCount(0);
      await expect(p.getByRole('status')).toHaveText('Synced');
    }
    await b.context().setOffline(true);
    const fish = b.getByRole('checkbox', { name: 'Feed the fish' });
    await fish.check();
    await expect(b.getByRole('status')).toContainText('1 pending');
    await b.reload();
    await expect(fish).toBeChecked();
    expect(JSON.stringify(await b.context().storageState({ indexedDB: true }))).not.toMatch(
      /sample-private|Tax returns/,
    );
    expect(state.rows).toHaveLength(1);
    cloud.sheets.switchAccount = true;
    await b.context().setOffline(false);
    await button(b, 'Continue with Google').click();
    await expect(b.getByRole('alert')).toContainText('account');
    expect(state.rows).toHaveLength(1);
    cloud.sheets.switchAccount = false;
    cloud.sheets.lost = true;
    await button(b, 'Continue with Google').click();
    await expect(b.getByRole('status')).toContainText('Paused');
    await button(b, 'Sync now').click();
    await expect(b.getByRole('status')).toHaveText('Synced');
    expect(state.rows).toHaveLength(2);
    await button(a, 'Sync now').click();
    await expect(a.getByRole('checkbox', { name: 'Feed the fish' })).toBeChecked();
    expect(cloud.sheets.rows).toHaveLength(1);
    expect(cloud.sheets.readers.size).toBe(0);
    await b.getByText('Personal sheet & account').click();
    b.once('dialog', (d) => d.accept());
    await button(b, 'Forget personal sheet').click();
    expect(JSON.stringify(await b.context().storageState({ indexedDB: true }))).not.toContain(
      'Feed the fish',
    );
  } finally {
    await cloud.close();
  }
  const wall = await launchNative(folder);
  try {
    await nav(wall.page, 'Family');
    await expect(wall.page.getByRole('checkbox', { name: 'Feed the fish' })).toBeChecked({
      timeout: 17000,
    });
    await expect(wall.page.getByRole('checkbox', { name: 'Tax returns' })).not.toBeChecked();
    expect(wall.errors).toEqual([]);
  } finally {
    await wall.close();
  }
});
