import { describe, it, expect, beforeEach, beforeAll, afterEach, vi } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { mountCloudDialogsForTest } from '../helpers/mount-cloud-dialogs.tsx';

describe('Firebase Multi-Step Progressive Setup & Diagnostic UI', () => {
  let mockBridge;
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

    document.body.innerHTML = '';
    unmountDialogs = mountCloudDialogsForTest();

    mockBridge = {
      app: {},
      auth: {},
      currentUser: null,
      init: vi.fn().mockReturnValue(true),
      ensureAuth: vi.fn().mockResolvedValue({ uid: 'user-uid-123', email: 'test@example.com', isAnonymous: false }),
      signInWithEmail: vi.fn().mockResolvedValue({ uid: 'user-uid-123', email: 'test@example.com', isAnonymous: false }),
      signUpWithEmail: vi.fn().mockResolvedValue({ uid: 'new-user-456', email: 'new@example.com', isAnonymous: false }),
      signOut: vi.fn().mockResolvedValue()
    };
    window.FirebaseSyncService._bridge = mockBridge;
    window.FirebaseSyncService?.clearCustomFirebaseConfig?.();
  });

  afterEach(() => {
    unmountDialogs();
    window.FirebaseSyncService?.clearCustomFirebaseConfig?.();
    window.FirebaseSyncService?.clearInviteCode?.();
    vi.restoreAllMocks();
  });

  describe('Step Transitions & View Rendering', () => {
    it('switches to config step (Step 1) and shows only config view', () => {
      act(() => window.setCloudSyncStep('config'));

      expect(document.getElementById('sync-step-config').style.display).toBe('block');
      expect(document.getElementById('sync-step-intent').style.display).toBe('none');
      expect(document.getElementById('sync-step-auth').style.display).toBe('none');
      expect(document.getElementById('btn-sync-step-back').style.display).toBe('none');
      expect(document.getElementById('sync-active-backend-bar').style.display).toBe('none');
      expect(document.getElementById('sync-setup-modal-title').dataset.i18n).toBe('sync.configStepTitle');
      expect(document.getElementById('sync-setup-modal-desc').dataset.i18n).toBe('sync.configStepDesc');
    });

    it('switches to intent step (Step 2) with backend bar visible', () => {
      act(() => window.setCloudSyncStep('intent'));

      expect(document.getElementById('sync-step-config').style.display).toBe('none');
      expect(document.getElementById('sync-step-intent').style.display).toBe('block');
      expect(document.getElementById('sync-step-auth').style.display).toBe('none');
      expect(document.getElementById('sync-active-backend-bar').style.display).toBe('flex');
      expect(document.getElementById('sync-setup-modal-title').dataset.i18n).toBe('sync.intentStepTitle');
      expect(document.getElementById('sync-setup-modal-desc').dataset.i18n).toBe('sync.intentStepDesc');
    });

    it('switches to connect existing account (Step 3A) with signin/link tabs', () => {
      act(() => window.setCloudSyncStep('connect'));

      expect(document.getElementById('sync-step-config').style.display).toBe('none');
      expect(document.getElementById('sync-step-intent').style.display).toBe('none');
      expect(document.getElementById('sync-step-auth').style.display).toBe('block');
      expect(document.getElementById('btn-sync-step-back').style.display).toBe('inline-flex');

      // Method tabs
      expect(document.getElementById('tab-sync-signin').style.display).toBe('inline-block');
      expect(document.getElementById('tab-sync-link').style.display).toBe('inline-block');
      expect(document.getElementById('tab-sync-signup').style.display).toBe('none');
      expect(document.getElementById('tab-sync-guest').style.display).toBe('none');

      // Cards
      expect(document.getElementById('sync-crack-time-display').style.display).toBe('none');
      expect(document.getElementById('sync-passphrase-unrecoverable-card').style.display).toBe('none');
      expect(document.getElementById('sync-setup-pass-clarity-card').style.display).toBe('block');

      expect(document.getElementById('sync-setup-modal-title').dataset.i18n).toBe('sync.connectStepTitle');
      expect(document.getElementById('sync-setup-modal-desc').dataset.i18n).toBe('sync.connectStepDesc');
    });

    it('switches to create new account (Step 3B) with signup/guest tabs and crack-time display', () => {
      act(() => window.setCloudSyncStep('create'));

      expect(document.getElementById('sync-step-config').style.display).toBe('none');
      expect(document.getElementById('sync-step-intent').style.display).toBe('none');
      expect(document.getElementById('sync-step-auth').style.display).toBe('block');
      expect(document.getElementById('btn-sync-step-back').style.display).toBe('inline-flex');

      // Method tabs
      expect(document.getElementById('tab-sync-signin').style.display).toBe('none');
      expect(document.getElementById('tab-sync-link').style.display).toBe('none');
      expect(document.getElementById('tab-sync-signup').style.display).toBe('inline-block');
      expect(document.getElementById('tab-sync-guest').style.display).toBe('inline-block');

      // Cards
      expect(document.getElementById('sync-crack-time-display').style.display).toBe('flex');
      expect(document.getElementById('sync-passphrase-unrecoverable-card').style.display).toBe('block');
      expect(document.getElementById('sync-setup-pass-clarity-card').style.display).toBe('none');

      expect(document.getElementById('sync-setup-modal-title').dataset.i18n).toBe('sync.createStepTitle');
      expect(document.getElementById('sync-setup-modal-desc').dataset.i18n).toBe('sync.createStepDesc');
    });
  });

  describe('Back Navigation', () => {
    it('navigates from connect step back to intent step', () => {
      act(() => window.setCloudSyncStep('connect'));
      expect(document.getElementById('sync-step-auth').style.display).toBe('block');

      act(() => window.navigateCloudSyncStepBack());
      expect(document.getElementById('sync-step-intent').style.display).toBe('block');
      expect(document.getElementById('sync-step-auth').style.display).toBe('none');
    });

    it('navigates from create step back to intent step', () => {
      act(() => window.setCloudSyncStep('create'));
      expect(document.getElementById('sync-step-auth').style.display).toBe('block');

      act(() => window.navigateCloudSyncStepBack());
      expect(document.getElementById('sync-step-intent').style.display).toBe('block');
      expect(document.getElementById('sync-step-auth').style.display).toBe('none');
    });

    it('navigates from intent step back to config if user came from config', () => {
      act(() => window.setCloudSyncStep('config'));
      act(() => window.setCloudSyncStep('intent'));

      act(() => window.navigateCloudSyncStepBack());
      expect(document.getElementById('sync-step-config').style.display).toBe('block');
      expect(document.getElementById('sync-step-intent').style.display).toBe('none');
    });
  });

  describe('In-Modal Diagnostic Error Alert Box', () => {
    it('shows passphrase decryption error diagnostic alert with zero-knowledge warning', () => {
      act(() => window.showCloudSyncDiagnosticError('passphrase'));

      const alertEl = document.getElementById('sync-connect-error-alert');
      const titleEl = document.getElementById('sync-connect-error-title');
      const descEl = document.getElementById('sync-connect-error-desc');

      expect(alertEl.style.display).toBe('block');
      expect(titleEl.textContent).toBe('sync.errorPassphraseTitle');
      expect(descEl.textContent).toBe('sync.errorPassphraseDesc');
    });

    it('shows authentication failure diagnostic alert with detail', () => {
      act(() => window.showCloudSyncDiagnosticError('auth', 'Firebase: Error (auth/invalid-credential).'));

      const alertEl = document.getElementById('sync-connect-error-alert');
      const titleEl = document.getElementById('sync-connect-error-title');
      const recoveryEl = document.getElementById('sync-connect-error-recovery');

      expect(alertEl.style.display).toBe('block');
      expect(titleEl.textContent).toBe('sync.errorAuthTitle');
      expect(recoveryEl.textContent).toBe('Firebase: Error (auth/invalid-credential).');
    });

    it('shows sync code not found diagnostic alert', () => {
      act(() => window.showCloudSyncDiagnosticError('syncCode'));

      const alertEl = document.getElementById('sync-connect-error-alert');
      const titleEl = document.getElementById('sync-connect-error-title');

      expect(alertEl.style.display).toBe('block');
      expect(titleEl.textContent).toBe('sync.errorSyncCodeTitle');
    });

    it('clears diagnostic error alert cleanly', () => {
      act(() => window.showCloudSyncDiagnosticError('network'));
      expect(document.getElementById('sync-connect-error-alert').style.display).toBe('block');

      act(() => window.clearCloudSyncDiagnosticError());
      expect(document.getElementById('sync-connect-error-alert').style.display).toBe('none');
    });

    it('clears diagnostic alert when switching steps or tabs', () => {
      act(() => window.showCloudSyncDiagnosticError('auth'));
      expect(document.getElementById('sync-connect-error-alert').style.display).toBe('block');

      act(() => window.setCloudSyncStep('connect'));
      expect(document.getElementById('sync-connect-error-alert').style.display).toBe('none');
    });
  });

  describe('Passphrase Crack-Time Calculation', () => {
    const typePassphrase = (value) => fireEvent.change(document.getElementById('sync-setup-passphrase'), { target: { value } });

    it('rates passphrases under 10 characters as too short', () => {
      typePassphrase('short');
      const valEl = document.getElementById('sync-crack-time-value');
      expect(valEl.textContent).toBe('sync.crackTimeTooShort');
      expect(valEl.style.color).toBe('#ef4444');
    });

    it('rates passphrases between 10 and 24 characters as supercomputer-resistant (>10,000,000 years)', () => {
      typePassphrase('secret-passphrase-12');
      const valEl = document.getElementById('sync-crack-time-value');
      expect(valEl.textContent).toBe('sync.crackTimeMillionsYears');
      expect(valEl.style.color).toBe('#3b82f6');
    });

    it('rates passphrases 25 characters or more as trillions of years (unbreakable)', () => {
      typePassphrase('correct-horse-battery-staple-galaxy-orbit');
      const valEl = document.getElementById('sync-crack-time-value');
      expect(valEl.textContent).toBe('sync.crackTimeTrillionsYears');
      expect(valEl.style.color).toBe('#10b981');
    });

    it('updates crack-time calculation dynamically on input event', () => {
      typePassphrase('short');
      typePassphrase('mountain-river-forest-sun-ocean-sky');
      const valEl = document.getElementById('sync-crack-time-value');
      expect(valEl.textContent).toBe('sync.crackTimeTrillionsYears');
    });
  });

  describe('AI Setup Prompt and Security Rules', () => {
    it('copies Firebase Gemini prompt to clipboard', async () => {
      let copiedText = '';
      const mockClipboard = {
        writeText: vi.fn().mockImplementation((text) => {
          copiedText = text;
          return Promise.resolve();
        })
      };
      Object.defineProperty(navigator, 'clipboard', { value: mockClipboard, configurable: true, writable: true });

      window.copyFirebaseGeminiPrompt();
      expect(mockClipboard.writeText).toHaveBeenCalled();
      expect(copiedText).toContain('Secretary');
      expect(copiedText).toContain('Realtime Database');
      expect(copiedText).toContain('firebaseConfig');
    });

    it('copies Firebase Realtime Database security rules to clipboard', async () => {
      let copiedText = '';
      const mockClipboard = {
        writeText: vi.fn().mockImplementation((text) => {
          copiedText = text;
          return Promise.resolve();
        })
      };
      Object.defineProperty(navigator, 'clipboard', { value: mockClipboard, configurable: true, writable: true });

      window.copyFirebaseSecurityRules();
      expect(mockClipboard.writeText).toHaveBeenCalled();
      const parsed = JSON.parse(copiedText);
      expect(parsed.rules.users['$uid']['.read']).toBe('$uid === auth.uid');
      expect(parsed.rules.users['$uid']['.write']).toBe('$uid === auth.uid');
    });
  });

  describe('Custom Firebase Configuration Flow', () => {
    it('applies valid custom JSON and advances to intent step', () => {
      const textarea = document.getElementById('sync-custom-firebase-json');
      const value = JSON.stringify({
        apiKey: 'AIzaSyTestApiKey12345',
        projectId: 'my-custom-vault-app',
        databaseURL: 'https://my-custom-vault-app.firebaseio.com'
      });
      fireEvent.change(textarea, { target: { value } });
      fireEvent.click(document.getElementById('btn-save-custom-firebase-step'));

      const customCfg = window.FirebaseSyncService.getCustomFirebaseConfig();
      expect(customCfg).toBeTruthy();
      expect(customCfg.projectId).toBe('my-custom-vault-app');

      // Advanced to intent step
      expect(document.getElementById('sync-step-intent').style.display).toBe('block');
      expect(document.getElementById('sync-step-config').style.display).toBe('none');
    });

    it('allows opening config step from intent via openCustomFirebaseConfigFromIntent', () => {
      act(() => window.setCloudSyncStep('intent'));
      act(() => window.openCustomFirebaseConfigFromIntent());

      expect(document.getElementById('sync-step-config').style.display).toBe('block');
      expect(document.getElementById('sync-step-intent').style.display).toBe('none');
    });
  });

  describe('Landing Page Openers', () => {
    it('openManagedFirebaseSetupFromLanding routes to invite step when no invite code exists', () => {
      window.FirebaseSyncService.clearInviteCode();
      act(() => window.openManagedFirebaseSetupFromLanding());

      expect(document.getElementById('sync-step-invite').style.display).toBe('block');
      expect(document.getElementById('sync-step-intent').style.display).toBe('none');
      expect(document.getElementById('sync-step-config').style.display).toBe('none');
    });

    it('openManagedFirebaseSetupFromLanding opens modal directly to intent step when valid invite code exists', () => {
      window.FirebaseSyncService.setInviteCode('ETIENNE-BETA');
      act(() => window.openManagedFirebaseSetupFromLanding());

      expect(document.getElementById('sync-step-intent').style.display).toBe('block');
      expect(document.getElementById('sync-step-invite').style.display).toBe('none');
      expect(document.getElementById('sync-step-config').style.display).toBe('none');
    });

    it('openCustomFirebaseSetupFromLanding opens config step when no custom config exists', () => {
      window.FirebaseSyncService.clearCustomFirebaseConfig();
      act(() => window.openCustomFirebaseSetupFromLanding());

      expect(document.getElementById('sync-step-config').style.display).toBe('block');
      expect(document.getElementById('sync-step-intent').style.display).toBe('none');
    });
  });
});
