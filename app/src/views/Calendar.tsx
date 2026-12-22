import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useApp, type CalendarMode, type CalendarView } from '../context.ts';
import { useSwipe } from '../swipe.ts';
import {
  addDays,
  dayNumber,
  fmt,
  isDay,
  monthGrid,
  moveMonth,
  rangeLabel,
  weekDays,
  weekday,
  type Day,
} from '../domain/dates.ts';
import { palette, type CalendarEvent } from '../domain/model.ts';
import { eventMember, eventsOn } from '../domain/planner.ts';
import { Button, DemoMark, FormActions, Modal, Segments, Stepper } from '../ui.tsx';
import { DayField } from './Pickers.tsx';
import { DayAgenda, EditEvent, EventEditor, EventRows, eventTime } from './Events.tsx';
import { EventSearch } from './EventSearch.tsx';

const modes = ['Month', 'Week', 'Agenda'] as const;

function stepTarget(calendar: CalendarView, delta: -1 | 1) {
  return calendar.mode === 'Week'
    ? addDays(calendar.day, 7 * delta)
    : moveMonth(calendar.day, delta, calendar.preferredDay);
}

function useStepCalendar() {
  const { calendar, setCalendar } = useApp();
  return (delta: -1 | 1) => {
    const day = stepTarget(calendar, delta);
    if (isDay(day))
      setCalendar({
        ...calendar,
        day,
        preferredDay: calendar.mode === 'Week' ? dayNumber(day) : calendar.preferredDay,
      });
  };
}

function CalendarJump() {
  const { calendar, setCalendar, close } = useApp();
  const [target, setTarget] = useState(calendar.day);
  return (
    <Modal
      title="Go to date"
      protectDraft={false}
      onSave={() => {
        if (!isDay(target)) return;
        setCalendar({ ...calendar, day: target, preferredDay: dayNumber(target) });
        close();
      }}
      footer={<FormActions save="Go to date" />}
    >
      <DayField value={target} onValue={setTarget} />
    </Modal>
  );
}

function CalendarHeading() {
  const { data, today, calendar, setCalendar, open } = useApp();
  const { day, mode, expanded } = calendar;
  const week = mode === 'Week';
  const dates = weekDays(day, data.preferences.weekStart);
  const label = week
    ? rangeLabel(dates[0], dates[6], day.slice(0, 4) !== today.slice(0, 4))
    : fmt(day, 'month');
  const step = useStepCalendar();
  return (
    <header class="page-heading calendar-heading compact">
      <div class="calendar-date">
        <h1 class={label.length > 19 ? 'cross-year' : ''} aria-live="polite">
          <button type="button" title="Go to date" onClick={() => open(<CalendarJump />)}>
            {label}
          </button>
        </h1>
        <Stepper
          unit={week ? 'week' : 'month'}
          onStep={step}
          onToday={() => setCalendar({ ...calendar, day: today, preferredDay: dayNumber(today) })}
          canBack={isDay(stepTarget(calendar, -1))}
          canNext={isDay(stepTarget(calendar, 1))}
        />
      </div>
      <Segments<CalendarMode>
        label="Calendar view"
        options={modes}
        value={mode}
        onChange={(mode) => setCalendar({ ...calendar, mode })}
      />
      <div class="toolbar">
        <Button icon="search" label="Find an event" onClick={() => open(<EventSearch />)} />
        <Button onClick={() => setCalendar({ ...calendar, expanded: !expanded })}>
          {expanded ? 'Show menu' : 'Expand'}
        </Button>
        <Button kind="primary" icon="plus" onClick={() => open(<EventEditor day={day} />)}>
          Event
        </Button>
      </div>
    </header>
  );
}

function Legend() {
  const { data, calendar, setCalendar } = useApp();
  const selected = calendar.person;
  const focus = (id?: string | null) =>
    setCalendar({ ...calendar, person: selected === id ? undefined : id });
  return (
    <aside class="legend" aria-label="Filter calendar by person">
      <DemoMark />
      {selected !== undefined && (
        <button type="button" class="reset-filter" onClick={() => focus()}>
          Show all
        </button>
      )}
      {data.members.map((p) => (
        <button
          type="button"
          key={p.id}
          aria-pressed={selected === p.id}
          aria-label={p.name + ' and shared events'}
          title={p.name + ' and shared events'}
          onClick={() => focus(p.id)}
        >
          <i style={{ background: palette[p.color] }} />
          {p.name}
          {selected === p.id && <span>+ shared</span>}
        </button>
      ))}
      <button
        type="button"
        aria-pressed={selected === null}
        title="Shared events only"
        aria-label="Everyone · shared events only"
        onClick={() => focus(null)}
      >
        <i style={{ background: palette.Teal }} />
        Everyone
      </button>
    </aside>
  );
}

function DayNames({ days }: { days: Day[] }) {
  return (
    <div class="day-names">
      {days.slice(0, 7).map((day) => (
        <span key={day}>
          <span class="long-day">{fmt(day, 'weekday')}</span>
          <span class="short-day">{fmt(day, 'dow')}</span>
        </span>
      ))}
    </div>
  );
}

function MonthCell({ day, capacity }: { day: Day; capacity: number }) {
  const { data, today, calendar, setCalendar, open } = useApp();
  const events = eventsOn(data, day, calendar.person);
  const out = day.slice(0, 7) !== calendar.day.slice(0, 7);
  const extra = Math.max(0, events.length - capacity);
  return (
    <button
      class={
        'month-cell ' +
        (out ? 'outside ' : '') +
        ([0, 6].includes(weekday(day)) ? 'weekend ' : '') +
        (calendar.day === day ? 'selected' : '')
      }
      type="button"
      aria-current={day === today ? 'date' : undefined}
      aria-description={
        fmt(day, 'fullYear') + ', ' + events.length + (events.length === 1 ? ' event' : ' events')
      }
      disabled={!isDay(day)}
      data-day={day}
      onClick={() => {
        setCalendar({ ...calendar, day, preferredDay: dayNumber(day) });
        open(<DayAgenda day={day} />);
      }}
    >
      <span class="cell-date">
        <span class="date-dot">{dayNumber(day)}</span>
        {extra > 0 && <span class="more-events">+{extra}</span>}
      </span>
      {events.slice(0, capacity).map((event) => (
        <span
          class="event-tag cut"
          key={event.id}
          style={{ '--member': eventMember(data, event).color }}
        >
          {event.title}
        </span>
      ))}
    </button>
  );
}

function MonthWall() {
  const { data, calendar } = useApp();
  const days = monthGrid(calendar.day, data.preferences.weekStart);
  const grid = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(2);
  // Measure actual space in a day. A six-row month and a maximized window fit
  // fewer event lines than a four-row month on the full display.
  useLayoutEffect(() => {
    const cell = grid.current!.querySelector<HTMLElement>('.month-cell')!;
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(cell);
      const height = cell.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const gap = parseFloat(style.rowGap);
      const label = cell.querySelector<HTMLElement>('.cell-date')!.offsetHeight;
      const tag = parseFloat(style.getPropertyValue('--tag-height'));
      setCapacity(Math.max(0, Math.floor((height - label + 0.25) / (tag + gap))));
    });
    observer.observe(cell);
    return () => observer.disconnect();
  }, [days[0], days.length]);
  return (
    <div class="wall-board">
      <DayNames days={days} />
      <div
        class="month-grid"
        ref={grid}
        style={{ gridTemplateRows: 'repeat(' + days.length / 7 + ', minmax(44px,1fr))' }}
      >
        {days.map((day) => (
          <MonthCell key={day} day={day} capacity={capacity} />
        ))}
      </div>
    </div>
  );
}

function WeekTag({ event, day }: { event: CalendarEvent; day: Day }) {
  const { data, open } = useApp();
  const member = eventMember(data, event);
  return (
    <button
      class="week-tag"
      type="button"
      style={{ '--member': member.color }}
      onClick={() => open(<EditEvent event={event} day={day} />)}
    >
      <time>{eventTime(event, data.preferences.use24h)}</time>
      <span>{event.title}</span>
    </button>
  );
}

function WeekWall() {
  const { calendar, data, today, open, setCalendar } = useApp();
  const week = weekDays(calendar.day, data.preferences.weekStart);
  return (
    <div class="wall-board week-wall">
      {week.map((day) => {
        const events = eventsOn(data, day, calendar.person);
        return (
          <section
            aria-label={fmt(day)}
            key={day}
            class={'week-column ' + ([0, 6].includes(weekday(day)) ? 'weekend' : '')}
            aria-current={day === today ? 'date' : undefined}
          >
            <button
              type="button"
              class="week-day"
              disabled={!isDay(day)}
              onClick={() => {
                setCalendar({ ...calendar, day, preferredDay: dayNumber(day) });
                open(<DayAgenda day={day} />);
              }}
            >
              <span class="long-day">{fmt(day, 'weekday')}</span>
              <span class="short-day">{fmt(day, 'dow')}</span>
              <strong class="date-dot">{dayNumber(day)}</strong>
            </button>
            <div class="scroll week-events">
              {events.map((event) => (
                <WeekTag key={event.id} day={day} event={event} />
              ))}
              <Button
                icon="plus"
                label={'Add event on ' + fmt(day)}
                kind="text"
                disabled={!isDay(day)}
                onClick={() => open(<EventEditor day={day} />)}
              />
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Agenda() {
  const { calendar, today, setCalendar, data, open } = useApp();
  const swipe = useSwipe(useStepCalendar());
  const { day } = calendar;
  const days = monthGrid(day, data.preferences.weekStart);
  return (
    <main class="agenda-grid">
      <section class="panel agenda-picker swipe" aria-label="Choose a day" {...swipe}>
        <DayNames days={days} />
        <div
          class="agenda-days"
          style={{ gridTemplateRows: 'repeat(' + days.length / 7 + ', minmax(44px,1fr))' }}
        >
          {days.map((date) => {
            const events = eventsOn(data, date, calendar.person);
            return (
              <button
                type="button"
                key={date}
                class={date.slice(0, 7) !== day.slice(0, 7) ? 'outside' : ''}
                aria-pressed={date === day}
                aria-current={date === today ? 'date' : undefined}
                aria-label={fmt(date, 'fullYear')}
                disabled={!isDay(date)}
                onClick={() => setCalendar({ ...calendar, day: date, preferredDay: dayNumber(date) })}
              >
                <span class="mini-day">
                  {dayNumber(date)}
                  <span class="dots">
                    {events.slice(0, 4).map((e) => (
                      <i key={e.id} style={{ background: eventMember(data, e).color }} />
                    ))}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <section class="panel agenda-details" aria-label="Selected day">
        <div class="panel-heading">
          <h2>{fmt(day)}</h2>
          <Button
            kind="text"
            icon="plus"
            label={'New event for ' + fmt(day)}
            onClick={() => open(<EventEditor day={day} />)}
          />
        </div>
        <EventRows day={day} />
      </section>
    </main>
  );
}

export function Calendar() {
  const { calendar, open } = useApp();
  const step = useStepCalendar();
  const swipe = useSwipe(step);
  useLayoutEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.defaultPrevented ||
        event.altKey ||
        event.metaKey ||
        document.querySelector('dialog[open]')
      )
        return;
      if ((event.ctrlKey && event.key.toLowerCase() === 'f') || event.key === 'F3') {
        event.preventDefault();
        open(<EventSearch />);
      } else if (!event.ctrlKey && (event.key === 'PageDown' || event.key === 'PageUp')) {
        event.preventDefault();
        step(event.key === 'PageDown' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  });
  return (
    <>
      <CalendarHeading />
      {calendar.mode === 'Agenda' ? (
        <Agenda />
      ) : (
        <main class="calendar-wall swipe" {...swipe}>
          {calendar.mode === 'Month' ? <MonthWall /> : <WeekWall />}
        </main>
      )}
      <Legend />
    </>
  );
}
