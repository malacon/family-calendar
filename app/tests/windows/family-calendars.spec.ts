import { expect } from '@playwright/test';
import { checkScreen } from './accessibility.ts';
import { action, button, field, nav, top } from './fixtures.ts';
import { dateKey } from '../../src/domain/dates.ts';
import {
  configure,
  test,
  openCalendarSettings,
  closeCalendarSettings,
  createScope,
  sharingScope,
  sampleEvent,
} from '../google.ts';

test('choose a personal calendar and a shared calendar and keep their defaults on restart', async ({
  calendar,
  google,
}) => {
  let p = calendar.page;
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await expect(top(p)).toContainText(google.account);
  await expect(action(p, 'Family calendars')).toBeVisible();
  await action(p, 'Family calendars').click();
  await action(p, 'Set up Alex').click();
  await field(p, 'Calendar').selectOption({ label: 'Alex’s calendar' });
  await field(p, 'Allow edits on this display').check();
  await action(p, 'Use calendar').click();
  await action(p, 'Set up Everyone').click();
  await field(p, 'Calendar').selectOption({ label: 'School calendar' });
  await action(p, 'Use calendar').click();
  await expect(top(p)).toContainText('View only');
  p = await calendar.restart();
  await openCalendarSettings(p);
  await action(p, 'Family calendars').click();
  await expect(top(p)).toContainText('Alex’s calendar');
  await expect(top(p)).toContainText('School calendar');
  await action(p, 'Close').click();
  await closeCalendarSettings(p);
  await p.getByRole('button', { name: 'Add event', exact: true }).click();
  await expect(field(p, 'Google calendar')).toHaveValue('');
  await expect(action(p, 'Save to Google')).toBeDisabled();
  await action(p, 'Cancel').click();
  await nav(p, 'Calendar');
  await p.getByRole('button', { name: 'Alex and shared events' }).click();
  await p.getByRole('button', { name: 'Add event', exact: true }).click();
  await expect(field(p, 'Google calendar').locator('option:checked')).toHaveText('Alex’s calendar');
});

test('creating calendars checks the owner and routes a new Home event to the shared calendar', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await action(p, 'Family calendars').click();
  await action(p, 'Set up Everyone').click();
  await expect(field(p, 'Calendar name')).toHaveValue('Our household');
  await field(p, 'Calendar name').fill('Sample Family');
  google.account = 'wrong@example.test';
  await action(p, 'Create calendar').click();
  await expect(top(p)).toContainText('same Google account');
  expect(google.familyCalendars).toHaveLength(0);
  google.account = 'alex@example.test';
  await action(p, 'Create calendar').click();
  await expect(top(p)).toContainText('Sample Family');
  expect(google.scopes).toBe(createScope);
  await action(p, 'Set up Devon').click();
  await action(p, 'Create calendar').click();
  await expect(action(p, 'Change Devon')).toBeVisible();
  expect(google.familyCalendars.map((c) => c.summary)).toEqual(['Sample Family', 'Devon']);
  await action(p, 'Close').click();
  await closeCalendarSettings(p);
  await p.getByRole('button', { name: 'Add event' }).click();
  await expect(field(p, 'Google calendar').locator('option:checked')).toHaveText('Sample Family');
  await field(p, 'Event name').fill('Picnic');
  await action(p, 'Save to Google').click();
  await expect.poll(() => google.events[google.familyCalendars[0].id]?.[0].summary).toBe('Picnic');
  await expect(top(p)).toHaveCount(0);
  google.events[google.familyCalendars[1].id] = [sampleEvent('Practice', dateKey(), 15)];
  await openCalendarSettings(p);
  await action(p, 'Refresh now').click();
  await expect(action(p, 'Refresh now')).toBeEnabled();
  await closeCalendarSettings(p);
  await nav(p, 'Calendar');
  await button(p, 'Agenda').click();
  const rows = p.locator('.event-row');
  await button(p, 'Devon and shared events').click();
  await expect(rows.filter({ hasText: 'Practice' })).toHaveCount(1);
  await expect(rows.filter({ hasText: 'Picnic' })).toHaveCount(1);
  await button(p, 'Sample Family · shared events only').click();
  await expect(rows.filter({ hasText: 'Practice' })).toHaveCount(0);
  await expect(rows.filter({ hasText: 'Picnic' })).toHaveCount(1);
});

test('phone access is independent per person and calendar, including changes and removal', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  google.familyCalendars.push(
    { id: 'one@group.calendar.google.com', summary: 'Sample Family', accessRole: 'owner' },
    { id: 'two@group.calendar.google.com', summary: 'Sports', accessRole: 'owner' },
  );
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await action(p, 'Family calendars').click();
  for (const [person, name] of [
    ['Everyone', 'Sample Family'],
    ['Alex', 'Sports'],
  ]) {
    await action(p, 'Set up ' + person).click();
    await field(p, 'Calendar').selectOption({ label: name });
    await action(p, 'Use calendar').click();
  }
  await expect(action(p, 'Phone sharing')).toBeEnabled();
  await action(p, 'Phone sharing').click();
  await field(p, 'Family member').selectOption({ label: 'Devon' });
  await field(p, 'Google email').fill('devon@example.test');
  await action(p, 'Check access').click();
  const access = field(p, 'Access to Sample Family');
  await expect(access).toHaveValue('none');
  expect(google.scopes).toBe(sharingScope);
  await access.selectOption('writer');
  await action(p, 'Cancel').click();
  await expect(access).toHaveValue('none');
  await access.selectOption('reader');
  await expect(top(p)).toContainText('devon@example.test');
  expect(google.calendarRules.size).toBe(0);
  await action(p, 'Confirm sharing').click();
  await expect(access).toHaveValue('reader');
  await expect(field(p, 'Access to Sports')).toHaveValue('none');
  const key = 'one@group.calendar.google.com/user:devon@example.test';
  expect(google.calendarRules.get(key)?.role).toBe('reader');
  await field(p, 'Family member').selectOption({ label: 'Alex' });
  await expect(access).toHaveCount(0);
  await field(p, 'Google email').fill('other@example.test');
  await action(p, 'Check access').click();
  await expect(access).toHaveValue('none');
  await field(p, 'Family member').selectOption({ label: 'Devon' });
  await expect(field(p, 'Google email')).toHaveValue('devon@example.test');
  await action(p, 'Check access').click();
  await access.selectOption('writer');
  await action(p, 'Confirm sharing').click();
  await expect(access).toHaveValue('writer');
  expect(google.calendarRules.get(key)?.role).toBe('writer');
  google.calendarRules.get(key)!.etag = '"someone-else"';
  await access.selectOption('none');
  await action(p, 'Remove access').click();
  await expect(top(p)).toContainText('Check access again');
  expect(google.calendarRules.get(key)?.role).toBe('writer');
  await action(p, 'Cancel').click();
  await action(p, 'Check access').click();
  await expect(access).toHaveValue('writer');
  await access.selectOption('none');
  await action(p, 'Remove access').click();
  await expect(access).toHaveValue('none');
  expect(google.calendarRules.size).toBe(0);
  await action(p, 'Forget address').click();
  await expect(field(p, 'Google email')).toHaveValue('');
});

test('a personal calendar alone never silently receives an event for the whole household', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await expect(top(p)).toContainText(google.account);
  await action(p, 'Family calendars').click();
  await action(p, 'Set up Alex').click();
  await field(p, 'Calendar').selectOption({ label: 'Alex’s calendar' });
  await field(p, 'Allow edits on this display').check();
  await action(p, 'Use calendar').click();
  await expect(action(p, 'Phone sharing')).toBeDisabled();
  await action(p, 'Close').click();
  await closeCalendarSettings(p);
  await p.getByRole('button', { name: 'Add event' }).click();
  await expect(field(p, 'Google calendar')).toHaveValue('');
});

test('family setup stays accessible on a small display and never offers to change the owner', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await p.setViewportSize({ width: 800, height: 450 });
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await action(p, 'Family calendars').click();
  await checkScreen(p, 'Family calendars');
  await action(p, 'Set up Everyone').click();
  await checkScreen(p, 'Create shared calendar');
  await action(p, 'Create calendar').click();
  await action(p, 'Phone sharing').click();
  await field(p, 'Google email').fill(google.account);
  await action(p, 'Check access').click();
  await expect(top(p)).toContainText('Manager');
  await expect(field(p, 'Access to Our household')).toHaveCount(0);
  await checkScreen(p, 'Phone sharing');
  await expect(
    top(p)
      .locator('.modal-body')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).resolves.toBe(true);
  await action(p, 'Close').click();
  await action(p, 'Close').click();
  await action(p, 'Family calendars').click();
  await action(p, 'Phone sharing').click();
  google.signIn = 'deny';
  await action(p, 'Check access').click();
  await expect(top(p).getByRole('alert')).toBeVisible();
  expect(google.calendarRules.size).toBe(0);
});

test('a lost creation reply prompts a refresh and a retry cannot duplicate the calendar', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await action(p, 'Family calendars').click();
  await action(p, 'Set up Everyone').click();
  google.loseCreationReply = true;
  await action(p, 'Create calendar').click();
  await expect(top(p)).toContainText('may have created');
  google.loseCreationReply = false;
  await action(p, 'Create calendar').click();
  await expect(top(p)).toContainText('already has that name');
  expect(google.familyCalendars).toHaveLength(1);
  await action(p, 'Cancel').click();
  await action(p, 'Close').click();
  await action(p, 'Refresh now').click();
  await expect(action(p, 'Add Our household')).toBeVisible();
});
