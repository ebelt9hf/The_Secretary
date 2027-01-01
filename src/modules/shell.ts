/**
 * Tab switching, responsive layout, and draggable windows.
 * Replaces legacy `js/app-shell.js`.
 */
import { editorDocument, forEachNoteSession } from '../services/noteSessions';
import { resetUndo } from './noteEditor/undo';
import { getConnectScreenElement } from '../store/appChromeStore';
import { getDrElement } from '../store/dailyReviewStore';
import { hasActiveDialog } from '../store/dialogStore';
import { getActiveRegisteredModals, requestCloseModalOverlay } from '../store/modalStore';
import { isInOwnWindow } from '../services/dialogWindows';
import { getMatrixPickerOverlayElement, getTodoEditOverlayElement } from '../store/todosOverlaysStore';
import {
  getMainEditorElement,
  getNoteEditOverlayElement,
  getOverlayPanelElement,
  isNestedNoteVisible,
  isNoteEditOverlayOpen,
} from '../store/noteEditorHostStore';
import { getNoteSearchInputElement, setNotesToolbarState } from '../store/notesToolbarStore';
import { closeElectronWindow, getElectronApi } from '../services/platformGateway';
import { noteEditorRepository } from '../store/ui/noteEditorRepository';
import { overlaysRepository } from '../store/ui/overlaysRepository';
import { startScreenRepository } from '../store/ui/startScreenRepository';
import { changeNote } from '../store/domain/notesStore';
import { setCurrentNote } from '../store/selectionStore';

interface ShellNoteItem {
  readonly id?: string;
  readonly path?: string;
  readonly mainHTML?: string;
  readonly originalHTML?: string;
  readonly title?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly [key: string]: unknown;
}

declare let laneAxis: string;
declare let weekSubGrouping: string;
declare let activeTab: string;
declare let boardMode: string;
declare let expandedLaneVal: string | null;
declare const currentNote: ShellNoteItem | null;
declare const lastActiveNoteForTab: Record<string, string | null | undefined>;
declare let showDoneTodos: boolean;
declare let activeCollabView: string | undefined;
declare const rootHandle: unknown;
declare const StorageAPI: {
  getStorageEngine?: () => string;
  _syncQueue?: Set<string>;
  readNoteContent: (path: string) => Promise<string>;
};
declare const _lastNoteSelfSavedAt: number | undefined;
declare const _activeSavePromise: unknown;
declare const DailyReviewController: {
  currentStep?: number;
  activeNotePath?: string | null;
  confirmQuit: () => void;
} | undefined;
declare const _isFocusedMode: boolean;
declare const editMode: boolean;
declare const RefactorModalController: { cancelRefactor: () => void } | undefined;

declare function renderNotesWorkstreamBar(): void;
declare function renderNotesBreadcrumbBar(): void;
declare function t(key: string, vars?: Record<string, string | number>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function autoSaveNote(opts?: { silent?: boolean; isFinal?: boolean }): Promise<void>;
declare function ensureTodosManifestFullyLoaded(): Promise<void>;
declare function renderBoard(): void;
declare function renderGroupNav(): void;
declare function renderPrefs(): void;
declare function renderPlanner(): void;
declare function renderTeamPanel(): void;
declare function renderRetroPanel(): void;
declare function openNoteOverlay(path: string): Promise<void>;
declare function updateUrlHash(): void;
declare function getTodosByPriority(priority: string): unknown[];
declare function showConfirmDialog(msg: string, opts?: { isDanger?: boolean; confirmLabel?: string }): Promise<boolean>;
declare function clearDone(): Promise<void>;
declare function isSaveInProgress(): boolean;
declare function parseNoteHTML(html: string): Partial<ShellNoteItem>;
declare function resolveNoteImages(html: string, options?: { whileScrolling?: boolean }): Promise<string>;
declare function syncPreview(): void;
declare function dismissReloadBanner(): void;
declare function populateTagEditor(id: string, tags: readonly string[] | undefined, type: string): void;
declare function saveCurrentNote(): void;
declare function closeNoteOverlay(): void;
declare function getAiActionState(): string;
declare function closeNestedNoteOverlay(): void;
declare function closeSingleTodoMatrixPicker(): void;
declare function requestCloseTodoOverlay(): void;
declare function closeTodoOverlay(): void;
declare function requestCloseNoteOverlay(): void;
declare function showLandingStep(step: string): void;

type ShellWindow = Window & {
  __SECRETARY_REACT_MOUNTED__?: boolean;
  notifyLoadingDependency?: typeof notifyLoadingDependency;
  _plannerInitialScrollDone?: boolean;
  _secretaryResponsiveHooksBound?: boolean;
  _lastNoteSelfSavedAt?: number;
  cleanHtmlBeforeSave?: (html: string) => string;
  showToast?: (msg: string, isError?: boolean) => void;
  toast?: (msg: string, isError?: boolean) => void;
  __secretaryEscapeStack?: Array<{ isOnTop: () => boolean; getDocument?: () => Document; close?: () => void }>;
  makeDraggable?: typeof makeDraggable;
};

type ShellGlobal = typeof globalThis & {
  startupState?: string;
  _lastFocusedNoteRefreshAt?: number;
  _lastNoteSelfSavedAt?: number;
};

// App shell: tabs, layout refresh, global keyboard shortcuts and draggable windows.

(function initElectronEnvironment() {
  const applyEnv = () => {
    const w = window as ShellWindow;
    const bridge = w.AppBridge as { windowManager?: { init: () => void } } | undefined;
    if (!w.__SECRETARY_REACT_MOUNTED__ && bridge?.windowManager) {
      bridge.windowManager.init();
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
export function updateSubRowVisibility(): void {
  setNotesToolbarState({ laneAxis, weekSubGrouping });
  if (activeTab !== 'notes' || boardMode !== 'notes') {
    setNotesToolbarState({ filterBarOpen: false });
    return;
  }
  if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();
  if (typeof renderNotesBreadcrumbBar === 'function') renderNotesBreadcrumbBar();
}

let _lastDependencyLoadingHintAt = 0;
export function notifyLoadingDependency(featureLabel = ''): void {
  const now = Date.now();
  if (now - _lastDependencyLoadingHintAt < 1200) return;
  _lastDependencyLoadingHintAt = now;

  const loadingLabel = t('common.loading') || 'Loading...';
  const suffix = featureLabel ? ` ${featureLabel}` : '';
  toast(`${loadingLabel}${suffix}`.trim(), false);
}
(window as ShellWindow).notifyLoadingDependency = notifyLoadingDependency;

// ═══ UI – Tab switching ═══
export async function switchTab(tab: string): Promise<void> {
  if (tab === 'chat') {
    if (typeof window.toggleFloatingChat === 'function') {
      window.toggleFloatingChat();
    }
    return;
  }
  const g = globalThis as ShellGlobal;
  if (typeof g.startupState !== 'undefined' && g.startupState !== 'BOOT_READY' && tab !== 'notes' && tab !== 'todos' && tab !== 'chat') {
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
    if (activeTab === 'daily-review' && tab !== 'daily-review') {
      await (window.DailyReviewController as { saveOpenNote?: () => Promise<void> } | undefined)?.saveOpenNote?.();
    }
    lastActiveNoteForTab[activeTab] = null;
  }

  overlaysRepository.set('noteEdit', false);
  if (overlay) overlay.style.display = 'none';

  const drCtrl = window.DailyReviewController as { pause?: () => void; resume?: () => void } | undefined;
  if (activeTab === 'daily-review' && tab !== 'daily-review') {
    if (drCtrl && typeof drCtrl.pause === 'function') {
      drCtrl.pause();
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
    (window as ShellWindow)._plannerInitialScrollDone = false; // Allow auto-scroll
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
    if (drCtrl && typeof drCtrl.resume === 'function') {
      drCtrl.resume();
    } else {
      notifyLoadingDependency('Daily Review');
      setTimeout(() => {
        const latestDr = window.DailyReviewController as { resume?: () => void } | undefined;
        if (activeTab === 'daily-review' && latestDr && typeof latestDr.resume === 'function') {
          latestDr.resume();
        }
      }, 120);
    }
  } else if (tab === 'chat') {
    updateSubRowVisibility();
    const chatCtrl = window.AIChatController as { render?: () => void } | undefined;
    if (chatCtrl?.render) chatCtrl.render();
  }

  const nextNotePath = lastActiveNoteForTab[tab];
  if (nextNotePath && tab !== 'daily-review') {
    if (typeof openNoteOverlay === 'function') {
      await openNoteOverlay(nextNotePath);
    }
  } else {
    setCurrentNote(null);
    updateUrlHash();
  }
}

export function toggleShowDone(): void {
  showDoneTodos = !showDoneTodos;
  renderBoard();
}

export async function confirmClearDone(): Promise<void> {
  const n = getTodosByPriority('Done').length;
  if (!n) { toast(t('common.noDoneTodos')); return; }
  const confirmed = await showConfirmDialog(t('confirm.deleteDoneTodos', { count: n }), { isDanger: true, confirmLabel: t('todo.delete') || 'Delete' });
  if (!confirmed) return;
  await clearDone();
}

// Keep viewport-dependent layouts stable across monitor moves and browser resize.
let _lastViewportSig = '';
let _layoutRefreshTimer: ReturnType<typeof setTimeout> | null = null;
const shellGlobal = globalThis as ShellGlobal;
if (typeof shellGlobal._lastFocusedNoteRefreshAt === 'undefined') shellGlobal._lastFocusedNoteRefreshAt = 0;

export function updateViewportCssVars(): void {
  const vh = Math.max(320, Math.round(window.visualViewport?.height || window.innerHeight || 0));
  document.documentElement.style.setProperty('--app-vh', `${vh}px`);
}

export function queueResponsiveRefresh(): void {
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
    const chatCtrl = window.AIChatController as { render?: () => void } | undefined;
    if (activeTab === 'chat' && chatCtrl?.render) {
      chatCtrl.render();
      return;
    }
    if (typeof renderBoard === 'function') {
      renderBoard();
    }
  }, 120);
}

/** Looks for changes that came from outside, in every open note. */
export async function refreshOpenNoteIfChanged(reason = 'focus'): Promise<void> {
  const g = globalThis as ShellGlobal;
  const now = Date.now();
  if (now - (g._lastFocusedNoteRefreshAt || 0) < 1000) return;
  await forEachNoteSession(() => refreshNoteIfChanged(reason));
}

async function refreshNoteIfChanged(reason: string): Promise<void> {
  const isStorageReady = Boolean(rootHandle || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!currentNote?.path || !isStorageReady) return;

  const g = globalThis as ShellGlobal;
  const w = (typeof window !== 'undefined' ? window : {}) as ShellWindow;
  const now = Date.now();
  g._lastFocusedNoteRefreshAt = now;

  const selfSavedAt = (typeof _lastNoteSelfSavedAt !== 'undefined' ? _lastNoteSelfSavedAt : 0) ||
                      (w._lastNoteSelfSavedAt || 0) ||
                      (g._lastNoteSelfSavedAt || 0);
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
      setCurrentNote({ ...currentNote, originalHTML: html, ...parsed });
      const ta = getMainEditorElement();
      if (ta) {
        let cleanHTML = parsed.mainHTML || '<p><br></p>';
        if (typeof resolveNoteImages === 'function') {
          cleanHTML = await resolveNoteImages(cleanHTML, { whileScrolling: true });
        }
        ta.innerHTML = cleanHTML;
        resetUndo(ta);
      }
      syncPreview();
      dismissReloadBanner();
    } else {
      const cleanFn = (typeof w.cleanHtmlBeforeSave === 'function')
        ? w.cleanHtmlBeforeSave
        : ((s: string) => String(s || '').trim());
      const diskMainHTML = cleanFn(parsed.mainHTML || '').trim();
      const currentMainHTML = cleanFn(currentNote.mainHTML || '').trim();
      const diskTitle = (parsed.title || '').trim();
      const currentTitle = (currentNote.title || '').trim();

      if (diskMainHTML === currentMainHTML && diskTitle === currentTitle) {
        // Only metadata or tags changed on disk (e.g. from planner sync)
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

      noteEditorRepository.set('isReloadBannerVisible', true);
    }
  } catch (e) {
    console.warn(`Focused-note refresh failed (${reason})`, e);
  }
}

export function bindResponsiveLayoutHooks(): void {
  const w = window as ShellWindow;
  if (w._secretaryResponsiveHooksBound) return;
  w._secretaryResponsiveHooksBound = true;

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
  const w = window as ShellWindow;
  w.showToast = w.showToast || function(msg: string, isError = false) {
    if (typeof toast === 'function') {
      toast(msg, isError);
    } else if (typeof w.toast === 'function') {
      w.toast(msg, isError);
    } else {
      console.warn('[Toast]', msg);
    }
  };
}

// Keyboard shortcuts
// ═══ Keyboard & Resize ═══
document.addEventListener('keydown', (e: KeyboardEvent) => {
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
    // See useEscapeToClose.ts. A dialog in its own window has its own Escape (dialogWindows.ts).
    const reactOverlay = (window as ShellWindow).__secretaryEscapeStack
      ?.filter((item) => (item.getDocument?.() ?? document) === document).at(-1);
    if (reactOverlay?.isOnTop()) return;
    if (reactOverlay) e.preventDefault(); // it is below the one that closes now
    if (typeof getAiActionState === 'function' && getAiActionState() === 'refactoring' && typeof RefactorModalController !== 'undefined' && RefactorModalController) {
      RefactorModalController.cancelRefactor();
      return;
    }
    // They close themselves. React also crashes if the nodes of its dialogs are removed.
    if (hasActiveDialog()) return;
    if (isNestedNoteVisible()) { closeNestedNoteOverlay(); return; }
    if (overlaysRepository.get('todoMatrixPicker') && !isInOwnWindow(getMatrixPickerOverlayElement())) {
      if (typeof closeSingleTodoMatrixPicker === 'function') closeSingleTodoMatrixPicker();
      return;
    }
    if (overlaysRepository.get('todoEdit') && !isInOwnWindow(getTodoEditOverlayElement())) {
      if (typeof requestCloseTodoOverlay === 'function') requestCloseTodoOverlay();
      else if (typeof closeTodoOverlay === 'function') closeTodoOverlay();
      return;
    }
    const activeModals = getActiveRegisteredModals().filter((modal) => !isInOwnWindow(modal));
    const topModal = activeModals[activeModals.length - 1];
    if (topModal) {
      void requestCloseModalOverlay(topModal);
      return;
    }
    const overlay = getNoteEditOverlayElement();
    const isNoteEditActive = isNoteEditOverlayOpen() || Boolean(overlay && overlay.classList.contains('active') && overlay.style.display !== 'none');
    if (isNoteEditActive && (typeof activeTab === 'undefined' || activeTab !== 'daily-review' || typeof DailyReviewController === 'undefined' || !DailyReviewController?.currentStep)) {
      if (typeof requestCloseNoteOverlay === 'function') requestCloseNoteOverlay();
      else if (typeof closeNoteOverlay === 'function') closeNoteOverlay();
      return;
    }
    const drOverlay = getDrElement('overlay');
    if (drOverlay && drOverlay.style.display !== 'none' && typeof activeTab !== 'undefined' && activeTab === 'daily-review' && typeof DailyReviewController !== 'undefined' && (DailyReviewController?.currentStep ?? 0) > 0) {
      DailyReviewController!.confirmQuit();
      return;
    }
    if (getConnectScreenElement() && startScreenRepository.get('step') === 'setup') {
      if (typeof showLandingStep === 'function') {
        showLandingStep('welcome');
        return;
      }
    }
  }

  // Focus search box shortcut
  const activeEl = document.activeElement as HTMLElement | null;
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

export function makeDraggable(el: HTMLElement, header: HTMLElement): void {
  let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
  header.onmousedown = dragMouseDown;

  function dragMouseDown(e: MouseEvent) {
    const evt = e || (window.event as MouseEvent);
    const target = evt.target as HTMLElement | null;
    if (target?.closest('button') || target?.closest('select') || target?.closest('input')) return;
    evt.preventDefault();
    pos3 = evt.clientX;
    pos4 = evt.clientY;
    document.onmouseup = closeDragElement;
    document.onmousemove = elementDrag;
  }

  function elementDrag(e: MouseEvent) {
    const evt = e || (window.event as MouseEvent);
    evt.preventDefault();
    pos1 = pos3 - evt.clientX;
    pos2 = pos4 - evt.clientY;
    pos3 = evt.clientX;
    pos4 = evt.clientY;
    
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
(window as ShellWindow).makeDraggable = makeDraggable;


export function installShellModule(): void {
  (globalThis as ShellGlobal)._lastFocusedNoteRefreshAt = 0;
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
