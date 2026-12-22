import { useSyncExternalStore } from 'react';

/**
 * State of the note and todo dialogs in `WorkspaceModals` that is not in a `SecretaryUI` repository.
 * The drafts of the new note and new todo dialogs are in `SecretaryUI.newNoteDraft` and
 * `SecretaryUI.newTodoDraft`; the share and template picker values in `SecretaryUI.shareExport`
 * and `SecretaryUI.templatePicker`.
 */

export type ShareTab = 'slack' | 'email' | 'markdown';

interface NoteDialogsState {
  /** The tab chosen in the share dialog (`#modal-note-share`); the dialog reopens on it. */
  shareTab: ShareTab;
}

const DEFAULT_STATE: NoteDialogsState = { shareTab: 'slack' };

let state: NoteDialogsState = { ...DEFAULT_STATE };
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setShareTabStore(shareTab: ShareTab): void {
  if (state.shareTab === shareTab) return;
  state = { ...state, shareTab };
  notify();
}

export function resetNoteDialogsStore(): void {
  state = { ...DEFAULT_STATE };
  notify();
}

export function useShareTab(): ShareTab {
  return useSyncExternalStore(subscribe, () => state.shareTab, () => state.shareTab);
}
