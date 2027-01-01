import { flushSync } from 'react-dom';
import { createNoteStore } from './createExternalStore';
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

const store = createNoteStore<NoteEditorOverlaysStoreState>(() => ({
  progress: null,
  workstreamEditor: null,
  plannerBlocks: null,
  todoLinkPicker: null,
  tableToolbar: null,
  imageOverlay: null,
}));

export function showNoteEditorProgressStore(next: NoteEditorProgressState): void {
  store.patchState({
    progress: next,
  });
}

export function updateNoteEditorProgressStore(
  message: string | undefined,
  percent: number | undefined,
): void {
  const { progress } = store.getState();
  if (!progress) return;
  store.patchState({
    progress: {
      ...progress,
      message: message !== undefined ? message : progress.message,
      percent: percent !== undefined ? Math.min(100, Math.max(0, percent)) : progress.percent,
    },
  });
}

export function hideNoteEditorProgressStore(id?: string): void {
  const { progress } = store.getState();
  if (!progress || (id && progress.id && progress.id !== id)) return;
  store.patchState({ progress: null });
}

export function syncNoteWorkstreamEditorStore(next: NoteWorkstreamEditorState | null): void {
  store.patchState({
    workstreamEditor: next,
  });
}

export function syncNotePlannerBlocksStore(next: NotePlannerBlocksState | null): void {
  store.patchState({
    plannerBlocks: next,
  });
}

export function openTodoLinkPickerStore(next: TodoLinkPickerState): void {
  store.patchState({
    todoLinkPicker: next,
  });
}

export function closeTodoLinkPickerStore(): void {
  if (!store.getState().todoLinkPicker) return;
  store.patchState({
    todoLinkPicker: null,
  });
}

export function isTodoLinkPickerOpenSnapshot(): boolean {
  return store.getState().todoLinkPicker !== null;
}

export function showEditorTableToolbarStore(next: EditorTableToolbarState): void {
  store.patchState({
    tableToolbar: next,
  });
}

export function hideEditorTableToolbarStore(): void {
  if (!store.getState().tableToolbar) return;
  store.patchState({
    tableToolbar: null,
  });
}

export function showEditorImageOverlayStore(next: EditorImageOverlayState): void {
  store.patchState({
    imageOverlay: next,
  });
}

export function updateEditorImageOverlayStore(patch: Partial<EditorImageOverlayState>): void {
  const { imageOverlay } = store.getState();
  if (imageOverlay) store.patchState({ imageOverlay: { ...imageOverlay, ...patch } });
}

export function hideEditorImageOverlayStore(): void {
  if (!store.getState().imageOverlay) return;
  store.patchState({
    imageOverlay: null,
  });
}

export function resetNoteEditorOverlaysStore(): void {
  store.setState({
    progress: null,
    workstreamEditor: null,
    plannerBlocks: null,
    todoLinkPicker: null,
    tableToolbar: null,
    imageOverlay: null,
  });
}

export const useNoteEditorOverlaysState = store.useStore;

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
