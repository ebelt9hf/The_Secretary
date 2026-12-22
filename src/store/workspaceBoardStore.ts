import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type {
  NotesBoardViewState,
  TodosBoardViewState,
  WorkspaceBoardMode,
} from '../types/secretary';

export interface WorkspaceBoardStoreState {
  mode: WorkspaceBoardMode;
  notesBoard: NotesBoardViewState | null;
  todosBoard: TodosBoardViewState | null;
}

let state: WorkspaceBoardStoreState = {
  mode: 'notes',
  notesBoard: null,
  todosBoard: null,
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

export function syncTodosBoardStore(todosBoard: TodosBoardViewState | null): void {
  state = {
    ...state,
    mode: 'todos',
    todosBoard,
  };
  notify();
}

export function resetWorkspaceBoardStore(): void {
  state = {
    mode: 'notes',
    notesBoard: null,
    todosBoard: null,
  };
  notify();
}

export function getBoardSlotHost(mode: WorkspaceBoardMode): HTMLElement | null {
  return typeof document !== 'undefined'
    ? document.getElementById(mode === 'todos' ? 'todos-board-slot' : 'notes-board-slot')
    : null;
}

export function setWorkspaceBoardModeWithFlush(mode: WorkspaceBoardMode): HTMLElement | null {
  try {
    flushSync(() => {
      setWorkspaceBoardModeStore(mode);
    });
  } catch {
    setWorkspaceBoardModeStore(mode);
  }
  return getBoardSlotHost(mode);
}

export function syncNotesBoardWithFlush(next: NotesBoardViewState | null): HTMLElement | null {
  const host = getBoardSlotHost('notes');
  if (host && host.getAttribute('data-react-notes-populated') !== 'true') {
    host.innerHTML = '';
    host.setAttribute('data-react-notes-populated', 'true');
  }
  try {
    flushSync(() => {
      syncNotesBoardStore(next);
    });
  } catch {
    syncNotesBoardStore(next);
  }
  return getBoardSlotHost('notes');
}

export function syncTodosBoardWithFlush(next: TodosBoardViewState | null): HTMLElement | null {
  const host = getBoardSlotHost('todos');
  if (host && host.getAttribute('data-react-todos-populated') !== 'true') {
    host.innerHTML = '';
    host.setAttribute('data-react-todos-populated', 'true');
  }
  try {
    flushSync(() => {
      syncTodosBoardStore(next);
    });
  } catch {
    syncTodosBoardStore(next);
  }
  return getBoardSlotHost('todos');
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
