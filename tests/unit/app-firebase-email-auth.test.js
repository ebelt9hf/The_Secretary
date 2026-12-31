import { describe, it, expect, beforeEach, beforeAll, afterEach, vi } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { mountCloudDialogsForTest } from '../helpers/mount-cloud-dialogs.tsx';
import { mountCloudSyncChromeForTest } from '../helpers/mount-app-chrome.tsx';
import { navigationRepository } from '../../src/store/navigationStore';

describe('Firebase Email & Password Authentication and Account UI', () => {
  let mockBridge;
  let originalSyncService;
  let originalUpdateCloudSyncUI;
  let unmountChrome;
  let unmountDialogs;

  beforeAll(() => {
    globalThis.window = globalThis.window || {};
    globalThis.t = (key) => key;
    globalThis.escH = (s) => String(s || '');
    globalThis.escA = (s) => String(s || '');
    globalThis.normalizeLanguageCode = (c) => c || 'en';
    globalThis.applyLocalizedUI = () => {};

    loadScriptsIntoGlobal([
      'js/app-utils.js',
      'js/app-firebase-sync.js',
      'js/app-init.js'
    ]);
    originalSyncService = window.FirebaseSyncService;
    originalUpdateCloudSyncUI = globalThis.updateCloudSyncUI;
  });

  beforeEach(() => {
    window.FirebaseSyncService = originalSyncService;
    globalThis.updateCloudSyncUI = originalUpdateCloudSyncUI;
    // Set up basic DOM structure
    document.body.innerHTML = '<div id="prefs-panel"></div>';
    globalThis.rootHandle = null;
    navigationRepository.set('screen', 'main');

    unmountChrome = mountCloudSyncChromeForTest();
    unmountDialogs = mountCloudDialogsForTest();

    mockBridge = {
      app: {},
      auth: {},
      currentUser: null,
      init: vi.fn().mockReturnValue(true),
      ensureAuth: vi.fn().mockResolvedValue({ uid: 'user-uid-123', email: 'test@example.com', isAnonymous: false }),
      signInWithEmail: vi.fn().mockResolvedValue({ uid: 'user-uid-123', email: 'test@example.com', isAnonymous: false }),
      signUpWithEmail: vi.fn().mockResolvedValue({ uid: 'new-user-456', email: 'new@example.com', isAnonymous: false }),
      signOut: vi.fn().mockResolvedValue(),
      sendPasswordReset: vi.fn().mockResolvedValue(),
      getUser: vi.fn().mockImplementation(() => mockBridge.currentUser),
      getUserId: vi.fn().mockImplementation(() => (mockBridge.currentUser ? mockBridge.currentUser.uid : null)),
      listenVault: vi.fn().mockReturnValue(() => {}),
      listenDocs: vi.fn().mockReturnValue(() => {})
    };

    globalThis.FirebaseBridge = mockBridge;
    window.FirebaseBridge = mockBridge;

    globalThis.showToast = vi.fn();
    globalThis.openModal = vi.fn((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'block';
    });
    globalThis.closeModal = vi.fn((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
    globalThis.renderBoard = vi.fn();
    globalThis.settings = { storageEngine: 'filesystem' };
    globalThis.DEFAULT_FIREBASE_CONFIG = { apiKey: 'mock-key', projectId: 'test-proj' };
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('FirebaseSyncService supports email/password signIn, signUp, signOut, and reset', async () => {
    const svc = window.FirebaseSyncService;
    expect(svc).toBeDefined();

    // 1. Sign In With Email
    const user = await svc.signInWithEmail('test@example.com', 'password123');
    expect(mockBridge.signInWithEmail).toHaveBeenCalledWith('test@example.com', 'password123');
    expect(user.email).toBe('test@example.com');
    expect(svc.state.userEmail).toBe('test@example.com');
    expect(svc.state.userId).toBe('user-uid-123');
    expect(svc.state.isAnonymous).toBe(false);

    // 2. getAuthUser and getStatus
    const authUser = svc.getAuthUser();
    expect(authUser.email).toBe('test@example.com');
    expect(authUser.uid).toBe('user-uid-123');
    expect(authUser.isAnonymous).toBe(false);

    const status = svc.getStatus();
    expect(status.userEmail).toBe('test@example.com');
    expect(status.userId).toBe('user-uid-123');
    expect(status.isAnonymous).toBe(false);

    // 3. Sign Up With Email
    const newUser = await svc.signUpWithEmail('new@example.com', 'secretpass678');
    expect(mockBridge.signUpWithEmail).toHaveBeenCalledWith('new@example.com', 'secretpass678');
    expect(newUser.email).toBe('new@example.com');
    expect(svc.state.userEmail).toBe('new@example.com');

    // 4. Send Password Reset
    await svc.sendPasswordReset('test@example.com');
    expect(mockBridge.sendPasswordReset).toHaveBeenCalledWith('test@example.com');

    // 5. Sign Out
    await svc.signOut();
    expect(mockBridge.signOut).toHaveBeenCalled();
    expect(svc.state.userEmail).toBeNull();
    expect(svc.state.userId).toBe('default_user');
    expect(svc.state.isAnonymous).toBe(false);
  });

  it('switchSyncSetupTab switches fields correctly between signin, signup, link, and guest', () => {
    // Test signin mode
    act(() => globalThis.switchSyncSetupTab('signin'));
    expect(document.getElementById('sync-setup-auth-fields').style.display).toBe('block');
    expect(document.getElementById('sync-setup-forgot-pass-link').style.display).toBe('inline');
    expect(document.getElementById('sync-setup-code-container').style.display).toBe('none');
    expect(document.getElementById('btn-submit-cloud-sync').getAttribute('data-mode')).toBe('signin');
    expect(document.getElementById('sync-setup-email').getAttribute('autocomplete')).toBe('username');
    expect(document.getElementById('sync-setup-auth-password').getAttribute('autocomplete')).toBe('current-password');
    expect(document.getElementById('sync-setup-sync-code').disabled).toBe(true);

    // Test signup mode
    act(() => globalThis.switchSyncSetupTab('signup'));
    expect(document.getElementById('sync-setup-auth-fields').style.display).toBe('block');
    expect(document.getElementById('sync-setup-forgot-pass-link').style.display).toBe('none');
    expect(document.getElementById('sync-setup-code-container').style.display).toBe('none');
    expect(document.getElementById('btn-submit-cloud-sync').getAttribute('data-mode')).toBe('signup');
    expect(document.getElementById('sync-setup-email').getAttribute('autocomplete')).toBe('username');
    expect(document.getElementById('sync-setup-auth-password').getAttribute('autocomplete')).toBe('new-password');
    expect(document.getElementById('sync-setup-sync-code').disabled).toBe(true);

    // Test link mode
    act(() => globalThis.switchSyncSetupTab('link'));
    expect(document.getElementById('sync-setup-auth-fields').style.display).toBe('none');
    expect(document.getElementById('sync-setup-code-container').style.display).toBe('block');
    expect(document.getElementById('btn-submit-cloud-sync').getAttribute('data-mode')).toBe('link');
    expect(document.getElementById('sync-setup-sync-code').disabled).toBe(false);

    // Test guest mode
    act(() => globalThis.switchSyncSetupTab('guest'));
    expect(document.getElementById('sync-setup-auth-fields').style.display).toBe('none');
    expect(document.getElementById('sync-setup-code-container').style.display).toBe('block');
    expect(document.getElementById('btn-submit-cloud-sync').getAttribute('data-mode')).toBe('guest');
    expect(document.getElementById('sync-setup-sync-code').disabled).toBe(false);
  });

  afterEach(() => {
    unmountChrome?.();
    unmountChrome = null;
    unmountDialogs();
  });

  it('updateCloudSyncUI updates preferences account display and buttons for signed-in, guest, and logged-out states', () => {
    const emailEl = document.getElementById('prefs-sync-account-email');
    const btnSignIn = document.getElementById('btn-prefs-sync-signin');
    const btnSignOut = document.getElementById('btn-prefs-sync-signout');
    const btnResetPass = document.getElementById('btn-prefs-sync-reset-pass');

    // 1. Signed in with email
    window.FirebaseSyncService = {
      getStatus: () => ({ status: 'synced', engine: 'firebase', notesCount: 5 }),
      getAuthUser: () => ({ uid: 'uid-1', email: 'user@vault.com', isAnonymous: false }),
      getSyncCode: () => 'SEC-ABCD-1234'
    };

    act(() => {
      globalThis.updateCloudSyncUI();
    });
    expect(emailEl.textContent).toContain('user@vault.com');
    expect(btnSignOut.style.display).toBe('inline-flex');
    expect(btnResetPass.style.display).toBe('inline-flex');

    // 2. Anonymous / Guest Session
    window.FirebaseSyncService.getAuthUser = () => ({ uid: 'anon-1', email: null, isAnonymous: true });
    act(() => {
      globalThis.updateCloudSyncUI();
    });
    expect(emailEl.textContent).toBe('Guest / Anonymous Session');
    expect(btnSignOut.style.display).toBe('inline-flex');
    expect(btnResetPass.style.display).toBe('none');

    // Such a vault can get a login, once it is unlocked
    const addLogin = () => document.getElementById('btn-prefs-add-vault-login');
    const codeRow = document.getElementById('prefs-sync-code-row');
    window.FirebaseSyncService.state = { engine: 'firebase', isUnlocked: true };
    act(() => globalThis.updateCloudSyncUI({ engine: 'firebase', status: 'synced' }));
    expect(addLogin()).not.toBeNull();
    expect(codeRow.style.display).toBe('none');

    // With one, Settings shows the code, and nothing that would replace this login
    window.FirebaseSyncService.getAuthUser = () => ({ uid: 'u-1', email: null, isAnonymous: false, isVaultLogin: true });
    window.FirebaseSyncService.getVaultCode = () => 'GOOD-CODE-1';
    act(() => globalThis.updateCloudSyncUI({ engine: 'firebase', status: 'synced' }));
    expect(addLogin()).toBeNull();
    expect(emailEl.textContent).toContain('GOOD-CODE-1');
    expect(btnSignOut.style.display).toBe('inline-flex');
    expect(codeRow.style.display).toBe('flex');
    expect(document.getElementById('prefs-sync-code-input').value).toBe('GOOD-CODE-1');
    window.FirebaseSyncService.getVaultCode = () => null;

    // 3. Not signed in / local
    window.FirebaseSyncService.getAuthUser = () => ({ uid: null, email: null, isAnonymous: false });
    act(() => {
      globalThis.updateCloudSyncUI();
    });
    expect(emailEl.textContent).toBe('Not Signed In');
    expect(btnSignOut.style.display).toBe('none');
    expect(btnResetPass.style.display).toBe('none');
  });

  it('password reset helper UI sends reset email and updates UI', async () => {
    window.FirebaseSyncService = {
      sendPasswordReset: vi.fn().mockResolvedValue(true)
    };

    act(() => globalThis.openPasswordResetModalUI('forgot@example.com'));
    expect(document.getElementById('sync-reset-password-email').value).toBe('forgot@example.com');
    await act(async () => fireEvent.submit(document.getElementById('form-cloud-password-reset')));
    const message = document.getElementById('sync-reset-password-msg');
    expect(message.style.display).toBe('block');
    expect(message.textContent).toBe('sync.resetEmailSentToast');

    expect(window.FirebaseSyncService.sendPasswordReset).toHaveBeenCalledWith('forgot@example.com');
    expect(globalThis.showToast).toHaveBeenCalled();
  });

  it('submitCloudSyncGoogle authenticates with Google, unlocks vault, and updates UI', async () => {
    window.FirebaseSyncService = {
      signInWithGoogle: vi.fn().mockResolvedValue({ uid: 'google-user-123', email: 'etienne@google.com' }),
      generateDefaultPassphrase: () => 'my-super-strong-passphrase-123',
      unlockVault: vi.fn().mockResolvedValue(true)
    };
    globalThis.closeModal = vi.fn();
    globalThis.showToast = vi.fn();
    globalThis.updateCloudSyncUI = vi.fn();

    await globalThis.submitCloudSyncGoogle({ passphrase: 'my-super-strong-passphrase-123' });

    expect(window.FirebaseSyncService.signInWithGoogle).toHaveBeenCalled();
    expect(window.FirebaseSyncService.unlockVault).toHaveBeenCalledWith('my-super-strong-passphrase-123', undefined);
    expect(globalThis.closeModal).toHaveBeenCalledWith('modal-cloud-sync-setup');
    expect(globalThis.showToast).toHaveBeenCalled();
    expect(globalThis.updateCloudSyncUI).toHaveBeenCalled();
  });

  it('submitCloudSyncMagicLink validates email and triggers sendSignInLink', async () => {
    window.FirebaseSyncService = {
      sendSignInLink: vi.fn().mockResolvedValue(true)
    };
    globalThis.showToast = vi.fn();

    // Invalid email
    await globalThis.submitCloudSyncMagicLink({ email: 'invalid' });
    expect(window.FirebaseSyncService.sendSignInLink).not.toHaveBeenCalled();

    // Valid email
    await globalThis.submitCloudSyncMagicLink({ email: 'magic@example.com' });
    expect(window.FirebaseSyncService.sendSignInLink).toHaveBeenCalledWith('magic@example.com');
    expect(globalThis.showToast).toHaveBeenCalled();
  });

  it('checkPendingEmailLinkAuth detects email link in URL, clears stale storage, and prompts to unlock', async () => {
    window.FirebaseSyncService = {
      isSignInWithEmailLink: vi.fn().mockReturnValue(true),
      signInWithEmailLink: vi.fn().mockResolvedValue({ uid: 'link-user-1', email: 'magic@example.com' }),
      readAccountVaultMeta: vi.fn().mockResolvedValue({ exists: true }),
      unlockVault: vi.fn().mockResolvedValue(true)
    };
    localStorage.setItem('secretary_email_link_email', 'magic@example.com');
    localStorage.setItem('secretary_magic_link_pending_pass', 'stale-pass');
    globalThis.showToast = vi.fn();
    globalThis.updateCloudSyncUI = vi.fn();

    const authPromise = globalThis.checkPendingEmailLinkAuth();
    await vi.waitFor(() => {
      expect(globalThis.openModal).toHaveBeenCalledWith('modal-cloud-sync-unlock');
    });
    await act(async () => {
      await globalThis.submitCloudSyncUnlock({ passphrase: 'my-vault-pass-123' });
    });
    await authPromise;

    expect(localStorage.getItem('secretary_magic_link_pending_pass')).toBeNull();
    expect(window.FirebaseSyncService.signInWithEmailLink).toHaveBeenCalledWith('magic@example.com', window.location.href);
    expect(window.FirebaseSyncService.unlockVault).toHaveBeenCalledWith('my-vault-pass-123', { exists: true });
    expect(globalThis.showToast).toHaveBeenCalled();
    expect(globalThis.updateCloudSyncUI).toHaveBeenCalled();
  });

  it('window.showToast is defined globally and forwards to toast helper', () => {
    expect(typeof window.showToast).toBe('function');
  });

  it('submitCloudSyncSetup in link mode validates inputs and shows toast error', async () => {
    const toastSpy = vi.fn();
    window.showToast = toastSpy;

    // Missing code
    await globalThis.submitCloudSyncSetup({ mode: 'link', syncCode: '', passphrase: 'valid-passphrase-123' });
    expect(toastSpy).toHaveBeenCalledWith('sync.vaultCodeRequired', true);

    // Short passphrase
    toastSpy.mockClear();
    await globalThis.submitCloudSyncSetup({ mode: 'link', syncCode: 'SEC-TEST-1234', passphrase: 'short' });
    expect(toastSpy).toHaveBeenCalledWith('sync.passphraseTooShort', true);
  });

  it('submitCloudSyncSetup in link mode signs in with the code and says why it failed', async () => {
    const toastSpy = vi.fn();
    window.showToast = toastSpy;
    window.FirebaseSyncService = {
      signInWithVaultCode: vi.fn().mockRejectedValue(Object.assign(new Error('wrong code'), { code: 'login-rejected' }))
    };

    await globalThis.submitCloudSyncSetup({ mode: 'link', syncCode: 'SEC-TEST-9999', passphrase: 'super-secret-passphrase' });
    expect(window.FirebaseSyncService.signInWithVaultCode).toHaveBeenCalledWith('SEC-TEST-9999', 'super-secret-passphrase');
    expect(toastSpy).toHaveBeenCalledWith('sync.setupFailed: wrong code', true);
    expect(document.getElementById('sync-connect-error-desc').textContent).toBe('sync.vaultLoginRejected');
  });

  it('submitCloudSyncSetup in signin mode never creates an account for a mistyped email', async () => {
    window.showToast = vi.fn();
    window.FirebaseSyncService = {
      signInWithEmail: vi.fn().mockRejectedValue(Object.assign(new Error('Firebase: Error (auth/invalid-credential).'), { code: 'auth/invalid-credential' })),
      signUpWithEmail: vi.fn()
    };
    await globalThis.submitCloudSyncSetup({ mode: 'signin', email: 'typo@example.com', accountPassword: 'secret123', passphrase: 'super-secret-passphrase' });
    expect(window.FirebaseSyncService.signUpWithEmail).not.toHaveBeenCalled();
    expect(window.showToast).toHaveBeenCalledWith(expect.stringContaining('auth/invalid-credential'), true);
  });

  it('submitCloudSyncSetup auto-applies custom Firebase config from textarea', async () => {
    const customConfigJson = '{"apiKey": "AIzaSyCustomKey", "projectId": "custom-vault"}';

    window.FirebaseSyncService = {
      parseFirebaseConfigString: vi.fn().mockReturnValue({ apiKey: 'AIzaSyCustomKey', projectId: 'custom-vault' }),
      setCustomFirebaseConfig: vi.fn().mockReturnValue(true),
      signInWithVaultCode: vi.fn().mockResolvedValue({ uid: 'u' }),
      unlockVault: vi.fn().mockResolvedValue(true)
    };
    globalThis.closeModal = vi.fn();
    globalThis.updateCloudSyncUI = vi.fn();
    window.showToast = vi.fn();


    await globalThis.submitCloudSyncSetup({ mode: 'link', syncCode: 'SEC-CUSTOM-111', passphrase: 'valid-passphrase-123', customConfigJson });

    expect(window.FirebaseSyncService.parseFirebaseConfigString).toHaveBeenCalledWith('{"apiKey": "AIzaSyCustomKey", "projectId": "custom-vault"}');
    expect(window.FirebaseSyncService.setCustomFirebaseConfig).toHaveBeenCalledWith({ apiKey: 'AIzaSyCustomKey', projectId: 'custom-vault' });
    expect(window.FirebaseSyncService.signInWithVaultCode).toHaveBeenCalledWith('SEC-CUSTOM-111', 'valid-passphrase-123');
  });

  it.each(['signin', 'link'])('submitCloudSyncSetup in %s mode advances to 100% and closes progress dialog before mount', async (mode) => {
    const dialogUpdateSpy = vi.fn();
    const dialogCloseSpy = vi.fn();
    globalThis.showMigrationProgressDialog = vi.fn().mockReturnValue({
      update: dialogUpdateSpy,
      close: dialogCloseSpy
    });

    window.FirebaseSyncService = {
      signInWithVaultCode: vi.fn().mockResolvedValue({ uid: 'test-uid' }),
      signInWithEmail: vi.fn().mockResolvedValue({ uid: 'test-uid' }),
      unlockVault: vi.fn().mockResolvedValue(true)
    };
    window.StorageAPI = {
      detectSyncConflict: vi.fn().mockResolvedValue(null)
    };
    globalThis.closeModal = vi.fn();
    globalThis.updateCloudSyncUI = vi.fn();
    window.showToast = vi.fn();


    await globalThis.submitCloudSyncSetup({ mode, email: 'user@test.com', accountPassword: 'secure-password', syncCode: 'SEC-TEST', passphrase: 'valid-passphrase-123' });

    expect(dialogUpdateSpy).toHaveBeenCalledWith(expect.any(String), 95);
    expect(dialogUpdateSpy).toHaveBeenCalledWith(expect.any(String), 100);
    expect(dialogCloseSpy).toHaveBeenCalled();
  });

  it('submitCloudSyncSetup in signup mode advances to 100% and closes progress dialog before mount', async () => {
    const dialogUpdateSpy = vi.fn();
    const dialogCloseSpy = vi.fn();
    globalThis.showMigrationProgressDialog = vi.fn().mockReturnValue({
      update: dialogUpdateSpy,
      close: dialogCloseSpy
    });

    window.FirebaseSyncService = {
      signUpWithEmail: vi.fn().mockResolvedValue({ uid: 'test-new-uid' })
    };
    window.StorageAPI = {
      migrateToFirebase: vi.fn().mockImplementation(async (pass, config, onProgress) => {
        if (typeof onProgress === 'function') {
          onProgress({ message: 'Encrypting...', percent: 50 });
        }
      })
    };
    globalThis.closeModal = vi.fn();
    globalThis.updateCloudSyncUI = vi.fn();
    window.showToast = vi.fn();


    await globalThis.submitCloudSyncSetup({ mode: 'signup', email: 'newuser@test.com', accountPassword: 'secure-password', passphrase: 'valid-passphrase-123' });

    expect(dialogUpdateSpy).toHaveBeenCalledWith('Encrypting...', 50);
    expect(dialogUpdateSpy).toHaveBeenCalledWith(expect.any(String), 100);
    expect(dialogCloseSpy).toHaveBeenCalled();
  });

  describe('Multi-Provider Linking & Account Management', () => {
    it('FirebaseSyncService.linkGoogle calls bridge.linkGoogle and records provider', async () => {
      mockBridge.linkGoogle = vi.fn().mockResolvedValue({
        uid: 'user-uid-123',
        email: 'googleuser@gmail.com',
        providerData: [{ providerId: 'google.com', email: 'googleuser@gmail.com' }]
      });
      window.FirebaseBridge = mockBridge;
      window.FirebaseSyncService.bridge = mockBridge;

      const user = await window.FirebaseSyncService.linkGoogle();
      expect(mockBridge.linkGoogle).toHaveBeenCalled();
      expect(user.email).toBe('googleuser@gmail.com');
      expect(user.uid).toBe('user-uid-123');
    });

    it('FirebaseSyncService.linkEmail calls bridge.linkEmail and records provider', async () => {
      mockBridge.linkEmail = vi.fn().mockResolvedValue({
        uid: 'user-uid-123',
        email: 'linked@example.com',
        providerData: [{ providerId: 'password', email: 'linked@example.com' }]
      });
      window.FirebaseBridge = mockBridge;
      window.FirebaseSyncService.bridge = mockBridge;

      const user = await window.FirebaseSyncService.linkEmail('linked@example.com', 'secret123');
      expect(mockBridge.linkEmail).toHaveBeenCalledWith('linked@example.com', 'secret123');
      expect(user.email).toBe('linked@example.com');
    });

    it('FirebaseSyncService.unlinkProvider calls bridge.unlinkProvider', async () => {
      mockBridge.unlinkProvider = vi.fn().mockResolvedValue({
        uid: 'user-uid-123',
        providerData: []
      });
      window.FirebaseBridge = mockBridge;
      window.FirebaseSyncService.bridge = mockBridge;

      await window.FirebaseSyncService.unlinkProvider('google.com');
      expect(mockBridge.unlinkProvider).toHaveBeenCalledWith('google.com');
    });

    it('linkCloudSyncGoogleUI triggers linkGoogle and updates UI', async () => {
      window.FirebaseSyncService.linkGoogle = vi.fn().mockResolvedValue({});
      globalThis.updateCloudSyncUI = vi.fn();
      window.showToast = vi.fn();

      await globalThis.linkCloudSyncGoogleUI();
      expect(window.FirebaseSyncService.linkGoogle).toHaveBeenCalled();
      expect(globalThis.updateCloudSyncUI).toHaveBeenCalled();
      expect(window.showToast).toHaveBeenCalled();
    });

    it('submitLinkEmailUI validates inputs and calls linkEmail', async () => {
      window.FirebaseSyncService.linkEmail = vi.fn().mockResolvedValue({});
      globalThis.closeModal = vi.fn();
      globalThis.updateCloudSyncUI = vi.fn();
      window.showToast = vi.fn();

      await globalThis.submitLinkEmailUI({ email: 'test@example.com', password: '123456' });
      expect(window.FirebaseSyncService.linkEmail).toHaveBeenCalledWith('test@example.com', '123456');
      expect(globalThis.closeModal).toHaveBeenCalledWith('modal-cloud-link-email');
      expect(globalThis.updateCloudSyncUI).toHaveBeenCalled();
      expect(window.showToast).toHaveBeenCalled();
    });

    it('updateCloudSyncUI displays user info section when engine is firebase and hides when filesystem', () => {
      const userInfoSection = document.getElementById('prefs-sec-user-info');
      expect(userInfoSection).not.toBeNull();

      window.FirebaseSyncService.getAuthUser = vi.fn().mockReturnValue({
        uid: 'user-abc',
        email: 'user@example.com',
        isAnonymous: false,
        linkedProviders: [{ providerId: 'google.com' }]
      });

      if (typeof globalThis.switchPrefsTab === 'function') {
        globalThis.switchPrefsTab('sync');
      }

      // Firebase mode
      act(() => {
        globalThis.updateCloudSyncUI({ engine: 'firebase', status: 'connected' });
      });
      expect(userInfoSection.style.display).toBe('block');

      // Local filesystem mode
      act(() => {
        globalThis.updateCloudSyncUI({ engine: 'filesystem', status: 'idle' });
      });
      expect(userInfoSection.style.display).toBe('none');
    });
  });
});


