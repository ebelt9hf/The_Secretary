import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
import type {
  CollabBridgeApi,
  CollabMeViewState,
  CollabOrgViewState,
  CollabRegisterViewState,
  CollabViewMode,
} from '../types/secretary';

export interface CollabState {
  activeView: CollabViewMode;
  renderCount: number;
  meViewState: CollabMeViewState | null;
  orgViewState: CollabOrgViewState | null;
  registerViewState: CollabRegisterViewState | null;
}

const store = createExternalStore<CollabState>({
  activeView: 'org',
  renderCount: 0,
  meViewState: null,
  orgViewState: null,
  registerViewState: null,
});

export const getCollabStateSnapshot = store.getState;

export function syncCollabViewStore(view: CollabViewMode): void {
  store.setState((prev) => ({
    activeView: view || 'org',
    renderCount: prev.renderCount + 1,
    meViewState: null,
    orgViewState: null,
    registerViewState: null,
  }));
}

export function syncCollabMeViewStore(meViewState: CollabMeViewState): void {
  store.setState((prev) => ({
    activeView: 'me',
    renderCount: prev.renderCount + 1,
    meViewState,
    orgViewState: null,
    registerViewState: null,
  }));
}

export function syncCollabOrgViewStore(orgViewState: CollabOrgViewState): void {
  store.setState((prev) => ({
    activeView: 'org',
    renderCount: prev.renderCount + 1,
    meViewState: null,
    orgViewState,
    registerViewState: null,
  }));
}

export function syncCollabRegisterViewStore(registerViewState: CollabRegisterViewState): void {
  store.setState((prev) => ({
    activeView: 'registry',
    renderCount: prev.renderCount + 1,
    meViewState: null,
    orgViewState: null,
    registerViewState,
  }));
}

export function resetCollabStore(): void {
  store.setState({
    activeView: 'org',
    renderCount: 0,
    meViewState: null,
    orgViewState: null,
    registerViewState: null,
  });
}

export const useCollabState = store.useStore;

function clearImperativeHostIfTransitioningToReact(): void {
  const prev = getCollabStateSnapshot();
  if (!prev.meViewState && !prev.orgViewState && !prev.registerViewState) {
    const host = document.getElementById('collab-team-layout-host');
    if (host) {
      host.innerHTML = '';
    }
  }
}

function syncCollabWithFlush(view: CollabViewMode): HTMLElement | null {
  try {
    flushSync(() => {
      syncCollabViewStore(view);
    });
  } catch {
    syncCollabViewStore(view);
  }
  return document.getElementById('collab-team-layout-host');
}

function syncCollabMeWithFlush(state: CollabMeViewState): void {
  clearImperativeHostIfTransitioningToReact();
  try {
    flushSync(() => {
      syncCollabMeViewStore(state);
    });
  } catch {
    syncCollabMeViewStore(state);
  }
}

function syncCollabOrgWithFlush(state: CollabOrgViewState): void {
  clearImperativeHostIfTransitioningToReact();
  try {
    flushSync(() => {
      syncCollabOrgViewStore(state);
    });
  } catch {
    syncCollabOrgViewStore(state);
  }
}

function syncCollabRegisterWithFlush(state: CollabRegisterViewState): void {
  clearImperativeHostIfTransitioningToReact();
  try {
    flushSync(() => {
      syncCollabRegisterViewStore(state);
    });
  } catch {
    syncCollabRegisterViewStore(state);
  }
}

export const collabStoreBridge: CollabBridgeApi = {
  syncView: syncCollabWithFlush,
  syncMeView: syncCollabMeWithFlush,
  syncOrgView: syncCollabOrgWithFlush,
  syncRegisterView: syncCollabRegisterWithFlush,
};
