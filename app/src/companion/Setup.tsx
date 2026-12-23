import { useState } from 'preact/hooks';
import { colors, type Color } from '../domain/model.ts';
import { Icon } from '../icons.tsx';
import type { SetupDetails } from './protocol.ts';

type Person = { name: string; color: Color; nicknames: string };
const person = (color: Color): Person => ({ name: '', color, nicknames: '' });
type Preferences = SetupDetails['preferences'];

export function Setup({
  save,
  busy,
  initial,
  cancel,
}: {
  save: (details: SetupDetails) => void;
  busy: boolean;
  initial?: SetupDetails;
  cancel?: () => void;
}) {
  const [name, setName] = useState(initial?.household ?? '');
  const [people, setPeople] = useState(
    () =>
      initial?.members.map((m) => ({
        name: m.name,
        color: m.color,
        nicknames: m.aliases.join(', '),
      })) ?? [person(colors[0])],
  );
  const [servings, setServings] = useState(String(initial?.preferences.servings ?? ''));
  const [preferences, set] = useState<Omit<Preferences, 'servings'>>(
    initial?.preferences ?? { weekStart: 0, use24h: false, startView: 'Home', idleMinutes: 2 },
  );
  const members = people.map((p) => ({
    name: p.name.trim(),
    color: p.color,
    aliases: [
      ...new Set(
        p.nicknames
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ],
  }));
  const duplicates = new Set(members.map((p) => p.name.toLowerCase())).size !== people.length;
  const tooLong = members.some((p) => p.aliases.length > 8 || p.aliases.some((a) => a.length > 32));
  const update = (i: number, part: Partial<Person>) =>
    setPeople(people.map((p, j) => (i === j ? { ...p, ...part } : p)));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save({
          household: name.trim(),
          members,
          preferences: {
            ...preferences,
            servings: Number(servings) || (initial ? undefined : people.length),
          },
        });
      }}
    >
      <h1>Who’s at home?</h1>
      <p>
        {initial
          ? 'Rename or add people here. Use the display to remove someone.'
          : 'Start with yourself. You can add more people later on the display.'}
      </p>
      <label>
        Household name
        <input
          required
          maxLength={40}
          placeholder="Our family"
          value={name}
          onInput={(e) => setName(e.currentTarget.value)}
        />
      </label>
      {people.map((p, i) => (
        <div class="row" key={i}>
          <label>
            Person {i + 1}
            <input
              required
              maxLength={32}
              placeholder={i ? 'Name' : 'Your name'}
              value={p.name}
              onInput={(e) => update(i, { name: e.currentTarget.value })}
            />
          </label>
          {i >= (initial?.members.length ?? 1) && (
            <button
              type="button"
              class="minimal"
              aria-label={'Remove person ' + (i + 1)}
              onClick={() => setPeople(people.filter((_, j) => j !== i))}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
      ))}
      {people.length < 12 && (
        <button
          type="button"
          class="minimal"
          onClick={() =>
            setPeople([...people, person(colors.find((c) => !people.some((p) => p.color === c))!)])
          }
        >
          <Icon name="plus" /> Add person
        </button>
      )}
      {duplicates && <p role="alert">Give each person a different name.</p>}
      <details>
        <summary>Colors and nicknames</summary>
        {people.map((p, i) => (
          <fieldset key={i}>
            <legend>{p.name || 'Person ' + (i + 1)}</legend>
            <label>
              Calendar color
              <select
                aria-label={'Color for ' + p.name}
                value={p.color}
                onChange={(e) => update(i, { color: e.currentTarget.value as Color })}
              >
                {colors.map((c) => (
                  <option value={c} key={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Nicknames
              <input
                placeholder="Separate with commas"
                aria-label={'Nicknames for ' + p.name}
                maxLength={270}
                value={p.nicknames}
                onInput={(e) => update(i, { nicknames: e.currentTarget.value })}
              />
            </label>
          </fieldset>
        ))}
      </details>
      {tooLong && <p role="alert">Use up to eight nicknames of 32 characters each.</p>}
      <details>
        <summary>Display preferences</summary>
        <label>
          Week starts on
          <select
            value={String(preferences.weekStart)}
            onChange={(e) => set({ ...preferences, weekStart: e.currentTarget.value === '1' ? 1 : 0 })}
          >
            <option value="0">Sunday</option>
            <option value="1">Monday</option>
          </select>
        </label>
        <label>
          Clock
          <select
            value={preferences.use24h ? '24' : '12'}
            onChange={(e) => set({ ...preferences, use24h: e.currentTarget.value === '24' })}
          >
            <option value="12">12 hour</option>
            <option value="24">24 hour</option>
          </select>
        </label>
        <label>
          Opening view
          <select
            value={preferences.startView}
            onChange={(e) =>
              set({ ...preferences, startView: e.currentTarget.value as Preferences['startView'] })
            }
          >
            {['Home', 'Month', 'Week', 'Agenda'].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Start slideshow after
          <select
            value={String(preferences.idleMinutes)}
            onChange={(e) =>
              set({
                ...preferences,
                idleMinutes: Number(e.currentTarget.value) as Preferences['idleMinutes'],
              })
            }
          >
            {[0, 1, 2, 5, 10, 15, 30].map((n) => (
              <option key={n} value={String(n)}>
                {n ? n + (n === 1 ? ' minute' : ' minutes') : 'Off'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Household servings
          <input
            type="number"
            min={1}
            max={999}
            inputMode="numeric"
            placeholder={initial ? 'Recipe servings' : String(people.length)}
            value={servings}
            onInput={(e) => setServings(e.currentTarget.value)}
          />
        </label>
        <small>
          For new meals. Leave blank to use{' '}
          {initial ? 'the original recipe servings' : 'the number of people you’ve added'}.
        </small>
      </details>
      <button disabled={busy || duplicates || tooLong || !name.trim() || members.some((p) => !p.name)}>
        {initial ? 'Save setup' : 'Create household'}
      </button>
      {cancel && (
        <button type="button" class="minimal" disabled={busy} onClick={cancel}>
          Cancel
        </button>
      )}
    </form>
  );
}
