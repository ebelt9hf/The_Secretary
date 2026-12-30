// The types of the note editor, and what it finds on the window.
import { acceptInlineCorrection, computeWordDiffHtml, rejectInlineCorrection } from './aiSuggestions';
import { clearAutoSave, retrySaveNote, saveCurrentNote, scheduleAutoSave } from './autosave';
import { cleanHtmlBeforeSave, convertMentionsToPills } from './cleanHtml';
import { getCollaboratorPickerValue, readCollaboratorPicker } from './collaboratorPicker';
import type { OverlaySyncConflictItem } from './conflicts';
import { closeEditorContextMenu, showEditorContextMenu } from './contextMenu';
import { showNoteDeletionProgress } from './deletion';
import { hideFloatingFormatToolbar, showFloatingFormatToolbarForSelection } from './floatingToolbar';
import { renderNoteHistoryList, restoreSnapshotFromUI } from './history';
import { reResolvePendingEditorImages, resolveNoteImages, resolveNoteImagesSync } from './images';
import {
  copyLinkElementUrl, editLinkElement, hideEditorLinkHoverMenu, openExternalLink, openNoteFromLink,
  showEditorLinkHoverMenu, unwrapLinkElement,
} from './links';
import { openMathFormulaEditor } from './mathEditor';
import { openMainBlockModal } from './plannerBlocks';
import { toggleCurrentNoteReviewed, updateReviewNoteButtonState } from './reviewed';
import { formatRichTextInEditor, insertTextIntoNoteEditor } from './richText';
import { getNoteEditorDate, getNoteEditorTitle, isNoteEditOverlayOpen } from './shared';
import { getTodoMarkerTitleText, openTodoFromMarker, openTodoFromMarkerEditMode } from './todoMarkers';
import { handleRichTextInputShortcuts } from './typingShortcuts';
import { _initNotePaneResizeHandle, applyNotePaneSessionWidth, togglePane } from './viewMode';
import {
  assignNoteToWorkstream, formatSelectionGroupForTooltip, getMostUsedSelectionGroup, isTagFromWorkstream,
  populateWorkstreamEditor, removeWorkstreamFromNote,
} from './workstreams';

declare function isWorkstreamTag(tag: string, type?: string): boolean;
declare function matchTagsToWorkstreamSelectionGroups(
  tags: Record<string, any>,
  groups: OverlayTagSelectionGroup[] | OverlayWorkstreamMemory | string
): { matched?: boolean; matchedGroup?: OverlayTagSelectionGroup; matchedGroupIndex?: number } | null;
declare function handleDecisionClick(el: Element, e?: Event): void;

export interface OverlayNoteRecord {
  readonly id?: string;
  readonly path?: string | null;
  readonly title?: string;
  readonly date?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly workstream?: string;
  readonly workstreams?: readonly string[];
  readonly excluded_workstreams?: readonly string[];
  readonly mainHTML?: string;
  readonly originalHTML?: string | null;
  readonly summary?: string;
  readonly reviewed?: boolean;
  readonly modified?: string;
  readonly created?: string;
  readonly preview?: string;
  readonly body_html?: string;
  readonly content?: string;
  readonly _lastSavedErrorSnapshotContent?: string;
  readonly decisions?: ReadonlyArray<Record<string, any>>;
  readonly images?: Record<string, string>;
  readonly [key: string]: unknown;
}

export interface OverlayTodoRecord {
  readonly id: string;
  readonly title?: string;
  readonly priority?: string;
  readonly originalPriority?: string;
  readonly status?: string;
  readonly eisenhowerQuadrant?: string;
  readonly eisenhowerX?: number;
  readonly eisenhowerY?: number;
  readonly isHighPriority?: boolean;
  readonly owner?: string;
  readonly ownerId?: string;
  readonly noteId?: string;
  readonly notePath?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly noteTodoMarkerId?: string;
  readonly workstream?: string;
  readonly workstreamClearedForNote?: string;
  readonly major_topic?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly context?: string;
  readonly created?: string;
  readonly modified?: string;
  readonly [key: string]: unknown;
}

export interface OverlayPlannerEvent {
  readonly id: string;
  readonly title?: string;
  readonly type?: string;
  readonly date?: string;
  readonly endDate?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly allDay?: boolean;
  readonly todoId?: string;
  readonly noteId?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly recurrenceId?: string;
  readonly recurrenceRule?: unknown;
  readonly prepForEventId?: string;
  readonly tags?: readonly string[];
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly collaborators?: readonly string[];
  readonly [key: string]: unknown;
}

export interface OverlayColleagueRecord {
  id?: string;
  label?: string;
  name?: string;
  teamId?: string;
  isMe?: boolean;
  aliases?: string[];
  [key: string]: unknown;
}

export interface OverlayDecisionRecord {
  id?: string;
  text: string;
  status?: string;
  authority?: string;
  impact?: string;
  rationale?: string;
  context?: string;
  noteId?: string;
  noteTitle?: string;
  notePath?: string;
  date?: string;
  owner?: string;
  reporter?: string;
  topic?: string;
  majorTopic?: string;
  isLinked?: boolean;
  major_topic_tags?: string[];
  topic_tags?: string[];
  [key: string]: unknown;
}

export interface OverlayOpenOptions {
  viewMode?: boolean;
  previewOnly?: boolean;
  openInNewWindow?: boolean;
  sameWindow?: boolean;
  embeddedInDailyReview?: boolean;
  previewHtml?: string;
  sourceEvent?: OverlayPlannerEvent | null;
  collapseMetadata?: boolean;
  fromBloc?: boolean;
  [key: string]: unknown;
}

export interface OverlaySaveChanges {
  title?: string;
  date?: string;
  group_tags?: readonly string[];
  major_topic_tags?: readonly string[];
  topic_tags?: readonly string[];
  extra_tags?: readonly string[];
  mainHTML?: string;
  summary?: string;
  reviewed?: boolean;
  workstream?: string;
  workstreams?: readonly string[];
  [key: string]: unknown;
}

export interface OverlayTagSelectionGroup {
  group?: string;
  major?: string;
  topic?: string;
  count?: number;
  [key: string]: unknown;
}

export interface OverlayWorkstreamMemory {
  topicName?: string;
  key?: string;
  summary?: string;
  selectionGroups?: OverlayTagSelectionGroup[];
  associatedNotes?: Array<string | { path?: string; id?: string; title?: string }>;
  mappedTags?: {
    tagGroups?: OverlayTagSelectionGroup[];
    group_tags?: string[];
    major_topic_tags?: string[];
    topic_tags?: string[];
  };
  [key: string]: unknown;
}

interface OverlayConflictPayload {
  noteId?: string;
  path?: string;
  localContent?: string;
  remoteContent?: string;
  localUpdatedAt?: string | number;
  remoteUpdatedAt?: string | number;
  localHtml?: string;
  remoteHtml?: string;
  [key: string]: unknown;
}

export interface OverlaySnapshotItem {
  id: string;
  timestamp?: number | string;
  createdAt?: string | number;
  reason?: string;
  size?: number;
  [key: string]: unknown;
}

export interface OverlaySaveErrorInfo {
  type: string;
  message: string;
  isNetwork: boolean;
}

export interface OverlaySaveIndicatorOptions {
  errorInfo?: OverlaySaveErrorInfo;
  retryCount?: number;
  delayMs?: number;
}

export interface OverlayProgressController {
  (): void;
  update: (pct?: number) => void;
  close?: () => void;
}

export interface OverlayCloseProgressController {
  (): void;
  update: (nextMessage?: string, percentage?: number) => void;
  close: () => void;
}

export interface OverlayAppBridgeExtra {
  isElectron?: boolean;
  windowControls?: {
    close?: () => boolean | void | Promise<boolean>;
    hide?: () => void;
    setProgressBar?: (progress: number, options?: unknown) => void;
  };
  setProgressBar?: (progress: number, options?: unknown) => void;
  shell?: {
    openExternal?: (url: string) => void;
  };
  noteWindow?: {
    open?: (noteId: string | null | undefined, path: string) => boolean | void;
    notifyActiveNote?: (noteId: string | null | undefined, path: string | null | undefined) => void;
  };
}

export interface OverlayFirebaseSyncServiceExtra {
  state?: { isUnlocked?: boolean };
  getDoc?: (collection: string, id: string) => Promise<Record<string, any> | null>;
  saveAsset?: (relPath: string, dataUrl: string) => Promise<void>;
  isAssetInVault?: (relPath: string, dataUrl: string) => Promise<boolean>;
  onStatusChange?: (cb: () => void) => void;
  hasConflict?: (id: string) => boolean;
  getConflict?: (id: string) => OverlaySyncConflictItem | undefined;
  resolveConflict?: (id: string, choice: string) => Promise<{ resolved?: boolean; error?: string; copyNote?: unknown }>;
}

export interface OverlayPwaManagerExtra {
  isStandalone?: boolean;
}

export interface OverlayDailyReviewControllerExtra {
  active?: boolean;
  currentStep?: number;
  activeNotePath?: string | null;
  isCurrentNoteLocked?: (path?: string | null) => boolean;
  updateNoteSummaryBadge?: (path?: string | null, summary?: string) => void;
  restoreStep3NoteEditor?: () => void;
  mountStep3NoteEditor?: () => void;
  mountStep5NoteEditor?: () => void;
  selectNoteForReview?: (path: string) => Promise<void> | void;
  toggleNoteReviewed?: (path: string, reviewed: boolean) => Promise<void> | void;
}

declare global {
  interface Window {
    getNoteEditorTitle?: typeof getNoteEditorTitle;
    getNoteEditorDate?: typeof getNoteEditorDate;
    isNoteEditOverlayOpen?: typeof isNoteEditOverlayOpen;
    showNoteDeletionProgress?: typeof showNoteDeletionProgress;
    scheduleAutoSave?: typeof scheduleAutoSave;
    scheduleAutosave?: typeof scheduleAutoSave;
    clearAutoSave?: typeof clearAutoSave;
    retrySaveNote?: typeof retrySaveNote;
    saveCurrentNote?: typeof saveCurrentNote;
    cleanHtmlBeforeSave?: typeof cleanHtmlBeforeSave;
    applyNotePaneSessionWidth?: typeof applyNotePaneSessionWidth;
    togglePane?: typeof togglePane;
    initNotePaneResizeHandle?: typeof _initNotePaneResizeHandle;
    updateReviewNoteButtonState?: typeof updateReviewNoteButtonState;
    toggleCurrentNoteReviewed?: typeof toggleCurrentNoteReviewed;
    openMainBlockModal?: typeof openMainBlockModal;
    formatSelectionGroupForTooltip?: typeof formatSelectionGroupForTooltip;
    getMostUsedSelectionGroup?: typeof getMostUsedSelectionGroup;
    isTagFromWorkstream?: typeof isTagFromWorkstream;
    isWorkstreamTag?: typeof isWorkstreamTag;
    matchTagsToWorkstreamSelectionGroups?: typeof matchTagsToWorkstreamSelectionGroups;
    doesItemMatchWorkstream?: (item: Record<string, any>, wsName: string) => boolean;
    populateWorkstreamEditor?: typeof populateWorkstreamEditor;
    removeWorkstreamFromNote?: typeof removeWorkstreamFromNote;
    assignNoteToWorkstream?: typeof assignNoteToWorkstream;
    openNote?: (path: string, ...args: any[]) => unknown;
    renderNoteHistoryList?: typeof renderNoteHistoryList;
    restoreSnapshotFromUI?: typeof restoreSnapshotFromUI;
    insertTextIntoNoteEditor?: typeof insertTextIntoNoteEditor;
    formatRichTextInEditor?: typeof formatRichTextInEditor;
    handleRichTextInputShortcuts?: typeof handleRichTextInputShortcuts;
    openExternalLink?: typeof openExternalLink;
    openNoteFromLink?: typeof openNoteFromLink;
    unwrapLinkElement?: typeof unwrapLinkElement;
    editLinkElement?: typeof editLinkElement;
    copyLinkElementUrl?: typeof copyLinkElementUrl;
    hideEditorLinkHoverMenu?: typeof hideEditorLinkHoverMenu;
    showEditorLinkHoverMenu?: typeof showEditorLinkHoverMenu;
    closeEditorContextMenu?: typeof closeEditorContextMenu;
    showEditorContextMenu?: typeof showEditorContextMenu;
    hideFloatingFormatToolbar?: typeof hideFloatingFormatToolbar;
    showFloatingFormatToolbarForSelection?: typeof showFloatingFormatToolbarForSelection;
    openMathFormulaEditor?: typeof openMathFormulaEditor;
    focusAndSelectElementContents?: (el: HTMLElement | null) => void;
    makeTagChip?: (text: string, opts: Record<string, any>) => HTMLElement;
    positionTagDropdown?: (dropdown: HTMLElement, anchor: HTMLElement) => void;
    noteHasTag?: (note: OverlayNoteRecord, tag: string) => boolean;
    computeTagScores?: (opts: Record<string, any>) => Record<string, number>;
    cleanTagList?: (list: unknown) => string[];
    readCollaboratorPicker?: typeof readCollaboratorPicker;
    getCollaboratorPickerValue?: typeof getCollaboratorPickerValue;
    getTodoMarkerTitleText?: typeof getTodoMarkerTitleText;
    openTodoFromMarker?: typeof openTodoFromMarker;
    openTodoFromMarkerEditMode?: typeof openTodoFromMarkerEditMode;
    setTodoUrgencyInline?: (el: HTMLElement, urgency: string) => void;
    showCollaboratorModal?: (nameOrId: string, opts?: Record<string, unknown>) => void;
    handleDecisionClick?: typeof handleDecisionClick;
    updateDecisionInFile?: (notePath: string, decisionText: string, fields?: Record<string, any>) => Promise<boolean>;
    removeDecisionFromNoteFile?: (notePath: string, decisionText: string) => Promise<void>;
    saveDecisionModalToNote?: (element: HTMLElement | null, data: Record<string, any>) => void;
    convertMentionsToPills?: typeof convertMentionsToPills;
    computeWordDiffHtml?: typeof computeWordDiffHtml;
    acceptInlineCorrection?: typeof acceptInlineCorrection;
    rejectInlineCorrection?: typeof rejectInlineCorrection;
    resolveNoteImages?: typeof resolveNoteImages;
    resolveNoteImagesSync?: typeof resolveNoteImagesSync;
    reResolvePendingEditorImages?: typeof reResolvePendingEditorImages;
    registerCollaboratorsFromNoteHTML?: (html: string) => void;
    syncFloatingChatContext?: () => void;
    PopoverManager?: {
      register: (id: string, el: HTMLElement, opts?: Record<string, unknown>) => void;
      unregister: (id: string) => void;
      close: (id: string) => void;
    };
    _isDeleting?: boolean;
    _lastNoteOpenedAt?: number;
    _lastNoteSelfSavedAt?: number;
    _savedAssetPaths?: Set<string>;
    _savedAssetDataUrls?: Map<string, string>;
    _restoreRecoveredNotesModalOnClose?: boolean;
    _collabReturnContext?: Record<string, unknown> | null;
    _inspectorPaneResizeState?: {
      active?: boolean;
      startX?: number;
      startWidth?: number;
      moved?: boolean;
      dragging?: boolean;
      mainRect?: DOMRect | null;
      panel?: HTMLElement | null;
      handle?: HTMLElement | null;
      bound?: boolean;
    };
    _lastLLMSuggestions?: unknown;
    _lastLLMProposalStates?: unknown;
  }
}
