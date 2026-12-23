import { useEffect, useRef, useState } from 'preact/hooks';
import { checkSheet, NeedsConsent, type signIn } from './google.ts';

export type Session = Awaited<ReturnType<typeof signIn>>;
export const detail = (e: unknown) =>
  e instanceof Error && e.name === 'Error'
    ? e.message
    : 'Can’t connect right now. Changes saved here will wait.';

// One request at a time per file. Integrate a response with changes made
// while it was in flight, even if the first local draft has been replaced.
export function useCloudFile<T extends { id: string; account: string }>(
  kind: 'shopping' | 'personal',
  initial: T | undefined,
  session: Session | undefined,
  online: boolean,
  end: () => void,
  store: (value?: T) => Promise<unknown>,
  waiting: (t: T) => number,
  exchange: (auth: Session, atStart: T) => Promise<(current: T) => T>,
) {
  const [copy, update] = useState(initial);
  const latest = useRef(copy);
  const [saving, persist] = useState(false);
  const [failed, writeFailed] = useState(false);
  const [error, report] = useState('');
  const [syncing, sync] = useState(false);
  const pending = copy ? waiting(copy) : 0;
  const ask = useRef<() => void>();
  const commit = (next: T) => {
    if (next === latest.current) return;
    latest.current = next;
    update(next);
    persist(true);
    void store(next).then(
      () => {
        if (latest.current === next) {
          writeFailed(false);
          persist(false);
        }
      },
      () => {
        if (latest.current === next) {
          writeFailed(true);
          persist(false);
        }
      },
    );
  };
  const replace = async (next?: T) => {
    await store(next);
    latest.current = next;
    update(next);
    writeFailed(false);
    report('');
  };
  useEffect(() => {
    if (!copy || !session || !online || copy.account !== session.account) {
      sync(false);
      return;
    }
    const stop = new AbortController();
    const auth = { ...session, signal: stop.signal };
    let timer = 0,
      ended = false,
      active = false,
      failures = 0;
    let version: string | undefined,
      lastRead = 0;
    function later(ms: number, force = false) {
      clearTimeout(timer);
      if (!ended) timer = window.setTimeout(() => void refresh(force), ms);
    }
    async function refresh(force: boolean) {
      const start = latest.current;
      if (active || !start || ended || document.hidden) return;
      active = true;
      sync(true);
      try {
        // Check sharing every time. Only skip an unchanged, read-only poll.
        // Writes always validate the full history and read back the result.
        const info = await checkSheet(auth, start.id, kind);
        if (ended || !latest.current || latest.current.id !== start.id) return;
        if (
          force ||
          waiting(start) ||
          !version ||
          version !== info.version ||
          performance.now() - lastRead >= 60000
        ) {
          const integrate = await exchange(auth, start);
          if (ended || !latest.current || latest.current.id !== start.id) return;
          commit(integrate(latest.current));
          version = waiting(start) ? undefined : info.version;
          lastRead = performance.now();
        }
        failures = 0;
        report('');
        later(waiting(latest.current) ? 400 : 7500);
      } catch (e) {
        if (ended) return;
        version = undefined;
        report(detail(e));
        if (e instanceof NeedsConsent) end();
        else later(Math.min(300000, 15000 * 2 ** Math.min(5, failures++)));
      } finally {
        active = false;
        if (!ended) sync(false);
      }
    }
    const visible = () => {
      if (!document.hidden) later(0, true);
    };
    ask.current = () => {
      if (!active) later(50, true);
    };
    document.addEventListener('visibilitychange', visible);
    later(0);
    return () => {
      ended = true;
      stop.abort();
      clearTimeout(timer);
      ask.current = undefined;
      document.removeEventListener('visibilitychange', visible);
    };
  }, [kind, copy?.id, online, session]);
  useEffect(() => {
    if (pending) ask.current?.();
  }, [pending]);
  const status =
    (online
      ? session
        ? error
          ? 'Paused'
          : syncing
            ? 'Syncing…'
            : pending
              ? 'Waiting'
              : saving
                ? 'Saving…'
                : 'Synced'
        : 'Sign in'
      : 'Offline') + (pending ? ' · ' + pending + ' pending' : '');
  return {
    copy,
    commit,
    latest,
    replace,
    pending,
    saving,
    failed,
    error,
    syncing,
    status,
    refresh: () => ask.current?.(),
  };
}
