import type { Photo } from './domain/model.ts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Account, GoogleChange } from './domain/google-calendar.ts';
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
  | ({ action: 'create' | 'update' } & EventSave)
  | ({ action: 'updateSeries'; eventId: string } & EventSave)
  | { action: 'status' | 'configure' | 'refresh' }
  | { action: 'connect'; editable: boolean; key?: string }
  | { action: 'show'; key: string; editable: boolean; memberIds: string[] };
export type Connections = {
  driveKey?: string | null;
  driveFromPhone?: boolean;
  shoppingSheet?: string | null;
  personal?: (import('./domain/day-sheet.ts').DailyLink & { code: string })[] | null;
  configured: boolean;
  accounts: Account[];
  photos: Photo[];
  changeError?: string | null;
  warning?: string | null;
};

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
  const sources = useMemo(
    () => state.accounts.flatMap((a) => a.calendars.filter((c) => c.selected)),
    [state],
  );
  return { ...state, sources, problem, run, refreshing };
}
