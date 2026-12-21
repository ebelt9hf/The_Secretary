import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

const PASS = 'a-long-test-passphrase';
const PROPOSALS = [{ id: 'agent-1', title: 'Review', date: '2026-12-02', startTime: '14:00', endTime: '15:00', type: 'work', status: 'pending' }];
const CHAT = '.secretary/chat-history.json';
const event = (id) => ({ id, title: id, date: '2026-12-01', startTime: '09:00', endTime: '10:00' });
const todo = (id) => ({ id, title: id, priority: 'High' });
const people = (id) => ({ version: 1, me: { id: 'me', label: 'Me' }, colleagues: [{ id, label: id }], teams: [{ id: `team-${id}`, label: id }] });
const html = (text) => `<html><body><p>${text}</p></body></html>`;
const chat = (id) => ({ conversations: [{ id, title: id }], currentConversationId: id, messages: {}, attachments: {} });

let files;
let failingPath;
const nativeFS = {
  hasNativeFS: () => true,
  readFile: async (path) => files.get(path) ?? null,
  readAsset: async (path) => (files.has(path) ? `data:image/png;base64,${files.get(path)}` : null),
  writeFile: async (path, content) => {
    if (path === failingPath) throw new Error('disk full');
    files.set(path, content);
    return true;
  },
  deleteFile: async (path) => files.delete(path),
  fileExists: async (path) => files.has(path),
  listFiles: async (dir) => [...files.keys()].filter((path) => path.startsWith(`${dir}/`) && !path.slice(dir.length + 1).includes('/'))
    .map((path) => ({ name: path.split('/').pop(), isFile: true, isDirectory: false })),
  setWorkspacePath: async (path) => ({ path, name: path }),
};
const folderFiles = () => new Map([
  ['planner.json', JSON.stringify({ events: [event('event-folder')] })],
  ['todos/manifest.json', JSON.stringify([todo('todo-folder')])],
  ['colleagues.json', JSON.stringify(people('person-folder'))],
  ['notes/manifest.json', JSON.stringify([
    { id: 'note-folder', title: 'Folder note', path: 'notes/note-folder.html', pinned: true },
    { id: '2026-12-01', title: 'Daily', path: 'notes/2026-12-01.html' },
  ])],
  ['notes/note-folder.html', html('from the folder')],
  ['notes/2026-12-01.html', html('daily of the folder')],
]);
const inFolder = (path) => (JSON.parse(files.get(path)).events || JSON.parse(files.get(path))).map((entry) => entry.id);

let sync;
let cloudMeta;
const inVault = async (kind, id) => {
  const data = await sync.getDoc(kind, id);
  return (data.events || data.colleagues || data).map((entry) => entry.id);
};
const shown = () => ({
  planner: plannerEvents.map((entry) => entry.id),
  todos: todosManifest.map((entry) => entry.id),
  notes: manifest.map((entry) => entry.id).sort(),
  colleagues: colleaguesDb.colleagues.map((entry) => entry.id),
});
const loadLists = async () => {
  await loadTodosManifest();
  await loadColleaguesDb();
};
const saveAll = () => Promise.all([savePlanner(), saveTodosManifest(), saveColleaguesDb(), saveManifest({ force: true })]);
const fillVault = async () => {
  await sync.putDoc('planner', 'events', { events: [event('event-cloud')] });
  await sync.putDoc('todos', 'manifest', [todo('todo-cloud')]);
  await sync.putDoc('colleagues', 'database', people('person-cloud'));
  await sync.queueSyncNote({ id: '2026-12-01', title: 'Daily', path: 'notes/2026-12-01.html', contentHtml: html('daily of the vault') });
};
const folder = { name: 'folder', path: '/folder' };
const open = async (handle, engine) => {
  settings.storageEngine = engine;
  StorageAPI.setStorageEngine(engine);
  await mountFolder(handle);
  await loadLists();
};
const FOLDER_LISTS = { planner: ['event-folder'], todos: ['todo-folder'], notes: ['2026-12-01', 'note-folder'], colleagues: ['person-folder'] };
const CLOUD_LISTS = { planner: ['event-cloud'], todos: ['todo-cloud'], notes: ['2026-12-01'], colleagues: ['person-cloud'] };

beforeAll(() => {
  window.toast = vi.fn();
  loadScriptsIntoGlobal([
    'js/translations.js', 'js/app-i18n.js', 'js/app-calendar-sync.js', 'js/app-state.js', 'js/app-utils.js',
    'js/app-fs.js', 'js/app-idb.js', 'js/app-storage.js', 'js/storage-migration.js', 'js/app-notes.js', 'js/app-board.js',
    'js/app-overlay.js', 'js/app-planner.js', 'js/app-todos-board.js', 'js/app-collab.js', 'js/app-init.js',
    'js/app-crypto.js', 'js/app-firebase-sync.js',
  ]);
  sync = window.FirebaseSyncService;
  window.broadcastSync = vi.fn();
  window.renderInspectorPanel = vi.fn();
  globalThis.showMigrationProgressDialog = () => ({ update: () => {}, close: () => {} });
});

beforeEach(async () => {
  localStorage.clear();
  document.body.innerHTML = '<div id="screen-main" class="active"></div><div id="screen-connect" style="display:none"></div>';
  window._isFocusedMode = true;
  window.AppBridge = { fs: nativeFS, setProgressBar: () => {} };
  window.showToast = globalThis.showToast = vi.fn();
  window.showConfirmDialog = globalThis.showConfirmDialog = vi.fn(async () => true);
  files = folderFiles();
  failingPath = null;
  currentNote = null;
  rootHandle = null;
  cloudMeta = null;
  window.FirebaseBridge = globalThis.FirebaseBridge = {
    init: () => true,
    ensureAuth: async () => ({ uid: 'user-1' }),
    getUserId: () => 'user-1',
    getVaultMeta: async () => cloudMeta,
    createVaultMeta(...args) { return this.saveVaultMeta(...args); },
    saveVaultMeta: async (_user, meta) => { cloudMeta = meta; return true; },
    getAllNotes: async () => [],
    listenVault: (_user, onNotes) => { onNotes({}); return () => {}; },
    listenDocs: (_user, onDocs) => { onDocs({}); return () => {}; },
  };
  sync.lockVault();
  sync.state.userId = 'user-1';
  await sync.setupVault(PASS);
  sync.flushQueue = async () => {};
});

afterEach(() => {
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  window.FirebaseBridge = globalThis.FirebaseBridge = undefined;
});

describe('Switching between the vault and the folder', () => {
  beforeEach(async () => {
    await fillVault();
    await open(folder, 'firebase');
    expect(shown()).toEqual(CLOUD_LISTS);
  });

  it('shows the lists of the folder and does not write those of the vault into it', async () => {
    await StorageAPI.readNoteContent('notes/2026-12-01.html');
    await changeStorageEngineUI('filesystem');
    expect(StorageAPI.getStorageEngine()).toBe('filesystem');
    await loadLists();
    expect(shown()).toEqual(FOLDER_LISTS);
    expect(await StorageAPI.readNoteContent('notes/2026-12-01.html')).toBe(html('daily of the folder'));
    await saveAll();
    expect(inFolder('planner.json')).toEqual(['event-folder']);
    expect(inFolder('todos/manifest.json')).toEqual(['todo-folder']);
    expect(await inVault('planner', 'events')).toEqual(['event-cloud']);
  });

  it('does not take the vault for the copy of a folder without lists', async () => {
    files.clear();
    await changeStorageEngineUI('filesystem');
    await loadLists();
    await saveAll();
    expect(shown()).toEqual({ planner: [], todos: [], notes: [], colleagues: [] });
    expect(inFolder('todos/manifest.json')).toEqual([]);
  });

  it('saves pending edits to the vault first, and shows it again after switching back', async () => {
    plannerEvents = [...plannerEvents, event('event-mine')];
    savePlanner();
    await changeStorageEngineUI('filesystem');
    expect(await inVault('planner', 'events')).toEqual(['event-cloud', 'event-mine']);
    await changeStorageEngineUI('firebase');
    await loadLists();
    expect(shown()).toEqual({ ...CLOUD_LISTS, planner: ['event-cloud', 'event-mine'] });
    await saveAll();
    expect(inFolder('planner.json')).toEqual(['event-folder']);
  });

  it('stays in the vault when there is no folder', async () => {
    await open({ name: 'Firebase Cloud Vault' }, 'firebase');
    await changeStorageEngineUI('filesystem');
    await revertToFilesystemUI();
    expect(StorageAPI.getStorageEngine()).toBe('firebase');
    expect(sync.state.isUnlocked).toBe(true);
    expect(shown()).toEqual(CLOUD_LISTS);
    expect(showToast).toHaveBeenCalledWith(expect.stringContaining('open a folder'), true);
  });

  it('writes the vault into the folder when reverting, and goes on with it', async () => {
    await sync.saveAsset('image.png', 'data:image/png;base64,AAAA');
    await revertToFilesystemUI();
    expect(StorageAPI.getStorageEngine()).toBe('filesystem');
    expect(files.get('notes/_assets/image.png')).toContain('AAAA');
    await loadLists();
    expect(shown()).toEqual(CLOUD_LISTS);
    await saveAll();
    expect(inFolder('planner.json')).toEqual(['event-cloud']);
    expect(files.get('notes/2026-12-01.html')).toBe(html('daily of the vault'));
    expect(JSON.parse(files.get('secretary-settings.json')).storageEngine).toBe('filesystem');
  });

  it.each(['planner.json', 'notes/2026-12-01.html'])('goes on with the vault when writing %s fails', async (path) => {
    failingPath = path;
    await revertToFilesystemUI();
    expect(StorageAPI.getStorageEngine()).toBe('firebase');
    expect(shown()).toEqual(CLOUD_LISTS);
    expect(await inVault('todos', 'manifest')).toEqual(['todo-cloud']);
    plannerEvents = [...plannerEvents, event('event-mine')];
    await savePlanner();
    expect(await inVault('planner', 'events')).toEqual(['event-cloud', 'event-mine']);
  });

  it('does not revert while the data of the vault is incomplete', async () => {
    const wait = sync.waitForDownload;
    sync.waitForDownload = async () => {};
    sync._awaitedDownloads.add('docs');
    await revertToFilesystemUI();
    sync.waitForDownload = wait;
    expect(StorageAPI.getStorageEngine()).toBe('firebase');
    expect(inFolder('planner.json')).toEqual(['event-folder']);
  });
});

describe.each(['signin', 'link'])('Connecting an open folder to a vault (%s)', (mode) => {
  const connect = async () => {
    document.body.insertAdjacentHTML('beforeend', `
      <input id="sync-setup-email" value="test@example.com"><input id="sync-setup-auth-password" value="secret123">
      <input id="sync-setup-passphrase" value="${PASS}"><input id="sync-setup-code" value="SEC-TEST"><input id="sync-setup-sync-code" value="SEC-TEST">
      <button id="btn-submit-cloud-sync" data-mode="${mode}"></button>`);
    sync.signInWithEmail = async () => ({ uid: 'user-1' });
    await submitCloudSyncSetup();
    await loadLists();
  };

  it('goes on in the vault with the data of the folder', async () => {
    files.set('planner-proposals.json', JSON.stringify({ version: 1, proposals: PROPOSALS }));
    files.set('stash/idea.txt', 'an idea');
    files.set('notes/_assets/image.png', 'AAAA');
    files.set(CHAT, JSON.stringify(chat('chat-folder')));
    files.set('.trash/old.html', html('deleted'));
    files.set('.trash/manifest.json', JSON.stringify([{ filename: 'old.html', title: 'Old' }]));
    await open(folder, 'filesystem');
    plannerEvents = [...plannerEvents, event('event-mine')];
    savePlanner();
    await connect();

    expect(StorageAPI.getStorageEngine()).toBe('firebase');
    expect(settings.storageEngine).toBe('firebase');
    expect(shown()).toEqual({ ...FOLDER_LISTS, planner: ['event-folder', 'event-mine'] });
    expect(manifest.find((entry) => entry.id === 'note-folder').pinned).toBe(true);
    expect(colleaguesDb.teams.map((entry) => entry.id)).toContain('team-person-folder');
    expect(await StorageAPI.readNoteContent('notes/note-folder.html')).toBe(html('from the folder'));
    expect((await sync.getDoc('stash', 'idea.txt')).content).toBe('an idea');
    expect((await sync.getDoc('chat', 'history')).conversations[0].id).toBe('chat-folder');
    expect((await sync.getDoc('trash', 'manifest'))[0].filename).toBe('old.html');
    expect(await sync.getAsset('image.png')).toContain('AAAA');
    expect(showConfirmDialog).toHaveBeenCalledTimes(1);
    expect(showConfirmDialog.mock.calls[0][0]).toContain('_migrated_to_cloud_backup');
    expect(JSON.parse(files.get('planner-proposals.json')).proposals).toEqual(PROPOSALS);
  });

  it('keeps what both have when only one has lists', async () => {
    for (const path of ['planner.json', 'todos/manifest.json', 'notes/manifest.json', 'notes/note-folder.html', 'notes/2026-12-01.html']) files.delete(path);
    await fillVault();
    await open(folder, 'filesystem');
    await connect();
    expect(shown()).toEqual({ ...CLOUD_LISTS, colleagues: expect.arrayContaining(['person-folder', 'person-cloud']) });
  });

  it('stays on the folder when the data of the vault does not arrive', async () => {
    await open(folder, 'filesystem');
    sync.lockVault();
    FirebaseBridge.listenDocs = () => () => {};
    const wait = sync.waitForDownload;
    sync.waitForDownload = async () => {};
    await connect();
    sync.waitForDownload = wait;
    expect(StorageAPI.getStorageEngine()).toBe('filesystem');
    expect(settings.storageEngine).toBe('filesystem');
    expect(shown()).toEqual(FOLDER_LISTS);
    await saveAll();
    expect(inFolder('planner.json')).toEqual(['event-folder']);
  });

  it('stays on the folder when the user cancels', async () => {
    await fillVault();
    globalThis.showSyncConflictModalUI = window.showSyncConflictModalUI = vi.fn(async () => ({ cancelled: true }));
    await open(folder, 'filesystem');
    await connect();
    expect(showSyncConflictModalUI).toHaveBeenCalled();
    expect(showConfirmDialog).not.toHaveBeenCalled();
    expect(StorageAPI.getStorageEngine()).toBe('filesystem');
    await saveAll();
    expect(inFolder('planner.json')).toEqual(['event-folder']);
    expect(await inVault('planner', 'events')).toEqual(['event-cloud']);
  });

  it('uploads and moves nothing if the user wants to stay on the folder', async () => {
    await open(folder, 'filesystem');
    const before = new Map(files);
    showConfirmDialog.mockResolvedValue(false);
    await connect();
    expect(StorageAPI.getStorageEngine()).toBe('filesystem');
    expect(settings.storageEngine).toBe('filesystem');
    expect(sync.getManifest()).toEqual([]);
    expect(await sync.getDoc('planner', 'events')).toBeNull();
    for (const path of before.keys()) if (path !== 'secretary-settings.json') expect(files.get(path)).toBe(before.get(path));
    expect(shown()).toEqual(FOLDER_LISTS);
    plannerEvents = [...plannerEvents, event('event-mine')];
    await savePlanner();
    expect(inFolder('planner.json')).toEqual(['event-folder', 'event-mine']);
  });

  it('does not ask for an empty folder', async () => {
    files.clear();
    await fillVault();
    await open(folder, 'filesystem');
    await connect();
    expect(showConfirmDialog).not.toHaveBeenCalled();
    expect(shown()).toEqual(CLOUD_LISTS);
  });

  it('asks if the folder has only a stash', async () => {
    files = new Map([['stash/idea.txt', 'an idea']]);
    await open(folder, 'filesystem');
    showConfirmDialog.mockResolvedValue(false);
    await connect();
    expect(showConfirmDialog).toHaveBeenCalled();
    expect(files.has('stash/idea.txt')).toBe(true);
  });

  it('does not merge the demo', async () => {
    await fillVault();
    await open({ name: 'Demo Workspace (Sandbox)', isDemo: true, isVirtual: true }, 'filesystem');
    plannerEvents = [event('event-demo')];
    await connect();
    expect(shown()).toEqual(CLOUD_LISTS);
  });
});

describe('Settings of the vault', () => {
  it('are read after unlocking, without the folder and key data of another device', async () => {
    await open(folder, 'firebase');
    const { vaultMeta } = settings;
    sync.lockVault();
    settings.workingLanguage = 'en';
    const cloudSettings = { workingLanguage: 'fr', folder: { path: '/other-computer' }, storageEngine: 'filesystem', vaultMeta: { salt: 'old' } };
    await sync.unlockVault(PASS);
    await sync.putDoc('settings', 'config', cloudSettings);
    await reloadListsFromVault();
    expect(settings.workingLanguage).toBe('fr');
    expect(settings.folder.path).toBe('/folder');
    expect(settings.storageEngine).toBe('firebase');
    expect(settings.vaultMeta).toEqual(vaultMeta);
    expect(StorageAPI._sanitizeSettingsForCloud(settings)).not.toHaveProperty('folder');
  });
});

describe('Logging off', () => {
  const isKeepOffered = async () => {
    document.body.insertAdjacentHTML('beforeend', `
      <div id="modal-logoff-confirm" class="modal-overlay"><div id="logoff-keep-cache-card"></div><button id="btn-logoff-keep-cache"></button></div>`);
    await handleLogOffUI();
    const isShown = (id) => document.getElementById(id).style.display !== 'none';
    expect(isShown('logoff-keep-cache-card')).toBe(isShown('btn-logoff-keep-cache'));
    return isShown('btn-logoff-keep-cache');
  };

  it.each([
    ['a vault opened from a folder', folder],
    ['a vault without a folder', { name: 'Firebase Cloud Vault' }],
  ])('offers to keep the local copies of %s, and keeps them', async (_name, handle) => {
    await fillVault();
    await open(handle, 'firebase');
    expect(await isKeepOffered()).toBe(true);
    const before = new Map(files);
    await confirmStandardSignOutUI();
    expect(sync.state.isUnlocked).toBe(false);
    expect([...plannerEvents, ...todosManifest, ...manifest]).toEqual([]);
    expect([...files]).toEqual(expect.arrayContaining([...before]));
    expect(await VaultIDBStorage.getRecord('docs', 'planner__events')).toMatchObject({ docId: 'events' });
  });

  it('does not offer it for a folder or the demo', async () => {
    await open(folder, 'filesystem');
    expect(await isKeepOffered()).toBe(false);
    await startDemoWorkspaceFromLanding();
    document.getElementById('modal-logoff-confirm').remove();
    expect(await isKeepOffered()).toBe(false);
  });
});
