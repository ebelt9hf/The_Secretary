import { useSyncExternalStore } from 'react';
import type {
  AssociateNoteModalState,
  CollabContextMenuState,
  CollabDetailsState,
  CollabDynamicModalState,
  CollabMergeModalState,
  CollabProgressState,
  EditorAutocompleteState,
  TeamAssignModalState,
  TeamSettingsModalState,
  WorkstreamScratchpadModalState,
} from '../types/secretary';

export interface CollabOverlaysState {
  autocomplete: EditorAutocompleteState | null;
  progress: CollabProgressState | null;
  mergeModal: CollabMergeModalState | null;
  contextMenu: CollabContextMenuState | null;
  collabDetails: CollabDetailsState | null;
  teamAssignModal: TeamAssignModalState | null;
  teamSettingsModal: TeamSettingsModalState | null;
  associateNoteModal: AssociateNoteModalState | null;
  scratchpadModal: WorkstreamScratchpadModalState | null;
  dynamicModal: CollabDynamicModalState | null;
}

const DEFAULT_STATE: CollabOverlaysState = {
  autocomplete: null,
  progress: null,
  mergeModal: null,
  contextMenu: null,
  collabDetails: null,
  teamAssignModal: null,
  teamSettingsModal: null,
  associateNoteModal: null,
  scratchpadModal: null,
  dynamicModal: null,
};

let state: CollabOverlaysState = { ...DEFAULT_STATE };
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function showEditorAutocompleteStore(next: EditorAutocompleteState): void {
  state = { ...state, autocomplete: next };
  notify();
}

export function updateEditorAutocompleteSelectionStore(selectedIndex: number): void {
  if (!state.autocomplete) return;
  state = {
    ...state,
    autocomplete: {
      ...state.autocomplete,
      selectedIndex,
    },
  };
  notify();
}

export function closeEditorAutocompleteStore(): void {
  if (!state.autocomplete) return;
  state = { ...state, autocomplete: null };
  notify();
}

export function showCollabProgressStore(next: CollabProgressState): void {
  state = { ...state, progress: next };
  notify();
}

export function updateCollabProgressStore(status: string, percent: number): void {
  if (!state.progress) return;
  state = {
    ...state,
    progress: {
      ...state.progress,
      status,
      percent,
    },
  };
  notify();
}

export function hideCollabProgressStore(): void {
  if (!state.progress) return;
  state = { ...state, progress: null };
  notify();
}

export function openCollabMergeModalStore(next: CollabMergeModalState): void {
  state = { ...state, mergeModal: next };
  notify();
}

export function closeCollabMergeModalStore(): void {
  if (!state.mergeModal) return;
  state = { ...state, mergeModal: null };
  notify();
}

export function openCollabContextMenuStore(next: CollabContextMenuState): void {
  state = { ...state, contextMenu: next };
  notify();
}

export function closeCollabContextMenuStore(): void {
  if (!state.contextMenu) return;
  state = { ...state, contextMenu: null };
  notify();
}

export function syncCollabDetailsStore(next: CollabDetailsState | null): void {
  state = { ...state, collabDetails: next };
  notify();
}

export function openTeamAssignModalStore(next: TeamAssignModalState): void {
  state = { ...state, teamAssignModal: next };
  notify();
}

export function closeTeamAssignModalStore(): void {
  if (!state.teamAssignModal) return;
  state = { ...state, teamAssignModal: null };
  notify();
}

export function openTeamSettingsModalStore(next: TeamSettingsModalState): void {
  state = { ...state, teamSettingsModal: next };
  notify();
}

export function closeTeamSettingsModalStore(): void {
  if (!state.teamSettingsModal) return;
  state = { ...state, teamSettingsModal: null };
  notify();
}

export function openAssociateNoteModalStore(next: AssociateNoteModalState): void {
  state = { ...state, associateNoteModal: next };
  notify();
}

export function closeAssociateNoteModalStore(): void {
  if (!state.associateNoteModal) return;
  state = { ...state, associateNoteModal: null };
  notify();
}

export function openWorkstreamScratchpadModalStore(next: WorkstreamScratchpadModalState): void {
  state = { ...state, scratchpadModal: next };
  notify();
}

export function closeWorkstreamScratchpadModalStore(): void {
  if (!state.scratchpadModal) return;
  state = { ...state, scratchpadModal: null };
  notify();
}

export function openCollabDynamicModalStore(next: CollabDynamicModalState): void {
  state = { ...state, dynamicModal: next };
  notify();
}

export function closeCollabDynamicModalStore(id?: string): void {
  if (!state.dynamicModal) return;
  if (id && state.dynamicModal.id !== id) return;
  state = { ...state, dynamicModal: null };
  notify();
}

export function resetCollabOverlaysStore(): void {
  state = { ...DEFAULT_STATE };
  notify();
}

export function useCollabOverlaysState(): CollabOverlaysState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}
