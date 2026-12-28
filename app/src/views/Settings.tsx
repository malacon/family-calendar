import { WeatherLocation } from './Weather.tsx';
import { placeName } from '../weather.ts';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { clock } from '../domain/dates.ts';
import { pictureKeys, type Preferences } from '../domain/model.ts';
import { blankCalendar, demoCalendar } from '../domain/seed.ts';
import { host, type Snapshot, type Workspace } from '../host.ts';
import { Icon, type Glyph } from '../icons.tsx';
import { readers } from '../readers.ts';
import { Button, Check, Choice, Confirm, FormActions, Modal, TextField } from '../ui.tsx';
import { TimeField } from './Pickers.tsx';
import { People } from './Family.tsx';
import { VoiceSettings } from './VoiceSettings.tsx';
import { ReaderSettings, useReader } from './ReaderSettings.tsx';
import { PhoneSettings, PairedDevices, GroceryActivity } from './PhoneSettings.tsx';
import { PinEditor } from './Admin.tsx';
import { DriveSettings } from './DriveSettings.tsx';
import { FamilyLists } from './FamilyLists.tsx';
import { Album } from './Photos.tsx';
import { EventSearch } from './EventSearch.tsx';
import { Updates } from './Updates.tsx';
import { CalendarLinks } from './CalendarLinks.tsx';
import { GoogleCalendars, linksNeedSync, needsSync } from './Google.tsx';
import { Guide } from './Guide.tsx';
import { backupLabel, describeCalendar, previewCopy } from './Recovery.tsx';

export function Setting({
  title,
  detail,
  value,
  attention,
  onClick,
}: {
  title: string;
  detail?: string;
  value?: string;
  attention?: boolean;
  onClick: () => void;
}) {
  const { busy } = useApp();
  return (
    <button class="option-row setting" type="button" onClick={onClick} disabled={busy}>
      <span>
        {title}
        {detail && <small class={attention ? 'needs-attention' : ''}>{detail}</small>}
      </span>
      {value && <span class="setting-value">{value}</span>}
      <Icon name="next" />
    </button>
  );
}

// Two-way choices save on tap. Anything that needs a review keeps its dialog.
function TapChoice<T>({
  title,
  value,
  choices,
  onPick,
}: {
  title: string;
  value: T;
  choices: [T, string][];
  onPick: (value: T) => void;
}) {
  const { busy } = useApp();
  return (
    <div class="option-row setting">
      <span>{title}</span>
      <div class="segments" role="group" aria-label={title}>
        {choices.map(([choice, name]) => (
          <button
            type="button"
            key={name}
            disabled={busy}
            aria-pressed={choice === value}
            onClick={() => choice !== value && onPick(choice)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

// A dedicated display starts with these hours. Change them under Awake hours.
const wallHours = { keepAwake: true, displayHours: { start: '07:00', end: '21:00' } };

export function awakeLabel({ keepAwake, displayHours: hours, use24h }: Preferences) {
  if (!keepAwake) return 'Off';
  return hours ? clock(hours.start, use24h) + ' – ' + clock(hours.end, use24h) : 'All day';
}

function plural(count: number, one: string) {
  return count + ' ' + one + (count === 1 ? '' : 's');
}

type Section = { name: string; icon: Glyph; attention?: boolean; rows: ComponentChildren };

export function Settings() {
  const {
    data,
    album,
    workspace,
    version,
    task,
    switchTo,
    open,
    today,
    change,
    launchFullscreen,
    dedicated,
    voice,
    phones,
    google,
    drive,
    updates,
    weather,
    busy,
  } = useApp();
  const [selected, select] = useState('Household');
  const [reader, setReader] = useReader();
  const demo = workspace === 'demo';
  const { preferences } = data;
  const { use24h } = preferences;
  const useHousehold = () =>
    void task(async () => {
      const existing = await host('exists', { workspace: 'family' });
      if (!existing) open(<Setup />);
      else await switchTo('family');
    });
  const calendarsStale = needsSync(google);
  const linksStale = linksNeedSync(google);
  const signedIn = google.sources.length - google.links.length;
  const driveStale = !!google.driveKey && (!!drive.problem || !drive.linked);
  const sheetStale = !!google.driveKey && !!google.shoppingSheet && !!drive.shopping.problem;
  const activity = data.groceryJournal?.some((entry) => entry.device !== 'initial');

  const sections: Section[] = [
    {
      name: 'Household',
      icon: 'Family',
      rows: (
        <>
          <Setting
            title="Family members"
            detail={data.members.map((m) => m.name).join(', ')}
            onClick={() => open(<People />)}
          />
          <Setting
            title="Name & servings"
            detail={data.household}
            value={preferences.servings ? plural(preferences.servings, 'serving') : 'Recipe servings'}
            onClick={() => open(<HouseholdDetails />)}
          />
          {!demo && (
            <Setting
              title="Weather location"
              detail="Local forecasts and NWS alerts"
              value={weather.place ? placeName(weather.place) : 'Not set'}
              onClick={() => open(<WeatherLocation />)}
            />
          )}
          <Setting
            title="Dedicated display"
            detail="Open at sign-in and stay ready"
            value={dedicated ? 'On' : 'Off'}
            onClick={() => open(<Dedicated />)}
          />
          <Setting
            title="Updates"
            detail={
              updates.ready
                ? 'Version ' + updates.ready + ' is ready'
                : updates.supported && updates.automatic
                  ? 'New versions install overnight'
                  : 'Install new versions yourself'
            }
            value={updates.supported ? (updates.automatic ? 'Automatic' : 'Off') : 'Manual'}
            onClick={() => open(<Updates />)}
          />
          {!demo && <PinSetting />}
        </>
      ),
    },
    {
      name: 'Display',
      icon: 'display',
      rows: (
        <>
          <TapChoice
            title="Clock"
            value={use24h}
            choices={[
              [false, '12 hour'],
              [true, '24 hour'],
            ]}
            onPick={(value) =>
              void change((d) => {
                d.preferences.use24h = value;
              })
            }
          />
          <TapChoice<Preferences['weekStart']>
            title="Week starts on"
            value={preferences.weekStart}
            choices={[
              [0, 'Sunday'],
              [1, 'Monday'],
            ]}
            onPick={(value) =>
              void change((d) => {
                d.preferences.weekStart = value;
              })
            }
          />
          <Setting
            title="Opening view"
            detail={
              (launchFullscreen ? 'Full screen' : 'In a window') +
              (preferences.startView !== 'Home' && preferences.startExpanded ? ', menu hidden' : '')
            }
            value={preferences.startView}
            onClick={() => open(<OpeningView />)}
          />
          <Setting
            title="Awake hours"
            detail="While plugged in and full screen"
            value={awakeLabel(preferences)}
            onClick={() => open(<AwakeHours />)}
          />
          <Setting
            title="Slideshow timing"
            detail={plural(preferences.slideSeconds, 'second') + ' per photo'}
            value={
              preferences.idleMinutes ? 'After ' + plural(preferences.idleMinutes, 'minute') : 'Off'
            }
            onClick={() => open(<SlideshowTiming />)}
          />
          <Setting
            title="Photo album"
            detail="Pictures for the slideshow"
            value={album.length ? plural(album.length, 'photo') : 'Samples'}
            onClick={() => open(<Album />)}
          />
          <Setting
            title="Voice commands"
            detail="Offline speech on this PC"
            value={voice.enabled ? 'On' : 'Off'}
            onClick={() => open(<VoiceSettings />)}
          />
        </>
      ),
    },
    {
      name: 'Phones',
      icon: 'phone',
      attention: phones.interrupted || sheetStale,
      rows: (
        <>
          <Setting
            title="Phone companion"
            detail={
              phones.interrupted
                ? 'Sharing stopped. Start it again.'
                : demo
                  ? 'Set up your household from a phone'
                  : 'Share at home and pair a phone or computer'
            }
            attention={phones.interrupted}
            value={phones.address ? 'Sharing' : 'Off'}
            onClick={() => open(<PhoneSettings />)}
          />
          {!demo && phones.devices.length > 0 && (
            <Setting
              title="Paired devices"
              detail={phones.devices.map((d) => d.name).join(', ')}
              value={String(phones.devices.length)}
              onClick={() => open(<PairedDevices />)}
            />
          )}
          {!demo && (
            <Setting
              title="Family lists"
              detail={
                sheetStale ? 'Check the shopping sheet' : 'Groceries and My day while the display sleeps'
              }
              attention={sheetStale}
              onClick={() => open(<FamilyLists />)}
            />
          )}
          {!demo && activity && (
            <Setting
              title="Grocery activity"
              detail="Recent changes from the display and paired devices"
              onClick={() => open(<GroceryActivity />)}
            />
          )}
        </>
      ),
    },
  ];
  if (!demo)
    sections.push({
      name: 'Connections',
      icon: 'repeat',
      attention: calendarsStale || linksStale || driveStale,
      rows: (
        <>
          <Setting
            title="Google calendars"
            detail={calendarsStale ? 'Check sync' : 'Accounts, family calendars and phone sharing'}
            attention={calendarsStale}
            value={signedIn ? signedIn + ' shown' : 'Not connected'}
            onClick={() => open(<GoogleCalendars />)}
          />
          <Setting
            title="Calendar links"
            detail={linksStale ? 'Check links' : 'Show a calendar without signing in'}
            attention={linksStale}
            value={google.links.length ? google.links.length + ' shown' : 'None'}
            onClick={() => open(<CalendarLinks />)}
          />
          <Setting
            title="Google Drive"
            detail={
              driveStale
                ? drive.problem
                  ? 'Changes are waiting to sync'
                  : 'Sync paused'
                : (google.driveKey && drive.status) || 'Sync groceries and keep a readable copy'
            }
            attention={driveStale}
            value={google.driveKey ? 'Connected' : 'Off'}
            onClick={() => open(<DriveSettings />)}
          />
          <Setting
            title="Cookbook reader"
            detail="Read recipe photos online"
            value={reader === 'off' ? 'Off' : readers[reader].name}
            onClick={() => open(<ReaderSettings saved={setReader} />)}
          />
        </>
      ),
    });
  sections.push({
    name: 'Backup & demo',
    icon: 'history',
    rows: (
      <>
        <Setting
          title="Backup & recovery"
          detail="Save a copy or restore an earlier version"
          onClick={() => open(<Backups />)}
        />
        {!demo && data.events.length > 0 && (
          <Setting
            title="Earlier on this PC"
            detail="View events saved before Google Calendar"
            onClick={() => open(<EventSearch archive />)}
          />
        )}
        {demo ? (
          <Setting
            title="Reset demo"
            detail="Start the examples again from today"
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
        ) : (
          <Setting
            title="Switch to demo"
            detail="Try changes with sample data. Your household stays as it is."
            onClick={() => void task(() => switchTo('demo'))}
          />
        )}
      </>
    ),
  });
  const current = sections.find((s) => s.name === selected) ?? sections[0];
  return (
    <Modal
      title="Settings"
      wide
      className="settings-panel"
      subtitle={data.household + (demo ? ' · Demo' : '')}
    >
      {demo && (
        <div class="demo-strip">
          <span>You’re trying sample data. Your own household is separate.</span>
          <Button kind="primary" disabled={busy} onClick={useHousehold}>
            Use my household
          </Button>
        </div>
      )}
      <div class="settings-layout">
        <div class="settings-sections scroll">
          <div role="group" aria-label="Settings sections">
            {sections.map(({ name, icon, attention }) => (
              <button
                type="button"
                key={name}
                aria-pressed={name === current.name}
                onClick={() => select(name)}
              >
                <Icon name={icon} />
                {name}
                {attention && <i role="img" aria-label="Needs attention" />}
              </button>
            ))}
          </div>
          <div>
            <button type="button" onClick={() => open(<Guide />)}>
              <Icon name="book" />
              Quick guide
            </button>
            <small>Family Calendar {version}</small>
          </div>
        </div>
        <section class="settings-rows scroll" key={current.name} aria-label={current.name}>
          {current.rows}
        </section>
      </div>
    </Modal>
  );
}

function PinSetting() {
  const { adminPin, open } = useApp();
  return (
    <Setting
      title="Administrator PIN"
      detail="Protects settings and pairing on this display"
      value={adminPin ? 'On' : 'Off'}
      onClick={() => open(<PinEditor />)}
    />
  );
}

export function Setup() {
  const { task, switchTo, setError, busy, open, dedicated } = useApp();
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
      const next = blankCalendar(household.trim(), members);
      if (dedicated) Object.assign(next.preferences, wallHours);
      await switchTo('family', next);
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
      <small>Meals start with one serving per person. Change this under Settings → Household.</small>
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

function HouseholdDetails() {
  const { data, change, close, setError } = useApp();
  const [household, setHousehold] = useState(data.household);
  const [servings, setServings] = useState(data.preferences.servings);
  const save = async () => {
    if (!household.trim()) return setError('Enter a household name.');
    if (
      await change((d) => {
        d.household = household.trim();
        d.preferences.servings = servings;
      })
    )
      close();
  };
  return (
    <Modal title="Name & servings" onSave={save} footer={<FormActions />}>
      <TextField
        label="Household name"
        value={household}
        onValue={setHousehold}
        maxLength={40}
        required
      />
      <TextField
        type="number"
        inputMode="numeric"
        min={1}
        max={999}
        label="Household servings"
        placeholder="Use the recipe’s original servings"
        value={servings ?? ''}
        onValue={(value) => setServings(value ? Number(value) : undefined)}
      />
      <small>
        Planned meals start with this many servings. Leave it blank to use each recipe’s own.
      </small>
    </Modal>
  );
}

function SlideshowTiming() {
  const { data, change, close } = useApp();
  const [idleMinutes, setIdle] = useState(data.preferences.idleMinutes);
  const [slideSeconds, setSlide] = useState(data.preferences.slideSeconds);
  const save = async () => {
    if (
      await change((d) => {
        d.preferences.idleMinutes = idleMinutes;
        d.preferences.slideSeconds = slideSeconds;
      })
    )
      close();
  };
  return (
    <Modal title="Slideshow timing" onSave={save} footer={<FormActions />}>
      <Choice
        label="Start photos after inactivity"
        value={String(idleMinutes)}
        choices={[0, 1, 2, 5, 10, 15, 30].map((n) => ({
          value: String(n),
          name: n === 0 ? 'Off' : plural(n, 'minute'),
        }))}
        onValue={(v) => setIdle(Number(v) as Preferences['idleMinutes'])}
      />
      <Choice
        label="Show each photo for"
        value={String(slideSeconds)}
        choices={[5, 10, 15, 30, 60].map((n) => ({ value: String(n), name: n + ' seconds' }))}
        onValue={(v) => setSlide(Number(v) as Preferences['slideSeconds'])}
      />
      <small>Tap anywhere on the idle slideshow to return. Photos wait while an editor is open.</small>
    </Modal>
  );
}

function OpeningView() {
  const { data, change, close, launchFullscreen } = useApp();
  const [startView, setView] = useState(data.preferences.startView);
  const [startExpanded, expand] = useState(data.preferences.startExpanded);
  const [startFullscreen, fill] = useState(launchFullscreen);
  const save = async () => {
    if (
      await change(
        (d) => {
          Object.assign(d.preferences, { startView, startExpanded, startFullscreen });
        },
        undefined,
        startFullscreen,
      )
    )
      close();
  };
  return (
    <Modal title="Opening view" onSave={save} footer={<FormActions />}>
      <Choice<Preferences['startView']>
        label="Open the app to"
        value={startView}
        choices={[
          { value: 'Home', name: 'Home' },
          { value: 'Month', name: 'Calendar · Month' },
          { value: 'Week', name: 'Calendar · Week' },
          { value: 'Agenda', name: 'Calendar · Agenda' },
        ]}
        onValue={setView}
      />
      <div>
        {startView !== 'Home' && (
          <Check checked={startExpanded} onChange={expand}>
            Hide the menu on opening
          </Check>
        )}
        <Check checked={startFullscreen} onChange={fill}>
          Open in full screen
        </Check>
        <small>
          Full screen applies to the whole PC display, including Demo. F11 or Esc changes only the
          current window.
        </small>
      </div>
    </Modal>
  );
}

function Dedicated() {
  const { dedicated, setDedicated, data, change, task, busy, close, notify, workspace } = useApp();
  const needsHours = !dedicated && workspace === 'family' && !data.preferences.keepAwake;
  const toggle = async () => {
    const saved = await task(async () => setDedicated(await host('dedicate', { value: !dedicated })));
    if (!saved) return;
    if (
      needsHours &&
      !(await change((d) => {
        Object.assign(d.preferences, wallHours);
      }))
    )
      return;
    close();
    notify(dedicated ? 'Windows settings restored' : 'This PC is now a dedicated display');
  };
  return (
    <Modal
      title="Dedicated display"
      subtitle="Use this PC mainly as your family calendar."
      footer={
        <Button kind="primary" disabled={busy} onClick={() => void toggle()}>
          {dedicated ? 'Return this PC to normal' : 'Make this PC a family calendar'}
        </Button>
      }
    >
      <ul>
        <li>Opens in full screen when you sign in to Windows</li>
        <li>Reopens after a crash</li>
        <li>Stops the PC from sleeping while plugged in</li>
        <li>Stops the power button and a closed lid from turning it off while plugged in</li>
        {needsHours && <li>Keeps the screen on from 7 AM to 9 PM</li>}
      </ul>
      <small>
        {dedicated
          ? 'Returning to normal restores the Windows power settings from before. Your household stays as it is.'
          : 'You can undo this here at any time. Windows updates, your password and other apps stay as they are.'}
      </small>
      <small>
        Windows can restart for updates outside its active hours. Set them to cover the hours you use the
        calendar.
      </small>
      <Button disabled={busy} onClick={() => void task(async () => void (await host('activeHours')))}>
        Set active hours in Windows
      </Button>
    </Modal>
  );
}

export function AwakeHours() {
  const { data, change, close, setError } = useApp();
  const [keepAwake, keep] = useState(data.preferences.keepAwake);
  const [hours, setHours] = useState(data.preferences.displayHours);
  const save = async () => {
    if (keepAwake && hours && (!hours.start || !hours.end || hours.start === hours.end)) {
      return setError('Choose different start and end times.');
    }
    if (
      await change((d) => {
        d.preferences.keepAwake = keepAwake;
        d.preferences.displayHours = hours;
      })
    )
      close();
  };
  return (
    <Modal title="Awake hours" onSave={save} footer={<FormActions />}>
      <div>
        <Check checked={keepAwake} onChange={keep}>
          Keep the screen awake while plugged in
        </Check>
        <small>
          Only while Family Calendar is in front and full screen. Windows controls sleep on battery and
          outside these hours.
        </small>
      </div>
      {keepAwake && (
        <>
          <Check
            checked={!!hours}
            onChange={(value) => setHours(value ? { start: '07:00', end: '21:00' } : null)}
          >
            Limit to certain hours
          </Check>
          {hours && (
            <div class="field-row">
              <TimeField
                label="From"
                value={hours.start}
                required
                onValue={(start) => setHours({ ...hours, start })}
              />
              <TimeField
                label="Until"
                value={hours.end}
                required
                onValue={(end) => setHours({ ...hours, end })}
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
