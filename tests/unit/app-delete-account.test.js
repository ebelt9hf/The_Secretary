import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { createFakeCloud } from '../helpers/fake-cloud.js';

const PASS = 'a-long-test-passphrase';

let sync;
let cloud;

const toasts = () => showToast.mock.calls.map(([text]) => text).join('\n');
const localNotes = async () => (await VaultIDBStorage.getAllRecords('notes')).map(({ id }) => id);
const expectLocalDataKept = async () => {
  expect(await localNotes()).toContain('plan');
  expect(StorageAPI.wipeAllLocalData).not.toHaveBeenCalled();
  expect(toasts()).not.toContain(t('confirm.deleteUserSuccessToast'));
  expect(closeModal).not.toHaveBeenCalledWith('modal-delete-user-confirm');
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
});

beforeEach(async () => {
  localStorage.clear();
  VaultIDBStorage._openDatabase(VaultIDBStorage.BASE_DB_NAME);
  document.body.innerHTML = `<div id="screen-main" class="active"></div><div id="screen-connect"></div>`;
  window._isFocusedMode = true;
  for (const name of ['showToast', 'openModal', 'closeModal']) window[name] = globalThis[name] = vi.fn();
  window.showAlertDialog = globalThis.showAlertDialog = vi.fn(async () => {});
  currentNote = null;
  rootHandle = null;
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
  await sync.signInWithEmail('ben@example.com', 'account-password');
  await openAccountVault(PASS);
  await sync.queueSyncNote({ id: 'other', title: 'Other', path: 'notes/other.html', contentHtml: '<p>other</p>' }, 0);
  await sync.flushQueue();
  await sync.signInWithEmail('anna@example.com', 'account-password');
  await openAccountVault(PASS);
  await sync.queueSyncNote({ id: 'plan', title: 'Plan', path: 'notes/plan.html', contentHtml: '<p>text</p>' }, 0);
  await sync.flushQueue();
  expect(Object.keys(cloud.vault('anna').notes)).toEqual(['plan']);
  expect(await localNotes()).toEqual(['plan']);
  vi.spyOn(StorageAPI, 'wipeAllLocalData');
});

afterEach(() => {
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  window.FirebaseBridge = globalThis.FirebaseBridge = undefined;
  vi.restoreAllMocks();
});

describe('Deleting the user account', () => {
  it.each([undefined, '', 'delete', 'DELETE it'])('does nothing if %s was typed instead of DELETE', async (confirmation) => {
    expect(await confirmDeleteUserAndDataUI({ confirmation })).toBe(false);
    expect(await confirmDeleteUserAndDataUI()).toBe(false);
    expect(cloud.vaults.has('anna')).toBe(true);
    expect(await localNotes()).toEqual(['plan']);
    expect(StorageAPI.wipeAllLocalData).not.toHaveBeenCalled();
  });

  it('deletes the cloud data, the account and its local data, but nothing of another account', async () => {
    await confirmDeleteUserAndDataUI({ confirmation: 'DELETE' });

    expect(cloud.vaults.has('anna')).toBe(false);
    expect([...cloud.accounts]).toEqual(['ben']);
    expect(toasts()).toContain(t('confirm.deleteUserSuccessToast'));
    expect(VaultIDBStorage.hasAccount('anna')).toBe(false);
    expect(await localNotes()).not.toContain('plan');

    expect(Object.keys(cloud.vault('ben').notes)).toEqual(['other']);
    VaultIDBStorage.useAccount('ben');
    expect(await localNotes()).toEqual(['other']);
  });

  it('keeps everything and can be tried again when the cloud does not delete the data', async () => {
    cloud.failing.add('deleteUserData');
    await confirmDeleteUserAndDataUI({ confirmation: 'DELETE' });
    expect(showAlertDialog).toHaveBeenCalledWith(t('sync.deleteAccountDataFailed'));
    expect(Object.keys(cloud.vault('anna').notes)).toEqual(['plan']);
    expect(cloud.accounts.has('anna')).toBe(true);
    await expectLocalDataKept();

    cloud.failing.clear();
    await confirmDeleteUserAndDataUI({ confirmation: 'DELETE' });
    expect(cloud.accounts.has('anna')).toBe(false);
    expect(toasts()).toContain(t('confirm.deleteUserSuccessToast'));
  });

  it('says when only the account is left, and can then be tried again', async () => {
    cloud.failing.add('deleteCurrentUser');
    await confirmDeleteUserAndDataUI({ confirmation: 'DELETE' });
    expect(showAlertDialog).toHaveBeenCalledWith(t('sync.deleteAccountOnlyDataDeleted'));
    expect(cloud.vaults.has('anna')).toBe(false);
    await expectLocalDataKept();

    cloud.failing.clear();
    await confirmDeleteUserAndDataUI({ confirmation: 'DELETE' });
    expect(cloud.accounts.has('anna')).toBe(false);
    expect(cloud.vaults.has('anna')).toBe(false);
  });

  it('asks to sign in again before anything is deleted', async () => {
    cloud.isSignInRecent = false;
    await confirmDeleteUserAndDataUI({ confirmation: 'DELETE' });
    expect(showAlertDialog).toHaveBeenCalledWith(t('sync.deleteAccountSignInAgain'));
    expect(Object.keys(cloud.vault('anna').notes)).toEqual(['plan']);
    expect(sync.state.isUnlocked).toBe(true);
    await expectLocalDataKept();
  });

  it('asks to sign in again when the account is signed out', async () => {
    await sync.signOut();
    await confirmDeleteUserAndDataUI({ confirmation: 'DELETE' });
    expect(showAlertDialog).toHaveBeenCalledWith(t('sync.deleteAccountSignInAgain'));
    expect(cloud.accounts.has('anna')).toBe(true);
    await expectLocalDataKept();
  });

  it('deletes the data of a guest although a guest cannot sign in again', async () => {
    await sync.signOut();
    await sync.ensureBridgeInitialized();
    const guest = cloud.user.uid;
    VaultIDBStorage.useAccount(guest, { isGuest: true });
    sync.state.userId = guest;
    cloud.vault(guest).notes.draft = { meta: { id: 'draft' } };
    cloud.isSignInRecent = false;
    await confirmDeleteUserAndDataUI({ confirmation: 'DELETE' });
    expect(cloud.vaults.has(guest)).toBe(false);
    expect(cloud.user).toBeNull();
    expect(toasts()).toContain(t('confirm.deleteUserSuccessToast'));
  });
});

describe('With a folder', () => {
  beforeEach(() => {
    StorageAPI.setStorageEngine('filesystem');
    rootHandle = { name: 'My notes', path: '/my-notes' };
    vi.spyOn(StorageAPI, 'flushPendingSaves').mockResolvedValue();
  });

  it('says that the files stay after deleting the account', async () => {
    await confirmDeleteUserAndDataUI({ confirmation: 'DELETE' });
    expect(toasts()).toBe(t('confirm.deleteUserFolderKeptToast', { folder: 'My notes' }));
    expect(toasts()).toContain('My notes');
  });

  it('does not claim that an account was deleted if there is none', async () => {
    localStorage.clear();
    VaultIDBStorage._openDatabase(VaultIDBStorage.BASE_DB_NAME);
    await sync.signOut();
    await confirmDeleteUserAndDataUI({ confirmation: 'DELETE' });
    expect(toasts()).toBe(t('confirm.logOffFolderKeptToast', { folder: 'My notes' }));
  });

  it('says that the files stay after logging off', async () => {
    vi.spyOn(StorageAPI, 'hasUnsentEdits').mockResolvedValue(false);
    await confirmLogOffWithLocalWipeUI();
    expect(toasts()).toBe(t('confirm.logOffFolderKeptToast', { folder: 'My notes' }));
  });
});
