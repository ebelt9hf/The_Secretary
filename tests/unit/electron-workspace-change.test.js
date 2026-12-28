// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createWorkspaceAccess } from '../../electron/workspace-windows.js';

/** Runs the main process's handlers that change the workspace, with windows that stand for real ones. */
function createMainProcess() {
  const source = fs.readFileSync('electron/main.js', 'utf8');
  const handlers = {};
  const mainWindow = {};
  const context = {
    ipcMain: { handle: (name, fn) => { handlers[name] = fn; } },
    isAuthorizedSender: () => true,
    isSafeWorkspaceDirectory: () => true,
    BrowserWindow: { fromWebContents: (sender) => sender.win },
    mainWindow,
    path,
    currentWorkspacePath: '',
    approvedWorkspacePaths: new Set(),
    isChangingWorkspace: false,
    workspaceAccess: createWorkspaceAccess(),
    windowsClosing: async () => {},
    discardNoteWindowPool: () => {},
    prewarmNoteWindow: () => {},
    setTimeout: () => {},
    bringToFront: () => {},
  };
  context.saveWorkspacePathConfig = (folder) => { context.currentWorkspacePath = folder; };
  context.saveAndCloseOtherWindows = async () => { await context.windowsClosing(); return []; };
  for (const name of ['set-workspace-path', 'close-other-windows']) {
    const start = source.indexOf(`ipcMain.handle('${name}'`);
    vm.runInNewContext(source.slice(start, source.indexOf('\n});', start) + 4), context);
  }
  const createWindow = (win = {}) => ({ win });
  const main = createWindow(mainWindow);
  return {
    context,
    main,
    createWindow,
    open: (sender, folder, options) => handlers['set-workspace-path']({ sender }, folder, options),
    closeOtherWindows: () => handlers['close-other-windows']({ sender: main }),
    canWrite: (sender) => {
      try {
        context.workspaceAccess.assertCurrent(sender);
        return true;
      } catch (e) {
        return false;
      }
    },
  };
}

describe('The desktop app when the main window changes its workspace', () => {
  let app;

  beforeEach(async () => {
    app = createMainProcess();
    await app.open(app.main, '/old');
  });

  it('lets a window that opened meanwhile write if the change is cancelled', async () => {
    const noteWindow = app.createWindow();
    app.context.windowsClosing = () => app.open(noteWindow, '/old');
    expect(await app.closeOtherWindows()).toBe(true);
    // The user cancels: the main window keeps its workspace.
    expect(app.canWrite(noteWindow)).toBe(true);
    expect(app.canWrite(app.createWindow())).toBe(true);
  });

  it('keeps a window of the previous workspace out of the next one in the same folder', async () => {
    expect(await app.closeOtherWindows()).toBe(true);
    const noteWindow = app.createWindow();
    await app.open(noteWindow, '/old');
    await app.open(app.main, '/old', { isReopened: true });
    expect(app.canWrite(noteWindow)).toBe(false);
    expect(app.canWrite(app.main)).toBe(true);
  });

  it('keeps the other windows when the main window opens the same workspace after a reload', async () => {
    const noteWindow = app.createWindow();
    await app.open(noteWindow, '/old');
    await app.open(app.main, '/old');
    expect(app.canWrite(noteWindow)).toBe(true);
  });

  it('keeps a window of the previous folder out of the next one', async () => {
    const noteWindow = app.createWindow();
    await app.open(noteWindow, '/old');
    expect(await app.closeOtherWindows()).toBe(true);
    await app.open(app.main, '/new', { isReopened: true });
    expect(app.canWrite(noteWindow)).toBe(false);
    expect(await app.open(noteWindow, '/old')).toBeNull();
  });
});
