import { displayLabel } from '../domain/event-people.ts';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { clock, fmt, type Day } from '../domain/dates.ts';
import type { CalendarEvent } from '../domain/model.ts';
import { currentOrNext, eventMember, eventsOn } from '../domain/planner.ts';
import { Button, Check, Empty, FormActions, Modal } from '../ui.tsx';
import type { GoogleOrigin } from '../domain/google-calendar.ts';
import { AddEvent, GoogleEventEditor } from './GoogleEvent.tsx';
import { GoogleCalendars } from './Google.tsx';
import { Icon } from '../icons.tsx';

export function eventTime(event: CalendarEvent, use24h: boolean, day = event.day) {
  if (event.google && event.time && event.day < day)
    return event.end && event.google.endDay === day ? 'Until ' + clock(event.end, use24h) : 'Ongoing';
  return event.time ? clock(event.time, use24h) : 'All day';
}

export function EventRows({ day, compact = false }: { day: Day; compact?: boolean }) {
  const { google, workspace, schedule: data, open, page, calendar, time: now } = useApp();
  const person = page === 'Calendar' ? calendar.person : undefined;
  const events = eventsOn(data, day, person);
  const longSchedule = compact && events.length > 4;
  const next = longSchedule ? currentOrNext(events, now, day) : undefined;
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
          compact &&
          workspace === 'family' &&
          !google.sources.length && (
            <Button kind="quiet" icon="Calendar" onClick={() => open(<GoogleCalendars />)}>
              Connect Google Calendar
            </Button>
          )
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
        const time = eventTime(event, data.preferences.use24h, day);
        return (
          <button
            key={event.id}
            type="button"
            class="event-row"
            style={{ '--member': member.color }}
            onClick={() => open(<EventDetails event={event} day={day} />)}
          >
            <time>
              {time}
              {event === next && !(event.google && event.day < day) && (
                <small class="up-next">{event.time! <= now ? 'Now' : 'Up next'}</small>
              )}
              {!compact && event.end && (!event.google || event.google.endDay === event.day) && (
                <small>{clock(event.end, data.preferences.use24h)}</small>
              )}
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

const matchReason = {
  title: 'Name in title',
  similar: 'Similar name in title',
  default: 'Calendar default',
  chosen: 'Chosen on this display',
};

function ShowFor({ origin }: { origin: GoogleOrigin }) {
  const { data, task, google, close } = useApp();
  const [chosen, setChosen] = useState<string[] | null>(
    origin.reason === 'chosen' ? origin.people : null,
  );
  const automatic = displayLabel(data.members, origin.automatic);
  const save = () =>
    task(async () => {
      await google.run({
        action: 'labelEvent',
        sourceKey: origin.source,
        eventId: origin.id,
        memberIds: chosen,
      });
      close();
    });
  return (
    <Modal title="Who is this for?" onSave={save} footer={<FormActions save="Apply to display" />}>
      <p>
        This changes the label for {origin.recurring ? 'this occurrence' : 'this event'} on this display
        only. The Google event and its guests stay the same.
      </p>
      <Check checked={chosen === null} onChange={(on) => setChosen(on ? null : [...origin.automatic])}>
        Automatic · {automatic}
      </Check>
      <Check checked={chosen?.length === 0} onChange={(on) => setChosen(on ? [] : null)}>
        Everyone
      </Check>
      {data.members.map((member) => (
        <Check
          key={member.id}
          checked={chosen?.includes(member.id) ?? false}
          onChange={(on) => {
            const next = on
              ? [...(chosen ?? []), member.id]
              : (chosen ?? []).filter((id) => id !== member.id);
            setChosen(next.length ? next : null);
          }}
        >
          {member.name}
        </Check>
      ))}
    </Modal>
  );
}

export function EventDetails({ event: opened, day }: { event: CalendarEvent; day: Day }) {
  const { data, schedule, workspace, replace, open } = useApp();
  const event: CalendarEvent | undefined = opened.google
    ? schedule.events.find((e) => e.id === opened.id)
    : opened;
  if (!event)
    return (
      <Modal title="Event unavailable">
        <p>This event is no longer on the display.</p>
      </Modal>
    );
  const person = eventMember(data, event);
  const origin = event.google;
  const when =
    eventTime(event, data.preferences.use24h) +
    (event.end ? ' – ' + clock(event.end, data.preferences.use24h) : '');
  const last = event.google?.endDay ?? event.lastDay;
  const date =
    last && last !== event.day
      ? fmt(event.day, 'shortYear') + ' – ' + fmt(last, 'shortYear')
      : fmt(day, 'fullYear');
  return (
    <Modal
      title={event.title}
      footer={
        event.google?.editable && (
          <Button
            kind="primary"
            icon="edit"
            onClick={() => replace(<GoogleEventEditor day={day} event={event} />)}
          >
            Edit event
          </Button>
        )
      }
      subtitle={
        (event.google?.editable ? 'Google Calendar · ' : 'View only · ') +
        (event.google?.label ?? (workspace === 'demo' ? 'Demo' : 'Earlier on this PC'))
      }
    >
      <div class="event-details">
        <div>
          <Icon name="Calendar" />
          <span>
            {date}
            <strong>{when}</strong>
          </span>
        </div>
        <div>
          <Icon name="Family" />
          <span>
            {person.name}
            {origin && <small class="match-reason">{matchReason[origin.reason]}</small>}
          </span>
          {origin && (
            <Button kind="quiet" onClick={() => open(<ShowFor origin={origin} />)}>
              Show for
            </Button>
          )}
        </div>
        {event.google?.recurring && (
          <div>
            <Icon name="repeat" />
            <span>Repeating event · This occurrence only</span>
          </div>
        )}
        {event.repeat !== 'once' && (
          <div>
            <Icon name="repeat" />
            <span>Repeats {event.repeat}</span>
          </div>
        )}
        {event.location && (
          <div>
            <Icon name="pin" />
            <span>{event.location}</span>
          </div>
        )}
        {event.notes && <p>{event.notes}</p>}
      </div>
    </Modal>
  );
}

export function DayAgenda({ day }: { day: Day }) {
  const { go, calendar, data } = useApp();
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
          <AddEvent day={day} />
        </>
      }
    >
      <EventRows day={day} />
    </Modal>
  );
}
