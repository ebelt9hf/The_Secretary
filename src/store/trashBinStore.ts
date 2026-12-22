import { useSyncExternalStore } from 'react';
import type { TrashItem } from '../types/secretary';

export interface TrashBinStoreState {
  isOpen: boolean;
  items: TrashItem[];
  loading: boolean;
  refreshTick: number;
}

let state: TrashBinStoreState = {
  isOpen: false,
  items: [],
  loading: false,
  refreshTick: 0,
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function openTrashBin(): void {
  state = {
    ...state,
    isOpen: true,
    refreshTick: state.refreshTick + 1,
  };
  emit();
}

export function refreshTrashBin(): void {
  state = {
    ...state,
    refreshTick: state.refreshTick + 1,
  };
  emit();
}

export function closeTrashBin(): void {
  if (!state.isOpen) return;
  state = {
    ...state,
    isOpen: false,
  };
  emit();
}

export function setTrashBinItems(items: TrashItem[]): void {
  state = {
    ...state,
    items: Array.isArray(items) ? items : [],
    loading: false,
  };
  emit();
}

export function setTrashBinLoading(loading: boolean): void {
  state = {
    ...state,
    loading,
  };
  emit();
}

export function triggerTrashBinRefresh(): void {
  state = {
    ...state,
    refreshTick: state.refreshTick + 1,
  };
  emit();
}

export function resetTrashBinStore(): void {
  state = {
    isOpen: false,
    items: [],
    loading: false,
    refreshTick: 0,
  };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): TrashBinStoreState {
  return state;
}

export function useTrashBinState(): TrashBinStoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
