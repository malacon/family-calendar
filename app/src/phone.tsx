import { render } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import {
  readTrip,
  type PhoneRequest,
  type PhoneResponse,
  type SharedView,
  type PhoneChange,
} from './companion/protocol.ts';
import { Icon } from './icons.tsx';
import { Camera } from './companion/Camera.tsx';
import { exchange } from './companion/client.ts';
import { Checklist } from './companion/Checklist.tsx';
import { Setup } from './companion/Setup.tsx';
import { Shopping } from './companion/Shopping.tsx';
import { AddChore } from './companion/AddChore.tsx';
import { recordGroceryEdits } from './domain/grocery-sync.ts';
import type { ListItem } from './domain/model.ts';
import { fmt } from './domain/dates.ts';
import './styles/phone.css';

const identity = 'family-calendar.browser';
const cacheKey = 'family-calendar.trip.v1';
const installing = 'family-calendar.install';
const standalone =
  (navigator as Navigator & { standalone?: boolean }).standalone ||
  matchMedia('(display-mode: standalone)').matches;
// A phone can forget while offline, when Windows cannot clear its HttpOnly
// ticket. This non-secret opt-out also follows a newly added icon.
function blockIconTransfer(block: boolean) {
  const secure = location.protocol === 'https:';
  document.cookie =
    (secure ? '__Host-' : '') +
    'family-icon-blocked=1; Path=/; SameSite=Strict; Max-Age=' +
    (block ? '86400' : '0') +
    (secure ? '; Secure' : '');
}

function IconHelp() {
  return standalone ? (
    <details>
      <summary>Already paired in a browser?</summary>
      <p>
        Keep your pairing on Windows. Open the original browser on home Wi-Fi, wait for Synced and choose
        Share → Add to Home Screen again. Open the new icon while sharing is on.
      </p>
      <small>Keep any older copy with unsent changes until those changes sync.</small>
    </details>
  ) : (
    <details>
      <summary>Add to Home Screen</summary>
      <p>
        Wait for Synced. In Chrome on iPhone, tap Share → Add to Home Screen → Add. In other browsers,
        look for Add to Home Screen or Install.
      </p>
      <small>
        Open the new icon now on home Wi-Fi while the display is sharing. On iOS 17.2 or later, the icon
        can use this browser’s pairing.
      </small>
    </details>
  );
}

function withPending(view: SharedView, changes: PhoneChange[]) {
  const items = new Map(view.groceries.items.map((item) => [item.id, item]));
  let clock = view.clock;
  let choreClock = view.choreClock;
  const chores = view.chores.map((c) => ({ ...c }));
  for (const change of changes) {
    if (change.kind === 'chore') {
      choreClock = Math.max(choreClock, change.n);
      const row = chores.find((c) => c.id === change.id);
      if (row && change.day === view.today) row.done = change.done;
      continue;
    }
    clock = Math.max(clock, change.n);
    const item = change.item;
    if (change.kind === 'add') items.set(item.id, change.item);
    if (change.kind === 'remove') items.delete(item.id);
    if (change.kind === 'edit' && items.has(item.id))
      items.set(item.id, { ...items.get(item.id)!, ...item });
  }
  return {
    ...view,
    clock,
    choreClock,
    chores,
    groceries: { ...view.groceries, items: [...items.values()] },
  };
}

function Phone() {
  const [token, setToken] = useState(() => localStorage.getItem(identity));
  const [launch, setLaunch] = useState(() =>
    standalone && !token && !localStorage.getItem(cacheKey)
      ? (localStorage.getItem(installing) ?? crypto.randomUUID())
      : null,
  );
  const [cached] = useState(() => (token ? readTrip(localStorage.getItem(cacheKey)) : undefined));
  const [damaged, setDamaged] = useState(!!cached?.damaged);
  const [screen, setScreen] = useState<PhoneResponse | undefined>(cached?.view);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, queue] = useState<PhoneChange[]>(cached?.pending ?? []);
  const [page, show] = useState<'shopping' | 'chores' | 'photos' | 'settings'>('shopping');
  const [sending, lock] = useState(false);
  const [disconnected, offline] = useState(!navigator.onLine);
  const [verified, verify] = useState(!cached);
  const [installed, install] = useState(false);
  const [saved, persisted] = useState(false);
  useEffect(() => {
    const lostConnection = () => offline(true);
    window.addEventListener('offline', lostConnection);
    return () => window.removeEventListener('offline', lostConnection);
  }, []);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const active = () => install(Boolean(navigator.serviceWorker.controller));
    active();
    navigator.serviceWorker.addEventListener('controllerchange', active);
    void navigator.serviceWorker.register('/phone-worker.js').catch(() => {});
    return () => navigator.serviceWorker.removeEventListener('controllerchange', active);
  }, []);
  useLayoutEffect(() => {
    if (screen?.status !== 'ready') return;
    try {
      localStorage.setItem(
        cacheKey,
        JSON.stringify({
          view: { ...screen, agenda: undefined, setupAccess: undefined, reader: undefined },
          pending,
        }),
      );
      persisted(true);
    } catch {
      persisted(false);
    }
  }, [screen, pending]);
  const forget = () => {
    localStorage.removeItem(identity);
    localStorage.removeItem(cacheKey);
    setToken(null);
    queue([]);
    setScreen(undefined);
    setName('');
    show('shopping');
    lock(false);
    persisted(false);
  };
  const unpair = async () => {
    if (!token) return;
    setBusy(true);
    let revoked = false;
    try {
      const result = await exchange({ action: 'forget', token });
      revoked = result.status === 'saved' || result.status === 'denied';
    } catch {
      // This phone can still forget its own copy without a connection.
    }
    forget();
    setBusy(false);
    setError(
      revoked ? '' : 'Forgot this browser. To finish removing access, revoke the device on the display.',
    );
    if (!revoked) blockIconTransfer(true);
  };
  const edit = (view: SharedView, items: ListItem[]) => {
    const changes = recordGroceryEdits(
      { items: view.groceries.items, clock: view.clock, journal: [] },
      view.device,
      items,
    );
    queue((old) => [...old, ...changes]);
  };
  const send = async (request: PhoneRequest) => {
    setBusy(true);
    try {
      // Save the new writer before Windows consumes the single-use ticket.
      if (request.action === 'install') localStorage.setItem(installing, request.token);
      const result = await exchange(request);
      offline(!navigator.onLine);
      verify(true);
      if (request.action === 'addChore' && result.status === 'changed') return 'changed';
      if (result.status === 'invalid' || result.status === 'retry') {
        setError(
          result.status === 'retry'
            ? 'The display is busy. Try again.'
            : 'Check your details and try again.',
        );
        return;
      }
      setError('');
      if (request.action === 'install') {
        if (result.status === 'ready') {
          localStorage.setItem(identity, request.token);
          setToken(request.token);
          setScreen(result);
        }
        localStorage.removeItem(installing);
        setLaunch(null);
        return;
      }
      if (
        result.status === 'closed' &&
        request.action !== 'pair' &&
        (screen?.status === 'ready' || pending.length)
      ) {
        offline(true);
        setError('Sharing is off. Resume sharing on the display.');
        return;
      }
      if (result.status === 'denied' || result.status === 'closed') {
        setError(
          result.status === 'closed'
            ? 'Open pairing on the display and try again.'
            : 'This device isn’t paired. Ask to connect again.',
        );
        if (request.action !== 'pair') forget();
        return;
      }
      if (request.action === 'pair') {
        blockIconTransfer(false);
        localStorage.setItem(identity, request.token);
        setToken(request.token);
      }
      if (request.action === 'sync' && result.status === 'ready')
        queue((old) => old.slice(request.changes.length));
      setScreen(result);
      if (request.action === 'addChore' && result.status === 'ready') return 'ready';
    } catch {
      verify(true);
      if (request.action === 'install')
        setError(
          'Keep this icon. Check home Wi-Fi and start sharing on the display. We’ll retry automatically.',
        );
      else if (screen?.status === 'ready' || (token && pending.length)) offline(true);
      else setError('Couldn’t reach the display. Check sharing and your connection.');
      if (request.action === 'addChore') return 'unconfirmed';
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if ((!token && !launch) || busy || damaged || screen?.status === 'setup') return;
    const changes = pending.slice(0, 50);
    const poll = () => {
      if (launch) void send({ action: 'install', token: launch });
      else if (token)
        void send(changes.length ? { action: 'sync', token, changes } : { action: 'open', token });
    };
    let timer = window.setTimeout(
      poll,
      !verified
        ? 0
        : error || disconnected
          ? 5000
          : changes.length
            ? 100
            : screen?.status === 'ready'
              ? 5000
              : screen
                ? 1000
                : 0,
    );
    const resume = () => {
      // Check in on return without resetting a still-valid setup session.
      if (document.hidden || !navigator.onLine) return;
      clearTimeout(timer);
      timer = window.setTimeout(poll, 0);
    };
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [token, launch, busy, screen, error, pending, disconnected, verified, damaged]);
  const view = screen?.status === 'ready' ? withPending(screen, pending) : null;
  const day = page === 'chores' ? view : null;
  // Keep an unfinished form only in memory for the same temporary grant.
  // A short outage hides it. Expiration, revocation or a new grant discards it.
  const grant = view?.setupAccess;
  // A busy response does not reauthorize live-only details after an outage.
  const live = !disconnected && verified && !error;
  const setup = grant && live;
  useEffect(() => {
    if (setup && location.hash === '#google') {
      show('settings');
      history.replaceState(null, '', '/');
    }
  }, [!!setup]);
  const finish = () => {
    setScreen((current) =>
      current?.status === 'ready' && current.setupAccess?.session === grant?.session
        ? { ...current, setupAccess: undefined }
        : current,
    );
  };
  useEffect(() => {
    if (!grant) return;
    const alarm = window.setTimeout(finish, grant.remainingMs);
    return () => clearTimeout(alarm);
  }, [grant]);
  useEffect(() => {
    if (!setup && page === 'settings') show('shopping');
  }, [setup, page]);
  useEffect(() => {
    if (page === 'photos' && !view?.photos) show('shopping');
  }, [page, view?.photos]);
  const status = disconnected
    ? pending.length
      ? 'Offline · ' + pending.length + ' pending'
      : 'Offline'
    : !verified
      ? 'Connecting…'
      : error
        ? pending.length
          ? pending.length + ' pending'
          : 'Waiting for display'
        : pending.length
          ? 'Saving…'
          : 'Synced';
  return (
    <>
      <header>
        <img src="/icon.svg" width="38" height="38" alt="" />
        Family Calendar
        {setup && (
          <button
            class="minimal setup-link"
            aria-label="Household setup"
            onClick={() => show('settings')}
          >
            <Icon name="settings" />
            Setup
          </button>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {token && screen?.status === 'setup' ? (
        <Setup busy={busy} save={(details) => void send({ action: 'create', token, ...details })} />
      ) : view ? (
        <>
          <nav aria-label="Companion">
            <button aria-pressed={page === 'shopping'} onClick={() => show('shopping')}>
              <Icon name="basket" />
              Shopping
            </button>
            <button aria-pressed={page === 'chores'} onClick={() => show('chores')}>
              <Icon name="Lists" />
              My day
            </button>
            {view.photos && (
              <button aria-pressed={page === 'photos'} onClick={() => show('photos')}>
                <Icon name="Photos" />
                Photos
              </button>
            )}
          </nav>
          {view.photos && token && (
            <div hidden={page !== 'photos'}>
              <Camera
                token={token}
                offline={disconnected}
                reader={live ? view.reader : undefined}
                lock={lock}
              />
            </div>
          )}
          {grant && token && (
            <div hidden={page !== 'settings' || !setup}>
              <Checklist
                photos={view.photos}
                key={grant.session}
                progress={grant}
                token={token}
                finish={finish}
              />
            </div>
          )}
          <div hidden={page !== 'shopping'}>
            <Shopping view={view} onChange={(items) => edit(view, items)} status={status} />
          </div>
          {token && (
            <section class="shopping" hidden={!day}>
              {day && (
                <>
                  <div class="eyebrow">{day.household}</div>
                  <h1>{day.person}’s day</h1>
                  <div class="row shopping-info">
                    <span>{fmt(day.today)}</span>
                    <span role="status">{status}</span>
                  </div>
                </>
              )}
              {!!day?.meals?.length && (
                <>
                  <h2>Meals</h2>
                  {day.meals.map((meal, i) => (
                    <div class="day-plan" key={i}>
                      <small>{meal.when}</small>
                      <strong>{meal.title}</strong>
                    </div>
                  ))}
                </>
              )}
              {day?.agenda && live && (
                <>
                  <h2>Schedule</h2>
                  {!day.agenda.length && <p>No events to show.</p>}
                  {day.agenda.map((event, i) => (
                    <div class="day-plan" key={i}>
                      <small>{event.when}</small>
                      <strong>{event.title}</strong>
                    </div>
                  ))}
                </>
              )}
              {/* Keep the draft and its retry ID while switching tabs. */}
              <AddChore
                token={token}
                live={live}
                snapshot={day && screen?.status === 'ready' ? screen : undefined}
                busy={busy}
                save={(chore) => send({ action: 'addChore', token, ...chore })}
              >
                {day?.chores.length === 0 && <p>No chores due for this day.</p>}
                {day?.chores.map((c) => (
                  <label key={c.id} class="row purchase">
                    <input
                      type="checkbox"
                      checked={c.done}
                      onChange={(e) => {
                        const done = e.currentTarget.checked;
                        queue((old) => [
                          ...old,
                          { kind: 'chore', n: day.choreClock + 1, id: c.id, day: day.today, done },
                        ]);
                      }}
                    />
                    <span>{c.title}</span>
                  </label>
                ))}
              </AddChore>
            </section>
          )}
          {!saved && (
            <p role="alert">
              Browser storage is full or disabled. Keep this page open until changes sync.
            </p>
          )}
          <footer class="row">
            <small>{installed && saved ? 'Available offline' : 'Keep this page open'}</small>
            <button
              type="button"
              class="minimal"
              disabled={busy || sending}
              onClick={() => {
                if (
                  confirm(
                    disconnected
                      ? 'Forget this offline copy and discard its unsent changes? Revoke the device on the display to end access.'
                      : 'Forget this pairing for the browser and all linked Home Screen icons? This clears saved lists and unsent changes when each copy connects.',
                  )
                )
                  void unpair();
              }}
            >
              Forget device
            </button>
          </footer>
          {!standalone && page === 'shopping' && <IconHelp />}
        </>
      ) : screen?.status === 'waiting' ? (
        <section>
          <div class="eyebrow">Pair your device</div>
          <h1>Check the display</h1>
          <p>Approve this device only if the codes match.</p>
          <strong aria-label="Pairing code" class="code">
            {screen.code}
          </strong>
          <p>Waiting for approval…</p>
        </section>
      ) : token && damaged ? (
        <section>
          <h1>Check saved groceries</h1>
          <p role="alert">
            This browser’s saved changes are unreadable. The display still has its own copy. Refreshing
            from it discards unsent changes here.
          </p>
          <button
            onClick={() => {
              if (!confirm('Discard unreadable changes and reload from the display?')) return;
              localStorage.removeItem(cacheKey);
              setDamaged(false);
            }}
          >
            Reload from display
          </button>
        </section>
      ) : token && pending.length ? (
        <p role="alert">
          Reconnecting to restore the list. {pending.length} saved change
          {pending.length === 1 ? '' : 's'} waiting on this device.
        </p>
      ) : token || launch ? (
        <p role="status">Connecting…</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send({ action: 'pair', token: crypto.randomUUID(), name });
          }}
        >
          <div class="eyebrow">Phone companion</div>
          <h1>Pair your device</h1>
          {standalone && <IconHelp />}
          <p>
            Keep Phone companion open on the wall display. Give this browser a name you’ll recognize.
          </p>
          <label>
            Device name
            <input
              required
              maxLength={40}
              placeholder="My phone"
              autoComplete="off"
              value={name}
              onInput={(e) => setName(e.currentTarget.value)}
            />
          </label>
          <button disabled={busy || !name.trim()}>
            Request pairing
            <Icon name="next" />
          </button>
          <small>Use a trusted device. This browser will remember your household.</small>
          {!standalone && <IconHelp />}
        </form>
      )}
    </>
  );
}
// A browser is one writer. Reading the saved queue only after taking the
// lock also lets a second tab resume a request that lost its reply.
const root = document.getElementById('phone')!;
async function start() {
  const wait = window.setTimeout(
    () =>
      render(
        <section>
          <h1>Open in another tab</h1>
          <p>Close the other Family Calendar tab to continue here.</p>
        </section>,
        root,
      ),
    250,
  );
  try {
    await navigator.locks.request(identity, async () => {
      clearTimeout(wait);
      localStorage.getItem(identity);
      render(<Phone />, root);
      await new Promise<void>((release) =>
        window.addEventListener('pagehide', () => release(), { once: true }),
      );
      render(null, root);
    });
  } catch {
    clearTimeout(wait);
    render(
      <section>
        <h1>Browser storage needed</h1>
        <p>Use a current browser with site storage enabled to keep your pairing and offline changes.</p>
      </section>,
      root,
    );
  }
}
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
void start();
