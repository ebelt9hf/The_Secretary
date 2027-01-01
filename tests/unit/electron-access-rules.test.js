// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAppUrl, isExternalUrl, resolveInsideFolder } from '../../electron/access-rules.js';

const source = fs.readFileSync('electron/main.js', 'utf8');
/** Runs one top-level statement or function of the main process. */
const load = (start, context) => {
  const from = source.indexOf(start);
  expect(from, start).toBeGreaterThan(-1);
  const end = /\n\}(?:\);)?\n/g;
  end.lastIndex = from;
  vm.runInNewContext(source.slice(from, end.exec(source).index + 4), context);
};

describe('The desktop app and the user’s files', () => {
  let base, workspace;
  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), 'secretary-access-'));
    workspace = path.join(base, 'workspace');
    fs.mkdirSync(path.join(workspace, 'notes'), { recursive: true });
    fs.mkdirSync(path.join(base, 'private'));
    fs.writeFileSync(path.join(base, 'private/key.txt'), 'secret');
  });
  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  it('finds files in the workspace, also new ones in new folders', () => {
    expect(resolveInsideFolder(workspace, 'notes/a.html')).toBe(path.join(workspace, 'notes/a.html'));
    expect(resolveInsideFolder(workspace, 'new/deep/a.html')).toBe(path.join(workspace, 'new/deep/a.html'));
  });

  it('works if the workspace itself is reached through a link', () => {
    fs.symlinkSync(workspace, path.join(base, 'shortcut'));
    expect(resolveInsideFolder(path.join(base, 'shortcut'), 'notes/a.html')).toBe(path.join(base, 'shortcut/notes/a.html'));
  });

  it('does not leave the workspace', () => {
    for (const outside of ['../private/key.txt', path.join(base, 'private/key.txt'), 'a\0b', '../workspace-2/a']) {
      expect(() => resolveInsideFolder(workspace, outside), outside).toThrow();
    }
  });

  it('does not follow a link out of the workspace', () => {
    fs.symlinkSync(path.join(base, 'private'), path.join(workspace, 'linked'));
    fs.symlinkSync(path.join(base, 'private/key.txt'), path.join(workspace, 'notes/key.html'));
    fs.symlinkSync(base, path.join(workspace, 'parent'));
    fs.symlinkSync(path.join(base, 'missing'), path.join(workspace, 'dangling'));
    for (const link of ['linked/key.txt', 'linked/new.txt', 'notes/key.html', 'parent/private/key.txt', 'dangling/new.txt']) {
      expect(() => resolveInsideFolder(workspace, link), link).toThrow(expect.objectContaining({ code: 'EACCES' }));
    }
  });

  it('opens only folders that the user picked', async () => {
    const handlers = {};
    const mainWindow = {};
    const context = {
      ipcMain: { handle: (name, fn) => { handlers[name] = fn; } },
      isAuthorizedSender: () => true,
      isSafeWorkspaceDirectory: () => true,
      dialog: { showOpenDialog: async () => ({ filePaths: ['/picked'] }) },
      BrowserWindow: { fromWebContents: () => mainWindow },
      mainWindow,
      path,
      currentWorkspacePath: '',
      approvedWorkspacePaths: new Set(),
      workspaceAccess: { startNext() {}, join() {} },
      saveWorkspacePathConfig() {},
      setTimeout() {},
    };
    load('function isApprovedWorkspace(', context);
    load("ipcMain.handle('select-folder'", context);
    load("ipcMain.handle('set-workspace-path'", context);
    const open = (folder) => handlers['set-workspace-path']({ sender: {} }, folder);
    expect(await open('/picked')).toBeNull();
    await handlers['select-folder']({ sender: {} });
    expect(await open('/picked')).toMatchObject({ path: path.resolve('/picked') });
    expect(await open('/elsewhere')).toBeNull();
  });
});

describe('The desktop app and other websites', () => {
  const FOREIGN = [
    'http://localhost:51730/', 'http://localhost:5173.attacker.invalid/', 'http://localhost:5173@attacker.invalid/',
    'https://attacker.invalid/?localhost:', 'app://attacker/app.html', 'file:///etc/passwd', 'data:text/html,x', 'about:blank', '',
  ];

  it('knows its own pages by their exact address', () => {
    expect(isAppUrl('app://secretary/app.html#x', false)).toBe(true);
    expect(isAppUrl('http://localhost:5173/app.html', true)).toBe(true);
    expect(isAppUrl('http://localhost:5173/app.html', false)).toBe(false);
    for (const url of FOREIGN) expect(isAppUrl(url, true), url).toBe(false);
  });

  it('passes only links for the browser, mail and phone to the system', () => {
    for (const url of ['https://example.com', 'mailto:a@example.com', 'tel:+123']) expect(isExternalUrl(url)).toBe(true);
    for (const url of ['file:///Applications/x.app', 'smb://host/x', 'javascript:x', '']) expect(isExternalUrl(url)).toBe(false);
  });

  it('never loads another website in one of its windows', () => {
    const openExternal = vi.fn();
    const context = {
      windowsWithLinkRules: new WeakSet(), isAppUrl, isExternalUrl, isDev: false, shell: { openExternal },
      getWindowFrameOptions: () => ({}), getWindowBackgroundColor: () => '', appIconPath: '', path, __dirname: '/app',
    };
    load('function setupWindowOpenHandler(', context);
    let navigate, open;
    const win = { isDestroyed: () => false, webContents: { on: (_, fn) => { navigate = fn; }, setWindowOpenHandler: (fn) => { open = fn; } } };
    context.setupWindowOpenHandler(win);

    for (const url of FOREIGN.filter((u) => u !== 'about:blank')) {
      const event = { preventDefault: vi.fn() };
      navigate(event, url);
      expect(event.preventDefault, url).toHaveBeenCalled();
      expect(open({ url }).action, url).toBe('deny');
    }
    expect(openExternal).not.toHaveBeenCalledWith(expect.stringMatching(/^(?:file|data|app):/));
    expect(open({ url: 'app://secretary/app.html' }).action).toBe('allow');
    // The picture preview is an empty window; it gets no access to the desktop functions.
    expect(open({ url: 'about:blank' }).overrideBrowserWindowOptions.webPreferences.preload).toBeUndefined();
    // So does a dialog in its own window, which keeps a normal title bar.
    const dialog = open({ url: 'about:blank', frameName: 'secretary-dialog-1' }).overrideBrowserWindowOptions;
    expect(dialog.webPreferences).toEqual({ contextIsolation: true, nodeIntegration: false, sandbox: true });
    expect(dialog.titleBarStyle).toBeUndefined();
  });

  it('checks the sender in every channel', () => {
    const channels = source.split(/\nipcMain\.(?=handle|on)/).slice(1);
    expect(channels.length).toBeGreaterThan(40);
    const open = channels.filter((code) => !code.slice(0, 400).includes('isAuthorizedSender(event')).map((code) => code.slice(0, 50));
    expect(open).toEqual([]);
  });
});
