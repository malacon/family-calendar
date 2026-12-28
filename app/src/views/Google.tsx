import { useState } from 'preact/hooks';
import { host } from '../host.ts';
import { useApp, type ActiveApp } from '../context.ts';
import { Admin } from './Admin.tsx';
import type { Account, Source } from '../domain/google-calendar.ts';
import { Button, Check, Confirm, FormActions, Modal } from '../ui.tsx';
import { displayLabel } from '../domain/event-people.ts';
import { CalendarLinks } from './CalendarLinks.tsx';
import { PeoplePicker } from './PeoplePicker.tsx';
import { CalendarColors, FamilyCalendars } from './FamilyCalendars.tsx';
import type { SetupPage } from '../google.ts';

export function GoogleHelp() {
  const { open, busy, google } = useApp();
  return (
    <Button kind="text" disabled={busy} onClick={() => open(<SetupGuide />)}>
      {google.included ? 'Use your own Google project' : 'Google setup'}
    </Button>
  );
}

function SetupGuide() {
  const { google, task, busy } = useApp();
  const link = (key: SetupPage, title: string) => (
    <Button
      kind="plain"
      disabled={busy}
      onClick={() =>
        task(async () => {
          await google.run({ action: 'setupPage', key });
        })
      }
    >
      {title}
    </Button>
  );
  return (
    <Modal
      wide
      title="Google setup"
      subtitle="One setup per PC. These buttons open Google in your browser."
    >
      {google.included && (
        <section class="profile-box google-box">
          <p>
            {google.ownClient
              ? 'This PC signs in with your own Google project.'
              : 'You don’t need these steps. Family Calendar already includes Google sign-in. They’re here if you’d rather use your own Google project.'}
          </p>
          {google.ownClient &&
            (google.accounts.length || google.driveKey || google.colorAccounts?.length ? (
              <small>
                To use the included sign-in, stop color syncing and disconnect calendars and Google Drive
                first.
              </small>
            ) : (
              <Button
                kind="quiet"
                disabled={busy}
                onClick={() =>
                  task(async () => {
                    await google.run({ action: 'useIncluded' });
                  })
                }
              >
                Use the included sign-in
              </Button>
            ))}
        </section>
      )}
      <section class="profile-box google-box">
        <h3>1. Choose a Google Cloud project</h3>
        <p>
          Create a project or select one you manage. Keep the same project selected throughout. Enable
          each API you plan to use.
        </p>
        <div>
          {link('project', 'Create project')} {link('calendar', 'Calendar API')}{' '}
          {link('photos', 'Photos Picker API')}
        </div>
      </section>
      <section class="profile-box google-box">
        <h3>2. Set up sign-in</h3>
        <p>
          Enter an app name and support contact. Choose External for personal accounts. In Audience, add
          the people signing in under Test users. Testing can require sign-in again after seven days.
        </p>
        <div>
          {link('branding', 'App details')} {link('audience', 'Audience')}
        </div>
        <p>In Data access, add the scopes for the features you need.</p>
        <ul>
          <li>Calendar list · calendar.calendarlist.readonly</li>
          <li>Editing · calendar.events</li>
          <li>View-only sign-in · calendar.events.readonly</li>
          <li>Create a family calendar · calendar.app.created</li>
          <li>Phone sharing · calendar.acls</li>
          <li>Phone colors · calendar.calendarlist</li>
          <li>Photo selection · photospicker.mediaitems.readonly</li>
        </ul>
        {link('scopes', 'Data access')}
      </section>
      <section class="profile-box google-box">
        <h3>3. Download the client file</h3>
        <p>
          In Clients, choose Create client, then Desktop app. Download the JSON and keep it private on
          this PC. Close these instructions and tap Choose client file to select it.
        </p>
        <div>
          {link('clients', 'Clients')}{' '}
          {google.configured && !google.accounts.length && !google.colorAccounts?.length && (
            <Button
              disabled={busy}
              kind="quiet"
              onClick={() =>
                task(async () => {
                  await google.run({ action: 'configure' });
                })
              }
            >
              Change client file
            </Button>
          )}
        </div>
        {(!!google.accounts.length || !!google.colorAccounts?.length) && (
          <small>
            Stop color syncing and disconnect calendars before changing the client file. Review
            permissions at Google to revoke this app’s access.
          </small>
        )}
        {link('connections', 'Review Google access')}
      </section>
    </Modal>
  );
}

export function GoogleSetup() {
  const { google, task, busy } = useApp();
  return (
    <div class="profile-box google-box">
      <h3>Set up Google on this PC</h3>
      <p>
        Choose the JSON file for your Google Cloud Desktop app. You’ll sign in separately for each
        account.
      </p>
      <Button
        kind="primary"
        icon="upload"
        disabled={busy}
        onClick={() =>
          task(async () => {
            await google.run({ action: 'configure' });
          })
        }
      >
        Choose client file
      </Button>
      <p>
        <small>
          Windows protects this file’s credentials for your Windows account. They stay out of household
          backups.
        </small>
      </p>
      <GoogleHelp />
    </div>
  );
}

export const linksNeedSync = (google: ActiveApp['google']) => google.links.some((c) => c.issue);
export const needsSync = (google: ActiveApp['google']) =>
  !!google.problem ||
  google.accounts.some((a) => a.issue || a.calendars.some((c) => c.selected && c.issue));

export function CalendarStatus() {
  const { google, workspace, open, page } = useApp();
  const accountsStale = needsSync(google);
  const stale = accountsStale || linksNeedSync(google);
  if (workspace !== 'family' || (page === 'Home' && !stale)) return null;
  const text = stale
    ? 'Check sync'
    : google.refreshing
      ? 'Refreshing…'
      : !google.sources.length
        ? 'Connect Google Calendar'
        : google.accounts.length || !google.links.length
          ? 'Google calendars'
          : 'Calendar links';
  const links = !!google.links.length && !accountsStale && (stale || !google.accounts.length);
  return (
    <button
      type="button"
      aria-label={
        text === 'Google calendars' || text === 'Calendar links'
          ? text
          : (links ? 'Calendar links · ' : 'Google calendars · ') + text
      }
      class={'calendar-status' + (stale ? ' needs-refresh' : '')}
      onClick={() => open(<Admin>{links ? <CalendarLinks /> : <GoogleCalendars />}</Admin>)}
    >
      <i />
      {text}
    </button>
  );
}

export function lastSync(source: Source) {
  if (!source.selected) return '';
  const last = source.lastSync && new Date(source.lastSync);
  const label = last
    ? 'Last refreshed ' +
      last.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'No events downloaded';
  return (source.issue && last ? 'Offline copy · ' : '') + label;
}

export function GoogleCalendars() {
  const { google, busy, task, open, close, data } = useApp();
  const disconnect = (account: Account) =>
    open(
      <Confirm
        title="Disconnect this account?"
        action="Disconnect account"
        onConfirm={() =>
          void task(async () => {
            await google.run({ action: 'disconnect', key: account.key });
            close();
          })
        }
      >
        <p>
          Remove {account.name}, its saved sign-in and all its calendar copies from this display. Events
          in Google and photos already in the album will stay where they are.
        </p>
        {google.colorAccounts?.some((a) => a.name === account.name) && (
          <p>Color syncing will stop for this account. Google keeps the last colors.</p>
        )}
        <p>
          To revoke the app’s permission at Google too, open your Google Account’s third-party
          connections.
        </p>
      </Confirm>,
    );
  const [editable, setEditable] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const connect = (key?: string) =>
    task(async () => {
      setSigningIn(true);
      try {
        await google.run({ action: 'connect', editable, key });
      } finally {
        setSigningIn(false);
      }
    });
  return (
    <Modal title="Google calendars" subtitle="Choose which calendars your household can see.">
      {google.problem && <p role="alert">{google.problem}</p>}
      {!google.configured && <GoogleSetup />}
      {!google.accounts.length && !!google.colorAccounts?.length && (
        <Button kind="quiet" onClick={() => open(<CalendarColors />)}>
          Sync calendar colors
        </Button>
      )}
      {google.accounts.length > 0 && (
        <div class="profile-box google-box">
          <Button kind="primary" onClick={() => open(<FamilyCalendars />)} disabled={busy}>
            Family calendars
          </Button>
          <small>Create or choose calendars, share them and sync colors on phones.</small>
        </div>
      )}
      <>
        {google.accounts.length > 0 && (
          <div class="google-refresh">
            <small>
              Refreshes every 10 minutes. Includes the past 12 months and the next 18 months.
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
        {google.accounts.map((a) => (
          <section key={a.key}>
            <div class="account-title">
              <h3>{a.name}</h3>
              <Button
                kind="text"
                label={'Disconnect ' + a.name}
                disabled={busy || google.refreshing}
                onClick={() => disconnect(a)}
              >
                Disconnect
              </Button>
            </div>
            {a.issue && (
              <div class="profile-box google-box">
                <p class="sync-message">{a.issue}</p>
                {a.fromPhone ? (
                  <p>Use the phone’s household setup to reconnect and choose calendars again.</p>
                ) : (
                  <Button
                    kind="quiet"
                    label={'Reconnect ' + a.name}
                    disabled={busy || google.refreshing}
                    onClick={() => connect(a.key)}
                  >
                    Reconnect
                  </Button>
                )}
              </div>
            )}
            {a.calendars.map((c) => (
              <div key={c.key} class="option-row calendar-source">
                <span>
                  {c.name}
                  <small>
                    {c.selected && displayLabel(data.members, c.memberIds) + ' · '}
                    {c.elsewhere
                      ? 'Already shown'
                      : a.editAccess && c.role !== 'reader' && (!c.selected || c.allowEdits)
                        ? 'Can edit'
                        : 'View only'}
                  </small>
                  {c.selected && <small class={c.issue ? 'sync-message' : ''}>{lastSync(c)}</small>}
                  {c.selected && c.issue && !a.issue && <small class="sync-message">{c.issue}</small>}
                </span>
                {!c.elsewhere && (
                  <Button
                    kind="quiet"
                    disabled={busy || google.refreshing}
                    label={(c.selected ? 'Manage ' : 'Add ') + c.name}
                    onClick={() => open(<CalendarOptions account={a} source={c} />)}
                  >
                    {c.selected ? 'Manage' : 'Add'}
                  </Button>
                )}
              </div>
            ))}
          </section>
        ))}
        {google.configured && (
          <div class="profile-box google-box">
            <Check checked={editable} disabled={busy} onChange={setEditable}>
              Request editing access
            </Check>
            <small>
              Everyone using this display can see the calendars you choose and change those you enable
              for editing. Each person signs in separately.
            </small>
            {signingIn ? (
              <>
                <p role="status">Continue in your browser, then return here.</p>
                <Button kind="quiet" onClick={() => void host('cancelGoogle')}>
                  Cancel sign-in
                </Button>
              </>
            ) : (
              <Button
                disabled={busy || google.refreshing}
                kind="primary"
                icon="plus"
                onClick={() => connect()}
              >
                Connect a Google account
              </Button>
            )}
            {google.included && !google.ownClient && (
              <small>Your browser opens for Google sign-in. Allow both permissions when asked.</small>
            )}
            <GoogleHelp />
          </div>
        )}
        <p>
          <small>To show a calendar without signing in, add its private link in Calendar links.</small>
        </p>
      </>
    </Modal>
  );
}

function CalendarOptions({ account, source }: { account: Account; source: Source }) {
  const { google, task, close, open, data, busy } = useApp();
  const remove = () =>
    open(
      <Confirm
        title="Stop showing this calendar?"
        action="Remove from display"
        onConfirm={() =>
          void task(async () => {
            await google.run({ action: 'hide', key: source.key });
            close(2);
          })
        }
      >
        This removes the offline copy of {source.name} from this PC. Google keeps your original calendar
        and all its events. Anyone you shared it with still has access through Google.
      </Confirm>,
    );
  const [memberIds, setMemberIds] = useState(() =>
    source.memberIds.filter((id) => data.members.some((m) => m.id === id)),
  );
  const canEdit = account.editAccess && source.role !== 'reader';
  const [editable, setEditable] = useState(canEdit && (!source.selected || source.editPreference));
  const save = () =>
    task(async () => {
      await google.run({ action: 'show', key: source.key, editable, memberIds });
      close();
    });
  return (
    <Modal
      title={source.name}
      subtitle={account.name}
      onSave={save}
      footer={
        <FormActions save={busy ? 'Connecting…' : source.selected ? 'Save settings' : 'Show calendar'} />
      }
    >
      <PeoplePicker
        label="Show events for"
        value={memberIds}
        onChange={(ids) => setMemberIds(ids ?? [])}
      />
      {source.familyDefault && (
        <small>
          Changing the people here clears this calendar’s place in Family calendars. Google sharing stays
          unchanged.
        </small>
      )}
      <small>
        Choose one or more people. Names in the event title take priority. To change a match, open the
        event and choose Show for.
      </small>
      {canEdit ? (
        <Check checked={editable} disabled={busy} onChange={setEditable}>
          Allow edits on this display
        </Check>
      ) : (
        <p>View only</p>
      )}
      {source.selected && (
        <Button kind="quiet" disabled={busy} onClick={remove}>
          Stop showing
        </Button>
      )}
      <small>
        {editable
          ? 'Anyone here can change this Google calendar. Changes appear on your other devices.'
          : 'Events on this calendar are read-only here.'}{' '}
        This PC keeps a protected copy for offline viewing.
      </small>
    </Modal>
  );
}
