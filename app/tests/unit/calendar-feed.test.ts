import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedEvents, readFeed } from '../../src/domain/calendar-feed.ts';

const today = '2026-12-24';
const feed = (...lines: string[]) => ['BEGIN:VCALENDAR', ...lines, 'END:VCALENDAR', ''].join('\r\n');
const event = (...lines: string[]) => ['BEGIN:VEVENT', 'UID:one', ...lines, 'END:VEVENT'];
const read = (...lines: string[]) => feedEvents(feed(...lines), today).events;
const starts = (...lines: string[]) =>
  read(...event(...lines)).map((e) => e.start.date ?? e.start.dateTime);

test('a single event keeps its text, instant and exact end', () => {
  const [only, ...others] = read(
    ...event(
      'SUMMARY:Dentist\\, Alex',
      'LOCATION:12 Oak St\\; Suite 2',
      'DESCRIPTION:Bring:\\nthe form\\\\s',
      'DTSTART;TZID=America/New_York:20261230T093000',
      'DTEND;TZID="America/New_York":20261230T101500',
    ),
  );
  assert.equal(others.length, 0);
  assert.equal(only.id, 'one');
  assert.equal(only.recurringEventId, null);
  assert.equal(only.summary, 'Dentist, Alex');
  assert.equal(only.location, '12 Oak St; Suite 2');
  assert.equal(only.description, 'Bring:\nthe form\\s');
  assert.equal(only.start.dateTime, '2026-12-30T14:30:00.000Z');
  assert.equal(only.end.dateTime, '2026-12-30T15:15:00.000Z');
  assert.equal(only.etag, null);
});

test('folded lines join and all-day events use an exclusive end', () => {
  const [trip] = read(
    'BEGIN:VEVENT',
    'UID:a',
    'SUMMARY:Grandma',
    ' ’s house',
    'DTSTART;VALUE=DATE:20270101',
    'DTEND;VALUE=DATE:20270104',
    'END:VEVENT',
  );
  assert.equal(trip.summary, 'Grandma’s house');
  assert.deepEqual([trip.start.date, trip.end.date], ['2027-01-01', '2027-01-04']);
  const [day] = read(...event('DTSTART;VALUE=DATE:20270101'));
  assert.equal(day.end.date, '2027-01-02');
  const [length] = read(...event('DTSTART:20270101T100000Z', 'DURATION:PT1H30M'));
  assert.equal(length.end.dateTime, '2027-01-01T11:30:00.000Z');
});

test('a weekly event keeps its local time when the clocks change', () => {
  const found = starts('DTSTART;TZID=America/Los_Angeles:20270307T180000', 'RRULE:FREQ=WEEKLY;COUNT=2');
  assert.deepEqual(found, ['2027-03-08T02:00:00.000Z', '2027-03-15T01:00:00.000Z']);
});

test('a time skipped by a clock change moves an hour later', () => {
  assert.deepEqual(starts('DTSTART;TZID=America/Los_Angeles:20270314T023000'), [
    '2027-03-14T10:30:00.000Z',
  ]);
});

test('Outlook zones come from their description in the file', () => {
  const zone = (name: string) => [
    'BEGIN:VTIMEZONE',
    'TZID:' + name,
    'BEGIN:STANDARD',
    'DTSTART:16010101T020000',
    'TZOFFSETFROM:-0700',
    'TZOFFSETTO:-0800',
    'RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=1SU;BYMONTH=11',
    'END:STANDARD',
    'BEGIN:DAYLIGHT',
    'DTSTART:16010101T020000',
    'TZOFFSETFROM:-0800',
    'TZOFFSETTO:-0700',
    'RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=2SU;BYMONTH=3',
    'END:DAYLIGHT',
    'END:VTIMEZONE',
  ];
  for (const name of ['Pacific Standard Time', 'tzone://Microsoft/Custom']) {
    const found = read(
      ...zone(name),
      ...event(`DTSTART;TZID="${name}":20270313T090000`, 'RRULE:FREQ=DAILY;COUNT=2'),
    );
    assert.deepEqual(
      found.map((e) => e.start.dateTime),
      ['2027-03-13T17:00:00.000Z', '2027-03-14T16:00:00.000Z'],
    );
  }
});

test('changed, canceled and excluded dates replace those of the rule', () => {
  const found = read(
    ...event(
      'SUMMARY:Swim',
      'DTSTART;TZID=America/Los_Angeles:20270104T160000',
      'DTEND;TZID=America/Los_Angeles:20270104T170000',
      'RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20270202T075959Z',
      'EXDATE;TZID=America/Los_Angeles:20270111T160000',
    ),
    // The original start can be written in another zone.
    ...event(
      'SUMMARY:Swim meet',
      'RECURRENCE-ID:20270119T000000Z',
      'DTSTART;TZID=America/Los_Angeles:20270120T100000',
      'DTEND;TZID=America/Los_Angeles:20270120T120000',
    ),
    ...event('STATUS:CANCELLED', 'RECURRENCE-ID:20270126T000000Z', 'DTSTART:20270126T000000Z'),
  );
  assert.deepEqual(
    found.map((e) => [e.summary, e.start.dateTime]).sort((a, b) => (a[1]! < b[1]! ? -1 : 1)),
    [
      ['Swim', '2027-01-05T00:00:00.000Z'],
      ['Swim meet', '2027-01-20T18:00:00.000Z'],
      ['Swim', '2027-02-02T00:00:00.000Z'],
    ],
  );
  // Labels refer to these names, on this display and in the Windows app.
  assert.ok(found.every((e) => e.recurringEventId === 'one'));
  assert.ok(found.some((e) => e.id === 'one#20270119T000000Z'));
});

test('an invitation to one date of a series appears without the series', () => {
  const [only] = read(...event('RECURRENCE-ID:20270119T000000Z', 'DTSTART:20270119T010000Z'));
  assert.equal(only.start.dateTime, '2027-01-19T01:00:00.000Z');
});

test('common repeat rules land on the expected days', () => {
  const from = (rule: string, day = '20270101') => starts('DTSTART;VALUE=DATE:' + day, 'RRULE:' + rule);
  assert.deepEqual(from('FREQ=MONTHLY;COUNT=3', '20270131'), ['2027-01-31', '2027-03-31', '2027-05-31']);
  assert.deepEqual(from('FREQ=MONTHLY;BYDAY=-1FR;COUNT=3', '20270129'), [
    '2027-01-29',
    '2027-02-26',
    '2027-03-26',
  ]);
  assert.deepEqual(from('FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=2', '20270129'), [
    '2027-01-29',
    '2027-02-26',
  ]);
  assert.deepEqual(from('FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,SU;WKST=SU;COUNT=4', '20270105'), [
    '2027-01-05',
    '2027-01-17',
    '2027-01-19',
    '2027-01-31',
  ]);
  assert.deepEqual(from('FREQ=DAILY;UNTIL=20270103'), ['2027-01-01', '2027-01-02', '2027-01-03']);
  assert.deepEqual(from('FREQ=YEARLY', '20040229'), ['2028-02-29']);
  assert.deepEqual(from('FREQ=YEARLY;BYDAY=4TH;BYMONTH=11', '20201126'), ['2026-11-26', '2027-11-25']);
});

test('a birthday from decades ago shows only within the visible dates', () => {
  assert.deepEqual(starts('DTSTART;VALUE=DATE:19610704', 'RRULE:FREQ=YEARLY'), [
    '2026-07-04',
    '2027-07-04',
  ]);
});

test('impossible rules finish quickly and never freeze the display', () => {
  const started = performance.now();
  for (const rule of [
    'FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30',
    'FREQ=MONTHLY;INTERVAL=12;BYMONTH=2',
    'FREQ=DAILY;INTERVAL=7;BYDAY=TU',
    'FREQ=YEARLY;INTERVAL=1e300',
    'FREQ=YEARLY;INTERVAL=-1',
    'FREQ=SECONDLY',
    'FREQ',
    'nonsense',
  ])
    for (const year of ['0001', '2027']) starts(`DTSTART;VALUE=DATE:${year}0101`, 'RRULE:' + rule);
  assert.ok(performance.now() - started < 1000);
});

test('unreadable dates and missing parts are skipped', () => {
  assert.deepEqual(starts('DTSTART:20271340T990000Z'), []);
  assert.deepEqual(starts('SUMMARY:No date'), []);
  assert.deepEqual(read('BEGIN:VEVENT', 'DTSTART:20270101T100000Z', 'END:VEVENT'), []);
  assert.deepEqual(feedEvents('not a calendar', today).events, []);
});

test('an enormous calendar stops at a limit and says so', () => {
  const many = Array.from({ length: 40 }, (_, i) => [
    'BEGIN:VEVENT',
    'UID:' + i,
    'DTSTART;VALUE=DATE:20250101',
    'RRULE:FREQ=DAILY',
    'END:VEVENT',
  ]).flat();
  const { events, complete } = feedEvents(feed(...many), today);
  assert.equal(events.length, 20000);
  assert.equal(complete, false);
});

test('an unchanged calendar is read once a day', () => {
  const text = feed(...event('DTSTART:20270101T100000Z'));
  const first = readFeed('key', text, today);
  assert.equal(readFeed('key', text, today), first);
  assert.notEqual(readFeed('key', text, '2026-12-25'), first);
});
