// Local calendar days are civil dates, not instants. Arithmetic on their UTC parts
// avoids moving an appointment by an hour or a day when daylight saving changes.
export type Day = string;
export type ClockTime = string;
export type WeekStart = 0 | 1;
export const MIN_DAY = '1800-01-01';
export const MAX_DAY = '2399-12-31';
const DAY_MS = 86_400_000;

export function padded(n: number): string {
  return String(n).padStart(2, '0');
}

export function dateKey(now = new Date()): Day {
  return [now.getFullYear(), padded(now.getMonth() + 1), padded(now.getDate())].join('-');
}

export function timeKey(now = new Date()): ClockTime {
  return padded(now.getHours()) + ':' + padded(now.getMinutes());
}

function asDate(day: Day) {
  return new Date(day + 'T00:00:00Z');
}

function fromMillis(ms: number): Day {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < MIN_DAY || value > MAX_DAY) return false;
  const ms = asDate(value).valueOf();
  return Number.isFinite(ms) && fromMillis(ms) === value;
}

export function dayNumber(day: Day) {
  return Number(day.slice(-2));
}

export function weekday(day: Day) {
  return asDate(day).getUTCDay();
}

export function addDays(day: Day, offset: number): Day {
  return fromMillis(asDate(day).getTime() + offset * DAY_MS);
}

export function daysBetween(start: Day, end: Day) {
  return (asDate(end).getTime() - asDate(start).getTime()) / DAY_MS;
}

export function monthStart(day: Day): Day {
  return day.slice(0, 8) + '01';
}

export function monthEnd(day: Day) {
  return fromMillis(Date.UTC(+day.slice(0, 4), +day.slice(5, 7), 0));
}

export function moveMonth(day: Day, offset: number, preferredDay = dayNumber(day)): Day {
  const first = fromMillis(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1 + offset, 1));
  return addDays(first, Math.min(dayNumber(monthEnd(first)), preferredDay) - 1);
}

export function weekStart(day: Day, first: WeekStart) {
  return addDays(day, -((weekday(day) - first + 7) % 7));
}

export function daysFrom(day: Day, count: number) {
  return Array.from({ length: count }, (_, index) => addDays(day, index));
}

export function weekDays(day: Day, first: WeekStart) {
  return daysFrom(weekStart(day, first), 7);
}

export function monthGrid(day: Day, first: WeekStart) {
  const start = weekStart(monthStart(day), first);
  const end = addDays(weekStart(monthEnd(day), first), 6);
  return daysFrom(start, daysBetween(start, end) + 1);
}

const formats = {
  full: { weekday: 'long', month: 'long', day: 'numeric' },
  fullYear: { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
  shortMonth: { month: 'short', year: 'numeric' },
  short: { month: 'short', day: 'numeric' },
  date: { month: 'long', day: 'numeric' },
  shortYear: { month: 'short', day: 'numeric', year: 'numeric' },
  weekday: { weekday: 'long' },
  dow: { weekday: 'short' },
  compact: { weekday: 'short', month: 'short', day: 'numeric' },
} as const;
type DayFormat = keyof typeof formats;
const formatters = new Map<DayFormat, Intl.DateTimeFormat>();

export function fmt(day: Day, style: DayFormat = 'full'): string {
  let formatter = formatters.get(style);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...formats[style] });
    formatters.set(style, formatter);
  }
  return formatter.format(asDate(day));
}

export function rangeLabel(start: Day, end: Day, includeYear = false) {
  const crossYear = start.slice(0, 4) !== end.slice(0, 4);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const left = fmt(start, crossYear ? 'shortYear' : 'short');
  const right = sameMonth ? dayNumber(end) : fmt(end, 'short');
  return left + ' – ' + right + (crossYear || includeYear ? ', ' + end.slice(0, 4) : '');
}

export function relativeDay(day: Day, today: Day) {
  if (day === today) return 'Today';
  if (day === addDays(today, 1)) return 'Tomorrow';
  return fmt(day, day < addDays(today, 7) && day > today ? 'weekday' : 'short');
}

export function clock(time: ClockTime, use24h = false) {
  if (use24h) return time;
  const h = +time.slice(0, 2);
  return (h % 12 || 12) + time.slice(2) + (h < 12 ? ' AM' : ' PM');
}

export function duringHours(time: ClockTime, hours: { start: ClockTime; end: ClockTime } | null) {
  if (!hours) return true;
  const { start, end } = hours;
  return start <= end ? time >= start && time < end : time >= start || time < end;
}
