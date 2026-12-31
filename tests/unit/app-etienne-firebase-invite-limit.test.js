import { describe, it, expect, beforeEach, beforeAll, afterEach, vi } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { mountCloudDialogsForTest } from '../helpers/mount-cloud-dialogs.tsx';

describe('Etienne Firebase Invite Code Limit & Verification', () => {
  let originalSyncService;
  let unmountDialogs;

  beforeAll(() => {
    globalThis.window = globalThis.window || {};
    globalThis.t = (key) => key;
    globalThis.escH = (s) => String(s || '');
    globalThis.escA = (s) => String(s || '');
    globalThis.normalizeLanguageCode = (c) => c || 'en';
    globalThis.applyLocalizedUI = () => {};

    loadScriptsIntoGlobal([
      'js/firebase-config.js',
      'js/app-utils.js',
      'js/app-firebase-sync.js',
      'js/app-init.js'
    ]);
    originalSyncService = window.FirebaseSyncService;
  });

  beforeEach(() => {
    window.FirebaseSyncService = originalSyncService;
    window.FirebaseSyncService?.clearCustomFirebaseConfig?.();
    window.FirebaseSyncService?.clearInviteCode?.();
    localStorage.clear();
    globalThis.settings = {};
    window.FirebaseBridge = {
      ensureAuth: async () => ({ uid: 'ben', isAnonymous: true }),
      getVaultMeta: async () => null,
      checkInviteCode: async (code) => (code.trim().toUpperCase().replaceAll(' ', '-') === 'GOOD-CODE-1' ? { valid: true } : { valid: false, reason: 'not_found' }),
    };

    document.body.innerHTML = '';
    unmountDialogs = mountCloudDialogsForTest();
  });

  afterEach(() => {
    unmountDialogs();
    delete window.FirebaseBridge;
    window.FirebaseSyncService?.clearCustomFirebaseConfig?.();
    window.FirebaseSyncService?.clearInviteCode?.();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('Core Service Invite Code Validation & Persistence', () => {
    it('detects default configuration as Etienne Firebase', () => {
      expect(window.FirebaseSyncService.isEtienneFirebase()).toBe(true);
    });

    it('identifies custom Firebase configuration as non-Etienne Firebase', () => {
      window.FirebaseSyncService.setCustomFirebaseConfig({
        apiKey: 'custom-api-key',
        projectId: 'user-private-project'
      });
      expect(window.FirebaseSyncService.isEtienneFirebase()).toBe(false);
    });

    it('knows no code itself: only the server decides', async () => {
      const check = (code) => window.FirebaseSyncService.checkInviteCode(code);
      expect(await check('  good-code-1 ')).toBe('free');
      for (const code of ['ETIENNE-BETA', 'SEC-INV-PRO99', 'ETN-VIP-2026', '']) expect(await check(code)).toBe('invalid');
      // Without an answer the code is neither right nor wrong
      window.FirebaseBridge.checkInviteCode = async () => ({ valid: false, error: new Error('offline') });
      await expect(check('GOOD-CODE-1')).rejects.toThrow();
    });

    it('tells a free code from one that already belongs to an account', async () => {
      const check = () => window.FirebaseSyncService.checkInviteCode('GOOD-CODE-1');
      window.FirebaseBridge.checkInviteCode = async () => ({ valid: true, owner: 'anna' });
      expect(await check()).toBe('used');
      // This account took it, but its vault was not created yet
      window.FirebaseBridge.checkInviteCode = async () => ({ valid: true, owner: 'ben' });
      expect(await check()).toBe('free');
      window.FirebaseBridge.getVaultMeta = async () => ({ salt: 's' });
      expect(await check()).toBe('used');
    });

    it('sets and retrieves valid invite code in localStorage and settings', () => {
      const success = window.FirebaseSyncService.setInviteCode('GOOD-CODE-1');
      expect(success).toBe(true);
      expect(window.FirebaseSyncService.getInviteCode()).toBe('GOOD-CODE-1');
      expect(window.FirebaseSyncService.hasValidInviteCode()).toBe(true);
      expect(localStorage.getItem('secretary_etienne_invite_code')).toBe('GOOD-CODE-1');
      expect(globalThis.settings.etienneInviteCode).toBe('GOOD-CODE-1');
    });

    it('clears stored invite code', () => {
      window.FirebaseSyncService.setInviteCode('GOOD-CODE-1');
      expect(window.FirebaseSyncService.hasValidInviteCode()).toBe(true);

      window.FirebaseSyncService.clearInviteCode();
      expect(window.FirebaseSyncService.hasValidInviteCode()).toBe(false);
      expect(window.FirebaseSyncService.getInviteCode()).toBeNull();
      expect(localStorage.getItem('secretary_etienne_invite_code')).toBeNull();
    });

    it('evaluates requiresInviteCode correctly based on backend and code status', () => {
      // 1. Etienne Firebase without code -> requires code
      expect(window.FirebaseSyncService.requiresInviteCode()).toBe(true);

      // 2. Etienne Firebase with valid code -> does not require code
      window.FirebaseSyncService.setInviteCode('GOOD-CODE-1');
      expect(window.FirebaseSyncService.requiresInviteCode()).toBe(false);

      // 3. Custom Firebase -> never requires invite code
      window.FirebaseSyncService.clearInviteCode();
      window.FirebaseSyncService.setCustomFirebaseConfig({
        apiKey: 'custom-key',
        projectId: 'my-own-firebase'
      });
      expect(window.FirebaseSyncService.requiresInviteCode()).toBe(false);
    });
  });

  describe('UI Flow & Gating for Etienne Firebase', () => {
    it.each([null, 'GOOD-CODE-1'])('asks for the invite code only when an account is created (saved code: %s)', (code) => {
      if (code) window.FirebaseSyncService.setInviteCode(code);
      const shownStep = () => ['invite', 'intent', 'auth'].find((step) => document.getElementById(`sync-step-${step}`).style.display === 'block');
      act(() => window.openManagedFirebaseSetupFromLanding());
      expect(shownStep()).toBe('intent');
      act(() => window.selectCloudSyncIntent('connect'));
      expect(shownStep()).toBe('auth');
      act(() => window.navigateCloudSyncStepBack());
      act(() => window.selectCloudSyncIntent('create'));
      expect(shownStep()).toBe('invite');
      act(() => window.navigateCloudSyncStepBack());
      expect(shownStep()).toBe('intent');
      act(() => window.openVaultSignInFromLanding());
      expect(shownStep()).toBe('auth');
    });

    it('says that a used code belongs to an account, so that its owner logs in', async () => {
      window.FirebaseBridge.checkInviteCode = async () => ({ valid: true, owner: 'anna' });
      act(() => window.selectCloudSyncIntent('create'));
      fireEvent.change(document.getElementById('sync-invite-code-input'), { target: { value: 'GOOD-CODE-1' } });
      globalThis.showToast = vi.fn();
      await act(async () => fireEvent.click(document.getElementById('btn-submit-invite-code')));
      expect(document.getElementById('sync-invite-error-text').textContent).toBe('sync.vaultCodeUsed');
      expect(window.FirebaseSyncService.hasValidInviteCode()).toBe(false);
    });

    it('verifyAndApplyInviteCodeUI shows error alert and toast for invalid code', async () => {
      act(() => window.setCloudSyncStep('invite'));
      const input = document.getElementById('sync-invite-code-input');
      fireEvent.change(input, { target: { value: 'invalid-code-xyz' } });
      const toastMock = vi.fn();
      globalThis.showToast = toastMock;

      await act(async () => fireEvent.click(document.getElementById('btn-submit-invite-code')));

      const alertEl = document.getElementById('sync-invite-error-alert');
      expect(alertEl.style.display).toBe('block');
      expect(toastMock).toHaveBeenCalledWith('sync.invalidInviteCode', true);
      expect(document.getElementById('sync-step-invite').style.display).toBe('block');
    });

    it('verifyAndApplyInviteCodeUI unlocks vault and goes on to the new account, whose login is the code', async () => {
      act(() => window.setCloudSyncStep('invite'));
      const input = document.getElementById('sync-invite-code-input');
      fireEvent.change(input, { target: { value: 'good code 1' } });
      const toastMock = vi.fn();
      globalThis.showToast = toastMock;

      await act(async () => fireEvent.click(document.getElementById('btn-submit-invite-code')));

      expect(window.FirebaseSyncService.hasValidInviteCode()).toBe(true);
      expect(toastMock).toHaveBeenCalledWith('sync.inviteCodeAccepted');
      expect(document.getElementById('sync-step-auth').style.display).toBe('block');
      act(() => window.switchSyncSetupTab('guest'));
      const code = document.getElementById('sync-setup-sync-code');
      expect([code.value, code.readOnly]).toEqual(['GOOD-CODE-1', true]);
      expect(document.getElementById('sync-step-invite').style.display).toBe('none');
    });

    it('says that the code could not be checked when the cloud gives no answer', async () => {
      window.FirebaseBridge.checkInviteCode = async () => ({ valid: false, error: new Error('offline') });
      act(() => window.setCloudSyncStep('invite'));
      fireEvent.change(document.getElementById('sync-invite-code-input'), { target: { value: 'GOOD-CODE-1' } });
      globalThis.showToast = vi.fn();
      await act(async () => fireEvent.click(document.getElementById('btn-submit-invite-code')));

      expect(globalThis.showToast).toHaveBeenCalledWith('sync.vaultCheckFailed', true);
      expect(document.getElementById('sync-invite-error-alert').style.display).toBe('none');
      expect(window.FirebaseSyncService.hasValidInviteCode()).toBe(false);
      expect(document.getElementById('btn-submit-invite-code').disabled).toBe(false);
    });

    it('shows the code to the server before it saves a new vault', async () => {
      const calls = [];
      window.FirebaseBridge.joinWithInvite = async (...args) => { calls.push(['join', ...args]); };
      window.FirebaseBridge.createVaultMeta = async (uid) => { calls.push(['create', uid]); return true; };
      window.FirebaseSyncService.setInviteCode('good-code-1');
      await window.FirebaseSyncService._createCloudVaultMeta('anna', { salt: 's' });
      expect(calls).toEqual([['join', 'anna', 'GOOD-CODE-1'], ['create', 'anna']]);
    });

    it('asks for another code when someone else has used it', async () => {
      window.FirebaseBridge.joinWithInvite = async () => false;
      window.FirebaseBridge.createVaultMeta = async () => { throw new Error('PERMISSION_DENIED'); };
      window.FirebaseSyncService.setInviteCode('good-code-1');
      await expect(window.FirebaseSyncService._createCloudVaultMeta('anna', { salt: 's' })).rejects.toMatchObject({ code: 'invite-used', message: 'sync.inviteCodeUsed' });
      expect(window.FirebaseSyncService.hasValidInviteCode()).toBe(false);
    });

    it('keeps the code when saving fails for another reason', async () => {
      window.FirebaseBridge.joinWithInvite = async () => true;
      window.FirebaseBridge.createVaultMeta = async () => { throw new Error('offline'); };
      window.FirebaseSyncService.setInviteCode('good-code-1');
      await expect(window.FirebaseSyncService._createCloudVaultMeta('anna', { salt: 's' })).rejects.toMatchObject({ code: 'vault-not-saved' });
      expect(window.FirebaseSyncService.hasValidInviteCode()).toBe(true);
    });

    it.each(['signup', 'guest'])('creates no account without an invite code (%s)', async (mode) => {
      const toastMock = vi.fn();
      globalThis.showToast = toastMock;

      // User somehow triggers submit without invite code on Etienne Firebase
      await act(() => window.submitCloudSyncSetup({ mode, email: 'test@example.com', accountPassword: 'password123', passphrase: 'a-very-long-master-passphrase' }));

      expect(toastMock).toHaveBeenCalledWith('sync.inviteCodeRequired', true);
      expect(document.getElementById('sync-step-invite').style.display).toBe('block');
    });
  });
});
