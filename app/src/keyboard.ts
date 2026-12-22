// A docked Windows touch keyboard may resize the web view, reduce only its
// visual viewport, or cover the lower edge. Keep the form actions available
// and scroll only its own body, leaving the calendar behind it in place.
type KeyboardGeometry = EventTarget & { boundingRect: DOMRect };

export function followKeyboard(dialog: HTMLDialogElement) {
  const body = dialog.querySelector<HTMLElement>('.modal-body')!;
  const viewport = window.visualViewport;
  const keyboard = (navigator as Navigator & { virtualKeyboard?: KeyboardGeometry }).virtualKeyboard;
  let frame = 0;

  function reveal() {
    const input = document.activeElement;
    if (
      !(input instanceof HTMLElement) ||
      !body.contains(input) ||
      !input.matches('input,textarea,select')
    )
      return;
    const area = body.getBoundingClientRect();
    const field = input.closest('.field')?.getBoundingClientRect();
    const rect = field && field.height <= area.height - 12 ? field : input.getBoundingClientRect();
    if (rect.top < area.top + 4 || rect.bottom > area.bottom - 4) {
      const padding = Math.max(0, (area.height - rect.height) / 2);
      body.scrollTop += rect.top - area.top - padding;
    }
  }

  function update() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const top = Math.max(0, viewport?.offsetTop ?? 0);
      const bounds = keyboard?.boundingRect;
      const docked =
        bounds &&
        bounds.width > innerWidth * 0.65 &&
        bounds.height > 0 &&
        bounds.bottom >= innerHeight - 1;
      const bottom = Math.min(
        top + (viewport?.height ?? innerHeight),
        docked ? bounds.top : innerHeight,
      );
      dialog.style.setProperty('--visible-top', top + 'px');
      dialog.style.setProperty('--covered-bottom', Math.max(0, innerHeight - bottom) + 'px');
      reveal();
    });
  }

  const observer = new ResizeObserver(update);
  observer.observe(body);
  dialog.addEventListener('focusin', update);
  window.addEventListener('resize', update);
  viewport?.addEventListener('resize', update);
  viewport?.addEventListener('scroll', update);
  keyboard?.addEventListener('geometrychange', update);
  update();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    dialog.removeEventListener('focusin', update);
    window.removeEventListener('resize', update);
    viewport?.removeEventListener('resize', update);
    viewport?.removeEventListener('scroll', update);
    keyboard?.removeEventListener('geometrychange', update);
  };
}
