// @ts-nocheck
import { closeElectronWindow, getElectronApi } from '../services/platformGateway';
import { getTopbarMainRowElement } from '../store/appChromeStore';
import {
  hasActiveDialog,
  registerLegacyDialogOverlay,
  unregisterLegacyDialogOverlay,
} from '../store/dialogStore';
import {
  closeAppModal,
  getRegisteredModalElement,
  isAppModalActive,
} from '../store/modalStore';
/**
 * Window close, save-on-exit, and cloud exit confirmation.
 * Replaces legacy `js/app-exit.js`.
 */

// Closing the app: saving, cloud exit dialog, and progress.

// ── App Close Confirmation & Saving Progress ──
if (typeof globalThis._isExiting === 'undefined') globalThis._isExiting = false;
if (typeof globalThis._isClosePromptActive === 'undefined') globalThis._isClosePromptActive = false;

let _cloudExitResolver = null;
let _activeCloseProgressOverlay = null;

export function resolveCloudExitDialog(choice = 'cancel') {
  const modal = getRegisteredModalElement('modal-cloud-exit-confirm');
  if (typeof closeModal === 'function') {
    closeModal('modal-cloud-exit-confirm');
  } else if (modal) {
    modal.style.display = 'none';
    modal.classList.remove('active');
  } else {
    closeAppModal('modal-cloud-exit-confirm');
  }
  if (typeof _cloudExitResolver === 'function') {
    const res = _cloudExitResolver;
    _cloudExitResolver = null;
    res(choice || 'cancel');
  }
}
window.resolveCloudExitDialog = resolveCloudExitDialog;

export function showCloudExitConfirmDialog() {
  return new Promise(resolve => {
    const modal = getRegisteredModalElement('modal-cloud-exit-confirm');
    if (modal && typeof openModal === 'function') {
      _cloudExitResolver = (choice) => {
        _cloudExitResolver = null;
        resolve(choice || 'cancel');
      };
      openModal('modal-cloud-exit-confirm');
    } else {
      const overlay = document.createElement('div');
      overlay.className = 'dialog-overlay';
      const box = document.createElement('div');
      box.className = 'dialog-box';
      const title = document.createElement('h3');
      title.textContent = (typeof t === 'function' ? t('confirm.cloudExitTitle') : null) || 'Close Secretary (Cloud Mode)';
      box.appendChild(title);
      const msg = document.createElement('div');
      msg.className = 'dialog-message';
      msg.textContent = (typeof t === 'function' ? t('confirm.cloudExitSubtitle') : null) || 'Choose how to handle local working copies on this device:';
      box.appendChild(msg);

      const actions = document.createElement('div');
      actions.className = 'dialog-actions';

      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'btn';
      cancelBtn.textContent = (typeof t === 'function' ? t('confirm.closeAppCancel') : null) || 'Cancel';
      cancelBtn.onclick = () => { cleanup(); resolve('cancel'); };
      actions.appendChild(cancelBtn);

      const purgeBtn = document.createElement('button');
      purgeBtn.className = 'btn btn-danger';
      purgeBtn.textContent = (typeof t === 'function' ? t('confirm.cloudExitPurgeBtn') : null) || 'Close & Delete Local Copies';
      purgeBtn.onclick = () => { cleanup(); resolve('close_and_delete'); };
      actions.appendChild(purgeBtn);

      const keepBtn = document.createElement('button');
      keepBtn.className = 'btn btn-save';
      keepBtn.textContent = (typeof t === 'function' ? t('confirm.cloudExitKeepBtn') : null) || 'Close';
      keepBtn.onclick = () => { cleanup(); resolve('close'); };
      actions.appendChild(keepBtn);

      box.appendChild(actions);
      overlay.appendChild(box);
      registerLegacyDialogOverlay(overlay);
      document.body.appendChild(overlay);

      const cleanup = () => {
        document.removeEventListener('keydown', keyHandler);
        unregisterLegacyDialogOverlay(overlay);
        overlay.remove();
      };
      const keyHandler = e => {
        if (e.key === 'Escape') { cleanup(); resolve('cancel'); }
      };
      document.addEventListener('keydown', keyHandler);
      overlay.addEventListener('click', e => {
        if (e.target === overlay) { cleanup(); resolve('cancel'); }
      });
    }
  });
}
window.showCloudExitConfirmDialog = showCloudExitConfirmDialog;

/** Resolves to false if another window could not save and the user wants to keep it. */
export async function closeOtherWindowsToQuit() {
  try {
    return await getElectronApi()?.closeOtherWindowsToQuit?.({
      message: t('confirm.closeUnsavedWindow'),
      quitLabel: t('confirm.closeUnsavedWindowConfirm'),
      stayLabel: t('confirm.closeAppCancel')
    }) !== false;
  } catch (e) {
    console.error('Closing the other windows failed:', e);
    return true; // it must always be possible to quit
  }
}

/** Asks whether to quit although changes cannot be saved. */
export function confirmQuitWithoutSaving() {
  return showConfirmDialog(t('confirm.closeUnsavedWindow'), {
    confirmLabel: t('confirm.closeUnsavedWindowConfirm'),
    cancelLabel: t('confirm.closeAppCancel'),
    isDanger: true
  });
}

/**
 * Resolves to 'saved', to 'lossAccepted' if the user quits although this window cannot save its changes,
 * or to false if they want to keep them.
 */
export async function saveThisWindowToQuit() {
  // A save that hangs must not keep the app from quitting
  const isSaved = await _withStartupTimeout(saveBeforeWindowCloses(), 15000, false).catch((e) => {
    console.warn('Saving before quitting failed:', e);
    return false;
  });
  if (isSaved) return 'saved';
  return (await confirmQuitWithoutSaving()) ? 'lossAccepted' : false;
}

/** Saves the lists again before quitting. Resolves to false if one could not be saved. */
export async function saveListsToQuit() {
  let isSaved = true;
  const saves = [
    () => (typeof saveManifest === 'function' ? saveManifest({ force: true }) : null),
    () => (typeof saveTodosManifest === 'function' ? saveTodosManifest() : null),
    () => (typeof savePlanner === 'function' ? savePlanner() : null),
  ];
  for (const save of saves) {
    try {
      await save();
    } catch (e) {
      console.warn('Saving a list before quitting failed:', e);
      isSaved = false;
    }
  }
  return isSaved;
}

export async function handleMainWindowCloseRequest() {
  if (globalThis._isExiting) return true;
  if (globalThis._isClosePromptActive) {
    const isPromptVisible =
      hasActiveDialog() ||
      Boolean(_activeCloseProgressOverlay) ||
      isAppModalActive('modal-cloud-exit-confirm');
    if (isPromptVisible) return false;
    globalThis._isClosePromptActive = false;
  }

  const isFocusedStandalone = ((typeof _isFocusedMode !== 'undefined' && _isFocusedMode) || document.body.classList.contains('focused-note-mode')) &&
    !(typeof location !== 'undefined' && location.hash && location.hash.includes('tab='));
  const isStandalone = isFocusedStandalone || (!getTopbarMainRowElement() && (
    (window.AppBridge?.isStandaloneChildWindow && window.AppBridge.isStandaloneChildWindow()) ||
    document.body.classList.contains('note-window-standalone') ||
    document.body.classList.contains('secretary-window-standalone') ||
    document.body.classList.contains('chat-window-mode') ||
    document.body.classList.contains('focus-pip-mode') ||
    (typeof location !== 'undefined' && location.pathname && (location.pathname.includes('secretary-window') || location.pathname.includes('note-window')))
  ));

  if (isStandalone) {
    if (getElectronApi()?.closeWindow) {
      closeElectronWindow();
    } else {
      window.close();
    }
    return true;
  }

  const isCloudMode = (window.FirebaseSyncService && window.FirebaseSyncService.state && window.FirebaseSyncService.state.engine === 'firebase') ||
                      (window.StorageAPI && typeof window.StorageAPI.getStorageEngine === 'function' && window.StorageAPI.getStorageEngine() === 'firebase');

  globalThis._isClosePromptActive = true;
  let exitAction = 'close';
  try {
    if (isCloudMode) {
      const cloudDialogFn = typeof window.showCloudExitConfirmDialog === 'function' ? window.showCloudExitConfirmDialog : showCloudExitConfirmDialog;
      exitAction = await cloudDialogFn();
    } else {
      const confirmMessage = (typeof t === 'function' ? t('confirm.closeApp') : null) || 'Are you sure you want to close Secretary? All open windows will be closed.';
      const confirmLabel = (typeof t === 'function' ? t('confirm.closeAppConfirm') : null) || 'Close Secretary';
      const confirmTooltip = (typeof t === 'function' ? t('confirm.closeAppConfirmTooltip') : null) || confirmLabel;
      const cancelLabel = (typeof t === 'function' ? t('confirm.closeAppCancel') : null) || (typeof t === 'function' ? t('editor.cancel') : 'Cancel');
      const cancelTooltip = (typeof t === 'function' ? t('confirm.closeAppCancelTooltip') : null) || cancelLabel;

      const confirmFn = typeof window.showConfirmDialog === 'function' ? window.showConfirmDialog : showConfirmDialog;
      const confirmed = await confirmFn(confirmMessage, {
        confirmLabel,
        confirmTooltip,
        cancelLabel,
        cancelTooltip,
        isDanger: true
      });
      exitAction = confirmed ? 'close' : 'cancel';
    }
  } catch (err) {
    console.error('Error during close confirmation dialog:', err);
    exitAction = 'cancel';
  } finally {
    globalThis._isClosePromptActive = false;
  }

  if (exitAction === 'cancel') {
    return false;
  }

  const purgeLocal = exitAction === 'close_and_delete';
  let isLossAccepted = false;
  let isUnsentLossAccepted = false;
  globalThis._isExiting = true; // ignore further requests to close meanwhile
  try {
    const saveWinFn = typeof window.saveThisWindowToQuit === 'function' ? window.saveThisWindowToQuit : saveThisWindowToQuit;
    const saved = await saveWinFn();
    if (!saved) return false;
    isLossAccepted = saved === 'lossAccepted';
    const closeOthersFn = typeof window.closeOtherWindowsToQuit === 'function' ? window.closeOtherWindowsToQuit : closeOtherWindowsToQuit;
    if (!(await closeOthersFn())) return false;
    if (purgeLocal) {
      if (!(await confirmLosingUnsentChanges())) return false;
      isUnsentLossAccepted = !!(await StorageAPI.hasUnsentEdits?.());
    }
  } finally {
    globalThis._isExiting = false;
  }

  const hasUnsavedOverlay = typeof hasUnsavedNoteOverlayChanges === 'function' && hasUnsavedNoteOverlayChanges();
  const savingInProgress = typeof isSaveInProgress === 'function' && isSaveInProgress();
  const isSyncing = !!(
    window.FirebaseSyncService && (
      (typeof window.FirebaseSyncService.hasPendingCloudWrites === 'function' && window.FirebaseSyncService.hasPendingCloudWrites()) ||
      window.FirebaseSyncService.state?.status === 'syncing' ||
      window.FirebaseSyncService.state?.syncTimer !== null
    )
  );

  if (hasUnsavedOverlay || savingInProgress || purgeLocal || isSyncing) {
    const execFn = typeof window.executeSaveAndExitWithProgressBar === 'function' ? window.executeSaveAndExitWithProgressBar : executeSaveAndExitWithProgressBar;
    return (await execFn({ purgeLocal, isSyncing, isLossAccepted, isUnsentLossAccepted })) !== false;
  } else {
    globalThis._isExiting = true;
    if (getElectronApi()?.closeAppConfirmed) {
      getElectronApi().closeAppConfirmed();
    } else if (window.AppBridge?.windowControls?.closeAppConfirmed) {
      window.AppBridge.windowControls.closeAppConfirmed();
    } else {
      window.close();
    }
  }
  return true;
}
window.handleMainWindowCloseRequest = handleMainWindowCloseRequest;

/** Every step has a time limit. Resolves to false if the user stays because something could not be saved. */
export async function executeSaveAndExitWithProgressBar(options = {}) {
  let isStaying = false;
  globalThis._isExiting = true;
  const isSyncingMode = !!(options.isSyncing || (window.FirebaseSyncService && (
    (typeof window.FirebaseSyncService.hasPendingCloudWrites === 'function' && window.FirebaseSyncService.hasPendingCloudWrites()) ||
    window.FirebaseSyncService.state?.status === 'syncing' ||
    window.FirebaseSyncService.state?.syncTimer !== null
  )));

  const initialMsg = isSyncingMode
    ? ((typeof t === 'function' ? t('sync.statusSyncing') : null) || 'Syncing changes with cloud...')
    : ((typeof t === 'function' ? t('editor.closingAppMessage') : null) || 'Please wait while all changes are saved to disk...');

  const progressFn = typeof window.showAppCloseProgressDialog === 'function' ? window.showAppCloseProgressDialog : showAppCloseProgressDialog;
  let progress = progressFn(initialMsg);
  progress.update(initialMsg, 15);

  try {
    progress.update((typeof t === 'function' ? t('editor.closingSaveStep') : null) || 'Saving notes...', 35);

    if (typeof hasUnsavedNoteOverlayChanges === 'function' && hasUnsavedNoteOverlayChanges()) {
      if (typeof autoSaveNote === 'function') {
        await _withStartupTimeout(autoSaveNote({ silent: true, isFinal: true }), 5000);
      }
    }
    progress.update((typeof t === 'function' ? t('editor.closingSaveStep') : null) || 'Saving notes...', 60);

    if (!(await _withStartupTimeout(saveListsToQuit(), 9000, false)) && !options.isLossAccepted) {
      progress.close();
      isStaying = !(await confirmQuitWithoutSaving());
      if (isStaying) return false;
      progress = progressFn(initialMsg);
    }

    if (typeof finalizeSaves === 'function') {
      await finalizeSaves(progress);
    }

    if (window.FirebaseSyncService) {
      const hasPending = typeof window.FirebaseSyncService.hasPendingCloudWrites === 'function' && window.FirebaseSyncService.hasPendingCloudWrites();
      const inFlightSync = window.FirebaseSyncService.state?.status === 'syncing' || window.FirebaseSyncService.state?.syncTimer !== null;
      if (hasPending || inFlightSync) {
        const isOnline = typeof navigator !== 'undefined' && navigator.onLine !== undefined ? navigator.onLine : true;
        if (isOnline) {
          progress.update((typeof t === 'function' ? t('sync.statusSyncing') : null) || 'Syncing changes with cloud...', 80);
          try {
            if (typeof window.FirebaseSyncService.flushQueue === 'function') {
              // What is not sent in time stays in this device's journal
              await _withStartupTimeout(window.FirebaseSyncService.flushQueue(), 8000);
            }
          } catch (e) {
            console.warn('Failed to flush cloud queue on exit:', e);
          }
          const syncStart = Date.now();
          while (window.FirebaseSyncService.state?.status === 'syncing' && Date.now() - syncStart < 3000) {
            await new Promise(r => setTimeout(r, 100));
          }
        }
      }
    }

    if (options.purgeLocal && !options.isUnsentLossAccepted && window.FirebaseSyncService?.hasPendingCloudWrites?.()) {
      progress.close();
      isStaying = !(await confirmLosingUnsentChanges());
      if (isStaying) return false;
      progress = progressFn(initialMsg);
    }

    if (options.purgeLocal && window.FirebaseSyncService && typeof window.FirebaseSyncService.purgeLocalSessionAndQuit === 'function') {
      progress.update((typeof t === 'function' ? t('confirm.cloudExitPurgeOptionTitle') : null) || 'Deleting local copies...', 95);
      try {
        // Everything was sent above, or the user accepted to lose it.
        await _withStartupTimeout(window.FirebaseSyncService.purgeLocalSessionAndQuit(true), 15000);
      } catch (e) {
        console.warn('Failed to purge local session on exit:', e);
      }
    }

    progress.update((typeof t === 'function' ? t('editor.closingAppFinished') : null) || 'All changes saved!', 100);
    await new Promise(resolve => setTimeout(resolve, 350));
  } catch (err) {
    console.error('Error finalizing saves on close:', err);
  } finally {
    progress.close();
    globalThis._isExiting = false;
    if (isStaying) {
      // Keep the app open
    } else if (getElectronApi()?.closeAppConfirmed) {
      getElectronApi().closeAppConfirmed();
    } else if (window.AppBridge?.windowControls?.closeAppConfirmed) {
      window.AppBridge.windowControls.closeAppConfirmed();
    } else {
      window.close();
    }
  }
  return true;
}

window.addEventListener('beforeunload', (e) => {
  const isFocusedStandalone = ((typeof _isFocusedMode !== 'undefined' && _isFocusedMode) || document.body.classList.contains('focused-note-mode')) &&
    !(typeof location !== 'undefined' && location.hash && location.hash.includes('tab='));
  const isStandalone = isFocusedStandalone || (!getTopbarMainRowElement() && (
    (window.AppBridge?.isStandaloneChildWindow && window.AppBridge.isStandaloneChildWindow()) ||
    document.body.classList.contains('note-window-standalone') ||
    document.body.classList.contains('secretary-window-standalone') ||
    document.body.classList.contains('chat-window-mode') ||
    document.body.classList.contains('focus-pip-mode') ||
    (typeof location !== 'undefined' && location.pathname && (location.pathname.includes('secretary-window') || location.pathname.includes('note-window')))
  ));
  if (isStandalone) {
    const hasUnsavedNote = typeof hasUnsavedNoteOverlayChanges === 'function' && hasUnsavedNoteOverlayChanges();
    if (hasUnsavedNote && typeof autoSaveNote === 'function') {
      autoSaveNote({ silent: true, isFinal: true }).catch(() => {});
    }
    return;
  }

  const hasUnsavedNote = typeof hasUnsavedNoteOverlayChanges === 'function' && hasUnsavedNoteOverlayChanges();
  const isSaving = typeof isSaveInProgress === 'function' && isSaveInProgress();
  const hasCloudPending = window.FirebaseSyncService && (
    (typeof window.FirebaseSyncService.hasPendingCloudWrites === 'function' && window.FirebaseSyncService.hasPendingCloudWrites()) ||
    window.FirebaseSyncService.state?.status === 'syncing' ||
    window.FirebaseSyncService.state?.syncTimer !== null
  );
  if (isSaving || hasUnsavedNote || hasCloudPending) {
    if (globalThis._isExiting) return;
    if (hasUnsavedNote && typeof autoSaveNote === 'function') {
      autoSaveNote({ silent: true, isFinal: true }).catch(() => {});
    }
    e.preventDefault();
    e.returnValue = '';

    // The browser asks, and this page only goes on if the user stays. The desktop app does not ask.
    if (!getElectronApi()) return;
    setTimeout(() => {
      const stillPending = window.FirebaseSyncService && (
        (typeof window.FirebaseSyncService.hasPendingCloudWrites === 'function' && window.FirebaseSyncService.hasPendingCloudWrites()) ||
        window.FirebaseSyncService.state?.status === 'syncing' ||
        window.FirebaseSyncService.state?.syncTimer !== null
      );
      if ((typeof isSaveInProgress === 'function' && isSaveInProgress()) || 
          (typeof hasUnsavedNoteOverlayChanges === 'function' && hasUnsavedNoteOverlayChanges()) ||
          stillPending) {
        executeSaveAndExitWithProgressBar({ isSyncing: !!stillPending });
      }
    }, 150);
  }
});

if (getElectronApi()?.onMainWindowCloseRequest) {
  getElectronApi().onMainWindowCloseRequest(() => {
    handleMainWindowCloseRequest();
  });
}

/** Resolves to false if this window has changes that could not be saved. */
export async function saveBeforeWindowCloses({ sendToCloud = false } = {}) {
  if (hasUnsavedNoteOverlayChanges() && !(await autoSaveNote({ silent: true, isFinal: true }))) return false;
  await StorageAPI.flushPendingSaves();
  if (StorageAPI.getSyncQueue().length > 0) return false;
  const sync = window.FirebaseSyncService;
  if (sendToCloud && sync?.hasPendingCloudWrites?.()) {
    // What is not sent in time stays in this device's journal
    await _withStartupTimeout(sync.flushQueue(), 8000).catch((e) => console.warn('Sending the last changes failed:', e));
  }
  return true;
}

if (getElectronApi()?.onRequestSave) {
  getElectronApi().onRequestSave(async (options) => {
    let isSaved = false;
    try {
      isSaved = await saveBeforeWindowCloses(options);
    } catch (e) {
      console.warn('Saving before the window closes failed:', e);
    }
    getElectronApi()?.notifySaveComplete?.(isSaved);
  });
}

export function showAppCloseProgressDialog(message) {
  if (_activeCloseProgressOverlay && _activeCloseProgressOverlay.parentNode) {
    _activeCloseProgressOverlay.parentNode.removeChild(_activeCloseProgressOverlay);
  }
  _activeCloseProgressOverlay = null;

  const overlay = document.createElement('div');
  overlay.id = 'app-close-progress-overlay';
  overlay.className = 'dialog-overlay planner-progress-overlay';
  overlay.style.zIndex = '100020';

  const box = document.createElement('div');
  box.className = 'dialog-box planner-progress-dialog';

  const title = document.createElement('div');
  title.className = 'planner-progress-title';
  title.textContent = (typeof t === 'function' ? t('editor.closingAppTitle') : null) || 'Saving in progress';

  const body = document.createElement('div');
  body.className = 'planner-progress-message';
  body.textContent = message || ((typeof t === 'function' ? t('editor.closingAppMessage') : null) || 'Please wait while all changes are saved to disk...');

  const spinner = document.createElement('div');
  spinner.className = 'planner-progress-spinner';
  spinner.setAttribute('aria-hidden', 'true');

  const barContainer = document.createElement('div');
  barContainer.className = 'planner-progress-bar-container';
  barContainer.style.width = '100%';
  barContainer.style.height = '6px';
  barContainer.style.background = 'var(--card-border, #e2e8f0)';
  barContainer.style.borderRadius = '3px';
  barContainer.style.overflow = 'hidden';
  barContainer.style.marginTop = '0.5rem';

  const barFill = document.createElement('div');
  barFill.className = 'planner-progress-bar-fill';
  barFill.style.width = '0%';
  barFill.style.height = '100%';
  barFill.style.background = 'var(--accent, #4f46e5)';
  barFill.style.borderRadius = '3px';
  barFill.style.transition = 'width 0.25s ease';

  barContainer.appendChild(barFill);

  box.appendChild(spinner);
  box.appendChild(title);
  box.appendChild(body);
  box.appendChild(barContainer);
  overlay.appendChild(box);
  _activeCloseProgressOverlay = overlay;
  document.body.appendChild(overlay);

  let isClosed = false;
  const watchdogTimer = setTimeout(() => {
    if (!isClosed) {
      console.warn('[showAppCloseProgressDialog] Watchdog timer fired: auto-dismissing app close progress');
      controller.close();
    }
  }, 10000);

  const controller = Object.assign(
    () => controller.close(),
    {
      update(nextMessage, percentage) {
        if (body) body.textContent = nextMessage || body.textContent;
        if (barFill && percentage !== undefined) {
          barFill.style.width = percentage + '%';
          if (typeof percentage === 'number' && typeof window !== 'undefined' && window.AppBridge?.setProgressBar) {
            try { window.AppBridge.setProgressBar(Math.min(1, Math.max(0, percentage / 100))); } catch (e) {}
          }
        }
      },
      close() {
        if (isClosed) return;
        isClosed = true;
        clearTimeout(watchdogTimer);
        if (typeof window !== 'undefined' && window.AppBridge?.setProgressBar) {
          try { window.AppBridge.setProgressBar(-1); } catch (e) {}
        }
        if (_activeCloseProgressOverlay === overlay) _activeCloseProgressOverlay = null;
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }
    }
  );

  return controller;
}


export function installAppExitModule(): void {
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  const exportsObj: Record<string, unknown> = {
    resolveCloudExitDialog,
    showCloudExitConfirmDialog,
    closeOtherWindowsToQuit,
    confirmQuitWithoutSaving,
    saveThisWindowToQuit,
    saveListsToQuit,
    handleMainWindowCloseRequest,
    executeSaveAndExitWithProgressBar,
    saveBeforeWindowCloses,
    showAppCloseProgressDialog
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== "undefined") {
      g[k] = v;
      if (typeof globalThis !== "undefined") {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
