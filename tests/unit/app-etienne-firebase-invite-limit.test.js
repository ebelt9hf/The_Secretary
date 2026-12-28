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

    document.body.innerHTML = '';
    unmountDialogs = mountCloudDialogsForTest();
  });

  afterEach(() => {
    unmountDialogs();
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

    it('validates known official invite codes regardless of case or whitespace', () => {
      expect(window.FirebaseSyncService.validateInviteCode('ETIENNE-BETA')).toBe(true);
      expect(window.FirebaseSyncService.validateInviteCode('  etienne-beta  ')).toBe(true);
      expect(window.FirebaseSyncService.validateInviteCode('SECRETARY-2026')).toBe(true);
      expect(window.FirebaseSyncService.validateInviteCode('etienne-vip')).toBe(true);
      expect(window.FirebaseSyncService.validateInviteCode('SEC-INV-PRO99')).toBe(true);
      expect(window.FirebaseSyncService.validateInviteCode('ETN-VIP-2026')).toBe(true);
    });

    it('rejects invalid or empty invite codes', () => {
      expect(window.FirebaseSyncService.validateInviteCode('')).toBe(false);
      expect(window.FirebaseSyncService.validateInviteCode('random-invalid-code')).toBe(false);
      expect(window.FirebaseSyncService.validateInviteCode('12345')).toBe(false);
      expect(window.FirebaseSyncService.validateInviteCode(null)).toBe(false);
    });

    it('sets and retrieves valid invite code in localStorage and settings', () => {
      const success = window.FirebaseSyncService.setInviteCode('ETIENNE-BETA');
      expect(success).toBe(true);
      expect(window.FirebaseSyncService.getInviteCode()).toBe('ETIENNE-BETA');
      expect(window.FirebaseSyncService.hasValidInviteCode()).toBe(true);
      expect(localStorage.getItem('secretary_etienne_invite_code')).toBe('ETIENNE-BETA');
      expect(globalThis.settings.etienneInviteCode).toBe('ETIENNE-BETA');
    });

    it('clears stored invite code', () => {
      window.FirebaseSyncService.setInviteCode('ETIENNE-BETA');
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
      window.FirebaseSyncService.setInviteCode('ETIENNE-BETA');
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
    it('openManagedFirebaseSetupFromLanding routes to invite step when no invite code is present', () => {
      act(() => window.openManagedFirebaseSetupFromLanding());
      expect(document.getElementById('sync-step-invite').style.display).toBe('block');
      expect(document.getElementById('sync-step-intent').style.display).toBe('none');
    });

    it('openManagedFirebaseSetupFromLanding routes to intent step when valid invite code is present', () => {
      window.FirebaseSyncService.setInviteCode('ETIENNE-BETA');
      act(() => window.openManagedFirebaseSetupFromLanding());
      expect(document.getElementById('sync-step-intent').style.display).toBe('block');
      expect(document.getElementById('sync-step-invite').style.display).toBe('none');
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

    it('verifyAndApplyInviteCodeUI unlocks vault and transitions to intent step for valid code', async () => {
      act(() => window.setCloudSyncStep('invite'));
      const input = document.getElementById('sync-invite-code-input');
      fireEvent.change(input, { target: { value: 'ETIENNE-BETA' } });
      const toastMock = vi.fn();
      globalThis.showToast = toastMock;

      await act(async () => fireEvent.click(document.getElementById('btn-submit-invite-code')));

      expect(window.FirebaseSyncService.hasValidInviteCode()).toBe(true);
      expect(toastMock).toHaveBeenCalledWith('sync.inviteCodeAccepted');
      expect(document.getElementById('sync-step-intent').style.display).toBe('block');
      expect(document.getElementById('sync-step-invite').style.display).toBe('none');
    });

    it('submitCloudSyncSetup prevents authentication and redirects to invite step if code missing on Etienne Firebase', async () => {
      const toastMock = vi.fn();
      globalThis.showToast = toastMock;

      // User somehow triggers submit without invite code on Etienne Firebase
      await act(() => window.submitCloudSyncSetup({ mode: 'signin', email: 'test@example.com', accountPassword: 'password123', passphrase: 'a-very-long-master-passphrase' }));

      expect(toastMock).toHaveBeenCalledWith('sync.inviteCodeRequired', true);
      expect(document.getElementById('sync-step-invite').style.display).toBe('block');
    });
  });
});
