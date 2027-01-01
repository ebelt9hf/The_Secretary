// A note in a window of its own.
import { getNoteEditorHost } from '../../store/noteEditorHostStore';
import { canShareNoteWindows, moveNoteToWindow } from '../../services/noteWindows';
import { editorDocument, getMainNoteSession, getNoteSession, isInNoteWindow, runInNoteSession } from '../../services/noteSessions';
import { withNoteWindow } from '../../services/noteWindowReservation';
import { autoSaveNote } from './autosave';
import { closeNoteOverlay } from './close';
import { appBridge, isNoteEditorViewMode, setNoteEditorUI } from './shared';
import { editorState } from './state';
import { createMissingTodosForCurrentNote } from './todoMarkers';
import type { OverlayNoteRecord } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare let _isFocusedMode: boolean;
declare const activeTab: string;
declare const lastActiveNoteForTab: Record<string, string | null | undefined>;
declare function updateUrlHash(): void;
declare function renderBoard(): void;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;

export function updateNoteWindowTitle(note: OverlayNoteRecord | null = null): void {
  const target = note || currentNote;
  if (!_isFocusedMode && !isInNoteWindow()) return;
  const appName = typeof t === 'function' ? t('app.name') : 'Secretary';
  const untitledText = typeof t === 'function' ? (t('common.untitledNote') || t('common.untitled') || 'Untitled Note') : 'Untitled Note';
  const title = (target?.title || '').trim() || untitledText;
  editorDocument().title = `${title} — ${appName}`;
}

export async function openNoteInNewWindow(): Promise<void> {
  if (!currentNote) return;
  // The daily review shows the editor in its own page: the note stays there, locked
  if (canShareNoteWindows() && getNoteEditorHost() === 'overlay') {
    if (isInNoteWindow()) return;
    editorState.overlayStack = [];
    setNoteEditorUI('isBackVisible', false);
    setNoteEditorUI('isNewWindowVisible', false);
    const session = getNoteSession();
    if (!moveNoteToWindow()) {
      toast(t('common.windowBlocked'), true); // the note stays open here
      return;
    }
    runInNoteSession(session, () => {
      updateNoteWindowTitle();
      appBridge()?.noteWindow?.notifyActiveNote?.(currentNote?.id, currentNote?.path);
    });
    runInNoteSession(getMainNoteSession(), () => {
      lastActiveNoteForTab[activeTab] = null;
      updateUrlHash();
      renderBoard();
    });
    return;
  }
  await withNoteWindow(saveAndMoveNoteToWindow, { isRequested: true });
}

async function saveAndMoveNoteToWindow(): Promise<void> {
  if (!currentNote) return;

  const wasEditing = !isNoteEditorViewMode();
  if (wasEditing || !currentNote.path) {
    const saveOk = await autoSaveNote({ silent: true, isFinal: true });
    if (!saveOk) {
      toast(t('common.saveFailed', { message: t('editor.saveBeforeWindow') }), true);
      return;
    }
    // Auto-create any missing todos that were embedded as markers in the note
    try { await createMissingTodosForCurrentNote(); } catch (e) { console.warn('Auto-create todos failed', e); }
  }

  const noteIdToOpen = currentNote.id;
  const notePathToOpen = currentNote.path;

  const bridge = appBridge();
  if (bridge?.noteWindow?.open && (noteIdToOpen || notePathToOpen)) {
    if (bridge.noteWindow.open(noteIdToOpen, notePathToOpen || '') === false) {
      toast(t('common.windowBlocked'), true); // the note stays open here
      return;
    }
  }
  editorState.overlayStack = []; // Clear overlay stack so popping out closes cleanly in main window without restoring older stack notes
  if (typeof closeNoteOverlay === 'function') {
    await closeNoteOverlay({ skipSave: true, forceCloseAll: true });
  }
}
