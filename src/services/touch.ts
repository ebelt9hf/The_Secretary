/** What a finger does differently from a mouse. */

/** The same condition as in css/app-phone.css. A phone held sideways is wide, but not high. */
const PHONE = '(max-width: 640px), (max-height: 480px) and (pointer: coarse)';
const LONG_PRESS_MS = 550;

const matches = (query: string): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && Boolean(window.matchMedia(query)?.matches);

export const isPhone = (): boolean => matches(PHONE);
export const isTouchOnly = (): boolean => matches('(hover: none)');

/**
 * A tap first opens what a mouse shows on hover, and then clicks on whatever is under the finger.
 * Call it for something that has just opened, so that this click does not press one of its buttons.
 */
export function ignoreCurrentTap(element: HTMLElement): void {
  if (!isTouchOnly()) return;
  element.style.pointerEvents = 'none';
  setTimeout(() => { element.style.pointerEvents = ''; }, 400);
}

/** Cards that a double-click opens, and where a single click does nothing. */
const OPENED_BY_DOUBLE_CLICK = [
  '.workstream-note-card', '.planner-series-session-card', '.decision-card-modern', '.decision-compact-row',
  '.decision-timeline-node', '.decision-kanban-card', '.delegated-task-info-col',
].join(', ');

/** Nobody expects to have to tap twice on a phone. */
export function installTapToOpen(target: Document = document): () => void {
  const onClick = (event: MouseEvent): void => {
    if (!isTouchOnly() || event.detail > 1) return;
    const element = event.target as Element | null;
    if (!element || element.closest('button, a, input, select, textarea, label, summary, [role="button"], [contenteditable="true"]')) return;
    element.closest(OPENED_BY_DOUBLE_CLICK)?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
  };
  target.addEventListener('click', onClick);
  return () => target.removeEventListener('click', onClick);
}

/** iPhones have no event for a long press. This opens the same menus as a right click. */
export function installLongPress(target: Document = document): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isMenuOpen = false;
  let hasMoved = false;
  const stop = (): void => clearTimeout(timer);
  const onMove = (): void => {
    hasMoved = true;
    stop();
  };

  const onStart = (event: TouchEvent): void => {
    stop();
    isMenuOpen = false;
    hasMoved = false;
    const element = event.target as Element | null;
    if (event.touches.length !== 1 || !element || element.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (isPhone() && element.closest('.planner-event-card[data-movable]')) return; // is moved instead, see planner/touchMove.ts
    const { clientX, clientY } = event.touches[0];
    timer = setTimeout(() => {
      const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX, clientY, button: 2 });
      isMenuOpen = !element.dispatchEvent(menu);
    }, LONG_PRESS_MS);
  };
  const onEnd = (event: TouchEvent): void => {
    stop();
    const hasJustOpened = isMenuOpen;
    isMenuOpen = false;
    const isTapBesideMenu = !hasMoved && target.querySelector('[data-context-menu]')
      && !(event.target as Element | null)?.closest('[data-context-menu]');
    if (!event.cancelable || (!hasJustOpened && !isTapBesideMenu)) return;
    event.preventDefault(); // or the finger would click as well
    if (!hasJustOpened) target.body.click(); // only closes the menu
  };
  // Android sends the event itself
  const onMenu = (event: Event): void => { if (event.isTrusted) stop(); };

  target.addEventListener('touchstart', onStart, { passive: true });
  target.addEventListener('touchmove', onMove, { passive: true });
  target.addEventListener('touchend', onEnd, { passive: false });
  target.addEventListener('touchcancel', stop);
  target.addEventListener('contextmenu', onMenu, true);
  return () => {
    stop();
    target.removeEventListener('touchstart', onStart);
    target.removeEventListener('touchmove', onMove);
    target.removeEventListener('touchend', onEnd);
    target.removeEventListener('touchcancel', stop);
    target.removeEventListener('contextmenu', onMenu, true);
  };
}

/**
 * The keyboard of an iPhone covers the page instead of making it smaller.
 * The note editor uses these values to keep its tools above it (see css/app-phone.css).
 */
export function installKeyboardSpace(): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  const root = document.documentElement;
  const update = (): void => {
    if (viewport.scale > 1.01) return; // zoomed in with two fingers
    const isOpen = window.innerHeight - viewport.height > 120;
    root.classList.toggle('keyboard-open', isOpen);
    root.style.setProperty('--visible-top', isOpen ? `${Math.round(viewport.offsetTop)}px` : '0px');
    root.style.setProperty('--visible-height', isOpen ? `${Math.round(viewport.height)}px` : '100dvh');
  };
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  update();
  return () => {
    viewport.removeEventListener('resize', update);
    viewport.removeEventListener('scroll', update);
  };
}
