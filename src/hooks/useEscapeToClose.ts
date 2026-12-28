import { useEffect, useRef } from 'react';
import { getActiveRegisteredModals } from '../store/modalStore';
import {
  getNestedNoteOverlayElement,
  getNoteEditOverlayElement,
  isNestedNoteVisible,
} from '../store/noteEditorHostStore';
import {
  getMatrixPickerOverlayElement,
  getTodoEditOverlayElement,
} from '../store/todosOverlaysStore';
import { overlaysRepository } from '../store/ui/overlaysRepository';

/** The overlays of js/app-*.js that are open. React's own full-screen overlays can be among them. */
function findOpenAppOverlays(): Array<HTMLElement | string> {
  const open: Array<HTMLElement | string> = [];

  for (const el of getActiveRegisteredModals()) {
    if (!el.classList.contains('closing') && getComputedStyle(el).display !== 'none') {
      open.push(el);
    }
  }

  const noteEl = getNoteEditOverlayElement();
  if (
    overlaysRepository.get('noteEdit') ||
    (noteEl && noteEl.classList.contains('active') && getComputedStyle(noteEl).display !== 'none')
  ) {
    open.push('overlay:noteEdit');
  }

  const nestedEl = getNestedNoteOverlayElement();
  if (
    overlaysRepository.get('nestedNote') ||
    isNestedNoteVisible() ||
    (nestedEl && getComputedStyle(nestedEl).display !== 'none')
  ) {
    open.push('overlay:nestedNote');
  }

  const todoEl = getTodoEditOverlayElement();
  if (
    overlaysRepository.get('todoEdit') ||
    (todoEl && getComputedStyle(todoEl).display !== 'none')
  ) {
    open.push('overlay:todoEdit');
  }

  const pickerEl = getMatrixPickerOverlayElement();
  if (
    overlaysRepository.get('todoMatrixPicker') ||
    (pickerEl && getComputedStyle(pickerEl).display !== 'none')
  ) {
    open.push('overlay:todoMatrixPicker');
  }

  return open;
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
