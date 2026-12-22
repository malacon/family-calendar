import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { clock, dayNumber, fmt, isDay, weekday, type Day } from '../domain/dates.ts';
import { newId, put, without, type CalendarEvent } from '../domain/model.ts';
import {
  belongsOn,
  currentOrNext,
  eventMember,
  eventsOn,
  occurrence,
  skipOccurrence,
} from '../domain/planner.ts';
import { Button, Check, Choice, Confirm, Empty, Field, FormActions, Modal, TextField } from '../ui.tsx';
import { DayField, TimeField } from './Pickers.tsx';
import { Icon } from '../icons.tsx';

export function eventTime(event: CalendarEvent, use24h: boolean) {
  return event.time ? clock(event.time, use24h) : 'All day';
}

export function EventRows({ day, compact = false }: { day: Day; compact?: boolean }) {
  const { data, open, page, calendar, time: now } = useApp();
  const person = page === 'Calendar' ? calendar.person : undefined;
  const events = eventsOn(data, day, person);
  const longSchedule = compact && events.length > 4;
  const next = longSchedule ? currentOrNext(events, now) : undefined;
  const anchor = next?.id ?? (longSchedule ? events.at(-1)?.id : undefined);
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = container.current;
    if (
      !anchor ||
      !list ||
      list.contains(document.activeElement) ||
      document.querySelector('dialog.modal[open]')
    )
      return;
    const index = events.findIndex((event) => event.id === anchor);
    const previous = list.children[Math.max(0, index - 1)];
    if (previous && index >= 3) {
      // Leave one event before the upcoming appointment for context. Adjust
      // only when the next appointment changes, never on other household edits.
      list.scrollTop += previous.getBoundingClientRect().top - list.getBoundingClientRect().top;
    }
  }, [anchor, day]);
  if (!events.length) {
    return (
      <Empty
        icon="Calendar"
        action={
          <Button kind="text" icon="plus" onClick={() => open(<EventEditor day={day} />)}>
            Add an event
          </Button>
        }
      >
        {person === undefined ? 'No events planned' : 'No events for this filter'}
      </Empty>
    );
  }
  return (
    <div class="event-rows scroll" key={day} ref={container}>
      {events.map((event) => {
        const member = eventMember(data, event);
        const time = eventTime(event, data.preferences.use24h);
        return (
          <button
            key={event.id}
            type="button"
            class="event-row"
            style={{ '--member': member.color }}
            onClick={() => open(<EditEvent event={event} day={day} />)}
          >
            <time>
              {time}
              {event === next && <small class="up-next">{event.time! <= now ? 'Now' : 'Up next'}</small>}
              {!compact && event.end && <small>{clock(event.end, data.preferences.use24h)}</small>}
            </time>
            <span class="event-stripe" />
            <span class="event-name">
              <span class="cut">{event.title}</span>
              {!compact && event.location && <small class="cut">{event.location}</small>}
            </span>
            <span class="badge cut">{member.name}</span>
          </button>
        );
      })}
    </div>
  );
}

export function EditEvent({ event, day }: { event: CalendarEvent; day: Day }) {
  const { replace } = useApp();
  if (event.repeat === 'once') return <EventEditor event={event} day={day} />;
  return (
    <Modal title={event.title} subtitle={fmt(day, 'fullYear')}>
      <p>This event repeats. Which dates would you like to edit?</p>
      <Button kind="primary" onClick={() => replace(<EventEditor event={event} day={day} single />)}>
        Just this event
      </Button>
      <Button kind="quiet" onClick={() => replace(<EventEditor event={event} day={day} />)}>
        Entire series
      </Button>
    </Modal>
  );
}

function initialEvent(day: Day, today: Day, time: string): CalendarEvent {
  const hour = day === today ? Math.min(23, Number(time.slice(0, 2)) + 1) : 12;
  return {
    id: newId(),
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

const repeats = [
  { value: 'once', name: 'Does not repeat' },
  { value: 'daily', name: 'Every day' },
  { value: 'weekdays', name: 'Every weekday' },
  { value: 'weekly', name: 'Every week' },
  { value: 'monthly', name: 'Every month' },
  { value: 'yearly', name: 'Every year' },
] as const;

export function EventEditor({
  day,
  event,
  single = false,
}: {
  day: Day;
  event?: CalendarEvent;
  single?: boolean;
}) {
  const { data, today, time, change, open, close, setError, page, setCalendar, calendar } = useApp();
  const [draft, set] = useState<CalendarEvent>(() =>
    event
      ? single
        ? occurrence(event, day)
        : event
      : {
          ...initialEvent(day, today, time),
          personId: page === 'Calendar' ? (calendar.person ?? null) : null,
        },
  );
  const [timedStart, setTimedStart] = useState(draft.time ?? '12:00');
  const [timedEnd, setTimedEnd] = useState(draft.end);
  const update = (changes: Partial<CalendarEvent>) => set((prev) => ({ ...prev, ...changes }));
  const allDay = draft.time === null;
  const series = !!event && !single && event.repeat !== 'once';
  const spansDays = !!event?.lastDay && event.lastDay !== event.day;
  const save = async () => {
    if (!draft.title.trim()) return setError('Enter an event name.');
    if (!isDay(draft.day)) return setError('Choose the event date.');
    if (!allDay && (!draft.time || (draft.end && draft.end <= draft.time))) {
      return setError('Choose an end time after the start time, or leave the end blank.');
    }
    if (draft.repeat === 'weekdays' && [0, 6].includes(weekday(draft.day))) {
      return setError('Choose a weekday as the first date.');
    }
    if (draft.until && draft.until < draft.day)
      return setError('The last repeat must be on or after the first date.');
    if (draft.lastDay && draft.lastDay < draft.day)
      return setError('The last day must be on or after the first date.');
    if (
      await change(
        (d) => {
          if (single && event) skipOccurrence(d, event.id, day);
          put(d.events, {
            ...draft,
            title: draft.title.trim(),
            location: draft.location.trim(),
            notes: draft.notes.trim(),
            skip: draft.repeat === 'once' ? [] : draft.skip,
          });
        },
        event ? 'Event updated' : 'Event added',
      )
    ) {
      if (page === 'Calendar') {
        // Keep the date the family tapped, even when the trip started in another month.
        const selected =
          event && !single && draft.day === event.day && belongsOn(draft, day) ? day : draft.day;
        const person =
          draft.personId !== null && draft.personId !== calendar.person ? undefined : calendar.person;
        setCalendar({ ...calendar, day: selected, preferredDay: dayNumber(selected), person });
      }
      close();
    }
  };
  const remove = () =>
    open(
      <Confirm
        title={
          series
            ? 'Delete the entire series?'
            : spansDays
              ? 'Delete all days of this event?'
              : 'Delete this event?'
        }
        onConfirm={async () => {
          if (
            await change((d) => {
              if (single && event) skipOccurrence(d, event.id, day);
              else d.events = without(d.events, draft.id);
            }, 'Event deleted')
          )
            close(2);
        }}
      >
        {series
          ? 'All dates in this series will be removed. Individually changed events will stay on the calendar.'
          : spansDays && event?.lastDay
            ? '“' +
              event.title +
              '” will be removed from ' +
              fmt(event.day, 'shortYear') +
              ' through ' +
              fmt(event.lastDay, 'shortYear') +
              '.'
            : '“' + event?.title + '” will be removed from ' + fmt(day, 'fullYear') + '.'}
      </Confirm>,
    );
  const people = [
    { value: '', name: 'Everyone' },
    ...data.members.map((p) => ({ value: p.id, name: p.name })),
  ];
  return (
    <Modal
      wide
      title={!event ? 'New event' : series ? 'Edit series' : 'Edit event'}
      onSave={save}
      footer={
        <FormActions onDelete={event ? remove : undefined} save={event ? 'Save changes' : 'Add event'} />
      }
    >
      <TextField
        label="Event name"
        required
        maxLength={100}
        value={draft.title}
        placeholder="What’s happening?"
        onValue={(title) => update({ title })}
      />
      <div class="field-row">
        <DayField
          label={series ? 'First date' : 'Date'}
          value={draft.day}
          onValue={(day) => update({ day })}
        />
        <Choice
          label="Who"
          value={draft.personId ?? ''}
          choices={people}
          onValue={(id) => update({ personId: id || null })}
        />
      </div>
      <div class="event-time-fields">
        <Check
          checked={allDay}
          onChange={(value) =>
            update(
              value
                ? { time: null, end: null }
                : { time: timedStart || '12:00', end: timedEnd, lastDay: null },
            )
          }
        >
          All day
        </Check>
        {allDay ? (
          draft.repeat === 'once' && (
            <DayField
              label="Last day (optional)"
              value={draft.lastDay || ''}
              min={draft.day}
              required={false}
              onValue={(day) => update({ lastDay: day || null })}
            />
          )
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
              after={draft.time ?? undefined}
              value={draft.end || ''}
              onValue={(end) => {
                setTimedEnd(end || null);
                update({ end: end || null });
              }}
            />
          </>
        )}
      </div>
      {!single && (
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
    </Modal>
  );
}

export function DayAgenda({ day }: { day: Day }) {
  const { open, go, calendar, data } = useApp();
  const filter =
    calendar.person === null
      ? 'Shared events only'
      : calendar.person &&
        data.members.find((p) => p.id === calendar.person)?.name + ' and shared events';
  return (
    <Modal
      wide
      title={fmt(day, 'fullYear')}
      subtitle={filter}
      className="day-agenda"
      footer={
        <>
          <Button kind="text" onClick={() => go('Calendar', { mode: 'Agenda', day })}>
            Agenda <Icon name="next" />
          </Button>
          <span class="push" />
          <Button kind="primary" icon="plus" onClick={() => open(<EventEditor day={day} />)}>
            Event
          </Button>
        </>
      }
    >
      <EventRows day={day} />
    </Modal>
  );
}
