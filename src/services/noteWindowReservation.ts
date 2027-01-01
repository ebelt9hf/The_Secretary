/**
 * Safari allows a new window only directly after a click. A note that is saved or created first comes
 * too late: the window is blocked, and the note would open in the main window. So the empty window opens
 * at the click, and AppBridge.noteWindow.open loads the note into it.
 */

declare const rootHandle: { isDemo?: boolean } | null | undefined;
declare const activeTab: string | undefined;

let reservedWindow: Window | null = null;

const isMacSafari = (): boolean => {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
  // An iPad also calls itself a Mac, but has a touch screen. It shows every new window over the main one.
  return /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg|Electron/.test(ua) && !navigator.maxTouchPoints;
};

/** Secretary was added to the Dock with Safari. */
export const isMacSafariWebApp = (): boolean =>
  isMacSafari() && typeof window.matchMedia === 'function' && Boolean(window.matchMedia('(display-mode: standalone)')?.matches);

/** With a size, Safari opens a window of its own and not a tab. */
export function noteWindowFeatures(): string {
  const width = Math.min(1100, window.screen?.availWidth || 1100);
  const height = Math.min(850, window.screen?.availHeight || 850);
  return `popup,width=${width},height=${height},left=${(window.screenX || 0) + 40},top=${(window.screenY || 0) + 40}`;
}

function opensNotesInOwnWindow(): boolean {
  if (!isMacSafariWebApp()) return false;
  if (typeof rootHandle !== 'undefined' && rootHandle?.isDemo) return false;
  if (typeof activeTab !== 'undefined' && activeTab === 'daily-review') return false;
  return !document.body?.classList.contains('focused-note-mode');
}

/**
 * Call it directly in the click, around everything that ends with opening a note.
 * `isRequested`: the user asked for a new window, so it also opens one from a Safari tab.
 */
export async function withNoteWindow<T>(openNote: () => Promise<T>, { isRequested = false } = {}): Promise<T> {
  let own: Window | null = null;
  if (!reservedWindow && (isRequested ? isMacSafari() : opensNotesInOwnWindow())) {
    own = window.open('', '_blank', noteWindowFeatures());
    reservedWindow = own;
  }
  try {
    return await openNote();
  } finally {
    // No note was opened, for example because it could not be saved
    if (own && reservedWindow === own) {
      reservedWindow = null;
      own.close();
    }
  }
}

/** The window that waits for a note, if there is one. It can be taken once. */
export function takeReservedNoteWindow(): Window | null {
  const taken = reservedWindow;
  reservedWindow = null;
  return taken && !taken.closed ? taken : null;
}
