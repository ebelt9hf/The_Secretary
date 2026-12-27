/**
 * Note, chat and focus windows keep data of the workspace they opened. When the main window changes
 * to another one, they must save and close first, and must not reach the new workspace's files.
 */
export function createWorkspaceAccess() {
  const openedBy = new WeakMap(); // webContents -> number of the workspace it has open
  let current = 0;
  return {
    join(webContents) {
      openedBy.set(webContents, current);
    },
    /** From now on, only windows that join again can use the workspace folder. */
    startNext(webContents) {
      current += 1;
      openedBy.set(webContents, current);
    },
    assertCurrent(webContents) {
      if (!openedBy.has(webContents) || openedBy.get(webContents) === current) return;
      const error = new Error('Access denied: this window belongs to a workspace that is no longer open');
      error.code = 'EWORKSPACECLOSED';
      throw error;
    }
  };
}

/** Asks a window to save. Resolves to 'saved', to 'unsaved' if it has changes left, or to 'silent'. */
function askWindowToSave(win, timeoutMs, options) {
  if (win.isDestroyed()) return Promise.resolve('saved');
  const { webContents } = win;
  if (webContents.isCrashed() || webContents.isLoadingMainFrame()) return Promise.resolve('saved'); // nothing to save
  return new Promise((resolve) => {
    const finish = (result) => {
      clearTimeout(timer);
      webContents.ipc.removeListener('note-save-complete', onAnswer);
      win.removeListener('closed', onClosed);
      resolve(result);
    };
    const onAnswer = (_event, isSaved) => finish(isSaved !== false ? 'saved' : 'unsaved');
    const onClosed = () => finish('saved'); // a window saves before it closes itself
    const timer = setTimeout(() => finish('silent'), timeoutMs);
    webContents.ipc.on('note-save-complete', onAnswer);
    win.once('closed', onClosed);
    webContents.send('request-save-window', options);
  });
}

/** Asks a window to save. Resolves to false if it has changes left or does not answer in time. */
export async function requestWindowSave(win, timeoutMs, options = {}) {
  return (await askWindowToSave(win, timeoutMs, options)) === 'saved';
}

/**
 * Keeps a window open until it has saved, as a page that closes cannot wait for its last save.
 * If it cannot save, it stays open and asks the user itself. If it does not answer, it stays open
 * once: the next attempt closes it, so that a window that hangs can still be closed.
 */
export function saveBeforeClosing(win, timeoutMs, mustCloseNow) {
  let isSaving = false;
  let isHanging = false;
  win.on('close', async (event) => {
    if (isHanging || mustCloseNow()) return;
    event.preventDefault();
    if (isSaving) return;
    isSaving = true;
    const result = await askWindowToSave(win, timeoutMs, { isClosedByUser: true });
    isSaving = false;
    isHanging = result === 'silent';
    if (result === 'saved' && !win.isDestroyed()) win.destroy();
  });
}

/** Resolves to the windows that could not save. They stay open, the others are closed. */
export async function saveAndCloseWindows(wins, timeoutMs, options = {}) {
  const unsaved = [];
  await Promise.all(wins.map(async (win) => {
    if (!(await requestWindowSave(win, timeoutMs, options))) unsaved.push(win);
    else if (!win.isDestroyed()) win.destroy();
  }));
  return unsaved;
}
