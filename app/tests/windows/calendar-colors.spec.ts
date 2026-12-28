import {
  configure,
  showCalendar,
  closeCalendarSettings,
  openCalendarSettings,
  test,
} from '../google.ts';
import { action, expect, field, nav, top } from './fixtures.ts';
import { checkScreen } from './accessibility.ts';

const shared = 'home@group.calendar.google.com';
test('opt into phone colors, match shared and personal calendars, then sync a saved color on restart', async ({
  calendar,
  google,
}) => {
  let p = calendar.page;
  google.familyCalendars.push({ id: shared, summary: 'Household', accessRole: 'owner' });
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar', 'Alex');
  await showCalendar(p, 'School calendar');
  await action(p, 'Family calendars').click();
  await action(p, 'Set up Everyone').click();
  await top(p).getByLabel('Calendar', { exact: true }).selectOption({ label: 'Household' });
  await action(p, 'Use calendar').click();
  await expect(action(p, 'Sync calendar colors')).toBeVisible();
  await action(p, 'Sync calendar colors').click();
  await expect(top(p)).not.toContainText('School calendar');
  await action(p, 'Enable colors for ' + google.account).click();
  await expect(top(p)).toContainText('2 of 2 synced');
  expect(google.scopes).toBe('https://www.googleapis.com/auth/calendar.calendarlist');
  const writes = () => google.requests.filter((r) => r.method === 'PATCH');
  expect(writes()).toHaveLength(2);
  expect(
    writes()
      .map((r) => JSON.parse(r.body).backgroundColor)
      .sort(),
  ).toEqual(['#2459c6', '#47827c']);
  await action(p, 'Sync now').click();
  await expect(action(p, 'Sync now')).toBeEnabled();
  expect(writes()).toHaveLength(2);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await closeCalendarSettings(p);
  p = await calendar.restart();
  await nav(p, 'Family');
  await p.getByTitle('Edit member Alex').click();
  await action(p, 'Pine').click();
  await action(p, 'Save changes').click();
  await expect.poll(() => writes().length).toBe(3);
  expect(JSON.parse(writes()[2].body)).toEqual({ backgroundColor: '#40795a' });
  await nav(p, 'Home');
  await openCalendarSettings(p);
  await action(p, 'Family calendars').click();
  await action(p, 'Sync calendar colors').click();
  await action(p, 'Stop syncing ' + google.account).click();
  await expect(action(p, 'Enable colors for ' + google.account)).toBeVisible();
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await closeCalendarSettings(p);
  await nav(p, 'Family');
  await p.getByTitle('Edit member Alex').click();
  await action(p, 'Plum').click();
  await action(p, 'Save changes').click();
  p = await calendar.restart();
  await openCalendarSettings(p);
  await action(p, 'Family calendars').click();
  await action(p, 'Sync calendar colors').click();
  await expect(action(p, 'Enable colors for ' + google.account)).toBeVisible();
  expect(writes()).toHaveLength(3);
});

test('a phone-only account updates matching calendars without sharing events and can retry a conflict', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.familyCalendars.push({ id: shared, summary: 'Household', accessRole: 'owner' });
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar', 'Alex');
  await action(p, 'Family calendars').click();
  await action(p, 'Set up Everyone').click();
  await field(p, 'Calendar').selectOption({ label: 'Household' });
  await action(p, 'Use calendar').click();
  await action(p, 'Sync calendar colors').click();
  const owner = google.account;
  google.account = 'devon@example.test';
  await action(p, 'Enable colors for ' + owner).click();
  await expect(top(p)).toContainText('Choose the same Google account');
  expect(google.requests.some((r) => r.method === 'PATCH')).toBe(false);
  google.failColor = shared;
  await field(p, 'Google email on phone').fill(google.account);
  await action(p, 'Sign in for colors').click();
  await expect(top(p)).toContainText('Some colors could not be updated');
  google.failColor = '';
  await action(p, 'Sync now').click();
  await expect(top(p)).toContainText('1 of 2 synced');
  expect(google.calendarColors.get(google.account + '/' + shared)).toBe('#47827c');
  expect(google.calendarColors.size).toBe(1);
  const phone = google.account;
  google.account = owner;
  await action(p, 'Enable colors for ' + owner).click();
  await expect(top(p)).toContainText('2 of 2 synced');
  expect(google.calendarColors.size).toBe(3);
  expect(google.calendarColors.get(owner + '/' + shared)).toBe('#47827c');
  await p.setViewportSize({ width: 800, height: 450 });
  await top(p).locator('summary').click();
  await checkScreen(p, 'Phone calendar colors');
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await expect(top(p)).not.toContainText(phone);
  expect(
    google.requests.some(
      (r) => r.url.pathname.includes('/events') && r.headers.authorization?.endsWith(phone),
    ),
  ).toBe(false);
  await action(p, 'Disconnect ' + owner).click();
  await action(p, 'Disconnect account').click();
  await action(p, 'Sync calendar colors').click();
  await expect(top(p)).not.toContainText(owner);
  await action(p, 'Stop syncing ' + phone).click();
  await expect(top(p)).not.toContainText(phone);
});
