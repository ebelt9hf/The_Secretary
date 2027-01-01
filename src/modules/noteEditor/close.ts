// Closes the editor, after saving what was changed.
import { closeNoteWindow } from '../../services/noteWindows';
import { editorDocument, isInNoteWindow, listenInNoteDocuments } from '../../services/noteSessions';
import { getScreenMainElement } from '../../store/appChromeStore';
import { openAppModal } from '../../store/modalStore';
import {
  getDateInputElement, getInspectorPanelElement, getMainEditorElement, getNoteEditOverlayElement,
  getOverlayPanelElement, getRecoveredNotesModalElement, getSummaryEditorElement, getTitleInputElement,
  setSelectedNoteCardPath,
} from '../../store/noteEditorHostStore';
import { noteEditorOverlaysStoreBridge } from '../../store/noteEditorOverlaysStore';
import { resetNoteInspectorStore } from '../../store/noteInspectorStore';
import { setCurrentNote } from '../../store/selectionStore';
import { autoSaveNote, clearAutoSave } from './autosave';
import { _dismissDecisionPicker } from './decisionPicker';
import { dismissReloadBanner } from './history';
import { closeLinkNotePicker } from './linkedNotes';
import { closeNestedNoteOverlay } from './nestedNote';
import { openNoteOverlay } from './open';
import { setSaveIndicator } from './saveStatus';
import {
  _hideNoteEditOverlay, appBridge, dailyReviewCtrl, getNoteEditorUI, isNoteEditorViewMode, overlayWin,
  setNoteEditorUI,
} from './shared';
import { editorState } from './state';
import { flushTagEditorInputs, readTagEditor } from './tagEditor';
import { createMissingTodosForCurrentNote } from './todoMarkers';
import type { OverlayCloseProgressController, OverlayNoteRecord } from './types';

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare let activeTab: string;
declare let activeCollabView: string;
declare let editMode: boolean;
declare let lastActiveNoteForTab: Record<string, string | null | undefined>;
declare let _isFocusedMode: boolean;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function updateUrlHash(params?: Record<string, string | null | undefined>): void;
declare function switchTab(tab: string): Promise<void> | void;
declare function renderBoard(): void;
declare function renderPlanner(): void;
declare function renderPlannerInspector(): void;
declare function renderRetroPanel(): void;
declare function renderTeamPanel(): void;
declare function showUnsavedChangesDialog(opts?: Record<string, unknown>): Promise<'cancel' | 'discard' | 'save'>;
declare function unmountAiLane(): void;
declare function hideResizeToolbar(): void;
declare function hideTableToolbar(): void;

export function _tryCloseCurrentWindow(): boolean | void | Promise<boolean> {
  const bridge = appBridge();
  if (bridge?.windowControls?.close) {
    return bridge.windowControls.close();
  }
  if (!window || (!window.opener && !bridge?.isElectron)) return false;
  try {
    window.close();
    return true;
  } catch (e) {
    return false;
  }
}

export function showNoteCloseProgressDialog(message?: string): OverlayCloseProgressController {
  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.showProgress === 'function') {
    const progressId = 'note-close-progress-overlay';
    const titleText = t('editor.closingNoteTitle') || 'Closing note';
    const initialMsg = message || (t('editor.closingNoteMessage') || 'Please wait while the note is being closed...');
    overlaysBridge.showProgress({
      id: progressId,
      className: 'dialog-overlay planner-progress-overlay',
      zIndex: 100010,
      title: titleText,
      message: initialMsg,
      percent: 0,
    });

    let isClosed = false;
    const watchdogTimer = setTimeout(() => {
      if (!isClosed) {
        console.warn('[showNoteCloseProgressDialog] Watchdog timer fired: auto-dismissing note close progress');
        controller.close();
      }
    }, 8000);

    const controller = Object.assign(
      () => controller.close(),
      {
        update(nextMessage?: string, percentage?: number) {
          overlaysBridge.updateProgress(nextMessage || undefined, percentage);
          if (typeof percentage === 'number' && appBridge()?.setProgressBar) {
            try { appBridge()?.setProgressBar?.(Math.min(1, Math.max(0, percentage / 100))); } catch (e) {}
          }
        },
        close() {
          if (isClosed) return;
          isClosed = true;
          clearTimeout(watchdogTimer);
          if (appBridge()?.setProgressBar) {
            try { appBridge()?.setProgressBar?.(-1); } catch (e) {}
          }
          overlaysBridge.hideProgress(progressId);
        }
      }
    );

    return controller;
  }

  const noop = Object.assign(
    () => {},
    {
      update: () => {},
      close: () => {},
    }
  );
  return noop;
}

export async function closeNoteOverlay(forceCloseAll: boolean | { skipSave?: boolean; forceCloseAll?: boolean } = false): Promise<void> {
  if (editorState._noteCloseInProgress) return;
  editorState._noteCloseInProgress = true;

  let progress = null as ReturnType<typeof showNoteCloseProgressDialog> | null;
  let progressTimer: ReturnType<typeof setTimeout> | null = null;

  try {
    flushTagEditorInputs();

    setNoteEditorUI('isBusy', true);
    setSaveIndicator('closing');
    if (typeof unmountAiLane === 'function') {
      unmountAiLane();
    }
    const rightPanel = getInspectorPanelElement();
    if (rightPanel) {
      delete rightPanel.dataset.currentNoteId;
      delete rightPanel.dataset.activeTab;
      delete rightPanel.dataset.aiEnabled;
    }
    resetNoteInspectorStore();
    let skipSave = false;
    let shouldForceCloseAll = false;
    if (typeof forceCloseAll === 'object' && forceCloseAll) {
      skipSave = !!forceCloseAll.skipSave;
      shouldForceCloseAll = !!forceCloseAll.forceCloseAll;
    } else {
      shouldForceCloseAll = !!forceCloseAll;
    }
    if (shouldForceCloseAll) editorState.overlayStack = [];
    closeNestedNoteOverlay();
    hideTableToolbar();
    hideResizeToolbar();
    clearAutoSave();
    editorState.showDecisionPicker = false;
    editorState.decisionPickerQuery = '';
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      editorDocument().removeEventListener('click', _dismissDecisionPicker);
    }
    closeLinkNotePicker();

    // Only run final save if user was in edit mode (not just viewing) AND has unsaved changes AND note still exists
    const wasEditing = !isNoteEditorViewMode();
    const winManifest = overlayWin().manifest;
    const curManifest: OverlayNoteRecord[] = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : (Array.isArray(winManifest) ? winManifest : []);
    const noteStillExists = currentNote?.path ? curManifest.some(m => m.path === currentNote?.path) : true;
    const hasUnsavedChanges = hasUnsavedNoteOverlayChanges();
    const closingNoteRef = currentNote;

    if (wasEditing && !skipSave && hasUnsavedChanges && noteStillExists && closingNoteRef) {
      // Only show progress dialog if save takes longer than 350ms in in-app mode
      if (!_isFocusedMode) {
        progressTimer = setTimeout(() => {
          progress = showNoteCloseProgressDialog((t('editor.closingSaveStep') || 'Saving note...') + (closingNoteRef.title ? ` "${closingNoteRef.title}"...` : '...'));
          if (progress) progress.update(t('editor.closingSaveStep') || 'Saving note...', 40);
        }, 350);
      }
      let closeTimeoutId: ReturnType<typeof setTimeout> | null = null;
      try {
        await Promise.race([
          autoSaveNote({ silent: true, isFinal: true, noteToSave: closingNoteRef }),
          new Promise<void>(resolve => { closeTimeoutId = setTimeout(resolve, 4000); })
        ]);
      } catch (err) {
        console.warn('Save failed during overlay close:', err);
      } finally {
        if (closeTimeoutId) clearTimeout(closeTimeoutId);
      }
      if (progressTimer) {
        clearTimeout(progressTimer);
        progressTimer = null;
      }
    }

    // Auto-create missing todos in background
    try {
      createMissingTodosForCurrentNote().catch(() => {});
    } catch (e) {
      console.warn('Auto-create todos failed', e);
    }
    dismissReloadBanner();

    if (editorState.overlayStack.length > 0) {
      const prevPath = editorState.overlayStack.pop();
      await openNoteOverlay(prevPath, null, null, true);
      return;
    }

    if (isInNoteWindow()) {
      editMode = false;
      closeNoteWindow();
      setCurrentNote(null);
      return;
    }
    if (!_isFocusedMode) {
      _hideNoteEditOverlay();
      setSelectedNoteCardPath('');
    }
    editMode = false;
    setCurrentNote(null);
    if (typeof lastActiveNoteForTab !== 'undefined') {
      lastActiveNoteForTab[activeTab] = null;
    }

    const drCtrl = dailyReviewCtrl();
    if (drCtrl && typeof activeTab !== 'undefined' && activeTab === 'daily-review') {
      if (drCtrl.currentStep === 5 && typeof drCtrl.mountStep5NoteEditor === 'function') {
        drCtrl.mountStep5NoteEditor();
      } else if (drCtrl.currentStep === 4) {
        if (drCtrl.activeNotePath && typeof drCtrl.selectNoteForReview === 'function') {
          drCtrl.selectNoteForReview(drCtrl.activeNotePath);
        } else if (typeof drCtrl.mountStep3NoteEditor === 'function') {
          drCtrl.mountStep3NoteEditor();
        }
      }
    }

    const collabReturn = (window._collabReturnContext && (window._collabReturnContext as { restore?: boolean }).restore)
      ? (window._collabReturnContext as { restore?: boolean; collabView?: string; collaboratorName?: string })
      : null;
    window._collabReturnContext = null;

    if (collabReturn) {
      if (typeof switchTab === 'function') await switchTab('team');
      if (typeof activeCollabView !== 'undefined') {
        activeCollabView = collabReturn.collabView || 'team';
      }
      if (typeof renderTeamPanel === 'function') renderTeamPanel();
      if (collabReturn.collaboratorName && typeof window.showCollaboratorModal === 'function') {
        const collabName = collabReturn.collaboratorName;
        setTimeout(() => {
          window.showCollaboratorModal?.(collabName);
        }, 0);
      }
    }

    updateUrlHash();
    if (_isFocusedMode) {
      editorDocument().title = (typeof t === 'function' ? t('app.name') : 'Secretary');
      const closed = _tryCloseCurrentWindow();
      if (!closed || !appBridge()?.isElectron) {
        _isFocusedMode = false;
        editorDocument().body.classList.remove('focused-note-mode');
        editorDocument().body.style.overflow = '';
        const screenMain = getScreenMainElement();
        if (screenMain) screenMain.style.overflow = '';
        _hideNoteEditOverlay();
        setSelectedNoteCardPath('');
        if (typeof renderBoard === 'function') {
          renderBoard();
        }
        if (activeTab === 'planner') {
          if (typeof renderPlanner === 'function') renderPlanner();
          if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
        }
      }
    } else {
      if (activeTab === 'notes' || activeTab === 'todos') {
        renderBoard();
      } else if (activeTab === 'planner') {
        if (typeof renderPlanner === 'function') renderPlanner();
        if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
      } else if (activeTab === 'retro' && typeof renderRetroPanel === 'function') {
        renderRetroPanel();
      }
    }
  } finally {
    if (progressTimer) clearTimeout(progressTimer);
    if (progress) progress.close();
    setNoteEditorUI('isBusy', false);
    setSaveIndicator('');
    editorState._noteCloseInProgress = false;
  }
  if (typeof window !== 'undefined' && window._restoreRecoveredNotesModalOnClose) {
    window._restoreRecoveredNotesModalOnClose = false;
    if (getRecoveredNotesModalElement()) openAppModal('recovered-notes-modal');
  }
  if (window.syncFloatingChatContext) window.syncFloatingChatContext();
}

export function _noteArraysEqual(a: unknown, b: unknown): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function hasUnsavedNoteOverlayChanges(): boolean {
  if (editorState._isNoteLoading || !currentNote || editorState.isDeleting) return false;
  if (isNoteEditorViewMode()) return false;

  const titleEl = getTitleInputElement();
  const dateEl = getDateInputElement();
  const title = (titleEl ? titleEl.value : String(getNoteEditorUI('title') || '')).trim();
  const date = (dateEl ? dateEl.value : String(getNoteEditorUI('date') || '')).trim();
  const groupTags = readTagEditor('editor-group');
  const majorTags = readTagEditor('editor-major');
  const topicTags = readTagEditor('editor-topic');
  const extraTags = readTagEditor('editor-extra');
  const ta = getMainEditorElement();
  const rawHTML = ta ? ta.innerHTML : '<p></p>';
  const cleanMainHTML = typeof window.cleanHtmlBeforeSave === 'function' ? window.cleanHtmlBeforeSave(rawHTML) : rawHTML;
  const currentCleanHTML = typeof window.cleanHtmlBeforeSave === 'function' ? window.cleanHtmlBeforeSave(currentNote.mainHTML || '<p></p>') : (currentNote.mainHTML || '<p></p>');

  const summaryEl = getSummaryEditorElement();
  const summary = summaryEl ? summaryEl.innerHTML : '';

  if (title !== (currentNote.title || '')) return true;
  if (date !== (currentNote.date || '')) return true;
  if (!_noteArraysEqual(groupTags, currentNote.group_tags || [])) return true;
  if (!_noteArraysEqual(majorTags, currentNote.major_topic_tags || [])) return true;
  if (!_noteArraysEqual(topicTags, currentNote.topic_tags || [])) return true;
  if (!_noteArraysEqual(extraTags, currentNote.extra_tags || [])) return true;
  if (summary !== (currentNote.summary || '')) return true;
  return cleanMainHTML.trim() !== currentCleanHTML.trim();
}

export async function requestCloseNoteOverlay(options: { forceCloseAll?: boolean } = {}): Promise<void> {
  if (editorState._noteCloseInProgress) return;
  const forceCloseAll = !!options.forceCloseAll;
  if (!hasUnsavedNoteOverlayChanges()) {
    await closeNoteOverlay(forceCloseAll);
    return;
  }

  const choice = await showUnsavedChangesDialog();
  if (choice === 'save') {
    await closeNoteOverlay(forceCloseAll);
  } else if (choice === 'discard') {
    await closeNoteOverlay({ forceCloseAll, skipSave: true });
  }
}

// Track whether a mousedown started inside the overlay panel to prevent
// text-selection drags from accidentally closing the overlay.
let _overlayPanelMouseDown = false;
listenInNoteDocuments('mousedown', (e: MouseEvent) => {
  const target = e.target as Node | null;
  const panel = getOverlayPanelElement();
  _overlayPanelMouseDown = !!(panel && target && panel.contains(target));
  
  // Prevent toolbar formatting buttons from stealing focus from contenteditable editor
  const btn = (target as Element | null)?.closest?.('.fmt-btn');
  if (btn) {
    e.preventDefault();
  }
}, true);

export function overlayBackdropClick(e: Event): void {
  if (e.target === getNoteEditOverlayElement() && !_overlayPanelMouseDown) {
    requestCloseNoteOverlay({ forceCloseAll: true });
  }
  _overlayPanelMouseDown = false;
}

if (typeof window !== 'undefined') {
  overlayWin().overlayBackdropClick = overlayBackdropClick;
}
