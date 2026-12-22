import { useSyncExternalStore } from 'react';
import type {
  AppChromeBridgeApi,
  AppVersionBannerStatus,
  CloudSyncUiSnapshot,
} from '../types/secretary';

export interface AppChromeState {
  versionBanner: AppVersionBannerStatus | null;
  versionBannerDismissed: boolean;
  browserCompatVisible: boolean;
  cloudSync: CloudSyncUiSnapshot | null;
  pwaInstallable: boolean;
  pwaStandalone: boolean;
  isFloatingChatOpen: boolean;
  retroFlashActive: boolean;
}

const DEFAULT_STATE: AppChromeState = {
  versionBanner: null,
  versionBannerDismissed: false,
  browserCompatVisible: false,
  cloudSync: null,
  pwaInstallable: false,
  pwaStandalone: false,
  isFloatingChatOpen: false,
  retroFlashActive: false,
};

let state: AppChromeState = { ...DEFAULT_STATE };
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function setVersionBannerStore(next: AppVersionBannerStatus | null): void {
  state = {
    ...state,
    versionBanner: next ? { ...next } : null,
    versionBannerDismissed: false,
  };
  notify();
}

export function dismissVersionBannerStore(): void {
  if (state.versionBannerDismissed && !state.versionBanner) return;
  state = {
    ...state,
    versionBannerDismissed: true,
  };
  notify();
}

export function setBrowserCompatVisibleStore(visible: boolean): void {
  const next = Boolean(visible);
  if (state.browserCompatVisible === next) return;
  state = {
    ...state,
    browserCompatVisible: next,
  };
  notify();
}

export function setCloudSyncUiStore(next: CloudSyncUiSnapshot | null): void {
  state = {
    ...state,
    cloudSync: next ? { ...next } : null,
  };
  notify();
}

export function patchCloudPassphraseStore(
  passphraseValue: string | null,
  passphrasePlaceholder?: string,
): void {
  if (!state.cloudSync) return;
  state = {
    ...state,
    cloudSync: {
      ...state.cloudSync,
      passphraseValue,
      ...(passphrasePlaceholder !== undefined ? { passphrasePlaceholder } : {}),
    },
  };
  notify();
}

export function setPwaStateStore(next: { installable: boolean; standalone: boolean }): void {
  const installable = Boolean(next.installable);
  const standalone = Boolean(next.standalone);
  if (state.pwaInstallable === installable && state.pwaStandalone === standalone) return;
  state = {
    ...state,
    pwaInstallable: installable,
    pwaStandalone: standalone,
  };
  notify();
}

export function setFloatingChatOpenStore(open: boolean): void {
  const next = Boolean(open);
  if (state.isFloatingChatOpen === next) return;
  state = {
    ...state,
    isFloatingChatOpen: next,
  };
  notify();
}

export function setRetroFlashActiveStore(active: boolean): void {
  const next = Boolean(active);
  if (state.retroFlashActive === next) return;
  state = {
    ...state,
    retroFlashActive: next,
  };
  notify();
}

export function resetAppChromeStore(): void {
  state = { ...DEFAULT_STATE };
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppChromeState(): AppChromeState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function useCloudSyncUiState(): CloudSyncUiSnapshot | null {
  return useSyncExternalStore(subscribe, () => state.cloudSync, () => state.cloudSync);
}

export function useBrowserCompatVisible(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.browserCompatVisible,
    () => state.browserCompatVisible,
  );
}

export function usePwaInstallable(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.pwaInstallable,
    () => state.pwaInstallable,
  );
}

export function usePwaStandalone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.pwaStandalone,
    () => state.pwaStandalone,
  );
}

export function useIsFloatingChatOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.isFloatingChatOpen,
    () => state.isFloatingChatOpen,
  );
}

export function useRetroFlashActive(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.retroFlashActive,
    () => state.retroFlashActive,
  );
}

export const appChromeStoreBridge: AppChromeBridgeApi = {
  setVersionBanner: (status) => setVersionBannerStore(status),
  dismissVersionBanner: () => dismissVersionBannerStore(),
  setBrowserCompatVisible: (visible) => setBrowserCompatVisibleStore(visible),
  syncCloudSyncUi: (snapshot) => setCloudSyncUiStore(snapshot),
  patchCloudPassphrase: (passphraseValue, passphrasePlaceholder) =>
    patchCloudPassphraseStore(passphraseValue, passphrasePlaceholder),
  setPwaState: (next) => setPwaStateStore(next),
  setFloatingChatOpen: (open) => setFloatingChatOpenStore(open),
  setRetroFlashActive: (active) => setRetroFlashActiveStore(active),
};
