import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
import type {
  NotesBoardViewState,
  TodosBoardViewState,
  WorkspaceBoardMode,
} from '../types/secretary';

export interface WorkspaceBoardStoreState {
  mode: WorkspaceBoardMode;
  notesBoard: NotesBoardViewState | null;
  todosBoard: TodosBoardViewState | null;
  readerActiveIdx: number;
  readerContentByIdx: Record<number, string>;
}

const store = createExternalStore<WorkspaceBoardStoreState>({
  mode: 'notes',
  notesBoard: null,
  todosBoard: null,
  readerActiveIdx: 0,
  readerContentByIdx: {},
});

let swimlaneBoardEl: HTMLElement | null = null;
let mapScrollSentinelEl: HTMLElement | null = null;
const readerNoteEls = new Map<number, HTMLElement>();

export function registerSwimlaneBoardElement(el: HTMLElement | null): void {
  swimlaneBoardEl = el;
}

export function getSwimlaneBoardElement(): HTMLElement | null {
  return swimlaneBoardEl;
}

export function registerMapScrollSentinelElement(el: HTMLElement | null): void {
  mapScrollSentinelEl = el;
}

export function getMapScrollSentinelElement(): HTMLElement | null {
  return mapScrollSentinelEl;
}

export function registerReaderNoteElement(idx: number, el: HTMLElement | null): void {
  if (el) readerNoteEls.set(idx, el);
  else readerNoteEls.delete(idx);
}

export function getReaderNoteElement(idx: number): HTMLElement | null {
  return readerNoteEls.get(idx) ?? null;
}

export function setWorkspaceBoardModeStore(mode: WorkspaceBoardMode): void {
  if (store.getState().mode === mode) return;
  store.patchState({ mode });
}

export function syncNotesBoardStore(notesBoard: NotesBoardViewState | null): void {
  store.patchState({
    mode: 'notes',
    notesBoard,
    readerActiveIdx: 0,
    readerContentByIdx: {},
  });
}

export function setReaderActiveIdxStore(idx: number): void {
  if (store.getState().readerActiveIdx === idx) return;
  store.patchState({ readerActiveIdx: idx });
}

export function setReaderNoteContentStore(idx: number, html: string): void {
  const prev = store.getState().readerContentByIdx;
  if (prev[idx] === html) return;
  store.patchState({
    readerContentByIdx: {
      ...prev,
      [idx]: html,
    },
  });
}

export function syncTodosBoardStore(todosBoard: TodosBoardViewState | null): void {
  store.patchState({ mode: 'todos', todosBoard });
}

export function resetWorkspaceBoardStore(): void {
  swimlaneBoardEl = null;
  mapScrollSentinelEl = null;
  readerNoteEls.clear();
  store.setState({
    mode: 'notes',
    notesBoard: null,
    todosBoard: null,
    readerActiveIdx: 0,
    readerContentByIdx: {},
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

export function useReaderActiveIdx(): number {
  return store.useSelector((s) => s.readerActiveIdx);
}

export function useReaderContentByIdx(): Record<number, string> {
  return store.useSelector((s) => s.readerContentByIdx);
}

export const useWorkspaceBoardState = store.useStore;
