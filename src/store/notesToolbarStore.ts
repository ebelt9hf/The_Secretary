import { createExternalStore } from './createExternalStore';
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

const store = createExternalStore<NotesToolbarStoreState>({ ...INITIAL_STATE });
let noteSearchInputEl: HTMLInputElement | null = null;

export function registerNoteSearchInputElement(el: HTMLInputElement | null): void {
  noteSearchInputEl = el;
}

export function getNoteSearchInputElement(): HTMLInputElement | null {
  return noteSearchInputEl;
}

export function setNotesToolbarState(partial: Partial<NotesToolbarStoreState>): void {
  store.patchState(partial);
}

export function toggleNotesFilterBarStore(): void {
  store.setState((prev) => ({
    ...prev,
    filterBarOpen: !prev.filterBarOpen,
    filterRefreshTick: prev.filterRefreshTick + 1,
  }));
}

/** Reads the chips again. A closed bar does that when it opens. */
export function refreshFilterBarStore(): void {
  if (!store.getState().filterBarOpen) return;
  store.setState((prev) => ({
    ...prev,
    filterRefreshTick: prev.filterRefreshTick + 1,
  }));
}

export function resetNotesToolbarStore(overrides?: Partial<NotesToolbarStoreState>): void {
  noteSearchInputEl = null;
  store.setState({
    ...INITIAL_STATE,
    ...overrides,
  });
}

export const useNotesToolbarState = store.useStore;

/** True while the notes board is on screen. Its toolbars are hidden everywhere else. */
export function useIsNotesBoard(): boolean {
  const activeTab = useActiveTab();
  const boardMode = useBoardMode();
  return activeTab === 'notes' && boardMode === 'notes';
}
