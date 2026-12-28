import { render, type ComponentChildren } from 'preact';
import {
  useCallback,
  useEffect,
  useErrorBoundary,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/hooks';
import {
  AppContext,
  type ActiveApp,
  type CalendarView,
  type Page,
  type PlannerView,
  type Session,
} from './context.ts';
import { googleEvents } from './domain/google-calendar.ts';
import { useGoogle } from './google.ts';
import { useUpdates } from './updates.ts';
import { forgetDriveFolder, useDrive } from './drive.ts';
import { useWeather } from './weather.ts';
import { usePhoneRequests, usePhones } from './companion/access.ts';
import { useVoice } from './voice.ts';
import { VoicePanel } from './views/VoicePanel.tsx';
import { useClock, useIdle } from './clock.ts';
import { dayNumber, duringHours } from './domain/dates.ts';
import { groceryId, parseCalendar, validated, type Dashboard, type Mutation } from './domain/model.ts';
import { groceryState, recordGroceryEdits } from './domain/grocery-sync.ts';
import { demoCalendar } from './domain/seed.ts';
import { host, type Workspace } from './host.ts';
import { Button, IsTopDialog, Nav } from './ui.tsx';
import { Home } from './views/Home.tsx';
import { WeatherBanner } from './views/Weather.tsx';
import { Calendar } from './views/Calendar.tsx';
import { Lists } from './views/Lists.tsx';
import { Family } from './views/Family.tsx';
import { Meals } from './views/Meals.tsx';
import { PhotoFrame } from './views/Photos.tsx';
import { Recovery } from './views/Recovery.tsx';
import { Guide } from './views/Guide.tsx';
import { Setup } from './views/Settings.tsx';
import { FinishSetup } from './views/FirstRun.tsx';
import { Admin } from './views/Admin.tsx';
import './styles/base.css';
import './styles/home.css';
import './styles/calendar.css';
import './styles/lists.css';
import './styles/family.css';
import './styles/meals.css';
import './styles/photos.css';
import './styles/settings.css';
import './styles/pickers.css';
import './styles/responsive.css';
import './styles/weather.css';

type DialogEntry = { id: number; content: ComponentChildren };
type Frame = 'manual' | 'idle' | null;

function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

async function load(workspace: Workspace) {
  const content = await host('open', { workspace });
  if (content !== null) return parseCalendar(content);
  if (workspace !== 'demo') throw new Error('The household calendar file is missing.');
  const demo = demoCalendar();
  await host('save', { workspace, content: JSON.stringify(demo) });
  return demo;
}

function Root() {
  const phones = usePhones();
  const [session, setSession] = useState<Session>();
  const [failure, setFailure] = useState<{ message: string; workspace?: Workspace }>();
  const [error] = useErrorBoundary();
  const boot = useCallback(async (requested?: Workspace) => {
    let workspace = requested;
    try {
      const status = await host('status');
      workspace = requested ?? status.workspace;
      const data = await load(workspace);
      if (status.workspace !== workspace) await host('activate', { workspace });
      setSession({ ...status, workspace, data });
      setFailure(undefined);
      if (status.resumeSharing) void phones.resume();
    } catch (reason) {
      setFailure({ message: describe(reason), workspace });
    }
  }, []);
  useEffect(() => {
    void boot();
  }, []);
  if (error) {
    return (
      <div class="center-screen">
        <div class="panel">
          <h1>Family Calendar needs to reload</h1>
          <p>{describe(error)}</p>
          <Button kind="primary" onClick={() => location.reload()}>
            Reload saved calendar
          </Button>
        </div>
      </div>
    );
  }
  if (failure)
    return (
      <Recovery
        key={failure.workspace}
        {...failure}
        openProfile={boot}
        beforeRestore={() => {
          if (failure.workspace === 'family') {
            phones.forget();
            forgetDriveFolder();
          }
        }}
        retry={() => boot(failure.workspace)}
        back={session ? () => setFailure(undefined) : undefined}
      />
    );
  if (!session)
    return (
      <div class="center-screen">
        <img alt="Opening Family Calendar" width="88" src="assets/icon.svg" />
      </div>
    );
  return (
    <DashboardApp
      key={session.workspace}
      phones={phones}
      session={session}
      setSession={setSession}
      openProfile={boot}
    />
  );
}

function DashboardApp({
  phones,
  session,
  setSession,
  openProfile,
}: {
  phones: ActiveApp['phones'];
  session: Session;
  setSession: (value: Session) => void;
  openProfile: (workspace: Workspace) => Promise<void>;
}) {
  const { workspace, data } = session;
  // Dialog callbacks can outlive their render. A save must start with the
  // committed household, including phone edits received while a dialog was open.
  const committed = useRef(session);
  committed.current = session;
  const { day: today, time } = useClock();
  const voice = useVoice(workspace);
  const google = useGoogle(workspace, data.members);
  const weather = useWeather(workspace === 'family');
  const schedule = useMemo(
    () =>
      workspace === 'demo' ? data : { ...data, events: googleEvents(google.sources, data.members) },
    [workspace, data, google.sources],
  );
  const { startView, startExpanded, keepAwake, displayHours } = data.preferences;
  const [page, setPage] = useState<Page>(startView === 'Home' ? 'Home' : 'Calendar');
  const [calendar, setCalendar] = useState<CalendarView>({
    day: today,
    preferredDay: dayNumber(today),
    mode: startView === 'Home' ? 'Month' : startView,
    expanded: startExpanded && startView !== 'Home',
  });
  const [planner, setPlanner] = useState<PlannerView>({ day: today, slot: 'Dinner' });
  const [listId, setList] = useState(groceryId);
  const [dialogs, setDialogs] = useState<DialogEntry[]>([]);
  const dialogId = useRef(0);
  const [frame, setFrame] = useState<Frame>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(
    session.interrupted
      ? 'The display restarted during an edit. Check your last change against the saved calendar.'
      : '',
  );
  const [busy, setBusy] = useState(false);
  const inProgress = useRef(false);
  const nextView = useRef<() => void>();
  const toastTimer = useRef<number>();
  const previousDate = useRef(today);
  const showIdle = useCallback(() => setFrame('idle'), []);

  useIdle(data.preferences.idleMinutes, !!frame || !!dialogs.length || busy || !!error, showIdle);

  const updates = useUpdates(time, !!dialogs.length || busy || google.refreshing);
  const requestDisplay = session.fullscreen && keepAwake && duringHours(time, displayHours);
  useEffect(() => {
    void host('awake', { value: requestDisplay }).catch((reason) => setError(describe(reason)));
  }, [requestDisplay]);
  // A failed switch to another calendar can leave the recovery screen open.
  // It has no display schedule of its own.
  useEffect(
    () => () => {
      void host('awake', { value: false }).catch(() => {});
    },
    [],
  );

  useEffect(() => {
    const old = previousDate.current;
    if (old === today) return;
    previousDate.current = today;
    setCalendar((c) => (c.day === old ? { ...c, day: today, preferredDay: dayNumber(today) } : c));
    setPlanner((p) => (p.day === old ? { ...p, day: today } : p));
  }, [today]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // A confirmation belongs to the completed action, not the next screen.
  // It must not reappear after another dialog or obscure the next target.
  useLayoutEffect(() => {
    if (!notice) return;
    const clear = () => {
      clearTimeout(toastTimer.current);
      setNotice('');
    };
    window.addEventListener('pointerdown', clear, true);
    window.addEventListener('keydown', clear, true);
    return () => {
      window.removeEventListener('pointerdown', clear, true);
      window.removeEventListener('keydown', clear, true);
    };
  }, [notice]);

  const notify = (message: string) => {
    clearTimeout(toastTimer.current);
    setNotice(message);
    toastTimer.current = window.setTimeout(() => setNotice(''), 2800);
  };

  const task = async (operation: () => Promise<void>) => {
    if (inProgress.current) return false;
    inProgress.current = true;
    nextView.current = undefined;
    setBusy(true);
    setError('');
    let show: (() => void) | undefined;
    try {
      await operation();
      show = nextView.current;
      return true;
    } catch (reason) {
      setError(describe(reason));
      return false;
    } finally {
      inProgress.current = false;
      setBusy(false);
      show?.();
    }
  };

  const change = (mutate: Mutation, message?: string, launchFullscreen?: boolean) =>
    task(async () => {
      // The UI only acknowledges a save after Windows has committed the file.
      const current = committed.current;
      const draft = structuredClone(current.data);
      const journal = draft.groceryJournal;
      await mutate(draft);
      if (
        journal === draft.groceryJournal &&
        (journal || (workspace === 'family' && phones.devices.length))
      ) {
        const before = groceryState(current.data);
        const items = draft.lists.find((list) => list.id === groceryId)!.items;
        const changes = recordGroceryEdits(before, 'wall', items);
        if (changes.length > before.journal.length) draft.groceryJournal = changes;
      }
      const next = validated(draft);
      await host('save', { workspace, content: JSON.stringify(next), launchFullscreen });
      committed.current = {
        ...current,
        data: next,
        launchFullscreen: launchFullscreen ?? current.launchFullscreen,
      };
      setSession(committed.current);
      if (message) notify(message);
    });

  const drive = useDrive(
    workspace === 'family' ? google.driveKey : null,
    data,
    change,
    busy,
    today,
    google.shoppingSheet,
    google.personal,
  );
  const switchTo = async (target: Workspace, initial?: Dashboard) => {
    if (phones.address && (target === 'demo' || !initial || workspace === 'family')) await phones.stop();
    if (!initial) return openProfile(target);
    if (target === 'family') {
      phones.forget();
      drive.detach();
    }
    const next = validated(initial);
    await host('save', { workspace: target, content: JSON.stringify(next) });
    if (target !== workspace) await host('activate', { workspace: target });
    setSession({ ...session, workspace: target, data: next, interrupted: false });
    if (target === workspace) {
      setDialogs([]);
      setList(groceryId);
      setCalendar({ day: today, preferredDay: dayNumber(today), mode: 'Month', expanded: false });
      setPlanner({ day: today, slot: 'Dinner' });
      setPage('Home');
    }
  };

  const open: ActiveApp['open'] = (content) => {
    setError('');
    const entry = { id: ++dialogId.current, content };
    setDialogs((stack) => [...stack, entry]);
  };
  const replace: ActiveApp['replace'] = (content) => {
    setError('');
    const entry = { id: ++dialogId.current, content };
    setDialogs((stack) => [...stack.slice(0, -1), entry]);
  };
  const close = (levels = 1) => {
    setError('');
    setDialogs((stack) => stack.slice(0, -levels));
  };
  const closeAll = () => {
    setError('');
    setDialogs([]);
  };
  // Creating the household switches out of Demo and starts this component
  // again, which moves first-run setup on to its second step.
  useEffect(() => {
    if (session.firstRun) open(<Admin>{workspace === 'family' ? <FinishSetup /> : <Setup />}</Admin>);
  }, []);
  const finishSetup = () =>
    void task(async () => {
      await host('finishSetup');
      setSession({ ...committed.current, firstRun: false });
      closeAll();
    });
  const go: ActiveApp['go'] = (next, where = {}) => {
    // Someone can check off a chore and tap a menu button before Windows has
    // saved it. Open that view right after the save. Stay here if it fails.
    if (inProgress.current) {
      nextView.current = () => go(next, where);
      return;
    }
    closeAll();
    if (next === 'Photos') {
      setFrame('manual');
      return;
    }
    setFrame(null);
    if (next === 'Calendar') {
      const day = where.day || calendar.day;
      setCalendar({
        ...calendar,
        day,
        preferredDay: dayNumber(day),
        mode: where.mode || calendar.mode,
        expanded: false,
        person: page === 'Calendar' ? calendar.person : undefined,
      });
    }
    if (next === 'Meals') {
      setPlanner({
        day: where.day || (page === next ? planner.day : today),
        slot: where.slot || 'Dinner',
      });
    }
    if (where.listId) setList(where.listId);
    setPage(next);
  };
  const toggleFullscreen = () => {
    void task(async () => {
      const fullscreen = await host('fullscreen', { value: !session.fullscreen });
      setSession({ ...session, fullscreen });
    });
  };

  const wide = page === 'Calendar' && calendar.expanded;
  useLayoutEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (frame === 'idle' || event.repeat || event.defaultPrevented) return;
      if (event.key === 'F11') {
        event.preventDefault();
        toggleFullscreen();
      }
      if (event.key === 'F1' && !frame && !dialogs.length) {
        event.preventDefault();
        open(<Guide />);
      }
      if (event.key === 'Escape' && !frame && !dialogs.length) {
        if (wide) setCalendar((c) => ({ ...c, expanded: false }));
        else if (session.fullscreen) toggleFullscreen();
      }
    };
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  });

  const value: ActiveApp = {
    ...session,
    voice,
    phones,
    setAdminPin: (adminPin) => setSession({ ...session, adminPin }),
    setDedicated: (dedicated) =>
      setSession({
        ...committed.current,
        dedicated,
        launchFullscreen: dedicated || committed.current.launchFullscreen,
      }),
    finishSetup,
    weather,
    google,
    drive,
    updates,
    album: [
      ...data.photos,
      ...google.photos
        .filter((item) => !data.photos.some((p) => p.id === item.id))
        .map((p) => ({ ...p, google: true })),
    ],
    schedule,
    today,
    time,
    page,
    calendar,
    planner,
    listId,
    busy,
    error,
    setError: (reason) => setError(describe(reason)),
    setCalendar,
    setPlanner,
    setList,
    toggleFullscreen,
    go,
    open,
    replace,
    close,
    closeAll,
    notify,
    change,
    task,
    switchTo,
  };
  usePhoneRequests(value);
  const Screen = { Home, Calendar, Lists, Meals, Family, Photos: Home }[page];
  return (
    <AppContext.Provider value={value}>
      <WeatherBanner />
      <div class={'dashboard screen-' + page.toLowerCase() + (wide ? ' expanded' : '')}>
        <Screen />
        {!wide && <Nav>{voice.enabled && !dialogs.length && !frame && <VoicePanel />}</Nav>}
      </div>
      {dialogs.map(({ id, content }, index) => (
        <IsTopDialog.Provider key={id} value={index === dialogs.length - 1}>
          {content}
        </IsTopDialog.Provider>
      ))}
      {notice && !dialogs.length && !frame && (
        <div class="toast" role="status">
          {notice}
        </div>
      )}
      {error && !dialogs.length && (
        <div class="toast error" role="alert">
          {error}
          <Button label="Dismiss error" kind="text" icon="close" onClick={() => setError('')} />
        </div>
      )}
      {frame && <PhotoFrame idle={frame === 'idle'} dismiss={() => setFrame(null)} />}
    </AppContext.Provider>
  );
}

const root = document.getElementById('app')!;
root.replaceChildren();
render(<Root />, root);
