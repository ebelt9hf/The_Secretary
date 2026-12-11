import { useSyncExternalStore } from 'react';

export interface KnowledgeGraphStoreState {
  isOpen: boolean;
  openCount: number;
}

let state: KnowledgeGraphStoreState = {
  isOpen: false,
  openCount: 0,
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function openKnowledgeGraph(): void {
  state = {
    isOpen: true,
    openCount: state.openCount + 1,
  };
  emit();
}

export function closeKnowledgeGraph(): void {
  if (!state.isOpen) return;
  state = {
    ...state,
    isOpen: false,
  };
  emit();
}

export function resetKnowledgeGraphStore(): void {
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

function getSnapshot(): KnowledgeGraphStoreState {
  return state;
}

export function useKnowledgeGraphState(): KnowledgeGraphStoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
