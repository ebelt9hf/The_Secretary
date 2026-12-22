import { createExternalStore } from './createExternalStore';

interface QuickStashStoreState {
  isOpen: boolean;
  openCount: number;
}

const store = createExternalStore<QuickStashStoreState>({
  isOpen: false,
  openCount: 0,
});

export function openQuickStash(): void {
  store.setState((prev) => ({
    isOpen: true,
    openCount: prev.openCount + 1,
  }));
}

export function closeQuickStash(): void {
  if (!store.getState().isOpen) return;
  store.patchState({ isOpen: false });
}

export function resetQuickStashStore(): void {
  store.setState({ isOpen: false, openCount: 0 });
}

export const useQuickStashState = store.useStore;
