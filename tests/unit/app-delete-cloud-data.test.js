import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { createFakeCloud } from '../helpers/fake-cloud.js';

const PASS = 'a-long-test-passphrase';
const IMAGE = 'data:image/png;base64,AAAA';

let sync;
let cloud;
let files;
let failingPath;
const nativeFS = {
  hasNativeFS: () => true,
  readFile: async (path) => files.get(path) ?? null,
  readAsset: async (path) => files.get(path) ?? null,
  writeFile: async (path, content) => {
    if (path === failingPath) throw new Error('disk full');
    files.set(path, content);
    return true;
  },
  deleteFile: async (path) => files.delete(path),
  fileExists: async (path) => files.has(path),
  listFiles: async () => [],
  setWorkspacePath: async (path) => ({ path, name: path }),
};
const json = (path) => JSON.parse(files.get(path));
const isInCloud = () => cloud.vaults.has('anna') && Object.keys(cloud.vault('anna').notes).length > 0;
const isDeletionOffered = () => openModal.mock.calls.some(([id]) => id === 'modal-revert-cleanup');
const toasts = () => showToast.mock.calls.map(([text]) => text).join('\n');
const expectNotDeleted = () => {
  expect(isInCloud()).toBe(true);
  expect(toasts()).toContain(t('sync.deleteCloudFailed'));
  expect(toasts()).not.toContain(t('sync.cloudDataDeletedToast'));
  expect(closeModal).not.toHaveBeenCalledWith('modal-revert-cleanup');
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
  window.renderInspectorPanel = vi.fn();
  globalThis.showMigrationProgressDialog = () => ({ update: () => {}, close: () => {} });
});

beforeEach(async () => {
  localStorage.clear();
  document.body.innerHTML = '<div id="screen-main" class="active"></div><div id="screen-connect"></div><button id="btn-revert-delete-cloud"></button>';
  window._isFocusedMode = true;
  window.AppBridge = { fs: nativeFS, setProgressBar: () => {} };
  for (const name of ['showToast', 'openModal', 'closeModal']) window[name] = globalThis[name] = vi.fn();
  window.showAlertDialog = globalThis.showAlertDialog = vi.fn(async () => {});
  files = new Map();
  failingPath = null;
  currentNote = null;
  // A new device: its data must not outlive the cloud of the previous test
  VaultIDBStorage._openDatabase(VaultIDBStorage.BASE_DB_NAME);
  VaultIDBStorage._closedMemFallbacks.clear();
  Object.values(VaultIDBStorage._memFallback).forEach((store) => store.clear());
  Object.assign(sync.state, { vaultMeta: null, userId: 'default_user' });
  sync._authUid = null;
  cloud = createFakeCloud();
  window.FirebaseBridge = globalThis.FirebaseBridge = cloud.bridge;
  for (const key of ['vaultMeta', 'vaultOwner', 'vaultId', 'rememberPassphrase']) delete settings[key];
  settings.storageEngine = 'firebase';
  StorageAPI.setStorageEngine('firebase');
  sync.state.engine = 'firebase';
  await sync.signInWithEmail('anna@example.com', 'account-password');
  await openAccountVault(PASS);
  await sync.queueSyncNote({ id: 'plan', title: 'Plan', path: 'notes/plan.html', contentHtml: '<p>text</p><img src="_assets/image.png">' }, 0);
  await sync.saveAsset('image.png', IMAGE);
  await sync.flushQueue();
  await mountFolder({ name: 'folder', path: '/folder' });
  cloud.vault('ben').notes.other = { meta: { id: 'other' } };
  expect(isInCloud()).toBe(true);
});

afterEach(() => {
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  sync._exportedVault = null;
  window.FirebaseBridge = globalThis.FirebaseBridge = undefined;
  vi.restoreAllMocks();
});

describe('Cloud data deleted on another device', () => {
  const edit = () => sync.queueSyncNote({ id: 'later', title: 'Later', path: 'notes/later.html', contentHtml: '<p>later</p>' }, 0);

  it('is not brought back by this device, which keeps its changes', async () => {
    cloud.vaults.delete('anna');
    await edit();
    await edit();
    expect(cloud.vaults.get('anna')?.notes ?? {}).toEqual({});
    expect(sync.state.isUnlocked).toBe(true);
    expect(sync.hasPendingCloudWrites()).toBe(true);
    expect(sync.state.lastError).toBe(t('sync.vaultDeletedElsewhere'));
    await expect(sync.rotatePassphrase(PASS, 'another-long-passphrase')).rejects.toThrow();
    expect(cloud.vaults.get('anna')?.meta ?? null).toBeNull();
  });

  it('is still known after a restart', async () => {
    sync._cloudVaultUser = null;
    cloud.vaults.delete('anna');
    await edit();
    expect(cloud.vaults.get('anna')?.notes ?? {}).toEqual({});
  });

  const answer = (...choices) => {
    window.showChoiceDialog = globalThis.showChoiceDialog = vi.fn(async () => choices.shift() ?? null);
    return globalThis.showChoiceDialog;
  };
  const signInAgain = async () => {
    await sync.signInWithEmail('anna@example.com', 'account-password');
    return await openAccountVault(PASS);
  };
  const localNotes = async () => (await VaultIDBStorage.getAllNotes()).filter((note) => !note.deleted).map((note) => note.id);
  const expectNothingInCloud = () => expect(cloud.vaults.get('anna') ?? { meta: null, notes: {}, docs: {}, assets: {} })
    .toEqual({ meta: null, notes: {}, docs: {}, assets: {} });

  beforeEach(() => {
    // Notes that are not recent are not in memory after unlocking
    sync.state.localCache.delete('plan');
    window.showConfirmDialog = globalThis.showConfirmDialog = vi.fn(async () => true);
    cloud.vaults.delete('anna');
  });

  it('is not brought back by signing in again, until the user decides', async () => {
    await edit();
    const question = answer(null);
    expect(await signInAgain()).toBeNull();
    expect(question).toHaveBeenCalledTimes(1);
    expect(question.mock.calls[0][1].map(({ value }) => value)).toEqual(['keep', 'delete', 'upload']);
    await sync.flushQueue();
    expectNothingInCloud();
    expect(await localNotes()).toEqual(expect.arrayContaining(['plan', 'later']));

    await signInAgain();
    expect(question).toHaveBeenCalledTimes(2);
    expectNothingInCloud();
  });

  it('is noticed by a device that has not remembered its vault', async () => {
    await VaultIDBStorage.deleteMeta('cloud_vault_user');
    sync._cloudVaultUser = null;
    const question = answer(null);
    await signInAgain();
    expect(question).toHaveBeenCalledTimes(1);
    expectNothingInCloud();
  });

  it('comes back completely if the user wants that', async () => {
    await edit();
    answer('upload');
    expect(await signInAgain()).toBe(PASS);
    await sync.flushQueue();
    const { meta, notes, assets } = cloud.vault('anna');
    expect(meta).toBeTruthy();
    expect(Object.keys(notes)).toEqual(expect.arrayContaining(['plan', 'later']));
    expect(notes.plan.body.ciphertext).toBeTruthy();
    expect(Object.keys(assets)).toContain('image.png');
    expect(await sync.isCloudVaultDeleted()).toBe(false);
  });

  it('continues an upload that was interrupted', async () => {
    cloud.failing.add('saveNoteBody').add('saveNoteMeta');
    answer('upload');
    await signInAgain();
    await sync.flushQueue().catch(() => {});
    expect(Object.keys(cloud.vault('anna').notes)).toEqual([]);
    cloud.failing.clear();
    sync.lockVault();
    sync.state.pendingQueue.clear();
    await sync.unlockVault(PASS);
    await vi.waitFor(() => expect(Object.keys(cloud.vault('anna').notes)).toContain('plan'), { timeout: 3000 });
    await vi.waitFor(async () => expect(await VaultIDBStorage.getMeta('cloud_restore_user')).toBeNull(), { timeout: 3000 });
  });

  it('moves to the folder with the notes that were not in memory, and is not uploaded any more', async () => {
    await edit();
    answer('keep');
    expect(await askAboutDeletedCloudData()).toBe('folder');
    expect(files.get('notes/plan.html')).toContain('text');
    expect(files.get('notes/later.html')).toContain('later');
    expect(files.get('notes/_assets/image.png')).toBe(IMAGE);
    expect(StorageAPI.getStorageEngine()).toBe('filesystem');
    expect(json('secretary-settings.json').storageEngine).toBe('filesystem');
    expect(await StorageAPI.hasUnsentEdits()).toBe(false);
    expectNothingInCloud();
  });

  it('keeps the vault of this device if not all of it could be copied', async () => {
    failingPath = 'notes/plan.html';
    answer('keep');
    expect(await askAboutDeletedCloudData()).toBeNull();
    expect(showAlertDialog).toHaveBeenCalled();
    expect(StorageAPI.getStorageEngine()).toBe('firebase');
    expect(await localNotes()).toContain('plan');
    expect(sync.state.isUnlocked).toBe(true);
  });

  it('keeps the vault of this device if a part of it cannot be read', async () => {
    sync._unreadableRecords.set('note:broken', {});
    answer('keep');
    expect(await askAboutDeletedCloudData()).toBeNull();
    sync._unreadableRecords.clear();
    expect(showAlertDialog).toHaveBeenCalledWith(t('sync.deletedKeepIncomplete'));
    expect(StorageAPI.getStorageEngine()).toBe('firebase');
    expect(await localNotes()).toContain('plan');
  });

  it('is copied into a picked folder, but never over another workspace', async () => {
    await mountFolder({ name: 'Firebase Cloud Vault' });
    window.isLocalFolderOptionAvailable = globalThis.isLocalFolderOptionAvailable = () => true;
    window.showSecretaryFolderPicker = globalThis.showSecretaryFolderPicker = vi.fn(async () => ({ name: 'new', path: '/new' }));
    window.saveHandleIDB = globalThis.saveHandleIDB = vi.fn(async () => {});
    files = new Map([['notes/manifest.json', '[{"id":"other"}]']]);
    answer('keep', 'keep');
    expect(await askAboutDeletedCloudData()).toBeNull();
    expect(showAlertDialog).toHaveBeenCalledWith(t('sync.deletedFolderInUse'));
    expect(files.get('notes/manifest.json')).toBe('[{"id":"other"}]');
    expect(await localNotes()).toContain('plan');
    expect(rootHandle.name).toBe('Firebase Cloud Vault');

    files = new Map();
    expect(await askAboutDeletedCloudData()).toBe('folder');
    expect(files.get('notes/plan.html')).toContain('text');
    expect(rootHandle.name).toBe('new');
    expectNothingInCloud();
  });

  it('is deleted from this device only after a second question', async () => {
    showConfirmDialog.mockResolvedValueOnce(false);
    answer('delete', 'delete');
    expect(await askAboutDeletedCloudData()).toBeNull();
    expect(await localNotes()).toContain('plan');
    expect(await askAboutDeletedCloudData()).toBe('deleted');
    expect(await localNotes()).toEqual([]);
    expect(sync.state.isUnlocked).toBe(false);
    expectNothingInCloud();
  });
});

describe('Deleting the cloud data after the export to the folder', () => {
  it('deletes only the own vault, and only when asked to', async () => {
    await revertToFilesystemUI();
    expect(isDeletionOffered()).toBe(true);
    expect(files.get('notes/plan.html')).toContain('text');
    expect(files.get('notes/_assets/image.png')).toBe(IMAGE);
    expect(isInCloud()).toBe(true);

    await confirmDeleteCloudDataUI();
    expect(cloud.vaults.has('anna')).toBe(false);
    expect(Object.keys(cloud.vault('ben').notes)).toEqual(['other']);
    expect(toasts()).toContain(t('sync.cloudDataDeletedToast'));
    expect(files.get('notes/plan.html')).toContain('text');
    await sync.flushQueue();
    expect(cloud.vaults.has('anna')).toBe(false);
  });

  it('reports a failure and can be tried again', async () => {
    await revertToFilesystemUI();
    cloud.failing.add('deleteUserData');
    await confirmDeleteCloudDataUI();
    expectNotDeleted();
    cloud.failing.clear();
    await confirmDeleteCloudDataUI();
    expect(cloud.vaults.has('anna')).toBe(false);
  });

  it('reports a failure when the cloud did not delete anything', async () => {
    await revertToFilesystemUI();
    cloud.bridge.deleteUserData = async () => false;
    await confirmDeleteCloudDataUI();
    expectNotDeleted();
  });

  it('is refused without an export', async () => {
    await confirmDeleteCloudDataUI();
    expectNotDeleted();
    expect(sync.state.isUnlocked).toBe(true);
  });

  it('is refused for the vault of another account', async () => {
    await revertToFilesystemUI();
    sync.state.userId = 'ben';
    await confirmDeleteCloudDataUI();
    expectNotDeleted();
    expect(Object.keys(cloud.vault('ben').notes)).toEqual(['other']);
  });

  it('is refused when other devices have changed the vault since the export', async () => {
    await revertToFilesystemUI();
    await sync._noticeDownload('notes', async () => {})({});
    await confirmDeleteCloudDataUI();
    expectNotDeleted();
  });

  it('is refused when writing a file failed', async () => {
    failingPath = 'notes/_assets/image.png';
    await revertToFilesystemUI();
    expect(isDeletionOffered()).toBe(false);
    await confirmDeleteCloudDataUI();
    expectNotDeleted();
  });

  it.each([
    ['a note cannot be read', () => sync._unreadableRecords.set('note:locked', { id: 'locked' })],
    ['an image cannot be downloaded', async () => {
      await sync.queueSyncNote({ id: 'plan', title: 'Plan', path: 'notes/plan.html', contentHtml: '<img src="_assets/remote.png">' }, 0);
      cloud.failing.add('getAsset');
    }],
    ['the cloud data has not arrived since unlocking', () => sync._arrivedDownloads.clear()],
  ])('is not offered when %s', async (_reason, prepare) => {
    await prepare();
    await revertToFilesystemUI();
    expect(StorageAPI.getStorageEngine()).toBe('filesystem');
    expect(isDeletionOffered()).toBe(false);
    expect(showAlertDialog).toHaveBeenCalledWith(t('sync.revertIncomplete'));
    await confirmDeleteCloudDataUI();
    expectNotDeleted();
  });

  it('is offered when an image of a note does not exist anywhere', async () => {
    await sync.queueSyncNote({ id: 'plan', title: 'Plan', path: 'notes/plan.html', contentHtml: '<img src="_assets/gone.png">' }, 0);
    await revertToFilesystemUI();
    expect(isDeletionOffered()).toBe(true);
  });

  it('exports the note history and the chats as well', async () => {
    await StorageAPI.saveSnapshot('notes/plan.html', '<p>older</p>');
    await StorageAPI.writeDocEntity('workstream_chat', 'launch', 'raw/topic-memories/launch_chat.json', { messages: [{ text: 'hello' }] });
    files.set('.history/plan.html/manifest.json', JSON.stringify([{ id: 'rev-1', timestamp: 1 }]));
    await revertToFilesystemUI();
    expect(json('raw/topic-memories/launch_chat.json').messages).toHaveLength(1);
    const snapshots = await StorageAPI.listSnapshots('notes/plan.html');
    expect(snapshots).toHaveLength(2);
    expect(snapshots[1].id).toBe('rev-1');
    expect(await StorageAPI.getSnapshotContent('notes/plan.html', snapshots[0].id)).toBe('<p>older</p>');
  });
});
