import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const workspaceFiles = (name) => new Map([
  ['planner.json', JSON.stringify({ events: [{ id: `event-${name}`, title: name, date: '2026-12-01', startTime: '09:00', endTime: '10:00' }] })],
  ['todos/manifest.json', JSON.stringify([{ id: `todo-${name}`, title: name, priority: 'High' }])],
  ['notes/manifest.json', JSON.stringify([{ id: `note-${name}`, title: name, path: `notes/note-${name}.html` }])],
  ['notes/note-old.html', '<html><body>old</body></html>'],
  ['colleagues.json', JSON.stringify({ version: 1, me: { id: 'me', label: 'Me' }, colleagues: [{ id: `person-${name}`, label: name }], teams: [] })],
]);

let folders;
let currentPath;
/** Delays the next read of one file in the old folder until release() is called. */
let held;
const holdNextRead = (path) => {
  let release;
  held = { path, gate: new Promise((resolve) => { release = resolve; }) };
  return release;
};
const nativeFS = {
  hasNativeFS: () => true,
  readFile: async (path) => {
    const content = folders.get(currentPath).get(path) ?? null;
    if (held?.path === path) {
      const { gate } = held;
      held = null;
      await gate;
    }
    return content;
  },
  readAsset: async () => null,
  writeFile: async (path, content) => { folders.get(currentPath).set(path, content); return true; },
  deleteFile: async (path) => folders.get(currentPath).delete(path),
  fileExists: async (path) => folders.get(currentPath).has(path),
  listFiles: async () => [],
  setWorkspacePath: async (path) => { currentPath = path; return { path, name: path }; },
};
const open = async (name) => {
  await mountFolder({ name, path: `/${name}` });
  await vi.waitFor(() => expect(plannerLoadState).toBe('ready'));
  await loadTodosManifest();
  await loadColleaguesDb();
};
const memory = () => [
  ...manifest.map((entry) => entry.id), ...todosManifest.map((entry) => entry.id),
  ...plannerEvents.map((entry) => entry.id), ...colleaguesDb.colleagues.map((entry) => entry.id),
];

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

beforeEach(async () => {
  document.body.innerHTML = '<div id="screen-main" class="active"></div><div id="screen-connect" style="display:none"></div>';
  window._isFocusedMode = true;
  window.AppBridge = { fs: nativeFS, setProgressBar: () => {} };
  window.FirebaseSyncService = undefined;
  held = null;
  folders = new Map([['/old', workspaceFiles('old')], ['/new', workspaceFiles('new')]]);
  currentPath = '/old';
  settings.storageEngine = 'filesystem';
  StorageAPI.setStorageEngine('filesystem');
  currentNote = null;
  rootHandle = null;
  await open('old');
});

describe('A load that finishes after the workspace was left', () => {
  const loads = [
    ['notes', 'notes/manifest.json', () => loadManifest()],
    ['todos', 'todos/manifest.json', () => loadTodosManifest()],
    ['planner', 'planner.json', () => loadPlanner()],
    ['colleagues', 'colleagues.json', () => loadColleaguesDb()],
    ['note index', 'notes/note-old.html', () => {
      StorageAPI.invalidateNoteCache();
      vi.spyOn(StorageAPI, 'readNoteContent').mockImplementationOnce((path) => readFile(path));
      metadataBuffer = [];
      syncMetadataIndexes();
      return hydrateMetadataFromManifestIncremental();
    }],
  ];

  it.each(loads)('does not put the old %s in the new workspace', async (_name, file, load) => {
    const release = holdNextRead(file);
    const late = load();
    await vi.waitFor(() => expect(held).toBeNull());
    await open('new');
    release();
    await late;
    expect(memory()).toEqual(['note-new', 'todo-new', 'event-new', 'person-new']);
  });

  it.each(loads.slice(0, 4))('leaves the lists empty and unsaved after signing out (%s)', async (list, file, load) => {
    const release = holdNextRead(file);
    const late = load();
    await vi.waitFor(() => expect(held).toBeNull());
    StorageAPI.closeWorkspace();
    release();
    await late;
    expect([manifest, todosManifest, plannerEvents, colleaguesDb]).toEqual([[], [], [], null]);
    expect(StorageAPI.isListSaveBlocked(list)).toBe(true);
  });

  it('ignores what was read while the desktop app still pointed to the old folder', async () => {
    let release;
    let late;
    vi.spyOn(nativeFS, 'setWorkspacePath').mockImplementationOnce(async (path) => {
      release = holdNextRead('planner.json');
      late = loadPlanner();
      await vi.waitFor(() => expect(held).toBeNull());
      currentPath = path;
      return { path };
    });
    await open('new');
    release();
    await late;
    expect(memory()).toEqual(['note-new', 'todo-new', 'event-new', 'person-new']);
  });

  it('does not finish opening a workspace that was closed meanwhile', async () => {
    const release = holdNextRead('notes/manifest.json');
    const opening = mountFolder({ name: 'new', path: '/new' });
    await vi.waitFor(() => expect(held).toBeNull());
    StorageAPI.closeWorkspace();
    document.getElementById('screen-main').classList.remove('active');
    release();
    await opening;
    expect(document.getElementById('screen-main').classList.contains('active')).toBe(false);
    expect([manifest, plannerEvents]).toEqual([[], []]);
  });

  it('loads all todos of the new workspace although the old full load is still running', async () => {
    folders.get('/new').set('todos/manifest.json', JSON.stringify([{ id: 'todo-done', title: 'done', priority: 'Done' }]));
    todosLoadState = 'partial';
    const release = holdNextRead('todos/manifest.json');
    const late = ensureTodosManifestFullyLoaded();
    await vi.waitFor(() => expect(held).toBeNull());
    await mountFolder({ name: 'new', path: '/new' });
    await loadTodosManifest({ nonDoneOnly: true });
    const full = ensureTodosManifestFullyLoaded();
    release();
    await Promise.all([late, full]);
    expect(todosManifest.map((entry) => entry.id)).toEqual(['todo-done']);
  });

  it('keeps the stored colleagues when one is added in a window that has not loaded them', async () => {
    await mountFolder({ name: 'new', path: '/new' });
    expect(colleaguesDb).toBeNull();
    colleaguesDb = { version: 1, me: { id: 'me', label: 'Me' }, colleagues: [{ id: 'person-added', label: 'Added' }], teams: [] };
    await saveColleaguesDb();
    const stored = JSON.parse(folders.get('/new').get('colleagues.json'));
    expect(stored.colleagues.map((entry) => entry.id).sort()).toEqual(['person-added', 'person-new']);
  });
});
