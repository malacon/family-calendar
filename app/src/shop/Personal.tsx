import { useEffect, useState } from 'preact/hooks';
import { dayInZone, localDay } from '../domain/day-sheet.ts';
import { fmt } from '../domain/dates.ts';
import { newId } from '../domain/model.ts';
import type { SavedWeek } from './store.ts';

export function Personal({
  week,
  status,
  commit,
}: {
  week: SavedWeek;
  status: string;
  commit: (value: SavedWeek) => void;
}) {
  const { plan } = week;
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 20000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const today = dayInZone(plan.zone, now);
  const [selected, select] = useState('');
  const day = selected > today && plan.days.some((d) => d.day === selected) ? selected : today;
  const dates = plan.days.filter((d) => d.day >= today);
  const view = localDay({ plan, changes: [...week.changes, ...week.pending] }, day);
  const edit = (task: string, done: boolean) => {
    const current = dayInZone(plan.zone);
    if (day !== current) {
      setNow(new Date());
      select('');
      return;
    }
    commit({ ...week, pending: [...week.pending, { task, day, done, id: newId() }] });
  };
  return (
    <section class="shopping personal">
      <div class="row shopping-info">
        <div class="eyebrow">My day</div>
        <span role="status">{status}</span>
      </div>
      <h1>{fmt(day, 'compact')}</h1>
      {view ? (
        <>
          {dates.length > 1 && (
            <label>
              View plan
              <select value={day} onChange={(e) => select(e.currentTarget.value)}>
                {dates.map((d) => (
                  <option key={d.day} value={d.day}>
                    {d.day === today ? 'Today' : fmt(d.day, 'full')}
                  </option>
                ))}
              </select>
            </label>
          )}
          <h2>Chores</h2>
          {day !== today && <small>Check off chores on the day they’re due.</small>}
          {view.chores.length ? (
            view.chores.map((c) => (
              <label class="row purchase" key={day + c.task}>
                <input
                  type="checkbox"
                  checked={c.done}
                  disabled={day !== today}
                  onChange={(e) => edit(c.task, e.currentTarget.checked)}
                />
                <span>{c.title}</span>
              </label>
            ))
          ) : (
            <p>No chores due.</p>
          )}
          {plan.meals && (
            <>
              <h2>Meals</h2>
              {view.meals.length ? (
                view.meals.map((m) => (
                  <p key={m.when} class="phone-meal">
                    <strong>{m.title}</strong>
                    <br />
                    {m.when}
                  </p>
                ))
              ) : (
                <p>No meals planned.</p>
              )}
            </>
          )}
        </>
      ) : (
        <p>
          The saved week doesn’t cover today. Open Family Calendar on Windows to publish the next week.
        </p>
      )}
      <small>
        Plan from {fmt(plan.days[0].day, 'compact')} · {plan.zone.replaceAll('_', ' ')}. Windows updates
        assignments and meals when awake.
      </small>
    </section>
  );
}
