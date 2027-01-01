// Opens a note in the editor.
import { canShareNoteWindows, focusNoteWindow, openNoteWindow } from '../../services/noteWindows';
import { editorDocument, editorWindow, isInNoteWindow } from '../../services/noteSessions';
import { resetUndo } from './undo';
import { withNoteWindow } from '../../services/noteWindowReservation';
import { notifyNoteWindowReady } from '../../services/platformGateway';
import { changeNote } from '../../store/domain/notesStore';
import {
  getContainerElement, getLeftPaneElement, getMainEditorElement, getNoteEditOverlayElement, getSummaryEditorElement,
  getTitleInputElement, noteEditorStoreBridge, setSelectedNoteCardPath,
} from '../../store/noteEditorHostStore';
import { isPlannerDynamicModalOpen } from '../../store/plannerDialogsStore';
import { setCurrentNote } from '../../store/selectionStore';
import { autoSaveNote, clearAutoSave } from './autosave';
import { ConflictResolverController } from './conflicts';
import { _dismissDecisionPicker } from './decisionPicker';
import { _applyMetadataCollapseState, _updateMetaTitlePreview, updateTitleRenameHint } from './fields';
import { dismissReloadBanner } from './history';
import { resolveNoteImages } from './images';
import { syncImageStrip } from './imageStrip';
import { renderInspectorPanel } from './inspector';
import { closeLinkNotePicker } from './linkedNotes';
import { showNoteNotices } from './noteNotices';
import { updateNoteWindowTitle } from './noteWindow';
import { _renderPlannerBlocksForNote } from './plannerBlocks';
import { updateReviewNoteButtonState } from './reviewed';
import { setSaveIndicator } from './saveStatus';
import {
  _uiRepo, appBridge, dailyReviewCtrl, isNoteEditOverlayOpen, pwaManager, setNoteEditorUI,
  setOverlaysUI,
} from './shared';
import { editorState } from './state';
import { populateTagEditor, readTagEditor } from './tagEditor';
import { getDefaultNoteTemplateHTML } from './templates';
import { syncTodoMarkersFromDOM } from './todoMarkers';
import type { OverlayNoteRecord, OverlayOpenOptions, OverlayPlannerEvent, OverlaySnapshotItem } from './types';
import { setOverlayViewMode, syncPreview } from './viewMode';
import { populateWorkstreamEditor } from './workstreams';
import { applyEditorZoom } from './zoom';

declare const rootHandle: { isDemo?: boolean } | null | undefined;
declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare const plannerEvents: OverlayPlannerEvent[];
declare let activeTab: string;
declare let editMode: boolean;
declare let metadataCollapsed: boolean;
declare let lastActiveNoteForTab: Record<string, string | null | undefined>;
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
declare const LLMService: {
  isEnabled: () => boolean;
  generateNoteSummary?: (note: OverlayNoteRecord, noteContent: string) => Promise<string>;
} | undefined;
declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function renderLatexInElement(el: Element): void;
declare function formatLocalDateValue(d: Date): string;
declare function generateNoteId(): string;
declare function getMetaByPath(path: string): OverlayNoteRecord | null | undefined;
declare function getMetaById(id: string): OverlayNoteRecord | null | undefined;
declare function upsertManifest(note: OverlayNoteRecord): void;
declare function parseNoteHTML(html: string): OverlayNoteRecord;
declare function buildNewNoteHTML(note: OverlayNoteRecord): string;
declare function isFocusedNoteWindow(): boolean;
declare function updateUrlHash(params?: Record<string, string | null | undefined>): void;
declare function syncTagsBetweenBlocAndNote(ev: OverlayPlannerEvent, note: OverlayNoteRecord): Promise<void>;
declare function setAiActionState(state: string): void;
declare function syncAiEditorButtonState(): void;
declare function updateLLMToolbarVisibility(): void;
declare function renderLeftPaneSuggestions(note?: OverlayNoteRecord | null): void;
declare function _setupEditorToolbarFocusListeners(): void;

const _workstreamTagChangeListeners = new WeakMap<HTMLElement, EventListener>();
const _boundLiveTitleSyncInputs = new WeakSet<HTMLElement>();

export async function openNoteOverlay(
  path: string | null | undefined,
  prefillGroup?: string | null,
  prefillMajor?: string | null,
  isPop = false,
  prefillTopic: string | null = null,
  options: OverlayOpenOptions = {}
): Promise<void> {
  const normKey = String(path || '__new__');
  if (editorState._activeOpenNotePromise && editorState._activeOpenNotePath === normKey) {
    return await editorState._activeOpenNotePromise;
  }
  editorState._activeOpenNotePath = normKey;
  editorState._activeOpenNotePromise = (async () => {
    editorState._isNoteLoading = true;
    try {
      await _doOpenNoteOverlay(path, prefillGroup, prefillMajor, isPop, prefillTopic, options);
    } finally {
      editorState._isNoteLoading = false;
      editorState._activeOpenNotePromise = null;
      editorState._activeOpenNotePath = null;
    }
  })();
  return await editorState._activeOpenNotePromise;
}

export async function _doOpenNoteOverlay(
  path: string | null | undefined,
  prefillGroup?: string | null,
  prefillMajor?: string | null,
  isPop = false,
  prefillTopic: string | null = null,
  options: OverlayOpenOptions = {}
): Promise<void> {
  const isDedicatedNoteWindow = (typeof isFocusedNoteWindow === 'function' ? isFocusedNoteWindow() : (typeof _isFocusedMode !== 'undefined' && _isFocusedMode)) || (location.hash && !location.hash.includes('tab=') && (location.hash.includes('note=') || location.hash.includes('path=') || location.hash.includes('preloaded=true')));
  const isSharedWindow = isInNoteWindow();
  const isInDailyReview = !isSharedWindow && (typeof activeTab !== 'undefined' && activeTab === 'daily-review') || !!options?.embeddedInDailyReview;
  const isViewOnly = (!!options?.viewMode || !!options?.previewOnly) && !options?.openInNewWindow;
  const bridge = appBridge();
  const isStandaloneApp = !!(
    bridge?.isElectron ||
    pwaManager()?.isStandalone ||
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: window-controls-overlay)').matches
    )) ||
    (typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true)
  );
  if (canShareNoteWindows() && !isInDailyReview && !isViewOnly && !options?.sameWindow) {
    if (path && focusNoteWindow({ id: getMetaByPath(path)?.id, path })) return;
    if (isStandaloneApp || options?.openInNewWindow || isSharedWindow) {
      const load = (): Promise<void> =>
        openNoteOverlay(path, prefillGroup, prefillMajor, false, prefillTopic, { ...options, sameWindow: true });
      if (openNoteWindow(load)) return;
      if (options?.openInNewWindow) toast(t('common.windowBlocked'), true);
    }
  }
  // The demo exists only in the memory of this window: another one would not find the note
  const isDemo = typeof rootHandle !== 'undefined' && !!rootHandle?.isDemo;
  if (!canShareNoteWindows() && !isDemo && bridge?.noteWindow?.open && (isStandaloneApp || options?.openInNewWindow) && (!isDedicatedNoteWindow || options?.openInNewWindow) && !options?.sameWindow && !isInDailyReview && !isViewOnly) {
    let meta: OverlayNoteRecord | null | undefined = null;
    if (path) {
      meta = (typeof getMetaByPath === 'function' ? getMetaByPath(path) : null)
        || (typeof getMetaById === 'function' ? getMetaById(path) : null)
        || (manifest && manifest.find(m => m.path === path || m.id === path || m.path?.replace(/\\/g, '/') === String(path).replace(/\\/g, '/')));
    }
    const normP = path ? String(path).replace(/\\/g, '/') : '';
    const resolvedNoteId = meta?.id || (normP && !normP.includes('/') ? normP : null);
    if (resolvedNoteId || path) {
      const opened = bridge.noteWindow.open(resolvedNoteId, normP || path || '');
      if (opened !== false) return;
    } else {
      setCurrentNote({ path: null, originalHTML: null, id: generateNoteId(), title: typeof t === 'function' ? t('common.untitledNote') : 'Untitled Note', date: formatLocalDateValue(new Date()),
      group_tags: prefillGroup ? [prefillGroup] : [], major_topic_tags: prefillMajor ? [prefillMajor] : [], topic_tags: prefillTopic ? [prefillTopic] : [], extra_tags: [], mainHTML: getDefaultNoteTemplateHTML(), summary: '' });
      const openWindow = bridge.noteWindow.open.bind(bridge.noteWindow);
      const opened = await withNoteWindow(async () => {
        const savedOk = await autoSaveNote({ silent: true, isFinal: true });
        if (!savedOk || !currentNote?.id || !currentNote?.path) return false;
        return openWindow(currentNote.id, currentNote.path.replace(/\\/g, '/'));
      });
      if (opened !== false) return;
    }
  }

  const overlay = getNoteEditOverlayElement();
  if (!overlay) return;

  editorState.activeInspectorTab = 'A';
  editorState.showDecisionPicker = false;
  editorState.decisionPickerQuery = '';
  editorState._lastImageStripSignature = '';
  if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
    editorDocument().removeEventListener('click', _dismissDecisionPicker);
  }
  closeLinkNotePicker();

  // Always ensure editor elements are properly restored to #note-edit-overlay .overlay-panel
  const drCtrl = dailyReviewCtrl();
  if (!isSharedWindow && drCtrl && typeof drCtrl.restoreStep3NoteEditor === 'function') {
    const isInsideDailyReviewStep = (typeof activeTab !== 'undefined' && activeTab === 'daily-review') &&
      (drCtrl.currentStep === 4 || drCtrl.currentStep === 5);
    if (!isInsideDailyReviewStep && !options?.embeddedInDailyReview) {
      drCtrl.restoreStep3NoteEditor();
    }
  }
  
  if (currentNote && isNoteEditOverlayOpen() && path !== currentNote.path && !isPop) {
    const saveOk = await autoSaveNote({ silent: true, isFinal: true });
    if (!saveOk) {
      toast(t('common.saveFailed', { message: t('editor.saveBeforeSwitch') }), true);
      return;
    }
    if (!_isFocusedMode) {
      editorState.overlayStack.push(currentNote.path);
    }
  } else if (!currentNote || !isNoteEditOverlayOpen() || _isFocusedMode) {
    editorState.overlayStack = [];
  }

  setNoteEditorUI('isBackVisible', !_isFocusedMode && editorState.overlayStack.length > 0);

  clearAutoSave();
  dismissReloadBanner(); // always hide the "updated in another window" banner on fresh open
  if (path) {
    try {
      let html = options?.previewHtml || (StorageAPI && StorageAPI.getNoteFromCache(path)) || await StorageAPI.readNoteContent(path);
      const meta: OverlayNoteRecord = (typeof getMetaByPath === 'function' ? getMetaByPath(path) : null)
        || (typeof getMetaById === 'function' ? getMetaById(path) : null)
        || (manifest && manifest.find(m => m.path === path || m.id === path))
        || {};
      if (!html) {
        html = (typeof buildNewNoteHTML === 'function') ? buildNewNoteHTML({
          id: meta.id || generateNoteId(),
          path,
          title: meta.title || '',
          date: meta.date || formatLocalDateValue(new Date()),
          group_tags: meta.group_tags || [],
          major_topic_tags: meta.major_topic_tags || [],
          topic_tags: meta.topic_tags || [],
          extra_tags: meta.extra_tags || [],
          mainHTML: getDefaultNoteTemplateHTML(),
          summary: meta.summary || ''
        }) : '';
      }
      const parsed = parseNoteHTML(html || '');
      setCurrentNote({
        path,
        originalHTML: html,
        ...parsed,
        id: meta.id || parsed.id || generateNoteId(),
        date: meta.date || parsed.date || formatLocalDateValue(new Date()),
        title: parsed.title || meta.title || '',
        group_tags: (parsed.group_tags && parsed.group_tags.length) ? parsed.group_tags : (meta.group_tags || []),
        major_topic_tags: (parsed.major_topic_tags && parsed.major_topic_tags.length) ? parsed.major_topic_tags : (meta.major_topic_tags || []),
        topic_tags: (parsed.topic_tags && parsed.topic_tags.length) ? parsed.topic_tags : (meta.topic_tags || []),
        extra_tags: (parsed.extra_tags && parsed.extra_tags.length) ? parsed.extra_tags : (meta.extra_tags || []),
        summary: parsed.summary || meta.summary || ''
      });
      if (!options?.previewOnly && typeof upsertManifest === 'function' && currentNote?.path) {
        const curMan = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];
        if (!curMan.some(m => m && m.path === currentNote?.path)) {
          upsertManifest(currentNote);
        }
      }
    } catch(e: unknown) {
      const msg = (e as { message?: string } | null)?.message || String(e || '');
      console.error('Could not open note content:', path, e);
      toast(t('common.couldNotOpenNote', { message: msg }), true);
      return;
    }
  } else {
    setCurrentNote({ path: null, originalHTML: null, id: generateNoteId(), title: typeof t === 'function' ? t('common.untitledNote') : 'Untitled Note', date: formatLocalDateValue(new Date()),
      group_tags: prefillGroup ? [prefillGroup] : [], major_topic_tags: prefillMajor ? [prefillMajor] : [], topic_tags: prefillTopic ? [prefillTopic] : [], extra_tags: [], mainHTML: getDefaultNoteTemplateHTML(), summary: '' });
  }

  if (!currentNote) return; // it was set just above

  // Check if opened from a bloc with tags (or options specify sourceEvent/fromBloc/collapseMetadata)
  let openedFromBlocWithTags = false;
  let sourceBloc: OverlayPlannerEvent | null = options?.sourceEvent || null;
  if (!sourceBloc && currentNote?.id && Array.isArray(plannerEvents)) {
    const curNoteId = String(currentNote.id || '').trim();
    sourceBloc = plannerEvents.find(ev => ev && (String(ev.noteId || '').trim() === curNoteId || (Array.isArray(ev.linkedNoteIds) && ev.linkedNoteIds.includes(curNoteId)))) || null;
  }
  if (sourceBloc) {
    const sGroups = Array.isArray(sourceBloc.group_tags) ? sourceBloc.group_tags.map(tag => String(tag).trim()).filter(Boolean) : [];
    const sMajors = Array.isArray(sourceBloc.major_topic_tags) ? sourceBloc.major_topic_tags.map(tag => String(tag).trim()).filter(Boolean) : [];
    const sTopics = Array.isArray(sourceBloc.topic_tags) ? sourceBloc.topic_tags.map(tag => String(tag).trim()).filter(Boolean) : [];
    if (sGroups.length > 0 || sMajors.length > 0 || sTopics.length > 0) {
      openedFromBlocWithTags = true;
    }
    if (typeof syncTagsBetweenBlocAndNote === 'function') {
      syncTagsBetweenBlocAndNote(sourceBloc, currentNote).catch(err => console.warn('Tag sync failed:', err));
    }
  }

  setNoteEditorUI('title', currentNote.title || '');
  setNoteEditorUI('date', currentNote.date || '');
  const summaryEditorEl = getSummaryEditorElement();
  if (summaryEditorEl) {
    const sumHTML = await resolveNoteImages(currentNote.summary || '<p><br></p>');
    summaryEditorEl.innerHTML = sumHTML;
    if (typeof renderLatexInElement === 'function') renderLatexInElement(summaryEditorEl);
    resetUndo(summaryEditorEl);
  }
  const aiEnabled = typeof LLMService !== 'undefined' && LLMService.isEnabled();
  noteEditorStoreBridge.syncAiControls?.({
    synced: true,
    actionState: 'idle',
    llmEnabled: aiEnabled,
    showSummary: aiEnabled,
    showAnalyze: true,
    showRefactor: aiEnabled,
  });
  if (typeof setAiActionState === 'function') {
    setAiActionState('idle');
  } else if (typeof syncAiEditorButtonState === 'function') {
    syncAiEditorButtonState();
  }
  
  const editArea = getMainEditorElement();
  if (editArea) {
    let cleanHTML = currentNote.mainHTML || getDefaultNoteTemplateHTML();
    if (typeof resolveNoteImages === 'function') {
      cleanHTML = await resolveNoteImages(cleanHTML, { whileScrolling: true });
    }
    if (typeof window.cleanHtmlBeforeSave === 'function') {
      cleanHTML = window.cleanHtmlBeforeSave(cleanHTML);
    }
    if (!cleanHTML || cleanHTML.trim() === '<p><br></p>' || cleanHTML.trim() === '<p></p>') {
      cleanHTML = getDefaultNoteTemplateHTML();
    }
    editArea.innerHTML = cleanHTML;
    if (typeof renderLatexInElement === 'function') renderLatexInElement(editArea);
    resetUndo(editArea);
  }
  showNoteNotices();
  populateTagEditor('editor-group', currentNote.group_tags,       'group');
  populateTagEditor('editor-major', currentNote.major_topic_tags, 'major');
  populateTagEditor('editor-topic', currentNote.topic_tags,       'topic');
  populateTagEditor('editor-extra', currentNote.extra_tags,       'extra');

  ['editor-group', 'editor-major', 'editor-topic', 'editor-extra'].forEach(id => {
    const el = getContainerElement(id);
    if (el) {
      const existingListener = _workstreamTagChangeListeners.get(el);
      if (existingListener) {
        el.removeEventListener('tagchange', existingListener);
      }
      const nextListener: EventListener = () => {
        if (currentNote) {
          changeNote(currentNote, {
            group_tags: readTagEditor('editor-group'),
            major_topic_tags: readTagEditor('editor-major'),
            topic_tags: readTagEditor('editor-topic'),
            extra_tags: readTagEditor('editor-extra'),
          });
          populateWorkstreamEditor(currentNote);
          _updateMetaTitlePreview();
        }
      };
      _workstreamTagChangeListeners.set(el, nextListener);
      el.addEventListener('tagchange', nextListener);
    }
  });

  populateWorkstreamEditor(currentNote);
  syncPreview();
  if (editArea) {
    syncTodoMarkersFromDOM(editArea);
  }
  setSaveIndicator('');
  // Notes open directly in edit mode by default unless viewMode is explicitly requested
  setOverlayViewMode(!!(options && options.viewMode));
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
  updateTitleRenameHint();   // always hidden on open (title matches path)

  // Apply metadata collapse state: collapse if opened from a bloc with tags or explicitly requested
  if (openedFromBlocWithTags || options?.collapseMetadata || options?.fromBloc) {
    metadataCollapsed = true;
  } else {
    metadataCollapsed = editorWindow().innerHeight < 750;
  }
  setNoteEditorUI('isMetaNoAnim', true);
  _applyMetadataCollapseState();
  requestAnimationFrame(() => {
    setNoteEditorUI('isMetaNoAnim', false);
  });
  // Update title preview in collapsed header
  _updateMetaTitlePreview();
  ConflictResolverController.checkActiveNoteConflict();

  // Apply visual zoom levels
  applyEditorZoom();

  // Ensure editor pane is visible
  const leftPane = getLeftPaneElement();
  if (leftPane) leftPane.style.display = 'flex';

  const isTodoOpen = Boolean(_uiRepo('overlays')?.get('todoEdit'));
  if (isPlannerDynamicModalOpen() || isTodoOpen) {
    setNoteEditorUI('overlayZIndex', '3500');
  } else {
    setNoteEditorUI('overlayZIndex', '1000');
  }

  editorState._isNoteLoading = false;
  editorState._lastNoteOpenedAt = Date.now();

  setNoteEditorUI('isPanelFaded', false);
  setOverlaysUI('noteEdit', true);
  if (!isSharedWindow) updateUrlHash();
  updateNoteWindowTitle(currentNote);
  if (bridge?.noteWindow?.notifyActiveNote && currentNote) {
    bridge.noteWindow.notifyActiveNote(currentNote.id, currentNote.path);
  }
  notifyNoteWindowReady();
  const titleInputEl = getTitleInputElement();
  if (titleInputEl && !_boundLiveTitleSyncInputs.has(titleInputEl)) {
    _boundLiveTitleSyncInputs.add(titleInputEl);
    titleInputEl.addEventListener('input', () => {
      if ((_isFocusedMode || isInNoteWindow()) && currentNote) {
        updateNoteWindowTitle({ ...currentNote, title: titleInputEl.value });
      }
    });
  }
  if (typeof lastActiveNoteForTab !== 'undefined' && !isSharedWindow) {
    lastActiveNoteForTab[activeTab] = currentNote?.path || null;
  }
  editMode = true;
  if (!path) titleInputEl?.focus();
  setSelectedNoteCardPath(path || '');

  // Render image strip and related notes panel
  syncImageStrip();
  try {
    await renderInspectorPanel();
  } catch (inspErr) {
    console.warn('Inspector panel render failed:', inspErr);
  }

  // Render planner block info for this note
  _renderPlannerBlocksForNote(currentNote?.id);

  if (typeof renderLeftPaneSuggestions === 'function') {
    renderLeftPaneSuggestions(currentNote);
  }
  if (typeof _setupEditorToolbarFocusListeners === 'function') {
    _setupEditorToolbarFocusListeners();
  }
  updateReviewNoteButtonState();
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();
  if (window.syncFloatingChatContext) window.syncFloatingChatContext();
}

window.openNote = openNoteOverlay;
