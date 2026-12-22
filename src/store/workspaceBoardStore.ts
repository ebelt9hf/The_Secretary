import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
import { setSelectedNoteCardPath } from './noteEditorHostStore';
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

const store = createExternalStore<WorkspaceBoardStoreState>({
  mode: 'notes',
  notesBoard: null,
  todosBoard: null,
});

export function setWorkspaceBoardModeStore(mode: WorkspaceBoardMode): void {
  if (store.getState().mode === mode) return;
  store.patchState({ mode });
}

export function syncNotesBoardStore(notesBoard: NotesBoardViewState | null): void {
  setSelectedNoteCardPath(undefined);
  store.patchState({ mode: 'notes', notesBoard });
}

export function syncTodosBoardStore(todosBoard: TodosBoardViewState | null): void {
  store.patchState({ mode: 'todos', todosBoard });
}

export function resetWorkspaceBoardStore(): void {
  store.setState({
    mode: 'notes',
    notesBoard: null,
    todosBoard: null,
  });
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
  return store.useSelector((s) => s.mode);
}

export const useWorkspaceBoardState = store.useStore;
