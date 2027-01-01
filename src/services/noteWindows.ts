/**
 * Notes in windows of their own, which share the running app of the main window (see noteSessions.ts).
 * React draws each editor into a host element. The host moves to the document of the new window, so the note
 * keeps its text, cursor and undo steps, and nothing is loaded a second time.
 */
import { flushSync } from 'react-dom';
import { isNestedNoteVisible } from '../store/noteEditorHostStore';
import { getCurrentNote } from '../store/selectionStore';
import { canOpenDialogWindows, closeTopOnEscape, getActiveWindow, moveWithScroll, setUpAppWindow } from './dialogWindows';
import {
  getAllNoteSessions, getMainNoteSession, getNoteSession, getOwnNoteSessions, isInNoteWindow, perNote,
  placeNoteInWindow, removeNoteSession, runInNoteSession, type NoteSession,
} from './noteSessions';
import { noteWindowFeatures, takeReservedNoteWindow } from './noteWindowReservation';
import { getElectronApi } from './platformGateway';

interface NoteRef {
  id?: string | null;
  path?: string | null;
}

declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function autoSaveNote(options?: { silent?: boolean; isFinal?: boolean }): Promise<boolean>;
declare function hasUnsavedNoteOverlayChanges(): boolean;
declare function createMissingTodosForCurrentNote(): Promise<void>;
declare function flushTagEditorInputs(): void;
declare function closeNestedNoteOverlay(): void;
declare function requestCloseNoteOverlay(): Promise<void>;
declare function closeNoteOverlay(): Promise<void>;
declare function renderBoard(): void;

const RETRY_MS = 5000;
let windowCount = 0;

/** The element that React draws the editor into. */
const hosts = perNote(() => {
  const host = document.createElement('div');
  host.className = 'note-host';
  return host;
});
export const getNoteHost = (session: NoteSession): HTMLElement => hosts.get(session);

/** What stops listening in the window of a note. Null while it has none. */
const windowStops = perNote<(() => void) | null>(() => null);

/** A window with one note that loaded the whole app, such as from a bookmark, does not share it. */
export const canShareNoteWindows = (): boolean =>
  canOpenDialogWindows() && !document.body?.classList?.contains('focused-note-mode');

const normalize = (path: string | null | undefined): string => String(path || '').replace(/\\/g, '/').replace(/^\/+/, '').trim();

function shows(session: NoteSession, { id, path }: NoteRef): boolean {
  const note = runInNoteSession(session, getCurrentNote) as NoteRef | null;
  return Boolean(note && ((id && note.id === id) || (path && normalize(note.path) === normalize(path))));
}

export const findNoteWindow = (ref: NoteRef): NoteSession | null =>
  getOwnNoteSessions().find((session) => shows(session, ref)) ?? null;

/** Runs the function for each window that shows this note: for changes that do not come from its editor. */
export async function withOpenNote(ref: NoteRef, fn: () => unknown): Promise<void> {
  await Promise.all(getAllNoteSessions().filter((session) => shows(session, ref)).map((session) => runInNoteSession(session, fn)));
}

export const isAnyNote = (check: () => boolean): boolean =>
  getAllNoteSessions().some((session) => runInNoteSession(session, check));

export const isAnyNoteOpen = (): boolean => isAnyNote(() => Boolean(getCurrentNote()));

/** Saves every open note. Resolves to false if one could not be saved. */
export async function saveAllNotes(): Promise<boolean> {
  const results = await Promise.all(getAllNoteSessions().map((session) => runInNoteSession(session, async () => {
    if (!hasUnsavedNoteOverlayChanges()) return true;
    try {
      return await autoSaveNote({ silent: true, isFinal: true });
    } catch (e) {
      console.warn('Saving an open note failed:', e);
      return false;
    }
  })));
  return !results.includes(false);
}

function openWindow(): Window | null {
  // Browsers allow it only to the window that was clicked. The desktop app allows it to the main one.
  const opener = getElectronApi() ? window : getActiveWindow();
  return takeReservedNoteWindow() ?? opener.open('', `secretary-note-${++windowCount}`, noteWindowFeatures());
}

interface Selected { node: Node; offset: number; endNode: Node; endOffset: number; focused: HTMLElement | null }

function readSelection(session: NoteSession): Selected | null {
  const { doc } = session;
  const host = getNoteHost(session);
  const selection = doc.getSelection?.();
  const focused = host.contains(doc.activeElement) ? (doc.activeElement as HTMLElement) : null;
  if (!selection?.anchorNode || !selection.focusNode || !host.contains(selection.anchorNode)) {
    return focused ? { node: focused, offset: 0, endNode: focused, endOffset: 0, focused } : null;
  }
  // After a click on a button, the caret is still in the text
  const element = selection.anchorNode.nodeType === 1 ? (selection.anchorNode as Element) : selection.anchorNode.parentElement;
  const editor = element?.closest<HTMLElement>('[contenteditable="true"]');
  return {
    node: selection.anchorNode, offset: selection.anchorOffset, endNode: selection.focusNode, endOffset: selection.focusOffset, focused: editor ?? focused,
  };
}

function onKeyDown(event: KeyboardEvent, session: NoteSession): void {
  const key = event.key.toLowerCase();
  const isCommand = event.ctrlKey || event.metaKey;
  runInNoteSession(session, () => {
    if (isCommand && key === 's') {
      event.preventDefault();
      void autoSaveNote();
    } else if (isCommand && key === 'w') {
      event.preventDefault();
      void closeNoteOverlay();
    } else if (event.key === 'Escape' && !event.defaultPrevented && !closeTopOnEscape(event, session.doc)) {
      if (isNestedNoteVisible()) closeNestedNoteOverlay();
      else void requestCloseNoteOverlay();
    }
  });
}

function show(win: Window, known?: NoteSession): NoteSession {
  const selected = known ? readSelection(known) : null;
  let session: NoteSession | undefined = known;
  const own = setUpAppWindow(win, {
    bodyClass: 'focused-note-mode note-window',
    onKeyDown: (event) => { if (session) onKeyDown(event, session); },
    onGone: () => { if (session) void onWindowGone(session); },
  });
  flushSync(() => {
    const placed = placeNoteInWindow(win, known);
    session = placed.session;
    windowStops.set(() => { placed.stop(); own.stop(); }, session);
    moveWithScroll(getNoteHost(session), own.doc);
  });
  const shown = session as unknown as NoteSession;
  win.focus();
  if (selected) {
    selected.focused?.focus();
    if (selected.node !== selected.focused) {
      own.doc.getSelection()?.setBaseAndExtent(selected.node, selected.offset, selected.endNode, selected.endOffset);
    }
  }
  return shown;
}

function leaveWindow(session: NoteSession): void {
  windowStops.get(session)?.();
  windowStops.set(null, session);
}

/** The user closed the window. The note stays until it is saved, in a document that nobody sees. */
async function onWindowGone(session: NoteSession): Promise<void> {
  if (!windowStops.get(session)) return;
  leaveWindow(session);
  const { win } = session;
  session.doc = document.implementation.createHTMLDocument();
  session.doc.body.appendChild(getNoteHost(session));
  session.win = window;
  if (!win.closed) win.close(); // it was reloaded and is empty now
  await runInNoteSession(session, async () => {
    flushTagEditorInputs();
    let isWarned = false;
    while (hasUnsavedNoteOverlayChanges()) {
      if (await autoSaveNote({ silent: true, isFinal: true }).catch(() => false)) break;
      if (!isWarned) toast(t('common.saveFailed', { message: getCurrentNote()?.title || '' }), true);
      isWarned = true;
      await new Promise((done) => setTimeout(done, RETRY_MS));
      if (windowStops.get(session) || session.isClosed) return; // the user opened it again
    }
    await createMissingTodosForCurrentNote().catch((e) => console.warn('Auto-create todos failed', e));
  });
  if (!windowStops.get(session)) forget(session);
}

function forget(session: NoteSession): void {
  if (session.isClosed) return;
  const note = runInNoteSession(session, getCurrentNote) as NoteRef | null;
  removeNoteSession(session);
  getNoteHost(session).remove();
  const bridge = window.AppBridge as { noteWindow?: { notifyNoteClosed?: (id: string, path: string) => void } } | undefined;
  if (note) bridge?.noteWindow?.notifyNoteClosed?.(note.id || '', note.path || '');
  runInNoteSession(getMainNoteSession(), renderBoard);
}

/** After the note was saved or deleted. */
export function closeNoteWindow(session: NoteSession = getNoteSession()): void {
  if (session === getMainNoteSession() || session.isClosed) return;
  const { win } = session;
  const hadWindow = Boolean(windowStops.get(session));
  leaveWindow(session);
  forget(session);
  if (hadWindow) win.close();
}

/** Brings the window of a note to the front. Returns false if the note has none. */
export function focusNoteWindow(ref: NoteRef): boolean {
  const session = findNoteWindow(ref);
  if (!session) return false;
  if (windowStops.get(session)) {
    session.win.focus();
    return true;
  }
  const win = openWindow(); // it was closed, but is not saved yet
  if (win) show(win, session);
  return true;
}

/** `load` opens the note in the new window. Returns false if the browser blocked the window. */
export function openNoteWindow(load: () => Promise<unknown>): boolean {
  const win = openWindow();
  if (!win) return false;
  const session = show(win);
  void runInNoteSession(session, async () => {
    try {
      await load();
    } finally {
      if (!getCurrentNote()) closeNoteWindow(session);
    }
  });
  return true;
}

/** Moves the note of the main window, without saving or loading it. Returns false if the window was blocked. */
export function moveNoteToWindow(): boolean {
  if (isInNoteWindow()) return true;
  const win = openWindow();
  if (!win) return false;
  show(win, getMainNoteSession());
  return true;
}
