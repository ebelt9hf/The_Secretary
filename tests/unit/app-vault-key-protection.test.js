import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import '../../src/store/cloudSyncDialogsStore.ts';

const PASS = 'a-long-test-passphrase';
const unreadable = async () => { throw new Error('PERMISSION_DENIED'); };

let sync;
let cloudMeta; // what the account has in the cloud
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
const localNotes = () => [...VaultIDBStorage._memFallback.notes.keys()];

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
  sessionStorage.clear();
  Object.values(VaultIDBStorage._memFallback).forEach((store) => store.clear());
  document.body.innerHTML = `<div id="screen-main" class="active"></div><div id="screen-connect" style="display:none"></div>`;
  typedPassphrase = '';
  window._isFocusedMode = true;
  window.AppBridge = { fs: nativeFS, setProgressBar: () => {} };
  window.showToast = globalThis.showToast = vi.fn();
  window.openModal = globalThis.openModal = vi.fn();
  window.showPromptDialog = globalThis.showPromptDialog = vi.fn(async (_message, value) => value);
  globalThis.showMigrationProgressDialog = () => ({ update: () => {}, close: () => {} });
  files = new Map();
  cloudMeta = null;
  currentNote = null;
  rootHandle = null;
  settings.storageEngine = 'filesystem';
  delete settings.vaultMeta;
  delete settings.vaultId;
  StorageAPI.setStorageEngine('filesystem');
  window.FirebaseBridge = globalThis.FirebaseBridge = {
    init: () => true,
    ensureAuth: async () => ({ uid: 'user-1' }),
    signInWithEmail: async () => ({ uid: 'user-1' }),
    signUpWithEmail: async () => { throw new Error('auth/email-already-in-use'); },
    signInWithGoogle: async () => ({ uid: 'user-1' }),
    isSignInWithEmailLink: () => true,
    signInWithEmailLink: async () => ({ uid: 'user-1' }),
    getVaultMeta: vi.fn(async () => cloudMeta),
    createVaultMeta(...args) { return this.saveVaultMeta(...args); },
    saveVaultMeta: vi.fn(async (_user, meta) => { cloudMeta = meta; return true; }),
    getAllNotes: async () => [],
    listenVault: (_user, onNotes) => { onNotes({}); return () => {}; },
    listenDocs: (_user, onDocs) => { onDocs({}); return () => {}; },
  };
  sync.lockVault();
  Object.assign(sync.state, { vaultMeta: null, userId: 'user-1', engine: 'filesystem' });
  sync.flushQueue = async () => {};
});

afterEach(() => {
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  window.FirebaseBridge = globalThis.FirebaseBridge = undefined;
});

/** The account has a vault, made on another device. This device does not know its key data. */
const giveAccountVault = async () => { cloudMeta = (await CryptoEngine.setupVault(PASS)).vaultMeta; return cloudMeta; };
let typedPassphrase = '';
const type = (passphrase) => { typedPassphrase = passphrase; };
const submit = (mode) => submitCloudSyncSetup({
  mode, email: 'test@example.com', accountPassword: 'secret123', passphrase: typedPassphrase, syncCode: '',
});
const unlockInDialog = async (passphrase) => {
  await vi.waitFor(() => expect(openModal).toHaveBeenCalledWith('modal-cloud-sync-unlock'));
  await submitCloudSyncUnlock({ passphrase });
};

describe('Creating a vault', () => {
  it.each([
    ['the account has one', 'vault-exists', giveAccountVault],
    ['the cloud cannot be read', 'vault-unreadable', () => { FirebaseBridge.getVaultMeta = unreadable; }],
    ['the cloud is not connected', 'vault-unreadable', () => { FirebaseBridge.db = null; }],
    ['the key data cannot be saved', 'vault-not-saved', () => { FirebaseBridge.saveVaultMeta = unreadable; }],
  ])('is refused without changing anything if %s', async (_case, code, prepare) => {
    await prepare();
    const meta = cloudMeta;
    await VaultIDBStorage.putNote({ id: 'local', contentHtml: 'local' });
    await VaultIDBStorage.appendWAL({ id: 'unsent', type: 'note', timestamp: 1 });
    await expect(sync.setupVault('another-passphrase')).rejects.toMatchObject({ code });
    expect(cloudMeta).toBe(meta);
    expect(localNotes()).toEqual(['local']);
    expect(await VaultIDBStorage.getPendingWAL()).toHaveLength(1);
    expect(sync.state).toMatchObject({ isUnlocked: false, vaultMeta: null });
    expect(await VaultIDBStorage.getMeta('vault_meta')).toBeFalsy();
  });

  it('is refused if another device creates one at the same moment', async () => {
    let otherMeta;
    FirebaseBridge.createVaultMeta = async () => { otherMeta = await giveAccountVault(); return false; };
    await expect(sync.setupVault('another-passphrase')).rejects.toMatchObject({ code: 'vault-exists' });
    expect(cloudMeta).toBe(otherMeta);
    expect(sync.state).toMatchObject({ isUnlocked: false, vaultMeta: null });
  });

  it('works for an account without one, and changing the passphrase still works', async () => {
    await sync.setupVault(PASS);
    const first = cloudMeta;
    expect(first.salt).toBeTruthy();
    await sync.rotatePassphrase(PASS, 'a-second-passphrase');
    expect(cloudMeta.salt).not.toBe(first.salt);
    expect(await sync.unlockVault('a-second-passphrase', cloudMeta)).toBe(true);
  });

  it('tells "there is none" from "could not be read" when unlocking', async () => {
    await expect(sync.unlockVault(PASS)).rejects.toThrow('No vault metadata found');
    FirebaseBridge.getVaultMeta = unreadable;
    await expect(sync.unlockVault(PASS)).rejects.toMatchObject({ code: 'vault-unreadable' });
  });
});

describe('Signing in with a password', () => {
  it('creates no vault after a network error', async () => {
    const meta = await giveAccountVault();
    FirebaseBridge.getVaultMeta = vi.fn(async () => cloudMeta).mockRejectedValueOnce(new Error('network'));
    type(PASS);
    await submit('signin');
    expect(cloudMeta).toBe(meta);
    expect(sync.state.isUnlocked).toBe(false);
    expect(showToast).toHaveBeenCalledWith(expect.stringContaining('could not be reached'), true);
  });

  it('uses the key data of the account, not what an earlier account left on this device', async () => {
    const meta = await giveAccountVault();
    sync.state.vaultMeta = (await CryptoEngine.setupVault(PASS)).vaultMeta;
    type(PASS);
    await submit('signin');
    expect(sync.state.vaultMeta.salt).toBe(meta.salt);
    expect((await VaultIDBStorage.getMeta('vault_meta')).salt).toBe(meta.salt);
  });

  it('refuses to sign up over the vault of an existing account', async () => {
    const meta = await giveAccountVault();
    type('another-passphrase');
    await submit('signup');
    expect(cloudMeta).toBe(meta);
    expect(settings.storageEngine).toBe('filesystem');
    expect(window.__secretaryCloudSyncDialogs.get('setup').error.type).toBe('vaultExists');
  });
});

describe('Signing up with a folder open', () => {
  it.each([false, true])('moves it into the new vault only if the user agrees (%s)', async (isAgreed) => {
    files.set('planner.json', JSON.stringify({ events: [{ id: 'event-1' }] }));
    await mountFolder({ name: 'folder', path: '/folder' });
    window.showConfirmDialog = globalThis.showConfirmDialog = vi.fn(async () => isAgreed);
    type(PASS);
    await submit('signup');
    expect(showConfirmDialog).toHaveBeenCalledTimes(1);
    expect(files.has('planner.json')).toBe(!isAgreed);
    expect(Boolean(cloudMeta)).toBe(isAgreed);
    expect(StorageAPI.getStorageEngine()).toBe(isAgreed ? 'firebase' : 'filesystem');
  });
});

describe('Logging in with a password', () => {
  it('asks again for a wrong passphrase instead of failing', async () => {
    const meta = await giveAccountVault();
    type('a-wrong-passphrase');
    const loggedIn = submit('signin');
    await unlockInDialog(PASS);
    await loggedIn;
    expect(cloudMeta).toBe(meta);
    expect(sync.state.isUnlocked).toBe(true);
    expect(settings.storageEngine).toBe('firebase');
  });

  it('shows the passphrase before it encrypts a new vault, because a typing mistake could not be undone', async () => {
    showPromptDialog.mockImplementation(async (_text, value) => `${value}-corrected`);
    type(PASS);
    await submit('signin');
    expect(showPromptDialog).toHaveBeenCalledWith(t('sync.newPassphrasePrompt'), PASS, expect.anything());
    expect(await sync.unlockVault(`${PASS}-corrected`, cloudMeta)).toBe(true);
  });
});

describe('Signing in with Google', () => {
  const signIn = async (passphrase) => {
    type(passphrase);
    await submitCloudSyncGoogle({ passphrase: typedPassphrase });
  };

  it('unlocks the existing vault with the typed passphrase', async () => {
    const meta = await giveAccountVault();
    await signIn(PASS);
    expect(cloudMeta).toBe(meta);
    expect(sync.state.isUnlocked).toBe(true);
    expect(settings.storageEngine).toBe('firebase');
    expect(showPromptDialog).not.toHaveBeenCalled();
  });

  it.each(['', 'a-wrong-passphrase'])('asks for the passphrase of the existing vault if "%s" was typed', async (typed) => {
    const meta = await giveAccountVault();
    const signedIn = signIn(typed);
    await unlockInDialog('wrong-again');
    expect(sync.state.isUnlocked).toBe(false);
    await unlockInDialog(PASS);
    await signedIn;
    expect(cloudMeta).toBe(meta);
    expect(sync.state.isUnlocked).toBe(true);
    expect(settings.storageEngine).toBe('firebase');
  });

  it('changes nothing if the user cancels that', async () => {
    const meta = await giveAccountVault();
    const signedIn = signIn('');
    await vi.waitFor(() => expect(openModal).toHaveBeenCalledWith('modal-cloud-sync-unlock'));
    await cancelCloudSyncUnlock();
    await signedIn;
    expect(cloudMeta).toBe(meta);
    expect(settings.storageEngine).toBe('filesystem');
  });
});

describe('Signing in with an email link', () => {
  it('never writes the passphrase to sessionStorage when requesting a magic link', async () => {
    window.FirebaseSyncService.sendSignInLink = vi.fn().mockResolvedValue(undefined);
    await submitCloudSyncMagicLink({ email: 'test@example.com', passphrase: PASS });
    expect(window.FirebaseSyncService.sendSignInLink).toHaveBeenCalledWith('test@example.com');
    expect(sessionStorage.getItem('secretary_magic_link_pending_pass')).toBeNull();
    expect(localStorage.getItem('secretary_magic_link_pending_pass')).toBeNull();
  });

  it('clears any stale pending passphrase and prompts for the vault passphrase after opening the link', async () => {
    const meta = await giveAccountVault();
    localStorage.setItem('secretary_email_link_email', 'test@example.com');
    sessionStorage.setItem('secretary_magic_link_pending_pass', btoa(encodeURIComponent(PASS)));
    const signedIn = checkPendingEmailLinkAuth();
    await unlockInDialog(PASS);
    await signedIn;
    expect(sessionStorage.getItem('secretary_magic_link_pending_pass')).toBeNull();
    expect(cloudMeta).toBe(meta);
    expect(sync.state.isUnlocked).toBe(true);
    expect(settings.storageEngine).toBe('firebase');
  });

  it('changes nothing if the user cancels the unlock prompt after opening the link', async () => {
    const meta = await giveAccountVault();
    localStorage.setItem('secretary_email_link_email', 'test@example.com');
    const signedIn = checkPendingEmailLinkAuth();
    await vi.waitFor(() => expect(openModal).toHaveBeenCalledWith('modal-cloud-sync-unlock'));
    await cancelCloudSyncUnlock();
    await signedIn;
    expect(cloudMeta).toBe(meta);
    expect(settings.storageEngine).toBe('filesystem');
  });
});

describe('First vault creation on sign-in', () => {
  const signIn = async (passphrase) => {
    type(passphrase);
    await submitCloudSyncGoogle({ passphrase: typedPassphrase });
  };

  it('shows a generated passphrase before creating the first vault with it', async () => {
    showPromptDialog.mockImplementation(async (_message, value) => {
      expect(cloudMeta).toBeNull();
      return value;
    });
    await signIn('');
    const shown = showPromptDialog.mock.calls[0][1];
    expect(shown.length).toBeGreaterThanOrEqual(10);
    expect((await CryptoEngine.verifyPassphrase(shown, cloudMeta)).valid).toBe(true);
  });

  it('creates no vault if the user cancels that, or if the cloud cannot be read', async () => {
    showPromptDialog.mockResolvedValue(null);
    await signIn('');
    FirebaseBridge.getVaultMeta = unreadable;
    await signIn(PASS);
    expect(FirebaseBridge.saveVaultMeta).not.toHaveBeenCalled();
    expect(settings.storageEngine).toBe('filesystem');
  });
});

describe('Closing a dialog with Escape', () => {
  it('leaves dialogs of React to React, which crashes if its nodes are removed', () => {
    document.body.insertAdjacentHTML('beforeend', '<div class="dialog-overlay" data-react-dialog="true"></div>');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.dialog-overlay')).not.toBeNull();
  });
});

describe('Overwriting the cloud with the folder', () => {
  it('keeps the key and removes what the folder does not have', async () => {
    await sync.setupVault(PASS);
    const meta = cloudMeta;
    await sync.queueSyncNote({ id: 'cloud-only', title: 'Cloud', contentHtml: 'cloud' });
    await sync.queueSyncNote({ id: 'both', title: 'Both', contentHtml: 'cloud' });
    await sync.putDoc('colleagues', 'database', { colleagues: [{ id: 'person-cloud' }] });
    await sync.putDoc('planner', 'proposals', { proposals: [{ id: 'proposal' }] });
    const cloudTime = sync.getManifest().find((entry) => entry.id === 'both').updatedAt;
    files = new Map([
      ['notes/manifest.json', JSON.stringify([{ id: 'both', title: 'Both', path: 'notes/both.html', updatedAt: 1000 }])],
      ['notes/both.html', 'folder'],
    ]);
    await StorageAPI.reconcileLocalAndCloudVault(PASS, 'overwrite_cloud');
    expect(cloudMeta).toBe(meta);
    expect(await sync.getNote('cloud-only')).toBeNull();
    expect((await sync.getNote('both')).contentHtml).toBe('folder');
    expect(sync.getManifest().find((entry) => entry.id === 'both').updatedAt).toBeGreaterThan(cloudTime);
    expect(await sync.getDoc('colleagues', 'database')).toBeNull();
    expect((await sync.getDoc('planner', 'proposals')).proposals).toHaveLength(1);
  });

  it.each(['overwrite_cloud', 'merge_local_priority'])('creates no vault for a wrong passphrase (%s)', async (strategy) => {
    const meta = await giveAccountVault();
    await expect(StorageAPI.reconcileLocalAndCloudVault('a-wrong-passphrase', strategy)).rejects.toThrow('Incorrect');
    expect(cloudMeta).toBe(meta);
  });
});
