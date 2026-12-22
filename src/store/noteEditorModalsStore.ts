import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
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

const store = createExternalStore<NoteEditorModalsStoreState>({
  templatePicker: null,
  noteHistory: null,
  recoveredNotes: null,
  recoveredBlocPicker: null,
});

export function syncTemplatePickerStore(next: TemplatePickerState | null): void {
  store.patchState({ templatePicker: next });
}

export function syncNoteHistoryStore(next: NoteHistoryState | null): void {
  store.patchState({ noteHistory: next });
}

export function syncRecoveredNotesStore(next: RecoveredNotesModalState | null): void {
  store.patchState({ recoveredNotes: next });
}

export function syncRecoveredBlocPickerStore(next: RecoveredBlocPickerState | null): void {
  store.patchState({ recoveredBlocPicker: next });
}

export function resetNoteEditorModalsStore(): void {
  store.setState({
    templatePicker: null,
    noteHistory: null,
    recoveredNotes: null,
    recoveredBlocPicker: null,
  });
}

export const useNoteEditorModalsState = store.useStore;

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
