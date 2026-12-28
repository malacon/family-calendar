import { useEffect, useState } from 'preact/hooks';
import { host } from '../host.ts';
import { PhoneColorButton } from './PhoneColors.tsx';
import type { Connections } from '../google.ts';
import type { Account, Source } from '../domain/google-calendar.ts';
import { useApp } from '../context.ts';
import { colors, palette, type Member } from '../domain/model.ts';
import { Button, Check, Choice, Confirm, FormActions, Modal, TextField } from '../ui.tsx';

export function FamilyCalendars() {
  const { google, data, open, busy } = useApp();
  const [session] = useState(() => crypto.randomUUID());
  useEffect(
    () => () => {
      void host('google', { google: { action: 'endCalendarSetup', session } }).catch(() => {});
    },
    [session],
  );
  return (
    <Modal
      title="Family calendars"
      subtitle="Choose where new appointments go. Everyone here can see these calendars."
    >
      {[undefined, ...data.members].map((member) => {
        const name = member?.name ?? 'Everyone';
        const source = google.sources.find((s) => s.familyDefault && s.memberIds[0] === member?.id);
        return (
          <div key={member?.id ?? ''} class="option-row calendar-source">
            <span>
              <i class="family-dot" style={{ background: palette[member?.color ?? 'Teal'] }} />
              {name}
              <small>
                {source
                  ? source.name +
                    ' · ' +
                    (source.issue ? 'Check sync' : source.allowEdits ? 'Can edit' : 'View only')
                  : member
                    ? 'Personal calendar'
                    : 'Shared calendar'}
              </small>
            </span>
            <Button
              kind="quiet"
              disabled={busy || google.refreshing}
              label={(source ? 'Change ' : 'Set up ') + name}
              onClick={() =>
                open(<ChooseCalendar member={member} current={source?.key} session={session} />)
              }
            >
              {source ? 'Change' : 'Set up'}
            </Button>
          </div>
        );
      })}
      <small>
        Home uses the shared calendar. Select a person in Calendar to add to theirs. Change names and
        colors in Family → Family members.
      </small>
      <section class="profile-box google-box">
        <h3>On family phones</h3>
        <Button kind="quiet" disabled={busy} onClick={() => open(<CalendarColors />)}>
          Sync calendar colors
        </Button>
        <small>
          Choose who can see or edit each calendar in Google Calendar. Only separate calendars you manage
          through a display sign-in are available here.
        </small>
        <Button
          kind="primary"
          disabled={busy || !google.accounts.some(canShare)}
          onClick={() => open(<PhoneSharing session={session} />)}
        >
          Phone sharing
        </Button>
        {!google.accounts.some(canShare) && (
          <small>
            Set up a new calendar above, or manage sharing for an existing primary calendar in Google
            Calendar.
          </small>
        )}
      </section>
    </Modal>
  );
}

export function CalendarColors() {
  const { google, busy, task, notify } = useApp();
  const [email, setEmail] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const grants = google.colorAccounts ?? [];
  const accounts = [...new Set([...google.accounts.map((a) => a.name), ...grants.map((a) => a.name)])];
  const sources = google.colorSources;
  const disabled = busy || google.refreshing;
  const enable = (address: string) =>
    task(async () => {
      setSigningIn(true);
      try {
        await google.run({ action: 'connectColors', email: address.trim(), colors: google.colors });
        setEmail('');
      } finally {
        setSigningIn(false);
      }
    });
  return (
    <Modal title="Sync calendar colors" subtitle="Use this display’s colors in Google Calendar.">
      <p>
        Choose Use phone to scan a QR code, or sign in here. Google asks to manage the calendar list for
        each account. This feature only sets colors for matching calendars already on that list.
      </p>
      <small>
        Saved color changes sync automatically. Refresh checks again every 10 minutes and replaces custom
        calendar colors. Phone apps and individual event colors may look different.
      </small>
      {sources.length ? (
        <details class="profile-box color-preview">
          <summary>
            Preview {sources.length} calendar{sources.length === 1 ? '' : 's'}
          </summary>
          {sources.map((c) => (
            <div class="option-row" key={c.key}>
              <span>
                <i class="family-dot" style={{ background: google.colors[c.key] }} />
                {c.name}
              </span>
              <small>{colors.find((tone) => palette[tone] === google.colors[c.key])}</small>
            </div>
          ))}
          <small>
            Includes family calendars and primary calendars assigned to one person. Change colors in
            Family → Family members.
          </small>
        </details>
      ) : (
        <p>Choose a family calendar or assign a primary calendar to one person first.</p>
      )}
      {accounts.map((name) => {
        const grant = grants.find((a) => a.name === name);
        const missing = sources.filter((c) => grant?.matched?.[c.key] !== google.colors[c.key]);
        return (
          <section class="profile-box google-box color-account" key={name}>
            <strong>{name}</strong>
            {grant ? (
              <>
                <small role="status">
                  {sources.length - missing.length} of {sources.length} synced
                  {grant.lastSync && ' · Checked ' + new Date(grant.lastSync).toLocaleString()}
                </small>
                {grant.issue && <small role="alert">{grant.issue}</small>}
                {missing.length > 0 && !grant.reconnect && !grant.issue && (
                  <small>
                    Unsynced calendars include {missing.map((c) => c.name).join(', ')}. Check for
                    unaccepted invitations or missing access.
                  </small>
                )}
              </>
            ) : (
              <small>Off · Sign in to match colors</small>
            )}
            {(!grant || grant.reconnect) && (
              <PhoneColorButton email={name} disabled={disabled || !sources.length} />
            )}
            {(!grant || grant.reconnect) && (
              <Button
                kind="primary"
                label={(grant ? 'Reconnect colors for ' : 'Enable colors for ') + name}
                disabled={disabled || !sources.length}
                onClick={() => void enable(name)}
              >
                {grant ? 'Reconnect colors' : 'Enable colors'}
              </Button>
            )}
            {grant && (
              <Button
                kind="quiet"
                disabled={disabled}
                label={'Stop syncing ' + name}
                onClick={() =>
                  void task(async () => {
                    await google.run({ action: 'stopColors', key: grant.key });
                    notify('Sync stopped. Google keeps the last colors.');
                  })
                }
              >
                Stop syncing
              </Button>
            )}
          </section>
        );
      })}
      {grants.some((a) => !a.reconnect) && (
        <Button
          kind="primary"
          icon="repeat"
          disabled={disabled || !sources.length}
          onClick={() =>
            void task(async () => {
              await google.run({ action: 'syncColors', colors: google.colors });
              notify('Checked calendar colors');
            })
          }
        >
          Sync now
        </Button>
      )}
      <section class="profile-box google-box">
        <strong>Another phone account</strong>
        <small>Sign in here to sync colors without showing this person’s events on the wall.</small>
        <TextField label="Google email on phone" value={email} onValue={setEmail} maxLength={254} />
        <PhoneColorButton
          email={email.trim()}
          disabled={disabled || !sources.length || !email.includes('@')}
        />
        <Button
          kind="quiet"
          disabled={disabled || !sources.length || !email.trim().includes('@')}
          onClick={() => void enable(email)}
        >
          Sign in for colors
        </Button>
      </section>
      {signingIn && (
        <Button kind="quiet" onClick={() => void host('cancelGoogle')}>
          Cancel sign-in
        </Button>
      )}
    </Modal>
  );
}

function shareable(source: Source) {
  return (
    source.selected &&
    source.familyDefault &&
    !source.primary &&
    source.role === 'owner' &&
    !source.issue
  );
}
function canShare(account: Account) {
  return !account.fromPhone && !account.issue && account.calendars.some(shareable);
}
type Rules = NonNullable<Connections['calendarAccess']>;
const permissions = [
  { value: 'none', name: 'No direct access' },
  { value: 'reader', name: 'View only' },
  { value: 'writer', name: 'Can edit' },
];

function PhoneSharing({ session }: { session: string }) {
  const { data, google, busy, task, open, close, notify } = useApp();
  const owners = google.accounts.filter(canShare);
  const [key, setKey] = useState(() => owners[0]?.key);
  const owner = owners.find((a) => a.key === key);
  const [personId, setPerson] = useState(data.members[0].id);
  const member = data.members.find((m) => m.id === personId);
  const remembered = owner?.recipients?.[personId];
  const [email, setEmail] = useState<string>();
  const address = email ?? remembered ?? '';
  const [rules, setRules] = useState<Rules>([]);
  const reset = () => {
    setRules([]);
    setEmail(undefined);
  };
  const check = () =>
    task(async () => {
      setRules([]);
      const result = await google.run({
        action: 'calendarAccess',
        key,
        session,
        personId,
        email: address.trim(),
      });
      setRules(result.calendarAccess ?? []);
      setEmail(undefined);
    });
  const change = (source: Source, rule: Rules[number], role: string) => {
    const remove = role === 'none';
    open(
      <Confirm
        title={remove ? 'Remove direct access?' : 'Share this calendar?'}
        action={remove ? 'Remove access' : 'Confirm sharing'}
        destructive={remove}
        onConfirm={() =>
          void task(async () => {
            const result = await google.run({
              action: 'calendarAccess',
              key,
              session,
              personId,
              email: address,
              sourceKey: source.key,
              role,
              version: rule.version,
            });
            setRules(rules.map((r) => (r.key === source.key ? result.calendarAccess![0] : r)));
            close();
            notify(remove ? 'Direct access removed' : 'Sharing updated in Google Calendar');
          })
        }
      >
        <p>
          <strong>
            {member?.name} · {address}
          </strong>
        </p>
        <p>
          {source.name} · {permissions.find((p) => p.value === role)?.name}
        </p>
        {remove ? (
          <p>Access through groups or other sharing may remain.</p>
        ) : (
          <>
            <p>
              Google can send an invitation. This applies to all past and future events on this calendar.
            </p>
            {role === 'writer' && <p>Editors can see private details, change events and delete them.</p>}
          </>
        )}
      </Confirm>,
    );
  };
  return (
    <Modal title="Phone sharing" subtitle="Google Calendar · Direct access">
      <fieldset style={{ display: 'contents' }} disabled={busy}>
        <Choice
          label="Calendar owner"
          value={key}
          choices={owners.map((a) => ({ value: a.key, name: a.name }))}
          onValue={(id) => {
            setKey(id);
            reset();
          }}
        />
        <Choice
          label="Family member"
          value={personId}
          choices={data.members.map((m) => ({ value: m.id, name: m.name }))}
          onValue={(id) => {
            setPerson(id);
            reset();
          }}
        />
        <TextField
          type="email"
          label="Google email"
          autoComplete="off"
          maxLength={254}
          value={address}
          onValue={(value) => {
            setEmail(value);
            setRules([]);
          }}
        />
        <small>
          Checking saves this address on this display for {member?.name}. Changing it or forgetting it
          leaves existing Google permissions in place.
        </small>
        <div>
          <Button
            kind="primary"
            disabled={!owner || !address.trim() || google.refreshing}
            onClick={check}
          >
            Check access
          </Button>
          {remembered && (
            <Button
              kind="text"
              onClick={() =>
                task(async () => {
                  await google.run({ action: 'forgetRecipient', key, session, personId });
                  reset();
                })
              }
            >
              Forget address
            </Button>
          )}
        </div>
        {owner?.calendars.filter(shareable).map((source) => {
          const rule = rules.find((r) => r.key === source.key);
          if (!rule) return null;
          const label = 'Access to ' + source.name;
          return permissions.some((p) => p.value === rule.role) ? (
            <Choice
              key={source.key}
              label={label}
              value={rule.role}
              choices={permissions}
              onValue={(role) => change(source, rule, role)}
            />
          ) : (
            <p key={source.key}>
              {label} · {rule.role === 'owner' ? 'Manager' : 'Managed at Google'}
            </p>
          );
        })}
      </fieldset>
      {busy && (
        <Button kind="quiet" onClick={() => void host('cancelGoogle')}>
          Cancel sign-in
        </Button>
      )}
      <small>
        Accept the invitation in email, then enable the calendar on the phone. Access through groups or
        public sharing is separate. Review those permissions at Google.
      </small>
    </Modal>
  );
}

function ChooseCalendar({
  member,
  current,
  session,
}: {
  member?: Member;
  current?: string;
  session: string;
}) {
  const { google, busy, task, close, data } = useApp();
  const [name, setName] = useState(member?.name ?? data.household);
  const [accountKey, setAccount] = useState(
    () =>
      google.accounts.find((a) => a.calendars.some((s) => s.key === current))?.key ??
      google.accounts[0].key,
  );
  const account = google.accounts.find((a) => a.key === accountKey);
  const [key, choose] = useState(current ?? '');
  const [edit, setEdit] = useState<boolean>();
  const sources =
    account?.calendars.filter((s) => !s.elsewhere && (!s.familyDefault || s.key === current)) ?? [];
  const source = sources.find((s) => s.key === key);
  const create = !key && account && !account.fromPhone;
  const canEdit = !!account?.editAccess && source?.role !== 'reader';
  const editable = canEdit && (edit ?? (source ? source.selected && source.editPreference : true));
  const memberIds = member ? [member.id] : [];
  const save = () =>
    task(async () => {
      if (create) {
        await google.run({
          action: 'createCalendar',
          key: accountKey,
          session,
          editable,
          memberIds,
          name: name.trim(),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
      } else if (source) {
        await google.run({ action: 'show', key, editable, memberIds, familyDefault: true });
      } else return;
      close();
    });
  return (
    <Modal
      title={member?.name ?? 'Everyone'}
      subtitle="Calendar for new events"
      onSave={save}
      footer={
        <FormActions
          save={create ? 'Create calendar' : 'Use calendar'}
          disabled={(!source && !create) || google.refreshing || !!account?.issue}
        />
      }
    >
      <fieldset style={{ display: 'contents' }} disabled={busy}>
        <Choice
          label="Google account"
          value={accountKey}
          choices={google.accounts.map((a) => ({ value: a.key, name: a.name }))}
          onValue={(id) => {
            setAccount(id);
            choose('');
            setEdit(undefined);
          }}
        />
        <Choice
          label="Calendar"
          value={key}
          choices={[
            { value: '', name: account?.fromPhone ? 'Choose a calendar' : 'Create a new calendar' },
            ...sources.map((s) => ({ value: s.key, name: s.name })),
          ]}
          onValue={(id) => {
            choose(id);
            setEdit(undefined);
          }}
        />
        {create && (
          <>
            <TextField label="Calendar name" value={name} onValue={setName} required maxLength={80} />
            <small>
              Sign in as {account.name} to create a separate Google calendar. Everyone here can see it.
              Share it with phones separately.
            </small>
          </>
        )}
        {account?.issue && <p role="alert">{account.issue}</p>}
        {source && (
          <small>
            Everyone at the display can see this calendar. Events default to {member?.name ?? 'Everyone'}{' '}
            unless a title or label says otherwise.
          </small>
        )}
        {canEdit ? (
          <Check checked={editable} onChange={setEdit}>
            Allow edits on this display
          </Check>
        ) : (
          <p>View only. To save new appointments here, choose an editable calendar.</p>
        )}
      </fieldset>
      {busy && create && (
        <Button kind="quiet" onClick={() => void host('cancelGoogle')}>
          Cancel sign-in
        </Button>
      )}
      {current && (
        <small>
          Switching keeps the previous calendar on display. To hide it, use Manage in Google calendars.
          Sharing stays unchanged.
        </small>
      )}
    </Modal>
  );
}
