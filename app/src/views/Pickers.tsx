import { useContext, useId, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { useSwipe } from '../swipe.ts';
import {
  addDays,
  clock,
  dayNumber,
  fmt,
  isDay,
  MAX_DAY,
  MIN_DAY,
  monthEnd,
  monthGrid,
  monthStart,
  moveMonth,
  padded,
  type Day,
} from '../domain/dates.ts';
import { Button, EditContext, Modal, Segments } from '../ui.tsx';

type InputProps = {
  label: string;
  value: string;
  required?: boolean;
  onValue: (value: string) => void;
  min?: string;
  after?: string;
};

// Keep native fields for hardware keyboard entry and provide a large, self-contained
// keypad for touch. Neither picker depends on the Windows keyboard being visible.
function PickerField({ type, ...props }: InputProps & { type: 'date' | 'time' }) {
  const { open, close } = useApp();
  const { label, value, required, onValue } = props;
  const id = useId();
  const markEdited = useContext(EditContext);
  const pick = () => {
    const choose = (next: string) => {
      if (next !== value) {
        markEdited();
        onValue(next);
      }
      close();
    };
    open(
      type === 'date' ? (
        <DayPicker {...props} onValue={choose} />
      ) : (
        <TimePicker {...props} onValue={choose} />
      ),
    );
  };
  return (
    <div class="picker-field">
      <label for={id}>{label}</label>
      <div>
        <input
          id={id}
          type={type}
          required={required}
          value={value}
          min={props.min}
          max={type === 'date' ? MAX_DAY : undefined}
          onInput={(e) => onValue(e.currentTarget.value)}
          onClick={(e) => {
            const pointer = 'pointerType' in e ? e.pointerType : '';
            if (pointer === 'touch' || pointer === 'pen') {
              e.preventDefault();
              e.currentTarget.blur();
              pick();
            }
          }}
        />
        <Button
          icon={type === 'date' ? 'Calendar' : 'clock'}
          kind="text"
          onClick={pick}
          label={'Choose ' + label.toLowerCase().replace(' (optional)', '')}
        />
      </div>
    </div>
  );
}

export function DayField({
  label = 'Date',
  min = MIN_DAY,
  required = true,
  ...rest
}: Omit<InputProps, 'label'> & { label?: string }) {
  return <PickerField type="date" label={label} min={min || MIN_DAY} required={required} {...rest} />;
}

export function TimeField(props: InputProps) {
  return <PickerField type="time" {...props} />;
}

function DayPicker({ label, value, min = MIN_DAY, onValue, required }: InputProps) {
  const { data, today } = useApp();
  const allowed = (day: Day) => isDay(day) && day >= min;
  const [cursor, set] = useState(() => (allowed(value) ? value : today < min ? min : today));
  const days = monthGrid(cursor, data.preferences.weekStart);
  const tomorrow = addDays(today, 1);
  const previous = moveMonth(cursor, -1);
  const next = moveMonth(cursor, 1);
  const swipe = useSwipe((direction) => {
    const target = direction === 1 ? next : previous;
    if (monthEnd(target) >= min && monthStart(target) <= MAX_DAY) set(target);
  });
  return (
    <Modal
      title={label.replace(' (optional)', '')}
      className="date-chooser"
      footer={
        <>
          {!required && (
            <Button kind="text" onClick={() => onValue('')}>
              Clear date
            </Button>
          )}
          <span class="push" />
          <Button kind="quiet" disabled={!allowed(today)} onClick={() => onValue(today)}>
            Today
          </Button>
          <Button kind="quiet" disabled={!allowed(tomorrow)} onClick={() => onValue(tomorrow)}>
            Tomorrow
          </Button>
        </>
      }
    >
      <div class="picker-month">
        <Button
          icon="back"
          label="Previous month"
          disabled={monthEnd(previous) < min}
          kind="quiet"
          onClick={() => set(previous)}
        />
        <h3 aria-live="polite">{fmt(cursor, 'month')}</h3>
        <Button
          icon="next"
          label="Next month"
          disabled={monthStart(next) > MAX_DAY}
          kind="quiet"
          onClick={() => set(next)}
        />
      </div>
      <div class="picker-days swipe" {...swipe}>
        {days.slice(0, 7).map((day) => (
          <span key={day}>{fmt(day, 'dow')}</span>
        ))}
        {days.map((day) => (
          <button
            key={day}
            type="button"
            disabled={!allowed(day)}
            aria-pressed={day === value}
            aria-current={day === today ? 'date' : undefined}
            class={day.slice(0, 7) === cursor.slice(0, 7) ? '' : 'muted'}
            aria-label={fmt(day, 'fullYear')}
            onClick={() => onValue(day)}
          >
            {dayNumber(day)}
          </button>
        ))}
      </div>
    </Modal>
  );
}

function proposedEnd(start: string) {
  const minutes = Math.min(23 * 60 + 59, Number(start.slice(0, 2)) * 60 + Number(start.slice(3)) + 60);
  return padded(Math.floor(minutes / 60)) + ':' + padded(minutes % 60);
}

function TimePicker({ label, value, after, onValue, required }: InputProps) {
  const { data, time } = useApp();
  const { use24h } = data.preferences;
  const initial = value || (after ? proposedEnd(after) : time);
  const [hour, setHour] = useState(+initial.slice(0, 2));
  const [minute, setMinute] = useState(+initial.slice(3));
  const period = hour < 12 ? 'AM' : 'PM';
  const next = padded(hour) + ':' + padded(minute);
  const adjust = (n: number) => {
    const total = (hour * 60 + minute + n + 1440) % 1440;
    setHour(Math.floor(total / 60));
    setMinute(total % 60);
  };
  const invalid = after && next <= after;
  return (
    <Modal
      title={label.replace(' (optional)', '')}
      className="time-chooser"
      wide
      footer={
        <>
          {!required && (
            <Button kind="text" onClick={() => onValue('')}>
              Clear time
            </Button>
          )}
          <span class="push" />
          {invalid && <small>Choose a time after {clock(after, use24h)}.</small>}
          <Button kind="primary" disabled={!!invalid} onClick={() => onValue(next)}>
            Set time
          </Button>
        </>
      }
    >
      <div class="picker-summary">
        <Button icon="back" label="One minute earlier" kind="quiet" onClick={() => adjust(-1)} />
        <time aria-live="polite">{clock(next, use24h)}</time>
        <Button icon="next" label="One minute later" kind="quiet" onClick={() => adjust(1)} />
        {!use24h && (
          <Segments<'AM' | 'PM'>
            options={['AM', 'PM']}
            value={period}
            label="AM or PM"
            onChange={(v) => setHour((hour % 12) + (v === 'PM' ? 12 : 0))}
          />
        )}
      </div>
      <div class="picker-values">
        <section>
          <h3>Hour</h3>
          <div class={'picker-digits ' + (use24h ? 'all-hours' : '')}>
            {Array.from({ length: use24h ? 24 : 12 }, (_, i) => {
              const h = use24h ? i : ((i + 1) % 12) + (hour >= 12 ? 12 : 0);
              return (
                <button type="button" key={h} aria-pressed={hour === h} onClick={() => setHour(h)}>
                  {use24h ? padded(h) : i + 1}
                </button>
              );
            })}
          </div>
        </section>
        <section>
          <h3>Minute</h3>
          <div class="picker-digits">
            {Array.from({ length: 12 }, (_, i) => (
              <button
                type="button"
                key={i}
                aria-pressed={minute === i * 5}
                onClick={() => setMinute(i * 5)}
              >
                {padded(i * 5)}
              </button>
            ))}
          </div>
        </section>
      </div>
    </Modal>
  );
}
