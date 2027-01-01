// A note in a window of its own.
import { withNoteWindow } from '../../services/noteWindowReservation';
import { autoSaveNote } from './autosave';
import { closeNoteOverlay } from './close';
import { appBridge, isNoteEditorViewMode } from './shared';
import { editorState } from './state';
import { createMissingTodosForCurrentNote } from './todoMarkers';
import type { OverlayNoteRecord } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare let _isFocusedMode: boolean;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;

export function updateNoteWindowTitle(note: OverlayNoteRecord | null = null): void {
  const target = note || currentNote;
  if (!_isFocusedMode) return;
  const appName = typeof t === 'function' ? t('app.name') : 'Secretary';
  const untitledText = typeof t === 'function' ? (t('common.untitledNote') || t('common.untitled') || 'Untitled Note') : 'Untitled Note';
  const title = (target?.title || '').trim() || untitledText;
  document.title = `${title} — ${appName}`;
}

export async function openNoteInNewWindow(): Promise<void> {
  if (!currentNote) return;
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
    if (bridge.noteWindow.open(noteIdToOpen, notePathToOpen || '') === false) return; // blocked: the note stays open here
  }
  editorState.overlayStack = []; // Clear overlay stack so popping out closes cleanly in main window without restoring older stack notes
  if (typeof closeNoteOverlay === 'function') {
    await closeNoteOverlay({ skipSave: true, forceCloseAll: true });
  }
}
