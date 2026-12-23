import { expect } from '@playwright/test';
import { test } from './phones.ts';
import { button } from './fixtures.ts';
import { shoppingCloud } from '../shop.ts';
import { blankCalendar } from '../../src/domain/seed.ts';
import { dayInZone, projectPlan } from '../../src/domain/day-sheet.ts';

test('losing access to one file pauses that file, keeps pending work, and leaves the other permission useful', async ({
  browser,
}) => {
  const cloud = await shoppingCloud();
  const data = blankCalendar('Example', ['Lee']);
  const day = dayInZone('America/Chicago');
  const link = { member: data.members[0].id, sheet: 'my-day', meals: false };
  data.chores.push({
    id: 'chore',
    personId: link.member,
    title: 'Walk the dog',
    pinned: false,
    repeat: 'daily',
    start: day,
    doneOn: null,
  });
  const personal = {
    id: link.sheet,
    plan: JSON.stringify(await projectPlan(data, link, day, 'America/Chicago')),
    rows: [['Family Calendar chores 1']],
  };
  try {
    const p = await cloud.phone(browser, 'parent', personal);
    await button(p, 'Continue with Google').click();
    await button(p, 'Create shopping sheet').click();
    await button(p, 'Use this shopping sheet').click();
    await expect(p.getByRole('status')).toHaveText('Synced');
    const my = () => button(p, 'My day').click();
    const list = () => button(p, 'Groceries').click();
    await my();
    await button(p, 'Choose personal sheet').click();
    await button(p, 'Keep my week on this phone').click();
    const dog = p.getByRole('checkbox', { name: 'Walk the dog' });
    await expect(dog).toBeVisible();
    await expect(p.getByRole('status')).toHaveText('Synced');
    cloud.sheets.blocked.set(personal.id, 404);
    await dog.check();
    await expect(p.getByRole('status')).toHaveText('Paused · 1 pending');
    expect(personal.rows).toHaveLength(1);
    await list();
    await p.getByLabel('Grocery item').fill('Pears');
    await button(p, 'Add item').click();
    await expect(p.getByRole('status')).toHaveText('Synced');
    expect(cloud.sheets.rows).toHaveLength(2);
    cloud.sheets.blocked.set(cloud.sheets.id, 403);
    await p.getByRole('checkbox', { name: 'Pears' }).check();
    await expect(p.getByRole('status')).toHaveText('Paused · 1 pending');
    expect(cloud.sheets.rows).toHaveLength(2);
    cloud.sheets.blocked.delete(personal.id);
    await my();
    await button(p, 'Sync now').click();
    await expect(p.getByRole('status')).toHaveText('Synced');
    expect(personal.rows).toHaveLength(2);
    expect(JSON.stringify(personal.rows)).not.toContain('Pears');
    cloud.sheets.blocked.clear();
    await list();
    await button(p, 'Sync now').click();
    await expect(p.getByRole('status')).toHaveText('Synced');
    expect(cloud.sheets.rows).toHaveLength(3);
    expect(JSON.stringify(cloud.sheets.rows)).not.toContain('Walk the dog');
  } finally {
    await cloud.close();
  }
});

test('a quiet phone checks permissions without fetching the same history on every poll, and reads changed versions and before edits', async ({
  browser,
}) => {
  test.setTimeout(52000);
  const cloud = await shoppingCloud();
  try {
    const s = cloud.sheets;
    s.version = '209871234567891011';
    const phone = await cloud.phone(browser, 'parent');
    await button(phone, 'Continue with Google').click();
    await button(phone, 'Create shopping sheet').click();
    await button(phone, 'Use this shopping sheet').click();
    await expect.poll(() => s.downloads).toBeGreaterThanOrEqual(3);
    await expect(phone.getByRole('status')).toHaveText('Synced');
    const checks = s.checks,
      downloads = s.downloads;
    await expect.poll(() => s.checks, { timeout: 15500 }).toBeGreaterThan(checks);
    await expect(phone.getByRole('status')).toHaveText('Synced');
    expect(s.downloads).toBe(downloads);
    s.version = '209871234567891012';
    await expect.poll(() => s.downloads, { timeout: 15500 }).toBeGreaterThan(downloads);
    await expect(phone.getByRole('status')).toHaveText('Synced');
    const last = s.downloads;
    await button(phone, 'Sync now').click();
    await expect.poll(() => s.downloads).toBeGreaterThan(last);
    await expect(phone.getByRole('status')).toHaveText('Synced');
    const before = s.downloads;
    await phone.getByLabel('Grocery item').fill('Sweet potatoes');
    await button(phone, 'Add item').click();
    await expect(phone.getByRole('status')).toHaveText('Synced');
    expect(s.downloads).toBeGreaterThanOrEqual(before + 2);
    expect(s.rows).toHaveLength(2);
  } finally {
    await cloud.close();
  }
});
