import type { Day } from './dates.ts';

// A series is edited in the zone in which Google expands it. Its individual
// occurrences still appear on the dashboard in the household's local time.
const clocks = new Map<string, Intl.DateTimeFormat>();
function wallClock(value: Date, zone: string) {
  let format = clocks.get(zone);
  if (!format)
    clocks.set(
      zone,
      (format = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      })),
    );
  const parts = format.formatToParts(value);
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return (
    fields.year +
    '-' +
    fields.month +
    '-' +
    fields.day +
    'T' +
    fields.hour +
    ':' +
    fields.minute +
    ':' +
    fields.second
  );
}

export function seriesClock(value: Date, zone: string) {
  const stamp = wallClock(value, zone);
  return { day: stamp.slice(0, 10), time: stamp.slice(11, 16) };
}

export function seriesInstant(day: Day, time: string, zone: string) {
  const stamp = day + 'T' + time + (time.length === 5 ? ':00' : '');
  const target = Date.parse(stamp + 'Z');
  // Sample both sides of a transition. Prefer the earlier instant during a
  // repeated hour and reject nonexistent times instead of shifting the event.
  for (const span of [-86400000, 0, 86400000]) {
    const probe = new Date(target + span);
    const offset = Date.parse(wallClock(probe, zone) + 'Z') - probe.getTime();
    const candidate = new Date(target - offset);
    if (wallClock(candidate, zone) === stamp) return candidate;
  }
  throw Error('This time is skipped by a clock change. Choose another time.');
}
