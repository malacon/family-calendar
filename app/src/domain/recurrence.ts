import { dayNumber, isDay, monthEnd, weekday, type Day } from './dates.ts';
import type { GoogleChange, GoogleSeries } from './google-calendar.ts';
import type { CalendarEvent } from './model.ts';
import { seriesClock, seriesInstant } from './series-time.ts';

const codes = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export type Pattern = {
  frequency: Exclude<CalendarEvent['repeat'], 'once'> | 'custom';
  interval: string;
  days: number[];
  monthly: 'date' | 'ordinal' | 'last';
  ends: 'never' | 'date' | 'count';
  until: string;
  count: string;
};

export function weekNumber(day: Day) {
  return Math.ceil(dayNumber(day) / 7);
}

export function lastWeekday(day: Day) {
  return dayNumber(day) + 7 > dayNumber(monthEnd(day));
}

function fieldsOf(series: GoogleSeries): Record<string, string> {
  const rules = series.recurrence.filter((line) => /^RRULE:/i.test(line));
  if (rules.length !== 1) return {};
  return Object.fromEntries(
    rules[0]
      .slice(6)
      .toUpperCase()
      .split(';')
      .map((x) => x.split('=')),
  );
}

function lastDate(value: string | undefined, zone?: string | null) {
  if (!value) return '';
  const day = value.slice(0, 4) + '-' + value.slice(4, 6) + '-' + value.slice(6, 8);
  if (!isDay(day)) return '';
  if (!zone || value.length === 8) return day;
  const iso =
    day + 'T' + value.slice(9, 11) + ':' + value.slice(11, 13) + ':' + value.slice(13, 15) + 'Z';
  return seriesClock(new Date(iso), zone).day;
}

export function readPattern(series: GoogleSeries, first: Day): Pattern {
  const rule = fieldsOf(series);
  const days = rule.BYDAY
    ? rule.BYDAY.split(',')
        .map((d) => codes.indexOf(d))
        .sort()
    : [weekday(first)];
  const known = ['FREQ', 'INTERVAL', 'WKST', 'COUNT', 'UNTIL'];
  const only = (...fields: string[]) =>
    Object.keys(rule).every((key) => known.includes(key) || fields.includes(key));
  let frequency: Pattern['frequency'] = 'custom';
  let monthly: Pattern['monthly'] = 'date';
  if (rule.FREQ === 'WEEKLY' && only('BYDAY') && !days.includes(-1))
    frequency = days.join() === '1,2,3,4,5' && +(rule.INTERVAL || 1) === 1 ? 'weekdays' : 'weekly';
  if (rule.FREQ === 'DAILY' && only()) frequency = 'daily';
  const sameDate = !rule.BYMONTHDAY || +rule.BYMONTHDAY === dayNumber(first);
  if (
    rule.FREQ === 'YEARLY' &&
    only('BYMONTH', 'BYMONTHDAY') &&
    sameDate &&
    (!rule.BYMONTHDAY || rule.BYMONTH) &&
    (!rule.BYMONTH || +rule.BYMONTH === +first.slice(5, 7))
  )
    frequency = 'yearly';
  if (rule.FREQ === 'MONTHLY') {
    if (only('BYMONTHDAY') && sameDate) frequency = 'monthly';
    else if (only('BYDAY', 'BYSETPOS') && rule.BYDAY) {
      const day = codes[weekday(first)];
      const byDay = (rule.BYSETPOS || '') + rule.BYDAY;
      if (byDay === '-1' + day && lastWeekday(first)) monthly = 'last';
      else if (byDay === weekNumber(first) + day) monthly = 'ordinal';
      if (monthly !== 'date') frequency = 'monthly';
    }
  }
  return {
    frequency,
    monthly,
    interval: rule.INTERVAL || '1',
    days: frequency === 'weekly' ? days : [weekday(first)],
    ends: rule.UNTIL ? 'date' : rule.COUNT ? 'count' : 'never',
    until: lastDate(rule.UNTIL, series.start.timeZone),
    count: rule.COUNT || '10',
  };
}

function positive(value: string, label: string) {
  if (!/^\d+$/.test(value) || +value < 1 || +value > 2147483647)
    throw Error('Choose a positive whole number for ' + label + '.');
  return Number(value);
}

function ending(pattern: Pattern, day: Day, zone: string | null) {
  if (pattern.ends === 'never') return '';
  if (pattern.ends === 'count') return 'COUNT=' + positive(pattern.count, 'the number of occurrences');
  if (!isDay(pattern.until) || pattern.until < day)
    throw Error('The last repeat must be on or after the first date.');
  const until = zone ? seriesInstant(pattern.until, '23:59:59', zone).toISOString() : pattern.until;
  return 'UNTIL=' + until.replace(/[-:]/g, '').replace('.000', '');
}

// Omitting recurrence on a PATCH preserves every Google rule and exception.
// When just the ending changes, leave the rest of the original rule intact.
export function repeatChange(
  series: GoogleSeries,
  first: CalendarEvent,
  draft: CalendarEvent,
  pattern: Pattern,
): Pick<GoogleChange, 'recurrence' | 'recurrenceEnd'> {
  const before = readPattern(series, first.day);
  if (
    (draft.time === null) !== (first.time === null) &&
    series.recurrence.some((line) => /^(RDATE|EXDATE)(;|:)/i.test(line))
  ) {
    throw Error(
      'This series has extra or excluded dates. Use Google Calendar to switch between timed and all-day events.',
    );
  }
  const rule = fieldsOf(series);
  const zone =
    draft.time === null
      ? null
      : series.start.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const moved = draft.day !== first.day;
  const changed =
    before.frequency !== pattern.frequency ||
    before.interval !== pattern.interval ||
    (pattern.frequency === 'weekly' && before.days.join() !== pattern.days.join()) ||
    (pattern.frequency === 'monthly' &&
      (before.monthly !== pattern.monthly ||
        (moved && (pattern.monthly !== 'date' || !!rule.BYMONTHDAY)))) ||
    (pattern.frequency === 'yearly' && moved && !!(rule.BYMONTHDAY || rule.BYMONTH));
  const newEnding =
    before.ends !== pattern.ends ||
    (pattern.ends === 'count' && before.count !== pattern.count) ||
    (pattern.ends === 'date' && (before.until !== pattern.until || draft.time !== first.time));
  if (!changed && !newEnding && draft.day === first.day) return {};
  const end = ending(pattern, draft.day, zone);
  if (pattern.frequency === 'weekdays' && [0, 6].includes(weekday(draft.day)))
    throw Error('Choose a weekday as the first date.');
  if (pattern.frequency === 'weekly' && !pattern.days.includes(weekday(draft.day)))
    throw Error('Choose a first date on one of the selected weekdays.');
  if (pattern.frequency === 'monthly' && pattern.monthly === 'last' && !lastWeekday(draft.day))
    throw Error('Choose the last such weekday of the month as the first date.');
  if (!changed || pattern.frequency === 'custom') return newEnding ? { recurrenceEnd: end } : {};

  const workdays = pattern.frequency === 'weekdays';
  const parts = ['RRULE:FREQ=' + (workdays ? 'WEEKLY' : pattern.frequency.toUpperCase())];
  const interval = workdays ? 1 : positive(pattern.interval, 'the repeat interval');
  if (interval !== 1) parts.push('INTERVAL=' + interval);
  if (workdays) parts.push('BYDAY=MO,TU,WE,TH,FR');
  if (pattern.frequency === 'weekly') {
    parts.push('BYDAY=' + codes.filter((_, i) => pattern.days.includes(i)).join(','));
    const start = rule.WKST;
    if (codes.includes(start)) parts.push('WKST=' + start);
  }
  if (pattern.frequency === 'monthly' && pattern.monthly !== 'date') {
    const n = pattern.monthly === 'last' ? -1 : weekNumber(draft.day);
    parts.push('BYDAY=' + n + codes[weekday(draft.day)]);
  }
  if (end) parts.push(end);
  return { recurrence: parts.join(';') };
}
