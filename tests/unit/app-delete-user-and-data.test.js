import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { Window } from 'happy-dom';
import { AccountModals } from '../../src/components/modals/AccountModals';
import { PrefsPanel } from '../../src/components/prefs/PrefsPanel';
import { eventBus, installGlobalEventBus } from '../../src/services/eventBus';
import { initEventBusSubscriptions } from '../../src/services/eventBusSubscriptions';
import { resetAppChromeStore } from '../../src/store/appChromeStore';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import '../helpers/load-app-state.js';

describe('Delete User and Data & Red Log Off Wipe Engine (tests/unit/app-delete-user-and-data.test.js)', () => {
  const testWindow = globalThis.window;
  let cleanupBusSubs = null;

  beforeEach(() => {
    vi.clearAllMocks();
    eventBus.clear();
    resetAppChromeStore();
    installGlobalEventBus();
  });

  afterEach(() => {
    globalThis.window = testWindow; // some tests replace it
    if (cleanupBusSubs) {
      cleanupBusSubs();
      cleanupBusSubs = null;
    }
    eventBus.clear();
    resetAppChromeStore();
    cleanup();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
    delete window.showLandingStep;
    delete window.updateCloudSyncUI;
    vi.restoreAllMocks();
    installGlobalEventBus();
  });

  it('contains all required translations for delete user & red logoff wipe across all 15 languages', () => {
    const translationsCode = fs.readFileSync(path.join(process.cwd(), 'js/translations.js'), 'utf-8');
    const fn = new Function('window', translationsCode + '; return window.APP_TRANSLATIONS_BUNDLE;');
    const mockWin = {};
    const bundle = fn(mockWin);
    const tMap = bundle.translations;

    const requiredKeys = [
      'confirm.logOffModalTitle',
      'confirm.logOffModalDesc',
      'confirm.logOffKeepCacheBtn',
      'confirm.logOffKeepCacheTooltip',
      'confirm.logOffWipeLocalBtn',
      'confirm.logOffWipeLocalTooltip',
      'prefs.dangerZoneTitle',
      'prefs.deleteUserCardTitle',
      'prefs.deleteUserCardDesc',
      'prefs.deleteUserBtn',
      'prefs.deleteUserTooltip',
      'confirm.deleteUserTitle',
      'confirm.deleteUserWarning',
      'confirm.deleteUserCloudNotice',
      'confirm.deleteUserLocalNotice',
      'confirm.deleteUserTypePrompt',
      'confirm.deleteUserConfirmBtn',
      'confirm.deleteUserConfirmTooltip',
      'confirm.deleteUserSuccessToast',
      'confirm.logOffWipedSuccessToast'
    ];

    const expectedLangs = ['cs', 'de', 'en', 'es', 'fr', 'hu', 'it', 'nl', 'pl', 'pt', 'ro', 'ru', 'sv', 'tr', 'uk'];

    for (const key of requiredKeys) {
      expect(tMap[key], `Missing translation key: ${key}`).toBeDefined();
      for (const lang of expectedLangs) {
        expect(tMap[key][lang], `Missing lang '${lang}' for key '${key}'`).toBeTruthy();
        // Plain text only, no emojis allowed in translation strings
        expect(tMap[key][lang]).not.toMatch(/[\u{1F300}-\u{1F9FF}]/u);
      }
    }
  });

  it('provides deleteCurrentUser and deleteUserData in FirebaseBridge', () => {
    const firebaseEntryCode = fs.readFileSync(path.join(process.cwd(), 'development/firebase-entry.js'), 'utf-8');
    expect(firebaseEntryCode).toContain('deleteCurrentUser');
    expect(firebaseEntryCode).toContain('deleteUserData');
    expect(firebaseEntryCode).toContain('deleteUser');
  });

  it('provides deleteDatabase on VaultIDBStorage', () => {
    const idbCode = fs.readFileSync(path.join(process.cwd(), 'js/app-idb.js'), 'utf-8');
    expect(idbCode).toContain('deleteDatabase');
  });

  it('provides wipeAllLocalData on StorageAPI or window', () => {
    const storageCode = fs.readFileSync(path.join(process.cwd(), 'js/app-storage.js'), 'utf-8') +
                        fs.readFileSync(path.join(process.cwd(), 'js/app-cloud-account.js'), 'utf-8');
    expect(storageCode).toContain('wipeAllLocalData');
  });

  it('enables the delete confirmation button only when DELETE is typed', () => {
    const window = new Window();
    globalThis.window = window;
    globalThis.document = window.document;

    const input = window.document.createElement('input');
    input.id = 'delete-user-confirm-input';
    const btn = window.document.createElement('button');
    btn.id = 'btn-confirm-delete-user';
    btn.disabled = true;

    window.document.body.appendChild(input);
    window.document.body.appendChild(btn);

    const onInputHandler = () => {
      btn.disabled = input.value.trim() !== 'DELETE';
    };
    input.addEventListener('input', onInputHandler);

    input.value = 'del';
    onInputHandler();
    expect(btn.disabled).toBe(true);

    input.value = 'delete';
    onInputHandler();
    expect(btn.disabled).toBe(true);

    input.value = 'DELETE';
    onInputHandler();
    expect(btn.disabled).toBe(false);

    input.value = 'DELETE ';
    onInputHandler();
    expect(btn.disabled).toBe(false);

    input.value = 'other';
    onInputHandler();
    expect(btn.disabled).toBe(true);
  });

  it('includes proper modals and danger zone card in rendered AccountModals and PrefsPanel', () => {
    document.body.innerHTML = '';
    const accountMount = render(React.createElement(AccountModals));
    const prefsMount = render(React.createElement(PrefsPanel));
    try {
      // Modals rendered via React AccountModals
      expect(document.getElementById('modal-logoff-confirm')).not.toBeNull();
      expect(document.getElementById('btn-logoff-wipe-local')).not.toBeNull();
      expect(document.getElementById('modal-delete-user-confirm')).not.toBeNull();
      expect(document.getElementById('delete-user-confirm-input')).not.toBeNull();
      expect(document.getElementById('btn-confirm-delete-user')).not.toBeNull();

      // App Preferences Card rendered via React PrefsPanel
      expect(document.getElementById('prefs-danger-zone-row')).not.toBeNull();
      expect(document.getElementById('btn-user-delete-account')).not.toBeNull();
    } finally {
      prefsMount.unmount();
      accountMount.unmount();
      cleanup();
      document.body.innerHTML = '';
    }
  });

  it('executes StorageAPI.wipeAllLocalData correctly and emits workspace-wiped lifecycle events', async () => {
    const prevVaultIDB = globalThis.VaultIDBStorage;
    const prevManifest = globalThis.manifest;
    const prevTodosManifest = globalThis.todosManifest;
    const prevPlannerEvents = globalThis.plannerEvents;
    const prevRootHandle = globalThis.rootHandle;

    try {
      localStorage.setItem('secretaryLocalSettings', '{"theme":"dark"}');
      localStorage.setItem('secretary_conv_123', '[]');
      localStorage.setItem('unrelated_key', 'keep_me');
      sessionStorage.setItem('temp_token', 'xyz');

      globalThis.manifest = [{ id: 'note1' }];
      globalThis.todosManifest = [{ id: 'todo1' }];
      globalThis.plannerEvents = [{ id: 'event1' }];
      globalThis.rootHandle = { name: 'my-folder' };

      const deleteDBCalls = [];
      globalThis.VaultIDBStorage = {
        deleteDatabase: vi.fn(async () => {
          deleteDBCalls.push('SecretaryFirebaseVaultDB');
          return true;
        })
      };

      window.showLandingStep = vi.fn();
      window.updateCloudSyncUI = vi.fn();

      const screenMain = document.createElement('div');
      screenMain.id = 'screen-main';
      screenMain.classList.add('active');
      document.body.appendChild(screenMain);

      const screenConnect = document.createElement('div');
      screenConnect.id = 'screen-connect';
      screenConnect.style.display = 'none';
      document.body.appendChild(screenConnect);

      loadScriptsIntoGlobal(['js/app-storage.js']);
      cleanupBusSubs = initEventBusSubscriptions();

      const lifecycleEvents = [];
      const syncStatusEvents = [];
      const unsubLifecycle = eventBus.on('app:lifecycle', (payload) => lifecycleEvents.push(payload));
      const unsubStatus = eventBus.on('sync:status', (payload) => syncStatusEvents.push(payload));

      await globalThis.StorageAPI.wipeAllLocalData({ clearEntireLocalStorage: true });

      unsubLifecycle();
      unsubStatus();

      expect(globalThis.VaultIDBStorage.deleteDatabase).toHaveBeenCalled();
      expect(globalThis.manifest).toEqual([]);
      expect(globalThis.todosManifest).toEqual([]);
      expect(globalThis.plannerEvents).toEqual([]);
      expect(globalThis.rootHandle).toBeNull();
      expect(lifecycleEvents).toEqual([{ action: 'workspace-wiped', source: 'storage' }]);
      expect(syncStatusEvents).toEqual([{ status: null, source: 'wipe' }]);
      expect(screenMain.classList.contains('active')).toBe(false);
      expect(screenConnect.style.display).toBe('');
      expect(window.showLandingStep).toHaveBeenCalledWith('welcome');
      expect(window.updateCloudSyncUI).toHaveBeenCalled();
    } finally {
      globalThis.VaultIDBStorage = prevVaultIDB;
      globalThis.manifest = prevManifest;
      globalThis.todosManifest = prevTodosManifest;
      globalThis.plannerEvents = prevPlannerEvents;
      globalThis.rootHandle = prevRootHandle;
    }
  });

  it('saves a pending notes manifest before emptying it, so the folder never receives an empty list', async () => {
    const note = { id: 'note1', path: 'notes/note1.html' };
    const keys = ['VaultIDBStorage', 'manifest', 'rootHandle', '_saveManifestTimer', 'saveManifest'];
    const previous = keys.map((key) => globalThis[key]);
    try {
      globalThis.VaultIDBStorage = { deleteDatabase: vi.fn(async () => true) };
      globalThis.manifest = [note];
      globalThis.rootHandle = { name: 'my-folder' };
      globalThis._saveManifestTimer = 1;
      const saved = [];
      globalThis.saveManifest = vi.fn(async () => saved.push([...globalThis.manifest]));

      loadScriptsIntoGlobal(['js/app-storage.js']);
      await globalThis.StorageAPI.wipeAllLocalData();

      expect(saved).toEqual([[note]]);
      expect(globalThis.manifest).toEqual([]);
      expect(globalThis.rootHandle).toBeNull();
    } finally {
      keys.forEach((key, i) => { globalThis[key] = previous[i]; });
    }
  });

  it('handles confirmLogOffWithLocalWipeUI by signing out and wiping local data', async () => {
    const window = new Window();
    globalThis.window = window;
    globalThis.document = window.document;

    const toasts = [];
    globalThis.showToast = vi.fn((msg, isErr) => toasts.push({ msg, isErr }));
    globalThis.t = vi.fn((key) => key);
    globalThis.closeModal = vi.fn();

    const signOutMock = vi.fn(async () => true);
    const lockVaultMock = vi.fn();
    globalThis.FirebaseSyncService = {
      signOut: signOutMock,
      lockVault: lockVaultMock
    };
    window.FirebaseSyncService = globalThis.FirebaseSyncService;

    const wipeMock = vi.fn(async () => true);
    globalThis.StorageAPI = {
      wipeAllLocalData: wipeMock
    };

    // Extract confirmLogOffWithLocalWipeUI from app-cloud-account.js
    const appInitCode = fs.readFileSync(path.join(process.cwd(), 'js/app-cloud-account.js'), 'utf-8');
    const match = appInitCode.match(/async function signOutAndLockVault\(\)\s*\{[\s\S]*?\n\}\nwindow\.confirmLogOffWithLocalWipeUI = confirmLogOffWithLocalWipeUI;/);
    expect(match).not.toBeNull();

    const evalFn = new Function(match[0] + '; return confirmLogOffWithLocalWipeUI;');
    const confirmLogOffWithLocalWipeUI = evalFn();

    const res = await confirmLogOffWithLocalWipeUI();
    expect(res).toBe(true);
    expect(signOutMock).toHaveBeenCalled();
    expect(lockVaultMock).toHaveBeenCalled();
    expect(wipeMock).toHaveBeenCalledWith({ clearEntireLocalStorage: true });
    expect(toasts.some(t => t.msg === 'confirm.logOffWipedSuccessToast')).toBe(true);
  });

  it('handles confirmDeleteUserAndDataUI by calling remote deletion in cloud mode and wiping local data', async () => {
    const window = new Window();
    globalThis.window = window;
    globalThis.document = window.document;

    const input = window.document.createElement('input');
    input.id = 'delete-user-confirm-input';
    input.value = 'DELETE';
    window.document.body.appendChild(input);

    const btn = window.document.createElement('button');
    btn.id = 'btn-confirm-delete-user';
    window.document.body.appendChild(btn);

    const toasts = [];
    globalThis.showToast = vi.fn((msg, isErr) => toasts.push({ msg, isErr }));
    globalThis.t = vi.fn((key) => key);
    globalThis.closeModal = vi.fn();

    globalThis.closeOtherWindowsUI = async () => true;
    const deleteVaultMock = vi.fn(async () => true);
    globalThis.FirebaseSyncService = {
      deleteUserAccountAndCloudVault: deleteVaultMock
    };
    window.FirebaseSyncService = globalThis.FirebaseSyncService;

    const wipeMock = vi.fn(async () => true);
    globalThis.StorageAPI = {
      wipeAllLocalData: wipeMock
    };
    globalThis._getFolderThatStays = () => '';

    const appInitCode = fs.readFileSync(path.join(process.cwd(), 'js/app-cloud-account.js'), 'utf-8');
    const match = appInitCode.match(/async function confirmDeleteUserAndDataUI\(\)\s*\{[\s\S]*?\n\}\nwindow\.confirmDeleteUserAndDataUI = confirmDeleteUserAndDataUI;/);
    expect(match).not.toBeNull();

    const evalFn = new Function(match[0] + '; return confirmDeleteUserAndDataUI;');
    const confirmDeleteUserAndDataUI = evalFn();

    const res = await confirmDeleteUserAndDataUI();
    expect(res).toBe(true);
    expect(deleteVaultMock).toHaveBeenCalled();
    expect(wipeMock).toHaveBeenCalledWith({ clearEntireLocalStorage: true, keepOtherAccounts: true });
    expect(toasts.some(t => t.msg === 'confirm.deleteUserSuccessToast')).toBe(true);
  });

  it('deletes the account in one step in FirebaseBridge.deleteCurrentUser, so that a refusal leaves every way to sign in', () => {
    const code = fs.readFileSync(path.join(process.cwd(), 'development/firebase-entry.js'), 'utf-8');
    const [source] = code.match(/async deleteCurrentUser\(\) \{[\s\S]*?\n  \}/);
    const user = { uid: 'user_123', providerData: [{ providerId: 'google.com' }, { providerId: 'password' }] };
    const unlink = vi.fn();
    const deleteUser = vi.fn(async () => { throw new Error('refused'); });
    const bridge = new Function('deleteUser', 'unlink', `return { ${source} };`)(deleteUser, unlink);
    Object.assign(bridge, { auth: {}, currentUser: user, getUser: () => user });

    return expect(bridge.deleteCurrentUser()).rejects.toThrow('refused').then(async () => {
      expect(unlink).not.toHaveBeenCalled();
      expect(bridge.currentUser).toBe(user);
      deleteUser.mockResolvedValue();
      expect(await bridge.deleteCurrentUser()).toBe(true);
      expect(deleteUser).toHaveBeenLastCalledWith(user);
      expect(bridge.currentUser).toBeNull();
    });
  });

  it('ensures deleteUserAccountAndCloudVault removes email links and credentials', async () => {
    const window = new Window();
    globalThis.window = window;
    globalThis.localStorage = window.localStorage;
    globalThis.settings = {
      vaultId: 'v123',
      vaultMeta: { salt: 'abc' },
      lastSyncEmail: 'testuser@example.com'
    };

    window.localStorage.setItem('secretary_email_link_email', 'testuser@example.com');
    window.localStorage.setItem('secretary_magic_link_pending_pass', 'mypassword');
    window.localStorage.setItem('secretary_pending_email_link', 'https://example.com/login?apiKey=abc&oobCode=123');

    let signedInUser = { uid: 'uid_test' };
    const bridgeDeleteUserMock = vi.fn(async () => { signedInUser = null; return true; });
    const bridgeDeleteDataMock = vi.fn(async () => true);

    const mockBridge = {
      getUser: () => signedInUser,
      hasRecentSignIn: async () => true,
      deleteUserData: bridgeDeleteDataMock,
      deleteCurrentUser: bridgeDeleteUserMock
    };

    const idbDeleteMock = vi.fn(async () => true);
    globalThis.VaultIDBStorage = {
      getAccount: () => ({ userId: 'uid_test', isGuest: false }),
      deleteDatabase: idbDeleteMock,
      clearStore: vi.fn(async () => true),
      clearWAL: vi.fn(async () => true),
      deleteMeta: vi.fn(async () => true)
    };

    const syncService = {
      _getBridge: () => mockBridge,
      _isOnline: () => true,
      _waitForOpenTasks: async () => {},
      _confirmedByCloud: async (deletion) => expect(await deletion).toBe(true),
      state: {
        userId: 'uid_test',
        userEmail: 'testuser@example.com',
        isAnonymous: false,
        pendingQueue: new Map(),
        pendingDocsQueue: new Map(),
        pendingAssetsQueue: new Map()
      },
      lockVault: vi.fn(),
      clearSavedPassphrase: vi.fn(async () => true),
      _notifyStatus: vi.fn(),
      async purgeLocalSessionAndQuit(skipFlush = false) {
        if (!skipFlush && this.state.pendingQueue.size > 0) {
          // would flush
        }
        this.lockVault();
        return true;
      }
    };

    // Extract deleteUserAccountAndCloudVault from app-firebase-sync.js
    const syncCode = fs.readFileSync(path.join(process.cwd(), 'js/app-firebase-sync.js'), 'utf-8');
    const match = syncCode.match(/async deleteUserAccountAndCloudVault\(\)\s*\{[\s\S]*?\n  \},\n\n  async _deleteCloudAccount\(userId\) \{[\s\S]*?\n  \},/);
    expect(match).not.toBeNull();

    const evalFn = new Function('VaultIDBStorage', 'settings', 'const obj = {' + match[0] + '}; return obj;');
    const { deleteUserAccountAndCloudVault, _deleteCloudAccount } = evalFn(globalThis.VaultIDBStorage, globalThis.settings);
    syncService._deleteCloudAccount = _deleteCloudAccount;

    await deleteUserAccountAndCloudVault.call(syncService);

    expect(bridgeDeleteDataMock).toHaveBeenCalledWith('uid_test');
    expect(bridgeDeleteUserMock).toHaveBeenCalled();
    expect(window.localStorage.getItem('secretary_email_link_email')).toBeNull();
    expect(window.localStorage.getItem('secretary_magic_link_pending_pass')).toBeNull();
    expect(window.localStorage.getItem('secretary_pending_email_link')).toBeNull();
    expect(globalThis.settings.lastSyncEmail).toBeUndefined();
    expect(syncService.state.userEmail).toBeNull();
    expect(idbDeleteMock).toHaveBeenCalled();
  });
});
