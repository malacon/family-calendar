import { useRef } from 'preact/hooks';

type Gesture = { id: number; x: number; y: number; start: number };

// Used only on surfaces that page horizontally. Native vertical scrolling and
// two-finger gestures win. The click following a recognized swipe must never
// edit an event, select a day or change a meal underneath the finger.
export function useSwipe(step: (direction: -1 | 1) => void) {
  const start = useRef<Gesture | null>(null);
  const blockClick = useRef(false);
  return {
    onPointerDownCapture(event: PointerEvent) {
      start.current = null;
      blockClick.current = false;
      if (event.pointerType !== 'touch' || !event.isPrimary) return;
      start.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        start: event.timeStamp,
      };
    },
    onPointerCancelCapture() {
      start.current = null;
    },
    onPointerUpCapture(event: PointerEvent) {
      const from = start.current;
      start.current = null;
      if (!from || from.id !== event.pointerId || event.timeStamp - from.start > 1500) return;
      const dx = event.clientX - from.x;
      const dy = event.clientY - from.y;
      if (Math.abs(dx) < 72 || Math.abs(dx) < 2 * Math.abs(dy)) return;
      blockClick.current = true;
      event.preventDefault();
      step(dx < 0 ? 1 : -1);
    },
    onClickCapture(event: MouseEvent) {
      if (!blockClick.current || event.detail === 0) return;
      blockClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
