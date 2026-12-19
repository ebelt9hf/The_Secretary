import { eventBus } from './eventBus';
import { setCloudSyncUiStore } from '../store/appChromeStore';
import { openConfirmDialog, type SystemDialogOptions } from '../store/dialogStore';
import { showToast } from '../store/toastStore';
import type { CloudSyncUiSnapshot } from '../types/secretary';

let activeCleanup: (() => void) | null = null;

function buildCloudSyncFallbackSnapshot(status: Record<string, unknown>): CloudSyncUiSnapshot {
  const raw = status as Partial<CloudSyncUiSnapshot>;
  return {
    engine: raw.engine ?? 'filesystem',
    status: raw.status ?? 'disconnected',
    error: raw.error ?? null,
    folderName: raw.folderName ?? 'Local Notes Folder',
    syncCode: raw.syncCode ?? null,
    notesCount: raw.notesCount ?? 0,
    todosCount: raw.todosCount ?? 0,
    plannerCount: raw.plannerCount ?? 0,
    vaultUnlocked: Boolean(raw.vaultUnlocked),
    passphraseValue: raw.passphraseValue ?? null,
    passphrasePlaceholder: raw.passphrasePlaceholder,
    user: raw.user ?? null,
    username: raw.username,
    activePrefsTab: raw.activePrefsTab,
  };
}

/**
 * Wires React stores and UI coordinators to the domain `eventBus`.
 * Idempotent: calling again tears down the previous subscription set first
 * to prevent duplicate listeners, and returns a cleanup function.
 */
export function initEventBusSubscriptions(): () => void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  const unsubs: Array<() => void> = [];

  unsubs.push(
    eventBus.on('app:toast', (payload) => {
      const isError = payload.type === 'error';
      if (typeof showToast === 'function') {
        showToast(payload.message, isError, payload.duration);
        return;
      }
      if (typeof window !== 'undefined' && typeof window.toast === 'function') {
        window.toast(payload.message, isError);
      }
    }),
  );

  unsubs.push(
    eventBus.on('sync:status', (payload) => {
      if (typeof window !== 'undefined' && typeof window.updateCloudSyncUI === 'function') {
        window.updateCloudSyncUI(payload.status);
        return;
      }
      if (payload.status === null) {
        setCloudSyncUiStore(null);
        return;
      }
      if (payload.status && typeof payload.status === 'object') {
        setCloudSyncUiStore(buildCloudSyncFallbackSnapshot(payload.status as Record<string, unknown>));
      }
    }),
  );

  unsubs.push(
    eventBus.on('notes:changed', () => {
      if (typeof window !== 'undefined') {
        window.renderBoard?.();
      }
    }),
  );

  unsubs.push(
    eventBus.on('planner:changed', () => {
      if (typeof window !== 'undefined') {
        window.renderPlanner?.();
      }
    }),
  );

  unsubs.push(
    eventBus.on('settings:changed', (payload) => {
      if (payload.key === 'language' && typeof window !== 'undefined') {
        window.updateLLMToolbarVisibility?.();
      }
    }),
  );

  unsubs.push(
    eventBus.on('sync:conflict', (payload) => {
      if (typeof window !== 'undefined') {
        window.ConflictResolverController?.onConflictDetected?.(payload.conflict);
      }
    }),
  );

  unsubs.push(
    eventBus.on('planner:open-event-modal', (payload) => {
      if (typeof window === 'undefined') return;
      if (typeof window.openPlanEventModal === 'function') {
        window.openPlanEventModal(payload.prefill ?? payload);
      } else if (
        payload.proposalId &&
        typeof window.openPlanEventModalFromProposal === 'function'
      ) {
        window.openPlanEventModalFromProposal(payload.proposalId);
      }
    }),
  );

  unsubs.push(
    eventBus.on('app:lifecycle', (payload) => {
      if (payload.action !== 'workspace-wiped') return;
      if (typeof document !== 'undefined') {
        const screenMain = document.getElementById('screen-main');
        if (screenMain) {
          screenMain.classList.remove('active');
        }
        const screenConnect = document.getElementById('screen-connect');
        if (screenConnect) {
          screenConnect.style.display = '';
          screenConnect.classList.remove('loading');
        }
      }
      if (typeof window !== 'undefined') {
        window.showLandingStep?.('welcome');
        window.updateCloudSyncUI?.();
      }
    }),
  );

  unsubs.push(
    eventBus.on('app:confirm-request', (payload) => {
      const options: SystemDialogOptions = {
        isDanger: Boolean(payload.danger),
        ...(payload.confirmLabel !== undefined ? { confirmLabel: payload.confirmLabel } : {}),
        ...(payload.cancelLabel !== undefined ? { cancelLabel: payload.cancelLabel } : {}),
      };
      const confirmFn =
        typeof window !== 'undefined' && typeof window.__secretaryDialogBridge?.showConfirm === 'function'
          ? window.__secretaryDialogBridge.showConfirm
          : openConfirmDialog;
      void Promise.resolve(confirmFn(payload.message, options))
        .then((confirmed) => {
          payload.resolve?.(Boolean(confirmed));
        })
        .catch((err) => {
          console.error('[eventBusSubscriptions] Confirm request failed:', err);
          payload.resolve?.(false);
        });
    }),
  );

  let cleaned = false;
  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    for (const unsub of unsubs) {
      unsub();
    }
    if (activeCleanup === cleanup) {
      activeCleanup = null;
    }
  };

  activeCleanup = cleanup;
  return cleanup;
}
