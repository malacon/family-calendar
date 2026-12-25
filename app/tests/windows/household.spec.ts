import {
  test,
  sampleEvent,
  showCalendar,
  connectCalendar,
  openCalendarSettings,
  closeCalendarSettings,
} from '../google.ts';
import { dateKey } from '../../src/domain/dates.ts';
import {
  expect,
  button,
  action,
  field,
  freeze,
  household,
  nav,
  tap,
  top,
  setting,
  choose,
} from './fixtures.ts';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCalendar } from '../../src/domain/model.ts';

test('home and Family share chore completion after normal and forced restarts', async ({ calendar }) => {
  let p = calendar.page;
  const item = p.getByRole('checkbox', { name: /Unload dishwasher/ });
  await item.check();
  await expect(p.locator('.home-chores')).toContainText('2 of 3 done');
  await nav(p, 'Family');
  await expect(p.getByRole('checkbox', { name: 'Unload dishwasher' })).toBeChecked();
  p = await calendar.restart(true);
  await expect(p.getByRole('checkbox', { name: /Unload dishwasher/ })).toBeChecked();
  await nav(p, 'Family');
  await p.getByRole('checkbox', { name: 'Unload dishwasher' }).uncheck();
  await expect(p.getByRole('region', { name: 'Lucy' })).toContainText('0 of 3 done');
  p = await calendar.restart();
  await expect(p.locator('.home-chores')).toContainText('1 of 3 done');
  await expect(p.getByRole('checkbox', { name: /Unload dishwasher/ })).not.toBeChecked();
});

test('a new household is separate from demo edits, and handoff between members preserves the display assignment without moving Google events', async ({
  calendar,
  folder,
  google,
}) => {
  let p = calendar.page;
  await household(p);
  await expect(p.locator('.demo-mark')).toHaveCount(0);
  await expect(p.getByText('No events planned')).toBeVisible();
  await expect(p.locator('.next-meal')).toContainText('Plan a meal');
  await nav(p, 'Family');
  await button(p, 'Chore').click();
  await field(p, 'Chore').fill('Refill bird feeder');
  await field(p, 'Assigned to').selectOption({ label: 'Devon' });
  await field(p, 'Repeat').selectOption('daily');
  await action(p, 'Add chore').click();
  await expect(p.getByRole('region', { name: 'Devon' })).toContainText('Refill bird feeder');
  await nav(p, 'Home');
  await expect(p.locator('.home-chores')).toContainText('Devon');
  google.events[google.account] = [sampleEvent('Household meeting', dateKey(), 11)];
  await openCalendarSettings(p);
  await action(p, 'Choose client file').click();
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar', 'Devon');
  await closeCalendarSettings(p);
  await expect(p.locator('.event-rows')).toContainText('Devon');
  await nav(p, 'Family');
  await p.getByTitle('Edit member Devon').click();
  await action(p, 'Delete').click();
  // A refresh may still be using the protected schedule. Keep the handoff
  // on screen until a tap on Home will actually work.
  let finish!: () => void;
  google.holdRefresh = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const before = google.requests.length;
  try {
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect
      .poll(() => google.requests.slice(before).some((r) => r.url.pathname.endsWith('/calendarList')))
      .toBe(true);
    await action(p, 'Remove member').click();
    await expect
      .poll(
        async () =>
          parseCalendar(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8')).members.length,
      )
      .toBe(1);
    await expect(action(p, 'Remove member')).toBeDisabled({ timeout: 1300 });
  } finally {
    finish();
  }
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.getByRole('region', { name: 'Alex' })).toContainText('Refill bird feeder');
  await nav(p, 'Home');
  await expect(p.locator('.event-rows')).toContainText('Alex');
  await button(p, 'Settings').click();
  await setting(p, 'Switch to demo');
  await expect(p.locator('.demo-mark')).toHaveText('Demo');
  await expect(p.locator('.home-chores')).not.toContainText('Refill bird feeder');
  await button(p, 'Settings').click();
  await action(p, 'Use my household').click();
  await expect(p.locator('.home-heading')).toContainText('Our household');
  p = await calendar.restart();
  await expect(p.locator('.home-chores')).toContainText('Refill bird feeder');
  const saved = parseCalendar(await readFile(path.join(folder, 'Data', 'family.json'), 'utf8'));
  expect(saved.members.length).toBe(1);
  expect(saved.events).toEqual([]);
  await expect(p.locator('.event-rows')).toContainText('Household meetingAlex');
  expect(google.requests.filter((r) => ['PATCH', 'DELETE'].includes(r.method))).toHaveLength(0);
  expect(saved.chores[0].personId).toEqual(saved.members[0].id);
});

test('new lists, section, quantity, note, check and clear are durable', async ({ calendar }) => {
  let p = calendar.page;
  await nav(p, 'Lists');
  await button(p, 'List').click();
  await field(p, 'List name').fill('Cabin');
  await field(p, 'Family note (optional)').fill('Pack for rain');
  await action(p, 'Create list').click();
  await expect(p.locator('.list-picker .note')).toContainText('Pack for rain');
  await button(p, 'Item').click();
  await field(p, 'Item').fill('Rain coats');
  await field(p, 'Quantity (optional)').fill('3');
  await field(p, 'Section (optional)').fill('Outerwear');
  await action(p, 'Add item').click();
  await expect(p.getByRole('heading', { name: 'Outerwear' })).toBeVisible();
  await button(p, 'Edit Rain coats').click();
  await field(p, 'Item').fill('Rain jackets');
  await action(p, 'Save changes').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  const row = (await p.locator('.task-line .check').boundingBox())!;
  await tap(p, row.x + 10, row.y + 20);
  await expect(p.locator('.list-detail .panel-heading')).toContainText('0 left');
  p = await calendar.restart();
  await nav(p, 'Lists');
  await p.locator('.list-links').getByText('Cabin').click();
  await expect(p.locator('.list-picker .note')).toContainText('Pack for rain');
  await expect(p.getByRole('checkbox', { name: /Rain jackets/ })).toBeChecked();
  await expect(p.locator('.task-line small')).toHaveText('3');
  await button(p, 'Clear checked (1)').click();
  await action(p, 'Clear items').click();
  await expect(p.getByText('This list is empty')).toBeVisible();
  await button(p, 'Edit list').click();
  await action(p, 'Delete').click();
  await action(p, 'Delete').click();
  await expect(p.locator('.list-links')).not.toContainText('Cabin');
  await expect(p.locator('.list-detail h2')).toHaveText('Groceries');
});

test('several items can be reviewed, canceled and added as a single recoverable change', async ({
  calendar,
  folder,
}) => {
  let p = calendar.page;
  await p.setViewportSize({ width: 911, height: 512 });
  await nav(p, 'Lists');
  const file = path.join(folder, 'Data', 'demo.json');
  const original = await readFile(file, 'utf8');
  await button(p, 'Item').click();
  await field(p, 'Section (optional)').fill('Pantry');
  await action(p, 'Add several').click();
  await expect(field(p, 'Section for new items (optional)')).toHaveValue('Pantry');
  const input = field(p, 'Items, one per line');
  await input.fill('Long line\n' + 'z'.repeat(161));
  await expect(top(p).getByRole('status')).toContainText('Shorten line 2');
  await expect(action(p, 'Add 2 items')).toBeDisabled();
  await action(p, 'Cancel').click();
  expect(await readFile(file, 'utf8')).toBe(original);
  await action(p, 'Add several').click();
  await input.fill('Milk\nLemons');
  await expect(action(p, 'Add 0 items')).toBeDisabled();
  await input.fill('Apples\n  MILK \nNoodles\n\nbrown  rice\nBrown rice\nnoodles');
  await expect(top(p).getByRole('status')).toHaveText('2 new · 1 to uncheck · 1 already on the list');
  await action(p, 'Add 3 items').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.list-detail')).toContainText('10 left');
  expect(await readFile(path.join(folder, 'Data', 'Recovery', 'demo-previous.json'), 'utf8')).toBe(
    original,
  );
  await nav(p, 'Home');
  await expect(p.locator('.toast')).toHaveCount(0);
  p = await calendar.restart();
  await nav(p, 'Lists');
  await expect(p.getByRole('checkbox', { name: /Apples 6/ })).not.toBeChecked();
  await expect(p.getByRole('checkbox', { name: /Noodles/ })).toHaveCount(1);
  const pantry = p.locator('.grouped-items section').filter({ hasText: 'Pantry' });
  await expect(pantry.getByRole('checkbox')).toHaveCount(2);
  const grocery = parseCalendar(await readFile(file, 'utf8')).lists[0];
  expect(grocery.items.find((i) => i.title === 'Apples')).toMatchObject({
    quantity: '6',
    group: 'Produce',
    done: false,
  });
});

test('a whole-week chore appears for the assigned person every day of the selected week and then stops', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p, '2026-12-27T10:00:00');
  await household(p);
  await button(p, 'Settings').click();
  await choose(p, 'Week starts on', 'Monday');
  await setting(p, 'Slideshow timing');
  await field(p, 'Start photos after inactivity').selectOption('0');
  await action(p, 'Save').click();
  await action(p, 'Close').click();
  await nav(p, 'Family');
  await button(p, 'Chore').click();
  await field(p, 'Chore').fill('Feed the cat');
  await field(p, 'Assigned to').selectOption({ label: 'Devon' });
  await field(p, 'Repeat').selectOption({ label: 'Whole week' });
  await expect(field(p, 'Week of')).toHaveValue('2026-12-21');
  await action(p, 'Next week').click();
  await expect(field(p, 'Week of')).toHaveValue('2026-12-28');
  await expect(top(p)).toContainText('Dec 28, 2026 – Jan 3, 2027');
  await action(p, 'Add chore').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  const task = p.getByRole('checkbox', { name: /Feed the cat/ });
  await expect(task).toHaveCount(0);
  for (let day = 0; day < 7; day++) {
    await p.clock.fastForward(86_400_000);
    await expect(p.getByRole('region', { name: 'Devon' })).toContainText('Feed the cat');
    await expect(p.getByRole('region', { name: 'Alex' })).not.toContainText('Feed the cat');
    await expect(task).not.toBeChecked();
    await task.check();
    await nav(p, 'Home');
    await expect(task).toBeChecked();
    await expect(p.locator('.home-chores')).toContainText('1 of 1 done');
    await nav(p, 'Family');
  }
  await p.clock.fastForward(86_400_000);
  await expect(task).toHaveCount(0);
  await button(p, 'All chores').click();
  await expect(top(p)).toContainText('Whole week · Dec 28, 2026 – Jan 3, 2027 · Ended');
  await top(p).getByText('Feed the cat').click();
  await expect(field(p, 'Week of')).toHaveValue('2026-12-28');
  await action(p, 'This week').click();
  await field(p, 'Assigned to').selectOption({ label: 'Alex' });
  await action(p, 'Save changes').click();
  await action(p, 'Close').click();
  await expect(p.getByRole('region', { name: 'Alex' })).toContainText('Feed the cat');
  await expect(task).not.toBeChecked();
});

test('a menu tap during a save opens that view once the save finishes', async ({ calendar }) => {
  const p = calendar.page;
  await nav(p, 'Family');
  const task = p.getByRole('checkbox', { name: /Unload dishwasher/ });
  await expect(task).not.toBeChecked();
  // Tap the menu in the same turn, before Windows can return its save result.
  const saving = await task.evaluate(async (item) => {
    (item as HTMLInputElement).click();
    await Promise.resolve();
    const home = [...document.querySelectorAll<HTMLButtonElement>('.bottom-nav button')].find(
      (b) => b.textContent === 'Home',
    )!;
    home.click();
    return item.getAttribute('aria-busy');
  });
  expect(saving).toBe('true');
  await expect(p.locator('.home-chores')).toContainText('2 of 3 done');
});

test('midnight advances the visible date, recurring chores reset and completed one-offs leave Home', async ({
  calendar,
}) => {
  const p = calendar.page;
  await freeze(p, '2026-12-31T23:59:00');
  await household(p);
  await nav(p, 'Family');
  for (const [name, rule] of [
    ['Daily check', 'daily'],
    ['One-time task', 'once'],
  ]) {
    await button(p, 'Chore').click();
    await field(p, 'Chore').fill(name);
    await field(p, 'Repeat').selectOption(rule);
    await action(p, 'Add chore').click();
    await expect(top(p)).toHaveCount(0);
    await p.getByRole('checkbox', { name }).check();
    await expect(p.getByRole('checkbox', { name })).toBeChecked();
  }
  await expect(p.locator('.portrait').first()).toContainText('2 of 2 done');
  await nav(p, 'Home');
  await expect(p.locator('.home-chores')).toContainText('2 of 2 done');
  await p.clock.fastForward(65_000);
  await expect(p.locator('h1')).toHaveText('Friday, January 1');
  await expect(p.locator('.home-chores')).toContainText('0 of 1 done');
  await expect(p.locator('.home-chores')).not.toContainText('One-time task');
  await expect(p.getByRole('checkbox', { name: /Daily check/ })).not.toBeChecked();
  await nav(p, 'Family');
  await button(p, 'All chores').click();
  await top(p).getByText('One-time task').click();
  const completed = top(p).getByRole('checkbox', { name: /Completed Dec 31, 2026/ });
  await completed.uncheck();
  await completed.check();
  await expect(completed).toBeChecked();
  await action(p, 'Save changes').click();
  await action(p, 'Close').click();
  await expect(p.locator('.family-grid')).not.toContainText('One-time task');
  await button(p, 'All chores').click();
  await top(p).getByText('One-time task').click();
  await completed.uncheck();
  await action(p, 'Save changes').click();
  await action(p, 'Close').click();
  await expect(p.locator('.family-grid')).toContainText('One-time task');
});

test('a local save failure reports which part of a member handoff needs attention', async ({
  calendar,
  google,
  folder,
}) => {
  const p = calendar.page;
  const { chmod } = await import('node:fs/promises');
  google.events[google.account] = [sampleEvent('Meeting', dateKey(), 11)];
  await connectCalendar(p);
  await nav(p, 'Family');
  await p.getByTitle('Edit member Alex').click();
  await action(p, 'Delete').click();
  const bin = path.join(folder, 'Google', 'connections.bin');
  await chmod(bin, 0o444);
  try {
    await action(p, 'Remove member').click();
    await expect(p.locator('dialog')).toHaveCount(0);
    await expect(p.getByRole('alert')).toContainText(
      'Member removed, but the calendar labels could not be transferred',
    );
    await expect(p.getByRole('region', { name: 'Alex' })).toHaveCount(0);
    await expect(p.getByRole('region', { name: 'Devon' })).toBeVisible();
  } finally {
    await chmod(bin, 0o666);
  }
  await button(p, 'Dismiss error').click();
  await nav(p, 'Home');
  await expect(p.locator('.event-rows')).toContainText('Meeting');
  expect(google.requests.filter((r) => ['PATCH', 'DELETE'].includes(r.method))).toHaveLength(0);
});
