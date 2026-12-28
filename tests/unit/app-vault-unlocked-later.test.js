import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setupLegacyVault } from '../helpers/legacy-vault.js';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const event = (id, title = id) => ({ id, title, date: '2026-12-01', startTime: '09:00', endTime: '10:00' });
const todo = (id, title = id) => ({ id, title, priority: 'High' });
const note = (id, title = id) => ({ id, title, path: `notes/${id}.html`, tags: [], date: '2026-12-01' });
const people = (...ids) => ({ version: 1, me: { id: 'me', label: 'Me' }, colleagues: ids.map((id) => ({ id, label: id })), teams: [] });

/** Stands in for the cloud vault: `docs` and `notes` are what it stores. */
const createVault = () => ({
  docs: new Map(),
  notes: new Map(),
  isOnline: true,
  isAwaiting: false,
  state: { isUnlocked: false, engine: 'firebase', status: 'locked', userId: 'user-1', vaultMeta: { salt: 'salt-1' } },
  STATUS: {},
  async unlockVault(passphrase) { this.state.isUnlocked = passphrase === 'right'; return this.state.isUnlocked; },
  lockVault() { this.state.isUnlocked = false; },
  async loadPersistedVaultMeta() {},
  isAwaitingDownload() { return this.isAwaiting; },
  async getDoc(kind, id) { const json = this.docs.get(`${kind}:${id}`); return json ? JSON.parse(json) : null; },
  async putDoc(kind, id, data) { if (!this.isOnline) return false; this.docs.set(`${kind}:${id}`, JSON.stringify(data)); return true; },
  async getAllDocs() { return []; },
  async deleteDoc(kind, id) { this.docs.delete(`${kind}:${id}`); },
  getManifest() { return [...this.notes.values()]; },
  async getNote(id) { return this.notes.get(id) || null; },
  async queueSyncNote(data) { this.notes.set(data.id, { ...this.notes.get(data.id), ...data }); },
  async deleteNote(id) { this.notes.delete(id); },
  async updateNoteMetadata(id, changes) { if (this.notes.has(id)) this.notes.set(id, { ...this.notes.get(id), ...changes }); },
});
let vault;
let realService;
const inVault = (kind, id) => {
  const data = JSON.parse(vault.docs.get(`${kind}:${id}`));
  return (data.events || data.colleagues || data).map((entry) => entry.id);
};
const shown = () => ({
  planner: plannerEvents.map((entry) => entry.id),
  todos: todosManifest.map((entry) => entry.id),
  colleagues: colleaguesDb.colleagues.map((entry) => entry.id),
  notes: manifest.map((entry) => entry.id),
});
const saveAll = () => Promise.all([savePlanner(), saveTodosManifest(), saveColleaguesDb(), saveManifest({ force: true })]);

/** The opened folder has an older copy. The vault got a second entry of each kind from another device. */
let files;
const nativeFS = {
  hasNativeFS: () => true,
  readFile: async (path) => files.get(path) ?? null,
  readAsset: async () => null,
  writeFile: async (path, content) => { files.set(path, content); return true; },
  deleteFile: async (path) => files.delete(path),
  fileExists: async (path) => files.has(path),
  listFiles: async () => [],
  setWorkspacePath: async (path) => ({ path, name: path }),
};
const fillStores = () => {
  files = new Map([
    ['planner.json', JSON.stringify({ events: [event('event-1')] })],
    ['todos/manifest.json', JSON.stringify([todo('todo-1')])],
    ['colleagues.json', JSON.stringify(people('person-1'))],
    ['notes/manifest.json', JSON.stringify([note('note-1')])],
  ]);
  vault.docs.set('planner:events', JSON.stringify({ events: [event('event-1'), event('event-2')] }));
  vault.docs.set('todos:manifest', JSON.stringify([todo('todo-1'), todo('todo-2')]));
  vault.docs.set('colleagues:database', JSON.stringify(people('person-1', 'person-2')));
  vault.notes.set('note-1', note('note-1'));
  vault.notes.set('note-2', note('note-2'));
};

const unlock = async () => {
  await submitCloudSyncUnlock({ passphrase: 'right' });
  expect(vault.state.isUnlocked).toBe(true);
};
const openLocked = async () => {
  await mountFolder({ name: 'folder', path: '/folder' });
  await vi.waitFor(() => expect(plannerLoadState).toBe('ready'));
  await loadTodosManifest();
  await loadColleaguesDb();
};

beforeAll(() => {
  window.toast = vi.fn();
  loadScriptsIntoGlobal([
    'js/translations.js', 'js/app-i18n.js', 'js/app-calendar-sync.js', 'js/app-state.js', 'js/app-utils.js',
    'js/app-fs.js', 'js/app-idb.js', 'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js', 'js/app-overlay.js',
    'js/app-planner.js', 'js/app-todos-board.js', 'js/app-collab.js', 'js/app-init.js',
    'js/app-crypto.js', 'js/app-firebase-sync.js',
  ]);
  realService = window.FirebaseSyncService;
  window.broadcastSync = vi.fn();
  window.renderInspectorPanel = vi.fn();
});

beforeEach(async () => {
  window.toast = vi.fn();
  window.showToast = vi.fn();
  document.body.innerHTML = '<div id="screen-main" class="active"></div><div id="screen-connect" style="display:none"></div>';
  window._isFocusedMode = true;
  window.AppBridge = { fs: nativeFS, setProgressBar: () => {} };
  Object.values(VaultIDBStorage._memFallback).forEach((store) => store.clear());
  StorageAPI.clearSyncQueue();
  vault = createVault();
  window.FirebaseSyncService = vault;
  settings.storageEngine = 'firebase';
  StorageAPI.setStorageEngine('firebase');
  currentNote = null;
  rootHandle = null;
  fillStores();
  await openLocked();
});

afterEach(() => { window.FirebaseSyncService = undefined; });

describe('A vault that is unlocked after the lists were loaded', () => {
  it('starts with the copy of this device', () => {
    expect(shown()).toEqual({ planner: ['event-1'], todos: ['todo-1'], colleagues: ['person-1'], notes: ['note-1'] });
  });

  it('shows the lists of the vault and saves nothing older over them', async () => {
    await unlock();
    expect(shown().planner).toEqual(['event-1', 'event-2']);
    expect(shown().todos.sort()).toEqual(['todo-1', 'todo-2']);
    expect(shown().colleagues.sort()).toEqual(['person-1', 'person-2']);
    expect(shown().notes.sort()).toEqual(['note-1', 'note-2']);
    await saveAll();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2']);
    expect(inVault('todos', 'manifest').sort()).toEqual(['todo-1', 'todo-2']);
    expect(inVault('colleagues', 'database').sort()).toEqual(['person-1', 'person-2']);
    expect([...vault.notes.keys()]).toEqual(['note-1', 'note-2']);
  });

  it('gets what a note window keeps that stays locked, without a restart', async () => {
    const broadcast = vi.spyOn(SyncBroadcastBus, 'broadcast');
    await StorageAPI.writeNoteContent('notes/note-1.html', 'typed in the locked window', { id: 'note-1', title: 'note-1' });
    expect(broadcast).toHaveBeenCalledWith('LOCKED_EDIT_KEPT');
    broadcast.mockRestore();
    await vault.unlockVault('right'); // the main window
    SyncBroadcastBus.handleMessage({ type: 'LOCKED_EDIT_KEPT' }, vault);
    await vi.waitFor(() => expect(vault.notes.get('note-1').contentHtml).toBe('typed in the locked window'));
    await vi.waitFor(async () => expect(await StorageAPI.hasLockedEdits()).toBe(false));
  });

  it('gets a note deleted in a locked window into its trash', async () => {
    vault.docs.set('trash:manifest', JSON.stringify([{ filename: 'old.html', title: 'old' }]));
    await StorageAPI.moveToTrash('notes/note-1.html', { id: 'note-1', title: 'note-1', content: 'its text' });
    await vault.unlockVault('right');
    await StorageAPI.sendLockedEdits();
    expect(vault.notes.has('note-1')).toBe(false);
    expect((await StorageAPI.listTrash()).map(({ filename }) => filename)).toEqual(['note-1.html', 'old.html']);
    expect((await vault.getDoc('trash', 'note-1.html')).content).toBe('its text');
  });

  it('cannot send the older lists, even if nobody loads them again', async () => {
    await vault.unlockVault('right');
    await saveAll();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2']);
    expect(inVault('todos', 'manifest')).toEqual(['todo-1', 'todo-2']);
    expect(inVault('colleagues', 'database')).toEqual(['person-1', 'person-2']);
  });

  it('cannot send a save that was waiting when the vault was unlocked', async () => {
    const process = StorageAPI._processSyncQueue;
    StorageAPI._processSyncQueue = async () => {};
    plannerEvents = [...plannerEvents, event('event-mine')];
    const save = savePlanner();
    await vi.waitFor(() => expect(StorageAPI.getSyncQueue()).toHaveLength(1));
    await vault.unlockVault('right');
    StorageAPI._processSyncQueue = process;
    await StorageAPI._processSyncQueue();
    await save;
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2']);
    await reloadListsFromVault();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2', 'event-mine']);
  });

  it('adds, changes and deletes in the vault what was edited while it was locked', async () => {
    vault.docs.set('planner:events', JSON.stringify({ events: [event('event-1', 'theirs'), event('event-2')] }));
    plannerEvents = [...plannerEvents, event('event-mine')];
    todosManifest = todosManifest.filter((entry) => entry.id !== 'todo-1');
    colleaguesDb = { ...colleaguesDb, colleagues: [...colleaguesDb.colleagues, { id: 'person-mine', label: 'Mine' }] };
    await savePlanner();
    await saveTodosManifest({ deletedIds: ['todo-1'] });
    await saveColleaguesDb();
    await unlock();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2', 'event-mine']);
    expect(JSON.parse(vault.docs.get('planner:events')).events[0].title).toBe('theirs');
    expect(inVault('todos', 'manifest')).toEqual(['todo-2']);
    expect(inVault('colleagues', 'database').sort()).toEqual(['person-1', 'person-2', 'person-mine']);
    expect(shown().planner).toEqual(['event-1', 'event-2', 'event-mine']);
    expect(shown().todos).toEqual(['todo-2']);
  });

  it('sends edits only once', async () => {
    plannerEvents = [...plannerEvents, event('event-mine')];
    await savePlanner();
    await unlock();
    plannerEvents = plannerEvents.filter((entry) => entry.id !== 'event-mine');
    await savePlanner();
    await reloadListsFromVault();
    expect(shown().planner).toEqual(['event-1', 'event-2']);
  });

  it('keeps edits after a restart while the vault is still locked', async () => {
    plannerEvents = [...plannerEvents, event('event-mine')];
    await savePlanner();
    await openLocked();
    expect(shown().planner).toEqual(['event-1', 'event-mine']);
    plannerEvents = [...plannerEvents, event('event-later')];
    await savePlanner();
    await unlock();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2', 'event-mine', 'event-later']);
  });

  it('sends edits when the vault is unlocked while the workspace opens', async () => {
    plannerEvents = [...plannerEvents, event('event-mine')];
    await savePlanner();
    await vault.unlockVault('right');
    await openLocked();
    expect(shown().planner).toEqual(['event-1', 'event-2', 'event-mine']);
  });

  it('sends notes that were written, changed and deleted', async () => {
    await StorageAPI.writeNoteContent('notes/note-mine.html', '<html><body>mine</body></html>', { title: 'Mine' });
    manifest = [{ ...manifest[0], pinned: true }, note('note-mine', 'Mine')];
    await saveManifest({ force: true });
    await unlock();
    expect(vault.notes.get('note-mine')).toMatchObject({ title: 'Mine', contentHtml: '<html><body>mine</body></html>' });
    expect(vault.notes.get('note-1')).toMatchObject({ title: 'note-1', pinned: true });
    expect(vault.notes.has('note-2')).toBe(true);
  });

  it('keeps an edit that the vault does not take until it does', async () => {
    plannerEvents = [...plannerEvents, event('event-mine')];
    await savePlanner();
    vault.isOnline = false;
    await unlock();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2']);
    vault.isOnline = true;
    await reloadListsFromVault();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2', 'event-mine']);
  });

  it('waits for the documents of the vault before adding edits', async () => {
    plannerEvents = [...plannerEvents, event('event-mine')];
    await savePlanner();
    vault.isAwaiting = true;
    await unlock();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2']);
    vault.isAwaiting = false;
    await reloadListsFromVault();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2', 'event-mine']);
  });

  it('does not send edits to another vault, but does after a passphrase change', async () => {
    plannerEvents = [...plannerEvents, event('event-mine')];
    await savePlanner();
    vault.state.vaultMeta = { salt: 'salt-2' };
    vault.state.userId = 'user-2';
    await unlock();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2']);
    vault.state.userId = 'user-1';
    await reloadListsFromVault();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2', 'event-mine']);
  });

  it('does not fill a vault whose lists have not arrived with the older ones', async () => {
    vault.docs.clear();
    vault.isAwaiting = true;
    await unlock();
    await saveAll();
    expect(vault.docs.has('colleagues:database') ? inVault('colleagues', 'database') : []).not.toContain('person-1');
    expect(vault.docs.has('todos:manifest') ? inVault('todos', 'manifest') : []).not.toContain('todo-1');
  });

  it('adds what was entered while nothing could be shown', async () => {
    files.clear();
    await openLocked();
    expect(shown()).toEqual({ planner: [], todos: [], colleagues: [], notes: [] });
    plannerEvents = [event('event-mine')];
    await saveAll();
    await unlock();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2', 'event-mine']);
    expect(inVault('todos', 'manifest')).toEqual(['todo-1', 'todo-2']);
    expect(inVault('colleagues', 'database')).toEqual(['person-1', 'person-2']);
  });
});

describe.each([
  ['signing out', () => confirmLogOffWithLocalWipeUI(), () => StorageAPI.wipeAllLocalData],
  ['closing the app', () => handleMainWindowCloseRequest(), () => executeSaveAndExitWithProgressBar],
])('Deleting the data of this device when %s', (_name, act, deletion) => {
  let wipe;
  let closeAndDelete;
  beforeEach(() => {
    wipe = StorageAPI.wipeAllLocalData;
    closeAndDelete = executeSaveAndExitWithProgressBar;
    StorageAPI.wipeAllLocalData = vi.fn();
    window.executeSaveAndExitWithProgressBar = globalThis.executeSaveAndExitWithProgressBar = vi.fn();
    window.showCloudExitConfirmDialog = globalThis.showCloudExitConfirmDialog = async () => 'close_and_delete';
    document.body.insertAdjacentHTML('beforeend', '<div id="topbar-main-row"></div>');
    document.body.className = ''; // a main window
    window._isFocusedMode = globalThis._isFocusedMode = false;
    vault.signOut = vi.fn(async () => {});
    window.showConfirmDialog = globalThis.showConfirmDialog = vi.fn(async () => false);
  });
  afterEach(() => {
    StorageAPI.wipeAllLocalData = wipe;
    window.executeSaveAndExitWithProgressBar = globalThis.executeSaveAndExitWithProgressBar = closeAndDelete;
  });
  const edit = async () => {
    plannerEvents = [...plannerEvents, event('event-mine')];
    await savePlanner();
  };

  it('keeps everything if the user cancels because of edits made while the vault was locked', async () => {
    await edit();
    expect(await act()).toBe(false);
    expect(showConfirmDialog).toHaveBeenCalledWith(expect.stringContaining('not in the cloud yet'), expect.anything());
    expect(deletion()).not.toHaveBeenCalled();
    expect(vault.signOut).not.toHaveBeenCalled();
    await unlock();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2', 'event-mine']);
  });

  it('goes on if the user accepts the loss', async () => {
    await edit();
    showConfirmDialog.mockResolvedValue(true);
    expect(await act()).toBe(true);
    expect(deletion()).toHaveBeenCalled();
  });

  it('sends the edits without asking if the vault is unlocked', async () => {
    await edit();
    await vault.unlockVault('right');
    expect(await act()).toBe(true);
    expect(showConfirmDialog).not.toHaveBeenCalled();
    expect(inVault('planner', 'events')).toEqual(['event-1', 'event-2', 'event-mine']);
    expect(deletion()).toHaveBeenCalled();
  });

  it.each([
    ['writes that cannot be sent', () => { vault.hasPendingCloudWrites = () => true; vault.flushQueue = async () => {}; }],
    ['writes left from an earlier session', () => VaultIDBStorage.appendWAL({ id: 'wal-1', type: 'doc', timestamp: 1 })],
  ])('asks about %s', async (_what, prepare) => {
    await prepare();
    expect(await act()).toBe(false);
    expect(deletion()).not.toHaveBeenCalled();
  });
});

describe('The sync service after unlocking', () => {
  let sendDocs;
  let vaultMeta;
  let remoteDocs;

  beforeEach(async () => {
    window.FirebaseSyncService = realService;
    realService.lockVault();
    realService.state.userId = 'user-1';
    window.FirebaseBridge = undefined;
    vi.spyOn(CryptoEngine, 'setupVault').mockImplementationOnce(setupLegacyVault);
    vaultMeta = (await realService.setupVault('a-long-test-passphrase')).vaultMeta;
    const encrypted = await CryptoEngine.encryptData(realService.state.masterKey, { data: { events: [event('event-1'), event('event-2')] } });
    remoteDocs = { planner__events: { ...encrypted, kind: 'planner', docId: 'events', updatedAt: Date.now() + 1000 } };
    realService.lockVault();
    realService.state.docsCache?.clear();
    realService.state.pendingDocsQueue.clear(); // of the previous test
    VaultIDBStorage._memFallback.docs.clear();
    window.FirebaseBridge = globalThis.FirebaseBridge = {
      init: () => true,
      ensureAuth: async () => ({ uid: 'user-1' }),
      getUserId: () => 'user-1',
      getVaultMeta: async () => vaultMeta,
      listenVault: (_user, onNotes) => { onNotes({}); return () => {}; },
      listenDocs: (_user, onDocs) => { sendDocs = onDocs; return () => {}; },
    };
    sendDocs = null;
    StorageAPI.setStorageEngine('firebase');
    await openLocked();
    plannerEvents = [...plannerEvents, event('event-mine')];
    await savePlanner();
  });

  afterEach(() => {
    realService.lockVault();
    clearTimeout(realService.state.syncTimer);
    window.FirebaseBridge = globalThis.FirebaseBridge = undefined;
  });

  it('waits for the current documents', async () => {
    const unlocked = realService.unlockVault('a-long-test-passphrase', vaultMeta);
    await vi.waitFor(() => expect(sendDocs).not.toBeNull());
    await sendDocs(remoteDocs);
    expect(await unlocked).toBe(true);
    expect(realService.isAwaitingDownload()).toBe(false);
    await reloadListsFromVault();
    expect(shown().planner).toEqual(['event-1', 'event-2', 'event-mine']);
  });

  it('keeps edits for later when the documents take long, and adds them when they arrive', async () => {
    const unlocked = realService.unlockVault('a-long-test-passphrase', vaultMeta);
    expect(await unlocked).toBe(true);
    expect(realService.isAwaitingDownload()).toBe(true);
    await reloadListsFromVault();
    expect(shown().planner).toEqual(['event-1', 'event-mine']);
    plannerEvents = [...plannerEvents, event('event-later')];
    await savePlanner();
    expect(await realService.getDoc('planner', 'events')).toBeNull();
    await sendDocs(remoteDocs);
    await vi.waitFor(() => expect(shown().planner).toEqual(['event-1', 'event-2', 'event-mine', 'event-later']));
    expect((await realService.getDoc('planner', 'events')).events.map((entry) => entry.id))
      .toEqual(['event-1', 'event-2', 'event-mine', 'event-later']);
  }, 10000);

  it('shows later changes from another device before they can be saved over', async () => {
    const unlocked = realService.unlockVault('a-long-test-passphrase', vaultMeta);
    await vi.waitFor(() => expect(sendDocs).not.toBeNull());
    await sendDocs({});
    await unlocked;
    await reloadListsFromVault();
    await sendDocs(remoteDocs);
    await vi.waitFor(() => expect(shown().planner).toContain('event-2'));
  });
});
