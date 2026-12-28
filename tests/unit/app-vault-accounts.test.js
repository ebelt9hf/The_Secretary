import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { createFakeCloud } from '../helpers/fake-cloud.js';

const ANNA = 'passphrase-of-anna';
const BEN = 'passphrase-of-ben';

let sync;
let cloud;

const note = (id) => ({ id, title: id, contentHtml: `text of ${id}` });
const saveNote = (id, debounceMs = 0) => sync.queueSyncNote(note(id), debounceMs);
const signIn = (name) => sync.signInWithEmail(`${name}@example.com`, 'account-password');
const signOut = () => signOutAndLockVault();
const signInAndOpen = async (name, pass) => {
  await signIn(name);
  expect(await openAccountVault(pass)).toBe(pass);
};
const titles = () => sync.getManifest().map(({ title }) => title).sort();
const notesInCloud = (uid) => Object.keys(cloud.vault(uid).notes).sort();
/** Like closing and opening the app: only what is stored on this device remains. */
const restartApp = () => {
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  for (const value of Object.values(sync.state)) if (value instanceof Map) value.clear();
  Object.assign(sync.state, { vaultMeta: null, userId: 'default_user', isAnonymous: false });
  Object.assign(sync, { _authUid: null, _hasSignedIn: false, _syncCode: null });
  VaultIDBStorage._openDatabase(VaultIDBStorage._readAccounts().active);
};
/** The state in which an earlier version left this device: nothing says whose data it is. */
const forgetOwner = () => {
  localStorage.removeItem('secretary_vault_databases');
  delete settings.vaultOwner;
};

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
});

beforeEach(() => {
  window.showToast = globalThis.showToast = vi.fn();
  localStorage.clear();
  for (const key of ['vaultMeta', 'vaultOwner', 'vaultId', 'rememberPassphrase']) delete settings[key];
  restartApp();
  VaultIDBStorage._closedMemFallbacks.clear();
  Object.values(VaultIDBStorage._memFallback).forEach((store) => store.clear());
  cloud = createFakeCloud();
  window.FirebaseBridge = globalThis.FirebaseBridge = cloud.bridge;
  settings.storageEngine = 'firebase';
  StorageAPI.setStorageEngine('firebase');
  sync.state.engine = 'firebase';
});

afterEach(() => {
  vi.restoreAllMocks();
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  window.FirebaseBridge = globalThis.FirebaseBridge = undefined;
});

describe('Another account on the same device', () => {
  beforeEach(async () => {
    await signInAndOpen('anna', ANNA);
    await saveNote('anna-note');
    globalThis.todosManifest = [{ id: 'todo-of-anna' }];
  });

  it('without a vault gets a new one, with its own passphrase and without the data of the previous account', async () => {
    await sync.savePassphraseLocally(ANNA);
    await signOut();
    await signInAndOpen('ben', BEN);
    expect(titles()).toEqual([]);
    expect(await sync.getNote('anna-note')).toBeNull();
    expect(await sync.getSavedPassphrase()).toBeNull();
    expect(todosManifest).toEqual([]);
    expect(StorageAPI.isListSaveBlocked('todos')).toBe(true);
    await saveNote('ben-note');
    expect(notesInCloud('ben')).toEqual(['ben-note']);
    expect(notesInCloud('anna')).toEqual(['anna-note']);
    expect(cloud.vault('ben').meta.canaryCiphertext).not.toBe(cloud.vault('anna').meta.canaryCiphertext);
  });

  it('with a vault opens that one, also without signing out before', async () => {
    await signOut();
    await signInAndOpen('ben', BEN);
    await saveNote('ben-note');
    await signInAndOpen('anna', ANNA);
    expect(titles()).toEqual(['anna-note']);
    await signInAndOpen('ben', BEN);
    expect(titles()).toEqual(['ben-note']);
  });

  it('does not get unsent edits of the previous account, which are sent when that one is back', async () => {
    cloud.failing.add('saveNoteMeta');
    await saveNote('unsent', 1e6);
    await signOut();
    cloud.failing.clear();
    await signInAndOpen('ben', BEN);
    await saveNote('ben-note');
    expect(notesInCloud('ben')).toEqual(['ben-note']);
    expect(await StorageAPI.hasUnsentEdits()).toBe(true);

    await signOut();
    restartApp();
    await signInAndOpen('anna', ANNA);
    await sync.flushQueue();
    expect(notesInCloud('anna')).toEqual(['anna-note', 'unsent']);
    expect(await StorageAPI.hasUnsentEdits()).toBe(false);
  });

  it('does not get edits made while the vault was locked', async () => {
    StorageAPI._lockedCopies.set('todos:manifest', '[]');
    sync.lockVault();
    await StorageAPI._keepLockedEdit('todos', 'manifest', [{ id: 'locked-todo' }]);
    await signOut();
    await signInAndOpen('ben', BEN);
    expect(await StorageAPI.hasLockedEdits()).toBe(false);
    await signOut();
    await signInAndOpen('anna', ANNA);
    expect(await StorageAPI.sendLockedEdits()).toBe(true);
    expect(await sync.getDoc('todos', 'manifest')).toEqual([{ id: 'locked-todo' }]);
  });

  it('keeps the text of the vault in the history when a note edited while locked replaces it', async () => {
    const stored = (await sync.getNote('anna-note')).contentHtml;
    const path = 'notes/anna-note.html';
    sync.lockVault();
    await StorageAPI._keepLockedEdit('note', 'anna-note', { action: 'save', path, content: '<p>edited while locked</p>', meta: { title: 'anna-note' } });
    await signInAndOpen('anna', ANNA);
    await StorageAPI.sendLockedEdits();
    expect((await sync.getNote('anna-note')).contentHtml).toBe('<p>edited while locked</p>');
    const [snapshot] = await StorageAPI.listSnapshots(path);
    expect(snapshot.reason).toBe('conflict-declined-remote');
    expect(JSON.stringify(await sync.getDoc('history', `${StorageAPI._getHistoryKey(path)}_${snapshot.id}`))).toContain(JSON.stringify(stored).slice(1, -1));
  });

  it('keeps nothing of a download that was still running', async () => {
    let finish;
    const updatedAt = Date.now() + 1000;
    const seal = async (kind, data) => ({ id: 'late', updatedAt, ...await sync._seal(kind, 'late', data, updatedAt) });
    cloud.vault('anna').notes.late = {
      meta: await seal('note-meta', { id: 'late', title: 'Late', updatedAt }), body: await seal('note-body', { contentHtml: 'late' }),
    };
    const getNoteBody = cloud.bridge.getNoteBody;
    vi.spyOn(cloud.bridge, 'getNoteBody').mockImplementation(async (uid, id) => {
      const body = await getNoteBody(uid, id);
      await new Promise((resolve) => { finish = resolve; });
      return body;
    });
    sync.listenRemoteVault();
    await vi.waitFor(() => expect(finish).toBeTruthy());
    const opening = signInAndOpen('ben', BEN);
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(sync.state.isUnlocked).toBe(false);
    cloud.bridge.getNoteBody.mockRestore();
    finish();
    await opening;
    expect(titles()).toEqual([]);
    expect(await VaultIDBStorage.getAllNotes()).toEqual([]);
  });

  it('is not used when Firebase signs a visitor in: the vault opens, but edits wait for its account', async () => {
    await signOut();
    restartApp();
    expect(await sync.unlockVault(ANNA)).toBe(true);
    expect(cloud.user.isAnonymous).toBe(true);
    expect(titles()).toEqual(['anna-note']);
    await saveNote('as-visitor');
    expect(notesInCloud(cloud.user.uid)).toEqual([]);

    restartApp();
    await signInAndOpen('anna', ANNA);
    await sync.flushQueue();
    expect(notesInCloud('anna')).toEqual(['anna-note', 'as-visitor']);
  });

  it('can be a new guest, whose vault does not replace the data of the previous account', async () => {
    cloud.failing.add('saveNoteMeta');
    await saveNote('unsent', 1e6);
    await signOut();
    cloud.failing.clear();
    await sync.setupVault('passphrase-of-guest');
    await saveNote('guest-note');
    expect(notesInCloud(cloud.user.uid)).toEqual(['guest-note']);
    expect(settings.vaultId).toBe(cloud.user.uid);
    await signInAndOpen('anna', ANNA);
    await sync.flushQueue();
    expect(notesInCloud('anna')).toEqual(['anna-note', 'unsent']);
  });

  it('opens offline for the account that used it last', async () => {
    await signOut();
    await signInAndOpen('ben', BEN);
    await saveNote('ben-note');
    restartApp();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.spyOn(cloud.bridge, 'ensureAuth').mockRejectedValue(new Error('offline'));
    expect(await sync.unlockVault(ANNA)).toBe(false);
    expect(await sync.unlockVault(BEN)).toBe(true);
    expect(sync.state.userId).toBe('ben');
    expect(titles()).toEqual(['ben-note']);
  });

  it('does not use key data of the previous account that comes back with the settings', async () => {
    const { vaultMeta, vaultId, vaultOwner } = settings;
    await signOut();
    await signInAndOpen('ben', BEN);
    restartApp();
    await VaultIDBStorage.deleteMeta('vault_meta');
    Object.assign(settings, { vaultMeta, vaultId, vaultOwner });
    expect(await sync.loadPersistedVaultMeta()).toBeNull();
    expect(sync.state.userId).toBe('ben');
  });
});

describe('Data of an earlier version, without an account', () => {
  beforeEach(async () => {
    await signInAndOpen('anna', ANNA);
    cloud.failing.add('saveNoteMeta');
    await saveNote('unsent', 1e6);
    cloud.failing.clear();
  });

  it('belongs to the account that is still signed in', async () => {
    forgetOwner();
    delete settings.vaultId;
    restartApp();
    expect(await sync.unlockVault(ANNA)).toBe(true);
    expect(VaultIDBStorage.getAccount()).toEqual({ userId: 'anna', isGuest: false });
    await sync.flushQueue();
    expect(notesInCloud('anna')).toEqual(['unsent']);
  });

  it('is recognized by its key when its account signs in again', async () => {
    await cloud.bridge.signOut();
    forgetOwner();
    delete settings.vaultId;
    restartApp();
    await signInAndOpen('anna', ANNA);
    await sync.flushQueue();
    expect(notesInCloud('anna')).toEqual(['unsent']);
  });

  it('is not given to another account, and is still there for its own', async () => {
    await cloud.bridge.signOut();
    forgetOwner();
    restartApp();
    await signInAndOpen('ben', BEN);
    expect(titles()).toEqual([]);
    expect(notesInCloud('ben')).toEqual([]);
    await VaultIDBStorage._openDatabase(VaultIDBStorage.BASE_DB_NAME);
    expect(await VaultIDBStorage.getPendingWAL()).toHaveLength(1);
  });
});

describe('A guest', () => {
  beforeEach(async () => {
    await sync.setupVault('passphrase-of-guest', { syncCode: 'SEC-1234-5678' });
    await saveNote('guest-note');
  });

  it('keeps using the same vault', async () => {
    const { uid } = cloud.user;
    restartApp();
    expect(await sync.unlockVault('passphrase-of-guest')).toBe(true);
    await saveNote('second');
    expect(notesInCloud(uid)).toEqual(['guest-note', 'second']);
  });

  it('takes the vault along into a new account', async () => {
    await signInAndOpen('anna', 'passphrase-of-guest');
    expect(titles()).toEqual(['guest-note']);
    expect(cloud.vault('anna').meta).toBeTruthy();
    expect(VaultIDBStorage.getAccount()).toEqual({ userId: 'anna', isGuest: false });
  });

  it('of an earlier version does so as well', async () => {
    forgetOwner();
    restartApp();
    await signInAndOpen('anna', 'passphrase-of-guest');
    expect(titles()).toEqual(['guest-note']);
  });

  it('keeps the vault when the guest account gets an email address', async () => {
    const { uid } = cloud.user;
    await sync.linkEmail('anna@example.com', 'account-password');
    expect(VaultIDBStorage.getAccount()).toEqual({ userId: uid, isGuest: false });
  });

  it('does not add to the vault of an existing account', async () => {
    const { vaultMeta } = await CryptoEngine.setupVault(ANNA);
    cloud.vault('anna').meta = vaultMeta;
    await signInAndOpen('anna', ANNA);
    expect(titles()).toEqual([]);
  });
});

it('Deleting the database of an account keeps those of others', async () => {
  await signInAndOpen('anna', ANNA);
  await signOut();
  await signInAndOpen('ben', BEN);
  await saveNote('ben-note');
  await VaultIDBStorage.deleteDatabase();
  expect(VaultIDBStorage.getAccount()).toEqual({ userId: 'anna', isGuest: false });
  expect((await VaultIDBStorage.getMeta('vault_meta')).salt).toBe(cloud.vault('anna').meta.salt);
});
