import { useSyncExternalStore } from 'react';
import { useActiveTab, useBoardMode } from './navigationStore';

export interface NotesToolbarStoreState {
  filterBarOpen: boolean;
  filterRefreshTick: number;
  /** How many notes the search found, as text. Empty while nothing is searched. */
  searchMatchText: string;
  laneAxis: string;
  weekSubGrouping: string;
}

const INITIAL_STATE: NotesToolbarStoreState = {
  filterBarOpen: false,
  filterRefreshTick: 0,
  searchMatchText: '',
  laneAxis: 'group',
  weekSubGrouping: 'day',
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

/** Reads the chips again. A closed bar does that when it opens. */
export function refreshFilterBarStore(): void {
  if (!state.filterBarOpen) return;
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

/** True while the notes board is on screen. Its toolbars are hidden everywhere else. */
export function useIsNotesBoard(): boolean {
  const activeTab = useActiveTab();
  const boardMode = useBoardMode();
  return activeTab === 'notes' && boardMode === 'notes';
}
