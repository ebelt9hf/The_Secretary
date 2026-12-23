// @ts-nocheck
/**
 * Tab switching, responsive layout, and draggable windows.
 * Replaces legacy `js/app-shell.js`.
 */
import { getConnectScreenElement } from '../store/appChromeStore';
import { getDrElement } from '../store/dailyReviewStore';
import { hasActiveDialog } from '../store/dialogStore';
import { getActiveRegisteredModals } from '../store/modalStore';
import {
  getMainEditorElement,
  getNoteEditOverlayElement,
  getOverlayPanelElement,
  isNestedNoteVisible,
  isNoteEditOverlayOpen,
} from '../store/noteEditorHostStore';
import { getNoteSearchInputElement, setNotesToolbarState } from '../store/notesToolbarStore';
import { closeElectronWindow, getElectronApi } from '../services/platformGateway';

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

/**
 * Refreshes the toolbars of the notes board after a change of tab or lane axis. React shows them
 * only on the notes board (`useIsNotesBoard` in src/store/notesToolbarStore.ts).
 */
export function updateSubRowVisibility() {
  setNotesToolbarState({ laneAxis, weekSubGrouping });
  if (activeTab !== 'notes' || boardMode !== 'notes') {
    setNotesToolbarState({ filterBarOpen: false });
    return;
  }
  if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();
  if (typeof renderNotesBreadcrumbBar === 'function') renderNotesBreadcrumbBar();
}

let _lastDependencyLoadingHintAt = 0;
export function notifyLoadingDependency(featureLabel = '') {
  const now = Date.now();
  if (now - _lastDependencyLoadingHintAt < 1200) return;
  _lastDependencyLoadingHintAt = now;

  const loadingLabel = t('common.loading') || 'Loading...';
  const suffix = featureLabel ? ` ${featureLabel}` : '';
  toast(`${loadingLabel}${suffix}`.trim(), false);
}
window.notifyLoadingDependency = notifyLoadingDependency;

// ═══ UI – Tab switching ═══
export async function switchTab(tab) {
  if (tab === 'chat') {
    if (typeof window.toggleFloatingChat === 'function') {
      window.toggleFloatingChat();
    }
    return;
  }
  if (typeof globalThis.startupState !== 'undefined' && globalThis.startupState !== 'BOOT_READY' && tab !== 'notes' && tab !== 'todos' && tab !== 'chat') {
    notifyLoadingDependency();
  }

  const overlay = getNoteEditOverlayElement();
  const isOverlayVisible = isNoteEditOverlayOpen() || Boolean(overlay && overlay.style.display !== 'none');
  if (isOverlayVisible && currentNote) {
    if (typeof autoSaveNote === 'function') {
      await autoSaveNote({ silent: true, isFinal: true });
    }
    lastActiveNoteForTab[activeTab] = currentNote.path;
  } else {
    lastActiveNoteForTab[activeTab] = null;
  }

  if (typeof SecretaryUI !== 'undefined' && SecretaryUI.overlays?.set) {
    SecretaryUI.overlays.set('noteEdit', false);
  }
  if (overlay) overlay.style.display = 'none';

  if (activeTab === 'daily-review' && tab !== 'daily-review') {
    if (window.DailyReviewController && typeof window.DailyReviewController.pause === 'function') {
      window.DailyReviewController.pause();
    }
  }

  activeTab = tab;
  if (typeof window.updateRetroFlashAndHoverState === 'function') {
    window.updateRetroFlashAndHoverState();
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
    updateSubRowVisibility();
    renderBoard();
  } else if (tab === 'prefs') {
    updateSubRowVisibility();
    renderGroupNav();
    renderPrefs();
  } else if (tab === 'planner') {
    updateSubRowVisibility();
    window._plannerInitialScrollDone = false; // Allow auto-scroll
    renderPlanner();
  } else if (tab === 'decisions') {
    if (typeof activeCollabView !== 'undefined') {
      activeCollabView = 'registry';
    }
    updateSubRowVisibility();
    renderTeamPanel();
  } else if (tab === 'team') {
    if (typeof activeCollabView !== 'undefined' && activeCollabView === 'registry') {
      activeCollabView = 'org';
    }
    updateSubRowVisibility();
    renderTeamPanel();
  } else if (tab === 'retro') {
    updateSubRowVisibility();
    renderRetroPanel();
  } else if (tab === 'daily-review') {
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

export function toggleShowDone() {
  showDoneTodos = !showDoneTodos;
  renderBoard();
}

export async function confirmClearDone() {
  const n = getTodosByPriority('Done').length;
  if (!n) { toast(t('common.noDoneTodos')); return; }
  const confirmed = await showConfirmDialog(t('confirm.deleteDoneTodos', { count: n }), { isDanger: true, confirmLabel: '🗑️ ' + (t('todo.delete') || 'Delete') });
  if (!confirmed) return;
  await clearDone();
}

// Keep viewport-dependent layouts stable across monitor moves and browser resize.
let _lastViewportSig = '';
let _layoutRefreshTimer = null;
if (typeof globalThis._lastFocusedNoteRefreshAt === 'undefined') globalThis._lastFocusedNoteRefreshAt = 0;

export function updateViewportCssVars() {
  const vh = Math.max(320, Math.round(window.visualViewport?.height || window.innerHeight || 0));
  document.documentElement.style.setProperty('--app-vh', `${vh}px`);
}

export function queueResponsiveRefresh() {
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

export async function refreshOpenNoteIfChanged(reason = 'focus') {
  const isStorageReady = Boolean(rootHandle || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!currentNote?.path || !isStorageReady) return;

  const now = Date.now();
  if (now - (globalThis._lastFocusedNoteRefreshAt || 0) < 1000) return;
  globalThis._lastFocusedNoteRefreshAt = now;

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

  const overlayEl = getNoteEditOverlayElement();
  const overlayVisible = isNoteEditOverlayOpen() || overlayEl?.style.display !== 'none';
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

    const isViewMode = getOverlayPanelElement()?.classList.contains('overlay-view-mode');
    if (isViewMode) {
      currentNote = { ...currentNote, originalHTML: html, ...parsed };
      const ta = getMainEditorElement();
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

export function bindResponsiveLayoutHooks() {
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
    if (typeof window.switchTab === 'function') window.switchTab('prefs');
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
      } else if (getElectronApi()?.closeWindow) {
        closeElectronWindow();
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
    if (hasActiveDialog()) return;
    if (isNestedNoteVisible()) { closeNestedNoteOverlay(); return; }
    if (typeof SecretaryUI !== 'undefined' && SecretaryUI.overlays?.get('todoMatrixPicker')) {
      if (typeof closeSingleTodoMatrixPicker === 'function') closeSingleTodoMatrixPicker();
      return;
    }
    if (typeof SecretaryUI !== 'undefined' && SecretaryUI.overlays?.get('todoEdit')) {
      if (typeof requestCloseTodoOverlay === 'function') requestCloseTodoOverlay();
      else if (typeof closeTodoOverlay === 'function') closeTodoOverlay();
      return;
    }
    const activeModals = getActiveRegisteredModals();
    const topModal = activeModals[activeModals.length - 1];
    if (topModal) {
      if (typeof _requestCloseModalOverlay === 'function') {
        _requestCloseModalOverlay(topModal);
      } else {
        topModal.classList.remove('active');
      }
      return;
    }
    const overlay = getNoteEditOverlayElement();
    const isNoteEditActive = isNoteEditOverlayOpen() || Boolean(overlay && overlay.classList.contains('active') && overlay.style.display !== 'none');
    if (isNoteEditActive && (typeof activeTab === 'undefined' || activeTab !== 'daily-review' || typeof DailyReviewController === 'undefined' || !DailyReviewController.currentStep)) {
      if (typeof requestCloseNoteOverlay === 'function') requestCloseNoteOverlay();
      else if (typeof closeNoteOverlay === 'function') closeNoteOverlay();
      return;
    }
    const drOverlay = getDrElement('overlay');
    if (drOverlay && drOverlay.style.display !== 'none' && typeof activeTab !== 'undefined' && activeTab === 'daily-review' && typeof DailyReviewController !== 'undefined' && DailyReviewController.currentStep > 0) {
      DailyReviewController.confirmQuit();
      return;
    }
    if (getConnectScreenElement() && typeof SecretaryUI !== 'undefined' && SecretaryUI.startScreen?.get('step') === 'setup') {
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
      const searchInput = getNoteSearchInputElement();
      if (searchInput && searchInput.offsetParent !== null) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    }
  }
});

export function makeDraggable(el, header) {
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


export function installShellModule(): void {
  globalThis._lastFocusedNoteRefreshAt = 0;
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  const exportsObj: Record<string, unknown> = {
    updateSubRowVisibility,
    notifyLoadingDependency,
    switchTab,
    toggleShowDone,
    confirmClearDone,
    updateViewportCssVars,
    queueResponsiveRefresh,
    refreshOpenNoteIfChanged,
    bindResponsiveLayoutHooks,
    makeDraggable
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
