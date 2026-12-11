import { useSyncExternalStore } from 'react';
import type { CollabViewMode } from '../types/secretary';

export interface CollabState {
  activeView: CollabViewMode;
  renderCount: number;
}

let state: CollabState = {
  activeView: 'org',
  renderCount: 0,
};

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function syncCollabViewStore(view: CollabViewMode): void {
  state = {
    activeView: view || 'org',
    renderCount: state.renderCount + 1,
  };
  notify();
}

export function resetCollabStore(): void {
  state = {
    activeView: 'org',
    renderCount: 0,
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
