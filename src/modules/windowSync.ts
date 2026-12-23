// @ts-nocheck
import {
  getMainEditorElement,
  getOverlayPanelElement,
  getSummaryEditorElement,
} from '../store/noteEditorHostStore';

/**
 * Cross-window sync broadcast and refresh.
 * Replaces legacy `js/app-window-sync.js`.
 */

// Sync between the windows and tabs of the app.

// ═══ Cross-window sync ═══
export function broadcastSync(msg) {
  if (!msg || typeof msg !== 'object') return;
  const msgId = msg.msgId || (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9));
  let safePayload;
  try {
    safePayload = JSON.parse(JSON.stringify({ ...msg, msgId, senderId: _windowId, workspace: StorageAPI.dataOwner?.() }));
  } catch (e) {
    safePayload = { type: msg.type || 'UNKNOWN', noteId: msg.noteId, path: msg.path, file: msg.file, msgId, senderId: _windowId };
  }
  if (_syncChannel) {
    try { _syncChannel.postMessage(safePayload); } catch(e) {}
  }
  if (window.AppBridge?.sync) {
    try { window.AppBridge.sync.broadcast(safePayload); } catch(e) {}
  }
}

let _syncRefreshTimer = null;
let _syncNeedsManifestReload = false;
let _syncNeedsFiltersRefresh = false;
let _syncNeedsTodosReload = false;
let _syncNeedsPlannerReload = false;
let _syncChangedNotes = [];

export function scheduleSyncRefresh({ manifest = false, filters = false, todos = false, planner = false, changedNote = null } = {}) {
  _syncNeedsManifestReload = _syncNeedsManifestReload || manifest;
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
          const notesToCheck = changedNotesList.map(item => {
            const path = typeof item === 'string' ? item : (item.path || null);
            const noteId = typeof item === 'object' ? (item.noteId || item.id || null) : null;
            let noteObj = typeof item === 'object' && (item.major_topic_tags || item.group_tags) ? item : null;
            if (!noteObj && path && typeof metadataByPath !== 'undefined' && metadataByPath) noteObj = metadataByPath.get(path);
            if (!noteObj && noteId && typeof metadataById !== 'undefined' && metadataById) noteObj = metadataById.get(noteId);
            if (!noteObj && typeof manifest !== 'undefined' && Array.isArray(manifest)) {
              noteObj = manifest.find(n => (path && n.path === path) || (noteId && n.id === noteId));
            }
            return noteObj || item;
          }).filter(Boolean);

          if (notesToCheck.length > 0 && typeof doesNoteMatchWorkstreamTags === 'function') {
            const activeWorkstream = typeof selectedRegistryProject !== 'undefined' ? selectedRegistryProject : '';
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
    if ((needManifest || needTodos) && activeTab === 'chat' && window.AIChatController) {
      window.AIChatController.render();
    }
  }, 200);
}

let _unsubscribeElectronSync = null;
export const _processedSyncMsgIds = new Set();

export async function handleSyncMessage(e) {
  const { type, senderId, noteId, path, modified, msgId, isInitialCreate } = e.data || {};
  if (senderId === _windowId) return; // ignore own messages
  // Another window can have another workspace open: its settings and deletions are not for this one.
  if (e.data?.workspace && e.data.workspace !== StorageAPI.dataOwner?.()) return;

  // De-duplicate broadcast messages received via both BroadcastChannel and Electron IPC
  if (msgId) {
    if (_processedSyncMsgIds.has(msgId)) return;
    _processedSyncMsgIds.add(msgId);
    if (_processedSyncMsgIds.size > 200) {
      const first = _processedSyncMsgIds.values().next().value;
      _processedSyncMsgIds.delete(first);
    }
  }

  if (type === 'NOTE_SAVED') {
    const isCurrentNote = (noteId && currentNote?.id === noteId) || (path && currentNote?.path === path);
    const openedAt = (typeof _lastNoteOpenedAt !== 'undefined' ? _lastNoteOpenedAt : 0) ||
                     (typeof window !== 'undefined' && window._lastNoteOpenedAt ? window._lastNoteOpenedAt : 0) ||
                     (typeof globalThis !== 'undefined' && globalThis._lastNoteOpenedAt ? globalThis._lastNoteOpenedAt : 0);
    if (isCurrentNote && currentNote && (isInitialCreate || (Date.now() - openedAt < 5000))) {
      return;
    }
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
    scheduleSyncRefresh({ manifest: true, filters: true, changedNote: existingMeta || { path, noteId } });
    try { await updateNoteInCollabIndex(path); } catch(err) {}
    
    if (isCurrentNote && currentNote) {
      const now = Date.now();
      const selfSavedAt = (typeof _lastNoteSelfSavedAt !== 'undefined' ? _lastNoteSelfSavedAt : 0) ||
                          (typeof window !== 'undefined' && window._lastNoteSelfSavedAt ? window._lastNoteSelfSavedAt : 0) ||
                          (typeof globalThis !== 'undefined' && globalThis._lastNoteSelfSavedAt ? globalThis._lastNoteSelfSavedAt : 0);
      if (now - selfSavedAt < 3000) return;

      const isViewMode =
        getOverlayPanelElement()?.classList.contains('overlay-view-mode') ??
        Boolean(typeof SecretaryUI !== 'undefined' && SecretaryUI.noteEditor?.get?.('isViewMode'));
      if (isViewMode) {
        try {
          const html = await StorageAPI.readNoteContent(path || currentNote.path);
          const parsed = parseNoteHTML(html);
          currentNote = { ...currentNote, originalHTML: html, ...parsed };
          if (typeof SecretaryUI !== 'undefined' && SecretaryUI.noteEditor) {
            SecretaryUI.noteEditor.set('title', currentNote.title || '');
            SecretaryUI.noteEditor.set('date', currentNote.date || '');
          }
          const sumEl = getSummaryEditorElement();
          if (sumEl) {
            sumEl.innerHTML = await resolveNoteImages(currentNote.summary || '<p><br></p>');
            if (typeof renderLatexInElement === 'function') renderLatexInElement(sumEl);
          }
          const ta = getMainEditorElement();
          if (ta) {
            let cleanHTML = parsed.mainHTML || '<p><br></p>';
            if (typeof resolveNoteImages === 'function') {
              cleanHTML = await resolveNoteImages(cleanHTML);
            }
            if (typeof window.cleanHtmlBeforeSave === 'function') {
              cleanHTML = window.cleanHtmlBeforeSave(cleanHTML);
            }
            ta.innerHTML = cleanHTML;
            if (typeof renderLatexInElement === 'function') renderLatexInElement(ta);
          }
          const activeEl = document.activeElement;
          const isFocusingTags = activeEl && activeEl.closest && activeEl.closest('.tags-editor');
          if (!isFocusingTags && typeof populateTagEditor === 'function') {
            populateTagEditor('editor-group', currentNote.group_tags, 'group');
            populateTagEditor('editor-major', currentNote.major_topic_tags, 'major');
            populateTagEditor('editor-topic', currentNote.topic_tags, 'topic');
            populateTagEditor('editor-extra', currentNote.extra_tags, 'extra');
          }
          syncPreview();
          if (_isFocusedMode) {
            document.title = (currentNote.title || t('common.untitled')) + ' — ' + t('app.name');
          }
          if (typeof renderInspectorPanel === 'function') renderInspectorPanel().catch(() => {});
          if (typeof syncImageStrip === 'function') syncImageStrip();
        } catch(err) { console.warn('Sync reload failed', err); }
      } else {
        try {
          const html = await StorageAPI.readNoteContent(path || currentNote.path);
          if (html) {
            const normDisk = (html || '').replace(/\r\n/g, '\n').trim();
            const normCurrent = (currentNote.originalHTML || '').replace(/\r\n/g, '\n').trim();
            if (normDisk === normCurrent) return;

            const parsed = parseNoteHTML(html);
            const cleanFn = (typeof window !== 'undefined' && typeof window.cleanHtmlBeforeSave === 'function')
              ? window.cleanHtmlBeforeSave
              : ((s) => String(s || '').trim());
            const diskMainHTML = cleanFn(parsed.mainHTML || '').trim();
            const currentMainHTML = cleanFn(currentNote.mainHTML || '').trim();
            const diskTitle = (parsed.title || '').trim();
            const currentTitle = (currentNote.title || '').trim();

            if (diskMainHTML === currentMainHTML && diskTitle === currentTitle) {
              // Only tags or metadata changed on disk
              currentNote.originalHTML = html;
              currentNote.group_tags = parsed.group_tags || [];
              currentNote.major_topic_tags = parsed.major_topic_tags || [];
              currentNote.topic_tags = parsed.topic_tags || [];
              currentNote.extra_tags = parsed.extra_tags || [];
              if (typeof populateTagEditor === 'function') {
                const activeEl = document.activeElement;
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

        SecretaryUI.noteEditor.set('isReloadBannerVisible', true);
      }
    }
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
            pe.noteId = '';
            plannerChanged = true;
          }
          if (Array.isArray(pe.linkedNoteIds) && pe.linkedNoteIds.includes(noteId)) {
            pe.linkedNoteIds = pe.linkedNoteIds.filter(id => id !== noteId);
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
            td.noteId = '';
            todosChanged = true;
          }
          if (Array.isArray(td.linkedNoteIds) && td.linkedNoteIds.includes(noteId)) {
            td.linkedNoteIds = td.linkedNoteIds.filter(id => id !== noteId);
            todosChanged = true;
          }
        });
      }
      if (todosChanged && typeof saveTodosManifest === 'function') {
        saveTodosManifest().catch(() => {});
      }
    }

    scheduleSyncRefresh({ manifest: true, filters: true, planner: true, changedNote: existingMeta || { path, noteId } });
    if (window.AIChatController && typeof window.AIChatController.pruneNote === 'function') {
      window.AIChatController.pruneNote(path, noteId);
    }
    const isCurrentNote = (noteId && currentNote?.id === noteId) || (path && currentNote?.path === path);
    if (isCurrentNote) {
      closeNoteOverlay({ skipSave: true, forceCloseAll: true });
      toast(t('common.thisNoteDeletedElsewhere'));
    }
  }

  if (type === 'TODO_DELETED') {
    const todoId = e.data?.todoId;
    if (todoId) {
      if (typeof _todoOverlayFile !== 'undefined' && _todoOverlayFile === todoId && typeof closeTodoOverlay === 'function') {
        closeTodoOverlay();
        if (typeof toast === 'function') toast(t('common.thisTodoDeletedElsewhere') || 'This task was deleted in another window');
      }

      if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
        todosManifest = todosManifest.filter(t => t && String(t.id) !== String(todoId));
      }

      let plannerChanged = false;
      if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
        plannerEvents.forEach(pe => {
          if (!pe) return;
          if (String(pe.todoId || '').trim() === String(todoId)) {
            pe.todoId = '';
            if (pe.type === 'todo') pe.type = 'work';
            plannerChanged = true;
          }
          if (Array.isArray(pe.linkedTodoIds) && pe.linkedTodoIds.includes(todoId)) {
            pe.linkedTodoIds = pe.linkedTodoIds.filter(id => id !== todoId);
            plannerChanged = true;
          }
        });
      }
      if (plannerChanged) {
        if (typeof savePlanner === 'function') savePlanner().catch(() => {});
        if (typeof renderPlanner === 'function') renderPlanner();
        if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
      }

      if (window.AIChatController && typeof window.AIChatController.pruneTask === 'function') {
        window.AIChatController.pruneTask(todoId);
      }

      (typeof globalThis.scheduleSyncRefresh === 'function' ? globalThis.scheduleSyncRefresh : scheduleSyncRefresh)({ todos: true, planner: plannerChanged });
    }
  }

  if (type === 'MANIFEST_UPDATED') {
    if (typeof metadataShardIndexCache !== 'undefined') metadataShardIndexCache = null;
    (typeof globalThis.scheduleSyncRefresh === 'function' ? globalThis.scheduleSyncRefresh : scheduleSyncRefresh)({ manifest: true, filters: true });
  }

  if (type === 'TODOS_UPDATED') {
    (typeof globalThis.scheduleSyncRefresh === 'function' ? globalThis.scheduleSyncRefresh : scheduleSyncRefresh)({ todos: true });
  }

  if (type === 'PLANNER_UPDATED' || type === 'PLANNER_PROPOSALS_UPDATED') {
    if (_isFocusedMode && currentNote?.id && typeof _renderPlannerBlocksForNote === 'function') {
      _renderPlannerBlocksForNote(currentNote.id);
    } else {
      (typeof globalThis.scheduleSyncRefresh === 'function' ? globalThis.scheduleSyncRefresh : scheduleSyncRefresh)({ planner: true });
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
    if (typeof renderInspectorPanel === 'function' && currentNote) renderInspectorPanel().catch(() => {});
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
    if (window.AIChatController && typeof window.AIChatController.loadChatHistoryFromFolder === 'function') {
      try {
        await window.AIChatController.loadChatHistoryFromFolder();
        if (activeTab === 'chat' || window.AIChatController.isOpen) {
          window.AIChatController.render();
        }
      } catch(err) {}
    }
  }

  if (type === 'WRITE_DONE') {
    // Release any yielded write for this file
    const key = '__write_yield_' + (e.data?.file || '');
    if (window[key]) { clearTimeout(window[key]); delete window[key]; }
  }
}
// ═══ Init ═══


export function installWindowSyncModule(): void {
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
