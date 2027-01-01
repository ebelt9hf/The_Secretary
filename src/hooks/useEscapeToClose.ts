import { useContext, useEffect, useRef } from 'react';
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
import { DialogWindowContext } from './useDialogWindow';

/**
 * The overlays of js/app-*.js that are open in one window. React's own full-screen overlays can be among
 * them. A dialog can have a window of its own (src/services/dialogWindows.ts).
 */
function findOpenAppOverlays(doc: Document): Array<HTMLElement | string> {
  const open: Array<HTMLElement | string> = [];
  const isHere = (el: HTMLElement | null): boolean => (el?.ownerDocument ?? document) === doc;

  for (const el of getActiveRegisteredModals()) {
    if (isHere(el) && !el.classList.contains('closing') && getComputedStyle(el).display !== 'none') {
      open.push(el);
    }
  }

  const noteEl = getNoteEditOverlayElement();
  if (
    isHere(noteEl) &&
    (overlaysRepository.get('noteEdit') ||
      (noteEl && noteEl.classList.contains('active') && getComputedStyle(noteEl).display !== 'none'))
  ) {
    open.push('overlay:noteEdit');
  }

  const nestedEl = getNestedNoteOverlayElement();
  if (
    isHere(nestedEl) &&
    (overlaysRepository.get('nestedNote') ||
      isNestedNoteVisible() ||
      (nestedEl && getComputedStyle(nestedEl).display !== 'none'))
  ) {
    open.push('overlay:nestedNote');
  }

  const todoEl = getTodoEditOverlayElement();
  if (
    isHere(todoEl) &&
    (overlaysRepository.get('todoEdit') || (todoEl && getComputedStyle(todoEl).display !== 'none'))
  ) {
    open.push('overlay:todoEdit');
  }

  const pickerEl = getMatrixPickerOverlayElement();
  if (
    isHere(pickerEl) &&
    (overlaysRepository.get('todoMatrixPicker') ||
      (pickerEl && getComputedStyle(pickerEl).display !== 'none'))
  ) {
    open.push('overlay:todoMatrixPicker');
  }

  return open;
}

/**
 * Closes an overlay of React on Escape, but only if it is the topmost one. The global handler in
 * js/app-init.js uses the same list to leave Escape to React or to close its own overlay. Pass
 * `isOpen = false` for a component that stays mounted while it is closed, and `getOwnDocument` for one
 * that is not inside its `DialogHost`.
 */
export function useEscapeToClose(onClose: () => void, isOpen = true, getOwnDocument?: () => Document): void {
  const dialogWindow = useContext(DialogWindowContext);
  const closeRef = dialogWindow?.closeRef;
  const getDocumentRef = useRef(getOwnDocument);
  getDocumentRef.current = getOwnDocument ?? dialogWindow?.getDocument;
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    const stack = (window.__secretaryEscapeStack ??= []);
    const getDocument = (): Document => getDocumentRef.current?.() ?? document;
    const overlaysBelow = new Set(findOpenAppOverlays(getDocument()));
    const close = (): void => onCloseRef.current();
    const entry = {
      isOnTop: () => findOpenAppOverlays(getDocument()).every((el) => overlaysBelow.has(el)),
      getDocument,
      close,
    };
    stack.push(entry);
    if (closeRef && !closeRef.current) closeRef.current = close;

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // dialogWindows.ts handles the key for dialogs in their own window
      const isTopHere = stack.filter((item) => (item.getDocument?.() ?? document) === document).at(-1) === entry;
      if (!isTopHere || !entry.isOnTop()) return;
      e.preventDefault(); // so that the next overlay in the list does not close as well
      close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stack.splice(stack.indexOf(entry), 1);
      if (closeRef && closeRef.current === close) closeRef.current = null;
    };
  }, [isOpen, closeRef]);
}
