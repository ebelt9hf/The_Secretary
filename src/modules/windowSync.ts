import { findNoteWindow, withOpenNote } from '../services/noteWindows';
import { editorDocument, forEachNoteSession, getAllNoteSessions, getMainNoteSession, getNoteSession, getOwnNoteSessions, isInNoteWindow, runInNoteSession } from '../services/noteSessions';
import { resetUndo } from './noteEditor/undo';
import { bindLiveGlobals } from './liveGlobals';
import {
  getMainEditorElement,
  getOverlayPanelElement,
  getSummaryEditorElement,
} from '../store/noteEditorHostStore';
import { noteEditorRepository } from '../store/ui/noteEditorRepository';
import { changePlannerEvent } from '../store/domain/plannerDataStore';
import { changeTodo, setTodos } from '../store/domain/todosStore';
import { changeNote } from '../store/domain/notesStore';
import { setCurrentNote } from '../store/selectionStore';

/**
 * Cross-window sync broadcast and refresh.
 * Replaces legacy `js/app-window-sync.js`.
 */

interface SyncChangedNoteRef {
  readonly path?: string | null;
  readonly noteId?: string | null;
  readonly id?: string | null;
  readonly major_topic_tags?: readonly string[];
  readonly group_tags?: readonly string[];
  readonly [key: string]: unknown;
}

interface SyncNoteItem {
  readonly id?: string;
  readonly path?: string;
  readonly title?: string;
  readonly date?: string;
  readonly summary?: string;
  readonly mainHTML?: string;
  readonly originalHTML?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly [key: string]: unknown;
}

interface SyncPlannerEvent {
  readonly noteId?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly todoId?: string;
  readonly linkedTodoIds?: readonly string[];
  readonly type?: string;
  readonly [key: string]: unknown;
}

interface SyncTodoItem {
  readonly id?: string | number;
  readonly noteId?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly [key: string]: unknown;
}

export interface SyncMessagePayload {
  type?: string;
  senderId?: string;
  noteId?: string;
  path?: string;
  file?: string;
  modified?: unknown;
  msgId?: string;
  isInitialCreate?: boolean;
  workspace?: string;
  todoId?: string;
  settings?: {
    ui?: {
      workingDays?: number[];
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

declare const _windowId: string;
declare const _syncChannel: BroadcastChannel | null | undefined;
declare const StorageAPI: {
  dataOwner?: () => string | undefined;
  invalidateNoteCache?: (path: string) => void;
  _noteCache?: Map<string, string>;
  readNoteContent: (path: string) => Promise<string>;
};
declare const activeTab: string;
declare const selectedRegistryProject: string | undefined;
declare const metadataByPath: Map<string, SyncChangedNoteRef> | null | undefined;
declare const metadataById: Map<string, SyncChangedNoteRef> | null | undefined;
declare const manifest: SyncChangedNoteRef[] | undefined;
declare let metadataShardIndexCache: unknown;
declare const currentNote: SyncNoteItem | null;
declare const _lastNoteOpenedAt: number | undefined;
declare const _lastNoteSelfSavedAt: number | undefined;
declare const noteContentCache: Record<string, unknown> | undefined;
declare const notePreviewCache: Record<string, unknown> | undefined;
declare const htmlLRUCache: Map<string, unknown> | undefined;
declare const previewLRUCache: Map<string, unknown> | undefined;
declare const collabLRUCache: Map<string, unknown> | undefined;
declare const _isFocusedMode: boolean;
declare const plannerEvents: SyncPlannerEvent[] | undefined;
declare const todosManifest: SyncTodoItem[] | undefined;
declare const _todoOverlayFile: string | undefined;
declare const settings: Record<string, unknown>;
declare let plannerWorkingDays: number[];

declare function loadManifest(): Promise<void>;
declare function loadTodosManifest(): Promise<void>;
declare function loadPlanner(): Promise<void>;
declare function rebuildCollaborativeAggregates(): void;
declare function renderTeamPanel(): void;
declare function doesNoteMatchWorkstreamTags(note: SyncChangedNoteRef, workstream: string): boolean;
declare function renderRetroPanel(): void;
declare function renderFilterChips(): void;
declare function renderBoard(): void;
declare function renderPlanner(): void;
declare function renderPlannerInspector(): void;
declare function savePlanner(): Promise<void>;
declare function saveTodosManifest(): Promise<void>;
declare function updateNoteInCollabIndex(path?: string): Promise<void>;
declare function parseNoteHTML(html: string): Partial<SyncNoteItem>;
declare function resolveNoteImages(html: string, options?: { whileScrolling?: boolean }): Promise<string>;
declare function renderLatexInElement(el: HTMLElement): void;
declare function populateTagEditor(id: string, tags: readonly string[] | undefined, type: string): void;
declare function syncPreview(): void;
declare function t(key: string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function renderInspectorPanel(): Promise<void>;
declare function syncImageStrip(): void;
declare function closeNoteOverlay(opts?: { skipSave?: boolean; forceCloseAll?: boolean }): void;
declare function closeTodoOverlay(): void;
declare function _renderPlannerBlocksForNote(noteId: string): void;
declare function saveLocalSettings(): void;
declare function applySettings(): void;
declare function renderPrefs(): void;
declare function loadColleaguesDb(): Promise<void>;
declare function refreshTodoViews(): void;

// Sync between the windows and tabs of the app.

let _mainRefreshTimer: ReturnType<typeof setTimeout> | null = null;

/** Note windows share this app, so no message reaches them or comes from them. */
function updateOwnWindows({ type, noteId, path }: SyncMessagePayload): void {
  if (getOwnNoteSessions().length === 0) return;
  const session = getNoteSession();
  const others = getAllNoteSessions().filter((other) => other !== session);
  for (const other of others) {
    runInNoteSession(other, () => {
      if (!currentNote) return;
      const isSame = Boolean((noteId && currentNote.id === noteId) || (path && currentNote.path === path));
      if (type === 'NOTE_SAVED' && isSame) void reloadSavedNote(path);
      if (type === 'NOTE_DELETED' && isSame) void closeNoteOverlay({ skipSave: true, forceCloseAll: true });
      if (type === 'DECISIONS_UPDATED' || type === 'TODOS_UPDATED') renderInspectorPanel().catch(() => {});
      if (type === 'PLANNER_UPDATED' && currentNote.id) _renderPlannerBlocksForNote(currentNote.id);
    });
  }
  if (!isInNoteWindow() || _mainRefreshTimer) return;
  _mainRefreshTimer = setTimeout(() => {
    _mainRefreshTimer = null;
    runInNoteSession(getMainNoteSession(), () => {
      renderBoard();
      if (activeTab === 'planner') renderPlanner();
      if (activeTab === 'team' || activeTab === 'decisions') renderTeamPanel();
    });
  }, 300);
}

// ═══ Cross-window sync ═══
export function broadcastSync(msg: SyncMessagePayload): void {
  if (!msg || typeof msg !== 'object') return;
  updateOwnWindows(msg);
  const msgId = msg.msgId || (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9));
  let safePayload: SyncMessagePayload;
  try {
    safePayload = JSON.parse(JSON.stringify({ ...msg, msgId, senderId: _windowId, workspace: StorageAPI.dataOwner?.() })) as SyncMessagePayload;
  } catch (e) {
    safePayload = { type: msg.type || 'UNKNOWN', noteId: msg.noteId, path: msg.path, file: msg.file, msgId, senderId: _windowId };
  }
  if (_syncChannel) {
    try { _syncChannel.postMessage(safePayload); } catch(e) {}
  }
  const bridge = window.AppBridge as { sync?: { broadcast: (payload: SyncMessagePayload) => void } } | undefined;
  if (bridge?.sync) {
    try { bridge.sync.broadcast(safePayload); } catch(e) {}
  }
}

let _syncRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let _syncNeedsManifestReload = false;
let _syncNeedsFiltersRefresh = false;
let _syncNeedsTodosReload = false;
let _syncNeedsPlannerReload = false;
let _syncChangedNotes: Array<string | SyncChangedNoteRef> = [];

export function scheduleSyncRefresh({
  manifest: needManifestArg = false,
  filters = false,
  todos = false,
  planner = false,
  changedNote = null,
}: {
  manifest?: boolean;
  filters?: boolean;
  todos?: boolean;
  planner?: boolean;
  changedNote?: string | SyncChangedNoteRef | null;
} = {}): void {
  _syncNeedsManifestReload = _syncNeedsManifestReload || needManifestArg;
  _syncNeedsFiltersRefresh = _syncNeedsFiltersRefresh || filters;
  _syncNeedsTodosReload = _syncNeedsTodosReload || todos;
  _syncNeedsPlannerReload = _syncNeedsPlannerReload || planner;
  if (changedNote) {
    _syncChangedNotes.push(changedNote);
  }
  if (_syncRefreshTimer) return;
  _syncRefreshTimer = setTimeout(async () => {
    _syncRefreshTimer = null;
    const needManifest = _syncNeedsManifestReload;
    const needFilters = _syncNeedsFiltersRefresh;
    const needTodos = _syncNeedsTodosReload;
    const needPlanner = _syncNeedsPlannerReload;
    const changedNotesList = [..._syncChangedNotes];
    _syncNeedsManifestReload = false;
    _syncNeedsFiltersRefresh = false;
    _syncNeedsTodosReload = false;
    _syncNeedsPlannerReload = false;
    _syncChangedNotes = [];

    if (needManifest) {
      try { await loadManifest(); } catch(e) { console.warn('Manifest reload failed', e); }
    }
    if (needTodos) {
      try { await loadTodosManifest(); } catch(e) { console.warn('Todos reload failed', e); }
    }
    if (needPlanner) {
      try { await loadPlanner(); } catch(e) { console.warn('Planner reload failed', e); }
    }

    if (needManifest || needTodos) {
      if ((activeTab === 'team' || activeTab === 'decisions') && typeof rebuildCollaborativeAggregates === 'function') {
        rebuildCollaborativeAggregates();
      }
      if ((activeTab === 'team' || activeTab === 'decisions') && typeof renderTeamPanel === 'function') {
        let shouldRedrawWorkstream = true;
        if (changedNotesList.length > 0) {
          const notesToCheck = changedNotesList.map((item): SyncChangedNoteRef => {
            const itemPath = typeof item === 'string' ? item : (item.path || null);
            const noteId = typeof item === 'object' ? (item.noteId || item.id || null) : null;
            let noteObj: SyncChangedNoteRef | null | undefined =
              typeof item === 'object' && (item.major_topic_tags || item.group_tags) ? item : null;
            if (!noteObj && itemPath && typeof metadataByPath !== 'undefined' && metadataByPath) noteObj = metadataByPath.get(itemPath);
            if (!noteObj && noteId && typeof metadataById !== 'undefined' && metadataById) noteObj = metadataById.get(noteId);
            if (!noteObj && typeof manifest !== 'undefined' && Array.isArray(manifest)) {
              noteObj = manifest.find(n => (itemPath && n.path === itemPath) || (noteId && n.id === noteId));
            }
            return noteObj || (typeof item === 'string' ? { path: item } : item);
          }).filter(Boolean);

          if (notesToCheck.length > 0 && typeof doesNoteMatchWorkstreamTags === 'function') {
            const activeWorkstream = typeof selectedRegistryProject !== 'undefined' ? (selectedRegistryProject || '') : '';
            shouldRedrawWorkstream = notesToCheck.some(n => doesNoteMatchWorkstreamTags(n, activeWorkstream));
          }
        }
        if (shouldRedrawWorkstream) {
          renderTeamPanel();
        }
      }
      if (activeTab === 'retro' && typeof renderRetroPanel === 'function') renderRetroPanel();
    }

    if (needFilters && (activeTab === 'notes' || activeTab === 'todos')) renderFilterChips();
    else if ((needManifest || needTodos) && (activeTab === 'notes' || activeTab === 'todos')) renderBoard();
    if (needPlanner && activeTab === 'planner') renderPlanner();
    const chatCtrl = window.AIChatController as { render?: () => void } | undefined;
    if ((needManifest || needTodos) && activeTab === 'chat' && chatCtrl?.render) {
      chatCtrl.render();
    }
  }, 200);
}

let _unsubscribeElectronSync: (() => void) | null = null;
export const _processedSyncMsgIds = new Set<string>();

/** Another window or device saved the open note. */
async function reloadSavedNote(path?: string): Promise<void> {
  if (!currentNote) return;
  const winRec = window as unknown as Record<string, unknown>;
  const globalRec = globalThis as unknown as Record<string, unknown>;
  const now = Date.now();
  const selfSavedAt = (typeof _lastNoteSelfSavedAt !== 'undefined' ? _lastNoteSelfSavedAt : 0) ||
                      (typeof winRec._lastNoteSelfSavedAt === 'number' ? winRec._lastNoteSelfSavedAt : 0) ||
                      (typeof globalRec._lastNoteSelfSavedAt === 'number' ? globalRec._lastNoteSelfSavedAt : 0);
  if (now - selfSavedAt < 3000) return;

  const isViewMode =
    getOverlayPanelElement()?.classList.contains('overlay-view-mode') ??
    Boolean(noteEditorRepository.get('isViewMode'));
  const cleanHtmlFn = typeof winRec.cleanHtmlBeforeSave === 'function'
    ? (winRec.cleanHtmlBeforeSave as (s: string) => string)
    : null;
  if (isViewMode) {
    try {
      const targetPath = path || currentNote.path || '';
      const html = await StorageAPI.readNoteContent(targetPath);
      const parsed = parseNoteHTML(html);
      setCurrentNote({ ...currentNote, originalHTML: html, ...parsed });
      noteEditorRepository.set('title', currentNote.title || '');
      noteEditorRepository.set('date', currentNote.date || '');
      const sumEl = getSummaryEditorElement();
      if (sumEl) {
        sumEl.innerHTML = await resolveNoteImages(currentNote.summary || '<p><br></p>');
        if (typeof renderLatexInElement === 'function') renderLatexInElement(sumEl);
        resetUndo(sumEl);
      }
      const ta = getMainEditorElement();
      if (ta) {
        let cleanHTML = parsed.mainHTML || '<p><br></p>';
        if (typeof resolveNoteImages === 'function') {
          cleanHTML = await resolveNoteImages(cleanHTML, { whileScrolling: true });
        }
        if (cleanHtmlFn) {
          cleanHTML = cleanHtmlFn(cleanHTML);
        }
        ta.innerHTML = cleanHTML;
        if (typeof renderLatexInElement === 'function') renderLatexInElement(ta);
        resetUndo(ta);
      }
      const activeEl = editorDocument().activeElement;
      const isFocusingTags = activeEl && activeEl.closest && activeEl.closest('.tags-editor');
      if (!isFocusingTags && typeof populateTagEditor === 'function') {
        populateTagEditor('editor-group', currentNote.group_tags, 'group');
        populateTagEditor('editor-major', currentNote.major_topic_tags, 'major');
        populateTagEditor('editor-topic', currentNote.topic_tags, 'topic');
        populateTagEditor('editor-extra', currentNote.extra_tags, 'extra');
      }
      syncPreview();
      if (_isFocusedMode || isInNoteWindow()) {
        editorDocument().title = (currentNote.title || t('common.untitled')) + ' — ' + t('app.name');
      }
      if (typeof renderInspectorPanel === 'function') renderInspectorPanel().catch(() => {});
      if (typeof syncImageStrip === 'function') syncImageStrip();
    } catch(err) { console.warn('Sync reload failed', err); }
  } else {
    try {
      const targetPath = path || currentNote.path || '';
      const html = await StorageAPI.readNoteContent(targetPath);
      if (html) {
        const normDisk = (html || '').replace(/\r\n/g, '\n').trim();
        const normCurrent = (currentNote.originalHTML || '').replace(/\r\n/g, '\n').trim();
        if (normDisk === normCurrent) return;

        const parsed = parseNoteHTML(html);
        const cleanFn = cleanHtmlFn || ((s: string) => String(s || '').trim());
        const diskMainHTML = cleanFn(parsed.mainHTML || '').trim();
        const currentMainHTML = cleanFn(currentNote.mainHTML || '').trim();
        const diskTitle = (parsed.title || '').trim();
        const currentTitle = (currentNote.title || '').trim();

        if (diskMainHTML === currentMainHTML && diskTitle === currentTitle) {
          // Only tags or metadata changed on disk
          changeNote(currentNote, {
            originalHTML: html,
            group_tags: parsed.group_tags || [],
            major_topic_tags: parsed.major_topic_tags || [],
            topic_tags: parsed.topic_tags || [],
            extra_tags: parsed.extra_tags || [],
          });
          if (typeof populateTagEditor === 'function') {
            const activeEl = editorDocument().activeElement;
            const isFocusingTags = activeEl && activeEl.closest && activeEl.closest('.tags-editor');
            if (!isFocusingTags) {
              populateTagEditor('editor-group', currentNote.group_tags, 'group');
              populateTagEditor('editor-major', currentNote.major_topic_tags, 'major');
              populateTagEditor('editor-topic', currentNote.topic_tags, 'topic');
              populateTagEditor('editor-extra', currentNote.extra_tags, 'extra');
            }
          }
          return;
        }
      }
    } catch (err) {}

    noteEditorRepository.set('isReloadBannerVisible', true);
  }
}

export async function handleSyncMessage(e: { data?: SyncMessagePayload }): Promise<void> {
  const { type, senderId, noteId, path, modified: _modified, msgId, isInitialCreate } = e.data || {};
  if (senderId === _windowId) return; // ignore own messages
  // Another window can have another workspace open: its settings and deletions are not for this one.
  if (e.data?.workspace && e.data.workspace !== StorageAPI.dataOwner?.()) return;

  // De-duplicate broadcast messages received via both BroadcastChannel and Electron IPC
  if (msgId) {
    if (_processedSyncMsgIds.has(msgId)) return;
    _processedSyncMsgIds.add(msgId);
    if (_processedSyncMsgIds.size > 200) {
      const first = _processedSyncMsgIds.values().next().value;
      if (first !== undefined) _processedSyncMsgIds.delete(first);
    }
  }

  const winRec = (typeof window !== 'undefined' ? window : {}) as unknown as Record<string, unknown>;
  const globalRec = (typeof globalThis !== 'undefined' ? globalThis : {}) as unknown as Record<string, unknown>;

  if (type === 'NOTE_SAVED') {
    const session = findNoteWindow({ id: noteId, path }) ?? getNoteSession();
    const isCurrentNote = runInNoteSession(session, () => Boolean((noteId && currentNote?.id === noteId) || (path && currentNote?.path === path)));
    const openedAt = runInNoteSession(session, () => (typeof _lastNoteOpenedAt !== 'undefined' ? _lastNoteOpenedAt : 0)) ||
                     (typeof winRec._lastNoteOpenedAt === 'number' ? winRec._lastNoteOpenedAt : 0) ||
                     (typeof globalRec._lastNoteOpenedAt === 'number' ? globalRec._lastNoteOpenedAt : 0);
    if (isCurrentNote && (isInitialCreate || (Date.now() - openedAt < 5000))) {
      return;
    }
    const existingMeta = (path && typeof metadataByPath !== 'undefined' && metadataByPath ? metadataByPath.get(path) : null) ||
                       (noteId && typeof metadataById !== 'undefined' && metadataById ? metadataById.get(noteId) : null);
    if (path) {
      if (typeof StorageAPI !== 'undefined' && StorageAPI.invalidateNoteCache) {
        StorageAPI.invalidateNoteCache(path);
      } else if (typeof StorageAPI !== 'undefined' && StorageAPI._noteCache) {
        StorageAPI._noteCache.delete(path);
      }
      if (typeof noteContentCache !== 'undefined' && noteContentCache) delete noteContentCache[path];
      if (typeof notePreviewCache !== 'undefined' && notePreviewCache) delete notePreviewCache[path];
      if (typeof htmlLRUCache !== 'undefined' && htmlLRUCache) htmlLRUCache.delete(path);
      if (typeof previewLRUCache !== 'undefined' && previewLRUCache) previewLRUCache.delete(path);
      if (typeof collabLRUCache !== 'undefined' && collabLRUCache) collabLRUCache.delete(path);
    }
    scheduleSyncRefresh({ manifest: true, filters: true, changedNote: existingMeta || { path, noteId } });
    try { await updateNoteInCollabIndex(path); } catch(err) {}
    
    if (isCurrentNote) await runInNoteSession(session, () => reloadSavedNote(path));
  }

  if (type === 'NOTE_DELETED') {
    let existingMeta = (path && typeof metadataByPath !== 'undefined' && metadataByPath ? metadataByPath.get(path) : null) ||
                       (noteId && typeof metadataById !== 'undefined' && metadataById ? metadataById.get(noteId) : null);
    if (path) {
      if (typeof StorageAPI !== 'undefined' && StorageAPI.invalidateNoteCache) {
        StorageAPI.invalidateNoteCache(path);
      } else if (typeof StorageAPI !== 'undefined' && StorageAPI._noteCache) {
        StorageAPI._noteCache.delete(path);
      }
      if (typeof noteContentCache !== 'undefined' && noteContentCache) delete noteContentCache[path];
      if (typeof notePreviewCache !== 'undefined' && notePreviewCache) delete notePreviewCache[path];
      if (typeof htmlLRUCache !== 'undefined' && htmlLRUCache) htmlLRUCache.delete(path);
      if (typeof previewLRUCache !== 'undefined' && previewLRUCache) previewLRUCache.delete(path);
      if (typeof collabLRUCache !== 'undefined' && collabLRUCache) collabLRUCache.delete(path);
    }
    if (typeof metadataShardIndexCache !== 'undefined') metadataShardIndexCache = null;

    if (noteId) {
      let plannerChanged = false;
      if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
        plannerEvents.forEach(pe => {
          if (!pe) return;
          if (String(pe.noteId || '').trim() === noteId) {
            changePlannerEvent(pe, { noteId: '' });
            plannerChanged = true;
          }
          if (Array.isArray(pe.linkedNoteIds) && pe.linkedNoteIds.includes(noteId)) {
            changePlannerEvent(pe, { linkedNoteIds: pe.linkedNoteIds.filter(id => id !== noteId) });
            plannerChanged = true;
          }
        });
      }
      if (plannerChanged) {
        if (typeof savePlanner === 'function') savePlanner().catch(() => {});
        if (typeof renderPlanner === 'function') renderPlanner();
        if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
      }

      let todosChanged = false;
      if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
        todosManifest.forEach(td => {
          if (!td) return;
          if (String(td.noteId || '').trim() === noteId) {
            changeTodo(td, { noteId: '' });
            todosChanged = true;
          }
          if (Array.isArray(td.linkedNoteIds) && td.linkedNoteIds.includes(noteId)) {
            changeTodo(td, { linkedNoteIds: td.linkedNoteIds.filter(id => id !== noteId) });
            todosChanged = true;
          }
        });
      }
      if (todosChanged && typeof saveTodosManifest === 'function') {
        saveTodosManifest().catch(() => {});
      }
    }

    scheduleSyncRefresh({ manifest: true, filters: true, planner: true, changedNote: existingMeta || { path, noteId } });
    const chatCtrl = window.AIChatController as { pruneNote?: (path?: string, noteId?: string) => void } | undefined;
    if (chatCtrl && typeof chatCtrl.pruneNote === 'function') {
      chatCtrl.pruneNote(path, noteId);
    }
    void withOpenNote({ id: noteId, path }, () => {
      closeNoteOverlay({ skipSave: true, forceCloseAll: true });
      toast(t('common.thisNoteDeletedElsewhere'));
    });
  }

  if (type === 'TODO_DELETED') {
    const todoId = e.data?.todoId;
    if (todoId) {
      if (typeof _todoOverlayFile !== 'undefined' && _todoOverlayFile === todoId && typeof closeTodoOverlay === 'function') {
        closeTodoOverlay();
        if (typeof toast === 'function') toast(t('common.thisTodoDeletedElsewhere') || 'This task was deleted in another window');
      }

      if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
        setTodos(todosManifest.filter(t => t && String(t.id) !== String(todoId)));
      }

      let plannerChanged = false;
      if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
        plannerEvents.forEach(pe => {
          if (!pe) return;
          if (String(pe.todoId || '').trim() === String(todoId)) {
            changePlannerEvent(pe, { todoId: '' });
            if (pe.type === 'todo') changePlannerEvent(pe, { type: 'work' });
            plannerChanged = true;
          }
          if (Array.isArray(pe.linkedTodoIds) && pe.linkedTodoIds.includes(todoId)) {
            changePlannerEvent(pe, { linkedTodoIds: pe.linkedTodoIds.filter(id => id !== todoId) });
            plannerChanged = true;
          }
        });
      }
      if (plannerChanged) {
        if (typeof savePlanner === 'function') savePlanner().catch(() => {});
        if (typeof renderPlanner === 'function') renderPlanner();
        if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
      }

      const chatCtrl = window.AIChatController as { pruneTask?: (todoId: string) => void } | undefined;
      if (chatCtrl && typeof chatCtrl.pruneTask === 'function') {
        chatCtrl.pruneTask(todoId);
      }

      const scheduleFn = typeof globalRec.scheduleSyncRefresh === 'function'
        ? (globalRec.scheduleSyncRefresh as typeof scheduleSyncRefresh)
        : scheduleSyncRefresh;
      scheduleFn({ todos: true, planner: plannerChanged });
    }
  }

  if (type === 'MANIFEST_UPDATED') {
    if (typeof metadataShardIndexCache !== 'undefined') metadataShardIndexCache = null;
    const scheduleFn = typeof globalRec.scheduleSyncRefresh === 'function'
      ? (globalRec.scheduleSyncRefresh as typeof scheduleSyncRefresh)
      : scheduleSyncRefresh;
    scheduleFn({ manifest: true, filters: true });
  }

  if (type === 'TODOS_UPDATED') {
    const scheduleFn = typeof globalRec.scheduleSyncRefresh === 'function'
      ? (globalRec.scheduleSyncRefresh as typeof scheduleSyncRefresh)
      : scheduleSyncRefresh;
    scheduleFn({ todos: true });
  }

  if (type === 'PLANNER_UPDATED' || type === 'PLANNER_PROPOSALS_UPDATED') {
    for (const session of getOwnNoteSessions()) {
      runInNoteSession(session, () => { if (currentNote?.id) _renderPlannerBlocksForNote(currentNote.id); });
    }
    if (_isFocusedMode && currentNote?.id && typeof _renderPlannerBlocksForNote === 'function') {
      _renderPlannerBlocksForNote(currentNote.id);
    } else {
      const scheduleFn = typeof globalRec.scheduleSyncRefresh === 'function'
        ? (globalRec.scheduleSyncRefresh as typeof scheduleSyncRefresh)
        : scheduleSyncRefresh;
      scheduleFn({ planner: true });
    }
  }

  if (type === 'SETTINGS_UPDATED') {
    if (e.data?.settings && typeof e.data.settings === 'object') {
      Object.assign(settings, e.data.settings);
      saveLocalSettings();
      applySettings();
      if (e.data.settings.ui?.workingDays && Array.isArray(e.data.settings.ui.workingDays)) {
        plannerWorkingDays = e.data.settings.ui.workingDays;
      }
      if (typeof renderPrefs === 'function') renderPrefs();
      if (typeof renderBoard === 'function') renderBoard();
      if (typeof renderPlanner === 'function' && activeTab === 'planner') renderPlanner();
      if (typeof renderFilterChips === 'function') renderFilterChips();
    }
  }

  if (type === 'DECISIONS_UPDATED') {
    if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
    if ((activeTab === 'team' || activeTab === 'decisions') && typeof renderTeamPanel === 'function') renderTeamPanel();
    void forEachNoteSession(() => { if (currentNote) renderInspectorPanel().catch(() => {}); });
  }

  if (type === 'COLLEAGUES_UPDATED') {
    if (typeof loadColleaguesDb === 'function') {
      try { await loadColleaguesDb(); } catch(err) {}
    }
    if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
    if ((activeTab === 'team' || activeTab === 'decisions') && typeof renderTeamPanel === 'function') renderTeamPanel();
    if (typeof renderBoard === 'function') renderBoard();
    if (typeof refreshTodoViews === 'function') refreshTodoViews();
    if (typeof renderPlanner === 'function') renderPlanner();
  }

  if (type === 'AI_CHAT_UPDATED') {
    const chatCtrl = window.AIChatController as {
      loadChatHistoryFromFolder?: () => Promise<void>;
      isOpen?: boolean;
      render?: () => void;
    } | undefined;
    if (chatCtrl && typeof chatCtrl.loadChatHistoryFromFolder === 'function') {
      try {
        await chatCtrl.loadChatHistoryFromFolder();
        if ((activeTab === 'chat' || chatCtrl.isOpen) && chatCtrl.render) {
          chatCtrl.render();
        }
      } catch(err) {}
    }
  }

  if (type === 'WRITE_DONE') {
    // Release any yielded write for this file
    const key = '__write_yield_' + (e.data?.file || '');
    const timer = winRec[key] as ReturnType<typeof setTimeout> | undefined;
    if (timer) { clearTimeout(timer); delete winRec[key]; }
  }
}
// ═══ Init ═══


export function installWindowSyncModule(): void {
  bindLiveGlobals([
    ['_unsubscribeElectronSync', () => _unsubscribeElectronSync, (v) => { _unsubscribeElectronSync = v as (() => void) | null; }],
  ]);
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  const exportsObj: Record<string, unknown> = {
    broadcastSync,
    scheduleSyncRefresh,
    handleSyncMessage,
    _processedSyncMsgIds
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== "undefined") {
      g[k] = v;
      if (typeof globalThis !== "undefined") {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
