import { useMemo, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { dayNumber, fmt } from '../domain/dates.ts';
import { eventMember } from '../domain/planner.ts';
import { findEvents, type SearchMatch } from '../domain/search.ts';
import { Icon } from '../icons.tsx';
import { Button, Modal, Segments, TextField } from '../ui.tsx';
import { EventDetails, eventStyle, eventTime } from './Events.tsx';

const periods = ['From today', 'Earlier'] as const;

export function EventSearch({ archive = false }: { archive?: boolean }) {
  const { data: household, schedule, workspace, today, calendar, setCalendar, replace, open } = useApp();
  const data = archive ? household : schedule;
  const [term, setTerm] = useState('');
  const [period, setPeriod] = useState<(typeof periods)[number]>('From today');
  const [count, setCount] = useState(25);
  const results = useMemo(
    () => findEvents(data, term, today, period === 'Earlier'),
    [data, term, today, period],
  );
  const choose = ({ event, day }: SearchMatch) => {
    if (archive) return open(<EventDetails day={day} event={event} />);
    setCalendar({ ...calendar, day, preferredDay: dayNumber(day), mode: 'Agenda', person: undefined });
    replace(<EventDetails day={day} event={event} />);
  };
  return (
    <Modal
      title={archive ? 'Earlier on this PC' : 'Find an event'}
      subtitle={
        archive ? 'For reference only. These events are separate from Google Calendar.' : undefined
      }
      className="event-search"
      wide
    >
      <div class="search-bar">
        <TextField
          label="Search all events"
          type="search"
          value={term}
          placeholder="Name, person, place or notes"
          maxLength={160}
          onValue={(text) => {
            setTerm(text);
            setCount(25);
          }}
        />
        <Segments
          value={period}
          options={periods}
          label="Search dates"
          onChange={(p) => {
            setPeriod(p);
            setCount(25);
          }}
        />
      </div>
      <small role="status">
        {results.length
          ? results.length +
            (results.length === 1 ? ' event' : ' events') +
            (archive || workspace === 'demo'
              ? ' · One date per repeating series'
              : ' · Google Calendar occurrences')
          : 'No matching events ' + (period === 'Earlier' ? 'before today.' : 'from today onward.')}
      </small>
      {!!results.length && (
        <div class="search-results scroll" key={term + period}>
          {results.slice(0, count).map((match) => {
            const { event, day } = match;
            const member = eventMember(data, event);
            return (
              <button
                key={event.id}
                type="button"
                class="option-row"
                style={eventStyle(member)}
                onClick={() => choose(match)}
              >
                <i class="event-stripe" />
                <span>
                  <strong>{event.title}</strong>
                  <small>
                    {fmt(day, 'shortYear')} · {eventTime(event, data.preferences.use24h, day)} ·{' '}
                    {member.name}
                    {event.location && ' · ' + event.location}
                  </small>
                </span>
                {(event.google?.seriesId || event.repeat !== 'once') && <Icon name="repeat" />}
                <Icon name="next" />
              </button>
            );
          })}
          {results.length > count && (
            <Button kind="text" onClick={() => setCount((n) => n + 25)}>
              Show more
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
