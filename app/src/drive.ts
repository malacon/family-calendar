import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ActiveApp } from './context.ts';
import type { Dashboard } from './domain/model.ts';
import { groceryId } from './domain/model.ts';
import { groceryState, reconcile } from './domain/grocery-sync.ts';
import { GroceryReplica, type LedgerFolder, type FileInfo } from './domain/ledger.ts';
import { usePersonalSheets } from './personal.ts';
import type { DailyLink } from './domain/day-sheet.ts';
import { useShoppingSheet } from './shopping-sheet.ts';
import { host } from './host.ts';

// A restored household never acquires the old household's Drive connection.
// The actual OAuth grant and Drive folder ID stay in the protected native store.
const link = 'companion.drive.v1';
const checkpoint = link + '.files';
export function forgetDriveFolder() {
  localStorage.removeItem(link);
  localStorage.removeItem(checkpoint);
}
function driveFolder(id: string) {
  const key = () => {
    if (localStorage.getItem(link) !== id) throw Error('Drive sync is paused.');
    return id;
  };
  const known = new Map<string, string>();
  const remember = (files: FileInfo[]) => {
    for (const file of files) known.set(file.id, file.version);
    const next = JSON.stringify({ id, versions: [...known] });
    if (localStorage.getItem(checkpoint) !== next) localStorage.setItem(checkpoint, next);
  };
  const provider: LedgerFolder = {
    list: async () => {
      const folder = key();
      const files = await host('driveList', { google: { key: folder } });
      key();
      const saved = JSON.parse(localStorage.getItem(checkpoint) ?? 'null');
      if (saved?.id === id) {
        const current = new Map(files.map((f) => [f.id, f.version]));
        for (const [file, version] of saved.versions) {
          if (!current.has(file))
            throw Error('A change file is missing. Restore it in the original Drive folder.');
          if (current.get(file) !== version)
            throw Error(
              'A change file was changed. Local groceries are safe. Check the folder or disconnect and start a new one.',
            );
        }
      }
      known.clear();
      for (const file of files) known.set(file.id, file.version);
      return files;
    },
    read: (file) => host('driveRead', { google: { key: key(), file } }),
    append: async (file, content) => {
      const saved = await host('driveAppend', { google: { key: key(), file, content } });
      key();
      remember([saved]);
      return saved;
    },
    publish: async (content) => {
      await host('drivePublish', { google: { key: key(), content } });
      key();
    },
  };
  return {
    provider,
    checkpoint: () => {
      key();
      remember([]);
    },
  };
}

export function useDrive(
  key: string | null | undefined,
  data: Dashboard,
  change: ActiveApp['change'],
  busy: boolean,
  today: string,
  sheetId?: string | null,
  personalLinks?: DailyLink[] | null,
) {
  const [binding, setBinding] = useState(() => localStorage.getItem(link));
  const [status, report] = useState('');
  const [problem, showProblem] = useState('');
  const [running, setRunning] = useState(false);
  const current = useRef({ data, change, busy });
  useLayoutEffect(() => {
    current.current = { data, change, busy };
  });
  const id = key && key === binding ? key : null;
  const personal = usePersonalSheets(
    id,
    personalLinks,
    today,
    data,
    change,
    busy,
    () => !!id && localStorage.getItem(link) === id,
  );
  const shopping = useShoppingSheet(
    id,
    sheetId,
    data,
    change,
    busy,
    () => !!id && localStorage.getItem(link) === id,
  );
  const ask = useRef<(manual: boolean) => void>();
  const attach = (newKey: string) => {
    localStorage.setItem(link, newKey);
    setBinding(newKey);
  };
  const detach = () => {
    forgetDriveFolder();
    setBinding(null);
  };

  useEffect(() => {
    if (!id) {
      report('');
      setRunning(false);
      showProblem('');
      return;
    }
    const folder = driveFolder(id);
    const replica = new GroceryReplica(folder.provider);
    let closed = false,
      active = false,
      timer = 0,
      failures = 0,
      last = -1;
    const schedule = (ms: number) => {
      clearTimeout(timer);
      if (!closed) timer = window.setTimeout(() => void run(), ms);
    };
    async function run() {
      if (closed || active || localStorage.getItem(link) !== id) return;
      const start = current.current;
      if (start.busy) {
        schedule(1500);
        return;
      }
      active = true;
      setRunning(true);
      report('Syncing groceries…');
      try {
        if (!start.data.groceryJournal) {
          if (
            !(await start.change((d) => {
              d.groceryJournal = groceryState(d).journal;
            }))
          )
            throw Error('Could not save the local change history.');
          schedule(100);
          return;
        }
        const result = await replica.sync(start.data.groceryJournal);
        if (closed || localStorage.getItem(link) !== id) return;
        // A change followed by its reversal has no effect on the Markdown.
        // Remember those validated batches too, even if no file was written.
        folder.checkpoint();
        // Phone and wall edits may have committed during a remote request.
        const latest = current.current;
        const journal = latest.data.groceryJournal ?? [];
        const merged = reconcile([...journal, ...result.journal]);
        if (merged.journal.length !== journal.length) {
          if (latest.busy || document.querySelector('dialog[open][data-dirty]')) {
            report('Waiting for the current edit…');
            schedule(3000);
            return;
          }
          const saved = await latest.change((d) => {
            d.groceryJournal = merged.journal;
            d.lists.find((list) => list.id === groceryId)!.items = merged.items;
          });
          if (!saved) throw Error('The display could not save incoming changes.');
        }
        failures = 0;
        last = result.journal.length;
        showProblem('');
        const pending = merged.journal.length !== last;
        report(
          pending
            ? 'Changes pending'
            : 'Groceries synced · ' +
                new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
        );
        schedule(pending ? 1500 : 60000);
      } catch (error) {
        if (closed) return;
        failures++;
        report('Drive sync paused');
        showProblem(error instanceof Error ? error.message : 'Check the connection.');
        schedule(Math.min(15 * 60000, 30000 * 2 ** Math.min(5, failures - 1)));
      } finally {
        active = false;
        if (!closed) setRunning(false);
      }
    }
    ask.current = (manual) => {
      if (active || closed) return;
      if (manual) schedule(0);
      else if (!failures && last !== (current.current.data.groceryJournal?.length ?? -1)) {
        report('Changes pending');
        schedule(5000);
      }
    };
    const online = () => ask.current?.(true);
    window.addEventListener('online', online);
    schedule(0);
    return () => {
      closed = true;
      clearTimeout(timer);
      ask.current = undefined;
      window.removeEventListener('online', online);
    };
  }, [id]);
  useEffect(() => {
    ask.current?.(false);
  }, [data.groceryJournal?.length]);
  return {
    linked: !!id,
    running,
    status,
    problem,
    attach,
    detach,
    shopping,
    personal,
    sync: () => {
      ask.current?.(true);
      shopping.sync();
      personal.sync();
    },
  };
}
