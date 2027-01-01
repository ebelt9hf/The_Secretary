import { useEffect, type RefObject } from 'react';
import { getRegisteredModalElement } from '../store/modalStore';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hidden && el.getAttribute('aria-hidden') !== 'true',
  );
}

/**
 * Keeps keyboard focus inside a panel while `isOpen`. `target` is the panel itself, or the slot id of an
 * overlay with a `.modal` panel. Moves focus into the panel on open, to `[data-autofocus]` or else the first
 * element (unless something inside already has it), wraps Tab / Shift+Tab
 * at the edges, and restores focus to the previously focused element on close.
 * `isOpen = undefined` disables the trap.
 */
export function useFocusTrap(target: string | RefObject<HTMLElement | null>, isOpen: boolean | undefined): void {
  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const getPanel = (): HTMLElement | null =>
      typeof target === 'string'
        ? (getRegisteredModalElement(target)?.querySelector<HTMLElement>('.modal') ?? null)
        : target.current;

    const focusTimer = window.setTimeout(() => {
      const panel = getPanel();
      if (!panel || panel.contains(panel.ownerDocument.activeElement)) return;
      (panel.querySelector<HTMLElement>('[data-autofocus]') ?? getFocusable(panel)[0] ?? panel).focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const panel = getPanel();
      if (!panel || panel.ownerDocument !== document) return; // nothing else is in a dialog's own window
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
  }, [target, isOpen]);
}
