import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const event = (id) => ({ id, title: id, date: '2026-12-01', startTime: '09:00', endTime: '10:00' });
const todo = (id) => ({ id, title: id, priority: 'High' });
const note = (id) => ({ id, title: id, path: `notes/${id}.html` });
const workspaceFiles = (name) => new Map([
  ['planner.json', JSON.stringify({ events: [event(`event-${name}`)] })],
  ['todos/manifest.json', JSON.stringify([todo(`todo-${name}`)])],
  ['notes/manifest.json', JSON.stringify([note(`note-${name}`)])],
]);

/** Stands in for Electron's main process: several folders, one of them current. */
let folders;
let currentPath;
let beforeRead;
const files = () => folders.get(currentPath);
const nativeFS = {
  hasNativeFS: () => true,
  readFile: async (path) => { await beforeRead(path); return files().get(path) ?? null; },
  readAsset: async () => null,
  writeFile: async (path, content) => { files().set(path, content); return true; },
  deleteFile: async (path) => files().delete(path),
  fileExists: async (path) => files().has(path),
  listFiles: async () => [],
  selectFolder: async () => ({ path: '/new', name: 'new' }),
  setWorkspacePath: async (path) => { await Promise.resolve(); currentPath = path; return { path, name: path }; },
};
const ids = (folder, file) => {
  const data = JSON.parse(folders.get(folder).get(file));
  return (data.events || data).map((entry) => entry.id);
};
const listIds = (folder) => [
  ...ids(folder, 'notes/manifest.json'), ...ids(folder, 'todos/manifest.json'), ...ids(folder, 'planner.json'),
];
/** The saves that timers and calendar polling can start at any moment. */
const saveLists = () => Promise.all([saveManifest({ force: true }), saveTodosManifest(), savePlanner()]);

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
  window.toast = vi.fn();
  window.showToast = vi.fn();
  document.body.innerHTML = '<div id="screen-main" class="active"></div><div id="screen-connect" style="display:none"></div>';
  window._isFocusedMode = true; // mountFolder then loads the data without rendering the whole app
  beforeRead = async () => {};
  folders = new Map([['/old', workspaceFiles('old')], ['/new', workspaceFiles('new')]]);
  currentPath = '/old';
  window.AppBridge = { fs: nativeFS, setProgressBar: () => {} };
  window.FirebaseSyncService = undefined;
  settings.storageEngine = 'filesystem';
  StorageAPI.setStorageEngine('filesystem');
  currentNote = null;
  rootHandle = null;
  await mountFolder({ name: 'old', path: '/old' });
  await vi.waitFor(() => expect(plannerLoadState).toBe('ready'));
  await loadTodosManifest();
});

afterEach(() => { window.FirebaseSyncService = undefined; });

describe('Switching to another workspace', () => {
  it('keeps list saves of the old workspace out of both folders while the new one loads', async () => {
    const saves = [];
    // Limited, because the todos save reads too.
    beforeRead = async () => { if (saves.length < 10) saves.push(saveLists()); };
    await mountFolder({ name: 'new', path: '/new' });
    await vi.waitFor(() => expect(plannerLoadState).toBe('ready'));
    beforeRead = async () => {};
    await Promise.all(saves);

    expect(saves.length).toBeGreaterThan(0);
    expect(listIds('/old')).toEqual(['note-old', 'todo-old', 'event-old']);
    expect(listIds('/new')).toEqual(['note-new', 'todo-new', 'event-new']);
  });

  it('does not save emptied lists while the desktop app still points to the old folder', async () => {
    let saves;
    vi.spyOn(nativeFS, 'setWorkspacePath').mockImplementationOnce(async (path) => {
      saves = saveLists();
      await new Promise((resolve) => setTimeout(resolve, 20));
      currentPath = path;
      return { path };
    });
    await mountFolder({ name: 'new', path: '/new' });
    await saves;
    expect(listIds('/old')).toEqual(['note-old', 'todo-old', 'event-old']);
  });

  it('finishes pending saves in the old workspace first', async () => {
    manifest = [...manifest, note('note-late')];
    saveManifest();
    todosManifest = [...todosManifest, todo('todo-late')];
    saveTodosManifest();
    plannerEvents = [...plannerEvents, event('event-late')];
    savePlanner();
    await mountFolder({ name: 'new', path: '/new' });

    expect(listIds('/old')).toEqual(['note-old', 'note-late', 'todo-old', 'todo-late', 'event-old', 'event-late']);
    expect(listIds('/new')).toEqual(['note-new', 'todo-new', 'event-new']);
  });

  it('saves edits again once the lists are loaded, in a note window that never loads the todos too', async () => {
    await mountFolder({ name: 'new', path: '/new' });
    await vi.waitFor(() => expect(plannerLoadState).toBe('ready'));
    manifest = [...manifest, note('note-added')];
    todosManifest = [...todosManifest, todo('todo-added')];
    plannerEvents = [...plannerEvents, event('event-added')];
    await saveLists();
    expect(ids('/new', 'notes/manifest.json')).toEqual(['note-new', 'note-added']);
    expect(ids('/new', 'todos/manifest.json').sort()).toEqual(['todo-added', 'todo-new']);
    expect(ids('/new', 'planner.json')).toEqual(['event-new', 'event-added']);
  });

  it('does not carry the old lists into an empty workspace', async () => {
    folders.set('/empty', new Map());
    await mountFolder({ name: 'empty', path: '/empty' });
    await vi.waitFor(() => expect(plannerLoadState).toBe('ready'));
    await loadTodosManifest();
    expect([manifest, todosManifest, plannerEvents]).toEqual([[], [], []]);
    plannerEvents = [event('event-first')];
    await savePlanner();
    expect(ids('/empty', 'planner.json')).toEqual(['event-first']);
  });

  it('allows planner saves again after the planner could not be loaded', async () => {
    vi.spyOn(StorageAPI, 'hasPlanner').mockRejectedValueOnce(new Error('disk error'));
    await mountFolder({ name: 'new', path: '/new' });
    await vi.waitFor(() => expect(plannerLoadState).toBe('error'));
    plannerEvents = [event('event-after-error')];
    await savePlanner();
    expect(ids('/new', 'planner.json')).toEqual(['event-after-error']);
  });

  it('leaves the vault for a picked folder only once the desktop app has accepted it', async () => {
    window.FirebaseSyncService = { STATUS: {}, state: { engine: 'firebase', isUnlocked: false }, loadPersistedVaultMeta: async () => {} };
    settings.storageEngine = 'firebase';
    vi.spyOn(nativeFS, 'setWorkspacePath').mockResolvedValueOnce(null);
    await expect(mountFolder({ name: 'new', path: '/new' }, { usesFolderStorage: true })).rejects.toThrow();
    expect([settings.storageEngine, StorageAPI.getStorageEngine()]).toEqual(['firebase', 'firebase']);
    await mountFolder({ name: 'new', path: '/new' }, { usesFolderStorage: true });
    expect([settings.storageEngine, StorageAPI.getStorageEngine()]).toEqual(['filesystem', 'filesystem']);
  });

  it('closes the workspace when the desktop app cannot switch to the folder', async () => {
    vi.spyOn(nativeFS, 'setWorkspacePath').mockResolvedValueOnce(null);
    await expect(mountFolder({ name: 'new', path: '/new' })).rejects.toThrow();
    await saveLists();
    expect(rootHandle).toBeNull();
    expect(listIds('/old')).toEqual(['note-old', 'todo-old', 'event-old']);
  });
});

describe('Signing out of the cloud', () => {
  let cloud;
  let service;

  const openVault = () => {
    cloud = new Map([
      ['planner/events', { events: [event('event-cloud')] }],
      ['todos/manifest', [todo('todo-cloud')]],
    ]);
    service = {
      STATUS: {},
      state: { engine: 'firebase', isUnlocked: true, localCache: new Map([['n', {}]]) },
      getManifest: () => [note('note-cloud')],
      getDoc: async (kind, id) => cloud.get(`${kind}/${id}`) ?? null,
      putDoc: vi.fn(async (kind, id, data) => { cloud.set(`${kind}/${id}`, data); }),
      hasPendingCloudWrites: () => true,
      flushQueue: vi.fn(async () => {}),
      loadPersistedVaultMeta: async () => {},
      signOut: vi.fn(async () => {}),
      lockVault() { this.state.isUnlocked = false; },
    };
    window.FirebaseSyncService = service;
    settings.storageEngine = 'firebase';
    cloud.set('settings/config', { storageEngine: 'firebase' });
    plannerEvents = cloud.get('planner/events').events;
    todosManifest = cloud.get('todos/manifest');
    manifest = [note('note-cloud')];
  };

  it.each(['firebase', 'filesystem'])('never saves the emptied lists afterwards (%s)', async (engine) => {
    openVault();
    service.state.engine = engine;
    await confirmStandardSignOutUI();
    await saveLists();

    service.state.isUnlocked = true; // signed in again, data not loaded yet
    service.putDoc.mockClear();
    await saveLists();

    expect(listIds('/old')).toEqual(['note-old', 'todo-old', 'event-old']);
    expect(service.putDoc).not.toHaveBeenCalled();
    expect([manifest, todosManifest, plannerEvents]).toEqual([[], [], []]);
    expect(window.toast).not.toHaveBeenCalled();
  });

  it('sends pending changes to the cloud before the vault is locked', async () => {
    openVault();
    service.signOut.mockImplementation(async () => {
      expect(cloud.get('todos/manifest').map((entry) => entry.id)).toContain('todo-late');
      expect(service.flushQueue).toHaveBeenCalled();
    });
    todosManifest = [...todosManifest, todo('todo-late')];
    saveTodosManifest();
    expect(await confirmStandardSignOutUI()).toBe(true);
    expect(service.signOut).toHaveBeenCalled();
  });

  it('keeps the workspace usable when signing out fails', async () => {
    openVault();
    service.signOut.mockRejectedValue(new Error('offline'));
    expect(await confirmStandardSignOutUI()).toBe(false);
    plannerEvents = [...plannerEvents, event('event-next')];
    await savePlanner();
    expect(cloud.get('planner/events').events.map((entry) => entry.id)).toEqual(['event-cloud', 'event-next']);
  });

  it('opens the vault again after the next sign-in, and then saves', async () => {
    openVault();
    await confirmStandardSignOutUI();
    service.state.isUnlocked = true;
    await finalizeCloudSyncSessionUI();
    await vi.waitFor(() => expect(plannerLoadState).toBe('ready'));
    expect(rootHandle?.name).toBe('Firebase Cloud Vault');
    expect(plannerEvents.map((entry) => entry.id)).toEqual(['event-cloud']);

    plannerEvents = [...plannerEvents, event('event-next')];
    await savePlanner();
    expect(cloud.get('planner/events').events.map((entry) => entry.id)).toEqual(['event-cloud', 'event-next']);
  });

  it.each([
    ['a folder', '#btn-open-folder', 'new', () => ids('/new', 'planner.json')],
    ['the demo', '#btn-demo', 'Demo Workspace (Sandbox)', async () => {
      return JSON.parse(await readFile('planner.json')).events.map((entry) => entry.id);
    }],
  ])('saves again after opening %s from the landing screen', async (_name, button, opened, savedIds) => {
    openVault();
    await confirmStandardSignOutUI();
    document.body.insertAdjacentHTML('beforeend', '<button id="btn-open-folder"></button><button id="btn-demo"></button>');
    document.getElementById('btn-demo').onclick = () => startDemoWorkspaceFromLanding();
    document.querySelector(button).click();
    await vi.waitFor(() => {
      expect(rootHandle?.name).toBe(opened);
      expect(plannerLoadState).toBe('ready');
    });
    plannerEvents = [event('event-next')];
    await savePlanner();
    expect(await savedIds()).toEqual(['event-next']);
    expect(ids('/old', 'planner.json')).toEqual(['event-old']);
  });
});
