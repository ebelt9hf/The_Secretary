import { useSyncExternalStore } from 'react';
import type {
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
