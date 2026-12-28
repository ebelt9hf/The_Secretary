import { installModalBackdropListeners, installModalWindowCompat } from '../store/modalStore';
import type { NoteInspectorTabId } from '../types/secretary';
import {
  acceptInlineCorrection, computeWordDiffHtml, handleInlineProposalButtonClick, rejectInlineCorrection,
  renderAiSuggestions,
} from './noteEditor/aiSuggestions';
import { generateNoteSummaryWithAI } from './noteEditor/aiSummary';
import {
  AUTOSAVE_DEBOUNCE_MS, AUTOSAVE_MAX_WAIT_MS, _doFullNoteSave, _executeAutoSaveNote, autoSaveNote, clearAutoSave,
  retrySaveNote, saveCurrentNote, scheduleAutoSave,
} from './noteEditor/autosave';
import {
  insertChecklistItemRichText, isSelectionInChecklist, removeChecklistItemRichText,
} from './noteEditor/checklist';
import { cleanHtmlBeforeSave, convertMentionsToPills } from './noteEditor/cleanHtml';
import {
  _noteArraysEqual, _tryCloseCurrentWindow, closeNoteOverlay, hasUnsavedNoteOverlayChanges, overlayBackdropClick,
  requestCloseNoteOverlay, showNoteCloseProgressDialog,
} from './noteEditor/close';
import { populateCollaboratorMultiPicker, readCollaboratorMultiPicker } from './noteEditor/collaboratorMultiPicker';
import {
  getCollaboratorPickerValue, populateCollaboratorPicker, readCollaboratorPicker,
} from './noteEditor/collaboratorPicker';
import {
  getDelegationCollaborators, getKnownCollaboratorRecords, normalizeCollaboratorSelection,
  resolveCollaboratorPickerEntry,
} from './noteEditor/collaborators';
import { ConflictResolverController } from './noteEditor/conflicts';
import {
  _dismissEditorContextMenu, _escEditorContextMenu, closeEditorContextMenu, showEditorContextMenu,
} from './noteEditor/contextMenu';
import { _dismissDecisionPicker } from './noteEditor/decisionPicker';
import { toggleDecision, updateDecisionStatusInFile, wrapSelectionWithDecision } from './noteEditor/decisions';
import { deleteCurrentNote, showNoteDeletionProgress } from './noteEditor/deletion';
import { bindNoteEditorDomEvents } from './noteEditor/domEvents';
import {
  _NOTE_EDITOR_TAG_KEYS, _applyMetadataCollapseState, _syncNoteEditorFieldsUI, _syncNoteEditorTagsUI,
  _updateMetaTitlePreview, scheduleEditorInputRefresh, toggleMetadataCollapse, updateTitleRenameHint,
} from './noteEditor/fields';
import {
  hideFloatingFormatToolbar, showFloatingFormatToolbarForSelection, updateFloatingFormatToolbarPosition,
} from './noteEditor/floatingToolbar';
import {
  createManualSnapshotFromUI, dismissReloadBanner, openNoteHistoryModal, reloadNoteFromDisk, renderNoteHistoryList,
  restoreSnapshotFromUI,
} from './noteEditor/history';
import {
  _ensureAssetSaved, _origSavedAssetPathsClear, _savedAssetDataUrls, _savedAssetPaths, processAndExternalizeImages,
  reResolvePendingEditorImages, resolveNoteImages, resolveNoteImagesSync,
} from './noteEditor/images';
import {
  _findNoteImageInElement, focusNoteImageFromStrip, removeNoteImageFromStrip, syncImageStrip,
} from './noteEditor/imageStrip';
import {
  _clearPendingInlineFormatting, _getClosestTag, _getEditorSelectionRange, _isNodeWithinSelector,
  _isRangeInsideEditor, _isRangeWithText, _removeInlineTagFromSelection, _selectionHasInlineFormat,
  _unwrapNodePreserveChildren, cleanHeaderFormatting, getSelectionTagNode, isSelectionInTag, toggleInlineTagSelection,
} from './noteEditor/inlineFormat';
import { showInlineCollaboratorSelector } from './noteEditor/inlineTodoFields';
import {
  _applyInspectorPaneWidth, _buildInspectorStatePayload, _getInspectorPaneBounds, _initInspectorPaneResizeHandle,
  completeInspectorLinkedTodo, expandNoteInspectorFromDrag, linkifyInspectorUnlinkedMention,
  openInspectorBlocAssocPicker, openInspectorLinkNotePicker, removeInspectorBlocAssocNote, renderInspectorPanel,
  toggleNoteInspectorCollapsed, updateInspectorAiSuggestionAssignee, updateInspectorLinkedTodoOwner,
} from './noteEditor/inspector';
import { handleEditorKeydown, handleRichEditorKeydown } from './noteEditor/keyboard';
import {
  closeLinkNotePicker, getNotesSharingTags, getPastSeriesNotesForNote, insertLinkedNoteWikiLink, openLinkNotePicker,
} from './noteEditor/linkedNotes';
import {
  copyLinkElementUrl, editLinkElement, hideEditorLinkHoverMenu, openExternalLink, openNoteFromLink,
  showEditorLinkHoverMenu, unwrapLinkElement,
} from './noteEditor/links';
import {
  checkAndConvertBlockPrefix, collectSelectedListItems, getCaretOffsetInLi, getFirstTextNode, getLastDeepNode,
  indentListItem, insertHTMLIntoListItem, insertTextIntoListItem, normalizeListStructure, outdentListItem,
  resolveLiFromBoundary, restoreCaretInLi, setCaretOffsetInLi,
} from './noteEditor/lists';
import { openMathFormulaEditor } from './noteEditor/mathEditor';
import { closeNestedNoteOverlay, openNestedNote, popoutNestedNoteToWindow } from './noteEditor/nestedNote';
import { createNewNote, showMdTab, showNewNote } from './noteEditor/newNote';
import { openNoteInNewWindow, updateNoteWindowTitle } from './noteEditor/noteWindow';
import { _doOpenNoteOverlay, openNoteOverlay } from './noteEditor/open';
import { sanitizePastedHTML } from './noteEditor/pastedHtml';
import {
  _buildPlannerBlockDisplayItems, _getPlannerBlocksSummaryText, _renderPlannerBlocksForNote, openMainBlockModal,
  scheduleBlockForCurrentNote, unlinkPlannerBlockFromNote,
} from './noteEditor/plannerBlocks';
import {
  finalizeReviewedNoteSnapshot, toggleCurrentNoteReviewed, updateReviewNoteButtonState,
} from './noteEditor/reviewed';
import {
  formatRichText, formatRichTextInEditor, insertTableRichText, insertTextIntoNoteEditor, wrapSelectionInCodeBlock,
  wrapSelectionInTag,
} from './noteEditor/richText';
import { getCaretRangeFromPoint, handleEditorRowRightClick } from './noteEditor/rowMenu';
import { classifySaveError, getNextRetryDelayMs, setSaveIndicator } from './noteEditor/saveStatus';
import { copyFormattedShareText, openNoteShareModal, switchShareTab } from './noteEditor/share';
import {
  _flushNoteEditorUI, _hideNoteEditOverlay, _setUI, _uiRepo, getNoteEditorDate, getNoteEditorTitle, getNoteEditorUI,
  isNoteEditOverlayOpen, isNoteEditorViewMode, setNoteEditorUI, setOverlaysUI,
} from './noteEditor/shared';
import { editorState } from './noteEditor/state';
import {
  TAG_BG, TAG_CSS, TAG_TEXT, addTagPill, flushTagEditorInputs, populateTagEditor, readTagEditor,
} from './noteEditor/tagEditor';
import {
  applyTemplateToCurrentNote, getDefaultNoteTemplateHTML, onTemplatePickerLanguageChange, openNoteTemplatePicker,
  renderTemplatePickerGrid,
} from './noteEditor/templates';
import { closeLinkTodoPicker, insertLinkedTodo, showLinkTodoPicker } from './noteEditor/todoLinkPicker';
import {
  applyTodoPriorityToMarker, buildTodoActionBarEl, createMissingTodosForCurrentNote, createTodoFromMarker,
  createTodoFromMarkerEditMode, getTodoMarkerState, getTodoMarkerTitleText, markTodoDoneFromMarker,
  markTodoDoneFromMarkerEditMode, openTodoFileInModal, openTodoFromMarker, openTodoFromMarkerEditMode,
  patchNoteSpanInText, syncTodoMarkersFromDOM, todoTagText, toggleTodoPriority, updateNoteTodoMarkerInHTML,
  updateTodoButtonsState, wrapSelectionWithTodo,
} from './noteEditor/todoMarkers';
import {
  normalizeRawTodoTagsInText, normalizeRawTodoTagsInTextAndAdjustCursor, processDoneCommandsInText,
} from './noteEditor/todoText';
import {
  _clearToolbarFormatStates, _setToolbarFormatStates, closeFormatAaPopover, closeInsertItemsPopover, getActiveFormats,
  toggleFormatAaPopover, toggleInsertItemsPopover, updateToolbarActiveStates, updateToolbarForFocusedElement,
} from './noteEditor/toolbar';
import { attachRichTextShortcutsAndToolbar, handleRichTextInputShortcuts } from './noteEditor/typingShortcuts';
import {
  _initNotePaneResizeHandle, applyNotePaneSessionWidth, closePreviewHighlightMenu, enterOverlayEditMode,
  openNoteOverlayInEditMode, setOverlayViewMode, showPreviewHighlightContextMenu, syncPreview, togglePane,
} from './noteEditor/viewMode';
import {
  assignNoteToWorkstream, detectWorkstreamDetailsForNote, detectWorkstreamsForNote, formatSelectionGroupForTooltip,
  getMostUsedSelectionGroup, isTagFromWorkstream, populateWorkstreamEditor, removeWorkstreamFromNote,
} from './noteEditor/workstreams';
import { ZOOM_LEVELS, applyEditorZoom, initEditorZoom, zoomEditor } from './noteEditor/zoom';
import { installOverlayMediaModule } from './overlayMedia';

declare function handleImagePaste(e: ClipboardEvent, editorEl?: HTMLElement): void;

/**
 * The note editor.
 *
 * The code is in `noteEditor/`, one file per subject. The rest of the app calls it through the window.
 */
export function installOverlayModule(): void {
  if (typeof handleImagePaste === 'undefined') installOverlayMediaModule();
  installModalBackdropListeners();
  installModalWindowCompat();
  editorState.currentNestedNotePath = null;
  editorState.overlayStack = [];
  editorState.activeInspectorTab = 'A';
  editorState.paneEditorOn = true;
  editorState.panePreviewOn = false;
  editorState._lastImageStripSignature = '';
  editorState.showDecisionPicker = false;
  editorState.decisionPickerQuery = '';
  editorState._activeOpenNotePath = null;
  editorState._activeOpenNotePromise = null;
  editorState._isNoteLoading = false;
  editorState._lastNoteOpenedAt = 0;
  editorState._autoSaveTimer = null;
  editorState._autoSaveMaxWaitTimer = null;
  editorState._editorInputRefreshTimer = null;
  editorState._noteCloseInProgress = false;
  editorState._lastFocusedEditor = null;
  const stateBindings: Array<[string, () => unknown, (v: unknown) => void]> = [
    ["_activeSavePromise", () => editorState._activeSavePromise, (v) => { editorState._activeSavePromise = v as Promise<boolean> | null; }],
    ["_noteCloseInProgress", () => editorState._noteCloseInProgress, (v) => { editorState._noteCloseInProgress = v as boolean; }],
    ["_lastFocusedEditor", () => editorState._lastFocusedEditor, (v) => { editorState._lastFocusedEditor = v as HTMLElement | null; }],
    ["overlayStack", () => editorState.overlayStack, (v) => { editorState.overlayStack = v as Array<string | null | undefined>; }],
    ["activeInspectorTab", () => editorState.activeInspectorTab, (v) => { editorState.activeInspectorTab = v as NoteInspectorTabId; }],
    ["paneEditorOn", () => editorState.paneEditorOn, (v) => { editorState.paneEditorOn = v as boolean; }],
    ["panePreviewOn", () => editorState.panePreviewOn, (v) => { editorState.panePreviewOn = v as boolean; }],
    ["_lastImageStripSignature", () => editorState._lastImageStripSignature, (v) => { editorState._lastImageStripSignature = v as string | null; }],
    ["showDecisionPicker", () => editorState.showDecisionPicker, (v) => { editorState.showDecisionPicker = v as boolean; }],
    ["decisionPickerQuery", () => editorState.decisionPickerQuery, (v) => { editorState.decisionPickerQuery = v as string; }],
    ["_activeOpenNotePath", () => editorState._activeOpenNotePath, (v) => { editorState._activeOpenNotePath = v as string | null; }],
    ["_activeOpenNotePromise", () => editorState._activeOpenNotePromise, (v) => { editorState._activeOpenNotePromise = v as Promise<void> | null; }],
    ["_isNoteLoading", () => editorState._isNoteLoading, (v) => { editorState._isNoteLoading = v as boolean; }],
    ["_lastNoteOpenedAt", () => editorState._lastNoteOpenedAt, (v) => { editorState._lastNoteOpenedAt = v as number; }],
    ["_autoSaveTimer", () => editorState._autoSaveTimer, (v) => { editorState._autoSaveTimer = v as ReturnType<typeof setTimeout> | null; }],
    ["_autoSaveMaxWaitTimer", () => editorState._autoSaveMaxWaitTimer, (v) => { editorState._autoSaveMaxWaitTimer = v as ReturnType<typeof setTimeout> | null; }],
    ["_editorInputRefreshTimer", () => editorState._editorInputRefreshTimer, (v) => { editorState._editorInputRefreshTimer = v as ReturnType<typeof setTimeout> | null; }],
    ["currentNestedNotePath", () => editorState.currentNestedNotePath, (v) => { editorState.currentNestedNotePath = v as string | null; }]
  ];
  for (const [name, getter, setter] of stateBindings) {
    Object.defineProperty(globalThis, name, { get: getter, set: setter, configurable: true });
    if (typeof window !== "undefined" && (window as unknown) !== globalThis) {
      Object.defineProperty(window, name, { get: getter, set: setter, configurable: true });
    }
  }
  const g: Record<string, unknown> = typeof window !== "undefined" ? (window as unknown as Record<string, unknown>) : (globalThis as unknown as Record<string, unknown>);
  const exportsObj: Record<string, unknown> = {
    _uiRepo,
    setNoteEditorUI,
    getNoteEditorUI,
    setOverlaysUI,
    _flushNoteEditorUI,
    _hideNoteEditOverlay,
    isNoteEditorViewMode,
    isNoteEditOverlayOpen,
    _setUI,
    getNoteEditorTitle,
    getNoteEditorDate,
    _getPlannerBlocksSummaryText,
    _buildPlannerBlockDisplayItems,
    _tryCloseCurrentWindow,
    showNoteDeletionProgress,
    deleteCurrentNote,
    AUTOSAVE_DEBOUNCE_MS,
    AUTOSAVE_MAX_WAIT_MS,
    scheduleAutoSave,
    clearAutoSave,
    scheduleEditorInputRefresh,
    finalizeReviewedNoteSnapshot,
    updateTitleRenameHint,
    _syncNoteEditorFieldsUI,
    _NOTE_EDITOR_TAG_KEYS,
    _syncNoteEditorTagsUI,
    _updateMetaTitlePreview,
    _applyMetadataCollapseState,
    toggleMetadataCollapse,
    classifySaveError,
    getNextRetryDelayMs,
    setSaveIndicator,
    flushTagEditorInputs,
    _savedAssetPaths,
    _savedAssetDataUrls,
    _origSavedAssetPathsClear,
    _ensureAssetSaved,
    processAndExternalizeImages,
    resolveNoteImagesSync,
    resolveNoteImages,
    reResolvePendingEditorImages,
    getDefaultNoteTemplateHTML,
    updateNoteWindowTitle,
    autoSaveNote,
    _executeAutoSaveNote,
    saveCurrentNote,
    retrySaveNote,
    _doFullNoteSave,
    openNoteOverlay,
    _doOpenNoteOverlay,
    openNoteTemplatePicker,
    onTemplatePickerLanguageChange,
    renderTemplatePickerGrid,
    applyTemplateToCurrentNote,
    openNoteHistoryModal,
    renderNoteHistoryList,
    restoreSnapshotFromUI,
    createManualSnapshotFromUI,
    openNoteShareModal,
    switchShareTab,
    copyFormattedShareText,
    insertTextIntoNoteEditor,
    updateReviewNoteButtonState,
    toggleCurrentNoteReviewed,
    openMainBlockModal,
    formatSelectionGroupForTooltip,
    getMostUsedSelectionGroup,
    isTagFromWorkstream,
    detectWorkstreamDetailsForNote,
    detectWorkstreamsForNote,
    populateWorkstreamEditor,
    removeWorkstreamFromNote,
    assignNoteToWorkstream,
    _renderPlannerBlocksForNote,
    unlinkPlannerBlockFromNote,
    scheduleBlockForCurrentNote,
    setOverlayViewMode,
    enterOverlayEditMode,
    openNoteOverlayInEditMode,
    showLinkTodoPicker,
    closeLinkTodoPicker,
    insertLinkedTodo,
    openNoteInNewWindow,
    reloadNoteFromDisk,
    dismissReloadBanner,
    showNoteCloseProgressDialog,
    closeNoteOverlay,
    _noteArraysEqual,
    hasUnsavedNoteOverlayChanges,
    requestCloseNoteOverlay,
    getSelectionTagNode,
    isSelectionInTag,
    cleanHeaderFormatting,
    _unwrapNodePreserveChildren,
    _getEditorSelectionRange,
    _isRangeWithText,
    _isRangeInsideEditor,
    _isNodeWithinSelector,
    _getClosestTag,
    _removeInlineTagFromSelection,
    _selectionHasInlineFormat,
    _clearPendingInlineFormatting,
    toggleInlineTagSelection,
    ZOOM_LEVELS,
    initEditorZoom,
    applyEditorZoom,
    zoomEditor,
    sanitizePastedHTML,
    formatRichText,
    wrapSelectionInTag,
    wrapSelectionInCodeBlock,
    insertTableRichText,
    openMathFormulaEditor,
    insertChecklistItemRichText,
    isSelectionInChecklist,
    removeChecklistItemRichText,
    overlayBackdropClick,
    syncPreview,
    closePreviewHighlightMenu,
    showPreviewHighlightContextMenu,
    closeEditorContextMenu,
    _dismissEditorContextMenu,
    _escEditorContextMenu,
    showEditorContextMenu,
    hideFloatingFormatToolbar,
    updateFloatingFormatToolbarPosition,
    showFloatingFormatToolbarForSelection,
    formatRichTextInEditor,
    resolveLiFromBoundary,
    collectSelectedListItems,
    getFirstTextNode,
    getLastDeepNode,
    restoreCaretInLi,
    getCaretOffsetInLi,
    setCaretOffsetInLi,
    normalizeListStructure,
    insertTextIntoListItem,
    insertHTMLIntoListItem,
    checkAndConvertBlockPrefix,
    indentListItem,
    outdentListItem,
    handleRichTextInputShortcuts,
    attachRichTextShortcutsAndToolbar,
    openExternalLink,
    openNoteFromLink,
    unwrapLinkElement,
    editLinkElement,
    copyLinkElementUrl,
    hideEditorLinkHoverMenu,
    showEditorLinkHoverMenu,
    getCaretRangeFromPoint,
    handleEditorRowRightClick,
    showInlineCollaboratorSelector,
    bindNoteEditorDomEvents,
    _setToolbarFormatStates,
    _clearToolbarFormatStates,
    getActiveFormats,
    updateToolbarActiveStates,
    closeFormatAaPopover,
    toggleFormatAaPopover,
    toggleInsertItemsPopover,
    closeInsertItemsPopover,
    updateToolbarForFocusedElement,
    handleEditorKeydown,
    applyNotePaneSessionWidth,
    togglePane,
    _initNotePaneResizeHandle,
    TAG_CSS,
    TAG_BG,
    TAG_TEXT,
    populateTagEditor,
    addTagPill,
    readTagEditor,
    getDelegationCollaborators,
    normalizeCollaboratorSelection,
    readCollaboratorPicker,
    getCollaboratorPickerValue,
    populateCollaboratorPicker,
    getKnownCollaboratorRecords,
    resolveCollaboratorPickerEntry,
    readCollaboratorMultiPicker,
    populateCollaboratorMultiPicker,
    todoTagText,
    getTodoMarkerState,
    toggleTodoPriority,
    updateTodoButtonsState,
    toggleDecision,
    wrapSelectionWithDecision,
    wrapSelectionWithTodo,
    createTodoFromMarker,
    openTodoFromMarker,
    openTodoFileInModal,
    markTodoDoneFromMarker,
    createMissingTodosForCurrentNote,
    applyTodoPriorityToMarker,
    getTodoMarkerTitleText,
    updateNoteTodoMarkerInHTML,
    patchNoteSpanInText,
    syncTodoMarkersFromDOM,
    buildTodoActionBarEl,
    createTodoFromMarkerEditMode,
    openTodoFromMarkerEditMode,
    markTodoDoneFromMarkerEditMode,
    showMdTab,
    showNewNote,
    createNewNote,
    ConflictResolverController,
    _findNoteImageInElement,
    focusNoteImageFromStrip,
    removeNoteImageFromStrip,
    syncImageStrip,
    _getInspectorPaneBounds,
    _applyInspectorPaneWidth,
    _initInspectorPaneResizeHandle,
    toggleNoteInspectorCollapsed,
    expandNoteInspectorFromDrag,
    openInspectorLinkNotePicker,
    openInspectorBlocAssocPicker,
    removeInspectorBlocAssocNote,
    linkifyInspectorUnlinkedMention,
    completeInspectorLinkedTodo,
    updateInspectorAiSuggestionAssignee,
    updateInspectorLinkedTodoOwner,
    _buildInspectorStatePayload,
    renderInspectorPanel,
    _dismissDecisionPicker,
    updateDecisionStatusInFile,
    openNestedNote,
    closeNestedNoteOverlay,
    popoutNestedNoteToWindow,
    normalizeRawTodoTagsInText,
    normalizeRawTodoTagsInTextAndAdjustCursor,
    processDoneCommandsInText,
    getPastSeriesNotesForNote,
    getNotesSharingTags,
    closeLinkNotePicker,
    openLinkNotePicker,
    insertLinkedNoteWikiLink,
    handleRichEditorKeydown,
    generateNoteSummaryWithAI,
    cleanHtmlBeforeSave,
    convertMentionsToPills,
    computeWordDiffHtml,
    acceptInlineCorrection,
    rejectInlineCorrection,
    renderAiSuggestions,
    handleInlineProposalButtonClick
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
