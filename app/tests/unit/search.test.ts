import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, daysFrom } from '../../src/domain/dates.ts';
import { frequencies, type CalendarEvent } from '../../src/domain/model.ts';
import { belongsOn } from '../../src/domain/planner.ts';
import { findEvents, nearestOccurrence } from '../../src/domain/search.ts';
import { blankCalendar } from '../../src/domain/seed.ts';

const base: CalendarEvent = {
  id: 'one',
  title: 'Coffee',
  personId: null,
  day: '2096-02-29',
  lastDay: null,
  repeat: 'yearly',
  skip: [],
  until: '2108-12-31',
  time: '09:00',
  end: '10:00',
  location: 'Café on Main',
  notes: 'Remember the binder',
};

test('search jumps over a skipped leap year, missing month days and exceptions', () => {
  assert.equal(nearestOccurrence(base, '2096-03-01', 1), '2104-02-29');
  assert.equal(nearestOccurrence(base, '2104-02-28', -1), '2096-02-29');
  assert.equal(nearestOccurrence({ ...base, skip: ['2104-02-29'] }, '2100-01-01', 1), '2108-02-29');
  assert.equal(nearestOccurrence(base, '2109-01-01', 1), null);
  const monthly: CalendarEvent = { ...base, day: '2096-01-31', repeat: 'monthly', skip: ['2096-03-31'] };
  assert.equal(nearestOccurrence(monthly, '2096-02-01', 1), '2096-05-31');
  assert.equal(nearestOccurrence(monthly, '2096-04-15', -1), '2096-01-31');
});

test('both search directions agree with the dates shown by the calendar', () => {
  const span = daysFrom('2095-01-01', 5500);
  for (const repeat of frequencies) {
    const event: CalendarEvent = { ...base, repeat, skip: ['2096-03-01', '2096-04-12', '2104-02-29'] };
    if (repeat === 'once')
      Object.assign(event, { time: null, end: null, until: null, lastDay: '2096-03-05' });
    const dates = span.filter((date) => belongsOn(event, date));
    for (let i = 0; i < span.length; i += 13) {
      const pivot = span[i];
      assert.equal(
        nearestOccurrence(event, pivot, 1),
        dates.find((d) => d >= pivot) ?? null,
        repeat + ' from ' + pivot,
      );
      assert.equal(
        nearestOccurrence(event, pivot, -1),
        dates.findLast((d) => d <= pivot) ?? null,
        repeat + ' to ' + pivot,
      );
    }
  }
});

test('results combine name, notes, accent-insensitive location and person, once per series', () => {
  const d = blankCalendar('Home', ['Kai']);
  d.events.push(
    { ...base, personId: d.members[0].id },
    { ...base, id: 'two', title: 'Dentist', notes: '', location: '' },
  );
  assert.equal(findEvents(d, '  KAI coffee  cafe binder  ', '2104-02-29', false).length, 1);
  assert.equal(findEvents(d, 'coffee', '2104-02-29', true)[0].day, '2096-02-29');
  assert.equal(findEvents(d, '', '2104-02-29', true).length, 2);
  assert.equal(findEvents(d, 'missing', '2104-02-29', false).length, 0);
  assert.equal(findEvents(d, '', addDays(base.day, -1), true).length, 0);
});
