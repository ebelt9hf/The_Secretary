import { describe, it, expect, afterEach, beforeEach, beforeAll, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { registerTopbarMainRowElement, resetAppChromeStore } from '../../src/store/appChromeStore';
import { registerModalElement, resetModalStore } from '../../src/store/modalStore';

describe('App Close Dialog & Sync Progress Engine (app-exit.js)', () => {
  beforeAll(() => {
    globalThis.window = globalThis.window || {};
    globalThis.t = (key) => key;
    globalThis.getNoteById = vi.fn().mockReturnValue(null);
    globalThis.openNoteOverlay = vi.fn();

    loadScriptsIntoGlobal([
      'js/translations.js',
      'js/app-i18n.js',
      'js/app-utils.js',
      'js/app-state.js',
      'js/app-platform.js',
      'js/app-init.js'
    ]);
  });

  beforeEach(() => {
    document.body.className = '';
    document.body.innerHTML = `
      <div id="screen-main">
        <div class="topbar-row topbar-main-row" id="topbar-main-row">
          <button id="tab-planner">Planner</button>
          <button id="tab-notes">Notes</button>
        </div>
      </div>
      <div id="modal-cloud-exit-confirm" class="modal-overlay" style="display:none;"></div>
    `;
    window.location.hash = '#tab=notes&note=note-test-123';
    window._isExiting = false;
    window._isClosePromptActive = false;
    globalThis.hasUnsavedNoteOverlayChanges = () => false;
    globalThis.autoSaveNote = vi.fn().mockResolvedValue(true);
    globalThis.StorageAPI = { flushPendingSaves: vi.fn(), getSyncQueue: () => [] };
    registerTopbarMainRowElement(document.getElementById('topbar-main-row'));
    registerModalElement('modal-cloud-exit-confirm', document.getElementById('modal-cloud-exit-confirm'));
  });

  afterEach(() => {
    resetAppChromeStore();
    resetModalStore();
  });

  it('opens confirmation dialog on main window even when location.hash contains note=id', async () => {
    const showConfirmSpy = vi.fn().mockResolvedValue(false);
    window.showConfirmDialog = showConfirmSpy;

    // Simulate storage engine as filesystem
    window.FirebaseSyncService = {
      state: { engine: 'filesystem', status: 'synced', pendingQueue: new Map() },
      hasPendingCloudWrites: () => false
    };

    const result = await window.handleMainWindowCloseRequest();

    // Confirm dialog should be shown, not skipped as standalone
    expect(showConfirmSpy).toHaveBeenCalled();
    expect(result).toBe(false); // user clicked cancel
  });

  it('opens progress bar dialog when syncing is in progress upon confirmed exit', async () => {
    window.showConfirmDialog = vi.fn().mockResolvedValue(true);

    const flushQueueSpy = vi.fn().mockImplementation(async () => {
      window.FirebaseSyncService.state.status = 'synced';
      return true;
    });
    window.FirebaseSyncService = {
      state: { engine: 'filesystem', status: 'syncing', pendingQueue: new Map([['note-1', {}]]) },
      hasPendingCloudWrites: () => true,
      flushQueue: flushQueueSpy
    };

    let progressBarOpened = false;
    const origShowProgress = window.showAppCloseProgressDialog;
    window.showAppCloseProgressDialog = vi.fn((msg) => {
      progressBarOpened = true;
      return {
        update: vi.fn(),
        close: vi.fn()
      };
    });

    window.electronAPI = {
      closeAppConfirmed: vi.fn()
    };

    await window.handleMainWindowCloseRequest();

    expect(window.showAppCloseProgressDialog).toHaveBeenCalled();
    expect(flushQueueSpy).toHaveBeenCalled();
    expect(window.electronAPI.closeAppConfirmed).toHaveBeenCalled();
  });

  it('opens cloud exit modal in cloud mode and resolves cleanly when cancelled', async () => {
    window.openModal = vi.fn();
    window.closeModal = vi.fn();

    window.FirebaseSyncService = {
      state: { engine: 'firebase', status: 'synced', pendingQueue: new Map() },
      hasPendingCloudWrites: () => false
    };

    const closePromise = window.handleMainWindowCloseRequest();

    expect(window.openModal).toHaveBeenCalledWith('modal-cloud-exit-confirm');

    // Simulate clicking cancel
    window.resolveCloudExitDialog('cancel');

    const result = await closePromise;
    expect(result).toBe(false);

    // Verify subsequent close request can run immediately (not blocked by _isClosePromptActive)
    const secondClosePromise = window.handleMainWindowCloseRequest();
    expect(window.openModal).toHaveBeenCalledTimes(2);
    window.resolveCloudExitDialog('cancel');
    await secondClosePromise;
  });

  describe('with windows that cannot save', () => {
    const requestClose = async (closeOtherWindowsToQuit) => {
      window.showConfirmDialog = vi.fn().mockResolvedValue(true);
      window.FirebaseSyncService = undefined;
      window.electronAPI = { closeAppConfirmed: vi.fn(), closeOtherWindowsToQuit };
      const isClosing = await window.handleMainWindowCloseRequest();
      return { isClosing, hasQuit: window.electronAPI.closeAppConfirmed.mock.calls.length > 0 };
    };

    it('stays open if the user wants to keep them, and can be closed later', async () => {
      const ask = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
      expect(await requestClose(ask)).toEqual({ isClosing: false, hasQuit: false });
      expect(ask.mock.calls[0][0].message).toBe(globalThis.t('confirm.closeUnsavedWindow'));
      expect(await requestClose(ask)).toEqual({ isClosing: true, hasQuit: true });
    });
  });

  describe('with lists that cannot be saved while the progress shows', () => {
    const hasQuit = () => window.electronAPI.closeAppConfirmed.mock.calls.length > 0;

    beforeEach(() => {
      vi.useFakeTimers();
      globalThis.saveManifest = () => new Promise(() => {});
      window.electronAPI = { closeAppConfirmed: vi.fn(), closeOtherWindowsToQuit: async () => true };
      window.showAppCloseProgressDialog = () => ({ update: vi.fn(), close: vi.fn() });
      window.FirebaseSyncService = {
        state: { engine: 'filesystem', status: 'synced', syncTimer: 1 },
        hasPendingCloudWrites: () => true,
        flushQueue: () => new Promise(() => {}),
      };
    });

    afterEach(() => {
      vi.useRealTimers();
      delete globalThis.saveManifest;
    });

    it.each([[true, true], [false, false]])('asks whether to quit anyway (%s)', async (answer, quits) => {
      window.showConfirmDialog = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(answer);
      const closing = window.handleMainWindowCloseRequest();
      await vi.advanceTimersByTimeAsync(60000);
      expect(await closing).toBe(quits);
      expect(window.showConfirmDialog).toHaveBeenLastCalledWith(globalThis.t('confirm.closeUnsavedWindow'), expect.anything());
      expect(window.showConfirmDialog).toHaveBeenCalledTimes(2);
      expect(hasQuit()).toBe(quits);
    });
  });

  it('does not close the browser tab after the user chose to stay', async () => {
    vi.useFakeTimers();
    try {
      delete window.electronAPI;
      window.close = vi.fn();
      window.showAppCloseProgressDialog = vi.fn();
      window.FirebaseSyncService = { state: { status: 'syncing', syncTimer: 1 }, hasPendingCloudWrites: () => true };
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      await vi.advanceTimersByTimeAsync(5000);
      expect(window.showAppCloseProgressDialog).not.toHaveBeenCalled();
      expect(window.close).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  describe('with a note in this window that cannot be saved', () => {
    let closeOtherWindowsToQuit;
    let purge;

    beforeEach(() => {
      globalThis.hasUnsavedNoteOverlayChanges = () => true;
      autoSaveNote.mockResolvedValue(false);
      closeOtherWindowsToQuit = vi.fn().mockResolvedValue(true);
      purge = vi.fn();
      window.electronAPI = { closeAppConfirmed: vi.fn(), closeOtherWindowsToQuit };
      window.showAppCloseProgressDialog = () => ({ update: vi.fn(), close: vi.fn() });
    });
    const hasQuit = () => window.electronAPI.closeAppConfirmed.mock.calls.length > 0;
    const useCloud = (choice) => {
      window.FirebaseSyncService = { state: { engine: 'firebase', syncTimer: null }, hasPendingCloudWrites: () => false, purgeLocalSessionAndQuit: purge };
      window.showCloudExitConfirmDialog = vi.fn().mockResolvedValue(choice);
    };

    it('stays open, with the other windows, if the user wants to keep the note', async () => {
      window.FirebaseSyncService = undefined;
      window.showConfirmDialog = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
      expect(await window.handleMainWindowCloseRequest()).toBe(false);
      expect(window.showConfirmDialog).toHaveBeenLastCalledWith(globalThis.t('confirm.closeUnsavedWindow'), expect.anything());
      expect(closeOtherWindowsToQuit).not.toHaveBeenCalled();
      expect(hasQuit()).toBe(false);
    });

    it('deletes nothing if the user wants to keep the note instead of closing and deleting local copies', async () => {
      useCloud('close_and_delete');
      window.showConfirmDialog = vi.fn().mockResolvedValue(false);
      expect(await window.handleMainWindowCloseRequest()).toBe(false);
      expect(closeOtherWindowsToQuit).not.toHaveBeenCalled();
      expect(purge).not.toHaveBeenCalled();
      expect(hasQuit()).toBe(false);
    });

    it('quits if the user wants to', async () => {
      useCloud('close');
      window.showConfirmDialog = vi.fn().mockResolvedValue(true);
      await window.handleMainWindowCloseRequest();
      expect(window.showConfirmDialog).toHaveBeenCalledWith(globalThis.t('confirm.closeUnsavedWindow'), expect.anything());
      expect(hasQuit()).toBe(true);
    });

    it('can still quit when the save hangs', async () => {
      vi.useFakeTimers();
      try {
        window.FirebaseSyncService = undefined;
        autoSaveNote.mockReturnValue(new Promise(() => {}));
        window.showConfirmDialog = vi.fn().mockResolvedValue(true);
        const closing = window.handleMainWindowCloseRequest();
        await vi.advanceTimersByTimeAsync(60000);
        await closing;
        expect(window.showConfirmDialog).toHaveBeenLastCalledWith(globalThis.t('confirm.closeUnsavedWindow'), expect.anything());
        expect(hasQuit()).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
