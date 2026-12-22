import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  clock,
  dateKey,
  duringHours,
  isDay,
  monthEnd,
  monthGrid,
  monthStart,
  moveMonth,
  rangeLabel,
  timeKey,
  weekDays,
  weekday,
} from '../../src/domain/dates.ts';
import {
  belongsOn,
  currentOrNext,
  eventsOn,
  occurrence,
  skipOccurrence,
} from '../../src/domain/planner.ts';
import { demoCalendar } from '../../src/domain/seed.ts';
import { validated } from '../../src/domain/model.ts';

test('calendar date keys refer to the local day, including late evenings and early mornings', () => {
  for (const hour of [0, 1, 10, 23]) {
    const date = new Date(2026, 11, 31, hour, 7);
    assert.equal(dateKey(date), '2026-12-31');
    assert.equal(timeKey(date), String(hour).padStart(2, '0') + ':07');
  }
  assert.equal(clock('00:00'), '12:00 AM');
  assert.equal(clock('12:00'), '12:00 PM');
  assert.equal(clock('22:30'), '10:30 PM');
  assert.equal(clock('23:59', true), '23:59');
});

test('real calendar arithmetic handles DST, leap days, clamping and December rollover', () => {
  assert.equal(addDays('2026-03-08', 1), '2026-03-09');
  assert.equal(addDays('2026-11-01', 1), '2026-11-02');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(moveMonth('2026-01-31', 1), '2026-02-28');
  assert.equal(moveMonth('2028-01-31', 1), '2028-02-29');
  assert.equal(moveMonth('2028-02-29', 1, 31), '2028-03-31');
  assert.equal(moveMonth('2027-01-11', -1), '2026-12-11');
  assert.equal(monthEnd('2100-02-01'), '2100-02-28');
  assert.ok(!isDay('2026-02-29'));
  assert.ok(!isDay('2026-08-32'));
  assert.ok(isDay('2028-02-29'));
  assert.ok(!isDay('2026-01-1'));
  assert.deepEqual(weekDays('2026-12-31', 1), [
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
  ]);
  assert.equal(rangeLabel('2026-12-27', '2027-01-02'), 'Dec 27, 2026 – Jan 2, 2027');
});

test('display hours include the start, exclude the end and handle overnight windows', () => {
  const regular = { start: '07:00', end: '21:00' };
  const overnight = { start: '20:00', end: '02:30' };
  assert.equal(duringHours('07:00', regular), true);
  assert.equal(duringHours('21:00', regular), false);
  assert.equal(duringHours('00:00', regular), false);
  assert.equal(duringHours('00:00', overnight), true);
  assert.equal(duringHours('23:59', overnight), true);
  assert.equal(duringHours('02:30', overnight), false);
  assert.equal(duringHours('22:00', null), true);
});

test('the Home schedule follows an ongoing event until its end and then advances', () => {
  const row = demoCalendar('2026-12-22').events[0];
  const appointments = [
    { ...row, time: null, end: null },
    { ...row, time: '09:00', end: '10:30' },
    { ...row, time: '10:30', end: null },
    { ...row, time: '11:15', end: '12:00' },
  ];
  assert.equal(currentOrNext(appointments, '05:00'), appointments[1]);
  assert.equal(currentOrNext(appointments, '10:29'), appointments[1]);
  assert.equal(currentOrNext(appointments, '10:30'), appointments[2]);
  assert.equal(currentOrNext(appointments, '10:31'), appointments[3]);
  assert.equal(currentOrNext(appointments, '12:00'), undefined);
});

test('all month grids are continuous, four to six weeks, with both Sunday and Monday starts', () => {
  for (let month = 0; month < 12 * 400; month++) {
    const anchor = moveMonth('1900-01-15', month);
    for (const first of [0, 1] as const) {
      const grid = monthGrid(anchor, first);
      assert.ok([28, 35, 42].includes(grid.length));
      assert.equal(weekday(grid[0]), first);
      assert.ok(grid.slice(0, 7).includes(monthStart(anchor)));
      assert.ok(grid.slice(-7).includes(monthEnd(anchor)));
      assert.equal(grid.at(-1), addDays(grid[0], grid.length - 1));
      assert.equal(new Set(grid).size, grid.length);
    }
  }
});

test('recurring events respect their start, end, weekday and missing month dates', () => {
  const data = demoCalendar('2026-12-22');
  const event = data.events[0];
  event.day = '2027-01-31';
  event.repeat = 'monthly';
  assert.equal(belongsOn(event, '2026-12-31'), false);
  assert.equal(belongsOn(event, '2027-02-28'), false);
  assert.equal(belongsOn(event, '2027-03-31'), true);
  event.repeat = 'weekdays';
  assert.equal(belongsOn(event, '2027-01-31'), false);
  assert.equal(belongsOn(event, '2027-02-01'), true);
  event.repeat = 'daily';
  event.until = '2027-02-05';
  assert.equal(belongsOn(event, '2027-02-05'), true);
  assert.equal(belongsOn(event, '2027-02-06'), false);
  event.day = '2028-02-29';
  event.repeat = 'yearly';
  event.until = null;
  assert.equal(belongsOn(event, '2029-02-28'), false);
  assert.equal(belongsOn(event, '2032-02-29'), true);
});

test('moving an occurrence leaves the rest of its series and all-day dates intact', () => {
  const d = demoCalendar('2026-12-22');
  const piano = d.events.find((e) => e.title === 'Piano lesson')!;
  assert.equal(eventsOn(d, '2026-12-22').length, 4);
  const replacement = occurrence(piano, '2026-12-22');
  replacement.day = '2026-12-23';
  skipOccurrence(d, piano.id, '2026-12-22');
  d.events.push(replacement);
  assert.equal(eventsOn(d, '2026-12-22').length, 3);
  assert.ok(eventsOn(d, '2026-12-23').includes(replacement));
  assert.ok(eventsOn(d, '2026-12-29').includes(piano));
  d.events.push({ ...occurrence(piano, '2026-12-31'), time: null, lastDay: '2027-01-02' });
  assert.equal(eventsOn(d, '2027-01-01')[0].time, null);
  validated(d);
});
