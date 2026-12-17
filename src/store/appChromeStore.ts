import { useSyncExternalStore } from 'react';
import type { AppVersionBannerStatus, CloudSyncUiSnapshot } from '../types/secretary';

export interface AppChromeState {
  versionBanner: AppVersionBannerStatus | null;
  versionBannerDismissed: boolean;
  browserCompatVisible: boolean;
  cloudSync: CloudSyncUiSnapshot | null;
}

const DEFAULT_STATE: AppChromeState = {
  versionBanner: null,
  versionBannerDismissed: false,
  browserCompatVisible: false,
  cloudSync: null,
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
