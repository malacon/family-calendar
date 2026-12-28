import { useLayoutEffect, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import {
  addDays,
  dayNumber,
  daysBetween,
  fmt,
  isDay,
  moveMonth,
  weekday,
  type Day,
} from '../domain/dates.ts';
import { belongsOn } from '../domain/planner.ts';
import { googleChange, type GoogleChange, type GoogleSeries } from '../domain/google-calendar.ts';
import { displayLabel, titleMatcher } from '../domain/event-people.ts';
import type { CalendarEvent } from '../domain/model.ts';
import { Button, Check, Choice, Confirm, Field, FormActions, Modal, TextField } from '../ui.tsx';
import { DayField, TimeField } from './Pickers.tsx';
import { readPattern, repeatChange } from '../domain/recurrence.ts';
import { SeriesFields } from './SeriesFields.tsx';
import { PeoplePicker } from './PeoplePicker.tsx';

const repeats = [
  { value: 'once', name: 'Does not repeat' },
  { value: 'daily', name: 'Every day' },
  { value: 'weekdays', name: 'Every weekday' },
  { value: 'weekly', name: 'Every week' },
  { value: 'monthly', name: 'Every month' },
  { value: 'yearly', name: 'Every year' },
] as const;

function initialEvent(day: Day, today: Day, time: string): CalendarEvent {
  const hour = day === today ? Math.min(23, Number(time.slice(0, 2)) + 1) : 12;
  return {
    id: crypto.randomUUID().replaceAll('-', ''),
    title: '',
    day,
    time: String(hour).padStart(2, '0') + ':00',
    end: null,
    lastDay: null,
    personId: null,
    location: '',
    notes: '',
    repeat: 'once',
    until: null,
    skip: [],
  };
}

export function AddEvent({ day }: { day: Day }) {
  const { google, open } = useApp();
  if (!google.sources.some((s) => s.allowEdits)) return null;
  return (
    <Button
      label="Add event"
      icon="plus"
      kind="primary"
      onClick={() => open(<GoogleEventEditor day={day} />)}
    >
      Event
    </Button>
  );
}

type SeriesEdit = { master: GoogleSeries; occurrenceId: string };

export function GoogleEventEditor({
  day,
  event,
  series,
}: {
  day: Day;
  event?: CalendarEvent;
  series?: SeriesEdit;
}) {
  const {
    data,
    google,
    today,
    time,
    task,
    open,
    close,
    closeAll,
    notify,
    busy,
    page,
    calendar,
    setCalendar,
    setError,
  } = useApp();
  const sources = google.sources.filter((c) => c.allowEdits);
  const original = google.sources.find((c) => c.key === event?.google?.source);
  const canChoose = !event || ((!event.google?.seriesId || series) && !!original?.moveTargets?.length);
  const choices = google.accounts.flatMap((a) =>
    a.calendars
      .filter((c) => c.selected && c.allowEdits)
      .filter((c) => !event || c.key === original?.key || original?.moveTargets?.includes(c.key))
      .map((c) => ({
        value: c.key,
        name: c.name + (google.accounts.length > 1 ? ' · ' + a.name : ''),
      })),
  );
  const [sourceKey, setSourceKey] = useState(() => {
    if (event?.google) return event.google.source;
    // Once the household assigns destinations, never silently save to
    // another person's calendar if a destination is missing or read-only.
    if (google.sources.some((s) => s.familyDefault)) {
      const person = page === 'Calendar' ? (calendar.person ?? undefined) : undefined;
      return sources.find((s) => s.familyDefault && s.memberIds[0] === person)?.key ?? '';
    }
    return (
      sources.find((s) =>
        calendar.person === null ? !s.memberIds.length : s.memberIds.includes(calendar.person ?? ''),
      )?.key ??
      sources[0]?.key ??
      ''
    );
  });
  const [draft, set] = useState(() =>
    event
      ? { ...event, lastDay: event.google?.endDay !== event.day ? (event.google?.endDay ?? null) : null }
      : initialEvent(day, today, time),
  );
  const [timedStart, setTimedStart] = useState(draft.time ?? '12:00');
  const [timedEnd, setTimedEnd] = useState(draft.end);
  const [pattern, setPattern] = useState(() => series && readPattern(series.master, draft.day));
  const [choosing, setChoosing] = useState(false);
  const [choice, setChoice] = useState<string[] | null | undefined>(undefined);
  const update = (changes: Partial<CalendarEvent>) => set((prev) => ({ ...prev, ...changes }));
  const moveFirst = (day: Day) => {
    if (!pattern || !isDay(day)) return update({ day });
    if (pattern.frequency === 'weekly' && pattern.days.length === 1)
      setPattern({ ...pattern, days: [weekday(day)] });
    const length = draft.lastDay && isDay(draft.day) ? daysBetween(draft.day, draft.lastDay) : 0;
    update({ day, lastDay: length ? addDays(day, length) : null });
  };
  const allDay = draft.time === null;
  const zone =
    series && (series.master.start.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone);
  const before = moveMonth(today, -12),
    through = moveMonth(today, 18);
  const outside =
    !!draft.day && (draft.day > through || (!series && (draft.lastDay || draft.day) < before));
  const visible = google.sources.find((c) => c.key === sourceKey);
  const moving = !!event?.google && sourceKey !== event.google.source;
  const source =
    visible?.allowEdits &&
    (!moving || (original?.allowEdits && original.moveTargets?.includes(sourceKey)))
      ? visible
      : undefined;
  const lostAccess = !!event && (!original?.lastSync || !original.editPreference);
  useLayoutEffect(() => {
    if (!lostAccess || busy) return;
    // Drop all child pickers and confirmation dialogs, which can still
    // contain text from the event even when the original becomes hidden.
    closeAll();
    notify('This calendar no longer allows editing here.');
  }, [lostAccess, busy]);
  const chosen =
    choice === undefined ? (event?.google ? original?.labels?.[event.google.id] : undefined) : choice;
  const { people, reason, automatic } = titleMatcher(data.members)(
    draft.title,
    visible?.memberIds,
    chosen ?? undefined,
    event?.google?.seriesId ? original?.labels?.[event.google.seriesId] : undefined,
  );
  const shownFor = displayLabel(data.members, people);
  const save = (change: GoogleChange, local: boolean) =>
    task(async () => {
      if (!source) throw Error('Choose an editable Google calendar.');
      const payload = { key: source.key, change, changeLabel: choice !== undefined, memberIds: choice };
      const saved = await google.run(
        moving && event?.google
          ? {
              action: 'move',
              key: event.google.source,
              destinationKey: source.key,
              eventId: series?.occurrenceId ?? event.google.id,
              series: !!series,
              change: { id: change.id, etag: change.etag },
              changeLabel: choice !== undefined,
              memberIds: choice,
            }
          : local && event?.google
            ? {
                action: 'labelEvent',
                sourceKey: source.key,
                eventId: series?.occurrenceId ?? event.google.id,
                series: !!series,
                memberIds: choice ?? null,
              }
            : series
              ? { action: 'updateSeries', eventId: series.occurrenceId, ...payload }
              : { action: event ? 'update' : 'create', ...payload },
      );
      if (page === 'Calendar' && !outside) {
        const person =
          calendar.person !== undefined && people.length && !people.includes(calendar.person ?? '')
            ? undefined
            : calendar.person;
        const selected =
          series || (event && event.day === draft.day && belongsOn(draft, day)) ? day : draft.day;
        setCalendar({ ...calendar, day: selected, preferredDay: dayNumber(selected), person });
      }
      close();
      notify(
        moving
          ? saved.warning || 'Moved to ' + source.name
          : local
            ? 'Updated on this display'
            : saved.warning
              ? 'Saved to Google · Check offline copy'
              : outside
                ? 'Saved to Google · Outside the display range'
                : 'Saved to Google Calendar',
      );
    });
  const submit = () => {
    let change: GoogleChange;
    try {
      change = {
        ...googleChange(draft, event, zone),
        ...(series && event && pattern && repeatChange(series.master, event, draft, pattern)),
      };
    } catch (error) {
      return setError(error instanceof Error ? error.message : 'Check the event details.');
    }
    const unchanged =
      event &&
      !change.reschedule &&
      change.recurrence === undefined &&
      change.recurrenceEnd === undefined &&
      change.title === event.title &&
      change.notes === event.notes &&
      change.location === event.location;
    if (moving) {
      if (!unchanged)
        return setError(
          'Move and edit separately. Choose the original calendar to save your other changes first.',
        );
      return open(
        <Confirm
          title={series ? 'Move the whole series?' : 'Move this event?'}
          action="Confirm move"
          destructive={false}
          onConfirm={() => {
            close();
            void save(change, false);
          }}
        >
          <p>
            Move “{draft.title}” from {original?.name} to{' '}
            {choices.find((c) => c.value === sourceKey)?.name}?
          </p>
          {series && <p>This includes past and future dates, including individual changes.</p>}
          <p>
            The destination calendar becomes the organizer. People with access to it may see the event
            details.
          </p>
          {event?.google?.guests && <p>Google will notify the guests.</p>}
        </Confirm>,
      );
    }
    if (unchanged && choice === undefined) return close();
    if (unchanged || !series) return void save(change, !!unchanged);
    open(
      <Confirm
        title="Update the whole series?"
        action="Update series"
        destructive={false}
        onConfirm={() => {
          close();
          void save(change, false);
        }}
      >
        <p>Changes to “{draft.title}” apply to the series, including past and future dates.</p>
        {event?.google?.guests && <p>Google will notify the guests.</p>}
      </Confirm>,
    );
  };
  const remove = () => {
    const entry = event?.google;
    if (!entry) return;
    const range = event.lastDay && !event.time && event.lastDay !== event.day;
    open(
      <Confirm
        title={
          entry.seriesId
            ? 'Delete this occurrence?'
            : range
              ? 'Delete all days of this event?'
              : 'Delete this Google event?'
        }
        action="Delete from Google"
        onConfirm={() =>
          void task(async () => {
            const saved = await google.run({
              action: 'delete',
              key: entry.source,
              change: { id: entry.id, etag: entry.etag },
            });
            close(2);
            notify(
              saved.warning
                ? 'Deleted from Google · Check offline copy'
                : 'Deleted from Google Calendar',
            );
          })
        }
      >
        <p>
          “{event.title}” will be removed from {entry.label} on all devices.
        </p>
        <p>
          {range && event.lastDay
            ? fmt(event.day, 'shortYear') + ' through ' + fmt(event.lastDay, 'shortYear')
            : fmt(event.day, 'fullYear')}
        </p>
        {entry.seriesId && <p>Only this occurrence will be removed.</p>}
        {entry.guests && <p>Google will notify the guests.</p>}
      </Confirm>,
    );
  };
  return (
    <Modal
      wide
      title={series ? 'Edit series' : event ? 'Edit Google event' : 'New Google event'}
      subtitle={
        series
          ? 'Changes apply to the entire repeating event.'
          : event?.google?.seriesId
            ? 'Change only this occurrence.'
            : 'Changes sync to the selected Google calendar.'
      }
      onSave={submit}
      footer={
        <FormActions
          disabled={!source}
          onDelete={!moving && !series && event && source ? remove : undefined}
          save={
            busy
              ? 'Saving…'
              : moving
                ? series
                  ? 'Move series'
                  : 'Move event'
                : series
                  ? 'Save series'
                  : 'Save to Google'
          }
        />
      }
    >
      {!source && (
        <p role="status">
          {visible?.issue
            ? 'Offline. Your draft stays here until you close it. Saving resumes after a successful refresh.'
            : 'Choose an available calendar that allows edits.'}
        </p>
      )}
      {event?.google?.guests && <p>Google will notify the guests of changes.</p>}
      <fieldset disabled={busy} style={{ display: 'contents' }} aria-label="Appointment details">
        <TextField
          label="Event name"
          required
          maxLength={100}
          value={draft.title}
          placeholder="What’s happening?"
          onValue={(title) => update({ title })}
        />
        <div class="event-assignment">
          <small role="status">
            Shown for {shownFor}
            {reason === 'similar'
              ? ' · Similar name in title'
              : reason === 'chosen'
                ? ' · Chosen on this display'
                : reason === 'series'
                  ? ' · Chosen for this series'
                  : ''}
          </small>
          <button
            type="button"
            class="btn quiet"
            aria-expanded={choosing}
            onClick={() => setChoosing(!choosing)}
          >
            {choosing ? 'Done' : 'Show for'}
          </button>
        </div>
        {choosing && (
          <div>
            <PeoplePicker
              label={
                series || draft.repeat !== 'once'
                  ? 'Show series for'
                  : event?.google?.seriesId
                    ? 'Show this occurrence for'
                    : 'Show event for'
              }
              value={chosen ?? null}
              onChange={setChoice}
              automatic={{ name: displayLabel(data.members, automatic), ids: automatic }}
            />
            <small>On this display only. Choosing people sends no invitations.</small>
          </div>
        )}
        <div class="field-row">
          <DayField label={series ? 'First date' : 'Date'} value={draft.day} onValue={moveFirst} />
          {!canChoose && !moving ? (
            <div class="field">
              <span>Google calendar</span>
              <strong>{event?.google?.label}</strong>
              {event?.google?.seriesId && <small>Use Edit series to move all dates.</small>}
              {!event?.google?.seriesId && original?.allowEdits && (
                <small>To move, enable another calendar this account can edit.</small>
              )}
            </div>
          ) : (
            <Choice
              label="Google calendar"
              value={sourceKey}
              choices={source ? choices : [{ value: '', name: 'Choose a calendar' }, ...choices]}
              onValue={setSourceKey}
              required
            />
          )}
        </div>
        {moving && <small>Move first, then reopen to change event details.</small>}
        {outside && (
          <p class="sync-message" role="status">
            <strong>Outside the display range.</strong> Google Calendar will save this appointment. This
            display refreshes dates from {fmt(before, 'shortYear')} through {fmt(through, 'shortYear')}.
            Check other dates in Google Calendar.
          </p>
        )}
        <div class="event-time-fields">
          <Check
            checked={allDay}
            onChange={(value) =>
              update(
                value
                  ? { time: null, end: null, lastDay: null }
                  : { time: timedStart || '12:00', end: timedEnd, lastDay: null },
              )
            }
          >
            All day
          </Check>
          {allDay ? (
            <DayField
              label="Last day (optional)"
              value={draft.lastDay || ''}
              min={draft.day}
              required={false}
              onValue={(day) => update({ lastDay: day || null })}
            />
          ) : (
            <>
              <TimeField
                label="Start time"
                required
                value={draft.time ?? ''}
                onValue={(time) => {
                  setTimedStart(time);
                  update({ time });
                }}
              />
              <TimeField
                label="End time (optional)"
                after={
                  draft.lastDay && draft.lastDay > draft.day ? undefined : (draft.time ?? undefined)
                }
                value={draft.end || ''}
                onValue={(end) => {
                  setTimedEnd(end || null);
                  update({ end: end || null, lastDay: end ? draft.lastDay : null });
                }}
              />
            </>
          )}
        </div>

        {!allDay && zone && <small>Series times use {zone.replaceAll('_', ' ')}.</small>}
        {!allDay && draft.repeat === 'once' && (
          <DayField
            label="End date (optional)"
            value={draft.lastDay || ''}
            min={draft.day}
            required={false}
            onValue={(lastDay) => update({ lastDay: lastDay || null })}
          />
        )}
        {!allDay && !draft.end && (
          <small>
            {draft.lastDay && draft.lastDay > draft.day
              ? 'Choose an end time for the later date.'
              : 'Without an end time, the event lasts one hour.'}
          </small>
        )}
        {series && event && pattern && (
          <SeriesFields
            first={draft.day}
            value={pattern}
            onChange={setPattern}
            custom={readPattern(series.master, event.day).frequency === 'custom'}
            oneRule={series.master.recurrence.filter((s) => /^RRULE:/i.test(s)).length === 1}
          />
        )}
        {!event && (
          <div class="field-row">
            <Choice<CalendarEvent['repeat']>
              label="Repeat"
              value={draft.repeat}
              choices={[...repeats]}
              onValue={(repeat) =>
                update({
                  repeat,
                  until: repeat === 'once' ? null : draft.until,
                  lastDay: repeat !== 'once' ? null : draft.lastDay,
                })
              }
            />
            {draft.repeat !== 'once' && (
              <DayField
                label="Repeat until (optional)"
                value={draft.until || ''}
                required={false}
                min={draft.day}
                onValue={(until) => update({ until: until || null })}
              />
            )}
          </div>
        )}
        {draft.repeat === 'monthly' && dayNumber(draft.day) > 28 && (
          <small>Months without this day will be skipped.</small>
        )}
        <TextField
          label="Location (optional)"
          maxLength={160}
          value={draft.location}
          onValue={(location) => update({ location })}
        />
        <Field label="Notes (optional)">
          <textarea
            rows={2}
            maxLength={2000}
            value={draft.notes}
            onInput={(e) => update({ notes: e.currentTarget.value })}
          />
        </Field>
      </fieldset>
    </Modal>
  );
}
