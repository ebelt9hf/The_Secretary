// @vitest-environment node
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkspaceAccess, requestWindowSave, saveAndCloseWindows } from '../../electron/workspace-windows.js';

/** Stands in for a BrowserWindow. `answer` is what it replies when it is asked to save. */
function createWindow(answer) {
  const win = new EventEmitter();
  let isDestroyed = false;
  win.isDestroyed = () => isDestroyed;
  win.destroy = () => { isDestroyed = true; win.emit('closed'); };
  win.webContents = {
    ipc: new EventEmitter(),
    isCrashed: () => false,
    isLoadingMainFrame: () => false,
    send: vi.fn(() => {
      if (answer !== undefined) queueMicrotask(() => win.webContents.ipc.emit('note-save-complete', {}, answer));
    }),
  };
  return win;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('Closing the other windows before the workspace changes', () => {
  it('closes windows that have saved and keeps those that could not', async () => {
    const saved = createWindow(true);
    const failed = createWindow(false);
    expect(await saveAndCloseWindows([saved, failed], 1000, { sendToCloud: true })).toEqual([failed]);
    expect(saved.webContents.send).toHaveBeenCalledWith('request-save-window', { sendToCloud: true });
    expect([saved.isDestroyed(), failed.isDestroyed()]).toEqual([true, false]);
  });

  it('keeps a window that does not answer in time', async () => {
    const silent = createWindow();
    const closing = saveAndCloseWindows([silent], 1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await closing).toEqual([silent]);
    expect(silent.isDestroyed()).toBe(false);
  });

  it('goes on when the user closes the window meanwhile, or when it has nothing to save', async () => {
    const win = createWindow();
    const request = requestWindowSave(win, 1000);
    win.destroy();
    expect(await request).toBe(true);
    expect(await requestWindowSave(win, 1000)).toBe(true);
    const crashed = createWindow();
    crashed.webContents.isCrashed = () => true;
    expect(await requestWindowSave(crashed, 1000)).toBe(true);
  });
});

describe('Access to the workspace folder', () => {
  it('is refused to windows of the previous workspace until they open the current one', () => {
    const access = createWorkspaceAccess();
    const main = {};
    const note = {};
    access.join(main);
    access.join(note);
    access.startNext(main);
    expect(() => access.assertCurrent(main)).not.toThrow();
    // The code tells readers that the file may exist, so that they do not take it for empty.
    expect(() => access.assertCurrent(note)).toThrow(expect.objectContaining({ code: 'EWORKSPACECLOSED' }));
    access.join(note);
    expect(() => access.assertCurrent(note)).not.toThrow();
  });
});
