import { createExternalStore } from './createExternalStore';
import type { TrashItem } from '../types/secretary';

export interface TrashBinStoreState {
  isOpen: boolean;
  items: TrashItem[];
  loading: boolean;
  refreshTick: number;
}

const store = createExternalStore<TrashBinStoreState>({
  isOpen: false,
  items: [],
  loading: false,
  refreshTick: 0,
});

export function openTrashBin(): void {
  store.setState((prev) => ({
    ...prev,
    isOpen: true,
    refreshTick: prev.refreshTick + 1,
  }));
}

export function refreshTrashBin(): void {
  store.setState((prev) => ({
    ...prev,
    refreshTick: prev.refreshTick + 1,
  }));
}

export function closeTrashBin(): void {
  if (!store.getState().isOpen) return;
  store.patchState({ isOpen: false });
}

export function setTrashBinItems(items: TrashItem[]): void {
  store.patchState({
    items: Array.isArray(items) ? items : [],
    loading: false,
  });
}

export function setTrashBinLoading(loading: boolean): void {
  store.patchState({ loading });
}

export function triggerTrashBinRefresh(): void {
  store.setState((prev) => ({
    ...prev,
    refreshTick: prev.refreshTick + 1,
  }));
}

export function resetTrashBinStore(): void {
  store.setState({
    isOpen: false,
    items: [],
    loading: false,
    refreshTick: 0,
  });
}

export const useTrashBinState = store.useStore;
