import { fmt, weekday, isDay, dayNumber, type Day } from '../domain/dates.ts';
import { lastWeekday, weekNumber, type Pattern } from '../domain/recurrence.ts';
import { Choice, TextField } from '../ui.tsx';
import { DayField } from './Pickers.tsx';

const frequencies = [
  { value: 'daily', name: 'Daily' },
  { value: 'weekdays', name: 'Every weekday' },
  { value: 'weekly', name: 'Weekly' },
  { value: 'monthly', name: 'Monthly' },
  { value: 'yearly', name: 'Yearly' },
] as const;
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const units = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' };
const ordinals = ['first', 'second', 'third', 'fourth', 'fifth'];

export function SeriesFields({
  first,
  value,
  onChange,
  custom,
  oneRule,
}: {
  first: Day;
  value: Pattern;
  onChange: (pattern: Pattern) => void;
  custom: boolean;
  oneRule: boolean;
}) {
  const set = (next: Partial<Pattern>) => onChange({ ...value, ...next });
  const { frequency, interval, ends } = value;
  const unit = frequency === 'custom' || frequency === 'weekdays' ? null : units[frequency];
  return (
    <section class="repeat-fields" aria-label="Series schedule">
      <div class="field-row">
        <Choice<Pattern['frequency']>
          label="Repeat"
          choices={
            custom
              ? [{ value: 'custom', name: 'Keep Google pattern' }, ...frequencies]
              : [...frequencies]
          }
          value={frequency}
          onValue={(frequency) =>
            set({
              frequency,
              interval: '1',
              monthly: 'date',
              days: isDay(first) ? [weekday(first)] : [],
            })
          }
        />
        {unit && (
          <div class="repeat-interval">
            <TextField
              label="Repeat every"
              type="number"
              required
              min={1}
              step={1}
              inputMode="numeric"
              value={interval}
              onValue={(interval) => set({ interval })}
            />
            <span>
              {unit}
              {interval === '1' ? '' : 's'}
            </span>
          </div>
        )}
      </div>
      {frequency === 'weekly' && (
        <div class="repeat-days" role="group" aria-label="Repeat on">
          {days.map((label, day) => {
            const selected = value.days.includes(day);
            return (
              <button
                type="button"
                key={label}
                title={label}
                aria-pressed={selected}
                onClick={() =>
                  set({
                    days: selected ? value.days.filter((n) => n !== day) : [...value.days, day].sort(),
                  })
                }
              >
                <span aria-hidden="true">{label.slice(0, 3)}</span>
                <span class="sr-only">{label}</span>
              </button>
            );
          })}
        </div>
      )}
      {frequency === 'monthly' && isDay(first) && (
        <>
          <Choice<Pattern['monthly']>
            label="Repeat on"
            value={value.monthly}
            choices={[
              { value: 'date', name: 'Day ' + dayNumber(first) + ' of the month' },
              {
                value: 'ordinal',
                name: 'The ' + ordinals[weekNumber(first) - 1] + ' ' + days[weekday(first)],
              },
              ...(lastWeekday(first) || value.monthly === 'last'
                ? [{ value: 'last' as const, name: 'The last ' + days[weekday(first)] }]
                : []),
            ]}
            onValue={(monthly) => set({ monthly })}
          />
          {((value.monthly === 'date' && dayNumber(first) > 28) ||
            (value.monthly === 'ordinal' && weekNumber(first) === 5)) && (
            <small>Months without this day are skipped.</small>
          )}
        </>
      )}
      {custom && (
        <small>
          {frequency === 'custom'
            ? 'Google uses a custom schedule. Choose another pattern to replace it.'
            : 'This will replace the custom repeat pattern in Google.'}
        </small>
      )}
      {(oneRule || frequency !== 'custom') && (
        <div class="field-row">
          <Choice<Pattern['ends']>
            label="Ends"
            value={ends}
            choices={[
              { value: 'never', name: 'Never' },
              { value: 'date', name: 'On a date' },
              { value: 'count', name: 'After' },
            ]}
            onValue={(ends) => set({ ends })}
          />
          {ends === 'date' && (
            <DayField
              label="Repeat until"
              value={value.until}
              min={first}
              onValue={(until) => set({ until })}
            />
          )}
          {ends === 'count' && (
            <TextField
              label="Occurrences"
              type="number"
              inputMode="numeric"
              required
              min={1}
              step={1}
              value={value.count}
              onValue={(count) => set({ count })}
            />
          )}
        </div>
      )}
      {ends === 'count' && isDay(first) && (
        <small>Includes the first occurrence on {fmt(first, 'shortYear')}.</small>
      )}
    </section>
  );
}
