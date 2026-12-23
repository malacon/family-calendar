import { addDays, dateKey } from '../../src/domain/dates.ts';
import { connectCalendar, sampleEvent, test, type GoogleExample } from '../google.ts';
import { action, button, expect, field, top } from './fixtures.ts';

function lesson(google: GoogleExample) {
  const today = dateKey();
  const first = addDays(today, -28);
  const parent = {
    ...sampleEvent('Piano lesson', first, 16, 'parent123'),
    etag: '"series-1"',
    recurrence: ['RRULE:FREQ=WEEKLY;COUNT=12'],
    location: 'Studio',
    attendees: [{ self: true }, { responseStatus: 'accepted' }],
  };
  parent.start.timeZone = parent.end.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  google.series[parent.id] = parent;
  google.events[google.account] = [
    { ...sampleEvent('Recital', today, 19, 'parent123_a'), recurringEventId: parent.id },
    {
      ...sampleEvent('Piano lesson', addDays(today, 7), 16, 'parent123_b'),
      recurringEventId: parent.id,
    },
  ];
  return { today, first, parent };
}

test('edit a whole series from a changed occurrence using Google’s original details and version', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const { first, today, parent } = lesson(google);
  google.expandedSeries = [
    sampleEvent('Recital', today, 19, 'parent123_a'),
    sampleEvent('Weekly piano', addDays(today, 7), 16, 'parent123_b'),
  ];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit series').click();
  await expect(field(p, 'Event name')).toHaveValue('Piano lesson');
  await expect(field(p, 'First date')).toHaveValue(first);
  await expect(field(p, 'Start time')).toHaveValue('16:00');
  await expect(field(p, 'Location (optional)')).toHaveValue('Studio');
  await expect(action(p, 'Delete')).toHaveCount(0);
  await field(p, 'Event name').fill('Weekly piano');
  await action(p, 'Save series').click();
  await expect(top(p)).toContainText('guests');
  await action(p, 'Cancel').click();
  expect(google.requests.filter((r) => r.method === 'PATCH')).toHaveLength(0);
  await action(p, 'Save series').click();
  await action(p, 'Update series').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  const writes = google.requests.filter((r) => r.method === 'PATCH');
  expect(writes).toHaveLength(1);
  expect(writes[0].url.pathname).toMatch(/\/events\/parent123$/);
  expect(writes[0].headers['if-match']).toBe(parent.etag);
  expect(writes[0].url.searchParams.get('sendUpdates')).toBe('all');
  expect(JSON.parse(writes[0].body)).toEqual({ summary: 'Weekly piano' });
  await expect(p.locator('.event-row')).toHaveCount(1);
  await expect(p.locator('.event-row')).toContainText('Recital');
  await button(p, 'Calendar for today').click();
  await button(p, 'Find an event').click();
  await field(p, 'Search all events').fill('weekly piano');
  await expect(top(p).locator('.option-row')).toHaveCount(1);
});

test('change the series schedule and end date, preserving excluded dates and named time zone', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const { today, parent } = lesson(google);
  const excluded = 'EXDATE:20260308T224500Z';
  parent.recurrence.push(excluded);
  parent.start.timeZone = parent.end.timeZone = 'America/Los_Angeles';
  parent.start.dateTime = '2026-02-08T16:00:00-08:00';
  parent.end.dateTime = '2026-02-08T17:00:00-08:00';
  google.expandedSeries = [sampleEvent('Piano lesson', today, 15, 'parent123_a')];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit series').click();
  await expect(field(p, 'Repeat')).toHaveValue('weekly');
  await expect(field(p, 'Ends')).toHaveValue('count');
  await expect(field(p, 'Occurrences')).toHaveValue('12');
  await field(p, 'First date').fill('2026-02-22');
  await field(p, 'Start time').fill('15:45');
  await field(p, 'Repeat').selectOption('daily');
  await field(p, 'Repeat every').fill('2');
  await field(p, 'Ends').selectOption('date');
  await field(p, 'Repeat until').fill('2027-07-15');
  await action(p, 'Save series').click();
  await action(p, 'Update series').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  const writes = google.requests.filter((r) => r.method === 'PATCH');
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0].body)).toEqual({
    start: { dateTime: '2026-02-22T23:45:00.000Z', timeZone: 'America/Los_Angeles' },
    end: { dateTime: '2026-02-23T01:00:00.000Z', timeZone: 'America/Los_Angeles' },
    recurrence: ['RRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20270716T065959Z', excluded],
  });
  await expect(p.locator('.event-row')).toContainText('Piano lesson');
});

test('a confirmed series save with a failed refresh closes the editor and warns against submitting twice', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const { today } = lesson(google);
  google.expandedSeries = [
    sampleEvent('Updated lesson', today, 14, 'parent123_a'),
    sampleEvent('Updated lesson', addDays(today, 7), 14, 'parent123_b'),
  ];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit series').click();
  await field(p, 'Event name').fill('Updated lesson');
  google.failPage[google.account] = 503;
  await action(p, 'Save series').click();
  await action(p, 'Update series').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.event-row')).toContainText('Recital');
  await p.getByRole('button', { name: /Check sync/ }).click();
  await expect(top(p)).toContainText('Google confirmed the change');
  delete google.failPage[google.account];
  await action(p, 'Refresh now').click();
  await expect(top(p)).not.toContainText('Google confirmed the change');
  await action(p, 'Close').click();
  await expect(p.locator('.event-row')).toContainText('Updated lesson');
  expect(google.requests.filter((r) => r.method === 'PATCH')).toHaveLength(1);
});

test('remove only a custom series ending without rewriting its dates or exclusions', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const { parent, today } = lesson(google);
  const rule = 'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1';
  const extra = 'RDATE;VALUE=DATE:20260609';
  const omit = 'EXDATE;VALUE=DATE:20260601';
  parent.recurrence = [rule + ';COUNT=14', extra, omit];
  parent.start = { date: '2026-03-02' };
  parent.end = { date: '2026-03-04' };
  google.expandedSeries = [sampleEvent('Piano lesson', today, undefined, 'parent123_1')];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit series').click();
  await expect(field(p, 'Repeat')).toHaveValue('custom');
  await expect(field(p, 'Last day (optional)')).toHaveValue('2026-03-03');
  await expect(field(p, 'Occurrences')).toHaveValue('14');
  await field(p, 'Ends').selectOption('never');
  await action(p, 'Save series').click();
  await action(p, 'Update series').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  const writes = google.requests.filter((r) => r.method === 'PATCH');
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0].body)).toEqual({ recurrence: [rule, extra, omit] });
});

test('a newer series edit elsewhere protects the Google rule and does not commit local people from an unsaved draft', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const { parent } = lesson(google);
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit series').click();
  await field(p, 'Event name').fill('New draft');
  await action(p, 'Show for').click();
  await top(p).getByRole('checkbox', { name: 'Devon', exact: true }).check();
  parent.etag = '"edited-on-phone"';
  parent.recurrence = ['RRULE:FREQ=DAILY'];
  await action(p, 'Save series').click();
  await action(p, 'Update series').click();
  await expect(top(p).getByRole('alert')).toContainText('changed');
  await expect(field(p, 'Event name')).toHaveValue('New draft');
  await action(p, 'Cancel').click();
  await expect(p.locator('.event-row .badge')).toHaveText('Alex');
  expect(google.requests.filter((r) => r.method === 'PATCH')).toHaveLength(0);
  await p.locator('.event-row').click();
  await action(p, 'Edit series').click();
  await expect(field(p, 'Repeat')).toHaveValue('daily');
});

test('change an all-day series to the last Wednesday and stop after six dates', async ({
  calendar,
  google,
}) => {
  const p = calendar.page;
  const { parent, today } = lesson(google);
  parent.start = { date: '2026-03-04' };
  parent.end = { date: '2026-03-06' };
  parent.recurrence = ['RRULE:FREQ=MONTHLY;BYDAY=1WE'];
  google.expandedSeries = [sampleEvent('Piano lesson', today, undefined, 'parent123_b')];
  await connectCalendar(p);
  await p.locator('.event-row').click();
  await action(p, 'Edit series').click();
  await expect(field(p, 'Repeat on')).toHaveValue('ordinal');
  await field(p, 'First date').fill('2026-03-25');
  await expect(field(p, 'Last day (optional)')).toHaveValue('2026-03-26');
  await field(p, 'Repeat on').selectOption({ label: 'The last Wednesday' });
  await field(p, 'Ends').selectOption('count');
  await field(p, 'Occurrences').fill('6');
  await action(p, 'Save series').click();
  await action(p, 'Update series').click();
  await expect(p.locator('dialog')).toHaveCount(0);
  const writes = google.requests.filter((r) => r.method === 'PATCH');
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0].body)).toEqual({
    start: { date: '2026-03-25' },
    end: { date: '2026-03-27' },
    recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=-1WE;COUNT=6'],
  });
});
