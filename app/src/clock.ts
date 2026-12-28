import { useEffect, useState } from 'preact/hooks';
import { dateKey, timeKey } from './domain/dates.ts';

function localNow() {
  const now = new Date();
  return { day: dateKey(now), time: timeKey(now) };
}

export function useClock() {
  const [now, set] = useState(localNow);
  useEffect(() => {
    function tick() {
      const next = localNow();
      set((old) => (old.day === next.day && old.time === next.time ? old : next));
    }
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, []);
  return now;
}

export function useIdle(minutes: number, paused: boolean, show: () => void, dialogs = 'dialog[open]') {
  useEffect(() => {
    if (paused || minutes === 0) return;
    const delay = minutes * 60_000;
    let last = performance.now();
    let timer: number;
    const pointers = new Set<number>();
    const activity = () => {
      last = performance.now();
    };
    const down = (e: PointerEvent) => {
      // The native select popup can consume pointerup outside the WebView.
      if (!(e.target instanceof HTMLSelectElement)) pointers.add(e.pointerId);
      activity();
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      activity();
    };
    const blur = () => {
      pointers.clear();
      activity();
    };
    const check = () => {
      const active = document.activeElement;
      // A closed mealtime selector or a keyboard-focused checkbox can keep
      // focus all day. Only a live picker or an editor needs to delay photos.
      const choosing =
        active instanceof HTMLSelectElement &&
        CSS.supports('selector(select:open)') &&
        active.matches(':open');
      if (
        document.hidden ||
        pointers.size ||
        document.querySelector(dialogs) ||
        choosing ||
        active?.matches('input:not([type="checkbox"],[type="radio"]),textarea,[contenteditable="true"]')
      )
        activity();
      const remaining = delay - (performance.now() - last);
      if (remaining <= 0) show();
      else timer = window.setTimeout(check, Math.min(delay, remaining));
    };
    const inputs = ['keydown', 'wheel', 'pointermove', 'click', 'input', 'change', 'scroll'];
    inputs.forEach((name) => window.addEventListener(name, activity, true));
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', blur);
    timer = window.setTimeout(check, delay);
    return () => {
      clearTimeout(timer);
      inputs.forEach((name) => window.removeEventListener(name, activity, true));
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', blur);
    };
  }, [minutes, paused, show, dialogs]);
}
