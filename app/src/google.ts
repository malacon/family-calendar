import { palette, type Member, type Photo } from './domain/model.ts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { readFeed } from './domain/calendar-feed.ts';
import type { Account, GoogleChange, Source } from './domain/google-calendar.ts';
import { host, type Workspace } from './host.ts';

export type SetupPage =
  | 'project'
  | 'calendar'
  | 'photos'
  | 'drive'
  | 'sheets'
  | 'branding'
  | 'audience'
  | 'scopes'
  | 'clients'
  | 'connections';
type EventSave = {
  key: string;
  change: GoogleChange;
  changeLabel?: boolean;
  memberIds?: string[] | null;
};
export type GoogleCommand =
  | { action: 'finishPhoneColors'; key: string; colors: Record<string, string> }
  | { action: 'connectColors'; email: string; colors: Record<string, string> }
  | { action: 'syncColors'; colors: Record<string, string> }
  | { action: 'stopColors'; key: string }
  | {
      action: 'calendarAccess';
      key: string;
      session: string;
      personId: string;
      email: string;
      sourceKey?: string;
      role?: string;
      version?: string | null;
    }
  | { action: 'forgetRecipient'; key: string; session: string; personId: string }
  | { action: 'endCalendarSetup'; session: string }
  | {
      action: 'createCalendar';
      key: string;
      session: string;
      memberIds: string[];
      name: string;
      timeZone: string;
      editable: boolean;
    }
  | { action: 'createPersonal'; key: string; personId: string; meals: boolean }
  | { action: 'openPersonal' | 'unlinkPersonal'; key: string; file: string }
  | { action: 'shareDrive'; key: string; file?: string }
  | { action: 'shareGoogle'; key: string; keys: string[] }
  | { action: 'linkShopping'; key: string; file: string }
  | { action: 'unlinkShopping'; key: string }
  | { action: 'connectDrive' | 'reconnectDrive' | 'disconnectDrive' | 'openDrive' }
  | { action: 'setupPage'; key: SetupPage }
  | {
      action: 'labelEvent';
      sourceKey: string;
      eventId: string;
      memberIds: string[] | null;
      series?: boolean;
    }
  | { action: 'reassign'; key: string; personId: string }
  | { action: 'removePhoto'; key: string }
  | { action: 'captionPhoto'; key: string; content: string }
  | { action: 'finishPhonePhotos'; keys: string[]; key: string }
  | { action: 'finishPhotos'; keys: string[]; replace: boolean }
  | { action: 'disconnect' | 'hide'; key: string }
  | { action: 'delete'; key: string; change: Pick<GoogleChange, 'id' | 'etag'> }
  | {
      action: 'move';
      key: string;
      destinationKey: string;
      eventId: string;
      series: boolean;
      change: Pick<GoogleChange, 'id' | 'etag'>;
      changeLabel: boolean;
      memberIds?: string[] | null;
    }
  | ({ action: 'create' | 'update' } & EventSave)
  | ({ action: 'updateSeries'; eventId: string } & EventSave)
  | { action: 'status' | 'configure' | 'useIncluded' | 'refresh' }
  | { action: 'connect'; editable: boolean; key?: string }
  | {
      action: 'show';
      key: string;
      editable: boolean;
      memberIds: string[];
      name?: string;
      familyDefault?: boolean;
    }
  | { action: 'addLink'; content: string; name: string; memberIds: string[] };
export type Connections = {
  colorAccounts?: {
    key: string;
    name: string;
    matched: Record<string, string> | null;
    lastSync: string | null;
    issue: string | null;
    reconnect: boolean;
  }[];
  calendarAccess?: { key: string; role: string; version: string | null }[] | null;
  driveKey?: string | null;
  driveFromPhone?: boolean;
  shoppingSheet?: string | null;
  personal?: (import('./domain/day-sheet.ts').DailyLink & { code: string })[] | null;
  configured: boolean;
  // Released builds include Family Calendar's own Google sign-in. A household
  // can still bring a client from its own Google project.
  included?: boolean;
  ownClient?: boolean;
  accounts: Account[];
  photos: Photo[];
  changeError?: string | null;
  warning?: string | null;
};

// Repeating events in a calendar link are worked out here. Google does it for
// a signed-in calendar.
function withEvents(source: Source): Source {
  if (!source.feed) return source;
  const { events, complete } = readFeed(source.key, source.feed);
  const issue = complete ? source.issue : 'This calendar has too many events to show them all.';
  return { ...source, events, issue };
}

export const usesIncluded = (google: Pick<Connections, 'included' | 'ownClient'>) =>
  !!google.included && !google.ownClient;

export function useGoogle(workspace: Workspace, members: Member[]) {
  const [state, setState] = useState<Connections>({ configured: false, accounts: [], photos: [] });
  const [problem, setProblem] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const active = useRef(false);
  const run = useCallback(async (google: GoogleCommand) => {
    active.current = true;
    const background = google.action === 'refresh' || google.action === 'syncColors';
    if (background) setRefreshing(true);
    try {
      const next = await host('google', { google });
      setState(next);
      if (google.action === 'refresh') setRefreshCount((count) => count + 1);
      setProblem(next.warning ?? '');
      if (next.changeError) throw Error(next.changeError);
      return next;
    } finally {
      if (background) setRefreshing(false);
      active.current = false;
    }
  }, []);
  useEffect(() => {
    if (workspace !== 'family') return;
    let disposed = false;
    const refresh = () => {
      if (!disposed && !active.current)
        void run({ action: 'refresh' }).catch((e) => setProblem(e.message));
    };
    void run({ action: 'status' })
      .then((s) => {
        if (s.accounts.length) refresh();
      })
      .catch((e) => setProblem(e.message));
    const timer = window.setInterval(refresh, 10 * 60 * 1000);
    window.addEventListener('online', refresh);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener('online', refresh);
    };
  }, [workspace, run]);
  const calendars = useMemo(() => {
    const shown = (accounts: Account[]) =>
      accounts.flatMap((a) => a.calendars.filter((c) => c.selected).map(withEvents));
    const accounts = state.accounts.filter((a) => !a.link);
    const links = shown(state.accounts.filter((a) => a.link));
    return { accounts, links, sources: [...shown(accounts), ...links] };
  }, [state]);
  const colorSources = calendars.accounts
    .flatMap((a) => a.calendars)
    .filter(
      (c) =>
        c.selected &&
        (c.familyDefault || (c.primary && c.memberIds.length === 1)) &&
        (c.memberIds.length === 0 ||
          (c.memberIds.length === 1 && members.some((m) => m.id === c.memberIds[0]))),
    );
  const colors = Object.fromEntries(
    colorSources.map((c) => [
      c.key,
      palette[members.find((m) => m.id === c.memberIds[0])?.color ?? 'Teal'],
    ]),
  );
  // Compare saved values, including edits from a paired phone. Background
  // retries follow the existing calendar refresh cycle, never a render loop.
  const signature = JSON.stringify(colors);
  const previous = useRef({ signature, refreshCount });
  const enabled = state.colorAccounts?.some((a) => !a.reconnect);
  useEffect(() => {
    if (workspace !== 'family' || !enabled || signature === '{}') {
      previous.current = { signature, refreshCount };
      return;
    }
    if (previous.current.signature === signature && previous.current.refreshCount === refreshCount)
      return;
    let timer: number;
    const sync = () => {
      if (active.current) {
        timer = window.setTimeout(sync, 500);
        return;
      }
      previous.current = { signature, refreshCount };
      void run({ action: 'syncColors', colors }).catch((e) => setProblem(e.message));
    };
    timer = window.setTimeout(sync, 350);
    return () => clearTimeout(timer);
  }, [workspace, signature, refreshCount, enabled, run]);
  return { ...state, ...calendars, problem, run, refreshing, colors, colorSources };
}
