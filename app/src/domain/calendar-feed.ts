import { dateKey, moveMonth, type Day } from './dates.ts';
import type { GoogleEvent } from './google-calendar.ts';
import { seriesInstant } from './series-time.ts';

// Read a calendar link's iCalendar text (RFC 5545). A link can point anywhere,
// so every loop ends with the visible dates, even for a rule that never matches.
type Line = { name: string; params: Record<string, string>; value: string };
type Item = { name: string; lines: Line[]; items: Item[] };
type Stamp = { day: Day; time: string | null; zone: string | null };
type Rule = Record<string, string>;
type Change = { at: number; offset: number };

const dayMs = 86400000;
const number = (day: Day) => Date.parse(day + 'T00:00:00Z') / dayMs;
const day = (value: number) => new Date(value * dayMs).toISOString().slice(0, 10) as Day;
const weekdays = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const weekdayOf = (value: number) => (((value + 4) % 7) + 7) % 7;
const maxEvents = 20000;

function parse(text: string) {
  const root: Item = { name: '', lines: [], items: [] };
  const open = [root];
  for (const raw of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    // A parameter can quote a colon, as in TZID="tzone://Microsoft/Custom".
    const match = /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^":;]*))*):(.*)$/.exec(raw);
    if (!match) continue;
    const name = match[1].toUpperCase(),
      value = match[3];
    const parent = open[open.length - 1];
    if (name === 'BEGIN') {
      const item: Item = { name: value.trim().toUpperCase(), lines: [], items: [] };
      parent.items.push(item);
      open.push(item);
    } else if (name === 'END') {
      if (open.length > 1) open.pop();
    } else {
      const params: Record<string, string> = {};
      for (const [, key, content] of match[2].matchAll(/;([\w-]+)=("[^"]*"|[^;]*)/g))
        params[key.toUpperCase()] = content.replace(/^"|"$/g, '');
      parent.lines.push({ name, params, value });
    }
  }
  return root.items.filter((item) => item.name === 'VCALENDAR');
}

const find = (item: Item, name: string) => item.lines.find((line) => line.name === name);
const words = (line?: Line) =>
  line ? line.value.replace(/\\([nN,;\\])/g, (_, c: string) => (/n/i.test(c) ? '\n' : c)) : null;

function stamps(line?: Line): Stamp[] {
  return (line?.value ?? '').split(',').flatMap((text): Stamp[] => {
    const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(text.trim());
    const date = m && m[1] + '-' + m[2] + '-' + m[3];
    // Zone descriptions start in 1601, before the dates the planner accepts.
    if (!m || !date || !(Date.parse(date + 'T00:00:00Z') >= -2e13) || day(number(date)) !== date)
      return [];
    if (!m[4]) return [{ day: date, time: null, zone: null }];
    if (+m[4] > 23 || +m[5] > 59) return [];
    const time = m[4] + ':' + m[5] + ':' + (m[6] && +m[6] < 60 ? m[6] : '00');
    return [{ day: date, time, zone: m[7] ? 'UTC' : (line?.params.TZID ?? null) }];
  });
}

function readRule(line?: Line): Rule | undefined {
  if (!line) return;
  return Object.fromEntries(
    line.value
      .toUpperCase()
      .split(';')
      .map((part) => part.split('=', 2)),
  );
}

const numbers = (text?: string) => (text ? text.split(',').map(Number).filter(Number.isInteger) : []);

// The nth item from the start, or from the end when n is negative.
const nth = (items: number[], n: number) => (n ? items[n > 0 ? n - 1 : items.length + n] : undefined);

// Days on which a rule repeats, in order. Each pass covers one day, week, month
// or year, so the work is limited by the distance to the last visible day.
function* repeats(rule: Rule, first: number, from: number, last: number) {
  const interval = Math.min(10000, Math.max(1, Math.trunc(Number(rule.INTERVAL)) || 1));
  const count = rule.COUNT ? Number(rule.COUNT) || 1 : Infinity;
  const months = numbers(rule.BYMONTH),
    monthDays = numbers(rule.BYMONTHDAY),
    positions = numbers(rule.BYSETPOS);
  const byDay = (rule.BYDAY ?? '').split(',').flatMap((text) => {
    const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(text.trim());
    return m ? [{ n: Number(m[1] ?? 0), weekday: weekdays.indexOf(m[2]) }] : [];
  });
  const start = new Date(first * dayMs);
  const year = start.getUTCFullYear(),
    month = start.getUTCMonth(),
    date = start.getUTCDate();
  const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
  const utc = (y: number, m: number, d = 1) => Date.UTC(y, m, d) / dayMs;
  const inMonth = (value: number) =>
    !months.length || months.includes(new Date(value * dayMs).getUTCMonth() + 1);
  const onWeekday = (value: number) =>
    !byDay.length || byDay.some((d) => d.weekday === weekdayOf(value));
  const ordinals = (days: number[]) =>
    byDay.flatMap(({ n, weekday }) => {
      const matches = days.filter((value) => weekdayOf(value) === weekday);
      return n ? [nth(matches, n)].filter((v) => v !== undefined) : matches;
    });
  const monthOf = (y: number, m: number) => {
    const days = range(utc(y, m), utc(y, m + 1));
    if (!inMonth(days[0])) return [];
    if (monthDays.length)
      return monthDays
        .map((n) => nth(days, n))
        .filter((v) => v !== undefined)
        .filter(onWeekday);
    if (byDay.length) return ordinals(days);
    return date <= days.length ? [days[date - 1]] : [];
  };
  const weekStart = Math.max(0, weekdays.indexOf(rule.WKST ?? 'MO'));
  const week = first - ((weekdayOf(first) - weekStart + 7) % 7);
  const passes: Record<string, [length: number, days: (step: number) => [number, number[]]]> = {
    DAILY: [
      1,
      (step) => {
        const value = first + step;
        const dayOfMonth = new Date(value * dayMs).getUTCDate();
        const size = () => {
          const d = new Date(value * dayMs);
          return utc(d.getUTCFullYear(), d.getUTCMonth() + 1) - utc(d.getUTCFullYear(), d.getUTCMonth());
        };
        const matches =
          inMonth(value) &&
          onWeekday(value) &&
          (!monthDays.length ||
            monthDays.includes(dayOfMonth) ||
            monthDays.includes(dayOfMonth - size() - 1));
        return [value, matches ? [value] : []];
      },
    ],
    WEEKLY: [
      7,
      (step) => {
        const begin = week + step * 7;
        const days = range(begin, begin + 7);
        return [
          begin,
          days
            .filter(byDay.length ? onWeekday : (v) => weekdayOf(v) === weekdayOf(first))
            .filter(inMonth),
        ];
      },
    ],
    MONTHLY: [31, (step) => [utc(year, month + step), monthOf(year, month + step)]],
    YEARLY: [
      366,
      (step) => {
        const y = year + step;
        const all = range(0, 12);
        let days: number[];
        if (months.length || monthDays.length) days = all.flatMap((m) => monthOf(y, m));
        else if (byDay.length) days = ordinals(range(utc(y, 0), utc(y + 1, 0)));
        else days = monthOf(y, month);
        return [utc(y, 0), days];
      },
    ],
  };
  // The first date always counts, even when it doesn't fit its own rule.
  yield first;
  const pass = passes[rule.FREQ];
  if (!pass || rule.BYWEEKNO || rule.BYYEARDAY) return;
  let found = 1;
  // Long-running series can start near the visible dates unless they count.
  const skip = count === Infinity ? Math.floor((from - first) / (pass[0] * interval)) - 1 : 0;
  for (let step = Math.max(0, skip) * interval; found < count; step += interval) {
    const [begin, matches] = pass[1](step);
    if (!(begin <= last)) return;
    let days = [...new Set(matches)].sort((a, b) => a - b);
    if (positions.length)
      days = days.filter((_, i) => positions.includes(i + 1) || positions.includes(i - days.length));
    for (const value of days) {
      if (value <= first) continue;
      if (value > last || found++ >= count) return;
      yield value;
    }
  }
}

const isZone = (() => {
  const known = new Map<string, boolean>();
  return (zone: string) => {
    let valid = known.get(zone);
    if (valid === undefined) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: zone });
        valid = true;
      } catch {
        valid = false;
      }
      known.set(zone, valid);
    }
    return valid;
  };
})();

const wall = (date: number, time: string) => date * dayMs + Date.parse('1970-01-01T' + time + 'Z');

// Outlook names zones in its own way and describes each one in the file.
function zoneChanges(zone: Item, from: number, last: number) {
  const changes: Change[] = [];
  let before = 0,
    earliest = Infinity;
  const offset = (line?: Line) => {
    const m = /^([+-])(\d\d)(\d\d)/.exec(line?.value ?? '');
    return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) * 60000 : 0;
  };
  for (const item of zone.items) {
    const [start] = stamps(find(item, 'DTSTART'));
    if (!start?.time) continue;
    const first = number(start.day),
      to = offset(find(item, 'TZOFFSETTO'));
    if (wall(first, start.time) < earliest) {
      earliest = wall(first, start.time);
      before = offset(find(item, 'TZOFFSETFROM'));
    }
    const rule = readRule(find(item, 'RRULE'));
    const [until] = stamps(rule?.UNTIL ? { name: '', params: {}, value: rule.UNTIL } : undefined);
    const dates = [
      ...(rule ? repeats(rule, first, from - 800, last) : [first]),
      ...item.lines
        .filter((l) => l.name === 'RDATE')
        .flatMap((l) => stamps(l).map((s) => number(s.day))),
    ];
    for (const date of dates)
      if (!until || date <= number(until.day)) changes.push({ at: wall(date, start.time), offset: to });
  }
  changes.sort((a, b) => a.at - b.at);
  return { before, changes };
}

function duration(text: string) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(text.trim());
  if (!m || m[1] === '-') return 0;
  const [weeks, days, hours, minutes, seconds] = m.slice(2).map((n) => Number(n ?? 0));
  return (((weeks * 7 + days) * 24 + hours) * 60 + minutes) * 60000 + seconds * 1000;
}

export function feedEvents(text: string, today: Day) {
  const events = new Map<string, GoogleEvent>();
  // The same dates as a signed-in Google calendar.
  const from = number(moveMonth(today, -12)) - 1,
    last = number(moveMonth(today, 18)) + 1;
  let complete = true;
  for (const calendar of parse(text)) {
    const zones = new Map(
      calendar.items
        .filter((item) => item.name === 'VTIMEZONE')
        .map((item) => [find(item, 'TZID')?.value ?? '', item] as const),
    );
    const described = new Map<string, ReturnType<typeof zoneChanges>>();
    const usual = find(calendar, 'X-WR-TIMEZONE')?.value.trim();
    const instant = (at: number, zone: string | null) => {
      if (zone === 'UTC') return at;
      const [date, clock] = new Date(at).toISOString().slice(0, 19).split('T');
      const name = zone ?? usual;
      if (name && isZone(name)) {
        try {
          return seriesInstant(date, clock, name).getTime();
        } catch {
          // A clock change skipped this time. Calendars show it an hour later.
          const [d, c] = new Date(at + 3600000).toISOString().slice(0, 19).split('T');
          try {
            return seriesInstant(d, c, name).getTime();
          } catch {
            return at;
          }
        }
      }
      const item = zone && zones.get(zone);
      if (!item) return new Date(date + 'T' + clock).getTime();
      let changes = described.get(zone);
      if (!changes) described.set(zone, (changes = zoneChanges(item, from, last)));
      return at - (changes.changes.findLast((c) => c.at <= at)?.offset ?? changes.before);
    };
    // One name for an occurrence, however its original start is written.
    const identify = ({ day: date, time, zone }: Stamp) =>
      time === null
        ? date.replaceAll('-', '')
        : new Date(instant(wall(number(date), time), zone)).toISOString().replace(/[-:]|\.000/g, '');

    const entries = calendar.items.filter((item) => item.name === 'VEVENT');
    const changed = new Map<string, Set<string>>();
    for (const item of entries) {
      const uid = find(item, 'UID')?.value;
      const [original] = stamps(find(item, 'RECURRENCE-ID'));
      if (!uid || !original) continue;
      const keys = changed.get(uid) ?? new Set();
      changed.set(uid, keys.add(identify(original)));
    }
    for (const item of entries) {
      const uid = find(item, 'UID')?.value;
      const [start] = stamps(find(item, 'DTSTART'));
      if (!uid || !start || find(item, 'STATUS')?.value.toUpperCase() === 'CANCELLED') continue;
      const [end] = stamps(find(item, 'DTEND'));
      const length = duration(find(item, 'DURATION')?.value ?? '');
      const [original] = stamps(find(item, 'RECURRENCE-ID'));
      const rule = original ? undefined : readRule(find(item, 'RRULE'));
      const extra = original
        ? []
        : item.lines.filter((l) => l.name === 'RDATE').flatMap((l) => stamps(l));
      const first = number(start.day);
      const add = (id: string, series: string | null, at: Stamp) => {
        const date = number(at.day);
        let when: Pick<GoogleEvent, 'start' | 'end'>;
        if (at.time === null) {
          const days = end ? number(end.day) - first : Math.round(length / dayMs);
          const until = date + Math.max(1, days);
          if (until <= from || date > last) return;
          when = {
            start: { date: at.day, dateTime: null },
            end: { date: day(until), dateTime: null },
          };
        } else {
          const local = wall(date, at.time);
          const begins = instant(local, at.zone);
          const span =
            end?.time && start.time ? wall(number(end.day), end.time) - wall(first, start.time) : null;
          const ends = Math.max(
            begins,
            span === null ? begins + length : instant(local + span, end!.zone),
          );
          if (ends <= from * dayMs || begins >= (last + 1) * dayMs) return;
          when = {
            start: { date: null, dateTime: new Date(begins).toISOString() },
            end: { date: null, dateTime: new Date(ends).toISOString() },
          };
        }
        if (events.size >= maxEvents) {
          complete = false;
          return;
        }
        events.set(id, {
          id,
          ...when,
          etag: null,
          summary: words(find(item, 'SUMMARY')),
          location: words(find(item, 'LOCATION')),
          description: words(find(item, 'DESCRIPTION')),
          locked: true,
          eventType: 'default',
          recurringEventId: series,
          organizer: null,
          attendees: null,
        });
      };
      if (original) {
        add(uid + '#' + identify(original), uid, start);
        continue;
      }
      if (!rule && !extra.length) {
        add(uid, null, start);
        continue;
      }
      // A moved or removed date replaces the one the rule would produce.
      const skipped = new Set(changed.get(uid));
      for (const line of item.lines)
        if (line.name === 'EXDATE') for (const date of stamps(line)) skipped.add(identify(date));
      const occurrence = (at: Stamp) => {
        const id = identify(at);
        if (!skipped.has(id) && !skipped.has(at.day.replaceAll('-', ''))) add(uid + '#' + id, uid, at);
      };
      const [until] = stamps(rule?.UNTIL ? { name: '', params: {}, value: rule.UNTIL } : undefined);
      // A long event can begin before the visible dates and still be showing.
      const early = end ? number(end.day) - first : Math.ceil(length / dayMs);
      for (const date of rule ? repeats(rule, first, from - early, last) : [first]) {
        const at = { ...start, day: day(date) };
        if (until) {
          const past =
            until.time && at.time
              ? instant(wall(date, at.time), at.zone) >
                instant(wall(number(until.day), until.time), until.zone ?? at.zone)
              : date > number(until.day);
          if (past) break;
        }
        occurrence(at);
        if (!complete) break;
      }
      for (const at of extra) occurrence(at);
    }
  }
  return { events: [...events.values()], complete };
}

type Reading = ReturnType<typeof feedEvents> & { feed: string; today: Day };
const readings = new Map<string, Reading>();

// A refresh usually returns the same text. Read it again only when it changes
// or the visible dates move.
export function readFeed(key: string, feed: string, today = dateKey(new Date())) {
  const saved = readings.get(key);
  if (saved?.feed === feed && saved.today === today) return saved;
  const reading = { ...feedEvents(feed, today), feed, today };
  readings.set(key, reading);
  return reading;
}
