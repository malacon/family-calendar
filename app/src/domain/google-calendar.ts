import { addDays, dateKey, isDay, timeKey, weekday } from './dates.ts';
import type { CalendarEvent, Member } from './model.ts';
import { titleMatcher } from './event-people.ts';
import { seriesClock, seriesInstant } from './series-time.ts';

export type GoogleTime = { date: string | null; dateTime: string | null; timeZone?: string | null };
export type GoogleEvent = {
  id: string;
  etag: string | null;
  summary: string | null;
  location: string | null;
  description: string | null;
  start: GoogleTime;
  end: GoogleTime;
  locked: boolean;
  eventType: string | null;
  recurringEventId: string | null;
  organizer: { self: boolean } | null;
  attendees: { self: boolean }[] | null;
};
export type GoogleSeries = GoogleEvent & { recurrence: string[] };
export type Source = {
  labels: Record<string, string[]> | null;
  key: string;
  name: string;
  role: 'reader' | 'writer' | 'owner';
  primary: boolean;
  issue: string | null;
  editPreference: boolean;
  selected: boolean;
  familyDefault?: boolean;
  moveTargets?: string[];
  memberIds: string[];
  allowEdits: boolean;
  lastSync: string | null;
  events: GoogleEvent[] | null;
  // A calendar link sends its iCalendar text instead of events.
  feed?: string | null;
  elsewhere: boolean;
};
export type Account = {
  recipients?: Record<string, string> | null;
  fromPhone?: boolean;
  // Holds the calendars added by private link. There is no Google account.
  link?: boolean;
  key: string;
  issue: string | null;
  name: string;
  editAccess: boolean;
  calendars: Source[];
};

export type GoogleOrigin = {
  startInstant: string | null;
  endInstant: string | null;
  people: string[];
  automatic: string[];
  reason: 'title' | 'similar' | 'default' | 'chosen' | 'series';
  source: string;
  label: string;
  link: boolean;
  id: string;
  etag: string | null;
  seriesId: string | null;
  editable: boolean;
  endDay: string;
  guests: boolean;
};

function eventDates({ start, end }: GoogleEvent, zone?: string | null) {
  if (start.date && end.date && isDay(start.date) && isDay(end.date) && end.date > start.date) {
    const last = addDays(end.date, -1);
    return {
      day: start.date,
      lastDay: last === start.date ? null : last,
      endDay: last,
      time: null,
      end: null,
    };
  }
  if (!start.dateTime || !end.dateTime) return;
  const from = new Date(start.dateTime),
    until = new Date(end.dateTime);
  if (!(until >= from)) return;
  // Google uses an exclusive end for both all-day and timed events. A
  // midnight finish belongs to the previous day; keep its actual end for editing.
  const final = new Date(Math.max(from.getTime(), until.getTime() - 1));
  const { day, time } = zone ? seriesClock(from, zone) : { day: dateKey(from), time: timeKey(from) };
  const { day: endDay, time: finish } = zone
    ? seriesClock(until, zone)
    : { day: dateKey(until), time: timeKey(until) };
  const last = zone ? seriesClock(final, zone).day : dateKey(final);
  if (!isDay(day) || !isDay(last)) return;
  return { day, lastDay: last === day ? null : last, endDay, time, end: finish };
}

export function googleEvents(sources: Source[], members: Member[], zone?: string | null) {
  const events: CalendarEvent[] = [];
  const match = titleMatcher(members);
  for (const source of sources) {
    for (const raw of source.events ?? []) {
      const date = eventDates(raw, zone);
      if (!date) continue;
      const { endDay, ...when } = date;
      const assignment = match(
        raw.summary ?? '',
        source.memberIds,
        source.labels?.[raw.id],
        raw.recurringEventId ? source.labels?.[raw.recurringEventId] : undefined,
      );
      const personId = assignment.people[0] ?? null;
      events.push({
        ...when,
        personId,
        id: source.key + '/' + raw.id,
        title: raw.summary?.trim() || '(No title)',
        location: raw.location ?? '',
        notes: raw.description ?? '',
        repeat: 'once',
        until: null,
        skip: [],
        google: {
          ...assignment,
          startInstant: raw.start.dateTime,
          endInstant: raw.end.dateTime,
          source: source.key,
          label: source.name,
          link: source.feed != null,
          id: raw.id,
          etag: raw.etag,
          seriesId: raw.recurringEventId,
          endDay,
          guests: raw.attendees?.some((a) => !a.self) ?? false,
          editable:
            source.allowEdits &&
            !!raw.etag &&
            !raw.locked &&
            (!raw.eventType || raw.eventType === 'default') &&
            raw.organizer?.self !== false,
        },
      });
    }
  }
  return events;
}

export type GoogleChange = {
  id: string;
  etag?: string | null;
  reschedule?: boolean;
  title: string;
  notes: string;
  location: string;
  start?: string;
  end?: string;
  allDay: boolean;
  recurrence?: string;
  recurrenceEnd?: string;
  timeZone?: string;
};

function instant(day: string, time: string, zone?: string | null) {
  if (zone) return seriesInstant(day, time, zone);
  const value = new Date(day + 'T' + time + ':00');
  if (dateKey(value) !== day || timeKey(value) !== time)
    throw Error('This time is skipped by a clock change. Choose another time.');
  return value;
}

export function googleChange(
  draft: CalendarEvent,
  original?: CalendarEvent,
  zone?: string | null,
): GoogleChange {
  if (!draft.title.trim()) throw Error('Enter an event name.');
  if (!isDay(draft.day) || (draft.lastDay && !isDay(draft.lastDay))) throw Error('Choose a valid date.');
  const last = draft.lastDay || draft.day;
  if (last < draft.day) throw Error('The last day must be on or after the first date.');
  const recurring = draft.repeat !== 'once';
  if (draft.repeat === 'weekdays' && [0, 6].includes(weekday(draft.day)))
    throw Error('Choose a weekday as the first date.');
  if (draft.until && (!isDay(draft.until) || draft.until < draft.day))
    throw Error('The last repeat must be on or after the first date.');
  const rule = draft.repeat === 'weekdays' ? 'WEEKLY;BYDAY=MO,TU,WE,TH,FR' : draft.repeat.toUpperCase();
  const until =
    draft.until &&
    (draft.time === null
      ? draft.until.replaceAll('-', '')
      : new Date(draft.until + 'T23:59:59').toISOString().replace(/[-:]/g, '').replace('.000', ''));
  const common = {
    recurrence: recurring ? 'RRULE:FREQ=' + rule + (until ? ';UNTIL=' + until : '') : undefined,
    timeZone:
      (recurring || zone) && draft.time !== null
        ? zone || Intl.DateTimeFormat().resolvedOptions().timeZone
        : undefined,
    id: original?.google?.id ?? draft.id,
    etag: original?.google?.etag,
    reschedule:
      !original ||
      original.day !== draft.day ||
      (original.google?.endDay ?? original.day) !== last ||
      original.time !== draft.time ||
      original.end !== draft.end,
    title: draft.title.trim(),
    notes: draft.notes,
    location: draft.location,
  };
  if (!common.reschedule) return { ...common, allDay: draft.time === null };
  if (draft.time === null) return { ...common, allDay: true, start: draft.day, end: addDays(last, 1) };
  // A displayed minute can occur twice when the clocks go back. Preserve
  // the instant (including seconds and offset) for each unchanged endpoint.
  const start =
    original?.google?.startInstant && original.day === draft.day && original.time === draft.time
      ? new Date(original.google.startInstant)
      : instant(draft.day, draft.time, zone);
  if (!draft.end && last > draft.day) throw Error('Choose an end time for the later date.');
  const end =
    original?.google?.endInstant && original.google.endDay === last && original.end === draft.end
      ? new Date(original.google.endInstant)
      : draft.end
        ? instant(last, draft.end, zone)
        : new Date(start.getTime() + 3600000);
  if (end <= start) throw Error('Choose an end time after the start time.');
  return { ...common, allDay: false, start: start.toISOString(), end: end.toISOString() };
}
