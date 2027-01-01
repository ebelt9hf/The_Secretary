// What the note editor remembers while it is open, for each open note. The window shows the same values under the same names.
import { perNote } from '../../services/noteSessions';
import type { NoteInspectorTabId } from '../../types/secretary';
import type { OverlaySaveErrorInfo } from './types';

const createEditorState = () => ({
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
  saveRetryCount: 0,
  saveRetryTimer: null as ReturnType<typeof setTimeout> | null,
  lastSaveError: null as OverlaySaveErrorInfo | null,
  lastSelfSavedAt: 0,
  isDeleting: false,
  editMode: false,
  metadataCollapsed: false,
});

export type EditorState = ReturnType<typeof createEditorState>;
const states = perNote<EditorState>(createEditorState);

/** Always the state of the note that the code now works for. */
export const editorState = new Proxy({} as EditorState, {
  get: (_target, key) => Reflect.get(states.get(), key),
  set: (_target, key, value) => Reflect.set(states.get(), key, value),
  has: (_target, key) => Reflect.has(states.get(), key),
});
