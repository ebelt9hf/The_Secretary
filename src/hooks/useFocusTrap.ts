import { useEffect } from 'react';
import { getRegisteredModalElement } from '../store/modalStore';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hidden && el.getAttribute('aria-hidden') !== 'true',
  );
}

/**
 * Keeps keyboard focus inside the `.modal` panel of the overlay `slotId` while `isOpen`:
 * moves focus into the panel on open (unless something inside already has it), wraps Tab / Shift+Tab
 * at the edges, and restores focus to the previously focused element on close.
 * `isOpen = undefined` disables the trap.
 */
export function useFocusTrap(slotId: string, isOpen: boolean | undefined): void {
  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const getPanel = (): HTMLElement | null =>
      getRegisteredModalElement(slotId)?.querySelector<HTMLElement>('.modal') ?? null;

    const focusTimer = window.setTimeout(() => {
      const panel = getPanel();
      if (!panel || panel.contains(document.activeElement)) return;
      (getFocusable(panel)[0] ?? panel).focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const panel = getPanel();
      if (!panel) return;
      const items = getFocusable(panel);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !panel.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
    };
  }, [slotId, isOpen]);
}
