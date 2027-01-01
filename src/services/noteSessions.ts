/**
 * Several notes can be open at once: one in the main window, and one in each note window. All of them use
 * the same running app. A session holds everything that belongs to one open note: the note itself, what was
 * typed, the elements of its editor, its timers and its window.
 *
 * The code of the editor asks for "the current note" or "the text field" without saying which one. It gets
 * those of the active session:
 * - A click or key press in a window makes the session of that window active.
 * - Work that waits (`await`, `.then`, `setTimeout`) goes on with the session it started with, even if the
 *   user is in another note by then. development/keep-note-session.js adds that to the code of the app, so
 *   that no place can be forgotten: a note must never be saved with the text of another one.
 * - Code that concerns every open note, such as a change from another device, uses `forEachNoteSession`.
 */
import { createContext, useContext, useMemo, useSyncExternalStore } from 'react';

export interface NoteSession {
  readonly id: number;
  /** The window that shows the note, and its document. */
  win: Window;
  doc: Document;
  isClosed: boolean;
  /** What `perNote` keeps for this session. */
  readonly values: Map<symbol, unknown>;
}

let lastId = 0;
const newSession = (win: Window): NoteSession =>
  ({ id: ++lastId, win, doc: win.document, isClosed: false, values: new Map() });

let main: NoteSession = newSession(globalThis as unknown as Window);
const own = new Set<NoteSession>();
/** Null stands for the main window, whichever note it shows: what runs in the background has no note. */
let active: NoteSession | null = null;
/** The note the user works in. It is active again as soon as other work pauses. */
let used: NoteSession | null = null;
let isReturning = false;
function returnToUsed(): void {
  if (isReturning) return;
  isReturning = true;
  setTimeout(() => {
    isReturning = false;
    active = used;
  }, 0);
}
function setUsed(session: NoteSession): void {
  used = session === main ? null : session;
  active = used;
}
/** For React, which needs the same list until it changes. */
let listed: NoteSession[] = [main];
const listeners = new Set<() => void>();
const windowListeners = new Set<(win: Window) => () => void>();

/** Something about the open notes changed. */
export const notifyNoteSessions = (): void => {
  if (listed.length !== own.size + 1 || getAllNoteSessions().some((session, i) => session !== listed[i])) listed = getAllNoteSessions();
  for (const listener of [...listeners]) listener();
};

export const getMainNoteSession = (): NoteSession => main;
/** Work for a note that was closed meanwhile stays with that one. It must not change the note of the main window. */
export const getNoteSession = (): NoteSession => active ?? main;
export const getAllNoteSessions = (): NoteSession[] => [main, ...own];
/** The notes that have a window of their own. */
export const getOwnNoteSessions = (): NoteSession[] => [...own];
/** Whether the code now works for a note in its own window. */
export const isInNoteWindow = (): boolean => getNoteSession() !== main;
/** The document and window that show the note. `document` always means the main window. */
export const editorDocument = (): Document => (isInNoteWindow() ? getNoteSession().doc : document);
export const editorWindow = (): Window & typeof globalThis =>
  (isInNoteWindow() ? getNoteSession().win : window) as Window & typeof globalThis;

/** A value that each open note has for itself. */
export function perNote<T>(create: () => T): { get: (session?: NoteSession) => T; set: (value: T, session?: NoteSession) => void } {
  const key = Symbol('perNote');
  return {
    get(session = getNoteSession()) {
      if (!session.values.has(key)) session.values.set(key, create());
      return session.values.get(key) as T;
    },
    set(value, session = getNoteSession()) {
      session.values.set(key, value);
    },
  };
}

/** Runs the function for this note. What it starts and waits for stays with the note as well. */
export function runInNoteSession<T>(session: NoteSession, fn: () => T): T {
  const before = active;
  active = session;
  try {
    return fn();
  } finally {
    active = before;
  }
}

/** One after the other, the main window first. */
export async function forEachNoteSession(fn: () => unknown): Promise<void> {
  for (const session of [main, ...own]) {
    if (!session.isClosed) await runInNoteSession(session, fn);
  }
}

// ── Used by the code that development/keep-note-session.js adds ──

export const holdNote = (): NoteSession | null => active;

export function backToNote<T>(session: NoteSession | null, value?: T): T {
  active = session;
  if (session !== used) returnToUsed(); // after the code that follows the `await`
  return value as T;
}

export function bindNote<T>(callback: T): T {
  if (typeof callback !== 'function') return callback;
  const session = active;
  return function (this: unknown, ...args: unknown[]) {
    const before = active;
    active = session;
    try {
      return callback.apply(this, args);
    } finally {
      active = before;
    }
  } as T;
}

// ── Windows ──

// The user's own actions. Events that code causes, such as by `focus()`, belong to the note it works for.
const USER_EVENTS = [
  'pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'mousemove', 'mouseover', 'mouseout', 'click', 'dblclick',
  'auxclick', 'contextmenu', 'wheel', 'touchstart', 'touchend', 'touchmove', 'keydown', 'keyup', 'compositionstart', 'compositionend',
  'beforeinput', 'input', 'change', 'paste', 'copy', 'cut', 'dragstart', 'drag', 'dragenter', 'dragover', 'dragleave', 'drop', 'dragend',
];

/** Activates the session of a window when the user does something there. */
function followUser(win: Window, getSession: () => NoteSession): () => void {
  const onUserEvent = (event: Event): void => { if (event.isTrusted) setUsed(getSession()); };
  // Coming back to a window: its field gets the focus before any click or key
  const onFocus = (event: Event): void => { if (event.target === win || event.target === win.document) setUsed(getSession()); };
  for (const type of USER_EVENTS) win.addEventListener(type, onUserEvent, { capture: true, passive: true });
  win.addEventListener('focus', onFocus, true);
  return () => {
    for (const type of USER_EVENTS) win.removeEventListener(type, onUserEvent, true);
    win.removeEventListener('focus', onFocus, true);
  };
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') followUser(window, () => main);

/** Adds listeners to the main window now, and to each note window when it opens. */
export function onEveryNoteWindow(listen: (win: Window) => () => void): void {
  windowListeners.add(listen);
  if (typeof window !== 'undefined') listen(window);
}

/** `window.addEventListener` for all windows that show a note. */
export function listenInNoteWindows<K extends keyof WindowEventMap>(type: K, handler: (event: WindowEventMap[K]) => void, options?: boolean | AddEventListenerOptions): void {
  onEveryNoteWindow((win) => {
    const onEvent = (event: WindowEventMap[K]): void => runInNoteSession(sessionOf(win), () => handler(event));
    win.addEventListener(type, onEvent, options);
    return () => win.removeEventListener(type, onEvent, options);
  });
}

const sessionOf = (win: Window): NoteSession => [...own].find((session) => session.win === win) ?? main;

/** `document.addEventListener` for all windows that show a note. The handler works with the note of its window. */
export function listenInNoteDocuments<K extends keyof DocumentEventMap>(
  type: K,
  handler: (event: DocumentEventMap[K]) => void,
  options?: boolean | AddEventListenerOptions,
): void {
  onEveryNoteWindow((win) => {
    const doc = win.document;
    const onEvent = (event: DocumentEventMap[K]): void => runInNoteSession(sessionOf(win), () => handler(event));
    doc.addEventListener(type, onEvent, options);
    return () => doc.removeEventListener(type, onEvent, options);
  });
}

/**
 * Gives a note a window of its own: the note of the main window, with everything that was typed, or without
 * `session` an empty one. Returns what stops listening in the window.
 */
export function placeNoteInWindow(win: Window, session: NoteSession = newSession(win)): { session: NoteSession; stop: () => void } {
  if (session === main) main = newSession(window);
  session.win = win;
  session.doc = win.document;
  own.add(session);
  const stops = [followUser(win, () => session), ...[...windowListeners].map((listen) => listen(win))];
  notifyNoteSessions();
  return { session, stop: () => { for (const stop of stops) stop(); } };
}

export function removeNoteSession(session: NoteSession): void {
  own.delete(session);
  session.isClosed = true;
  if (used === session) used = null;
  if (active === session) returnToUsed(); // the rest of its own work must not reach another note
  notifyNoteSessions();
}

/** For tests. */
export function resetNoteSessions(): void {
  for (const session of [...own]) removeNoteSession(session);
  main.isClosed = true;
  main = newSession(globalThis as unknown as Window);
  active = null;
  used = null;
  isReturning = false; // the timers of a test end with it
  notifyNoteSessions();
}

// ── React ──

const NoteSessionContext = createContext<NoteSession | null>(null);
/** Around the editor of one note. */
export const NoteSessionProvider = NoteSessionContext.Provider;
/** The note a component belongs to. Outside of an editor that is the main window's. */
export const useNoteSession = (): NoteSession => useContext(NoteSessionContext) ?? main;

/**
 * React calls refs and effects whenever it renders, whichever note is active then. This ties a function to
 * the note of the component. The same function gives the same result, so React does not call a ref again.
 */
export function useNoteBinder(): <A extends unknown[], R>(fn: (...args: A) => R) => (...args: A) => R {
  const session = useNoteSession();
  return useMemo(() => {
    const bound = new WeakMap<object, unknown>();
    return <A extends unknown[], R>(fn: (...args: A) => R): ((...args: A) => R) => {
      if (!bound.has(fn)) bound.set(fn, (...args: A) => runInNoteSession(session, () => fn(...args)));
      return bound.get(fn) as (...args: A) => R;
    };
  }, [session]);
}

export function subscribeToNoteSessions(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The notes to draw an editor for. */
export const useNoteSessions = (): NoteSession[] => useSyncExternalStore(subscribeToNoteSessions, () => listed);
