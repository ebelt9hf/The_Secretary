import { createExternalStore } from './createExternalStore';

export interface KnowledgeGraphStoreState {
  isOpen: boolean;
  openCount: number;
}

const store = createExternalStore<KnowledgeGraphStoreState>({
  isOpen: false,
  openCount: 0,
});

export function openKnowledgeGraph(): void {
  store.setState((prev) => ({
    isOpen: true,
    openCount: prev.openCount + 1,
  }));
}

export function closeKnowledgeGraph(): void {
  if (!store.getState().isOpen) return;
  store.patchState({ isOpen: false });
}

export function resetKnowledgeGraphStore(): void {
  store.setState({ isOpen: false, openCount: 0 });
}

export const useKnowledgeGraphState = store.useStore;
