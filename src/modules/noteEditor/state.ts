// What the note editor remembers while it is open. The window shows the same values under the same names.
import type { NoteInspectorTabId } from '../../types/secretary';

export const editorState = {
  _autoSaveTimer: null as ReturnType<typeof setTimeout> | null,
  _autoSaveMaxWaitTimer: null as ReturnType<typeof setTimeout> | null,
  _editorInputRefreshTimer: null as ReturnType<typeof setTimeout> | null,
  _lastImageStripSignature: '' as string | null,
  _activeSavePromise: null as Promise<boolean> | null,
  overlayStack: [] as Array<string | null | undefined>,
  activeInspectorTab: 'A' as NoteInspectorTabId,
  showDecisionPicker: false,
  decisionPickerQuery: '',
  _activeOpenNotePath: null as string | null,
  _activeOpenNotePromise: null as Promise<void> | null,
  _isNoteLoading: false,
  _lastNoteOpenedAt: 0,
  _noteCloseInProgress: false,
  _lastFocusedEditor: null as HTMLElement | null,
  // From the former split view. Still on the window, but the app no longer reads them.
  paneEditorOn: true,
  panePreviewOn: false,
  currentNestedNotePath: null as string | null,
};
