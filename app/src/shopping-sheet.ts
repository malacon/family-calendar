import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { host } from './host.ts';
import { groceryId, type Dashboard } from './domain/model.ts';
import { groceryState, reconcile } from './domain/grocery-sync.ts';
import { syncSharedList, type RowStore } from './domain/shared-groceries.ts';
import type { ActiveApp } from './context.ts';

// A delayed sheet or a disabled Sheets API must leave the original archive
// and the paired, local companion usable.
export function useShoppingSheet(
  key: string | null,
  sheet: string | null | undefined,
  data: Dashboard,
  change: ActiveApp['change'],
  busy: boolean,
  stillLinked: () => boolean,
) {
  const [status, report] = useState('');
  const [running, working] = useState(false);
  const [problem, error] = useState('');
  const latest = useRef({ data, change, busy, stillLinked });
  useLayoutEffect(() => {
    latest.current = { data, change, busy, stillLinked };
  });
  const ask = useRef<(manual: boolean) => void>();
  useEffect(() => {
    report('');
    error('');
    working(false);
    if (!key || !sheet) return;
    const checkpoint = 'family.sheet.v1.' + key + '.' + sheet;
    let closed = false,
      active = false,
      timer = 0,
      failures = 0,
      last = -1;
    const check = () => {
      if (closed || !latest.current.stillLinked()) throw Error('Shopping sheet disconnected.');
    };
    const source: RowStore = {
      read: () => {
        check();
        return host('shoppingRead', { google: { key, file: sheet } });
      },
      append: async (values) => {
        check();
        await host('shoppingAppend', { google: { key, file: sheet, content: JSON.stringify(values) } });
      },
    };
    function schedule(ms: number) {
      clearTimeout(timer);
      if (!closed) timer = window.setTimeout(() => void run(), ms);
    }
    async function run() {
      if (closed || active || !latest.current.stillLinked()) return;
      const start = latest.current;
      if (start.busy || !start.data.groceryJournal) {
        schedule(1500);
        return;
      }
      active = true;
      working(true);
      report('Checking shared shopping…');
      try {
        const value = localStorage.getItem(checkpoint);
        const state = await syncSharedList(
          source,
          start.data.groceryJournal,
          value === null ? undefined : JSON.parse(value),
        );
        check();
        const next = JSON.stringify(state.mark);
        if (value !== next) localStorage.setItem(checkpoint, next);
        const current = latest.current;
        const journal = groceryState(current.data).journal;
        const merged = reconcile([...journal, ...state.journal]);
        if (merged.journal.length !== journal.length) {
          if (current.busy || document.querySelector('dialog[open][data-dirty]')) {
            report('Waiting for this edit…');
            schedule(1500);
            return;
          }
          const saved = await current.change((draft) => {
            check();
            const fresh = reconcile([...groceryState(draft).journal, ...state.journal]);
            draft.groceryJournal = fresh.journal;
            draft.lists.find((list) => list.id === groceryId)!.items = fresh.items;
          });
          if (!saved) throw Error('Windows could not save incoming grocery changes.');
          check();
        }
        last = state.journal.length;
        failures = 0;
        error('');
        const pending = last !== merged.journal.length;
        report(pending ? 'Shopping changes pending' : 'Shopping sheet synced');
        schedule(pending ? 800 : 8000);
      } catch (reason) {
        if (closed) return;
        report('Shopping sheet paused');
        error(reason instanceof Error ? reason.message : 'Check the shopping sheet.');
        schedule(Math.min(600000, 30000 * 2 ** Math.min(5, failures++)));
      } finally {
        active = false;
        if (!closed) working(false);
      }
    }
    ask.current = (manual) => {
      if (active || closed) return;
      if (manual) schedule(0);
      else if (!failures && last !== (latest.current.data.groceryJournal?.length ?? -1)) schedule(700);
    };
    const awake = () => ask.current?.(true);
    window.addEventListener('online', awake);
    schedule(0);
    return () => {
      closed = true;
      ask.current = undefined;
      clearTimeout(timer);
      window.removeEventListener('online', awake);
    };
  }, [key, sheet]);
  useEffect(() => ask.current?.(false), [data.groceryJournal?.length]);
  return { running, status, problem, sync: () => ask.current?.(true) };
}
