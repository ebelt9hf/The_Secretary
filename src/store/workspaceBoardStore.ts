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
  store.patchState({ mode: 'notes', notesBoard });
}

export function syncTodosBoardStore(todosBoard: TodosBoardViewState | null): void {
  store.patchState({ mode: 'todos', todosBoard });
}

export interface EisenhowerBoardRefs {
  canvasEl: HTMLDivElement | null;
  searchInputEl: HTMLInputElement | null;
  guideXEl: HTMLDivElement | null;
  guideYEl: HTMLDivElement | null;
  pillPctUrgentEl: HTMLSpanElement | null;
  pillPctNotUrgentEl: HTMLSpanElement | null;
  pillPctImportantEl: HTMLSpanElement | null;
  pillPctNotImportantEl: HTMLSpanElement | null;
  rectQ1El: SVGRectElement | null;
  rectQ2El: SVGRectElement | null;
  rectQ3El: SVGRectElement | null;
  rectQ4El: SVGRectElement | null;
}

const DEFAULT_EISENHOWER_REFS: EisenhowerBoardRefs = {
  canvasEl: null,
  searchInputEl: null,
  guideXEl: null,
  guideYEl: null,
  pillPctUrgentEl: null,
  pillPctNotUrgentEl: null,
  pillPctImportantEl: null,
  pillPctNotImportantEl: null,
  rectQ1El: null,
  rectQ2El: null,
  rectQ3El: null,
  rectQ4El: null,
};

let eisenhowerRefs: EisenhowerBoardRefs = { ...DEFAULT_EISENHOWER_REFS };
let delegatedGanttSectionEl: HTMLDivElement | null = null;
const clusterGroupEls = new Map<string, HTMLDivElement>();
const scatterDotEls = new Map<string, HTMLDivElement>();

export function registerEisenhowerRefs(patch: Partial<EisenhowerBoardRefs>): void {
  eisenhowerRefs = { ...eisenhowerRefs, ...patch };
}

export function getEisenhowerRefs(): EisenhowerBoardRefs {
  return eisenhowerRefs;
}

export function registerDelegatedGanttSection(el: HTMLDivElement | null): void {
  delegatedGanttSectionEl = el;
}

export function getDelegatedGanttSection(): HTMLDivElement | null {
  return delegatedGanttSectionEl;
}

export function registerClusterGroupElement(
  clusterId: string,
  el: HTMLDivElement | null,
  expectedPrev?: HTMLDivElement | null,
): void {
  if (el) {
    clusterGroupEls.set(clusterId, el);
  } else if (!expectedPrev || clusterGroupEls.get(clusterId) === expectedPrev) {
    clusterGroupEls.delete(clusterId);
  }
}

export function getClusterGroupElement(clusterId: string): HTMLDivElement | null {
  return clusterGroupEls.get(clusterId) ?? null;
}

export function getAllClusterGroupElements(): HTMLDivElement[] {
  return Array.from(clusterGroupEls.values());
}

export function registerScatterDotElement(
  todoId: string,
  el: HTMLDivElement | null,
  expectedPrev?: HTMLDivElement | null,
): void {
  if (el) {
    scatterDotEls.set(todoId, el);
  } else if (!expectedPrev || scatterDotEls.get(todoId) === expectedPrev) {
    scatterDotEls.delete(todoId);
  }
}

export function getScatterDotElement(todoId: string): HTMLDivElement | null {
  return scatterDotEls.get(todoId) ?? null;
}

export function resetWorkspaceBoardStore(): void {
  eisenhowerRefs = { ...DEFAULT_EISENHOWER_REFS };
  delegatedGanttSectionEl = null;
  clusterGroupEls.clear();
  scatterDotEls.clear();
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
