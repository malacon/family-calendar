import type { Photo } from './domain/model.ts';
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

export function useGoogle(workspace: Workspace) {
  const [state, setState] = useState<Connections>({ configured: false, accounts: [], photos: [] });
  const [problem, setProblem] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const active = useRef(false);
  const run = useCallback(async (google: GoogleCommand) => {
    active.current = true;
    if (google.action === 'refresh') setRefreshing(true);
    try {
      const next = await host('google', { google });
      setState(next);
      setProblem(next.warning ?? '');
      if (next.changeError) throw Error(next.changeError);
      return next;
    } finally {
      if (google.action === 'refresh') setRefreshing(false);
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
  return { ...state, ...calendars, problem, run, refreshing };
}
