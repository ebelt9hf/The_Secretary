// App shell: tabs, layout refresh, global keyboard shortcuts and draggable windows.

(function initElectronEnvironment() {
  const applyEnv = () => {
    if (!window.__SECRETARY_REACT_MOUNTED__ && window.AppBridge?.windowManager) {
      window.AppBridge.windowManager.init();
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyEnv);
  } else {
    applyEnv();
  }
})();

function updateSubRowVisibility() {
  const isNotes = (activeTab === 'notes' || (typeof activeTab === 'undefined' && boardMode === 'notes'))
    && boardMode === 'notes'
    && activeTab !== 'prefs'
    && activeTab !== 'planner'
    && activeTab !== 'team'
    && activeTab !== 'decisions'
    && activeTab !== 'retro'
    && activeTab !== 'daily-review'
    && activeTab !== 'todos'
    && activeTab !== 'chat';
  const isTodos = boardMode === 'todos' && activeTab !== 'prefs' && activeTab !== 'planner' && activeTab !== 'team' && activeTab !== 'decisions' && activeTab !== 'retro' && activeTab !== 'daily-review' && activeTab !== 'chat';
  const subRow  = document.getElementById('topbar-sub-row');
  if (subRow) subRow.style.display = isNotes ? '' : 'none';

  const filterBar = document.getElementById('filter-bar');
  if (filterBar && !isNotes) {
    filterBar.style.display = 'none';
    if (window.__secretaryNotesToolbarBridge && typeof window.__secretaryNotesToolbarBridge.hideFilterBar === 'function') {
      window.__secretaryNotesToolbarBridge.hideFilterBar();
    }
  }

  const notesViewSwitcher = document.getElementById('notes-view-switcher');
  const mapZoomCtrl       = document.getElementById('map-zoom-ctrl');
  const notesTodayBtn     = document.getElementById('btn-notes-today');
  if (notesViewSwitcher) notesViewSwitcher.style.display = isNotes ? '' : 'none';
  if (mapZoomCtrl)       mapZoomCtrl.style.display       = 'none';
  if (notesTodayBtn) {
    notesTodayBtn.style.display = isNotes ? '' : 'none';
    notesTodayBtn.title = (typeof t === 'function' ? t('notes.todayBtnTooltip') : 'Jump to today in notes timeline');
  }

  const notesWsBar = document.getElementById('notes-workstream-bar');
  if (notesWsBar) {
    if (!isNotes) {
      notesWsBar.style.display = 'none';
    } else {
      notesWsBar.style.display = 'flex';
      if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();
    }
  }

  const axisPills = document.getElementById('axis-pills');
  const weekCtrl  = document.getElementById('week-subgroup-ctrl');
  if (axisPills) axisPills.style.display = 'none';
  if (weekCtrl)  weekCtrl.style.display  = 'none';

  const searchGroup = document.getElementById('notes-search-group');
  const breadcrumbBar = document.getElementById('notes-breadcrumb-bar');
  if (searchGroup) searchGroup.style.display = isNotes ? '' : 'none';
  if (breadcrumbBar) {
    if (!isNotes) breadcrumbBar.style.display = 'none';
    else if (typeof renderNotesBreadcrumbBar === 'function') renderNotesBreadcrumbBar();
  }

  const showDoneBtn  = document.getElementById('btn-show-done');
  const clearDoneBtn = document.getElementById('btn-clear-done');
  if (showDoneBtn) showDoneBtn.style.display = 'none';
  if (clearDoneBtn) clearDoneBtn.style.display = 'none';

  const filterBarBtn = document.getElementById('btn-filter-bar');
  const filterChipCt = document.getElementById('active-filter-chip-container');
  if (filterBarBtn) {
    filterBarBtn.style.display = isNotes ? '' : 'none';
    const isFilterBarOpen = document.getElementById('filter-bar')?.style.display === 'block';
    filterBarBtn.title = isFilterBarOpen ? t('board.hideFilterBarTooltip') : t('board.showFilterBarTooltip');
  }
  if (filterChipCt) {
    filterChipCt.style.display = isNotes ? '' : 'none';
    if (!isNotes) filterChipCt.innerHTML = '';
  }

  // Legacy Axis pills active state
  ['group', 'major', 'week'].forEach(axis => {
    const pill = document.getElementById(`axis-pill-${axis}`);
    if (pill) pill.classList.toggle('active', laneAxis === axis);
  });
  const select = document.getElementById('week-subgroup-select');
  if (select && select.value !== weekSubGrouping) select.value = weekSubGrouping;

  // Prefs icon active state
  const prefsIcon = document.getElementById('btn-prefs-icon');
  if (prefsIcon) prefsIcon.classList.toggle('active', activeTab === 'prefs');
}

let _lastDependencyLoadingHintAt = 0;
function notifyLoadingDependency(featureLabel = '') {
  const now = Date.now();
  if (now - _lastDependencyLoadingHintAt < 1200) return;
  _lastDependencyLoadingHintAt = now;

  const loadingLabel = t('common.loading') || 'Loading...';
  const suffix = featureLabel ? ` ${featureLabel}` : '';
  toast(`${loadingLabel}${suffix}`.trim(), false);
}
window.notifyLoadingDependency = notifyLoadingDependency;

// ═══ UI – Tab switching ═══
async function switchTab(tab) {
  if (tab === 'chat') {
    if (typeof window.toggleFloatingChat === 'function') {
      window.toggleFloatingChat();
    }
    return;
  }
  if (startupState !== 'BOOT_READY' && tab !== 'notes' && tab !== 'todos' && tab !== 'chat') {
    notifyLoadingDependency();
  }

  const overlay = document.getElementById('note-edit-overlay');
  const isOverlayVisible = overlay && overlay.style.display !== 'none';
  if (isOverlayVisible && currentNote) {
    if (typeof autoSaveNote === 'function') {
      await autoSaveNote({ silent: true, isFinal: true });
    }
    lastActiveNoteForTab[activeTab] = currentNote.path;
  } else {
    lastActiveNoteForTab[activeTab] = null;
  }

  if (overlay) overlay.style.display = 'none';

  if (activeTab === 'daily-review' && tab !== 'daily-review') {
    if (window.DailyReviewController && typeof window.DailyReviewController.pause === 'function') {
      window.DailyReviewController.pause();
    }
  }

  activeTab = tab;
  document.getElementById('tab-notes')?.classList.toggle('active', tab === 'notes');
  document.getElementById('tab-todos-mode')?.classList.toggle('active', tab === 'todos');
  document.getElementById('tab-planner')?.classList.toggle('active', tab === 'planner');
  document.getElementById('tab-decisions')?.classList.toggle('active', tab === 'decisions');
  document.getElementById('tab-team')?.classList.toggle('active', tab === 'team');
  document.getElementById('tab-retro')?.classList.toggle('active', tab === 'retro');
  document.getElementById('tab-daily-review-btn')?.classList.toggle('active', tab === 'daily-review');
  // Note: btn-topbar-ai active state is managed by toggleFloatingChat, not the tab system

  if (tab !== 'notes') {
    const filterBar = document.getElementById('filter-bar');
    if (filterBar) filterBar.style.display = 'none';
    const notesWsBar = document.getElementById('notes-workstream-bar');
    if (notesWsBar) notesWsBar.style.display = 'none';
  }

  if (typeof window.updateRetroFlashAndHoverState === 'function') {
    window.updateRetroFlashAndHoverState();
  }

  const appMain = document.getElementById('app-main');

  const setPanelDisplay = (id, displayStyle) => {
    const el = document.getElementById(id);
    if (el) el.style.display = displayStyle;
  };

  const dailyReviewPanel = document.getElementById('daily-review-overlay');
  if (dailyReviewPanel) {
    dailyReviewPanel.style.display = (tab === 'daily-review') ? 'flex' : 'none';
  }

  // Toggle chat-panel visibility
  const chatPanel = document.getElementById('chat-panel');
  if (chatPanel) {
    chatPanel.style.display = (tab === 'chat') ? 'flex' : 'none';
  }

  if (tab === 'notes' || tab === 'todos') {
    if (tab === 'todos') {
      boardMode = 'todos';
      expandedLaneVal = null;
      if (typeof ensureTodosManifestFullyLoaded === 'function') {
        await ensureTodosManifestFullyLoaded();
      }
    }
    else { boardMode = 'notes'; }
    if (appMain) appMain.style.overflow = '';
    setPanelDisplay('swimlane-board', 'flex');
    setPanelDisplay('prefs-panel', 'none');
    setPanelDisplay('planner-panel', 'none');
    setPanelDisplay('team-panel', 'none');
    setPanelDisplay('retro-panel', 'none');
    // Restore group nav when leaving planner or dailyreview
    const gn = document.getElementById('group-nav');
    if (gn) gn.style.display = '';
    updateSubRowVisibility();
    renderBoard();
  } else if (tab === 'prefs') {
    if (appMain) appMain.style.overflow = '';
    setPanelDisplay('swimlane-board', 'none');
    setPanelDisplay('prefs-panel', 'block');
    setPanelDisplay('planner-panel', 'none');
    setPanelDisplay('team-panel', 'none');
    setPanelDisplay('retro-panel', 'none');
    updateSubRowVisibility();
    renderGroupNav();
    renderPrefs();
  } else if (tab === 'planner') {
    if (appMain) appMain.style.overflow = 'hidden';
    setPanelDisplay('swimlane-board', 'none');
    setPanelDisplay('prefs-panel', 'none');
    setPanelDisplay('planner-panel', 'flex');
    setPanelDisplay('team-panel', 'none');
    setPanelDisplay('retro-panel', 'none');
    // Hide the left group-nav in planner mode
    const gn = document.getElementById('group-nav');
    if (gn) gn.style.display = 'none';
    updateSubRowVisibility();
    window._plannerInitialScrollDone = false; // Allow auto-scroll
    renderPlanner();
  } else if (tab === 'decisions') {
    if (appMain) appMain.style.overflow = 'hidden';
    setPanelDisplay('swimlane-board', 'none');
    setPanelDisplay('prefs-panel', 'none');
    setPanelDisplay('planner-panel', 'none');
    setPanelDisplay('team-panel', 'flex');
    setPanelDisplay('retro-panel', 'none');
    const gn = document.getElementById('group-nav');
    if (gn) gn.style.display = 'none';
    if (typeof activeCollabView !== 'undefined') {
      activeCollabView = 'registry';
    }
    updateSubRowVisibility();
    renderTeamPanel();
  } else if (tab === 'team') {
    if (appMain) appMain.style.overflow = 'hidden';
    setPanelDisplay('swimlane-board', 'none');
    setPanelDisplay('prefs-panel', 'none');
    setPanelDisplay('planner-panel', 'none');
    setPanelDisplay('team-panel', 'flex');
    setPanelDisplay('retro-panel', 'none');
    const gn = document.getElementById('group-nav');
    if (gn) gn.style.display = 'none';
    if (typeof activeCollabView !== 'undefined' && activeCollabView === 'registry') {
      activeCollabView = 'org';
    }
    updateSubRowVisibility();
    renderTeamPanel();
  } else if (tab === 'retro') {
    if (appMain) appMain.style.overflow = 'hidden';
    setPanelDisplay('swimlane-board', 'none');
    setPanelDisplay('prefs-panel', 'none');
    setPanelDisplay('planner-panel', 'none');
    setPanelDisplay('team-panel', 'none');
    setPanelDisplay('retro-panel', 'flex');
    const gn = document.getElementById('group-nav');
    if (gn) gn.style.display = 'none';
    updateSubRowVisibility();
    renderRetroPanel();
  } else if (tab === 'daily-review') {
    if (appMain) appMain.style.overflow = 'hidden';
    setPanelDisplay('swimlane-board', 'none');
    setPanelDisplay('prefs-panel', 'none');
    setPanelDisplay('planner-panel', 'none');
    setPanelDisplay('team-panel', 'none');
    setPanelDisplay('retro-panel', 'none');
    const gn = document.getElementById('group-nav');
    if (gn) gn.style.display = 'none';
    updateSubRowVisibility();
    if (window.DailyReviewController && typeof window.DailyReviewController.resume === 'function') {
      window.DailyReviewController.resume();
    } else {
      notifyLoadingDependency('Daily Review');
      setTimeout(() => {
        if (activeTab === 'daily-review' && window.DailyReviewController && typeof window.DailyReviewController.resume === 'function') {
          window.DailyReviewController.resume();
        }
      }, 120);
    }
  } else if (tab === 'chat') {
    if (appMain) appMain.style.overflow = 'hidden';
    setPanelDisplay('swimlane-board', 'none');
    setPanelDisplay('prefs-panel', 'none');
    setPanelDisplay('planner-panel', 'none');
    setPanelDisplay('team-panel', 'none');
    setPanelDisplay('retro-panel', 'none');
    const gn = document.getElementById('group-nav');
    if (gn) gn.style.display = 'none';
    updateSubRowVisibility();
    if (window.AIChatController) window.AIChatController.render();
  }

  const nextNotePath = lastActiveNoteForTab[tab];
  if (nextNotePath && tab !== 'daily-review') {
    if (typeof openNoteOverlay === 'function') {
      await openNoteOverlay(nextNotePath);
    }
  } else {
    currentNote = null;
    updateUrlHash();
  }
}

function toggleShowDone() {
  showDoneTodos = !showDoneTodos;
  const btn = document.getElementById('btn-show-done');
  if (btn) {
    btn.classList.toggle('active', showDoneTodos);
    btn.title = showDoneTodos ? t('board.hideDoneTooltip') : t('board.showDoneTooltip');
  }
  renderBoard();
}

async function confirmClearDone() {
  const n = getTodosByPriority('Done').length;
  if (!n) { toast(t('common.noDoneTodos')); return; }
  const confirmed = await showConfirmDialog(t('confirm.deleteDoneTodos', { count: n }), { isDanger: true, confirmLabel: '🗑️ ' + (t('todo.delete') || 'Delete') });
  if (!confirmed) return;
  await clearDone();
}

// Keep viewport-dependent layouts stable across monitor moves and browser resize.
let _lastViewportSig = '';
let _layoutRefreshTimer = null;
let _lastFocusedNoteRefreshAt = 0;

function updateViewportCssVars() {
  const vh = Math.max(320, Math.round(window.visualViewport?.height || window.innerHeight || 0));
  document.documentElement.style.setProperty('--app-vh', `${vh}px`);
}

function queueResponsiveRefresh() {
  if (_layoutRefreshTimer) clearTimeout(_layoutRefreshTimer);
  _layoutRefreshTimer = setTimeout(async () => {
    _layoutRefreshTimer = null;
    updateViewportCssVars();

    const isStorageReady = Boolean(rootHandle || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
    if (!isStorageReady) return;

    if ((activeTab === 'team' || activeTab === 'decisions') && typeof renderTeamPanel === 'function') {
      renderTeamPanel();
      return;
    }
    if (activeTab === 'planner' && typeof renderPlanner === 'function') {
      renderPlanner();
      return;
    }
    if (activeTab === 'retro' && typeof renderRetroPanel === 'function') {
      renderRetroPanel();
      return;
    }
    if (activeTab === 'chat' && window.AIChatController) {
      window.AIChatController.render();
      return;
    }
    if (typeof renderBoard === 'function') {
      renderBoard();
    }
  }, 120);
}

async function refreshOpenNoteIfChanged(reason = 'focus') {
  const isStorageReady = Boolean(rootHandle || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!currentNote?.path || !isStorageReady) return;

  const now = Date.now();
  if (now - _lastFocusedNoteRefreshAt < 1000) return;
  _lastFocusedNoteRefreshAt = now;

  const selfSavedAt = (typeof _lastNoteSelfSavedAt !== 'undefined' ? _lastNoteSelfSavedAt : 0) ||
                      (typeof window !== 'undefined' && window._lastNoteSelfSavedAt ? window._lastNoteSelfSavedAt : 0) ||
                      (typeof globalThis !== 'undefined' && globalThis._lastNoteSelfSavedAt ? globalThis._lastNoteSelfSavedAt : 0);
  if (now - selfSavedAt < 8000) return;

  const cleanNoteId = currentNote.id || String(currentNote.path || '').replace(/^notes\//, '').replace(/\.html$/, '');
  if ((typeof isSaveInProgress === 'function' && isSaveInProgress()) ||
      (typeof _activeSavePromise !== 'undefined' && _activeSavePromise) ||
      (typeof StorageAPI !== 'undefined' && cleanNoteId && StorageAPI._syncQueue?.has(cleanNoteId))) {
    return;
  }

  const overlayVisible = document.getElementById('note-edit-overlay')?.style.display !== 'none';
  const dailyReviewStepOpen = typeof DailyReviewController !== 'undefined'
    && DailyReviewController
    && typeof activeTab !== 'undefined'
    && activeTab === 'daily-review'
    && (DailyReviewController.currentStep === 4 || DailyReviewController.currentStep === 5 || DailyReviewController.currentStep === 3)
    && (!!DailyReviewController.activeNotePath || DailyReviewController.currentStep === 5);
  if (!_isFocusedMode && !overlayVisible && !dailyReviewStepOpen) return;

  try {
    const html = await StorageAPI.readNoteContent(currentNote.path);
    if (!html && (!currentNote.originalHTML || currentNote.originalHTML.trim() === '')) return;

    const normDisk = (html || '').replace(/\r\n/g, '\n').trim();
    const normCurrent = (currentNote.originalHTML || '').replace(/\r\n/g, '\n').trim();
    if (normDisk === normCurrent) return;

    const parsed = parseNoteHTML(html || '');

    const isViewMode = document.querySelector('.overlay-panel')?.classList.contains('overlay-view-mode');
    if (isViewMode) {
      currentNote = { ...currentNote, originalHTML: html, ...parsed };
      const ta = document.getElementById('edit-textarea');
      if (ta) {
        let cleanHTML = parsed.mainHTML || '<p><br></p>';
        if (typeof resolveNoteImages === 'function') {
          cleanHTML = await resolveNoteImages(cleanHTML);
        }
        ta.innerHTML = cleanHTML;
      }
      syncPreview();
      dismissReloadBanner();
    } else {
      const cleanFn = (typeof window !== 'undefined' && typeof window.cleanHtmlBeforeSave === 'function')
        ? window.cleanHtmlBeforeSave
        : ((s) => String(s || '').trim());
      const diskMainHTML = cleanFn(parsed.mainHTML || '').trim();
      const currentMainHTML = cleanFn(currentNote.mainHTML || '').trim();
      const diskTitle = (parsed.title || '').trim();
      const currentTitle = (currentNote.title || '').trim();

      if (diskMainHTML === currentMainHTML && diskTitle === currentTitle) {
        // Only metadata or tags changed on disk (e.g. from planner sync)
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

      SecretaryUI.noteEditor.set('isReloadBannerVisible', true);
    }
  } catch (e) {
    console.warn(`Focused-note refresh failed (${reason})`, e);
  }
}

function bindResponsiveLayoutHooks() {
  if (window._secretaryResponsiveHooksBound) return;
  window._secretaryResponsiveHooksBound = true;

  updateViewportCssVars();

  const onDisplayGeometryMaybeChanged = () => {
    const vw = Math.round(window.visualViewport?.width || window.innerWidth || 0);
    const vh = Math.round(window.visualViewport?.height || window.innerHeight || 0);
    const dpr = window.devicePixelRatio || 1;
    const sig = `${vw}x${vh}@${dpr}`;
    if (sig === _lastViewportSig) return;
    _lastViewportSig = sig;
    queueResponsiveRefresh();
  };

  window.addEventListener('resize', onDisplayGeometryMaybeChanged);
  window.addEventListener('orientationchange', onDisplayGeometryMaybeChanged);
  window.addEventListener('pageshow', onDisplayGeometryMaybeChanged);
  window.addEventListener('focus', () => {
    onDisplayGeometryMaybeChanged();
    refreshOpenNoteIfChanged('focus');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      onDisplayGeometryMaybeChanged();
      refreshOpenNoteIfChanged('visibility');
    }
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onDisplayGeometryMaybeChanged);
  }

  try {
    const dprMq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    dprMq.addEventListener('change', onDisplayGeometryMaybeChanged);
  } catch (e) {
    // Ignore unsupported matchMedia resolution listeners.
  }
}

if (typeof window !== 'undefined') {
  window.showToast = window.showToast || function(msg, isError = false) {
    if (typeof toast === 'function') {
      toast(msg, isError);
    } else if (typeof window.toast === 'function') {
      window.toast(msg, isError);
    } else {
      console.warn('[Toast]', msg);
    }
  };
}

// Keyboard shortcuts
// ═══ Keyboard & Resize ═══
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    if (editMode && typeof saveCurrentNote === 'function') saveCurrentNote();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === ',') {
    e.preventDefault();
    if (typeof switchTab === 'function') switchTab('prefs');
  }
  if ((e.ctrlKey || e.metaKey) && (e.key === 'w' || e.key === 'W')) {
    const isStandaloneChild = _isFocusedMode ||
      document.body.classList.contains('chat-window-mode') ||
      document.body.classList.contains('secretary-window-standalone') ||
      document.body.classList.contains('note-window-standalone') ||
      document.body.classList.contains('focus-pip-mode');

    if (isStandaloneChild) {
      e.preventDefault();
      if (_isFocusedMode && typeof closeNoteOverlay === 'function') {
        closeNoteOverlay();
      } else if (window.AppBridge?.windowControls?.close) {
        window.AppBridge.windowControls.close();
      } else if (window.electronAPI?.closeWindow) {
        window.electronAPI.closeWindow();
      }
      return;
    }
  }
  if (e.key === 'Escape') {
    if (e.defaultPrevented) return;
    const reactOverlay = window.__secretaryEscapeStack?.at(-1); // see useEscapeToClose.ts
    if (reactOverlay?.isOnTop()) return;
    if (reactOverlay) e.preventDefault(); // it is below the one that closes now
    if (typeof getAiActionState === 'function' && getAiActionState() === 'refactoring' && typeof RefactorModalController !== 'undefined') {
      RefactorModalController.cancelRefactor();
      return;
    }
    // They close themselves. React also crashes if the nodes of its dialogs are removed.
    if (document.querySelector('.dialog-overlay')) return;
    const nestedOverlay = document.getElementById('nested-note-overlay');
    if (nestedOverlay && nestedOverlay.style.display !== 'none') { closeNestedNoteOverlay(); return; }
    const matrixPickerOverlay = document.getElementById('todo-matrix-picker-overlay');
    if (matrixPickerOverlay && matrixPickerOverlay.style.display !== 'none') {
      if (typeof closeSingleTodoMatrixPicker === 'function') closeSingleTodoMatrixPicker();
      return;
    }
    const todoOverlay = document.getElementById('todo-edit-overlay');
    if (todoOverlay && (todoOverlay.style.display === 'flex' || todoOverlay.style.display === 'block' || todoOverlay.classList.contains('active'))) {
      if (typeof requestCloseTodoOverlay === 'function') requestCloseTodoOverlay();
      else if (typeof closeTodoOverlay === 'function') closeTodoOverlay();
      return;
    }
    const activeModals = Array.from(document.querySelectorAll('.modal-overlay.active'));
    const topModal = activeModals[activeModals.length - 1];
    if (topModal) {
      if (typeof _requestCloseModalOverlay === 'function') {
        _requestCloseModalOverlay(topModal);
      } else {
        topModal.classList.remove('active');
      }
      return;
    }
    const overlay = document.getElementById('note-edit-overlay');
    if (overlay && overlay.classList.contains('active') && overlay.style.display !== 'none' && (typeof activeTab === 'undefined' || activeTab !== 'daily-review' || typeof DailyReviewController === 'undefined' || !DailyReviewController.currentStep)) {
      if (typeof requestCloseNoteOverlay === 'function') requestCloseNoteOverlay();
      else if (typeof closeNoteOverlay === 'function') closeNoteOverlay();
      return;
    }
    const drOverlay = document.getElementById('daily-review-overlay');
    if (drOverlay && drOverlay.style.display !== 'none' && typeof activeTab !== 'undefined' && activeTab === 'daily-review' && typeof DailyReviewController !== 'undefined' && DailyReviewController.currentStep > 0) {
      DailyReviewController.confirmQuit();
      return;
    }
    const setupStep = document.getElementById('landing-step-setup');
    const connectCard = document.getElementById('screen-connect-card');
    if (setupStep && setupStep.style.display !== 'none' && connectCard && connectCard.classList.contains('is-setup-step')) {
      if (typeof showLandingStep === 'function') {
        showLandingStep('welcome');
        return;
      }
    }
  }

  // Focus search box shortcut
  const activeEl = document.activeElement;
  const isEditing = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable);
  if (!isEditing) {
    if (e.key === '/' || ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'k'))) {
      const searchInput = document.getElementById('note-search');
      if (searchInput && searchInput.offsetParent !== null) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    }
  }
});

function makeDraggable(el, header) {
  let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
  header.onmousedown = dragMouseDown;

  function dragMouseDown(e) {
    e = e || window.event;
    if (e.target.closest('button') || e.target.closest('select') || e.target.closest('input')) return;
    e.preventDefault();
    pos3 = e.clientX;
    pos4 = e.clientY;
    document.onmouseup = closeDragElement;
    document.onmousemove = elementDrag;
  }

  function elementDrag(e) {
    e = e || window.event;
    e.preventDefault();
    pos1 = pos3 - e.clientX;
    pos2 = pos4 - e.clientY;
    pos3 = e.clientX;
    pos4 = e.clientY;
    
    let newTop = el.offsetTop - pos2;
    let newLeft = el.offsetLeft - pos1;
    
    const boundary = 5;
    if (newTop < boundary) newTop = boundary;
    if (newTop > window.innerHeight - el.offsetHeight - boundary) {
      newTop = window.innerHeight - el.offsetHeight - boundary;
    }
    if (newLeft < boundary) newLeft = boundary;
    if (newLeft > window.innerWidth - el.offsetWidth - boundary) {
      newLeft = window.innerWidth - el.offsetWidth - boundary;
    }
    
    el.style.top = newTop + "px";
    el.style.left = newLeft + "px";
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  }

  function closeDragElement() {
    document.onmouseup = null;
    document.onmousemove = null;
  }
}
window.makeDraggable = makeDraggable;
