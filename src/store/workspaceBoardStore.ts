import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
import { setSelectedNoteCardPath } from './noteEditorHostStore';
import type {
  NotesBoardReaderNoteItem,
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
let notesBoardSlotEl: HTMLElement | null = null;
let todosBoardSlotEl: HTMLElement | null = null;
let mapScrollSentinelEl: HTMLElement | null = null;
let focusContainerEl: HTMLDivElement | null = null;
let focusRightScrollEl: HTMLDivElement | null = null;
const focusNoteCardEls = new Map<string, HTMLDivElement>();
const focusNotePreviewEls = new Map<string, HTMLDivElement>();
const readerNoteEls = new Map<number, HTMLElement>();

export function registerSwimlaneBoardElement(el: HTMLElement | null): void {
  swimlaneBoardEl = el;
}

export function getSwimlaneBoardElement(): HTMLElement | null {
  return swimlaneBoardEl;
}

export function registerNotesBoardSlotElement(el: HTMLElement | null): void {
  notesBoardSlotEl = el;
}

export function registerTodosBoardSlotElement(el: HTMLElement | null): void {
  todosBoardSlotEl = el;
}

export function registerFocusContainerElement(el: HTMLDivElement | null): void {
  focusContainerEl = el;
}

export function getFocusContainerElement(): HTMLDivElement | null {
  return focusContainerEl;
}

export function registerFocusRightScrollElement(el: HTMLDivElement | null): void {
  focusRightScrollEl = el;
}

export function getFocusRightScrollElement(): HTMLDivElement | null {
  return focusRightScrollEl;
}

export function registerFocusNoteCardElement(path: string, el: HTMLDivElement | null): void {
  if (!path) return;
  if (el) focusNoteCardEls.set(path, el);
  else focusNoteCardEls.delete(path);
}

export function getFocusNoteCardElement(path: string): HTMLDivElement | null {
  return path ? (focusNoteCardEls.get(path) ?? null) : null;
}

export function registerFocusNotePreviewElement(path: string, el: HTMLDivElement | null): void {
  if (!path) return;
  if (el) focusNotePreviewEls.set(path, el);
  else focusNotePreviewEls.delete(path);
}

export function getFocusNotePreviewElement(path: string): HTMLDivElement | null {
  return path ? (focusNotePreviewEls.get(path) ?? null) : null;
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
  setSelectedNoteCardPath(undefined);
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
  swimlaneBoardEl = null;
  notesBoardSlotEl = null;
  todosBoardSlotEl = null;
  mapScrollSentinelEl = null;
  focusContainerEl = null;
  focusRightScrollEl = null;
  focusNoteCardEls.clear();
  focusNotePreviewEls.clear();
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
  return mode === 'todos' ? todosBoardSlotEl : notesBoardSlotEl;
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

/** Adds notes at the end of the reader. What is shown already stays, with its text. */
export function addReaderNotesWithFlush(notes: NotesBoardReaderNoteItem[]): void {
  const { notesBoard } = store.getState();
  if (notesBoard?.kind !== 'reader') return;
  const next = { ...notesBoard, notes: [...notesBoard.notes, ...notes] };
  try {
    flushSync(() => store.patchState({ notesBoard: next }));
  } catch {
    store.patchState({ notesBoard: next });
  }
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
