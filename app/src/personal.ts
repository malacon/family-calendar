import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ActiveApp } from './context.ts';
import { projectPlan, receiveChecks, type DailyLink } from './domain/day-sheet.ts';
import type { Dashboard } from './domain/model.ts';
import { host } from './host.ts';

// Each person has a different Drive file. Stagger reads across the family and
// let one paused connection back off without blocking the other members.
export function usePersonalSheets(
  key: string | null,
  links: DailyLink[] | null | undefined,
  today: string,
  data: Dashboard,
  change: ActiveApp['change'],
  busy: boolean,
  linked: () => boolean,
) {
  const current = useRef({ data, change, busy, linked, today });
  useLayoutEffect(() => {
    current.current = { data, change, busy, linked, today };
  });
  const [messages, set] = useState<Record<string, string>>({});
  const ask = useRef<() => void>();
  const signature = JSON.stringify(links ?? []);
  useEffect(() => {
    set({});
    if (!key || !links?.length) return;
    let timer = 0,
      closed = false,
      active = false;
    const queue = links.map((link) => ({ link, due: 0, failures: 0 }));
    function schedule(delay: number) {
      clearTimeout(timer);
      if (!closed) timer = window.setTimeout(() => void run(), delay);
    }
    function check() {
      if (closed || !current.current.linked()) throw Error('Personal sync paused.');
    }
    async function run() {
      if (active || closed || !current.current.linked()) return;
      if (current.current.busy || document.querySelector('dialog[open][data-dirty]')) {
        schedule(1500);
        return;
      }
      queue.sort((a, b) => a.due - b.due);
      const item = queue[0];
      if (item.due > Date.now()) {
        schedule(Math.min(item.due - Date.now(), 9000));
        return;
      }
      active = true;
      const { link } = item;
      const report = (message: string) => {
        if (!closed)
          set((old) => (old[link.sheet] === message ? old : { ...old, [link.sheet]: message }));
      };
      try {
        if (!current.current.data.members.some((p) => p.id === link.member))
          throw Error('Family member removed. Unlink this sheet.');
        const google = { key: key!, file: link.sheet };
        const remote = await host('personalRead', { google });
        check();
        const start = current.current;
        const draft = structuredClone(start.data);
        const changes = await receiveChecks(draft, link, start.today, remote);
        const content = JSON.stringify(await projectPlan(draft, link, start.today));
        check();
        if (
          current.current.data !== start.data ||
          current.current.today !== start.today ||
          current.current.busy ||
          document.querySelector('dialog[open][data-dirty]')
        ) {
          item.due = Date.now() + 1500;
          return;
        }
        if (changes) {
          const saved = await start.change(async (d) => {
            check();
            await receiveChecks(d, link, start.today, remote);
            check();
          });
          if (!saved) throw Error('Could not save the incoming checkmarks on Windows.');
          check();
        }
        if (content !== remote.plan) await host('personalPublish', { google: { ...google, content } });
        check();
        item.failures = 0;
        item.due = Date.now() + 9000;
        report('Personal week synced');
      } catch (error) {
        item.due = Date.now() + Math.min(300000, 30000 * 2 ** Math.min(4, item.failures++));
        report(error instanceof Error ? error.message : 'Check the connection to Drive.');
      } finally {
        active = false;
        schedule(links!.length > 1 ? 2000 : 500);
      }
    }
    ask.current = () => {
      for (const item of queue) item.due = 0;
      if (!active) schedule(0);
    };
    const wake = () => ask.current?.();
    window.addEventListener('online', wake);
    schedule(0);
    return () => {
      closed = true;
      clearTimeout(timer);
      ask.current = undefined;
      window.removeEventListener('online', wake);
    };
  }, [key, signature, today]);
  return { messages, sync: () => ask.current?.() };
}
