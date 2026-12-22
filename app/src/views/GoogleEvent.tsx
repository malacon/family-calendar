import { useLayoutEffect, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { dayNumber, fmt, moveMonth, type Day } from '../domain/dates.ts';
import { belongsOn } from '../domain/planner.ts';
import { googleChange } from '../domain/google-calendar.ts';
import { displayLabel, titleMatcher } from '../domain/event-people.ts';
import type { CalendarEvent } from '../domain/model.ts';
import { Button, Check, Choice, Confirm, Field, FormActions, Modal, TextField } from '../ui.tsx';
import { DayField, TimeField } from './Pickers.tsx';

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

export function GoogleEventEditor({ day, event }: { day: Day; event?: CalendarEvent }) {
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
  } = useApp();
  const sources = google.sources.filter((c) => c.allowEdits);
  const choices = google.accounts.flatMap((a) =>
    a.calendars
      .filter((c) => c.selected && c.allowEdits)
      .map((c) => ({
        value: c.key,
        name: c.name + (google.accounts.length > 1 ? ' · ' + a.name : ''),
      })),
  );
  const [sourceKey, setSourceKey] = useState(
    () =>
      event?.google?.source ??
      sources.find((s) => s.personId === calendar.person)?.key ??
      sources[0]?.key ??
      '',
  );
  const [draft, set] = useState(() =>
    event
      ? { ...event, lastDay: event.google?.endDay !== event.day ? (event.google?.endDay ?? null) : null }
      : initialEvent(day, today, time),
  );
  const [timedStart, setTimedStart] = useState(draft.time ?? '12:00');
  const [timedEnd, setTimedEnd] = useState(draft.end);
  const update = (changes: Partial<CalendarEvent>) => set((prev) => ({ ...prev, ...changes }));
  const allDay = draft.time === null;
  const before = moveMonth(today, -12),
    through = moveMonth(today, 18);
  const outside = !!draft.day && (draft.day > through || (draft.lastDay || draft.day) < before);
  const visible = google.sources.find((c) => c.key === sourceKey);
  const source = visible?.allowEdits ? visible : undefined;
  const lostAccess = !!event && (!visible?.lastSync || !visible.editPreference);
  useLayoutEffect(() => {
    if (!lostAccess || busy) return;
    // Drop all child pickers and confirmation dialogs, which can still
    // contain text from the event even when the original becomes hidden.
    closeAll();
    notify('This calendar no longer allows editing here.');
  }, [lostAccess, busy]);
  const { people, reason } = titleMatcher(data.members)(
    draft.title,
    visible?.personId,
    event?.google ? visible?.labels?.[event.google.id] : undefined,
  );
  const shownFor = displayLabel(data.members, people);
  const save = () =>
    task(async () => {
      if (!source) throw Error('Choose an editable Google calendar.');
      const saved = await google.run({
        action: event ? 'update' : 'create',
        key: source.key,
        change: googleChange(draft, event),
      });
      if (page === 'Calendar' && !outside) {
        const person =
          calendar.person !== undefined && people.length && !people.includes(calendar.person ?? '')
            ? undefined
            : calendar.person;
        const selected = event && event.day === draft.day && belongsOn(draft, day) ? day : draft.day;
        setCalendar({ ...calendar, day: selected, preferredDay: dayNumber(selected), person });
      }
      close();
      notify(
        saved.warning
          ? 'Saved to Google · Check offline copy'
          : outside
            ? 'Saved to Google · Outside the display range'
            : 'Saved to Google Calendar',
      );
    });
  const remove = () => {
    const entry = event?.google;
    if (!entry) return;
    const range = event.lastDay && !event.time && event.lastDay !== event.day;
    open(
      <Confirm
        title={
          entry.recurring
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
        {entry.recurring && <p>Only this occurrence will be removed.</p>}
        {entry.guests && <p>Google will notify the guests.</p>}
      </Confirm>,
    );
  };
  return (
    <Modal
      wide
      title={event ? 'Edit Google event' : 'New Google event'}
      subtitle={
        event?.google?.recurring
          ? 'Change only this occurrence.'
          : 'Changes sync to the selected Google calendar.'
      }
      onSave={save}
      footer={
        <FormActions
          disabled={!source}
          onDelete={event && source ? remove : undefined}
          save={busy ? 'Saving…' : 'Save to Google'}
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
        <small role="status">
          Shown for {shownFor}
          {reason === 'similar'
            ? ' · Similar name in title'
            : reason === 'chosen'
              ? ' · Chosen on this display'
              : ''}
        </small>
        <div class="field-row">
          <DayField label="Date" value={draft.day} onValue={(day) => update({ day })} />
          {event ? (
            <div class="field">
              <span>Google calendar</span>
              <strong>{event.google?.label}</strong>
            </div>
          ) : (
            <Choice
              label="Google calendar"
              value={sourceKey}
              choices={choices}
              onValue={setSourceKey}
              required
            />
          )}
        </div>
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
