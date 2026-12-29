// Saves the open note, by itself while typing and again after an error.
import { changeNote } from '../../store/domain/notesStore';
import { changePlannerEvent } from '../../store/domain/plannerDataStore';
import {
  getDateInputElement, getMainEditorElement, getSummaryEditorElement, getTitleInputElement,
} from '../../store/noteEditorHostStore';
import { setCurrentNote } from '../../store/selectionStore';
import { hasUnsavedNoteOverlayChanges } from './close';
import { _isDeleting } from './deletion';
import { processAndExternalizeImages } from './images';
import { renderInspectorPanel } from './inspector';
import { updateNoteWindowTitle } from './noteWindow';
import { classifySaveError, getNextRetryDelayMs, setSaveIndicator } from './saveStatus';
import { appBridge, dailyReviewCtrl, getNoteEditorUI, overlayGlobal, overlayWin, setNoteEditorUI } from './shared';
import { editorState } from './state';
import { flushTagEditorInputs, readTagEditor } from './tagEditor';
import { createMissingTodosForCurrentNote } from './todoMarkers';
import type {
  OverlayNoteRecord, OverlayPlannerEvent, OverlaySaveChanges, OverlaySaveErrorInfo, OverlaySnapshotItem,
} from './types';

declare let _isFocusedMode: boolean;
declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare const plannerEvents: OverlayPlannerEvent[];
declare let activeTab: string;
declare let lastActiveNoteForTab: Record<string, string | null | undefined>;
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
declare function formatLocalDateValue(d: Date): string;
declare function generateNoteId(): string;
declare function getCanonicalNotePath(noteOrId: OverlayNoteRecord | string): string;
declare function upsertManifest(note: OverlayNoteRecord): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function rebuildIndexHTML(): Promise<void>;
declare function buildNewNoteHTML(note: OverlayNoteRecord): string;
declare function applyNoteEdits(originalHtml: string | null | undefined, changes: OverlaySaveChanges): string;
declare function broadcastSync(msg: Record<string, unknown>): void;
declare function notifyDailyReviewNoteChanged(path?: string | null, opts?: Record<string, unknown>): void;
declare function renderBoard(): void;
declare function renderFilterChips(): void;
declare function renderPlanner(): void;
declare function renderRetroPanel(): void;
declare function savePlanner(): Promise<void>;
declare function updateNoteInCollabIndex(noteOrPath: OverlayNoteRecord | string): Promise<void> | void;

export const AUTOSAVE_DEBOUNCE_MS = 2000;
export const AUTOSAVE_MAX_WAIT_MS = 15000;

export function scheduleAutoSave(): void {
  if (editorState._autoSaveTimer) {
    clearTimeout(editorState._autoSaveTimer);
    editorState._autoSaveTimer = null;
  }

  if (!editorState._autoSaveMaxWaitTimer) {
    editorState._autoSaveMaxWaitTimer = setTimeout(() => {
      editorState._autoSaveMaxWaitTimer = null;
      if (editorState._autoSaveTimer) {
        clearTimeout(editorState._autoSaveTimer);
        editorState._autoSaveTimer = null;
      }
      const autoSaveFn = (typeof globalThis !== 'undefined' && typeof overlayGlobal().autoSaveNote === 'function')
        ? (overlayGlobal().autoSaveNote as typeof autoSaveNote)
        : autoSaveNote;
      Promise.resolve(autoSaveFn({ silent: true })).catch(() => {});
    }, AUTOSAVE_MAX_WAIT_MS);
  }

  editorState._autoSaveTimer = setTimeout(() => {
    editorState._autoSaveTimer = null;
    if (editorState._autoSaveMaxWaitTimer) {
      clearTimeout(editorState._autoSaveMaxWaitTimer);
      editorState._autoSaveMaxWaitTimer = null;
    }
    const autoSaveFn = (typeof globalThis !== 'undefined' && typeof overlayGlobal().autoSaveNote === 'function')
      ? (overlayGlobal().autoSaveNote as typeof autoSaveNote)
      : autoSaveNote;
    Promise.resolve(autoSaveFn({ silent: true })).catch(() => {});
  }, AUTOSAVE_DEBOUNCE_MS);
}

export function clearAutoSave(): void {
  if (editorState._autoSaveTimer) { clearTimeout(editorState._autoSaveTimer); editorState._autoSaveTimer = null; }
  if (editorState._autoSaveMaxWaitTimer) { clearTimeout(editorState._autoSaveMaxWaitTimer); editorState._autoSaveMaxWaitTimer = null; }
  if (typeof _noteSaveRetryTimer !== 'undefined' && _noteSaveRetryTimer) {
    clearTimeout(_noteSaveRetryTimer);
    _noteSaveRetryTimer = null;
  }
  _noteSaveRetryCount = 0;
  _lastNoteSaveError = null;
}

if (typeof window !== 'undefined') {
  window.scheduleAutoSave = scheduleAutoSave;
  window.scheduleAutosave = scheduleAutoSave;
  window.clearAutoSave = clearAutoSave;
}
if (typeof globalThis !== 'undefined') {
  overlayGlobal().clearAutoSave = clearAutoSave;
}

export let _noteSaveRetryCount = 0;
let _noteSaveRetryTimer: ReturnType<typeof setTimeout> | null = null;
export let _lastNoteSaveError: OverlaySaveErrorInfo | null = null;
let _lastNoteSelfSavedAt = 0;
if (typeof window !== 'undefined') window._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;
if (typeof globalThis !== 'undefined') overlayGlobal()._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;

export async function autoSaveNote(options: { silent?: boolean; isFinal?: boolean; noteToSave?: OverlayNoteRecord | null } = {}): Promise<boolean> {
  if (typeof _isDeleting !== 'undefined' && _isDeleting) return true;
  while (editorState._activeSavePromise) {
    let waitTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      await Promise.race([
        editorState._activeSavePromise,
        new Promise<void>(resolve => {
          waitTimer = setTimeout(resolve, 5000);
        })
      ]);
    } catch (e) {} finally {
      if (waitTimer) clearTimeout(waitTimer);
    }
  }
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  editorState._activeSavePromise = Promise.race([
    _executeAutoSaveNote(options),
    new Promise<boolean>((_, reject) => {
      saveTimer = setTimeout(() => reject(new Error('autoSaveNote timeout')), 45000);
    })
  ]).finally(() => {
    if (saveTimer) clearTimeout(saveTimer);
  });
  try {
    return await editorState._activeSavePromise;
  } catch (err: unknown) {
    console.warn('[autoSaveNote] Save bounded timeout or error:', err);
    if (!options?.silent && typeof setSaveIndicator === 'function') {
      const errorInfo = typeof classifySaveError === 'function'
        ? classifySaveError(err)
        : { type: 'unknown', message: (err as { message?: string })?.message || 'Save timeout', isNetwork: false };
      setSaveIndicator('error', { errorInfo, retryCount: _noteSaveRetryCount });
    }
    return false;
  } finally {
    editorState._activeSavePromise = null;
  }
}

export async function _executeAutoSaveNote({ silent = false, isFinal = false, noteToSave = null }: { silent?: boolean; isFinal?: boolean; noteToSave?: OverlayNoteRecord | null } = {}): Promise<boolean> {
  if (editorState._isNoteLoading || (typeof _isDeleting !== 'undefined' && _isDeleting)) return true;
  const activeNote = noteToSave || currentNote;
  if (!activeNote) return true;

  // Do not overwrite note if editing is locked in Daily Review due to being open in another window
  if (dailyReviewCtrl()?.isCurrentNoteLocked?.(activeNote.path)) {
    return false;
  }

  // Fast return if not a final save and no unsaved changes exist
  if (!isFinal && !hasUnsavedNoteOverlayChanges()) {
    if (!silent) setSaveIndicator('');
    return true;
  }

  flushTagEditorInputs();
  const isSavingCurrentDOM = !noteToSave || (currentNote && currentNote.path === noteToSave.path && currentNote.id === noteToSave.id);
  const ta = isSavingCurrentDOM ? getMainEditorElement() : null;
  if (ta) {
    ta.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(chk => {
      chk.toggleAttribute('checked', chk.checked);
    });
  }
  let mainHTML = ta ? (typeof window.cleanHtmlBeforeSave === 'function' ? window.cleanHtmlBeforeSave(ta.innerHTML) : ta.innerHTML) : (activeNote.mainHTML || '<p></p>');
  const summaryEl = isSavingCurrentDOM ? getSummaryEditorElement() : null;
  if (summaryEl) {
    summaryEl.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(chk => {
      chk.toggleAttribute('checked', chk.checked);
    });
  }
  let summaryHTML = summaryEl ? summaryEl.innerHTML : (activeNote.summary || '');

  // Process & externalize base64 images so note HTML file stays lightweight
  mainHTML = await processAndExternalizeImages(mainHTML);
  summaryHTML = await processAndExternalizeImages(summaryHTML);

  const titleEl = isSavingCurrentDOM ? getTitleInputElement() : null;
  const dateEl = isSavingCurrentDOM ? getDateInputElement() : null;
  let titleVal = isSavingCurrentDOM ? ((titleEl ? titleEl.value : String(getNoteEditorUI('title') || '')).trim() || activeNote.title || '') : (activeNote.title || '');
  let dateVal  = isSavingCurrentDOM ? ((dateEl ? dateEl.value : String(getNoteEditorUI('date') || '')).trim()  || activeNote.date  || '') : (activeNote.date || '');

  if (!titleVal) titleVal = typeof t === 'function' ? t('common.untitledNote') : 'Untitled Note';
  if (!dateVal)  dateVal  = formatLocalDateValue(new Date());

  const changes: OverlaySaveChanges & {
    title: string;
    date: string;
    workstream: string;
    group_tags: readonly string[];
    major_topic_tags: readonly string[];
    topic_tags: readonly string[];
    extra_tags: readonly string[];
    mainHTML: string;
    summary: string;
  } = {
    title:             titleVal,
    date:              dateVal,
    workstream:        activeNote.workstream || '',
    group_tags:        isSavingCurrentDOM ? readTagEditor('editor-group') : (activeNote.group_tags || []),
    major_topic_tags:  isSavingCurrentDOM ? readTagEditor('editor-major') : (activeNote.major_topic_tags || []),
    topic_tags:        isSavingCurrentDOM ? readTagEditor('editor-topic') : (activeNote.topic_tags || []),
    extra_tags:        isSavingCurrentDOM ? readTagEditor('editor-extra') : (activeNote.extra_tags || []),
    mainHTML,
    summary:           summaryHTML,
  };
  if (Object.prototype.hasOwnProperty.call(activeNote, 'reviewed')) {
    changes.reviewed = activeNote.reviewed;
  }

  try {
    if (!silent) setSaveIndicator('saving');
    if (activeNote.path) {
      if (isFinal) {
        await _doFullNoteSave(changes, activeNote);
      } else {
        const winManifest = overlayWin().manifest;
        const curManifest: OverlayNoteRecord[] = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : (Array.isArray(winManifest) ? winManifest : []);
        const knownGroups = new Set(curManifest.flatMap(n => n.group_tags || []));
        const knownMajors = new Set(curManifest.flatMap(n => n.major_topic_tags || []));
        const hasNewLane  = [...changes.group_tags, ...changes.major_topic_tags]
                              .some(tag => !knownGroups.has(tag) && !knownMajors.has(tag));
        const updatedHTML = (typeof applyNoteEdits === 'function') ? applyNoteEdits(activeNote.originalHTML, changes) : (activeNote.originalHTML || '');
        await StorageAPI.writeNoteContent(activeNote.path, updatedHTML);
        _lastNoteSelfSavedAt = Date.now();
        if (typeof window !== 'undefined') window._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;
        if (typeof globalThis !== 'undefined') overlayGlobal()._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;
        changeNote(activeNote, { ...changes, originalHTML: updatedHTML });
        upsertManifest(activeNote);
        saveManifest();
        if (hasNewLane) { renderFilterChips(); renderBoard(); }
      }
    } else {
      await _doFullNoteSave(changes, activeNote);
    }
    _noteSaveRetryCount = 0;
    _lastNoteSaveError = null;
    if (_noteSaveRetryTimer) {
      clearTimeout(_noteSaveRetryTimer);
      _noteSaveRetryTimer = null;
    }
    changeNote(activeNote, (draft) => {
      delete draft._lastSavedErrorSnapshotContent;
    });
    if (!silent) setSaveIndicator('saved');
    if (isFinal) {
      try {
        if (typeof window.registerCollaboratorsFromNoteHTML === 'function') {
          window.registerCollaboratorsFromNoteHTML(mainHTML);
        }
      } catch(e) {}
    }

    const resolvedId   = activeNote.id || currentNote?.id || '';
    const resolvedPath = activeNote.path || currentNote?.path || '';

    // Synchronize note tags back to any linked planner blocks (note -> bloc direction)
    if (resolvedId && Array.isArray(plannerEvents) && plannerEvents.length > 0) {
      let plannerEventsChanged = false;
      const noteGroupTags = Array.isArray(changes.group_tags) ? changes.group_tags : [];
      const noteMajorTags = Array.isArray(changes.major_topic_tags) ? changes.major_topic_tags : [];
      const noteTopicTags = Array.isArray(changes.topic_tags) ? changes.topic_tags : [];

      plannerEvents.forEach(ev => {
        if (ev && (String(ev.noteId || '').trim() === resolvedId || (Array.isArray(ev.linkedNoteIds) && ev.linkedNoteIds.includes(resolvedId)))) {
          const eGroupTags = Array.isArray(ev.group_tags) ? ev.group_tags : [];
          const eMajorTags = Array.isArray(ev.major_topic_tags) ? ev.major_topic_tags : [];
          const eTopicTags = Array.isArray(ev.topic_tags) ? ev.topic_tags : [];
          if (JSON.stringify(eGroupTags) !== JSON.stringify(noteGroupTags) ||
              JSON.stringify(eMajorTags) !== JSON.stringify(noteMajorTags) ||
              JSON.stringify(eTopicTags) !== JSON.stringify(noteTopicTags)) {
            changePlannerEvent(ev, {
              group_tags: [...noteGroupTags],
              major_topic_tags: [...noteMajorTags],
              topic_tags: [...noteTopicTags],
              tags: [...new Set([...noteGroupTags, ...noteMajorTags, ...noteTopicTags])],
            });
            plannerEventsChanged = true;
          }
        }
      });
      if (plannerEventsChanged) {
        if (typeof savePlanner === 'function') savePlanner();
        if (typeof renderPlanner === 'function') renderPlanner();
      }
    }

    if (resolvedId || resolvedPath) {
      broadcastSync({ type: 'NOTE_SAVED', noteId: resolvedId, path: resolvedPath, modified: new Date().toISOString() });
      if (isFinal && resolvedPath) {
        if (editorState._noteCloseInProgress) {
          Promise.resolve(updateNoteInCollabIndex(resolvedPath as unknown as OverlayNoteRecord)).catch(() => {});
        } else {
          try { await updateNoteInCollabIndex(resolvedPath as unknown as OverlayNoteRecord); } catch(e) {}
        }
      }
      if (appBridge()?.noteWindow?.notifyActiveNote) {
        appBridge()?.noteWindow?.notifyActiveNote?.(resolvedId, resolvedPath);
      }
      if (typeof dailyReviewCtrl()?.updateNoteSummaryBadge === 'function') {
        dailyReviewCtrl()?.updateNoteSummaryBadge?.(resolvedPath, activeNote?.summary || '');
      }
    }
    const isEditorActive = typeof document !== 'undefined' && document.activeElement &&
      (document.activeElement.id === 'edit-textarea' || document.activeElement.id === 'edit-summary' || document.activeElement.closest?.('#edit-textarea, #edit-summary'));
    if (!editorState._noteCloseInProgress && (isFinal || !isEditorActive)) {
      const fn = (typeof globalThis !== 'undefined' && (overlayGlobal().renderInspectorPanel as (() => Promise<void>) | undefined)) || (typeof renderInspectorPanel === 'function' ? renderInspectorPanel : null);
      if (fn) await fn();
    }
    updateNoteWindowTitle(activeNote);
    return true;
  } catch(e: unknown) {
    _noteSaveRetryCount++;
    const errorInfo = classifySaveError(e);
    _lastNoteSaveError = errorInfo;

    try {
      const resolvedNoteId = activeNote.id || (typeof generateNoteId === 'function' ? generateNoteId() : ('note-' + Date.now()));
      if (!activeNote.id) changeNote(activeNote, { id: resolvedNoteId });
      const notePath = activeNote.path || (typeof getCanonicalNotePath === 'function' ? getCanonicalNotePath(resolvedNoteId) : `notes/${resolvedNoteId}.html`);

      let fullHTML = '';
      if (typeof applyNoteEdits === 'function' && activeNote.originalHTML) {
        fullHTML = applyNoteEdits(activeNote.originalHTML, changes);
      } else if (typeof buildNewNoteHTML === 'function') {
        fullHTML = buildNewNoteHTML({ id: resolvedNoteId, path: notePath, ...changes });
      } else {
        fullHTML = changes.mainHTML || activeNote.mainHTML || '';
      }

      if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.saveSnapshot === 'function' && notePath && fullHTML) {
        if (activeNote._lastSavedErrorSnapshotContent !== fullHTML) {
          await StorageAPI.saveSnapshot(notePath, fullHTML, 'save-error');
          changeNote(activeNote, { _lastSavedErrorSnapshotContent: fullHTML });
        }
      }
    } catch (historyErr) {
      console.warn('Failed to automatically save note snapshot to history:', historyErr);
    }

    const delayMs = getNextRetryDelayMs(_noteSaveRetryCount);

    setSaveIndicator('error', {
      errorInfo,
      retryCount: _noteSaveRetryCount,
      delayMs
    });

    if (_noteSaveRetryTimer) clearTimeout(_noteSaveRetryTimer);
    _noteSaveRetryTimer = setTimeout(async () => {
      _noteSaveRetryTimer = null;
      try {
        await autoSaveNote({ silent: false, isFinal: isFinal });
      } catch (retryErr) {
        console.warn('Background auto-save retry failed:', retryErr);
      }
    }, delayMs);

    const errMsg = (e as { message?: string } | null)?.message;
    if (e && !errMsg?.includes('No root folder handle loaded')) {
      console.error('Auto-save failed:', e);
    }
    return false;
  }
}

export async function saveCurrentNote(_silent?: boolean): Promise<boolean> {
  return await autoSaveNote({ silent: false, isFinal: true });
}

export async function retrySaveNote(e?: Event): Promise<boolean> {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  if (_noteSaveRetryTimer) {
    clearTimeout(_noteSaveRetryTimer);
    _noteSaveRetryTimer = null;
  }
  const ok = await autoSaveNote({ silent: false, isFinal: true });
  if (ok) {
    if (typeof toast === 'function') {
      toast(typeof t === 'function' ? (t('common.noteSaved') || 'Saved ✓') : 'Saved ✓');
    }
  } else {
    if (typeof toast === 'function') {
      const err = _lastNoteSaveError;
      const isNet = err?.type === 'network';
      const detail = err?.message || '';
      const msg = isNet
        ? (typeof t === 'function' ? t('common.saveErrorNetwork') : 'Network issue')
        : (_noteSaveRetryCount >= 3 && detail ? `${typeof t === 'function' ? t('common.saveErrorFile') : 'File issue'}: ${detail}` : (typeof t === 'function' ? t('common.saveErrorFile') : 'File storage issue'));
      toast(msg, true);
    }
  }
  return ok;
}
overlayWin().retrySaveNote = retrySaveNote;

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('online', () => {
    if (_noteSaveRetryTimer || _lastNoteSaveError?.type === 'network') {
      if (_noteSaveRetryTimer) {
        clearTimeout(_noteSaveRetryTimer);
        _noteSaveRetryTimer = null;
      }
      autoSaveNote({ silent: false, isFinal: false }).catch(() => {});
    }
  });
}

export async function _doFullNoteSave(changes: OverlaySaveChanges, targetNote: OverlayNoteRecord | null = null): Promise<void> {
  const noteObj: OverlayNoteRecord = targetNote || currentNote || {};
  const noteId = noteObj.id || generateNoteId();
  if (!noteObj.id) changeNote(noteObj, { id: noteId });
  const path = getCanonicalNotePath(noteId);
  if (noteObj.path) {
    const updatedHTML = applyNoteEdits(noteObj.originalHTML, changes);
    if (noteObj.path !== path) {
      await StorageAPI.writeNoteContent(path, updatedHTML);
      try { await StorageAPI.deleteNoteContent(noteObj.path); } catch(e) {}
      changeNote(noteObj, { path });
    } else {
      await StorageAPI.writeNoteContent(path, updatedHTML);
    }
    _lastNoteSelfSavedAt = Date.now();
    if (typeof window !== 'undefined') window._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;
    if (typeof globalThis !== 'undefined') overlayGlobal()._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;
    changeNote(noteObj, { ...changes, originalHTML: updatedHTML });
    upsertManifest(noteObj);
    broadcastSync({ type: 'NOTE_SAVED', noteId: noteObj.id, path: noteObj.path, modified: new Date().toISOString() });
  } else {
    if (!changes.title) changes.title = typeof t === 'function' ? t('common.untitledNote') : 'Untitled Note';
    if (!changes.date)  changes.date  = formatLocalDateValue(new Date());
    const note: OverlayNoteRecord = {
      id:               noteId,
      path,
      title:            changes.title,
      date:             changes.date,
      group_tags:       changes.group_tags,
      major_topic_tags: changes.major_topic_tags,
      topic_tags:       changes.topic_tags,
      extra_tags:       changes.extra_tags,
      mainHTML:         changes.mainHTML,
      summary:          changes.summary || '',
    };
    const html = buildNewNoteHTML(note);
    await StorageAPI.writeNoteContent(path, html);
    _lastNoteSelfSavedAt = Date.now();
    if (typeof window !== 'undefined') window._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;
    if (typeof globalThis !== 'undefined') overlayGlobal()._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;
    changeNote(noteObj, { originalHTML: html, ...note });
    if (!currentNote || currentNote === noteObj) {
      setCurrentNote(noteObj);
      // The note has a file now, so it can be deleted and opened in a window
      setNoteEditorUI('isDeleteVisible', true);
      setNoteEditorUI('isNewWindowVisible', !_isFocusedMode);
    }
    upsertManifest(noteObj);
    broadcastSync({ type: 'NOTE_SAVED', noteId: noteObj.id, path: noteObj.path, modified: new Date().toISOString() });
  }
  await saveManifest({ force: true });
  if (typeof notifyDailyReviewNoteChanged === 'function') {
    notifyDailyReviewNoteChanged(noteObj?.path, { noteId: noteObj?.id });
  }
  if (typeof lastActiveNoteForTab !== 'undefined') {
    lastActiveNoteForTab[activeTab] = noteObj?.path || null;
  }
  const createMissingTodosFn = (typeof globalThis !== 'undefined' && typeof overlayGlobal().createMissingTodosForCurrentNote === 'function')
    ? (overlayGlobal().createMissingTodosForCurrentNote as () => Promise<void>)
    : createMissingTodosForCurrentNote;
  if (editorState._noteCloseInProgress) {
    try { Promise.resolve(createMissingTodosFn()).catch(() => {}); } catch(e) {}
  } else {
    try { await createMissingTodosFn(); } catch(e) {}
  }
  if (typeof rebuildIndexHTML === 'function') await rebuildIndexHTML();
  if (typeof renderFilterChips === 'function') renderFilterChips();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof activeTab !== 'undefined' && activeTab === 'retro' && typeof renderRetroPanel === 'function') renderRetroPanel();
}
