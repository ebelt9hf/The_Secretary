import { createExternalStore } from './createExternalStore';
import type {
  AppChromeBridgeApi,
  AppVersionBannerStatus,
  CloudSyncUiSnapshot,
} from '../types/secretary';

export type AppChromeMode = 'main' | 'note-window' | 'secretary-window';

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

const store = createExternalStore<AppChromeState>({ ...DEFAULT_STATE });

export function setVersionBannerStore(next: AppVersionBannerStatus | null): void {
  store.patchState({
    versionBanner: next ? { ...next } : null,
    versionBannerDismissed: false,
  });
}

export function dismissVersionBannerStore(): void {
  const prev = store.getState();
  if (prev.versionBannerDismissed && !prev.versionBanner) return;
  store.patchState({ versionBannerDismissed: true });
}

export function setBrowserCompatVisibleStore(visible: boolean): void {
  const next = Boolean(visible);
  if (store.getState().browserCompatVisible === next) return;
  store.patchState({ browserCompatVisible: next });
}

export function setCloudSyncUiStore(next: CloudSyncUiSnapshot | null): void {
  store.patchState({ cloudSync: next ? { ...next } : null });
}

export function patchCloudPassphraseStore(
  passphraseValue: string | null,
  passphrasePlaceholder?: string,
): void {
  const prev = store.getState();
  if (!prev.cloudSync) return;
  store.patchState({
    cloudSync: {
      ...prev.cloudSync,
      passphraseValue,
      ...(passphrasePlaceholder !== undefined ? { passphrasePlaceholder } : {}),
    },
  });
}

export function setPwaStateStore(next: { installable: boolean; standalone: boolean }): void {
  const installable = Boolean(next.installable);
  const standalone = Boolean(next.standalone);
  const prev = store.getState();
  if (prev.pwaInstallable === installable && prev.pwaStandalone === standalone) return;
  store.patchState({ pwaInstallable: installable, pwaStandalone: standalone });
}

export function setFloatingChatOpenStore(open: boolean): void {
  const next = Boolean(open);
  if (store.getState().isFloatingChatOpen === next) return;
  store.patchState({ isFloatingChatOpen: next });
}

export function setRetroFlashActiveStore(active: boolean): void {
  const next = Boolean(active);
  if (store.getState().retroFlashActive === next) return;
  store.patchState({ retroFlashActive: next });
}

export function readAppVersion(): string {
  if (typeof window !== 'undefined' && typeof window.__SECRETARY_APP_VERSION__ === 'string') {
    const winVersion = window.__SECRETARY_APP_VERSION__.trim();
    if (winVersion) return winVersion;
  }
  if (typeof document !== 'undefined' && document.head) {
    const metas = document.head.getElementsByTagName('meta');
    for (let i = 0; i < metas.length; i += 1) {
      if (metas[i].getAttribute('name') === 'secretary-version') {
        const content = metas[i].getAttribute('content')?.trim();
        if (content) return content;
      }
    }
  }
  return '';
}

export function setDocumentMetaContent(name: string, content: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  const metas = document.head.getElementsByTagName('meta');
  for (let i = 0; i < metas.length; i += 1) {
    if (metas[i].getAttribute('name') === name) {
      metas[i].setAttribute('content', content);
      return;
    }
  }
}

let topbarAiButtonEl: HTMLButtonElement | null = null;
let overlayAiButtonEl: HTMLButtonElement | null = null;
let appBodyEl: HTMLElement | null = null;
let appMainEl: HTMLElement | null = null;
let screenMainEl: HTMLElement | null = null;
let topbarMainRowEl: HTMLElement | null = null;
let connectScreenEl: HTMLElement | null = null;
let screenConnectEl: HTMLElement | null = null;
let landingStepSetupEl: HTMLElement | null = null;
let currentAppMode: AppChromeMode = 'main';
let reactMountPending = false;

export interface WindowControlsRefs {
  controlsEl: HTMLElement | null;
  minBtn: HTMLButtonElement | null;
  maxBtn: HTMLButtonElement | null;
  closeBtn: HTMLButtonElement | null;
}

const DEFAULT_WINDOW_CONTROLS_REFS: WindowControlsRefs = {
  controlsEl: null,
  minBtn: null,
  maxBtn: null,
  closeBtn: null,
};

let windowControlsRefs: WindowControlsRefs = { ...DEFAULT_WINDOW_CONTROLS_REFS };

export function setAppModeStore(mode: AppChromeMode): void {
  currentAppMode = mode;
}

export function getAppModeStore(): AppChromeMode {
  return currentAppMode;
}

export function setReactMountPendingStore(pending: boolean): void {
  reactMountPending = Boolean(pending);
}

export function isReactMountPendingStore(): boolean {
  return reactMountPending;
}

export function registerTopbarAiButton(el: HTMLButtonElement | null): void {
  topbarAiButtonEl = el;
}

export function getTopbarAiButton(): HTMLButtonElement | null {
  return topbarAiButtonEl;
}

export function registerOverlayAiButton(el: HTMLButtonElement | null): void {
  overlayAiButtonEl = el;
}

export function getOverlayAiButton(): HTMLButtonElement | null {
  return overlayAiButtonEl;
}

export function registerAppBodyElement(el: HTMLElement | null): void {
  appBodyEl = el;
}

export function getAppBodyElement(): HTMLElement | null {
  return appBodyEl;
}

export function registerAppMainElement(el: HTMLElement | null): void {
  appMainEl = el;
}

export function getAppMainElement(): HTMLElement | null {
  return appMainEl;
}

export function registerScreenMainElement(el: HTMLElement | null): void {
  screenMainEl = el;
}

export function getScreenMainElement(): HTMLElement | null {
  return screenMainEl;
}

export function registerTopbarMainRowElement(el: HTMLElement | null): void {
  topbarMainRowEl = el;
}

export function getTopbarMainRowElement(): HTMLElement | null {
  return topbarMainRowEl;
}

export function registerWindowControlsRefs(patch: Partial<WindowControlsRefs>): void {
  windowControlsRefs = { ...windowControlsRefs, ...patch };
}

export function getWindowControlsRefs(): WindowControlsRefs {
  return windowControlsRefs;
}

export function registerConnectScreenElement(el: HTMLElement | null): void {
  connectScreenEl = el;
}

export function getConnectScreenElement(): HTMLElement | null {
  return connectScreenEl;
}

export function registerScreenConnectElement(el: HTMLElement | null): void {
  screenConnectEl = el;
}

export function getScreenConnectElement(): HTMLElement | null {
  return screenConnectEl;
}

export function registerLandingStepSetupElement(el: HTMLElement | null): void {
  landingStepSetupEl = el;
}

export function getLandingStepSetupElement(): HTMLElement | null {
  return landingStepSetupEl;
}

export function resetAppChromeStore(): void {
  topbarAiButtonEl = null;
  overlayAiButtonEl = null;
  appBodyEl = null;
  appMainEl = null;
  screenMainEl = null;
  topbarMainRowEl = null;
  windowControlsRefs = { ...DEFAULT_WINDOW_CONTROLS_REFS };
  connectScreenEl = null;
  screenConnectEl = null;
  landingStepSetupEl = null;
  currentAppMode = 'main';
  reactMountPending = false;
  store.setState({ ...DEFAULT_STATE });
}

export const useAppChromeState = store.useStore;

export const useCloudSyncUiState = (): CloudSyncUiSnapshot | null =>
  store.useSelector((s) => s.cloudSync);

export const useBrowserCompatVisible = (): boolean =>
  store.useSelector((s) => s.browserCompatVisible);

export const usePwaInstallable = (): boolean =>
  store.useSelector((s) => s.pwaInstallable);

export const usePwaStandalone = (): boolean =>
  store.useSelector((s) => s.pwaStandalone);

export const useIsFloatingChatOpen = (): boolean =>
  store.useSelector((s) => s.isFloatingChatOpen);

export const useRetroFlashActive = (): boolean =>
  store.useSelector((s) => s.retroFlashActive);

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
