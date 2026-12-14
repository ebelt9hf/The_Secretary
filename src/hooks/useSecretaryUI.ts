import { useMemo } from 'react';
import { closeAppModal, openAppModal } from '../store/modalStore';
import { setActiveTabStore } from '../store/navigationStore';
import { showToast, showToastAction } from '../store/toastStore';

export interface SecretaryUIActions {
  openModal: (id: string) => void;
  closeModal: (id: string) => void;
  toast: (msg: string, isError?: boolean) => void;
  toastAction: (
    msg: string,
    actionLabel: string,
    actionFn: () => unknown | Promise<unknown>,
    duration?: number,
  ) => void;
  switchTab: (tab: string) => void;
  openTrashBin: () => void;
}

/**
 * Displays a toast notification via `window.toast` when mounted (so tests or legacy
 * hooks can intercept it), falling back directly to `toastStore.showToast`.
 */
export function notifyToast(msg: string, isError?: boolean): void {
  if (typeof window !== 'undefined' && typeof window.toast === 'function') {
    if (isError === undefined) {
      window.toast(msg);
    } else {
      window.toast(msg, isError);
    }
    return;
  }
  showToast(msg, Boolean(isError));
}

/**
 * Displays an interactive action toast notification via `window.toastAction` when mounted,
 * falling back directly to `toastStore.showToastAction`.
 */
export function notifyToastAction(
  msg: string,
  actionLabel: string,
  actionFn: () => unknown | Promise<unknown>,
  duration?: number,
): void {
  if (typeof window !== 'undefined' && typeof window.toastAction === 'function') {
    window.toastAction(msg, actionLabel, actionFn, duration);
    return;
  }
  showToastAction(msg, actionLabel, actionFn, duration);
}

/**
 * Switches primary workspace tab, delegating to `window.switchTab` when mounted and
 * keeping `navigationStore` synchronized.
 */
export function navigateTab(tab: string): void {
  if (typeof window !== 'undefined' && typeof window.switchTab === 'function') {
    void window.switchTab(tab);
    return;
  }
  setActiveTabStore(tab);
}

/**
 * Opens the Trash Bin modal.
 */
export function openTrashBin(): void {
  if (typeof window !== 'undefined' && typeof window.openTrashBinModal === 'function') {
    void window.openTrashBinModal();
  }
}

const SHARED_ACTIONS: SecretaryUIActions = {
  openModal: openAppModal,
  closeModal: closeAppModal,
  toast: notifyToast,
  toastAction: notifyToastAction,
  switchTab: navigateTab,
  openTrashBin,
};

/**
 * Hook returning typed UI actions for React components instead of calling `window.*` directly.
 */
export function useSecretaryUI(): SecretaryUIActions {
  return useMemo(() => SHARED_ACTIONS, []);
}
