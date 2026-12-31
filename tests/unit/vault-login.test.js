import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { createFakeCloud } from '../helpers/fake-cloud.js';

/**
 * 1. Protected behavior: an account without email is opened on every device with its code and passphrase, also after
 *    the passphrase was changed, and vaults from before there was this login can get one.
 * 2. Regression target: vaults that only the device that created them can open, and an invite code asked for at login.
 * 3. Overlap: app-vault-accounts covers accounts with email, database-rules the rules of the server.
 */
const PASS = 'passphrase-of-anna';
const NEW_PASS = 'changed-passphrase';
const CODE = 'GOOD-CODE-1';

let sync;
let cloud;

const note = (id) => ({ id, title: id, contentHtml: `text of ${id}` });
const notesInCloud = (uid) => Object.keys(cloud.vault(uid).notes).sort();
const titles = () => sync.getManifest().map(({ title }) => title).sort();
const restartApp = () => {
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  for (const value of Object.values(sync.state)) if (value instanceof Map) value.clear();
  Object.assign(sync.state, { vaultMeta: null, userId: 'default_user', isAnonymous: false, isPassphraseChanged: false, inviteCode: undefined });
  Object.assign(sync, { _authUid: null, _hasSignedIn: false, _syncCode: null, _previousKey: null });
  VaultIDBStorage._openDatabase(VaultIDBStorage._readAccounts().active);
};

const devices = new Map();
let device;
/** Goes on at another device, or comes back to one. Each has its own data and its own sign-in. */
const useDevice = (name) => {
  sync.lockVault();
  devices.set(device, {
    storage: { ...localStorage }, settings: { ...settings }, user: cloud.user,
    databases: new Map(VaultIDBStorage._closedMemFallbacks).set(VaultIDBStorage.DB_NAME, VaultIDBStorage._memFallback),
  });
  device = name;
  const { storage = {}, settings: saved = {}, user = null, databases = new Map() } = devices.get(name) || {};
  localStorage.clear();
  for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value);
  for (const key of Object.keys(settings)) delete settings[key];
  Object.assign(settings, saved, { storageEngine: 'firebase' });
  const active = VaultIDBStorage._readAccounts().active || VaultIDBStorage.BASE_DB_NAME;
  VaultIDBStorage._closedMemFallbacks = databases;
  VaultIDBStorage.DB_NAME = 'none';
  VaultIDBStorage._memFallback = { meta: new Map(), notes: new Map(), docs: new Map(), assets: new Map(), wal: new Map() };
  VaultIDBStorage._openDatabase(active);
  cloud.user = user;
  restartApp();
};

const createVault = async (code = CODE, pass = PASS) => {
  if (sync.isEtienneFirebase()) sync.setInviteCode(code);
  await sync.signUpWithVaultCode(code, pass);
  await sync.setupVault(pass);
  await sync.queueSyncNote(note('first'), 0);
};
const logIn = async (pass = PASS, code = CODE) => {
  await sync.signInWithVaultCode(code, pass);
  return openAccountVault(pass);
};
const useOwnProject = () => sync.setCustomFirebaseConfig({ apiKey: 'key', projectId: 'own-project' });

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
  window.DEFAULT_FIREBASE_CONFIG = { apiKey: 'key', projectId: 'secretary-98cdd' };
  CryptoEngine.KDF_ITERATIONS = CryptoEngine.MIN_KDF_ITERATIONS; // quicker, and otherwise the same
});

beforeEach(() => {
  window.showToast = globalThis.showToast = vi.fn();
  cloud = createFakeCloud();
  cloud.inviteCodes.add(CODE).add('OTHER-CODE');
  window.FirebaseBridge = globalThis.FirebaseBridge = cloud.bridge;
  StorageAPI.setStorageEngine('firebase');
  sync.state.engine = 'firebase';
  devices.clear();
  device = undefined;
  useDevice('laptop');
});

afterEach(() => {
  vi.restoreAllMocks();
  sync.lockVault();
  clearTimeout(sync.state.syncTimer);
  sync.clearCustomFirebaseConfig();
  sync.state.config = null;
  localStorage.clear();
  window.FirebaseBridge = globalThis.FirebaseBridge = undefined;
});

describe('An account with a code and a passphrase', () => {
  it('opens on another device, however the code is typed', async () => {
    await createVault();
    const { uid } = cloud.user;
    useDevice('phone');
    expect(await logIn(PASS, ' good code_1 ')).toBe(PASS);
    expect(cloud.user.uid).toBe(uid);
    expect(titles()).toEqual(['first']);
    await sync.queueSyncNote(note('second'), 0);
    expect(notesInCloud(uid)).toEqual(['first', 'second']);
  });

  it('opens again after logging off', async () => {
    await createVault();
    await signOutAndLockVault();
    expect(await logIn()).toBe(PASS);
    expect(titles()).toEqual(['first']);
  });

  it('does not open with a wrong code or passphrase, and creates nothing', async () => {
    await createVault();
    useDevice('phone');
    for (const [pass, code] of [['another-passphrase', CODE], [PASS, 'OTHER-CODE']]) {
      await expect(sync.signInWithVaultCode(code, pass)).rejects.toMatchObject({ code: 'login-rejected' });
    }
    expect(cloud.logins.size).toBe(1);
  });

  it('says that it is offline instead of calling the passphrase wrong', async () => {
    await createVault();
    useDevice('phone');
    cloud.failing.add('signIn');
    await expect(sync.signInWithVaultCode(CODE, PASS)).rejects.toMatchObject({ code: 'auth/network-request-failed' });
  });

  it('gives Firebase neither the code nor the passphrase, and nobody sees the made-up address', async () => {
    await createVault();
    const [[email, { password }]] = [...cloud.logins];
    expect(email).toMatch(/^vault-[0-9a-f]{40}@secretary-98cdd\.firebaseapp\.com$/);
    expect(`${email} ${password}`).not.toContain(PASS);
    expect(email.toUpperCase()).not.toContain(CODE);
    expect(await sync.unlockVault(password)).toBe(false);
    expect(sync.getAuthUser()).toMatchObject({ email: null, isAnonymous: false, isVaultLogin: true });
    expect(sync.state.userEmail).toBeNull();
    expect(sync.getVaultCode()).toBe(CODE);
  });

  it('cannot be taken over with its code', async () => {
    await createVault();
    useDevice('phone');
    expect(await sync.checkInviteCode(CODE)).toBe('used');
    await expect(sync.signUpWithVaultCode(CODE, 'another-passphrase')).rejects.toMatchObject({ code: 'code-used' });
  });

  it('can be created again with another passphrase if the first attempt stopped before the vault existed', async () => {
    cloud.failing.add('saveVaultMeta');
    await expect(createVault()).rejects.toThrow();
    cloud.failing.clear();
    expect(await sync.checkInviteCode(CODE)).toBe('free');
    await createVault(CODE, NEW_PASS);
    useDevice('phone');
    expect(await logIn(NEW_PASS)).toBe(NEW_PASS);
  });

  it('works in an own Firebase project, with a generated ID and without an invite code', async () => {
    useOwnProject();
    const id = sync.generateSyncCode();
    await createVault(id);
    expect(cloud.members.size).toBe(0);
    useDevice('phone');
    useOwnProject();
    expect(await logIn(PASS, id)).toBe(PASS);
  });

  it('says what to turn on if an own Firebase project does not allow this login', async () => {
    useOwnProject();
    cloud.bridge.signUpWithEmail = async () => { throw Object.assign(new Error('x'), { code: 'auth/operation-not-allowed' }); };
    await expect(sync.signUpWithVaultCode('SEC-1', PASS)).rejects.toMatchObject({ code: 'sign-in-off', message: t('sync.emailSignInOff') });
  });
});

describe('After the passphrase was changed', () => {
  beforeEach(createVault.bind(null, CODE, PASS));

  it.each([false, true])('only the new one logs in (new key: %s)', async (isNewKey) => {
    await sync.rotatePassphrase(PASS, NEW_PASS, { isNewKey });
    useDevice('phone');
    await expect(sync.signInWithVaultCode(CODE, PASS)).rejects.toMatchObject({ code: 'login-rejected' });
    expect(await logIn(NEW_PASS)).toBe(NEW_PASS);
    expect(titles()).toEqual(['first']);
  });

  it('another device, which Firebase signed out, is signed in again by unlocking with the new one', async () => {
    const { uid } = cloud.user;
    useDevice('phone');
    await logIn();
    useDevice('laptop');
    await sync.unlockVault(PASS);
    await sync.rotatePassphrase(PASS, NEW_PASS);
    useDevice('phone');
    cloud.user = null;
    expect(await sync.unlockVault(NEW_PASS)).toBe(true);
    await sync.queueSyncNote(note('phone-note'), 0);
    expect(notesInCloud(uid)).toEqual(['first', 'phone-note']);
  });

  it('the data of another device stays readable with the old one, and it says that the cloud refused it', async () => {
    useDevice('phone');
    await logIn();
    useDevice('laptop');
    await sync.unlockVault(PASS);
    await sync.rotatePassphrase(PASS, NEW_PASS);
    useDevice('phone');
    cloud.user = null;
    expect(await sync.unlockVault(PASS)).toBe(true);
    expect(showToast).toHaveBeenCalledWith(t('sync.loginRefused'), true);
    expect(titles()).toEqual(['first']);
  });

  it('an interrupted change is completed at the next unlock', async () => {
    cloud.failing.add('changeLoginPassword');
    await sync.rotatePassphrase(PASS, NEW_PASS);
    expect(showToast).toHaveBeenCalledWith(t('sync.loginNotChanged'), true);
    cloud.failing.clear();
    restartApp();
    expect(await sync.unlockVault(NEW_PASS)).toBe(true);
    await vi.waitFor(async () => expect(await VaultIDBStorage.getMeta('vault_login_pending')).toBeFalsy());
    useDevice('phone');
    expect(await logIn(NEW_PASS)).toBe(NEW_PASS);
  });

  it('a second change after an interrupted one reaches the login as well', async () => {
    cloud.failing.add('changeLoginPassword');
    await sync.rotatePassphrase(PASS, 'passphrase-in-between');
    cloud.failing.clear();
    await sync.rotatePassphrase('passphrase-in-between', NEW_PASS);
    useDevice('phone');
    expect(await logIn(NEW_PASS)).toBe(NEW_PASS);
  });

  it('it is complete when only the answer of Firebase was lost', async () => {
    cloud.failing.add('answer of changeLoginPassword');
    await sync.rotatePassphrase(PASS, NEW_PASS);
    cloud.failing.clear();
    restartApp();
    await sync.unlockVault(NEW_PASS);
    await vi.waitFor(async () => expect(await VaultIDBStorage.getMeta('vault_login_pending')).toBeFalsy());
    useDevice('phone');
    expect(await logIn(NEW_PASS)).toBe(NEW_PASS);
  });

  it('nothing is left to do if the cloud refused the change', async () => {
    cloud.failing.add('saveVaultMeta');
    await expect(sync.rotatePassphrase(PASS, NEW_PASS)).rejects.toThrow();
    cloud.failing.clear();
    restartApp();
    await sync.unlockVault(PASS);
    await vi.waitFor(async () => expect(await VaultIDBStorage.getMeta('vault_login_pending')).toBeFalsy());
    useDevice('phone');
    expect(await logIn()).toBe(PASS);
  });
});

describe('A vault from before there was this login', () => {
  const createOldVault = async (code) => {
    if (code) sync.setInviteCode(code);
    await sync.setupVault(PASS, { syncCode: 'SEC-OLD1-OLD2' });
    await sync.queueSyncNote(note('old'), 0);
    return cloud.user.uid;
  };

  it('gets one with its invite code, and keeps account and data', async () => {
    const uid = await createOldVault(CODE);
    expect(sync.needsVaultLogin()).toBe(true);
    expect(await sync.addVaultLogin(PASS)).toBe(CODE);
    expect(sync.needsVaultLogin()).toBe(false);
    await sync.queueSyncNote(note('new'), 0);
    expect(notesInCloud(uid)).toEqual(['new', 'old']);
    restartApp();
    expect(await sync.unlockVault(PASS)).toBe(true);
    useDevice('phone');
    await logIn();
    expect(titles()).toEqual(['new', 'old']);
  });

  it('gets a generated ID if it never had an invite code', async () => {
    await createOldVault();
    const id = await sync.addVaultLogin(PASS);
    expect(id).toMatch(/^SEC-/);
    useDevice('phone');
    expect(await logIn(PASS, id)).toBe(PASS);
  });

  it('gets none with a wrong passphrase', async () => {
    await createOldVault();
    await expect(sync.addVaultLogin('another-passphrase')).rejects.toMatchObject({ code: 'wrong-passphrase' });
    expect(sync.needsVaultLogin()).toBe(true);
  });

  it('is offered one before logging off, which would make it unreachable', async () => {
    await createOldVault(CODE);
    globalThis.showAlertDialog = vi.fn();
    globalThis.showChoiceDialog = vi.fn(async () => null);
    expect(await handleLogOffUI()).toBe(false);
    expect(cloud.user.isAnonymous).toBe(true);
    expect(showChoiceDialog.mock.calls[0][1].map(({ value }) => value)).toEqual(['add', 'logOff']);

    showChoiceDialog.mockResolvedValue('add');
    expect(await offerVaultLogin({ isLoggingOff: true })).toBe(true);
    expect(showAlertDialog.mock.calls[0][0]).toContain(CODE);
    expect(cloud.user.isAnonymous).toBe(false);

    showChoiceDialog.mockClear();
    await offerVaultLogin({ isLoggingOff: true });
    expect(showChoiceDialog).not.toHaveBeenCalled();
  });
});

describe('Signing in with an account that has no vault', () => {
  const signIn = () => sync.signInWithEmail('ben@example.com', 'account-password');

  it('asks for a free invite code, and only then creates one', async () => {
    cloud.inviteUses.set('OTHER-CODE', 'someone');
    const answers = ['WRONG', 'OTHER-CODE', CODE];
    globalThis.showPromptDialog = vi.fn(async () => answers.shift());
    await signIn();
    expect(await openAccountVault(PASS)).toBe(PASS);
    expect(showPromptDialog.mock.calls.map(([text]) => text)).toEqual(['noVaultYet', 'invalidInviteCode', 'inviteCodeUsed'].map((key) => t(`sync.${key}`)));
    expect(cloud.members.get('ben')).toBe(CODE);
  });

  it('creates nothing if the user cancels', async () => {
    globalThis.showPromptDialog = vi.fn(async () => null);
    await signIn();
    expect(await openAccountVault(PASS)).toBeNull();
    expect(cloud.vault('ben').meta).toBeNull();
  });

  it('does not ask an account that has a vault, on any device', async () => {
    sync.setInviteCode(CODE);
    await signIn();
    await openAccountVault(PASS);
    useDevice('phone');
    globalThis.showPromptDialog = vi.fn();
    await signIn();
    expect(await openAccountVault(PASS)).toBe(PASS);
    expect(showPromptDialog).not.toHaveBeenCalled();
  });
});
