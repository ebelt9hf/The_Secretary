import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type {
  EditorImageOverlayState,
  EditorTableToolbarState,
  NoteEditorOverlaysBridge,
  NoteEditorProgressState,
  NotePlannerBlocksState,
  NoteWorkstreamEditorState,
  TodoLinkPickerState,
} from '../types/secretary';

export interface NoteEditorOverlaysStoreState {
  progress: NoteEditorProgressState | null;
  workstreamEditor: NoteWorkstreamEditorState | null;
  plannerBlocks: NotePlannerBlocksState | null;
  todoLinkPicker: TodoLinkPickerState | null;
  tableToolbar: EditorTableToolbarState | null;
  imageOverlay: EditorImageOverlayState | null;
}

let state: NoteEditorOverlaysStoreState = {
  progress: null,
  workstreamEditor: null,
  plannerBlocks: null,
  todoLinkPicker: null,
  tableToolbar: null,
  imageOverlay: null,
};

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function showNoteEditorProgressStore(next: NoteEditorProgressState): void {
  state = {
    ...state,
    progress: next,
  };
  notify();
}

export function updateNoteEditorProgressStore(
  message: string | undefined,
  percent: number | undefined,
): void {
  if (!state.progress) return;
  state = {
    ...state,
    progress: {
      ...state.progress,
      message: message !== undefined ? message : state.progress.message,
      percent: percent !== undefined ? Math.min(100, Math.max(0, percent)) : state.progress.percent,
    },
  };
  notify();
}

export function hideNoteEditorProgressStore(id?: string): void {
  if (!state.progress) return;
  if (id && state.progress.id && state.progress.id !== id) return;
  state = {
    ...state,
    progress: null,
  };
  notify();
}

export function syncNoteWorkstreamEditorStore(next: NoteWorkstreamEditorState | null): void {
  state = {
    ...state,
    workstreamEditor: next,
  };
  notify();
}

export function syncNotePlannerBlocksStore(next: NotePlannerBlocksState | null): void {
  state = {
    ...state,
    plannerBlocks: next,
  };
  notify();
}

export function openTodoLinkPickerStore(next: TodoLinkPickerState): void {
  state = {
    ...state,
    todoLinkPicker: next,
  };
  notify();
}

export function closeTodoLinkPickerStore(): void {
  if (!state.todoLinkPicker) return;
  state = {
    ...state,
    todoLinkPicker: null,
  };
  notify();
}

export function isTodoLinkPickerOpenSnapshot(): boolean {
  return state.todoLinkPicker !== null;
}

export function showEditorTableToolbarStore(next: EditorTableToolbarState): void {
  state = {
    ...state,
    tableToolbar: next,
  };
  notify();
}

export function hideEditorTableToolbarStore(): void {
  if (!state.tableToolbar) return;
  state = {
    ...state,
    tableToolbar: null,
  };
  notify();
}

export function showEditorImageOverlayStore(next: EditorImageOverlayState): void {
  state = {
    ...state,
    imageOverlay: next,
  };
  notify();
}

export function updateEditorImageOverlayStore(patch: Partial<EditorImageOverlayState>): void {
  if (!state.imageOverlay) return;
  state = {
    ...state,
    imageOverlay: {
      ...state.imageOverlay,
      ...patch,
    },
  };
  notify();
}

export function hideEditorImageOverlayStore(): void {
  if (!state.imageOverlay) return;
  state = {
    ...state,
    imageOverlay: null,
  };
  notify();
}

export function resetNoteEditorOverlaysStore(): void {
  state = {
    progress: null,
    workstreamEditor: null,
    plannerBlocks: null,
    todoLinkPicker: null,
    tableToolbar: null,
    imageOverlay: null,
  };
  notify();
}

export function useNoteEditorOverlaysState(): NoteEditorOverlaysStoreState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

function flushSyncOverlaysCall(fn: () => void): void {
  try {
    flushSync(fn);
  } catch {
    fn();
  }
}

export const noteEditorOverlaysStoreBridge: NoteEditorOverlaysBridge = {
  showProgress: (next: NoteEditorProgressState) =>
    flushSyncOverlaysCall(() => showNoteEditorProgressStore(next)),
  updateProgress: (message, percent) =>
    flushSyncOverlaysCall(() => updateNoteEditorProgressStore(message, percent)),
  hideProgress: (id) => flushSyncOverlaysCall(() => hideNoteEditorProgressStore(id)),
  syncWorkstreamEditor: (next) =>
    flushSyncOverlaysCall(() => syncNoteWorkstreamEditorStore(next)),
  syncPlannerBlocks: (next) =>
    flushSyncOverlaysCall(() => syncNotePlannerBlocksStore(next)),
  openTodoLinkPicker: (next) =>
    flushSyncOverlaysCall(() => openTodoLinkPickerStore(next)),
  closeTodoLinkPicker: () => flushSyncOverlaysCall(() => closeTodoLinkPickerStore()),
  isTodoLinkPickerOpen: () => isTodoLinkPickerOpenSnapshot(),
  showTableToolbar: (next) =>
    flushSyncOverlaysCall(() => showEditorTableToolbarStore(next)),
  hideTableToolbar: () => flushSyncOverlaysCall(() => hideEditorTableToolbarStore()),
  showImageOverlay: (next) =>
    flushSyncOverlaysCall(() => showEditorImageOverlayStore(next)),
  updateImageOverlay: (patch) =>
    flushSyncOverlaysCall(() => updateEditorImageOverlayStore(patch)),
  hideImageOverlay: () => flushSyncOverlaysCall(() => hideEditorImageOverlayStore()),
};
