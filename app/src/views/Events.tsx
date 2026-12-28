import { displayLabel } from '../domain/event-people.ts';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { clock, fmt, type Day } from '../domain/dates.ts';
import { palette, type CalendarEvent } from '../domain/model.ts';
import { currentOrNext, eventMember, eventsOn } from '../domain/planner.ts';
import { Button, Choice, Empty, FormActions, Modal } from '../ui.tsx';
import { PeoplePicker } from './PeoplePicker.tsx';
import { googleEvents, type GoogleOrigin } from '../domain/google-calendar.ts';
import { host } from '../host.ts';
import { AddEvent, GoogleEventEditor } from './GoogleEvent.tsx';
import { Icon } from '../icons.tsx';

export function eventTime(event: CalendarEvent, use24h: boolean, day = event.day) {
  if (event.google && event.time && event.day < day)
    return event.end && event.google.endDay === day ? 'Until ' + clock(event.end, use24h) : 'Ongoing';
  return event.time ? clock(event.time, use24h) : 'All day';
}

export function eventStyle({ colors }: ReturnType<typeof eventMember>) {
  const stops =
    colors.length > 1
      ? colors.map(
          (color, i) =>
            color + ' ' + (100 * i) / colors.length + '% ' + (100 * (i + 1)) / colors.length + '%',
        )
      : null;
  return {
    '--member': colors[0] ?? palette.Teal,
    '--member-stripe': stops ? 'linear-gradient(' + stops.join(',') + ')' : undefined,
  };
}

export function EventRows({ day, compact = false }: { day: Day; compact?: boolean }) {
  const { schedule: data, open, page, calendar, time: now } = useApp();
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
      <Empty icon="Calendar">
        {person === undefined ? 'No events planned' : 'No events for this filter'}
      </Empty>
    );
  }
  return (
    <div class="event-rows scroll" key={day} ref={container}>
      {events.map((event) => {
        const member = eventMember(data, event);
        const shortLabel = compact && member.colors.length > 2;
        const time = eventTime(event, data.preferences.use24h, day);
        return (
          <button
            key={event.id}
            type="button"
            class="event-row"
            style={eventStyle(member)}
            aria-description={shortLabel ? member.name : undefined}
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
            <span class="badge cut" title={member.name}>
              {shortLabel ? (
                <>
                  <span class="cut">{member.primaryName}</span> +{member.colors.length - 1}
                </>
              ) : (
                member.name
              )}
            </span>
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
  series: 'Chosen for this series',
};

function ShowFor({ origin }: { origin: GoogleOrigin }) {
  const { data, task, google, close } = useApp();
  const [scope, setScope] = useState<'occurrence' | 'series'>('occurrence');
  const [occurrence, setOccurrence] = useState<string[] | null>(
    origin.reason === 'chosen' ? origin.people : null,
  );
  const [series, setSeries] = useState(() =>
    origin.seriesId
      ? (google.sources.find((s) => s.key === origin.source)?.labels?.[origin.seriesId] ?? null)
      : null,
  );
  const whole = scope === 'series';
  const chosen = whole ? series : occurrence;
  const save = () =>
    task(async () => {
      await google.run({
        action: 'labelEvent',
        sourceKey: origin.source,
        eventId: origin.id,
        memberIds: chosen,
        series: whole,
      });
      close();
    });
  return (
    <Modal title="Who is this for?" onSave={save} footer={<FormActions save="Apply to display" />}>
      <p>
        Choose who the event is for on this display.{' '}
        {origin.link
          ? 'The original calendar stays the same.'
          : 'The Google event and its guests stay the same.'}
      </p>
      {origin.seriesId && (
        <Choice
          label="Apply to"
          value={scope}
          onValue={setScope}
          choices={[
            { value: 'occurrence', name: 'This occurrence' },
            { value: 'series', name: 'Entire series' },
          ]}
        />
      )}
      {whole && <small>Dates with their own labels keep them.</small>}
      <PeoplePicker
        label="Show for"
        value={chosen}
        onChange={whole ? setSeries : setOccurrence}
        automatic={
          whole
            ? { name: 'Title and calendar', ids: [] }
            : { name: displayLabel(data.members, origin.automatic), ids: origin.automatic }
        }
      />
    </Modal>
  );
}

export function EventDetails({ event: opened, day }: { event: CalendarEvent; day: Day }) {
  const { data, schedule, workspace, replace, open, task, google, busy } = useApp();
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
  const editSeries = () =>
    task(async () => {
      const source = google.sources.find((s) => s.key === origin?.source);
      if (!origin?.seriesId || !source?.allowEdits) throw Error('Choose an editable repeating event.');
      const master = await host('readSeries', { google: { key: source.key, eventId: origin.id } });
      const [first] = googleEvents(
        [{ ...source, events: [master] }],
        data.members,
        master.start.timeZone,
      );
      if (!first) throw Error('Google did not return the first date. Refresh and try again.');
      replace(
        <GoogleEventEditor day={day} event={first} series={{ master, occurrenceId: origin.id }} />,
      );
    });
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
        origin?.editable && (
          <>
            {origin.seriesId && (
              <Button kind="quiet" icon="repeat" disabled={busy} onClick={editSeries}>
                {busy ? 'Loading…' : 'Edit series'}
              </Button>
            )}
            <Button
              kind="primary"
              icon="edit"
              disabled={busy}
              onClick={() => replace(<GoogleEventEditor day={day} event={event} />)}
            >
              {origin.seriesId ? 'Edit occurrence' : 'Edit event'}
            </Button>
          </>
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
            <Button kind="quiet" disabled={busy} onClick={() => open(<ShowFor origin={origin} />)}>
              Show for
            </Button>
          )}
        </div>
        {event.google?.seriesId && (
          <div>
            <Icon name="repeat" />
            <span>Repeating event</span>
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
