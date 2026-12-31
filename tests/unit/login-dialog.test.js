import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { mountCloudDialogsForTest } from '../helpers/mount-cloud-dialogs.tsx';

/**
 * 1. Protected behavior: the login form asks only for what a login needs, says what went wrong and what to do
 *    next, and a new account is not created before its passphrase is saved.
 * 2. Regression target: sign-up hints in the login, technical messages of Firebase, and ways to log in that
 *    cannot work in the desktop app.
 * 3. Overlap: vault-login covers what logging in does, app-cloud-dialogs that secrets are not kept.
 */
const byId = (id) => document.getElementById(id);
const isShown = (id) => { for (let el = byId(id); el; el = el.parentElement) if (el.style.display === 'none') return false; return Boolean(byId(id)); };
const type = (id, value) => fireEvent.change(byId(id), { target: { value } });
const click = (id) => act(async () => { fireEvent.click(byId(id)); });
const submitForm = () => act(async () => { fireEvent.submit(byId('form-cloud-sync-setup')); });
const failWith = (code) => async () => { throw Object.assign(new Error(`Firebase: Error (${code}).`), { code }); };
const open = (step) => act(async () => { openModal('modal-cloud-sync-setup'); setCloudSyncStep(step); });

let sync;
let unmount;

beforeAll(() => {
  window.toast = vi.fn();
  loadScriptsIntoGlobal(['js/translations.js', 'js/app-i18n.js', 'js/app-utils.js', 'js/app-overlay.js', 'js/app-init.js']);
});

beforeEach(() => {
  document.body.innerHTML = '';
  window.AppBridge = {};
  sync = window.FirebaseSyncService = {
    state: { engine: 'filesystem', isUnlocked: false },
    isEtienneFirebase: () => true,
    generateSyncCode: () => 'SEC-1',
    generateDefaultPassphrase: () => 'generated-passphrase',
    isPassphraseStorageAvailable: async () => true,
    getAuthUser: () => null,
    getStatus: () => ({ engine: 'filesystem', status: 'idle' }),
    signInWithEmail: vi.fn(async () => { throw new Error('not reached'); }),
    signUpWithEmail: vi.fn(async () => { throw new Error('not reached'); }),
    signInWithGoogle: vi.fn(async () => { throw new Error('not reached'); }),
    hasValidInviteCode: () => true,
    requiresInviteCode: () => false,
    getInviteCode: () => 'GOOD-CODE-1',
  };
  window.StorageAPI = globalThis.StorageAPI = { getStorageEngine: () => 'filesystem', getConnectorStatus: () => ({}) };
  window.showToast = globalThis.showToast = vi.fn();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  unmount = mountCloudDialogsForTest();
});

afterEach(() => { unmount(); vi.restoreAllMocks(); });

const logIn = async () => {
  type('sync-setup-email', 'anna@example.com');
  type('sync-setup-auth-password', 'secret123');
  type('sync-setup-passphrase', 'passphrase-of-anna');
  await submitForm();
};

describe('The login', () => {
  it('shows nothing that belongs to creating an account, and lets password managers fill in the passphrase', async () => {
    await open('connect');
    for (const id of ['sync-setup-pass-badge', 'sync-setup-auth-pass-hint', 'sync-crack-time-display', 'sync-setup-saved-pass']) expect(isShown(id)).toBe(false);
    const field = byId('sync-setup-passphrase');
    expect(field.autocomplete).toBe('current-password');
    expect(field.placeholder).toBe(t('sync.passphraseEnterPlaceholder'));
    await open('create');
    for (const id of ['sync-setup-pass-badge', 'sync-setup-auth-pass-hint', 'sync-setup-saved-pass']) expect(isShown(id)).toBe(true);
    expect(byId('sync-setup-passphrase').autocomplete).toBe('new-password');
  });

  it.each([
    ['auth/invalid-credential', 'sync.errorAuthDesc'],
    ['auth/too-many-requests', 'sync.tooManyAttempts'],
    ['auth/network-request-failed', 'sync.errorNetworkDesc'],
  ])('explains %s in the dialog, and only there', async (code, key) => {
    sync.signInWithEmail = failWith(code);
    await open('connect');
    await logIn();
    expect(byId('sync-connect-error-desc').textContent).toBe(t(key));
    expect(showToast).not.toHaveBeenCalled();
    expect(byId('sync-setup-passphrase').value).toBe('passphrase-of-anna');
  });

  it('says where the login link was sent, until the user goes on', async () => {
    sync.sendSignInLink = vi.fn(async () => true);
    await open('connect');
    type('sync-setup-email', 'anna@example.com');
    await click('btn-sync-send-magic-link');
    expect(byId('sync-setup-link-sent').textContent).toContain('anna@example.com');
    await click('tab-sync-link');
    expect(isShown('sync-setup-link-sent')).toBe(false);
  });

  it('takes closing the window of Google for a change of mind, but says if it was blocked', async () => {
    await open('connect');
    sync.signInWithGoogle = failWith('auth/popup-closed-by-user');
    await click('btn-sync-google');
    expect(isShown('sync-connect-error-alert')).toBe(false);
    sync.signInWithGoogle = failWith('auth/popup-blocked');
    await click('btn-sync-google');
    expect(byId('sync-connect-error-desc').textContent).toBe(t('sync.popupBlocked'));
  });

  it.each([false, true])('offers Google and login links only where they work (desktop app: %s)', async (isElectron) => {
    window.AppBridge = { isElectron };
    await open('connect');
    expect(isShown('btn-sync-google')).toBe(!isElectron);
    expect(isShown('btn-sync-send-magic-link')).toBe(!isElectron);
    expect(isShown('sync-setup-desktop-hint')).toBe(isElectron);
    expect(isShown('sync-setup-forgot-pass-link')).toBe(true);
  });

  it('leads to an own Firebase project', async () => {
    await open('connect');
    await click('btn-sync-login-own-project');
    expect(isShown('sync-step-config')).toBe(true);
  });

  it('starts again after a login link that has expired, without trying it at every start', async () => {
    localStorage.setItem('secretary_email_link_email', 'anna@example.com');
    history.replaceState({}, '', '/app.html?oobCode=old');
    sync.isSignInWithEmailLink = () => true;
    sync.signInWithEmailLink = failWith('auth/invalid-action-code');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await act(async () => { await checkPendingEmailLinkAuth(); });
    expect(byId('sync-connect-error-desc').textContent).toBe(t('sync.linkExpired'));
    expect(isShown('sync-step-auth')).toBe(true);
    expect(location.search).toBe('');
  });
});

describe('Creating an account', () => {
  it('waits until the user has saved this passphrase', async () => {
    await open('create');
    type('sync-setup-email', 'anna@example.com');
    type('sync-setup-auth-password', 'secret123');
    await submitForm();
    await click('btn-sync-google');
    expect(byId('sync-setup-saved-pass-error').textContent).toBe(t('sync.savedPassphraseRequired'));
    await click('sync-setup-saved-pass');
    type('sync-setup-passphrase', 'another-passphrase');
    expect(byId('sync-setup-saved-pass').checked).toBe(false);
    await submitForm();
    expect(sync.signUpWithEmail).not.toHaveBeenCalled();
    expect(sync.signInWithGoogle).not.toHaveBeenCalled();
    await click('sync-setup-saved-pass');
    await submitForm();
    expect(sync.signUpWithEmail).toHaveBeenCalledWith('anna@example.com', 'secret123');
  });

  it('leads from an email address that has an account to the login', async () => {
    sync.signUpWithEmail = failWith('auth/email-already-in-use');
    sync.signInWithEmail = failWith('auth/invalid-credential');
    await open('create');
    type('sync-setup-email', 'anna@example.com');
    type('sync-setup-auth-password', 'secret123');
    await click('sync-setup-saved-pass');
    await submitForm();
    expect(byId('sync-connect-error-desc').textContent).toBe(t('sync.emailUsed'));
    await click('btn-sync-login-instead');
    expect(isShown('tab-sync-signin')).toBe(true);
    expect(byId('sync-setup-email').value).toBe('anna@example.com');
  });

  it('leads from an invite code that has an account to the login with this code', async () => {
    sync.checkInviteCode = async () => 'used';
    await open('invite');
    type('sync-invite-code-input', 'GOOD-CODE-1');
    await click('btn-submit-invite-code');
    await click('btn-invite-login-instead');
    expect(isShown('sync-setup-code-container')).toBe(true);
    expect(byId('sync-setup-sync-code').value).toBe('GOOD-CODE-1');
  });
});

describe('Unlocking', () => {
  it('names the account, and says that nobody can reset the passphrase', async () => {
    sync.getAuthUser = () => ({ uid: 'anna', email: 'anna@example.com' });
    await act(async () => openModal('modal-cloud-sync-unlock'));
    expect(byId('sync-unlock-account').textContent).toContain('anna@example.com');
    expect(byId('modal-cloud-sync-unlock').textContent).toContain(t('sync.unlockForgotHint'));
  });
});
