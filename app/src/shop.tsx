import { render } from 'preact';
import { GoogleAddresses } from './GoogleAddresses.tsx';
import { browserProject, projectNumber, sharedLists, validPickerKey } from './list-project.ts';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { Shopping } from './companion/Shopping.tsx';
import { Icon } from './icons.tsx';
import { newId, type ListItem } from './domain/model.ts';
import { reconcile, recordGroceryEdits } from './domain/grocery-sync.ts';
import { syncSharedList } from './domain/shared-groceries.ts';
import { syncDay } from './domain/day-sheet.ts';
import { Personal } from './shop/Personal.tsx';
import { useCloudFile, detail } from './shop/sync.ts';
import {
  signIn,
  choose,
  createSheet,
  checkSheet,
  sharedRows,
  dayRows,
  NeedsConsent,
  validClient,
  type Setup,
} from './shop/google.ts';
import { shoppingStore, type ShoppingStore, type Trip, type SavedWeek } from './shop/store.ts';
import './styles/phone.css';
import './styles/shop.css';

const setupKey = 'shopping.google.web';
const viewKey = 'shopping.view';
const shared = location.origin + '/' === sharedLists;
function savedSetup(): Setup | undefined {
  const raw = localStorage.getItem(setupKey);
  if (raw !== null) {
    try {
      const project = browserProject(JSON.parse(raw));
      if (project) return project;
    } catch {
      // A damaged registration must not prevent opening the offline journal.
    }
    localStorage.removeItem(setupKey);
  }
}
function Shop({
  store,
  initial,
  initialWeek,
}: {
  store: ShoppingStore;
  initial?: Trip;
  initialWeek?: SavedWeek;
}) {
  const [personal, select] = useState(localStorage.getItem(viewKey) === 'day');
  const [settings, setSettings] = useState(savedSetup);
  const config = settings ?? { clientId: '', apiKey: '' };
  const [configReady, showConfig] = useState(!!settings);
  const [attempt, setAttempt] = useState(0);
  const retrySetup = () => setAttempt((n) => n + 1);
  const [setupOpen, setSetupOpen] = useState(!validClient(config.clientId));
  const [auth, connect] = useState<Awaited<ReturnType<typeof signIn>>>();
  const [working, work] = useState(false);
  const [error, report] = useState('');
  const [offline, cache] = useState(false);
  const [network, online] = useState(navigator.onLine);
  const [pick, review] = useState<{ id: string; owner: boolean; count: number }>();
  const [preview, previewDay] = useState<SavedWeek>();
  function end() {
    connect(undefined);
    review(undefined);
    previewDay(undefined);
  }
  const list = useCloudFile<Trip>(
    'shopping',
    initial,
    auth,
    network,
    end,
    store.save,
    (trip) => trip.journal.length - trip.synced,
    async (session, start) => {
      const result = await syncSharedList(sharedRows(session, start.id), start.journal, start.mark);
      return (current) => {
        if (current.synced === result.journal.length && current.mark.digest === result.mark.digest)
          return current;
        const { journal } = reconcile([...current.journal, ...result.journal]);
        return { ...current, journal, synced: result.journal.length, mark: result.mark };
      };
    },
  );
  const calendar = useCloudFile<SavedWeek>(
    'personal',
    initialWeek,
    auth,
    network,
    end,
    store.saveWeek,
    (week) => week.pending.length,
    async (session, start) => {
      const result = await syncDay(dayRows(session, start.id), start.pending, start.mark);
      return (current) => {
        if (
          !start.pending.length &&
          current.mark.digest === result.mark.digest &&
          JSON.stringify(current.plan) === JSON.stringify(result.plan)
        )
          return current;
        return { ...current, ...result, pending: current.pending.slice(start.pending.length) };
      };
    },
  );
  const { copy: trip, commit, latest, pending, saving, failed, syncing, status } = list;
  const week = calendar.copy;
  function view(day: boolean) {
    select(day);
    review(undefined);
    previewDay(undefined);
    report('');
    localStorage.setItem(viewKey, day ? 'day' : 'list');
  }
  const edit = (items: ListItem[]) => {
    const last = latest.current;
    if (!last) return;
    const journal = recordGroceryEdits(reconcile(last.journal), last.device, items);
    commit({ ...last, journal });
  };
  const run = async (job: () => Promise<void>) => {
    if (working) return;
    work(true);
    report('');
    try {
      await job();
    } catch (e) {
      if (e instanceof NeedsConsent) end();
      report(detail(e));
    } finally {
      work(false);
    }
  };
  // Cancel the pending response as soon as a manual edit renders, before it
  // can close the form. The offline shell doesn't include config.json.
  useLayoutEffect(() => {
    if (settings) return;
    let current = true;
    const load = async () => {
      if (shared) showConfig(false);
      try {
        const response = await fetch('./config.json', {
          cache: 'no-store',
          credentials: 'omit',
          signal: AbortSignal.timeout(6000),
        });
        if (!response.ok) return;
        const project = browserProject(await response.json());
        if (current && project) {
          setSettings(project);
          setSetupOpen(false);
        }
      } catch {
        // A cached copy can open before the phone has a connection.
      } finally {
        if (current) showConfig(true);
      }
    };
    void load();
    window.addEventListener('online', retrySetup);
    return () => {
      current = false;
      window.removeEventListener('online', retrySetup);
    };
  }, [settings, attempt]);
  useEffect(() => {
    const active = () => cache(!!navigator.serviceWorker?.controller);
    active();
    navigator.serviceWorker?.addEventListener('controllerchange', active);
    void navigator.serviceWorker?.register('./worker.js').catch(() => {});
    const on = () => online(navigator.onLine);
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => {
      navigator.serviceWorker?.removeEventListener('controllerchange', active);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', on);
    };
  }, []);
  useEffect(() => {
    if (!auth) return;
    const timer = window.setTimeout(end, Math.max(1, auth.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [auth]);
  const login = () =>
    run(async () => {
      const project = browserProject(config);
      if (!project) throw Error('Check the Web client ID and Picker browser key.');
      const session = await signIn(project.clientId);
      if (week && session.account !== week.account)
        throw Error(
          'Choose the account that opened this personal sheet. Changes are still on this device.',
        );
      if (trip && session.account !== trip.account)
        throw Error('Choose the account that opened this shopping sheet. Your copy has not been sent.');
      localStorage.setItem(setupKey, JSON.stringify(project));
      // Some mobile browsers miss the online event after an offline reload.
      // A real permission check is stronger evidence than navigator.onLine.
      online(true);
      connect(session);
    });
  const open = (create: boolean) =>
    run(async () => {
      if (!auth) return;
      const id = create ? await createSheet(auth) : await choose(config, auth);
      if (!id) return;
      const { owner } = await checkSheet(auth, id);
      const preview = await syncSharedList(sharedRows(auth, id), []);
      review({ id, owner, count: preview.items.length });
    });
  const accept = () =>
    run(async () => {
      if (!pick || !auth || latest.current) return;
      const result = await syncSharedList(sharedRows(auth, pick.id), []);
      const next: Trip = {
        id: pick.id,
        device: newId(),
        account: auth.account,
        journal: result.journal,
        mark: result.mark,
        synced: result.journal.length,
      };
      await list.replace(next);
      review(undefined);
    });
  const forget = () =>
    run(async () => {
      if (
        !confirm(
          pending
            ? 'Discard pending changes and forget this shopping list on this device?'
            : 'Forget this list and account on this device? The sheet stays in Drive.',
        )
      )
        return;
      await list.replace();
      if (!week) {
        end();
        localStorage.removeItem(setupKey);
      }
    });
  const chooseDay = () =>
    run(async () => {
      if (!auth) return;
      const id = await choose(config, auth);
      if (!id) return;
      await checkSheet(auth, id, 'personal');
      const snapshot = await syncDay(dayRows(auth, id), []);
      previewDay({ ...snapshot, id, account: auth.account, pending: [] });
    });
  const acceptDay = () =>
    run(async () => {
      if (!auth || !preview || preview.account !== auth.account || week) return;
      await calendar.replace(preview);
      previewDay(undefined);
    });
  const forgetDay = () =>
    run(async () => {
      if (
        !confirm(
          calendar.pending
            ? 'Discard pending checkmarks and forget this week on this device?'
            : 'Forget this personal sheet on this device? The sheet stays in Drive.',
        )
      )
        return;
      await calendar.replace();
      if (!trip) {
        end();
        localStorage.removeItem(setupKey);
      }
    });
  const fileError = personal ? calendar.error : list.error;
  const setup = configReady && !auth && (
    <>
      {!shared && (
        <details open={setupOpen} onToggle={(e) => setSetupOpen(e.currentTarget.open)}>
          <summary>Google setup</summary>
          <p>
            Use the Web client for this site. Only enter public settings. Never enter a client secret.
          </p>
          <label>
            Web client ID
            <input
              disabled={working}
              autoComplete="off"
              autoCapitalize="none"
              spellcheck={false}
              value={config.clientId}
              onInput={(e) => setSettings({ ...config, clientId: e.currentTarget.value.trim() })}
            />
          </label>
          <label>
            Picker browser key
            <input
              disabled={working}
              autoComplete="off"
              autoCapitalize="none"
              spellcheck={false}
              value={config.apiKey}
              onInput={(e) => setSettings({ ...config, apiKey: e.currentTarget.value.trim() })}
            />
          </label>
          {config.clientId && !validClient(config.clientId) && (
            <p role="alert">Use a Web client ID ending in .apps.googleusercontent.com.</p>
          )}
          {config.apiKey && !validPickerKey(config.apiKey) && (
            <p role="alert">
              Use a restricted 39-character browser key beginning with AIza. Remove any private value.
            </p>
          )}
          <GoogleAddresses forApp="lists" />
        </details>
      )}
      {!shared && validClient(config.clientId) && (
        <small>Project {projectNumber(config.clientId)} · Check with the owner before signing in.</small>
      )}
      <button disabled={working || !browserProject(config)} onClick={login}>
        Continue with Google
      </button>
      {shared && !settings ? (
        <>
          <small>Connect to the internet to finish setting up Google sign-in.</small>
          <button class="minimal" onClick={retrySetup}>
            Retry sign-in setup
          </button>
        </>
      ) : (
        <small>
          {network
            ? 'Choose an account to access files you create or select. Google sessions expire. Your offline data stays in this browser.'
            : 'This browser reports it is offline. Try signing in when your connection returns.'}
        </small>
      )}
      {shared && (
        <small>
          <a href="https://craigbaker.dev/familycalendar/privacy" target="_blank" rel="noreferrer">
            Privacy policy
          </a>
        </small>
      )}
    </>
  );
  return (
    <>
      <header>
        <Icon name="Lists" /> Family Calendar
      </header>
      <nav aria-label="Family lists">
        <button aria-pressed={!personal} onClick={() => view(false)} disabled={working}>
          <Icon name="Lists" />
          Groceries
        </button>
        <button aria-pressed={personal} onClick={() => view(true)} disabled={working}>
          <Icon name="Family" />
          My day
        </button>
      </nav>
      {!configReady && !trip && !week && <p role="status">Loading sign-in settings…</p>}
      {(error || fileError) && <p role="alert">{error || fileError}</p>}
      <div hidden={personal}>
        {trip ? (
          <>
            <Shopping
              view={{
                household: 'Shared in Drive',
                person: 'Shopping',
                groceries: {
                  name: 'Groceries',
                  id: 'groceries',
                  note: '',
                  items: reconcile(trip.journal).items,
                },
              }}
              onChange={edit}
              status={status}
            />
            {failed && <p role="alert">Storage full or unavailable. Keep this tab open until synced.</p>}
            <footer class="row">
              <small>{offline && !saving && !failed ? 'Available offline' : 'Keep this tab open'}</small>
              {auth && (
                <button class="minimal" onClick={list.refresh} disabled={!network || syncing}>
                  Sync now
                </button>
              )}
            </footer>
            {!personal && setup}
            <details>
              <summary>Sharing &amp; account</summary>
              <p>
                Only grocery changes travel through this file. All editors can see its history and change
                its contents. In Drive, keep access restricted and invite trusted people as editors.
              </p>
              <a
                target="_blank"
                rel="noreferrer"
                href={'https://docs.google.com/spreadsheets/d/' + trip.id + '/edit'}
              >
                Open sheet to manage sharing
              </a>
              <small>
                To connect the display, paste this sheet link in Google Drive settings on Windows. The
                display must use the owner’s account.
              </small>
              <label>
                Shopping sheet link
                <input
                  readOnly
                  onFocus={(e) => e.currentTarget.select()}
                  value={'https://docs.google.com/spreadsheets/d/' + trip.id + '/edit'}
                />
              </label>
              {auth && (
                <button class="minimal" onClick={end}>
                  End Google session
                </button>
              )}
              <button class="minimal" disabled={working || saving || syncing} onClick={forget}>
                Forget shopping list
              </button>
            </details>
          </>
        ) : (
          <section>
            <div class="eyebrow">Shopping together</div>
            <h1>{pick ? 'Before you join' : 'Your groceries, anywhere'}</h1>
            {pick ? (
              <>
                <p>
                  {pick.owner ? 'Your sheet' : 'Shared with you'} · {pick.count} items
                </p>
                <p>
                  This device will keep an offline copy. Every editor can read and change the list,
                  including past purchases.
                </p>
                <button disabled={!auth || working} onClick={accept}>
                  Use this shopping sheet
                </button>
                <button disabled={working} class="minimal" onClick={() => review(undefined)}>
                  Choose another
                </button>
              </>
            ) : (
              <>
                <p>
                  Open the same shopping sheet from two phones. The display can stay asleep. Add this
                  page to your home screen before signing in.
                </p>
                {auth ? (
                  <>
                    <button disabled={working || !config.apiKey} onClick={() => open(false)}>
                      Choose shopping sheet
                    </button>
                    {!config.apiKey && <p>A browser key is needed to choose a shared sheet.</p>}
                    <button class="minimal" disabled={working} onClick={() => open(true)}>
                      Create shopping sheet
                    </button>
                    <button class="minimal" disabled={working} onClick={end}>
                      Use another account
                    </button>
                    <small>
                      Only groceries belong in this file. Invite other people through Drive after you
                      open it.
                    </small>
                  </>
                ) : (
                  !personal && setup
                )}
              </>
            )}
          </section>
        )}
      </div>
      <div hidden={!personal}>
        {week ? (
          <>
            <Personal week={week} status={calendar.status} commit={calendar.commit} />
            {calendar.failed && (
              <p role="alert">Can’t save on this device. Keep this tab open until synced.</p>
            )}
            <footer class="row">
              <small>
                {offline && !calendar.saving && !calendar.failed
                  ? 'Available offline'
                  : 'Keep this tab open'}
              </small>
              {auth && (
                <button
                  class="minimal"
                  disabled={!network || calendar.syncing}
                  onClick={calendar.refresh}
                >
                  Sync now
                </button>
              )}
            </footer>
            {personal && setup}
            <details>
              <summary>Personal sheet &amp; account</summary>
              <p>
                The owner chooses what to publish on the Windows display. Remove editor access in Drive
                to stop sharing. Copies already on another device will remain there.
              </p>
              {auth && (
                <button class="minimal" onClick={end}>
                  End Google session
                </button>
              )}
              <button
                class="minimal"
                disabled={working || calendar.saving || calendar.syncing}
                onClick={forgetDay}
              >
                Forget personal sheet
              </button>
            </details>
          </>
        ) : (
          <section>
            <div class="eyebrow">My day</div>
            <h1>{preview ? 'Save this week?' : 'Your week, on hand'}</h1>
            {preview ? (
              <>
                <p>
                  This phone will keep a copy of assigned chores
                  {preview.plan.meals ? ' and the meal plan' : ''}. You and the owner can change
                  checkmarks.
                </p>
                <strong>
                  {preview.plan.days[0].day} · {preview.plan.days[0].chores.length} chores on the first
                  day
                </strong>
                <button disabled={!auth || working} onClick={acceptDay}>
                  Keep my week on this phone
                </button>
                <button class="minimal" disabled={working} onClick={() => previewDay(undefined)}>
                  Choose another
                </button>
              </>
            ) : (
              <>
                <p>
                  Ask the owner to share your personal sheet from Google Drive settings on the display.
                  Check off chores even when the display is asleep.
                </p>
                {auth ? (
                  <>
                    <button disabled={working || !config.apiKey} onClick={chooseDay}>
                      Choose personal sheet
                    </button>
                    {!config.apiKey && <p>Set up a Picker browser key to choose your sheet.</p>}
                    <button class="minimal" disabled={working} onClick={end}>
                      End Google session
                    </button>
                  </>
                ) : (
                  personal && setup
                )}
              </>
            )}
          </section>
        )}
      </div>
      {working && <p aria-live="polite">Waiting for Google…</p>}
    </>
  );
}

const root = document.getElementById('shop')!;
render(<p>Opening Family lists…</p>, root);
async function start() {
  if (!navigator.locks) throw Error();
  await navigator.locks.request('family-shopping', { ifAvailable: true }, async (lock) => {
    if (!lock) {
      render(
        <section>
          <h1>Groceries are open</h1>
          <p>Use the other tab or close it and reload this page.</p>
        </section>,
        root,
      );
      return;
    }
    const store = await shoppingStore();
    try {
      const current = await store.read();
      const week = await store.week();
      if (current && week && current.account !== week.account) throw Error();
      render(<Shop store={store} initial={current} initialWeek={week} />, root);
      await new Promise<void>((resolve) =>
        window.addEventListener('pagehide', () => resolve(), { once: true }),
      );
      render(null, root);
    } finally {
      store.close();
    }
  });
}
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
void start().catch(() =>
  render(
    <section>
      <h1>Cannot open this copy</h1>
      <p>
        Use a current browser with storage enabled. Keep any pending changes on this device while you
        recover access.
      </p>
    </section>,
    root,
  ),
);
