import { createExternalStore } from './createExternalStore';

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

const store = createExternalStore<NoteDialogsState>({ shareTab: 'slack' });

export function setShareTabStore(shareTab: ShareTab): void {
  if (store.getState().shareTab === shareTab) return;
  store.patchState({ shareTab });
}

export function resetNoteDialogsStore(): void {
  store.setState({ shareTab: 'slack' });
}

export function useShareTab(): ShareTab {
  return store.useSelector((s) => s.shareTab);
}
