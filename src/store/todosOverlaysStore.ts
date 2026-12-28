import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
import type {
  TodoContextMenuState,
  TodoQuadrantOverlayState,
  TodoQuickUpdatePopoverState,
} from '../types/secretary';

export interface TodosOverlaysStoreState {
  contextMenu: TodoContextMenuState | null;
  quickUpdate: TodoQuickUpdatePopoverState | null;
  quadrantOverlay: TodoQuadrantOverlayState | null;
}

const overlaysStore = createExternalStore<TodosOverlaysStoreState>({
  contextMenu: null,
  quickUpdate: null,
  quadrantOverlay: null,
});

export function openTodoContextMenuStore(next: TodoContextMenuState): void {
  overlaysStore.patchState({ contextMenu: next });
}

export function closeTodoContextMenuStore(): void {
  if (!overlaysStore.getState().contextMenu) return;
  overlaysStore.patchState({ contextMenu: null });
}

export function openTodoQuickUpdateStore(next: TodoQuickUpdatePopoverState): void {
  overlaysStore.patchState({ quickUpdate: next });
}

export function closeTodoQuickUpdateStore(): void {
  if (!overlaysStore.getState().quickUpdate) return;
  overlaysStore.patchState({ quickUpdate: null });
}

export function openTodoQuadrantOverlayStore(next: TodoQuadrantOverlayState): void {
  overlaysStore.patchState({ quadrantOverlay: next });
}

export function closeTodoQuadrantOverlayStore(): void {
  if (!overlaysStore.getState().quadrantOverlay) return;
  overlaysStore.patchState({ quadrantOverlay: null });
}

export interface QuickUpdateRefs {
  dateInput: HTMLInputElement | null;
  typeSelect: HTMLSelectElement | null;
  textArea: HTMLTextAreaElement | null;
}

const DEFAULT_QUICK_UPDATE_REFS: QuickUpdateRefs = {
  dateInput: null,
  typeSelect: null,
  textArea: null,
};

let quickUpdateRefs: QuickUpdateRefs = { ...DEFAULT_QUICK_UPDATE_REFS };

export function registerQuickUpdateRefs(patch: Partial<QuickUpdateRefs>): void {
  quickUpdateRefs = { ...quickUpdateRefs, ...patch };
}

export function getQuickUpdateRefs(): QuickUpdateRefs {
  return quickUpdateRefs;
}

export function resetTodosOverlaysStore(): void {
  quickUpdateRefs = { ...DEFAULT_QUICK_UPDATE_REFS };
  overlaysStore.setState({
    contextMenu: null,
    quickUpdate: null,
    quadrantOverlay: null,
  });
}

export const useTodosOverlaysState = overlaysStore.useStore;

// ═══ Todo editor (#todo-edit-overlay) and its matrix picker (#todo-matrix-picker-overlay) ═══
// `src/modules/todosBoard.ts` writes this state through `window.__secretaryTodoEditor` and React renders
// it. Whether each overlay is open lives in `overlaysRepository` (`todoEdit`, `todoMatrixPicker`).

export type TodoEditorStatus = 'pending' | 'wip' | 'done' | 'wont_do';

export interface TodoEditorChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TodoEditorUpdate {
  date: string;
  type: string;
  text: string;
}

export interface TodoEditorNoteChip {
  noteId: string;
  title: string;
  date: string;
  isPrimary: boolean;
}

export interface TodoEditorNoteOption {
  id: string;
  title: string;
  date: string;
}

export interface TodoEditorDependsChip {
  id: string;
  title: string;
  quadrant: string;
  color: string;
  isDone: boolean;
}

export interface TodoEditorDependsOption {
  id: string;
  title: string;
  quadrant: string;
  color: string;
  priority: string;
}

export interface TodoEditorMergeCandidate {
  id: string;
  title: string;
  owner: string;
  priority: string;
  workstream: string;
}

export interface TodoEditorMergePreview {
  sourceTitle: string;
  targetTitle: string;
  checklistCount: number;
  updatesCount: number;
}

export interface TodoEditorState {
  /** Inline z-index of the backdrop; empty for the default. */
  zIndex: string;
  isBusy: boolean;
  /** Class added to the save indicator while busy. */
  busyState: string;
  title: string;
  isTitleEditing: boolean;
  /** Value of the quadrant select: Q1..Q4 or Done. */
  quadrant: string;
  workstreamOptions: string[];
  workstream: string;
  dueDate: string;
  status: TodoEditorStatus;
  isStatusComboOpen: boolean;
  context: string;
  checklist: TodoEditorChecklistItem[];
  /** Checklist progress such as `1/3`; empty when the task has no checklist. */
  checklistProgress: string;
  newChecklistText: string;
  isRecurrenceEnabled: boolean;
  recurrenceFreq: string;
  delegatedDate: string;
  updates: TodoEditorUpdate[];
  updateDate: string;
  updateType: string;
  updateText: string;
  assocNotesQuery: string;
  isAssocNotesListOpen: boolean;
  assocNoteChips: TodoEditorNoteChip[];
  assocNoteOptions: TodoEditorNoteOption[];
  dependsQuery: string;
  isDependsListOpen: boolean;
  dependsChips: TodoEditorDependsChip[];
  dependsOptions: TodoEditorDependsOption[];
  /** Delete and Merge are shown for an existing task only. */
  isExistingTodo: boolean;
  isMergePanelOpen: boolean;
  mergeQuery: string;
  mergeCandidates: TodoEditorMergeCandidate[];
  mergePreview: TodoEditorMergePreview | null;
}

export interface TodoMatrixPickerState {
  /** Position in percent; null before the picker is first opened. */
  x: number | null;
  y: number | null;
  quadrant: string;
  color: string;
  actionTitle: string;
  label: string;
  /** Grows with each magnetic snap, which replays the dot's snap animation. */
  snapCount: number;
  isSnapped: boolean;
}

export function createTodoEditorState(): TodoEditorState {
  return {
    zIndex: '',
    isBusy: false,
    busyState: 'saving',
    title: '',
    isTitleEditing: false,
    quadrant: 'Q2',
    workstreamOptions: [],
    workstream: '',
    dueDate: '',
    status: 'pending',
    isStatusComboOpen: false,
    context: '',
    checklist: [],
    checklistProgress: '',
    newChecklistText: '',
    isRecurrenceEnabled: false,
    recurrenceFreq: 'weekly',
    delegatedDate: '',
    updates: [],
    updateDate: '',
    updateType: 'general_update',
    updateText: '',
    assocNotesQuery: '',
    isAssocNotesListOpen: false,
    assocNoteChips: [],
    assocNoteOptions: [],
    dependsQuery: '',
    isDependsListOpen: false,
    dependsChips: [],
    dependsOptions: [],
    isExistingTodo: false,
    isMergePanelOpen: false,
    mergeQuery: '',
    mergeCandidates: [],
    mergePreview: null,
  };
}

export function createTodoMatrixPickerState(): TodoMatrixPickerState {
  return {
    x: null,
    y: null,
    quadrant: '',
    color: '',
    actionTitle: '',
    label: 'Task',
    snapCount: 0,
    isSnapped: false,
  };
}

const todoEditorStore = createExternalStore<{
  editor: TodoEditorState;
  matrixPicker: TodoMatrixPickerState;
}>({
  editor: createTodoEditorState(),
  matrixPicker: createTodoMatrixPickerState(),
});

export function getTodoEditorState(): TodoEditorState {
  return todoEditorStore.getState().editor;
}

export function updateTodoEditorState(patch: Partial<TodoEditorState>): void {
  todoEditorStore.setState((prev) => ({
    ...prev,
    editor: { ...prev.editor, ...patch },
  }));
}

export function getTodoMatrixPickerState(): TodoMatrixPickerState {
  return todoEditorStore.getState().matrixPicker;
}

export function updateTodoMatrixPickerState(patch: Partial<TodoMatrixPickerState>): void {
  todoEditorStore.setState((prev) => ({
    ...prev,
    matrixPicker: { ...prev.matrixPicker, ...patch },
  }));
}

export interface TodoEditorRefs {
  overlayEl: HTMLDivElement | null;
  titleInput: HTMLInputElement | null;
  dueDateInput: HTMLInputElement | null;
  ownerPicker: HTMLDivElement | null;
  askedByPicker: HTMLDivElement | null;
  dependsList: HTMLDivElement | null;
}

const DEFAULT_TODO_EDITOR_REFS: TodoEditorRefs = {
  overlayEl: null,
  titleInput: null,
  dueDateInput: null,
  ownerPicker: null,
  askedByPicker: null,
  dependsList: null,
};

let todoEditorRefs: TodoEditorRefs = { ...DEFAULT_TODO_EDITOR_REFS };
let matrixPickerOverlayEl: HTMLDivElement | null = null;
let matrixPickerCanvasEl: HTMLDivElement | null = null;

export function registerTodoEditorRefs(patch: Partial<TodoEditorRefs>): void {
  todoEditorRefs = { ...todoEditorRefs, ...patch };
}

export function getTodoEditorRefs(): TodoEditorRefs {
  return todoEditorRefs;
}

export function getTodoEditOverlayElement(): HTMLDivElement | null {
  return todoEditorRefs.overlayEl;
}

export function registerMatrixPickerOverlayElement(el: HTMLDivElement | null): void {
  matrixPickerOverlayEl = el;
}

export function getMatrixPickerOverlayElement(): HTMLDivElement | null {
  return matrixPickerOverlayEl;
}

export function registerMatrixPickerCanvas(el: HTMLDivElement | null): void {
  matrixPickerCanvasEl = el;
}

export function getMatrixPickerCanvas(): HTMLDivElement | null {
  return matrixPickerCanvasEl;
}

export function resetTodoEditorStore(): void {
  todoEditorRefs = { ...DEFAULT_TODO_EDITOR_REFS };
  matrixPickerOverlayEl = null;
  matrixPickerCanvasEl = null;
  todoEditorStore.setState({
    editor: createTodoEditorState(),
    matrixPicker: createTodoMatrixPickerState(),
  });
}

export const useTodoEditorState = (): TodoEditorState => todoEditorStore.useSelector((s) => s.editor);
export const useTodoMatrixPickerState = (): TodoMatrixPickerState =>
  todoEditorStore.useSelector((s) => s.matrixPicker);

export interface TodoEditorBridge {
  get: () => TodoEditorState;
  update: (patch: Partial<TodoEditorState>) => void;
  getMatrixPicker: () => TodoMatrixPickerState;
  updateMatrixPicker: (patch: Partial<TodoMatrixPickerState>) => void;
}

declare global {
  interface Window {
    /** Todo editor state for js/app-todos-board.js; installed when this module loads. */
    __secretaryTodoEditor?: TodoEditorBridge;
    // Handlers of js/app-todos-board.js that the todo editor's lists and picker call.
    toggleTodoChecklistItemFromUI?: (itemId: string, done: boolean) => void;
    removeTodoChecklistItemFromUI?: (itemId: string) => void;
    removeTodoDatedUpdate?: (index: number) => void;
    openTodoAssocNote?: (noteId: string) => void;
    addTodoAssocNote?: (noteId: string) => void;
    removeTodoAssocNote?: (noteId: string) => void;
    addTodoDependency?: (todoId: string) => void;
    removeTodoDependency?: (todoId: string) => void;
    selectTodoMergeCandidate?: (todoId: string) => void;
    startSingleTodoMatrixPickerDrag?: (event: PointerEvent) => void;
  }
}

if (typeof window !== 'undefined') {
  window.__secretaryTodoEditor = {
    get: getTodoEditorState,
    update: updateTodoEditorState,
    getMatrixPicker: getTodoMatrixPickerState,
    updateMatrixPicker: updateTodoMatrixPickerState,
  };
}

export function openTodoQuickUpdateWithFlush(next: TodoQuickUpdatePopoverState): void {
  try {
    flushSync(() => {
      openTodoQuickUpdateStore(next);
    });
  } catch {
    openTodoQuickUpdateStore(next);
  }
}

export function openTodoQuadrantOverlayWithFlush(next: TodoQuadrantOverlayState): void {
  try {
    flushSync(() => {
      openTodoQuadrantOverlayStore(next);
    });
  } catch {
    openTodoQuadrantOverlayStore(next);
  }
}
