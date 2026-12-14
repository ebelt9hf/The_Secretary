import { useSyncExternalStore } from 'react';
import type { NotesBoardViewState, WorkspaceBoardMode } from '../types/secretary';

export interface WorkspaceBoardStoreState {
  mode: WorkspaceBoardMode;
  notesBoard: NotesBoardViewState | null;
}

let state: WorkspaceBoardStoreState = {
  mode: 'notes',
  notesBoard: null,
};

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function setWorkspaceBoardModeStore(mode: WorkspaceBoardMode): void {
  if (state.mode === mode) return;
  state = {
    ...state,
    mode,
  };
  notify();
}

export function syncNotesBoardStore(notesBoard: NotesBoardViewState | null): void {
  state = {
    ...state,
    mode: 'notes',
    notesBoard,
  };
  notify();
}

export function resetWorkspaceBoardStore(): void {
  state = {
    mode: 'notes',
    notesBoard: null,
  };
  notify();
}

export function useWorkspaceBoardMode(): WorkspaceBoardMode {
  return useWorkspaceBoardState().mode;
}

export function useWorkspaceBoardState(): WorkspaceBoardStoreState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}
