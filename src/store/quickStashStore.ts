import { useSyncExternalStore } from 'react';

interface QuickStashStoreState {
  isOpen: boolean;
  openCount: number;
}

let state: QuickStashStoreState = {
  isOpen: false,
  openCount: 0,
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function openQuickStash(): void {
  state = {
    isOpen: true,
    openCount: state.openCount + 1,
  };
  emit();
}

export function closeQuickStash(): void {
  if (!state.isOpen) return;
  state = {
    ...state,
    isOpen: false,
  };
  emit();
}

export function resetQuickStashStore(): void {
  state = {
    isOpen: false,
    openCount: 0,
  };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): QuickStashStoreState {
  return state;
}

export function useQuickStashState(): QuickStashStoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
