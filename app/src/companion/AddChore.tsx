import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../icons.tsx';
import { addDays, fmt, isDay, MAX_DAY, MIN_DAY, weekStart } from '../domain/dates.ts';
import { choreChoices, newId } from '../domain/model.ts';
import { exchange } from './client.ts';
import type { ChoreOptions, PhoneRequest, SharedView } from './protocol.ts';

type Draft = Omit<Extract<PhoneRequest, { action: 'addChore' }>, 'action' | 'token'>;

export function AddChore({
  token,
  live,
  busy,
  snapshot,
  children,
  save,
}: {
  token: string;
  live: boolean;
  busy: boolean;
  snapshot?: SharedView;
  children: ComponentChildren;
  save: (draft: Draft) => Promise<'ready' | 'changed' | 'unconfirmed' | undefined>;
}) {
  const [draft, setDraft] = useState<Draft>();
  const [options, setOptions] = useState<ChoreOptions>();
  const [selection, select] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [working, setWorking] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [message, setMessage] = useState('');

  const requested = draft?.personId ?? selection;
  // Refresh with each live My day response. Never put another person's list
  // into the cached trip or replace the paired member's offline checkmarks.
  useEffect(() => {
    if (!snapshot || !live) {
      setOptions(undefined);
      setFailed(false);
      if (!live) select(undefined);
      return;
    }
    let stale = false;
    exchange({ action: 'choreOptions', token, personId: requested || undefined })
      .catch(() => null)
      .then((result) => {
        if (stale) return;
        if (result?.status !== 'choreOptions') {
          setFailed(true);
          setOptions(undefined);
          return;
        }
        setFailed(false);
        setOptions(result);
        if (requested && !result.members.some((m) => m.id === requested)) {
          select(undefined);
          if (draft && !unconfirmed) {
            setDraft((old) => old && { ...old, personId: '' });
            setMessage('That person is no longer in the household. Choose someone else.');
          }
        }
      });
    return () => {
      stale = true;
    };
  }, [snapshot, live, token, requested, unconfirmed, !!draft]);

  const personId = requested ?? options?.member;
  const other = options?.other?.personId === personId ? options?.other : undefined;
  const own = personId === options?.member;
  function start() {
    if (!options || !personId) return;
    setMessage('');
    setDraft({
      id: newId(),
      title: '',
      personId,
      start: options.today,
      repeat: 'once',
      pinned: true,
    });
  }
  function close() {
    setDraft(undefined);
    setUnconfirmed(false);
    setMessage('');
  }
  async function submit(chore: Draft) {
    const person = options?.members.find((p) => p.id === chore.personId);
    if (!person && !unconfirmed) return;
    setWorking(true);
    const result = await save(chore);
    setWorking(false);
    if (result === 'ready') {
      close();
      select(chore.personId);
      setMessage(person ? 'Chore added for ' + person.name + '.' : 'Chore added.');
    } else if (result === 'changed') {
      select(undefined);
      setDraft({ ...chore, personId: '' });
      setUnconfirmed(false);
      setMessage('That person is no longer in the household. Choose someone else.');
    } else if (result === 'unconfirmed') {
      setUnconfirmed(true);
      setMessage('Couldn’t confirm the save. Retry when connected to the display.');
    }
  }
  const wholeWeek = draft?.repeat === 'wholeWeek';
  const locked = working || unconfirmed || !options;
  function schedule(day: string, repeat: Draft['repeat']) {
    const start =
      repeat === 'wholeWeek' && isDay(day) && options ? weekStart(day, options.weekStart) : day;
    if (draft) setDraft({ ...draft, start, repeat });
  }
  return (
    <>
      <div class="row chore-heading">
        <h2>Chores</h2>
        {!draft && (
          <button class="minimal" disabled={!live || !options || working} onClick={start}>
            <Icon name="plus" /> Add chore
          </button>
        )}
      </div>
      {live && options && (
        <label class="chore-person">
          {draft ? 'Assigned to' : 'Chores for'}
          <select
            value={personId}
            disabled={locked}
            onChange={(e) => {
              const id = e.currentTarget.value;
              setMessage('');
              if (draft) setDraft({ ...draft, personId: id });
              else select(id);
            }}
          >
            {!personId && <option value="">Choose a person</option>}
            {options.members.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {failed && <p role="alert">Couldn’t load family chores. Retrying…</p>}
      {message && <p aria-live="polite">{message}</p>}
      {snapshot &&
        live &&
        options &&
        personId &&
        !own &&
        (!other ? (
          <p>Loading chores…</p>
        ) : !other.chores.length ? (
          <p>No chores due today.</p>
        ) : (
          <ul class="other-chores" aria-label="Today’s chores">
            {other.chores.map((chore, i) => (
              <li key={i}>
                <span>{chore.title}</span>
                <strong class={chore.done ? 'done' : ''}>{chore.done ? 'Done' : 'To do'}</strong>
              </li>
            ))}
          </ul>
        ))}
      {draft && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(draft);
          }}
        >
          <label>
            Chore
            <input
              required
              maxLength={90}
              placeholder="What needs doing?"
              value={draft.title}
              disabled={locked}
              onInput={(e) => setDraft({ ...draft, title: e.currentTarget.value })}
            />
          </label>
          <label>
            Repeat
            <select
              value={draft.repeat}
              disabled={locked}
              onChange={(e) => schedule(draft.start, e.currentTarget.value as Draft['repeat'])}
            >
              {choreChoices.map(({ value, name }) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {wholeWeek ? 'Week of' : draft.repeat === 'once' ? 'Due date' : 'Starts on'}
            <input
              type="date"
              required
              min={MIN_DAY}
              max={wholeWeek ? addDays(MAX_DAY, -6) : MAX_DAY}
              disabled={locked}
              value={draft.start}
              onChange={(e) => schedule(e.currentTarget.value, draft.repeat)}
            />
          </label>
          {wholeWeek && isDay(draft.start) && (
            <small>
              Every day from {fmt(draft.start, 'shortYear')} through{' '}
              {fmt(addDays(draft.start, 6), 'shortYear')}.
            </small>
          )}
          <label class="row purchase chore-pin">
            <input
              type="checkbox"
              disabled={locked}
              checked={draft.pinned}
              onChange={(e) => setDraft({ ...draft, pinned: e.currentTarget.checked })}
            />
            Pin to Home when due
          </label>
          <div class="row">
            <button type="button" class="minimal" disabled={working} onClick={close}>
              Cancel
            </button>
            <button
              disabled={!live || !options || busy || working || !draft.title.trim() || !draft.personId}
            >
              {unconfirmed ? 'Retry save' : 'Save chore'}
            </button>
          </div>
        </form>
      )}
      {!live && <small>Connect to the display to see family chores or add a chore.</small>}
      {(!live || !requested || own) && children}
    </>
  );
}
