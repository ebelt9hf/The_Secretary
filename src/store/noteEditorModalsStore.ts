import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type {
  NoteEditorModalsBridge,
  NoteHistoryState,
  RecoveredBlocPickerState,
  RecoveredNotesModalState,
  TemplatePickerState,
} from '../types/secretary';

export interface NoteEditorModalsStoreState {
  templatePicker: TemplatePickerState | null;
  noteHistory: NoteHistoryState | null;
  recoveredNotes: RecoveredNotesModalState | null;
  recoveredBlocPicker: RecoveredBlocPickerState | null;
}

let state: NoteEditorModalsStoreState = {
  templatePicker: null,
  noteHistory: null,
  recoveredNotes: null,
  recoveredBlocPicker: null,
};

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function syncTemplatePickerStore(next: TemplatePickerState | null): void {
  state = {
    ...state,
    templatePicker: next,
  };
  notify();
}

export function syncNoteHistoryStore(next: NoteHistoryState | null): void {
  state = {
    ...state,
    noteHistory: next,
  };
  notify();
}

export function syncRecoveredNotesStore(next: RecoveredNotesModalState | null): void {
  state = {
    ...state,
    recoveredNotes: next,
  };
  notify();
}

export function syncRecoveredBlocPickerStore(next: RecoveredBlocPickerState | null): void {
  state = {
    ...state,
    recoveredBlocPicker: next,
  };
  notify();
}

export function resetNoteEditorModalsStore(): void {
  state = {
    templatePicker: null,
    noteHistory: null,
    recoveredNotes: null,
    recoveredBlocPicker: null,
  };
  notify();
}

export function useNoteEditorModalsState(): NoteEditorModalsStoreState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

function flushSyncModalsCall(fn: () => void): void {
  try {
    flushSync(fn);
  } catch {
    fn();
  }
}

export const noteEditorModalsStoreBridge: NoteEditorModalsBridge = {
  syncTemplatePicker: (next: TemplatePickerState | null) =>
    flushSyncModalsCall(() => syncTemplatePickerStore(next)),
  syncNoteHistory: (next: NoteHistoryState | null) =>
    flushSyncModalsCall(() => syncNoteHistoryStore(next)),
  syncRecoveredNotes: (next: RecoveredNotesModalState | null) =>
    flushSyncModalsCall(() => syncRecoveredNotesStore(next)),
  syncRecoveredBlocPicker: (next: RecoveredBlocPickerState | null) =>
    flushSyncModalsCall(() => syncRecoveredBlocPickerStore(next)),
};
