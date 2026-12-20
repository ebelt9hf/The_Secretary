import { useEffect, useRef } from 'react';

/** The overlays of js/app-*.js that are open. React's own full-screen overlays can be among them. */
function findOpenAppOverlays(): HTMLElement[] {
  const selector =
    '.modal-overlay.active:not(.closing), #note-edit-overlay.active, #nested-note-overlay, #todo-edit-overlay, #todo-matrix-picker-overlay';
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => getComputedStyle(el).display !== 'none',
  );
}

/**
 * Closes an overlay of React on Escape, but only if it is the topmost one. The global handler in
 * js/app-init.js uses the same list to leave Escape to React or to close its own overlay. Pass
 * `isOpen = false` for a component that stays mounted while it is closed.
 */
export function useEscapeToClose(onClose: () => void, isOpen = true): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    const stack = (window.__secretaryEscapeStack ??= []);
    const overlaysBelow = new Set(findOpenAppOverlays());
    const entry = { isOnTop: () => findOpenAppOverlays().every((el) => overlaysBelow.has(el)) };
    stack.push(entry);

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (stack[stack.length - 1] !== entry || !entry.isOnTop()) return;
      e.preventDefault(); // so that the next overlay in the list does not close as well
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stack.splice(stack.indexOf(entry), 1);
    };
  }, [isOpen]);
}
