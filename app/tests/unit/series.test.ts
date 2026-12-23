import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  googleChange,
  googleEvents,
  type GoogleSeries,
  type Source,
} from '../../src/domain/google-calendar.ts';
import { readPattern, repeatChange } from '../../src/domain/recurrence.ts';

const zone = 'America/Los_Angeles';
const lesson: GoogleSeries = {
  id: 'piano123',
  etag: '"v1"',
  summary: 'Piano',
  location: null,
  description: null,
  locked: false,
  eventType: 'default',
  organizer: { self: true },
  attendees: null,
  start: { date: null, dateTime: '2026-03-01T23:45:00Z', timeZone: zone },
  end: { date: null, dateTime: '2026-03-02T00:45:00Z', timeZone: zone },
  recurringEventId: null,
  recurrence: ['RRULE:FREQ=WEEKLY'],
};

function firstEvent(master = lesson) {
  const source: Source = {
    key: 'music',
    name: 'Music',
    role: 'owner',
    primary: true,
    issue: null,
    editPreference: true,
    selected: true,
    memberIds: [],
    allowEdits: true,
    lastSync: null,
    events: [master],
    labels: null,
    elsewhere: false,
  };
  return googleEvents([source], [], master.start.timeZone)[0];
}

test('a series keeps its own wall time across daylight saving and refuses a missing local hour', () => {
  const first = firstEvent();
  assert.equal(first.day, '2026-03-01');
  assert.equal(first.time, '15:45');
  assert.equal(first.end, '16:45');
  const moved = googleChange({ ...first, day: '2026-03-15' }, first, zone);
  assert.equal(moved.start, '2026-03-15T22:45:00.000Z');
  assert.equal(moved.end, '2026-03-15T23:45:00.000Z');
  assert.equal(moved.timeZone, zone);
  assert.throws(
    () => googleChange({ ...first, day: '2026-03-08', time: '02:30' }, first, zone),
    /skipped/,
  );
});

test('edit an every-other-week schedule and its inclusive last date in the original time zone', () => {
  const series = {
    ...lesson,
    recurrence: [
      'RRULE:FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=SU,WE;UNTIL=20260316T065959Z',
      'EXDATE;TZID=America/Los_Angeles:20260304T154500',
    ],
  };
  const first = firstEvent(series);
  const pattern = readPattern(series, first.day);
  assert.equal(pattern.frequency, 'weekly');
  assert.equal(pattern.interval, '2');
  assert.deepEqual(pattern.days, [0, 3]);
  assert.equal(pattern.until, '2026-03-15');
  assert.deepEqual(repeatChange(series, first, first, pattern), {});
  assert.deepEqual(repeatChange(series, first, first, { ...pattern, until: '2026-11-01' }), {
    recurrenceEnd: 'UNTIL=20261102T075959Z',
  });
  assert.deepEqual(
    repeatChange(series, first, first, {
      ...pattern,
      days: [0, 1, 4],
      interval: '3',
      ends: 'count',
      count: '9',
    }),
    { recurrence: 'RRULE:FREQ=WEEKLY;INTERVAL=3;BYDAY=SU,MO,TH;WKST=SU;COUNT=9' },
  );
});

test('monthly schedules follow a date, a numbered weekday, or the last weekday as the first date moves', () => {
  const series = { ...lesson, recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=1SU;COUNT=3'] };
  const first = firstEvent(series);
  const pattern = readPattern(series, first.day);
  assert.equal(pattern.frequency, 'monthly');
  assert.equal(pattern.monthly, 'ordinal');
  assert.deepEqual(repeatChange(series, first, first, pattern), {});
  const moved = { ...first, day: '2026-03-25' };
  assert.deepEqual(repeatChange(series, first, moved, pattern), {
    recurrence: 'RRULE:FREQ=MONTHLY;BYDAY=4WE;COUNT=3',
  });
  assert.deepEqual(repeatChange(series, first, moved, { ...pattern, monthly: 'last' }), {
    recurrence: 'RRULE:FREQ=MONTHLY;BYDAY=-1WE;COUNT=3',
  });
  assert.deepEqual(repeatChange(series, first, moved, { ...pattern, monthly: 'date' }), {
    recurrence: 'RRULE:FREQ=MONTHLY;COUNT=3',
  });
  assert.throws(() => repeatChange(series, first, first, { ...pattern, monthly: 'last' }), /last/i);
  assert.equal(
    readPattern({ ...series, recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=WE;BYSETPOS=-1'] }, moved.day)
      .monthly,
    'last',
  );
});

test('preserve unfamiliar patterns, inclusive all-day endings and exceptions when changing the ending', () => {
  const series = {
    ...lesson,
    start: { date: '2026-03-02', dateTime: null },
    end: { date: '2026-03-04', dateTime: null },
    recurrence: [
      'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1;COUNT=8',
      'EXDATE;VALUE=DATE:20260401',
    ],
  };
  const first = firstEvent(series);
  const pattern = readPattern(series, first.day);
  assert.equal(pattern.frequency, 'custom');
  assert.equal(first.lastDay, '2026-03-03');
  assert.deepEqual(
    repeatChange(series, first, first, { ...pattern, ends: 'date', until: '2026-11-01' }),
    { recurrenceEnd: 'UNTIL=20261101' },
  );
  assert.deepEqual(repeatChange(series, first, first, { ...pattern, ends: 'never' }), {
    recurrenceEnd: '',
  });
  assert.throws(
    () => repeatChange(series, first, { ...first, time: '11:00' }, pattern),
    /extra or excluded dates/,
  );
  assert.throws(() => repeatChange(series, first, first, { ...pattern, count: '0' }), /whole number/);
  assert.throws(
    () => repeatChange(series, first, first, { ...pattern, ends: 'date', until: '2026-03-01' }),
    /first date/,
  );
});
