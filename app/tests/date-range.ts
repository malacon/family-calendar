import assert from 'node:assert/strict';
import {
  isDay,
  addDays,
  moveMonth,
  weekday,
  weekStart,
  monthStart,
  monthEnd,
  monthGrid,
  MIN_DAY,
  MAX_DAY,
  clock,
  duringHours,
} from '../src/domain/dates.ts';
import { belongsOn } from '../src/domain/planner.ts';
import type { CalendarEvent } from '../src/domain/model.ts';

// Keep the expected dates independent of JavaScript Date and the dashboard code.
const pad = (n: number) => String(n).padStart(2, '0'),
  key = (y: number, m: number, d: number) => y + '-' + pad(m) + '-' + pad(d),
  monthLengths = (y: number) => [
    31,
    28 + (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 1 : 0),
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
const base: CalendarEvent = {
  id: 'example',
  title: 'Example',
  day: '1800-01-01',
  until: null,
  skip: [],
  time: null,
  lastDay: null,
  end: null,
  notes: '',
  location: '',
  repeat: 'once',
  personId: null,
};
const leap: CalendarEvent = { ...base, day: '1804-02-29', repeat: 'yearly' },
  last: CalendarEvent = { ...base, day: '1800-01-31', repeat: 'monthly' },
  working: CalendarEvent = { ...base, repeat: 'weekdays' };
// Gregorian Zeller congruence, shifted so Sunday is zero.
const independentDay = (y: number, m: number, d: number) => {
  if (m < 3) {
    m += 12;
    y--;
  }
  const k = y % 100,
    j = Math.floor(y / 100);
  return (
    (d + Math.floor((13 * (m + 1)) / 5) + k + Math.floor(k / 4) + Math.floor(j / 4) + 5 * j + 6) % 7
  );
};
assert.equal(MIN_DAY, '1800-01-01');
assert.equal(MAX_DAY, '2399-12-31');
let count = 0,
  previous = '',
  months = 0,
  leapDays = 0,
  months31 = 0;
for (let y = 1800; y <= 2399; y++) {
  const lengths = monthLengths(y);
  for (let m = 1; m <= 12; m++) {
    const length = lengths[m - 1],
      start = key(y, m, 1),
      end = key(y, m, length);
    months++;
    assert.equal(monthStart(end), start);
    assert.equal(monthEnd(start), end);
    assert.equal(isDay(key(y, m, length + 1)), false);
    const ny = y + (m === 12 ? 1 : 0),
      nm = m === 12 ? 1 : m + 1;
    const py = y - (m === 1 ? 1 : 0),
      pm = m === 1 ? 12 : m - 1;
    const grid = ([0, 1] as const).map((first) => monthGrid(start, first));
    const offset = independentDay(y, m, 1);
    for (const first of [0, 1] as const) {
      const slot = (offset - first + 7) % 7;
      assert.equal(grid[first].length, Math.ceil((slot + length) / 7) * 7);
      assert.equal(grid[first][slot], start);
      assert.equal(grid[first][slot + length - 1], end);
    }
    for (let d = 1; d <= length; d++) {
      const day = key(y, m, d),
        dow = independentDay(y, m, d);
      if (previous) {
        assert.equal(addDays(previous, 1), day);
        assert.equal(addDays(day, -1), previous);
      }
      assert.equal(isDay(day), true);
      assert.equal(weekday(day), dow);
      assert.equal(moveMonth(day, 1), key(ny, nm, Math.min(d, monthLengths(ny)[nm - 1])));
      assert.equal(moveMonth(day, -1), key(py, pm, Math.min(d, monthLengths(py)[pm - 1])));
      for (const first of [0, 1] as const) {
        const col = ((offset - first + 7) % 7) + d - 1;
        assert.equal(grid[first][col], day);
        assert.equal(weekStart(day, first), grid[first][col - (col % 7)]);
      }
      assert.equal(belongsOn(working, day), dow >= 1 && dow <= 5);
      assert.equal(belongsOn(leap, day), m === 2 && d === 29);
      assert.equal(belongsOn(last, day), d === 31);
      if (m === 2 && d === 29) leapDays++;
      if (d === 31) months31++;
      count++;
      previous = day;
    }
  }
}
assert.equal(previous, MAX_DAY);
assert.ok(!isDay(addDays(MIN_DAY, -1)));
assert.ok(!isDay(addDays(MAX_DAY, 1)));
console.log({ count, months, numberOfGrids: months * 2, leapDays, months31 });

// Compare every minute to regular and overnight windows with quarter-hour endpoints.
const times = Array.from({ length: 1440 }, (_, i) => pad(Math.floor(i / 60)) + ':' + pad(i % 60));
let combinations = 0;
for (let m = 0; m < times.length; m++) {
  const h = Math.floor(m / 60);
  assert.equal(clock(times[m], true), times[m]);
  assert.equal(clock(times[m]), (h % 12 || 12) + ':' + pad(m % 60) + (h < 12 ? ' AM' : ' PM'));
  for (let start = 0; start < 1440; start += 15) {
    for (let end = 0; end < 1440; end += 15) {
      // Restrict this pass to windows with different start and end times.
      if (start === end) continue;
      const offset = (m + 1440 - start) % 1440,
        duration = (end + 1440 - start) % 1440;
      assert.equal(duringHours(times[m], { start: times[start], end: times[end] }), offset < duration);
      combinations++;
    }
  }
}
console.log('All 1,440 clock minutes and', combinations, 'display-hours combinations passed.');
