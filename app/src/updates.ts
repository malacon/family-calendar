import { useCallback, useEffect, useState } from 'preact/hooks';
import { useIdle } from './clock.ts';
import { host, type UpdateStatus } from './host.ts';

const none: UpdateStatus = {
  supported: false,
  automatic: true,
  working: false,
  ready: null,
  hold: false,
  overdue: false,
  check: null,
  problem: null,
};

// Look for an update once a day. Install it when nobody has used the display
// for ten minutes: at night, or at any hour once it has waited two days.
export function useUpdates(time: string, paused: boolean) {
  const [state, set] = useState(none);
  const run = useCallback(async (key: 'status' | 'auto' | 'check' | 'on' | 'off' | 'install') => {
    const next = await host('updates', { key });
    set(next);
    return next;
  }, []);
  useEffect(() => {
    const look = () => void run('auto').catch(() => {});
    void run('status').catch(() => {});
    const first = window.setTimeout(look, 2 * 60_000);
    const timer = window.setInterval(look, 60 * 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [run]);
  const night = time >= '02:00' && time < '05:00';
  const due =
    state.supported && state.automatic && !!state.ready && !state.hold && (night || state.overdue);
  const install = useCallback(() => void run('install').catch(() => {}), [run]);
  // The slideshow is also a dialog, and means that nobody is here.
  useIdle(10, !due || paused, install, 'dialog[open]:not(.photo-frame)');
  return { ...state, run };
}
