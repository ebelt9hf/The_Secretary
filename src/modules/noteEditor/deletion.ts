// Deletes the open note.
import { setNotes } from '../../store/domain/notesStore';
import { changePlannerEvent } from '../../store/domain/plannerDataStore';
import { changeTodo } from '../../store/domain/todosStore';
import { noteEditorOverlaysStoreBridge } from '../../store/noteEditorOverlaysStore';
import { setCurrentNote } from '../../store/selectionStore';
import { autoSaveNote, clearAutoSave } from './autosave';
import { _tryCloseCurrentWindow } from './close';
import { _hideNoteEditOverlay, appBridge, overlayGlobal, setNoteEditorUI } from './shared';
import type {
  OverlayNoteRecord, OverlayPlannerEvent, OverlayProgressController, OverlaySnapshotItem, OverlayTodoRecord,
} from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare const todosManifest: OverlayTodoRecord[];
declare const plannerEvents: OverlayPlannerEvent[];
declare let editMode: boolean;
declare let _isFocusedMode: boolean;
declare const StorageAPI: {
  _deleteNoteTier1?: (id: string, path: string) => Promise<void>;
  moveToTrash: (path: string, meta?: Record<string, unknown>) => Promise<void>;
  readNoteContent: (path: string) => Promise<string>;
  writeNoteContent: (path: string, html: string) => Promise<void>;
  deleteNoteContent: (path: string) => Promise<void>;
  writeAsset?: (relPath: string, dataUrl: string) => Promise<void>;
  readAsset?: (relPath: string) => Promise<string | null>;
  on?: (event: string, cb: (e: any) => void) => void;
  saveSnapshot?: (path: string, html: string, reason?: string) => Promise<void>;
  listSnapshots: (path: string) => Promise<OverlaySnapshotItem[]>;
  restoreSnapshot: (path: string, snapshotId: string) => Promise<string>;
  getNoteFromCache: (path: string) => string | null | undefined;
};
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function broadcastSync(msg: Record<string, unknown>): void;
declare function isFocusedNoteWindow(): boolean;
declare function renderBoard(): void;
declare function renderPlanner(): void;
declare function renderPlannerInspector(): void;
declare function savePlanner(): Promise<void>;
declare function saveTodosManifest(): Promise<void>;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;

export let _isDeleting = false;
if (typeof window !== 'undefined') window._isDeleting = false;
if (typeof globalThis !== 'undefined') overlayGlobal()._isDeleting = false;

export function showNoteDeletionProgress(noteName?: string): OverlayProgressController {
  if (typeof document === 'undefined' || !document.createElement) {
    return Object.assign(() => {}, { update: () => {} });
  }

  const titleText = typeof t === 'function' ? (t('trash.deletingNote') || 'Deleting note...') : 'Deleting note...';
  const msgText = noteName ? String(noteName) : '';
  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.showProgress === 'function') {
    const progressId = 'note-deletion-progress-overlay';
    overlaysBridge.showProgress({
      id: progressId,
      className: 'dialog-overlay planner-progress-overlay note-deletion-progress-overlay',
      zIndex: 99999,
      title: titleText,
      message: msgText,
      percent: 30,
    });
    if (appBridge()?.setProgressBar) {
      try { appBridge()?.setProgressBar?.(0.3); } catch (e) {}
    }
    let isClosed = false;
    const closeFn: OverlayProgressController = Object.assign(
      () => {
        if (isClosed) return;
        isClosed = true;
        clearTimeout(watchdogTimer);
        if (appBridge()?.setProgressBar) {
          try { appBridge()?.setProgressBar?.(-1); } catch (e) {}
        }
        overlaysBridge.hideProgress(progressId);
      },
      {
        update: (pct?: number) => {
          if (typeof pct === 'number') {
            const clamped = Math.min(100, Math.max(0, pct));
            overlaysBridge.updateProgress(undefined, clamped);
            if (appBridge()?.setProgressBar) {
              try { appBridge()?.setProgressBar?.(clamped / 100); } catch (e) {}
            }
          }
        },
        close: () => {
          closeFn();
        },
      }
    );
    const watchdogTimer = setTimeout(() => {
      if (!isClosed) {
        console.warn('[showNoteDeletionProgress] Watchdog timer fired: auto-dismissing note deletion progress');
        closeFn();
      }
    }, 8000);
    return closeFn;
  }

  const noop: OverlayProgressController = Object.assign(
    () => {},
    {
      update: () => {},
      close: () => {},
    }
  );
  return noop;
}
if (typeof window !== 'undefined') window.showNoteDeletionProgress = showNoteDeletionProgress;
if (typeof globalThis !== 'undefined') overlayGlobal().showNoteDeletionProgress = showNoteDeletionProgress;

export async function deleteCurrentNote(): Promise<void> {
  if (!currentNote?.path) return;
  const name = currentNote.title || currentNote.path;
  const confirmed = await showConfirmDialog(t('confirm.deleteNote', { name }), { isDanger: true, confirmLabel: t('common.delete') || 'Delete' });
  if (!confirmed || !currentNote?.path) return;

  // The trash should hold what was typed last too
  await autoSaveNote({ silent: true });
  if (!currentNote?.path) return;

  _isDeleting = true;
  if (typeof window !== 'undefined') window._isDeleting = true;
  if (typeof globalThis !== 'undefined') overlayGlobal()._isDeleting = true;
  clearAutoSave();

  const deletedId = currentNote.id || '';
  const deletedPath = currentNote.path;
  const deletedTitle = currentNote.title || name;
  const deletedContent = currentNote.originalHTML || currentNote.mainHTML || '';

  const isDedicatedNoteWindow = (typeof isFocusedNoteWindow === 'function' ? isFocusedNoteWindow() : _isFocusedMode) ||
    (typeof document !== 'undefined' && document.body?.classList?.contains('focused-note-mode')) ||
    (typeof document !== 'undefined' && document.body?.classList?.contains('note-window-standalone'));

  let progressController: OverlayProgressController | null = null;

  // Instant visual feedback / dismissal
  if (isDedicatedNoteWindow) {
    let hidden = false;
    if (window.AppBridge?.windowControls?.hide) {
      try {
        window.AppBridge.windowControls.hide();
        hidden = true;
      } catch (e) {}
    }
    if (!hidden) {
      progressController = showNoteDeletionProgress(deletedTitle);
      setNoteEditorUI('isPanelFaded', true);
    }
  } else {
    _hideNoteEditOverlay();
    editMode = false;
    toast(t('trash.noteMovedToTrash') || t('common.noteDeleted'));
  }

  // 1. Immediately delete from Tier 1 (RAM & IDB)
  try {
    if (typeof StorageAPI !== 'undefined' && StorageAPI._deleteNoteTier1 && deletedId) {
      await StorageAPI._deleteNoteTier1(deletedId, deletedPath);
    }
  } catch (e) {}

  // 2. Immediately remove from manifest in memory
  const normDeleted = deletedPath ? String(deletedPath).replace(/\\/g, '/') : '';
  const idx = manifest.findIndex(m => m && (
    (deletedId && m.id === deletedId) ||
    m.path === deletedPath ||
    (m.path && normDeleted && String(m.path).replace(/\\/g, '/') === normDeleted)
  ));
  if (idx >= 0) setNotes([...manifest.slice(0, idx), ...manifest.slice(idx + 1)]);

  // 3. Immediately clean up plannerEvents in memory
  let plannerChanged = false;
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    plannerEvents.forEach(pe => {
      if (!pe) return;
      if (deletedId && String(pe.noteId || '').trim() === deletedId) {
        changePlannerEvent(pe, { noteId: '' });
        plannerChanged = true;
      }
      if (deletedId && Array.isArray(pe.linkedNoteIds) && pe.linkedNoteIds.includes(deletedId)) {
        changePlannerEvent(pe, { linkedNoteIds: pe.linkedNoteIds.filter(id => id !== deletedId) });
        plannerChanged = true;
      }
    });
  }
  if (plannerChanged) {
    if (typeof savePlanner === 'function') savePlanner().catch(() => {});
    if (typeof renderPlanner === 'function') renderPlanner();
    if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
  }

  // 4. Immediately clean up todosManifest in memory
  let todosChanged = false;
  if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
    todosManifest.forEach(td => {
      if (!td) return;
      if (deletedId && String(td.noteId || '').trim() === deletedId) {
        changeTodo(td, { noteId: '' });
        todosChanged = true;
      }
      if (deletedId && Array.isArray(td.linkedNoteIds) && td.linkedNoteIds.includes(deletedId)) {
        changeTodo(td, { linkedNoteIds: td.linkedNoteIds.filter(id => id !== deletedId) });
        todosChanged = true;
      }
    });
  }
  if (todosChanged && typeof saveTodosManifest === 'function') {
    saveTodosManifest().catch(() => {});
  }

  // 5. Broadcast NOTE_DELETED immediately across windows
  broadcastSync({ type: 'NOTE_DELETED', noteId: deletedId, path: deletedPath });

  // 6. Reset current note and render views
  setCurrentNote(null);
  editMode = false;
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof renderPlanner === 'function') renderPlanner();

  if (progressController) progressController.update(70);

  // 7. Background persistence & window closure (bounded with 3s timeout)
  let deletePersistTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    await Promise.race([
      (async () => {
        await StorageAPI.moveToTrash(deletedPath, { title: deletedTitle, content: deletedContent });
        await saveManifest({ force: true });
      })(),
      new Promise<void>(resolve => {
        deletePersistTimer = setTimeout(resolve, 3000);
      })
    ]);
  } catch(e) {
    console.warn('[deleteCurrentNote] Background trash persistence warning:', e);
  } finally {
    if (deletePersistTimer) clearTimeout(deletePersistTimer);
    if (progressController) {
      progressController.update(100);
      progressController();
    }
    _isDeleting = false;
    if (typeof window !== 'undefined') window._isDeleting = false;
    if (typeof globalThis !== 'undefined') overlayGlobal()._isDeleting = false;
    if (isDedicatedNoteWindow) {
      if (appBridge()?.setProgressBar) {
        try { appBridge()?.setProgressBar?.(-1); } catch (e) {}
      }
      _tryCloseCurrentWindow();
    }
  }
}
