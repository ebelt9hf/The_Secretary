import { useSyncExternalStore } from 'react';

export interface NotesToolbarStoreState {
  viewMode: 'map' | 'reader';
  searchQuery: string;
  searchInContent: boolean;
  searchCaseSensitive: boolean;
  searchRegex: boolean;
  filterBarOpen: boolean;
  filterRefreshTick: number;
}

const INITIAL_STATE: NotesToolbarStoreState = {
  viewMode: 'map',
  searchQuery: '',
  searchInContent: true,
  searchCaseSensitive: false,
  searchRegex: false,
  filterBarOpen: false,
  filterRefreshTick: 0,
};

let state: NotesToolbarStoreState = { ...INITIAL_STATE };
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function setNotesToolbarState(partial: Partial<NotesToolbarStoreState>): void {
  state = {
    ...state,
    ...partial,
  };
  emit();
}

export function toggleNotesFilterBarStore(): void {
  state = {
    ...state,
    filterBarOpen: !state.filterBarOpen,
    filterRefreshTick: state.filterRefreshTick + 1,
  };
  emit();
}

export function refreshFilterBarStore(): void {
  state = {
    ...state,
    filterRefreshTick: state.filterRefreshTick + 1,
  };
  emit();
}

export function resetNotesToolbarStore(overrides?: Partial<NotesToolbarStoreState>): void {
  state = {
    ...INITIAL_STATE,
    ...overrides,
  };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): NotesToolbarStoreState {
  return state;
}

export function useNotesToolbarState(): NotesToolbarStoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
