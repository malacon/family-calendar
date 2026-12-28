import { addDays, dateKey } from '../../src/domain/dates.ts';
import {
  configure,
  showCalendar,
  closeCalendarSettings,
  sampleEvent,
  test,
  type GoogleExample,
} from '../google.ts';
import { action, expect, field, top } from './fixtures.ts';
import type { Page } from '@playwright/test';

const destination = 'family@group.calendar.google.com';
async function setup(p: Page, google: GoogleExample) {
  google.familyCalendars.push({ id: destination, summary: 'Household', accessRole: 'owner' });
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar', 'Alex');
  await showCalendar(p, 'Household');
  await closeCalendarSettings(p);
  await p.locator('.event-row').click();
}

test('move an event once, after confirming the destination', async ({ calendar, google }) => {
  const p = calendar.page;
  google.events[google.account] = [sampleEvent('Picnic', dateKey())];
  await setup(p, google);
  await action(p, 'Edit event').click();
  await expect(field(p, 'Google calendar')).toBeVisible();
  await field(p, 'Google calendar').selectOption({ label: 'Household' });
  await expect(top(p)).toContainText('Shown for Everyone');
  await action(p, 'Move event').click();
  await expect(top(p)).toContainText('Household');
  await action(p, 'Cancel').click();
  expect(google.events[google.account]).toHaveLength(1);
  await action(p, 'Move event').click();
  await action(p, 'Confirm move').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.event-row')).toHaveCount(1);
  expect(google.events[google.account]).toHaveLength(0);
  expect(google.events[destination].map((e) => e.summary)).toEqual(['Picnic']);
  await p.locator('.event-row').click();
  await expect(top(p)).toContainText('Household');
});

test('move an entire series including a renamed occurrence, never an individual date', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const day = dateKey();
  const parent = {
    ...sampleEvent('Music', day, undefined, 'weekly'),
    etag: '"parent"',
    recurrence: ['RRULE:FREQ=WEEKLY;COUNT=2'],
  };
  google.series[parent.id] = parent;
  google.events[google.account] = [
    { ...sampleEvent('Concert', day, undefined, 'weekly_a'), recurringEventId: parent.id },
    { ...sampleEvent('Music', addDays(day, 7), undefined, 'weekly_b'), recurringEventId: parent.id },
  ];
  await setup(p, google);
  await action(p, 'Edit occurrence').click();
  await expect(field(p, 'Google calendar')).toHaveCount(0);
  await action(p, 'Cancel').click();
  await p.locator('.event-row').click();
  await action(p, 'Edit series').click();
  await field(p, 'Google calendar').selectOption({ label: 'Household' });
  await action(p, 'Move series').click();
  await expect(top(p)).toContainText('past and future');
  await action(p, 'Confirm move').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.event-row')).toHaveText(/Concert/);
  expect(google.events[destination].map((e) => e.summary)).toEqual(['Concert', 'Music']);
  expect(google.events[google.account]).toHaveLength(0);
  expect(
    google.requests.filter((r) => r.url.pathname.endsWith('/move')).map((r) => r.headers['if-match']),
  ).toEqual([parent.etag]);
});

test('a stale move keeps the latest version on the original calendar', async ({ calendar, google }) => {
  const p = calendar.page;
  const event = sampleEvent('Museum', dateKey(), 14);
  google.events[google.account] = [event];
  await setup(p, google);
  await action(p, 'Edit event').click();
  await field(p, 'Google calendar').selectOption({ label: 'Household' });
  await field(p, 'Event name').fill('Museum visit');
  await action(p, 'Move event').click();
  await expect(top(p)).toContainText('Move and edit separately');
  await field(p, 'Event name').fill('Museum');
  await action(p, 'Move event').click();
  event.etag = '"changed"';
  await action(p, 'Confirm move').click();
  await expect(top(p)).toContainText('event changed');
  expect(google.events[google.account]).toEqual([event]);
  expect(google.events[destination] ?? []).toHaveLength(0);
});

test('a shared destination displayed through another sign-in is offered, an unrelated primary is not', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const original = google.account;
  google.familyCalendars.push({ id: destination, summary: 'Household', accessRole: 'writer' });
  await configure(p);
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Alex’s calendar', 'Alex');
  await showCalendar(p, 'Household');
  google.account = 'devon@example.test';
  google.events[google.account] = [sampleEvent('Library', dateKey())];
  await action(p, 'Connect a Google account').click();
  await showCalendar(p, 'Devon’s calendar', 'Devon');
  await closeCalendarSettings(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit event').click();
  const choices = field(p, 'Google calendar').locator('option');
  await expect(choices).toHaveCount(2);
  await expect(choices.filter({ hasText: 'Alex’s calendar' })).toHaveCount(0);
  await field(p, 'Google calendar').selectOption({ label: 'Household · ' + original });
  await action(p, 'Move event').click();
  await action(p, 'Confirm move').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  expect(google.events[destination].map((e) => e.summary)).toEqual(['Library']);
  expect(google.events[google.account]).toHaveLength(0);
});

test('Google can refuse a split series without creating or deleting any dates', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const parent = {
    ...sampleEvent('Weekly class', dateKey(), undefined, 'class_R20260101'),
    recurrence: ['RRULE:FREQ=WEEKLY'],
  };
  google.series[parent.id] = parent;
  google.events[google.account] = [
    { ...sampleEvent('Weekly class', dateKey()), recurringEventId: parent.id },
  ];
  await setup(p, google);
  await action(p, 'Edit series').click();
  await field(p, 'Google calendar').selectOption({ label: 'Household' });
  await action(p, 'Move series').click();
  google.failWrite = 400;
  await action(p, 'Confirm move').click();
  await expect(top(p)).toContainText('Google declined this series move');
  expect(google.events[google.account]).toHaveLength(1);
  expect(google.events[destination] ?? []).toHaveLength(0);
  expect(
    google.requests
      .filter((r) => r.method !== 'GET' && r.url.pathname.includes('/events'))
      .map((r) => r.method),
  ).toEqual(['POST']);
});
