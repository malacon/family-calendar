import { WeatherLocation } from './Weather.tsx';
import { placeName } from '../weather.ts';
import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { pictureKeys, type Preferences } from '../domain/model.ts';
import { blankCalendar, demoCalendar } from '../domain/seed.ts';
import { host, type Snapshot, type Workspace } from '../host.ts';
import { Icon, type Glyph } from '../icons.tsx';
import { Button, Check, Choice, Confirm, FormActions, Modal, TextField } from '../ui.tsx';
import { TimeField } from './Pickers.tsx';
import { People } from './Family.tsx';
import { VoiceSettings } from './VoiceSettings.tsx';
import { ReaderSettings } from './ReaderSettings.tsx';
import { PhoneSettings, GroceryActivity } from './PhoneSettings.tsx';
import { PinEditor } from './Admin.tsx';
import { DriveSettings } from './DriveSettings.tsx';
import { Album } from './Photos.tsx';
import { EventSearch } from './EventSearch.tsx';
import { GoogleCalendars } from './Google.tsx';
import { Guide } from './Guide.tsx';
import { backupLabel, describeCalendar, previewCopy } from './Recovery.tsx';

function Setting({
  icon,
  title,
  description,
  onClick,
}: {
  icon: Glyph;
  title: string;
  description: string;
  onClick: () => void;
}) {
  const { busy } = useApp();
  return (
    <button class="option-row" type="button" onClick={onClick} disabled={busy}>
      <Icon name={icon} />
      <span>
        {title}
        <small>{description}</small>
      </span>
      <Icon name="next" />
    </button>
  );
}

export function Settings() {
  const { weather } = useApp();
  const {
    data,
    album,
    workspace,
    version,
    task,
    switchTo,
    open,
    today,
    fullscreen,
    toggleFullscreen,
    voice,
    phones,
  } = useApp();
  const demo = workspace === 'demo';
  const choose = () =>
    void task(async () => {
      if (!demo) return switchTo('demo');
      const existing = await host('exists', { workspace: 'family' });
      if (!existing) open(<Setup />);
      else await switchTo('family');
    });
  return (
    <Modal title="Settings" subtitle={data.household + (demo ? ' · Demo' : ' · Household')}>
      <div class="profile-box">
        <p>
          {demo
            ? 'You’re trying sample data. Your own household has a separate calendar, lists and meals.'
            : 'Your household is saved on this PC. Choose which devices and Google services to connect.'}
        </p>
        <Button kind="primary" onClick={choose}>
          {demo ? 'Use my household' : 'Switch to demo'}
        </Button>
        <Button kind="text" icon="book" onClick={() => open(<Guide />)}>
          Quick guide
        </Button>
      </div>
      <div>
        <Setting
          icon="mic"
          title="Voice commands"
          description={voice.enabled ? 'On · Offline speech' : 'Off · Optional offline speech'}
          onClick={() => open(<VoiceSettings />)}
        />
        {!demo && (
          <Setting
            icon="book"
            title="Cookbook reader"
            description="Optional online reading with ChatGPT or Claude"
            onClick={() => open(<ReaderSettings />)}
          />
        )}
        <Setting
          icon="phone"
          title="Phone companion"
          description={
            phones.address ? 'Sharing is on · Manage devices' : 'Set up or pair a phone or computer'
          }
          onClick={() => open(<PhoneSettings />)}
        />
        {!demo && (
          <Setting
            icon="Calendar"
            title="Google calendars"
            description="Accounts, calendars and editing access"
            onClick={() => open(<GoogleCalendars />)}
          />
        )}
        {!demo && (
          <Setting
            icon="basket"
            title="Google Drive"
            description="Sync grocery changes and a readable list"
            onClick={() => open(<DriveSettings />)}
          />
        )}
        {!demo && (
          <Setting
            icon="weather"
            title="Weather location"
            description={
              weather.place ? placeName(weather.place) : 'Set up local forecasts and NWS alerts'
            }
            onClick={() => open(<WeatherLocation />)}
          />
        )}
        <Setting
          icon="Family"
          title="Family members"
          description={data.members.map((m) => m.name).join(', ')}
          onClick={() => open(<People />)}
        />
        <Setting
          icon="clock"
          title="Display & time"
          description="Household name, week start, clock and slideshow"
          onClick={() => open(<DisplaySettings />)}
        />
        <Setting
          icon="expand"
          title="Wall display"
          description="Opening view, full screen and awake hours"
          onClick={() => open(<WallSettings />)}
        />
        <Setting
          icon="Photos"
          title="Photo album"
          description={
            album.length
              ? album.length + (album.length === 1 ? ' photo' : ' photos') + ' on this PC'
              : 'Sample landscapes'
          }
          onClick={() => open(<Album />)}
        />
        {!demo && data.events.length > 0 && (
          <Setting
            icon="history"
            title="Earlier on this PC"
            description="View events saved before Google Calendar"
            onClick={() => open(<EventSearch archive />)}
          />
        )}
        {!demo && data.groceryJournal?.some((entry) => entry.device !== 'initial') && (
          <Setting
            icon="history"
            title="Grocery activity"
            description="Recent changes from the display and paired devices"
            onClick={() => open(<GroceryActivity />)}
          />
        )}
        <Setting
          icon="history"
          title="Backup & recovery"
          description="Save a copy or restore an earlier version"
          onClick={() => open(<Backups />)}
        />
        {!demo && (
          <Setting
            icon="settings"
            title="Administrator PIN"
            description="Protect settings and pairing on this display"
            onClick={() => open(<PinEditor />)}
          />
        )}
        <Setting
          icon={fullscreen ? 'collapse' : 'expand'}
          title={fullscreen ? 'Exit full screen' : 'Full screen'}
          description="F11 toggles full screen. Esc returns to the window."
          onClick={toggleFullscreen}
        />
        {demo && (
          <Setting
            icon="repeat"
            title="Reset demo"
            description="Start the examples again from today"
            onClick={() =>
              open(
                <Confirm
                  title="Reset the demo?"
                  action="Reset demo"
                  onConfirm={() => void task(() => switchTo('demo', demoCalendar(today)))}
                >
                  Changes in the demo will be replaced with fresh sample data. Your household will stay
                  as it is.
                </Confirm>,
              )
            }
          />
        )}
      </div>
      <small>Family Calendar {version}</small>
    </Modal>
  );
}

function Setup() {
  const { task, switchTo, setError, busy, open } = useApp();
  const review = useRestore('family', true);
  const [household, setHousehold] = useState('');
  const [names, setNames] = useState(['']);
  const create = () =>
    void task(async () => {
      const members = names.map((name) => name.trim()).filter(Boolean);
      if (!household.trim() || !members.length)
        return setError('Enter a household name and at least one person.');
      if (new Set(members.map((n) => n.toLowerCase())).size !== members.length)
        return setError('Give each person a different name.');
      if (await host('exists', { workspace: 'family' }))
        throw new Error('A household already exists. Reopen Settings.');
      await switchTo('family', blankCalendar(household.trim(), members));
    });
  return (
    <Modal
      title="Set up your household"
      subtitle="Add the people who share this display."
      onSave={create}
      footer={<FormActions save="Create household" />}
    >
      <TextField
        label="Household name"
        placeholder="e.g. Baker family"
        required
        value={household}
        maxLength={40}
        onValue={setHousehold}
      />
      {names.map((name, index) => (
        <div class="setup-person" key={index}>
          <TextField
            label={'Person ' + (index + 1)}
            value={name}
            maxLength={32}
            required
            onValue={(v) => setNames((old) => old.map((s, i) => (index === i ? v : s)))}
          />
          {names.length > 1 && (
            <Button
              kind="quiet"
              icon="close"
              label={'Remove person ' + (index + 1)}
              onClick={() => setNames((old) => old.filter((_, i) => i !== index))}
            />
          )}
        </div>
      ))}
      {names.length < 12 && (
        <Button kind="text" icon="plus" onClick={() => setNames((old) => [...old, ''])}>
          Add person
        </Button>
      )}
      <small>Meals start with one serving per person. Change this in Display &amp; time.</small>
      {!household && !names.some(Boolean) && (
        <Button kind="quiet" disabled={busy} icon="phone" onClick={() => open(<PhoneSettings />)}>
          Set up on a phone
        </Button>
      )}
      <Button kind="quiet" disabled={busy} icon="upload" onClick={() => review()}>
        Restore a household backup
      </Button>
    </Modal>
  );
}

function DisplaySettings() {
  const { data, change, close, setError } = useApp();
  const [household, setHousehold] = useState(data.household);
  const [preferences, set] = useState(data.preferences);
  const patch = (changes: Partial<Preferences>) => set((prev) => ({ ...prev, ...changes }));
  const save = async () => {
    if (!household.trim()) return setError('Enter a household name.');
    if (
      await change((d) => {
        d.household = household.trim();
        d.preferences = preferences;
      })
    )
      close();
  };
  return (
    <Modal title="Display & time" onSave={save} footer={<FormActions />}>
      <TextField
        label="Household name"
        value={household}
        onValue={setHousehold}
        maxLength={40}
        required
      />
      <div class="field-row">
        <Choice
          label="Week starts on"
          value={String(preferences.weekStart)}
          choices={[
            { value: '0', name: 'Sunday' },
            { value: '1', name: 'Monday' },
          ]}
          onValue={(v) => patch({ weekStart: v === '1' ? 1 : 0 })}
        />
        <Choice
          label="Clock"
          value={preferences.use24h ? '24' : '12'}
          choices={[
            { value: '12', name: '12 hour' },
            { value: '24', name: '24 hour' },
          ]}
          onValue={(v) => patch({ use24h: v === '24' })}
        />
      </div>
      <TextField
        type="number"
        inputMode="numeric"
        min={1}
        max={999}
        label="Household servings"
        placeholder="Use the recipe’s original servings"
        value={preferences.servings ?? ''}
        onValue={(value) => patch({ servings: value ? Number(value) : undefined })}
      />
      <Choice
        label="Start photos after inactivity"
        value={String(preferences.idleMinutes)}
        choices={[0, 1, 2, 5, 10, 15, 30].map((n) => ({
          value: String(n),
          name: n === 0 ? 'Off' : n + (n === 1 ? ' minute' : ' minutes'),
        }))}
        onValue={(v) => patch({ idleMinutes: Number(v) as Preferences['idleMinutes'] })}
      />
      <Choice
        label="Show each photo for"
        value={String(preferences.slideSeconds)}
        choices={[5, 10, 15, 30, 60].map((n) => ({ value: String(n), name: n + ' seconds' }))}
        onValue={(v) => patch({ slideSeconds: Number(v) as Preferences['slideSeconds'] })}
      />
      <small>Tap anywhere on the idle slideshow to return. Photos wait while an editor is open.</small>
    </Modal>
  );
}

function WallSettings() {
  const { data, change, close, setError, launchFullscreen } = useApp();
  const [prefs, set] = useState({ ...data.preferences, startFullscreen: launchFullscreen });
  const patch = (value: Partial<Preferences>) => set((old) => ({ ...old, ...value }));
  const hours = prefs.displayHours;
  const save = async () => {
    if (prefs.keepAwake && hours && (!hours.start || !hours.end || hours.start === hours.end)) {
      return setError('Choose different start and end times.');
    }
    if (
      await change(
        (d) => {
          d.preferences = prefs;
        },
        undefined,
        prefs.startFullscreen,
      )
    )
      close();
  };
  return (
    <Modal title="Wall display" onSave={save} footer={<FormActions />}>
      <Choice<Preferences['startView']>
        label="Open the app to"
        value={prefs.startView}
        choices={[
          { value: 'Home', name: 'Home' },
          { value: 'Month', name: 'Calendar · Month' },
          { value: 'Week', name: 'Calendar · Week' },
          { value: 'Agenda', name: 'Calendar · Agenda' },
        ]}
        onValue={(startView) => patch({ startView })}
      />
      <div>
        {prefs.startView !== 'Home' && (
          <Check checked={prefs.startExpanded} onChange={(startExpanded) => patch({ startExpanded })}>
            Hide the menu on opening
          </Check>
        )}
        <Check
          checked={prefs.startFullscreen}
          onChange={(startFullscreen) => patch({ startFullscreen })}
        >
          Open in full screen
        </Check>
        <small>
          This applies to the whole PC display, including Demo. F11 or Esc changes only the current
          window.
        </small>
      </div>
      <div>
        <Check checked={prefs.keepAwake} onChange={(keepAwake) => patch({ keepAwake })}>
          Keep the screen awake while plugged in
        </Check>
        <small>
          Only while Family Calendar is in front and full screen. Windows controls sleep on battery and
          outside these hours.
        </small>
      </div>
      {prefs.keepAwake && (
        <>
          <Check
            checked={!!hours}
            onChange={(value) =>
              patch({ displayHours: value ? { start: '07:00', end: '21:00' } : null })
            }
          >
            Limit to certain hours
          </Check>
          {hours && (
            <div class="field-row">
              <TimeField
                label="From"
                value={hours.start}
                required
                onValue={(start) => patch({ displayHours: { ...hours, start } })}
              />
              <TimeField
                label="Until"
                value={hours.end}
                required
                onValue={(end) => patch({ displayHours: { ...hours, end } })}
              />
            </div>
          )}
          <small>The app won’t wake a sleeping computer or change your Windows power plan.</small>
        </>
      )}
    </Modal>
  );
}

function useRestore(workspace: Workspace, setup = false) {
  const { task, open, close, switchTo } = useApp();
  return (snapshot?: Snapshot) =>
    void task(async () => {
      const next = await previewCopy(workspace, snapshot?.key);
      if (!next) return;
      const cancel = () => {
        if (!snapshot) void host('cancelImport');
        close();
      };
      open(
        <Confirm
          title="Restore this calendar?"
          action="Restore"
          onCancel={cancel}
          onConfirm={() =>
            void task(async () => {
              try {
                if (setup && (await host('exists', { workspace })))
                  throw new Error('A household already exists. Reopen Settings.');
                if (!snapshot) await host('restorePictures', { keys: pictureKeys(next) });
                await switchTo(workspace, next);
              } catch (error) {
                if (!snapshot) await host('cancelImport');
                close();
                throw error;
              }
            })
          }
        >
          <p>{describeCalendar(next)}</p>
          {workspace === 'family' && !setup && (
            <p>Restoring clears paired devices and pauses Drive sync.</p>
          )}
          {setup ? (
            <p>This creates your household from the backup. Your demo calendar will stay separate.</p>
          ) : (
            <p>
              This replaces the current {workspace === 'demo' ? 'demo' : 'household'} data. Google
              connections, events and selected Google photos stay as they are. This PC keeps a recovery
              copy.
            </p>
          )}
        </Confirm>,
      );
    });
}

function Backups() {
  const { data, workspace, task, busy, setError } = useApp();
  const review = useRestore(workspace);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    void host('history', { workspace }).then(setHistory).catch(setError);
  }, [workspace]);
  const saveCopy = () =>
    void task(async () => {
      setSaved(false);
      setSaved(await host('export', { workspace, keys: pictureKeys(data) }));
    });
  return (
    <Modal title="Backup & recovery" subtitle={workspace === 'demo' ? 'Demo data only' : data.household}>
      <p>
        Back up your household, including recipes and pictures added from files. Google accounts, events
        and Google Photos stay out of backups. Keep your copy private.
      </p>
      <div class="backup-actions">
        <Button kind="primary" icon="download" onClick={saveCopy} disabled={busy}>
          Save backup
        </Button>
        <Button kind="quiet" icon="upload" onClick={() => review()} disabled={busy}>
          Restore file
        </Button>
      </div>
      {saved && <small role="status">Backup saved.</small>}
      <h3>Recovery copies</h3>
      <small>
        Before each change, the previous save is kept. The first change of a day also keeps a daily copy,
        up to seven days.
      </small>
      <div>
        {history.map((item) => (
          <button
            key={item.key}
            class="option-row"
            type="button"
            disabled={busy}
            onClick={() => review(item)}
          >
            <Icon name="history" />
            <span>{backupLabel(item)}</span>
            <Icon name="next" />
          </button>
        ))}
        {!history.length && <small>No earlier versions yet.</small>}
      </div>
    </Modal>
  );
}
