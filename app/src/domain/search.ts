import { addDays, dayNumber, MAX_DAY, moveMonth, weekday, type Day } from './dates.ts';
import type { CalendarEvent, Dashboard } from './model.ts';
import { belongsOn, eventMember } from './planner.ts';

// Find the date of one occurrence on either side of the query. Start in the
// target week/month/year so a long-running series never needs to be expanded.
export function nearestOccurrence(event: CalendarEvent, from: Day, direction: 1 | -1): Day | null {
  const end = event.repeat === 'once' ? (event.lastDay ?? event.day) : (event.until ?? MAX_DAY);
  const lower = direction === 1 && from > event.day ? from : event.day;
  const upper = direction === -1 && from < end ? from : end;
  if (lower > upper) return null;
  let day = direction === 1 ? lower : upper;
  const period = event.repeat === 'yearly' ? 12 : event.repeat === 'monthly' ? 1 : 0;
  if (period) {
    const offset = period === 12 ? Number(event.day.slice(5, 7)) - Number(day.slice(5, 7)) : 0;
    day = moveMonth(day, offset, dayNumber(event.day));
  } else if (event.repeat === 'weekly') {
    const shift = ((weekday(event.day) - weekday(day)) * direction + 7) % 7;
    day = addDays(day, shift * direction);
  }
  while (direction === 1 ? day <= upper : day >= lower) {
    if (day >= lower && day <= upper && belongsOn(event, day)) return day;
    day = period
      ? moveMonth(day, direction * period, dayNumber(event.day))
      : addDays(day, direction * (event.repeat === 'weekly' ? 7 : 1));
  }
  return null;
}

function folded(text: string) {
  return text.trim().normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en-US');
}

export type SearchMatch = { event: CalendarEvent; day: Day };
export function findEvents(data: Dashboard, query: string, today: Day, earlier: boolean) {
  const terms = folded(query).split(/\s+/).filter(Boolean);
  const direction = earlier ? -1 : 1;
  const anchor = earlier ? addDays(today, -1) : today;
  const matches: SearchMatch[] = [];
  for (const event of data.events) {
    if (terms.length) {
      const text = folded(
        [event.title, event.location, event.notes, eventMember(data, event).name].join(' '),
      );
      if (!terms.every((term) => text.includes(term))) continue;
    }
    const day = nearestOccurrence(event, anchor, direction);
    if (day) matches.push({ event, day });
  }
  return matches.sort(
    (a, b) =>
      direction *
        (a.day.localeCompare(b.day) || (a.event.time ?? '').localeCompare(b.event.time ?? '')) ||
      a.event.title.localeCompare(b.event.title),
  );
}
