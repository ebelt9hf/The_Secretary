import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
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

let state: CollabState = {
  activeView: 'org',
  renderCount: 0,
  meViewState: null,
  orgViewState: null,
  registerViewState: null,
};

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function getCollabStateSnapshot(): CollabState {
  return state;
}

export function syncCollabViewStore(view: CollabViewMode): void {
  state = {
    activeView: view || 'org',
    renderCount: state.renderCount + 1,
    meViewState: null,
    orgViewState: null,
    registerViewState: null,
  };
  notify();
}

export function syncCollabMeViewStore(meViewState: CollabMeViewState): void {
  state = {
    activeView: 'me',
    renderCount: state.renderCount + 1,
    meViewState,
    orgViewState: null,
    registerViewState: null,
  };
  notify();
}

export function syncCollabOrgViewStore(orgViewState: CollabOrgViewState): void {
  state = {
    activeView: 'org',
    renderCount: state.renderCount + 1,
    meViewState: null,
    orgViewState,
    registerViewState: null,
  };
  notify();
}

export function syncCollabRegisterViewStore(registerViewState: CollabRegisterViewState): void {
  state = {
    activeView: 'registry',
    renderCount: state.renderCount + 1,
    meViewState: null,
    orgViewState: null,
    registerViewState,
  };
  notify();
}

export function resetCollabStore(): void {
  state = {
    activeView: 'org',
    renderCount: 0,
    meViewState: null,
    orgViewState: null,
    registerViewState: null,
  };
  notify();
}

export function useCollabState(): CollabState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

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
