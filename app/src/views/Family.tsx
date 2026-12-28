import { useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { addDays, fmt, isDay, weekStart, type Day } from '../domain/dates.ts';
import { colors, newId, palette, put, without, type Chore, type Member } from '../domain/model.ts';
import {
  currentOrNext,
  due,
  eventsOn,
  forMember,
  removeMember,
  toggleChore,
} from '../domain/planner.ts';
import { Button, Check, Choice, Confirm, Empty, FormActions, Header, Modal, TextField } from '../ui.tsx';
import { DayField } from './Pickers.tsx';
import { Admin } from './Admin.tsx';
import { Icon } from '../icons.tsx';
import { EventDetails, eventTime } from './Events.tsx';

const choreChoices = [
  { value: 'once', name: 'Once' },
  { value: 'wholeWeek', name: 'Whole week' },
  { value: 'daily', name: 'Every day' },
  { value: 'weekdays', name: 'Every weekday' },
  { value: 'weekly', name: 'Every week' },
] as const;

function weekRange(start: Day) {
  return fmt(start, 'shortYear') + ' – ' + fmt(addDays(start, 6), 'shortYear');
}

export function ChoreLine({ chore, home = false }: { chore: Chore; home?: boolean }) {
  const { data, today, busy, change, open } = useApp();
  const person = data.members.find((p) => p.id === chore.personId)!;
  return (
    <div class="task-line">
      <Check
        checked={chore.doneOn === today}
        disabled={busy}
        onChange={() => change((d) => toggleChore(d, chore.id, today))}
      >
        <span>{chore.title}</span>
        {home && <small>{person.name}</small>}
      </Check>
      {!home && (
        <Button
          label={'Edit ' + chore.title}
          icon="edit"
          kind="text"
          onClick={() => open(<ChoreEditor chore={chore} />)}
        />
      )}
    </div>
  );
}

function ChoreEditor({ chore, memberId }: { chore?: Chore; memberId?: string }) {
  const { data, today, change, close, open, setError } = useApp();
  const [draft, set] = useState<Chore>(
    () =>
      chore ?? {
        id: newId(),
        title: '',
        personId: memberId ?? data.members[0].id,
        repeat: 'once',
        start: today,
        doneOn: null,
        pinned: true,
      },
  );
  const update = (changes: Partial<Chore>) => set((prev) => ({ ...prev, ...changes }));
  const wholeWeek = draft.repeat === 'wholeWeek';
  const startOfWeek = (day: Day) => (isDay(day) ? weekStart(day, data.preferences.weekStart) : day);
  const thisWeek = startOfWeek(today);
  const nextWeek = addDays(thisWeek, 7);
  const save = async () => {
    if (!draft.title.trim()) return setError('Enter a chore name.');
    if (wholeWeek && (!isDay(draft.start) || !isDay(addDays(draft.start, 6))))
      return setError('Choose a full week inside the calendar range.');
    const newWeek =
      wholeWeek && chore && (chore.start !== draft.start || chore.personId !== draft.personId);
    const saved = newWeek ? { ...draft, doneOn: null } : draft;
    if (await change((d) => put(d.chores, saved), chore ? 'Chore updated' : 'Chore added')) close();
  };
  const remove = () =>
    open(
      <Confirm
        title="Delete chore?"
        onConfirm={async () => {
          if (
            await change((d) => {
              d.chores = without(d.chores, draft.id);
            }, 'Chore deleted')
          )
            close(2);
        }}
      >
        “{chore!.title}” will be removed from Family and Home.
      </Confirm>,
    );
  return (
    <Modal
      title={chore ? 'Edit chore' : 'New chore'}
      onSave={save}
      footer={
        <FormActions save={chore ? 'Save changes' : 'Add chore'} onDelete={chore ? remove : undefined} />
      }
    >
      <TextField
        label="Chore"
        placeholder="What needs doing?"
        required
        maxLength={90}
        value={draft.title}
        onValue={(title) => update({ title })}
      />
      <Choice
        label="Assigned to"
        choices={data.members.map((p) => ({ value: p.id, name: p.name }))}
        value={draft.personId}
        onValue={(personId) => update({ personId })}
      />
      <div class="field-row">
        <DayField
          label={wholeWeek ? 'Week of' : draft.repeat === 'once' ? 'Due date' : 'Starts on'}
          value={draft.start}
          onValue={(start) => update({ start: wholeWeek ? startOfWeek(start) : start })}
        />
        <Choice<Chore['repeat']>
          label="Repeat"
          value={draft.repeat}
          choices={[...choreChoices]}
          onValue={(repeat) =>
            update({ repeat, start: repeat === 'wholeWeek' ? startOfWeek(draft.start) : draft.start })
          }
        />
      </div>
      {wholeWeek && (
        <div class="chore-week">
          <div class="field-row">
            <button
              type="button"
              class="btn quiet"
              aria-pressed={draft.start === thisWeek}
              onClick={() => update({ start: thisWeek })}
            >
              This week
            </button>
            <button
              type="button"
              class="btn quiet"
              aria-pressed={draft.start === nextWeek}
              onClick={() => update({ start: nextWeek })}
            >
              Next week
            </button>
          </div>
          {isDay(draft.start) && <strong role="status">{weekRange(draft.start)}</strong>}
          <small>Check it off each day for this week only.</small>
        </div>
      )}
      <Check checked={draft.pinned} onChange={(pinned) => update({ pinned })}>
        Pin to Home when due
      </Check>
      {chore?.doneOn && draft.repeat === 'once' && (
        <Check
          checked={!!draft.doneOn}
          onChange={(done) => update({ doneOn: done ? chore.doneOn : null })}
        >
          Completed {fmt(chore.doneOn, 'shortYear')}
        </Check>
      )}
    </Modal>
  );
}

function AllChores() {
  const { data, today, open } = useApp();
  return (
    <Modal wide title="All chores" subtitle="Includes upcoming and completed chores">
      {data.members.map((person) => (
        <section class="all-chores" key={person.id}>
          <h3>{person.name}</h3>
          {data.chores
            .filter((c) => c.personId === person.id)
            .map((c) => {
              const done = c.doneOn && (c.doneOn === today || c.repeat === 'once');
              const rule = choreChoices.find((choice) => choice.value === c.repeat)!.name;
              const when =
                c.repeat === 'wholeWeek'
                  ? weekRange(c.start) +
                    (today > addDays(c.start, 6)
                      ? ' · Ended'
                      : done
                        ? ' · Done today'
                        : today < c.start
                          ? ' · Upcoming'
                          : ' · Due today')
                  : done
                    ? 'Done ' + fmt(c.doneOn!, 'short')
                    : due(c, today)
                      ? 'Due today'
                      : c.start > today
                        ? fmt(c.start, 'shortYear')
                        : c.repeat === 'weekly'
                          ? fmt(c.start, 'weekday')
                          : 'Weekdays';
              return (
                <button
                  class="option-row"
                  type="button"
                  key={c.id}
                  onClick={() => open(<ChoreEditor chore={c} />)}
                >
                  <span>
                    {c.title}
                    <small>
                      {rule} · {when}
                      {c.pinned ? ' · Pinned' : ''}
                    </small>
                  </span>
                  <Icon name="edit" />
                </button>
              );
            })}
          <Button icon="plus" kind="text" onClick={() => open(<ChoreEditor memberId={person.id} />)}>
            Add chore
          </Button>
        </section>
      ))}
    </Modal>
  );
}

function shortName(name: string) {
  return Array.from(name.trim()).slice(0, 2).join('').toUpperCase();
}

// Use whichever of black and white has greater contrast against the actual swatch.
function badgeStyle(color: Member['color']) {
  const background = palette[color];
  const [r, g, b] = [1, 3, 5].map((offset) => {
    const value = parseInt(background.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return { background, color: (luminance + 0.05) ** 2 > 0.0525 ? '#000' : '#fff' };
}

export function MemberEditor({ person }: { person?: Member }) {
  const { data, open, close, change, setError, workspace } = useApp();
  const [name, setName] = useState(person?.name ?? '');
  const [otherNames, setOtherNames] = useState(person?.aliases?.join(', ') ?? '');
  const [color, setColor] = useState(
    person?.color ?? colors.find((c) => !data.members.some((m) => m.color === c)) ?? colors[0],
  );
  const usedBy = (tone: Member['color']) =>
    data.members
      .filter((member) => member.id !== person?.id && member.color === tone)
      .map((member) => member.name);
  const others = usedBy(color);
  const save = async () => {
    if (!name.trim()) return setError('Enter a name.');
    const aliases = [
      ...new Set(
        otherNames
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ];
    if (aliases.length > 8 || aliases.some((alias) => alias.length > 32))
      return setError('Use up to eight other names, each at most 32 characters.');
    if (
      data.members.some((p) => p.id !== person?.id && p.name.toLowerCase() === name.trim().toLowerCase())
    ) {
      return setError('That name is already in use.');
    }
    if (
      await change(
        (d) =>
          put(d.members, {
            id: person?.id ?? newId(),
            name: name.trim(),
            color,
            ...(aliases.length ? { aliases } : {}),
          }),
        person ? 'Member updated' : 'Member added',
      )
    )
      close();
  };
  return (
    <Modal
      title={person ? 'Edit family member' : 'Add family member'}
      onSave={save}
      footer={
        <FormActions
          save={person ? 'Save changes' : 'Add member'}
          onDelete={
            person && data.members.length > 1 ? () => open(<Reassign person={person} />) : undefined
          }
        />
      }
    >
      <TextField label="Name" required value={name} maxLength={32} onValue={setName} />
      {workspace === 'family' && (
        <div>
          <TextField
            label="Other names (optional)"
            value={otherNames}
            onValue={setOtherNames}
            maxLength={270}
            placeholder="Mom, Mama"
          />
          <small>Names to recognize in Google event titles. Separate them with commas.</small>
        </div>
      )}
      <div class="color-picker">
        <div class="color-heading">
          <strong>Calendar color</strong>
          <span>{color}</span>
        </div>
        <div role="group" aria-label="Calendar color" class="swatches">
          {colors.map((tone) => {
            const names = usedBy(tone);
            const description = names.length
              ? 'Also used by ' + names.join(', ')
              : tone === 'Teal'
                ? 'Shared event color'
                : undefined;
            return (
              <button
                type="button"
                key={tone}
                title={description ? tone + ' · ' + description : tone}
                aria-label={names.length && tone !== color ? tone + ' · ' + shortName(names[0]) : tone}
                aria-description={description}
                aria-pressed={tone === color}
                onClick={() => setColor(tone)}
              >
                <span style={badgeStyle(tone)} aria-hidden="true">
                  {tone === color ? (
                    <b>
                      <Icon name="check" />
                    </b>
                  ) : (
                    names.length > 0 && <b>{shortName(names[0])}</b>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <small role="status">
          {others.length
            ? 'Also used by ' + others.join(', ')
            : color === 'Teal'
              ? 'Teal is also used for shared events.'
              : 'The first two letters of a name mark a color in use.'}
        </small>
      </div>
    </Modal>
  );
}

function Reassign({ person }: { person: Member }) {
  const { data, close, change, google, task, notify, setError, phones } = useApp();
  const hasAddress = google.accounts.some((a) => a.recipients?.[person.id]);
  const connected =
    hasAddress ||
    google.sources.some(
      (s) =>
        s.memberIds.includes(person.id) ||
        Object.values(s.labels ?? {}).some((ids) => ids.includes(person.id)),
    );
  const choices = data.members
    .filter((p) => p.id !== person.id)
    .map((p) => ({ value: p.id, name: p.name }));
  const [recipient, setRecipient] = useState(choices[0].value);
  return (
    <Confirm
      title={'Remove ' + person.name + '?'}
      action="Remove member"
      onConfirm={async () => {
        if (!(await change((d) => removeMember(d, person.id, recipient)))) return;
        const transferred =
          !connected ||
          (await task(async () => {
            await google.run({ action: 'reassign', key: person.id, personId: recipient });
          }));
        close(2);
        if (transferred) notify('Member removed');
        else
          setError(
            'Member removed, but the calendar labels could not be transferred. Check calendar defaults and individual event labels.',
          );
      }}
    >
      {phones.devices.some((device) => device.member === person.id) && (
        <p>Their paired devices will lose access and discard unsent changes on reconnect.</p>
      )}
      {hasAddress && (
        <p>
          Removing this person forgets their email here. To remove their Google calendar access, use
          Phone sharing first.
        </p>
      )}
      <Choice
        label="Show their events and chores under"
        value={recipient}
        choices={choices}
        onValue={setRecipient}
      />
      {!!google.sources.length && (
        <p>
          Calendar defaults and manual labels transfer to the chosen person. Titles will be matched again
          using the remaining family names. Google calendars and guests stay unchanged.
        </p>
      )}
    </Confirm>
  );
}

export function People() {
  const { data, open } = useApp();
  return (
    <Modal
      title="Family members"
      footer={
        <Button
          icon="plus"
          kind="primary"
          onClick={() => open(<MemberEditor />)}
          disabled={data.members.length >= 12}
        >
          Add member
        </Button>
      }
    >
      <div>
        {data.members.map((p) => (
          <button
            type="button"
            class="option-row"
            key={p.id}
            onClick={() => open(<MemberEditor person={p} />)}
          >
            <span class="avatar" aria-hidden="true" style={badgeStyle(p.color)}>
              {shortName(p.name)}
            </span>
            <span>{p.name}</span>
            <Icon name="edit" />
          </button>
        ))}
      </div>
    </Modal>
  );
}

function FamilyCard({ person }: { person: Member }) {
  const { schedule: data, today, open, time, go } = useApp();
  const chores = data.chores.filter((c) => c.personId === person.id && due(c, today));
  const done = chores.filter((c) => c.doneOn === today).length;
  const appointments = eventsOn(data, today).filter((e) => forMember(e, person.id));
  const event =
    currentOrNext(appointments, time, today) ?? appointments.find((e) => !e.time) ?? appointments.at(-1);
  return (
    <section class="panel person" aria-label={person.name} style={{ '--member': palette[person.color] }}>
      <button
        class="portrait"
        type="button"
        onClick={() =>
          open(
            <Admin>
              <MemberEditor person={person} />
            </Admin>,
          )
        }
        title={'Edit member ' + person.name}
        aria-description="Edit family member"
      >
        <span class="avatar" aria-hidden="true" style={badgeStyle(person.color)}>
          {shortName(person.name)}
        </span>
        <span>
          <h2 class="cut">{person.name}</h2>
          <small>{chores.length ? done + ' of ' + chores.length + ' done' : 'No chores due'}</small>
        </span>
      </button>
      <progress aria-label={person.name + ' completed chores'} value={done} max={chores.length || 1} />
      {chores.length ? (
        <div class="scroll person-chores">
          {chores.map((chore) => (
            <ChoreLine key={chore.id} chore={chore} />
          ))}
        </div>
      ) : (
        <Empty
          icon="Lists"
          action={
            <Button kind="text" icon="plus" onClick={() => open(<ChoreEditor memberId={person.id} />)}>
              Add chore
            </Button>
          }
        >
          All clear for today
        </Empty>
      )}
      <button
        type="button"
        class="note"
        onClick={() =>
          event
            ? open(<EventDetails event={event} day={today} />)
            : go('Calendar', { day: today, mode: 'Agenda' })
        }
      >
        <strong>{event ? eventTime(event, data.preferences.use24h, today) : 'Today'}</strong>
        <span class="cut">{event?.title ?? 'No personal events'}</span>
      </button>
    </section>
  );
}

export function Family() {
  const { data, today, open } = useApp();
  const cards = useRef<HTMLElement>(null);
  const move = (direction: number) => {
    const grid = cards.current!;
    grid.scrollBy({
      left: direction * (grid.children[0].clientWidth + parseFloat(getComputedStyle(grid).columnGap)),
    });
  };
  return (
    <>
      <Header title="Family" subtitle={<span>{fmt(today)} · Daily chores</span>}>
        {data.members.length > 3 && (
          <div class="stepper">
            <Button label="Previous member" icon="back" onClick={() => move(-1)} />
            <Button label="Next member" icon="next" onClick={() => move(1)} />
          </div>
        )}
        <Button
          icon="Family"
          label="Family members"
          onClick={() =>
            open(
              <Admin>
                <People />
              </Admin>,
            )
          }
        />
        <Button onClick={() => open(<AllChores />)}>All chores</Button>
        <Button kind="primary" icon="plus" onClick={() => open(<ChoreEditor />)}>
          Chore
        </Button>
      </Header>
      <main class="family-grid" ref={cards} style={{ '--members': Math.min(3, data.members.length) }}>
        {data.members.map((person) => (
          <FamilyCard key={person.id} person={person} />
        ))}
      </main>
    </>
  );
}
