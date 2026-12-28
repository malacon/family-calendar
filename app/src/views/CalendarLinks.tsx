import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import type { Source } from '../domain/google-calendar.ts';
import { displayLabel } from '../domain/event-people.ts';
import { Button, Confirm, FormActions, Modal, TextField } from '../ui.tsx';
import { lastSync } from './Google.tsx';
import { PeoplePicker } from './PeoplePicker.tsx';

// Calendars shown from a private iCalendar address. No account is involved, so
// this works before anybody signs in to Google.
export function CalendarLinks() {
  const { google, data, busy, task, open } = useApp();
  return (
    <Modal title="Calendar links" subtitle="Show a calendar without signing in to an account.">
      {google.problem && <p role="alert">{google.problem}</p>}
      {google.links.length > 0 && (
        <div class="google-refresh">
          <small>
            Refreshes every 10 minutes. The calendar service can take several hours to pass on a change.
          </small>
          <Button
            kind="quiet"
            icon="repeat"
            disabled={busy || google.refreshing}
            onClick={() =>
              task(async () => {
                await google.run({ action: 'refresh' });
              })
            }
          >
            {google.refreshing ? 'Refreshing…' : 'Refresh now'}
          </Button>
        </div>
      )}
      <section>
        {google.links.map((source) => (
          <div key={source.key} class="option-row calendar-source">
            <span>
              {source.name}
              <small>{displayLabel(data.members, source.memberIds)} · View only</small>
              <small class={source.issue ? 'sync-message' : ''}>{lastSync(source)}</small>
              {source.issue && <small class="sync-message">{source.issue}</small>}
            </span>
            <Button
              kind="quiet"
              label={'Manage ' + source.name}
              disabled={busy || google.refreshing}
              onClick={() => open(<LinkOptions source={source} />)}
            >
              Manage
            </Button>
          </div>
        ))}
      </section>
      <div class="profile-box google-box">
        <p>
          Google, iCloud and Outlook can each give a calendar a private iCal link. Anyone who has the
          link can read that calendar, so keep it to yourself.
        </p>
        <Button
          kind="primary"
          icon="plus"
          disabled={busy || google.refreshing}
          onClick={() => open(<AddLink />)}
        >
          Add a calendar link
        </Button>
        <small>
          It’s easier to paste a link on a phone. Pair one in Phone companion, then use its household
          setup.
        </small>
      </div>
    </Modal>
  );
}

export function LinkHelp() {
  return (
    <ul>
      <li>
        <strong>Google</strong>: on a computer, open the calendar’s settings and copy “Secret address in
        iCal format”.
      </li>
      <li>
        <strong>iCloud</strong>: share the calendar as a Public Calendar, then copy its link.
      </li>
      <li>
        <strong>Outlook</strong>: in Settings, open Shared calendars, publish the calendar and copy the
        ICS link.
      </li>
    </ul>
  );
}

function AddLink() {
  const { google, task, close, busy } = useApp();
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const save = () =>
    task(async () => {
      await google.run({ action: 'addLink', content: link, name, memberIds });
      close();
    });
  return (
    <Modal
      title="Add a calendar link"
      subtitle="View only"
      onSave={save}
      footer={<FormActions save={busy ? 'Checking…' : 'Show calendar'} disabled={!link.trim()} />}
    >
      <TextField
        label="Private iCal link"
        value={link}
        required
        inputMode="url"
        autoComplete="off"
        spellcheck={false}
        maxLength={2000}
        placeholder="https://"
        onValue={setLink}
      />
      <LinkHelp />
      <TextField
        label="Calendar name"
        value={name}
        maxLength={80}
        placeholder="Use the calendar’s own name"
        onValue={setName}
      />
      <PeoplePicker
        label="Show events for"
        value={memberIds}
        onChange={(ids) => setMemberIds(ids ?? [])}
      />
      <small>
        Windows protects the link and an offline copy of the events on this PC. Neither goes into
        household backups.
      </small>
    </Modal>
  );
}

function LinkOptions({ source }: { source: Source }) {
  const { google, task, close, open, data, busy } = useApp();
  const [name, setName] = useState(source.name);
  const [memberIds, setMemberIds] = useState(() =>
    source.memberIds.filter((id) => data.members.some((m) => m.id === id)),
  );
  const save = () =>
    task(async () => {
      await google.run({ action: 'show', key: source.key, editable: false, memberIds, name });
      close();
    });
  const remove = () =>
    open(
      <Confirm
        title="Remove this calendar link?"
        action="Remove from display"
        onConfirm={() =>
          void task(async () => {
            await google.run({ action: 'hide', key: source.key });
            close(2);
          })
        }
      >
        This removes the link and the offline copy of {source.name} from this PC. The original calendar
        stays as it is. To show it again, you’ll need its link.
      </Confirm>,
    );
  return (
    <Modal
      title={source.name}
      subtitle="Calendar link · View only"
      onSave={save}
      footer={<FormActions save="Save settings" />}
    >
      <TextField label="Calendar name" value={name} required maxLength={80} onValue={setName} />
      <PeoplePicker
        label="Show events for"
        value={memberIds}
        onChange={(ids) => setMemberIds(ids ?? [])}
      />
      <small>Names in the event title take priority. To change a match, open the event.</small>
      <Button kind="quiet" disabled={busy} onClick={remove}>
        Remove link
      </Button>
    </Modal>
  );
}
