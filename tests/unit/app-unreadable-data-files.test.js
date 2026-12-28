import fs from 'fs';
import vm from 'vm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const PLANNER = 'planner.json';
const TODOS = 'todos/manifest.json';
const NOTES = 'notes/manifest.json';
const PEOPLE = 'colleagues.json';
const SETTINGS = 'secretary-settings.json';

const event = (id, title = id) => ({ id, title, date: '2026-12-01', startTime: '09:00', endTime: '10:00' });
const goodFiles = () => new Map([
  [PLANNER, JSON.stringify({ events: [event('event-1'), event('event-2')] })],
  [TODOS, JSON.stringify([{ id: 'todo-1', title: 'one', priority: 'High' }])],
  [NOTES, JSON.stringify([{ id: 'note-1', title: 'one', path: 'notes/note-1.html' }])],
  ['notes/note-1.html', '<html><body>one</body></html>'],
  [PEOPLE, JSON.stringify({ version: 1, me: { id: 'me', label: 'Me' }, colleagues: [{ id: 'person-1', label: 'One' }], teams: [] })],
  [SETTINGS, JSON.stringify({ username: 'Stored name' })],
]);

let files;
let denied; // paths that exist but cannot be read now
let folderCount = 0;
let folder;
let toasts;

const domError = (name) => Object.assign(new Error(name), { name });
/** A folder as the browser's file access gives it. */
const webFolder = (name, prefix = '') => ({
  name: prefix ? prefix.split('/').at(-2) : name,
  async getDirectoryHandle(part, { create } = {}) {
    const path = `${prefix}${part}/`;
    if (!create && ![...files.keys()].some((file) => file.startsWith(path))) throw domError('NotFoundError');
    return webFolder(name, path);
  },
  async getFileHandle(part, { create } = {}) {
    const path = prefix + part;
    if (!files.has(path) && !create) throw domError('NotFoundError');
    return {
      async getFile() {
        if (denied.has(path)) throw domError('NotReadableError');
        return { text: async () => files.get(path) };
      },
      async createWritable() {
        let content = '';
        return { write: async (data) => { content += data; }, close: async () => { files.set(path, content); }, abort: async () => {} };
      },
    };
  },
  async removeEntry(part) { files.delete(prefix + part); },
  async *entries() {},
});
/** The same folder in the desktop app. */
const nativeFS = {
  hasNativeFS: () => true,
  readFile: async (path) => {
    if (denied.has(path)) throw new Error('EACCES: permission denied');
    return files.get(path) ?? null;
  },
  readAsset: async () => null,
  writeFile: async (path, content) => { files.set(path, content); return true; },
  deleteFile: async (path) => files.delete(path),
  fileExists: async (path) => files.has(path),
  listFiles: async () => [],
  setWorkspacePath: async (path) => ({ path, name: path }),
};

const open = async () => {
  await mountFolder(folder);
  await vi.waitFor(() => expect(['ready', 'error']).toContain(plannerLoadState));
  await loadTodosManifest();
  await loadColleaguesDb();
};
const hasKeptCopy = (path) => [...files.keys()].some((file) => file.startsWith(path.replace('.json', '.unreadable-')));
const keptCopies = (path) => [...files].filter(([file]) => file.startsWith(path.replace('.json', '.unreadable-'))).map(([, content]) => content);
const stored = (path) => {
  const data = JSON.parse(files.get(path));
  return (data.events || data.colleagues || data).map((entry) => entry.id);
};
const waitForNotice = () => new Promise((resolve) => setTimeout(resolve, 1600));

beforeAll(() => {
  window.toast = vi.fn();
  loadScriptsIntoGlobal([
    'js/translations.js', 'js/app-i18n.js', 'js/app-calendar-sync.js', 'js/app-state.js', 'js/app-utils.js',
    'js/app-fs.js', 'js/app-idb.js', 'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js', 'js/app-overlay.js',
    'js/app-planner.js', 'js/app-todos-board.js', 'js/app-collab.js', 'js/app-init.js',
  ]);
  window.broadcastSync = vi.fn();
  window.renderInspectorPanel = vi.fn();
});

const setUp = async (kind) => {
  document.body.innerHTML = '<div id="screen-main"></div><div id="screen-connect"></div>';
  window._isFocusedMode = true;
  window.AppBridge = kind === 'desktop' ? { fs: nativeFS, setProgressBar: () => {} } : undefined;
  window.FirebaseSyncService = undefined;
  toasts = [];
  StorageAPI._unreadableNoticeTimer = null; // stopped after the test before
  window.__secretaryEventBus = { emit: (name, payload) => { if (name === 'app:toast') toasts.push(payload.message); } };
  settings.storageEngine = 'filesystem';
  StorageAPI.setStorageEngine('filesystem');
  Object.values(VaultIDBStorage._memFallback).forEach((store) => store.clear());
  files = goodFiles();
  denied = new Set();
  currentNote = null;
  rootHandle = null;
  folderCount += 1;
  const name = `folder-${folderCount}`;
  folder = kind === 'desktop' ? { name, path: `/${name}` } : webFolder(name);
};

describe.each(['browser', 'desktop'])('Data files that cannot be read (%s)', (kind) => {
  beforeEach(() => setUp(kind));

  const damage = {
    'is cut off': (path) => files.set(path, files.get(path).slice(0, -5)),
    'cannot be read by the system': (path) => denied.add(path),
  };
  const lists = [
    ['planner', PLANNER, () => savePlanner()],
    ['todos', TODOS, () => saveTodosManifest()],
    ['notes', NOTES, () => saveManifest({ force: true })],
    ['colleagues', PEOPLE, () => saveColleaguesDb()],
  ];

  describe.each(Object.keys(damage))('when the file %s', (how) => {
    it.each(lists)('does not replace the %s with an empty list', async (_name, path, save) => {
      damage[how](path);
      const before = files.get(path);
      await open();
      // Loading the colleagues saves them if there are none. The default teams make them never empty.
      if (path !== PEOPLE) await save();
      expect(files.get(path)).toBe(before);
    });

    it.each(lists)('uses the saved copy of the %s', async (_name, path, save) => {
      await open();
      await Promise.all(lists.map(([, , saveList]) => saveList()));
      const ids = stored(path);
      damage[how](path);
      await open();
      denied.clear();
      await save();
      expect(stored(path)).toEqual(ids);
    });
  });

  it('keeps the damaged file before the first save and goes on working', async () => {
    files.set(PLANNER, '{"events": [{"id": "event-1", "tit');
    await open();
    expect(hasKeptCopy(PLANNER)).toBe(false);
    plannerEvents = [event('event-new')];
    await savePlanner();
    plannerEvents = [...plannerEvents, event('event-next')];
    await savePlanner();
    expect(keptCopies(PLANNER)).toEqual(['{"events": [{"id": "event-1", "tit']);
    expect(stored(PLANNER)).toEqual(['event-new', 'event-next']);
  });

  it('adds edits to the file when it can be read again', async () => {
    denied.add(PLANNER);
    await open();
    expect(plannerEvents).toEqual([]);
    plannerEvents = [event('event-new')];
    denied.clear();
    await savePlanner();
    plannerEvents = [...plannerEvents, event('event-next')];
    await savePlanner();
    expect(stored(PLANNER)).toEqual(['event-1', 'event-2', 'event-new', 'event-next']);
  });

  it('keeps the edits made while the file could not be read', async () => {
    await open();
    denied.add(PLANNER);
    await open();
    expect(plannerEvents.map((entry) => entry.id)).toEqual(['event-1', 'event-2']);
    plannerEvents = [...plannerEvents, event('event-new')];
    await savePlanner();
    expect(stored(PLANNER)).toEqual(['event-1', 'event-2']);
    denied.clear();
    files.set(PLANNER, JSON.stringify({ events: [event('event-1', 'renamed elsewhere'), event('event-2')] }));
    await savePlanner();
    expect(stored(PLANNER)).toEqual(['event-1', 'event-2', 'event-new']);
    expect(JSON.parse(files.get(PLANNER)).events[0].title).toBe('renamed elsewhere');
    StorageAPI.clearSyncQueue();
  });

  it('keeps damaged settings and the damaged note index', async () => {
    files.set(SETTINGS, '{"username": ');
    files.set('notes/metadata-buffer.json', '{"items": [');
    await open();
    await StorageAPI.writeSettings(settings);
    await saveManifest({ force: true });
    expect(keptCopies(SETTINGS)).toEqual(['{"username": ']);
    expect(keptCopies('notes/metadata-buffer.json')).toEqual(['{"items": [']);
    expect(stored(NOTES)).toEqual(['note-1']);
  });

  it('names all unreadable files in one message, once', async () => {
    await open();
    files.set(PLANNER, '{');
    denied.add(TODOS);
    await open();
    await loadPlanner();
    await waitForNotice();
    await loadPlanner();
    await waitForNotice();
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toContain('Planner (planner.json)');
    expect(toasts[0]).toContain('Todos (todos/manifest.json)');
    expect(toasts[0]).toContain('last saved copy');
  });

  it('says when there is no copy', async () => {
    files.set(PLANNER, '{');
    await open();
    await waitForNotice();
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toContain('No copy was found');
  });

  it('does not use the copy of another folder', async () => {
    await open();
    folder = kind === 'desktop' ? { name: 'other', path: '/other' } : webFolder('other');
    files.set(PLANNER, '{');
    await open();
    expect(plannerEvents).toEqual([]);
  });

  it('treats missing files as a new workspace, without a message', async () => {
    files.clear();
    await open();
    plannerEvents = [event('event-first')];
    await savePlanner();
    await waitForNotice();
    expect(stored(PLANNER)).toEqual(['event-first']);
    expect(toasts).toEqual([]);
  });

  it('reads lists larger than 10 MB', async () => {
    files.set(PLANNER, JSON.stringify({ events: [event('event-1', 'x'.repeat(11 * 1024 * 1024))] }));
    await open();
    expect(plannerEvents.map((entry) => entry.id)).toEqual(['event-1']);
  });
});

describe('The desktop app reads a file', () => {
  const source = fs.readFileSync('electron/main.js', 'utf8');
  const handler = (name) => {
    const start = source.indexOf(`ipcMain.handle('${name}'`);
    const code = source.slice(start, source.indexOf('\n});', start) + 4);
    let registered;
    const readError = (code) => async () => { throw Object.assign(new Error(code), { code }); };
    return (errorCode) => {
      vm.runInNewContext(code, {
        ipcMain: { handle: (_name, fn) => { registered = fn; } },
        isAuthorizedSender: () => true,
        resolveWorkspaceFilePath: (path) => path,
        fs: { promises: { readFile: readError(errorCode), access: readError(errorCode) }, constants: {} },
        console: { warn: () => {} },
      });
      return registered({}, PLANNER);
    };
  };

  it('tells a missing file from one that cannot be read', async () => {
    expect(await handler('fs-read-file')('ENOENT')).toBeNull();
    await expect(handler('fs-read-file')('EACCES')).rejects.toThrow('EACCES');
    expect(await handler('fs-file-exists')('ENOENT')).toBe(false);
    expect(await handler('fs-file-exists')('EACCES')).toBe(true);
  });
});
