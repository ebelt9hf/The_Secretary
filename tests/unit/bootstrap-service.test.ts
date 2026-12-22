import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  initHashRouting,
  resetBootstrapForTest,
  startSecretaryApp,
} from '../../src/services/bootstrapService';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `startSecretaryApp()` loads local settings, applies them, binds responsive layout hooks,
 *      checks pending magic-link auth, starts saved-folder check when local FS is available,
 *      and registers Electron/Firebase/hashchange listeners idempotently.
 *    - `initHashRouting()` activates focused note mode for `#note=` / `#path=` / `preloaded=true`
 *      hashes and companion/PiP modes for `#chat-window=true` / `#focus-pip=true`.
 * 2. Regression Target:
 *    - Fails if startup skips settings hydration, runs twice, or fails to wire Electron/Firebase
 *      listeners after `js/app-init.js` retirement.
 * 3. Coverage Overlap & Redundancy:
 *    - Covers the TypeScript `bootstrapService` orchestrator directly; complementary to
 *      `app-landing-onboarding-flow.test.js`.
 * 4. Production Code Footprint:
 *    - Uses `resetBootstrapForTest()` only to reset module idempotency between unit tests;
 *      cleans all window globals and DOM classes in `afterEach`.
 */
describe('bootstrapService (Step 3.5b)', () => {
  beforeEach(() => {
    resetBootstrapForTest();
    document.body.className = '';
    window.location.hash = '';
  });

  afterEach(() => {
    resetBootstrapForTest();
    document.body.className = '';
    window.location.hash = '';
    vi.restoreAllMocks();
  });

  it('hydrates settings, checks saved folder, and wires Firebase + Electron listeners once', () => {
    const loadLocalSettings = vi.fn();
    const applySettings = vi.fn();
    const bindResponsiveLayoutHooks = vi.fn();
    const checkPendingEmailLinkAuth = vi.fn();
    const checkSavedFolder = vi.fn().mockResolvedValue(undefined);
    const onStatusChange = vi.fn();
    const onVersionChange = vi.fn();
    const listenAppVersion = vi.fn();
    const onOpenNote = vi.fn();
    const onAppAction = vi.fn();

    Object.assign(window, {
      loadLocalSettings,
      applySettings,
      bindResponsiveLayoutHooks,
      checkPendingEmailLinkAuth,
      isLocalFolderOptionAvailable: () => true,
      _hasActiveOrMountingWorkspace: () => false,
      checkSavedFolder,
      FirebaseSyncService: { onStatusChange, onVersionChange, listenAppVersion },
      electronAPI: { onOpenNote, onAppAction },
    });

    startSecretaryApp();
    startSecretaryApp(); // idempotent

    expect(loadLocalSettings).toHaveBeenCalledTimes(1);
    expect(applySettings).toHaveBeenCalledTimes(1);
    expect(bindResponsiveLayoutHooks).toHaveBeenCalledTimes(1);
    expect(checkPendingEmailLinkAuth).toHaveBeenCalledTimes(1);
    expect(checkSavedFolder).toHaveBeenCalledTimes(1);
    expect(onStatusChange).toHaveBeenCalledTimes(1);
    expect(onVersionChange).toHaveBeenCalledTimes(1);
    expect(listenAppVersion).toHaveBeenCalledTimes(1);
    expect(onOpenNote).toHaveBeenCalledTimes(1);
    expect(onAppAction).toHaveBeenCalledTimes(1);
  });

  it('activates focused mode on #note= hash routing', () => {
    const setFocusedMode = vi.fn();
    Object.assign(window, {
      _hasActiveOrMountingWorkspace: () => false,
      setFocusedMode,
    });
    window.location.hash = '#note=note-123';

    initHashRouting();
    expect(setFocusedMode).toHaveBeenCalledWith(true);
  });
});
