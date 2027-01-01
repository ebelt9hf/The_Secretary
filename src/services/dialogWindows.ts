/**
 * Moves an open dialog into a window of its own.
 *
 * React draws each dialog into a host element (src/components/ui/DialogHost.tsx). The host itself moves to
 * the document of the new window and back, so the dialog keeps everything that was typed and still runs in
 * the main window's code. Nothing is loaded a second time.
 *
 * `document` always means the main window. Code that adds something next to a dialog's field, or listens for
 * clicks around it, uses the field's `ownerDocument`.
 */
import { listenForInlineActions } from './inlineActions';

export interface DialogHostEntry {
  host: HTMLElement;
  isOpen: () => boolean;
  /** Closes the dialog the way Escape does, which may ask about unsaved changes first. */
  requestClose: () => unknown;
  /** The host moved to another window. */
  onMoved: () => void;
}

interface DialogWindow {
  id: string;
  win: Window;
  doc: Document;
  entry: DialogHostEntry;
  stop: () => void;
}

const entries = new Set<DialogHostEntry>();
const windows = new Map<string, DialogWindow>();
let windowCount = 0;

/** A phone or tablet shows every new window over the app, so a dialog gains nothing there. */
export function canOpenDialogWindows(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  if (navigator.maxTouchPoints > 0 && /Macintosh|iPad|iPhone|Android/.test(navigator.userAgent)) return false;
  return Boolean(window.matchMedia('(hover: hover) and (pointer: fine)')?.matches);
}

let lastUsed: Window | null = null;

function noteUse(win: Window): () => void {
  const onUse = (): void => { lastUsed = win; };
  const types = ['pointerdown', 'keydown', 'focus'] as const;
  for (const type of types) win.addEventListener(type, onUse, true);
  return () => {
    for (const type of types) win.removeEventListener(type, onUse, true);
    if (lastUsed === win) lastUsed = null;
  };
}
if (typeof window !== 'undefined') noteUse(window);

/** The window the user works in: a dialog's own window, or else the main one. */
export function getActiveWindow(): Window {
  return lastUsed && !lastUsed.closed ? lastUsed : window;
}

/** For what concerns the whole app, such as closing it, wherever the user was before. */
export function returnToMainWindow(): void {
  lastUsed = window;
  if (!document.hasFocus()) window.focus();
}

/** A browser lets only the window in front use the clipboard. */
export const getClipboard = (): Clipboard => getActiveWindow().navigator?.clipboard;

export const isInOwnWindow = (element: Element | null | undefined): boolean =>
  Boolean(element && element.ownerDocument !== document);

/** Moves an element with its contents to another document. That would reset its scroll positions. */
export function moveWithScroll(host: HTMLElement, doc: Document): void {
  const scrolled = [...host.querySelectorAll<HTMLElement>('*')]
    .filter((el) => el.scrollTop || el.scrollLeft)
    .map((el) => [el, el.scrollTop, el.scrollLeft] as const);
  doc.body.appendChild(host);
  for (const [el, top, left] of scrolled) {
    el.scrollTop = top;
    el.scrollLeft = left;
  }
}

function moveHost(entry: DialogHostEntry, doc: Document): void {
  if (entry.host.parentNode === doc.body) return;
  moveWithScroll(entry.host, doc);
  entry.onMoved();
}

/** A dialog that opens from a dialog's own window, such as a question, belongs in that window. */
export function placeDialogHost(entry: DialogHostEntry): void {
  if ([...windows.values()].some((own) => own.entry === entry)) return;
  moveHost(entry, entry.isOpen() ? getActiveWindow().document : document);
}

export function addDialogHost(entry: DialogHostEntry): () => void {
  entries.add(entry);
  placeDialogHost(entry);
  return () => {
    closeWindowOf(entry);
    entries.delete(entry);
    entry.host.remove();
  };
}

function bringHostsHome(doc: Document): void {
  for (const entry of entries) {
    if (entry.host.ownerDocument === doc) moveHost(entry, document);
  }
}

function forget(own: DialogWindow): void {
  windows.delete(own.id);
  own.stop();
  own.entry.host.classList.remove('dialog-host--own');
}

/** The dialog was closed: its window goes too. */
export function closeWindowOf(entry: DialogHostEntry): void {
  for (const own of [...windows.values()]) {
    if (own.entry !== entry) continue;
    forget(own);
    own.win.close();
  }
}

/** Theme, language and platform classes, which the styles depend on. */
function copyAppearance(doc: Document, bodyClass: string): void {
  for (const name of ['lang', 'dir', 'class', 'style', 'data-theme']) {
    const value = document.documentElement.getAttribute(name);
    if (value === null) doc.documentElement.removeAttribute(name);
    else doc.documentElement.setAttribute(name, value);
  }
  for (const { name, value } of [...document.body.attributes]) {
    if (name.startsWith('data-')) doc.body.setAttribute(name, value);
  }
  doc.body.className = `${document.body.className} ${bodyClass}`;
}

function prepareDocument(win: Window, bodyClass: string): Document {
  const doc = win.document;
  const sheets: Promise<unknown>[] = [];
  for (const source of document.querySelectorAll<HTMLElement>('link[rel="stylesheet"], style')) {
    const copy = doc.importNode(source, true);
    if (source instanceof HTMLLinkElement) {
      (copy as HTMLLinkElement).href = source.href;
      sheets.push(new Promise((done) => { copy.onload = done; copy.onerror = done; }));
    }
    doc.head.appendChild(copy);
  }
  copyAppearance(doc, bodyClass);
  // Not shown before it has its styles. Hidden with `visibility`, its fields could not get the focus.
  doc.body.style.opacity = '0';
  void Promise.race([Promise.all(sheets), new Promise((done) => setTimeout(done, 1500))]).then(() => {
    doc.body.style.opacity = '';
  });
  return doc;
}

/** Returns true if there was something to close. */
export function closeTopOnEscape(event: KeyboardEvent, doc: Document): boolean {
  if (event.key !== 'Escape' || event.defaultPrevented) return false;
  const listed = (window.__secretaryEscapeStack || []).filter((item) => item.getDocument?.() === doc).at(-1);
  if (listed?.isOnTop()) {
    event.preventDefault();
    listed.close?.();
    return true;
  }
  const open = [...entries].filter((entry) => entry.host.ownerDocument === doc && entry.isOpen());
  const top = open.sort((a, b) => (a.host.compareDocumentPosition(b.host) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)).at(-1);
  if (!top) return false;
  event.preventDefault();
  void top.requestClose();
  return true;
}

/**
 * Makes an empty window part of the app: styles, theme, inline actions. `onGone` runs when the user closes
 * it. Returns what stops listening, which also takes the dialogs in it back to the main window.
 */
export function setUpAppWindow(
  win: Window,
  { bodyClass, onKeyDown, onGone }: { bodyClass: string; onKeyDown: (event: KeyboardEvent) => void; onGone: () => void },
): { doc: Document; stop: () => void } {
  const doc = prepareDocument(win, bodyClass);
  const stopActions = listenForInlineActions(win);
  const stopUse = noteUse(win);
  doc.addEventListener('keydown', onKeyDown);
  const appearance = new MutationObserver(() => copyAppearance(doc, bodyClass));
  appearance.observe(document.documentElement, { attributes: true });
  appearance.observe(document.body, { attributes: true });

  win.addEventListener('pagehide', onGone);
  const check = setInterval(() => { if (win.closed) onGone(); }, 1000);
  const closeWithApp = (): void => win.close();
  window.addEventListener('pagehide', closeWithApp);

  lastUsed = win;

  const stop = (): void => {
    clearInterval(check);
    appearance.disconnect();
    stopActions();
    stopUse();
    doc.removeEventListener('keydown', onKeyDown);
    win.removeEventListener('pagehide', onGone);
    window.removeEventListener('pagehide', closeWithApp);
    bringHostsHome(doc);
  };
  return { doc, stop };
}

/** For a new window near the main one. With a size, Safari opens a window of its own and not a tab. */
export const windowFeatures = (width: number, height: number, offset = 40): string =>
  `popup,width=${width},height=${height},left=${(window.screenX || 0) + offset},top=${(window.screenY || 0) + offset}`;

/** Call it directly in the click: browsers block the window otherwise. Returns false if it was blocked. */
export function openDialogWindow(id: string, entry: DialogHostEntry, title: string): boolean {
  const panel = entry.host.firstElementChild?.firstElementChild;
  const size = panel?.getBoundingClientRect();
  // In a narrower window, the styles for phones and small tablets apply
  const features = windowFeatures(Math.max(800, Math.round(size?.width || 0)), Math.max(420, Math.round(panel?.scrollHeight || 0) + 4));
  const win = window.open('', `secretary-dialog-${++windowCount}`, features);
  if (!win) return false;
  // Not `window.screen`: the app has its own global of that name (navigationStore.ts)
  const { availWidth, availHeight } = win.screen;
  if (win.outerWidth > availWidth || win.outerHeight > availHeight) {
    win.resizeTo(Math.min(win.outerWidth, availWidth), Math.min(win.outerHeight, availHeight));
  }

  const focused = document.activeElement as HTMLElement | null;
  const onGone = (): void => {
    if (windows.get(id) !== own) return;
    forget(own);
    if (!win.closed) win.close(); // it was reloaded and is empty now
    if (entry.isOpen()) void entry.requestClose();
  };
  const { doc, stop } = setUpAppWindow(win, {
    bodyClass: 'dialog-window', onKeyDown: (event) => { closeTopOnEscape(event, win.document); }, onGone,
  });
  doc.title = title;
  const own: DialogWindow = { id, win, doc, entry, stop };
  windows.set(id, own);
  entry.host.classList.add('dialog-host--own');
  moveHost(entry, doc);
  win.focus();
  if (focused && entry.host.contains(focused)) focused.focus();
  return true;
}

export function setDialogWindowTitle(id: string, title: string): void {
  const own = windows.get(id);
  if (own && title) own.doc.title = title;
}

export const hasDialogWindow = (id: string): boolean => windows.has(id);

export function focusDialogWindow(id: string): void {
  windows.get(id)?.win.focus();
}

/**
 * There is one task editor and one planner dialog. Before another task or block is shown, the one in its
 * own window closes, which may ask about unsaved changes. Returns false if it stays open.
 */
export async function closeDialogWindow(id: string): Promise<boolean> {
  const own = windows.get(id);
  if (!own) return true;
  await own.entry.requestClose();
  await new Promise((done) => setTimeout(done, 0)); // React removes the dialog
  return !own.entry.isOpen() || !entries.has(own.entry);
}
