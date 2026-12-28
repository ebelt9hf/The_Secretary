import { sanitizeAiHtml, sanitizeUntrustedHtml } from '../services/htmlSanitizer';
import { keepRemoteImages } from '../services/remoteImages';
import {
  getContainerElement,
  getDateInputElement,
  getDecisionPickerElement,
  getEditorPageElement,
  getFormatAaButtonElement,
  getFormatAaPopoverElement,
  getInsertItemsButtonElement,
  getInsertItemsPopoverElement,
  getInspectorPanelElement,
  getInspectorResizeHandleElement,
  getLeftPaneElement,
  getLinkNoteButtonElement,
  getMainEditorElement,
  getNoteEditContainerElement,
  getNoteEditOverlayElement,
  getOverlayMainLayoutElement,
  getOverlayPanelElement,
  getRecoveredNotesModalElement,
  getSummaryAiButtonElement,
  getSummaryEditorElement,
  getTitleInputElement,
  getTodoLinkButtonElement,
  getWorkstreamChipSelectorElement,
  noteEditorStoreBridge,
  setSelectedNoteCardPath,
} from '../store/noteEditorHostStore';
import { noteEditorModalsStoreBridge } from '../store/noteEditorModalsStore';
import { noteEditorOverlaysStoreBridge } from '../store/noteEditorOverlaysStore';
import { noteInspectorStoreBridge, resetNoteInspectorStore } from '../store/noteInspectorStore';
import { linkNotePickerStoreBridge } from '../store/linkNotePickerStore';
import { getScreenMainElement } from '../store/appChromeStore';
import { isPlannerDynamicModalOpen } from '../store/plannerDialogsStore';
import {
  closeAppModal,
  installModalBackdropListeners,
  installModalWindowCompat,
  openAppModal,
} from '../store/modalStore';
import { installOverlayMediaModule } from './overlayMedia';
import { notifyNoteWindowReady } from '../services/platformGateway';
import { newNoteDraftRepository } from '../store/ui/newNoteDraftRepository';
import { noteEditorRepository } from '../store/ui/noteEditorRepository';
import { overlaysRepository } from '../store/ui/overlaysRepository';
import { refactorRepository } from '../store/ui/refactorRepository';
import { shareExportRepository } from '../store/ui/shareExportRepository';
import { templatePickerRepository } from '../store/ui/templatePickerRepository';
import type {
  NoteEditorFormatKey,
  NoteImageStripItem,
  NoteInspectorState,
  NoteInspectorTabId,
  NoteWorkstreamChipItem,
  RetroNoteEntry,
  TodoLinkPickerItem,
  UiValues,
} from '../types/secretary';
import { iconHtml } from '../services/iconHtml';
import { changePlannerEvent } from '../store/domain/plannerDataStore';
import { addTodos, changeTodo } from '../store/domain/todosStore';
import { changeNote, setNotes } from '../store/domain/notesStore';
import type { Draft } from '../types/draft';
import { setCurrentNote } from '../store/selectionStore';

// ── Secretary: Note Overlay / Editor ──

interface OverlayNoteRecord {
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

interface OverlayTodoRecord {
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

interface OverlayPlannerEvent {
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

interface OverlayColleagueRecord {
  id?: string;
  label?: string;
  name?: string;
  teamId?: string;
  isMe?: boolean;
  aliases?: string[];
  [key: string]: unknown;
}

interface OverlayDecisionRecord {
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

interface OverlayOpenOptions {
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

interface OverlaySaveChanges {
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

interface OverlayTagSelectionGroup {
  group?: string;
  major?: string;
  topic?: string;
  count?: number;
  [key: string]: unknown;
}

interface OverlayWorkstreamMemory {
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

interface OverlaySnapshotItem {
  id: string;
  timestamp?: number | string;
  createdAt?: string | number;
  reason?: string;
  size?: number;
  [key: string]: unknown;
}

interface OverlaySaveErrorInfo {
  type: string;
  message: string;
  isNetwork: boolean;
}

interface OverlaySaveIndicatorOptions {
  errorInfo?: OverlaySaveErrorInfo;
  retryCount?: number;
  delayMs?: number;
}

interface OverlayProgressController {
  (): void;
  update: (pct?: number) => void;
  close?: () => void;
}

interface OverlayCloseProgressController {
  (): void;
  update: (nextMessage?: string, percentage?: number) => void;
  close: () => void;
}

interface OverlayAppBridgeExtra {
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

interface OverlayFirebaseSyncServiceExtra {
  state?: { isUnlocked?: boolean };
  getDoc?: (collection: string, id: string) => Promise<Record<string, any> | null>;
  saveAsset?: (relPath: string, dataUrl: string) => Promise<void>;
  onStatusChange?: (cb: () => void) => void;
  hasConflict?: (id: string) => boolean;
  getConflict?: (id: string) => OverlaySyncConflictItem | undefined;
  resolveConflict?: (id: string, choice: string) => Promise<{ resolved?: boolean; error?: string; copyNote?: unknown }>;
}

interface OverlayPwaManagerExtra {
  isStandalone?: boolean;
}

interface OverlayDailyReviewControllerExtra {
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

declare const currentNote: OverlayNoteRecord | null | undefined;
declare const manifest: OverlayNoteRecord[];
declare const todosManifest: OverlayTodoRecord[];
declare const plannerEvents: OverlayPlannerEvent[];
declare let plannerLoadState: string;
declare let activeTab: string;
declare let activeCollabView: string;
declare let editMode: boolean;
declare let metadataCollapsed: boolean;
declare let relatedNotesOpen: boolean;
declare let noteInspectorPaneWidth: number;
declare let decisionsList: OverlayDecisionRecord[];
declare let pendingDecisionsList: OverlayDecisionRecord[];
declare let collaborativeDataCache: Record<string, any> | null | undefined;
declare let lastActiveNoteForTab: Record<string, string | null | undefined>;
declare let metadataHydrationProgress: { done?: number; total?: number; running?: boolean } | undefined;
declare let _isFocusedMode: boolean;

declare const rootHandle: FileSystemDirectoryHandle | null | undefined;
declare const _imgTokenMap: Record<string, string>;
declare const _assetDataUrlCache: Map<string, string>;
declare const _activeEditorImage: HTMLImageElement | null | undefined;
declare const _topicMemoriesIndexCache: { topics?: OverlayWorkstreamMemory[]; [key: string]: any } | null | undefined;
declare const _topicMemoryByTopicName: Map<string, OverlayWorkstreamMemory> | Record<string, OverlayWorkstreamMemory> | undefined;
declare const noteContentCache: Record<string, { text?: string } | undefined>;
declare const htmlLRUCache: Map<string, { text?: string }>;
declare const collaboratorsMap: Map<string, OverlayColleagueRecord> | Record<string, OverlayColleagueRecord> | undefined;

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
declare const DailyReviewController: OverlayDailyReviewControllerExtra | undefined;
declare const AIChatController: {
  executeSuggestion?: (card: Record<string, unknown>) => void;
} | undefined;
declare const LLMService: {
  isEnabled: () => boolean;
  generateNoteSummary?: (note: OverlayNoteRecord, noteContent: string) => Promise<string>;
} | undefined;
declare const NoteTemplateManager: {
  getTemplates: (lang: string) => Array<{ id: string; name: string; description: string; headers?: string[] }>;
  getTemplateHTML: (id: string, lang: string) => string;
};
declare const NoteShareFormatter: {
  formatForSlack: (title: string, html: string) => string;
  formatForEmail: (title: string, html: string) => string;
  formatForMarkdown: (title: string, html: string) => string;
};
declare const WorkstreamMemoryEngine: {
  getMajorTopicMemory?: (wsName: string) => Promise<OverlayWorkstreamMemory | null>;
} | undefined;

declare function t(key: string, params?: Record<string, unknown> | string): string;
declare function escH(s: string | null | undefined): string;
declare function escA(s: string | null | undefined): string;
declare function toast(msg: string, isError?: boolean): void;
declare function sanitizeHTML(html: string): string;
declare function sanitizeHtmlContent(html: string): string;
declare function stripHtmlTags(html: string): string;
declare function mdToPreviewHTML(md: string): string;
declare function renderLatexInElement(el: Element): void;
declare function renderLatexToString(tex: string, displayMode?: boolean): string;
declare function formatLocalDateValue(d: Date): string;
declare function getWorkingLanguage(): string;
declare function getNoteLanguage(sample?: string): string;
declare function generateNoteId(): string;
declare function generateTodoId(): string;
declare function getCanonicalNotePath(noteOrId: OverlayNoteRecord | string): string;
declare function getMetaByPath(path: string): OverlayNoteRecord | null | undefined;
declare function getMetaById(id: string): OverlayNoteRecord | null | undefined;
declare function getNoteById(id: string): OverlayNoteRecord | null | undefined;
declare function upsertManifest(note: OverlayNoteRecord): void;
declare function upsertMeta(note: OverlayNoteRecord): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function rebuildIndexHTML(): Promise<void>;
declare function rebuildNoteGraphIndex(opts?: Record<string, unknown>): Promise<void>;
declare function parseNoteHTML(html: string): OverlayNoteRecord;
declare function buildNewNoteHTML(note: OverlayNoteRecord): string;
declare function applyNoteEdits(originalHtml: string | null | undefined, changes: OverlaySaveChanges): string;
declare function updateNoteAtPath(path: string, updater: (data: Draft<OverlayNoteRecord>) => Promise<OverlayNoteRecord> | OverlayNoteRecord): Promise<void>;
declare function writeFile(path: string, content: string): Promise<void>;
declare function readAssetAsDataUrl(path: string): Promise<string | null>;
declare function broadcastSync(msg: Record<string, unknown>): void;
declare function scheduleSyncRefresh(needs: { manifest?: boolean; filters?: boolean }): void;
declare function notifyDailyReviewNoteChanged(path?: string | null, opts?: Record<string, unknown>): void;
declare function isFocusedNoteWindow(): boolean;
declare function updateUrlHash(params?: Record<string, string | null | undefined>): void;
declare function switchTab(tab: string): Promise<void> | void;
declare function renderBoard(): void;
declare function renderFilterChips(): void;
declare function renderPlanner(): void;
declare function renderPlannerInspector(): void;
declare function renderRetroPanel(): void;
declare function renderTeamPanel(): void;
declare function refreshTodoViews(): void;
declare function savePlanner(): Promise<void>;
declare function loadPlanner(): Promise<void>;
declare function saveTodosManifest(): Promise<void>;
declare function getTodoById(id: string): OverlayTodoRecord | null | undefined;
declare function getTodoQuadrant(todo: OverlayTodoRecord | null | undefined): string;
declare function getTodoEffectivePriority(todo: OverlayTodoRecord | null | undefined): string;
declare function getTodoClassForTag(tag: unknown): string | null;
declare function isTodoWip(todo: OverlayTodoRecord | null | undefined): boolean;
declare function isUserTask(todo: OverlayTodoRecord | null | undefined): boolean;
declare function cleanTaskTitleText(title: string): string;
declare function getCleanTaskTitle(todo: OverlayTodoRecord): string;
declare function changeTodoPriority(id: string, priority: string): Promise<void> | void;
declare function openTodoOverlay(id: string, priority?: string): Promise<void> | void;
declare function updateTodoLinkedNote(todoOrId: OverlayTodoRecord | string, ...args: any[]): Promise<void> | void;
declare function getPlannerEventsForNote(noteId: string): OverlayPlannerEvent[];
declare function getPlannerEventLinkedNoteIds(ev: OverlayPlannerEvent, opts?: { includePrimary?: boolean }): string[];
declare function normalizePlannerLinkedNoteIds(ids: unknown, primaryId?: string): string[];
declare function setPlannerEventAssociatedNote(eventId: string, noteId: string, opts?: Record<string, unknown> | boolean): Promise<void> | void;
declare function syncPlannerAssociationsFromNote(noteId: string, linkedIdsOrOpts?: string[] | Record<string, unknown>): Promise<void> | void;
declare function syncTagsBetweenBlocAndNote(ev: OverlayPlannerEvent, note: OverlayNoteRecord): Promise<void>;
declare function editPlannerEvent(id: string): void;
declare function openPlanEventModal(prefill?: Record<string, unknown>): void;
declare function extractPlannerCollaborators(ev: OverlayPlannerEvent): string[];
declare function getNoteWorkstreamName(note: OverlayNoteRecord | null | undefined): string;
declare function getNoteWorkstreams(note: OverlayNoteRecord | null | undefined): string[];
declare function getKnownWorkstreamsList(notes?: OverlayNoteRecord[]): string[];
declare function isWorkstreamTag(tag: string, type?: string): boolean;
declare function doesItemMatchWorkstream(item: Record<string, any>, wsName: string, memory?: OverlayWorkstreamMemory | null): boolean;
declare function getMajorTopicMemorySync(wsName: string): OverlayWorkstreamMemory | null | undefined;
declare function openCreateWorkstreamModal(initialData?: Record<string, unknown>): void;
declare function formatTagGroupSummary(group: OverlayTagSelectionGroup): string;
declare function matchTagsToSelectionGroup(tags: Record<string, any>, group: OverlayTagSelectionGroup): boolean;
declare function matchTagsToWorkstreamSelectionGroups(
  tags: Record<string, any>,
  groups: OverlayTagSelectionGroup[] | OverlayWorkstreamMemory | string
): { matched?: boolean; matchedGroup?: OverlayTagSelectionGroup; matchedGroupIndex?: number } | null;
declare function knownTagsForType(type: string): string[];
declare function cleanTagList(list: unknown, opts?: Record<string, unknown>): string[];
declare function encodeTagListToStorage(list: readonly string[]): string;
declare function decodeTagListFromStorage(raw: string): string[];
declare function colorForGroup(group: string): { bg: string; text: string; [key: string]: any };
declare function resolveColleagueId(nameOrId: string, opts?: Record<string, unknown>): string;
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function getAllColleagueRecords(opts?: Record<string, unknown>): OverlayColleagueRecord[];
declare function getAllKnownCollaboratorNames(): string[];
declare function getVisibleCollaboratorNames(): string[];
declare function getCollaboratorDisplayName(idOrName: string): string;
declare function isUserCollaborator(name: string): boolean;
declare function isSameCollaborator(a: string, b: string): boolean;
declare function resolveMentionRenderData(raw: string): { label: string; id?: string; isMe?: boolean; [key: string]: unknown };
declare function parseNoteContentForCollab(html: string, path?: string): Record<string, any>;
declare function updateNoteInCollabIndex(noteOrPath: OverlayNoteRecord | string): Promise<void> | void;
declare function rebuildCollaborativeAggregates(): void;
declare function extractDecisionsFromHTML(html: string): OverlayDecisionRecord[];
declare function getAllMetadataDecisionEntries(): OverlayDecisionRecord[];
declare function getMetadataDecisionEntriesForNote(noteOrId: OverlayNoteRecord | string): OverlayDecisionRecord[];
declare function getMetadataDecisionEntriesForMajor(major?: string | null): OverlayDecisionRecord[];
declare function searchMetadataDecisionEntries(query: string, opts?: Record<string, unknown>): OverlayDecisionRecord[];
declare function isNoteDecisionMetadataReady(note?: OverlayNoteRecord | null): boolean;
declare function openEditDecisionModal(dec: OverlayDecisionRecord, opts?: Record<string, unknown>): void;
declare function handleDecisionClick(el: Element, e?: Event): void;
declare function getBacklinksForNote(note: OverlayNoteRecord): Promise<Array<{ title?: string; path: string; date?: string }>>;
declare function getUnlinkedMentionsForNote(note: OverlayNoteRecord): Promise<Array<{ note?: OverlayNoteRecord; mNote?: OverlayNoteRecord; snippet?: string; title?: string; path?: string; date?: string }>>;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;
declare function showPromptDialog(msg: string, def?: string, opts?: Record<string, unknown>): Promise<string | null>;
declare function showUnsavedChangesDialog(opts?: Record<string, unknown>): Promise<'cancel' | 'discard' | 'save'>;
declare function getAiState(note?: OverlayNoteRecord | null): {
  conversationTurns: Array<{ role: string; text: string; parsedPayload: unknown }>;
  lastPayload: Record<string, any> | null;
  proposalCards: Array<{ kind: string; action?: string; properties?: Record<string, any>; todoId?: string; body?: string }>;
  proposalStates: string[];
  activeRequest: unknown;
};
declare function setAiActionState(state: string): void;
declare function syncAiEditorButtonState(): void;
declare function updateLLMToolbarVisibility(): void;
declare function renderLeftPaneSuggestions(note?: OverlayNoteRecord | null): void;
declare function updateMetadataSummaryProposalUI(note?: OverlayNoteRecord | null): void;
declare function unmountAiLane(): void;
declare function scheduleAutosave(): void;
declare function handleImagePaste(e: ClipboardEvent, editorEl?: HTMLElement): void;
declare function handleImageDrop(e: DragEvent, editorEl?: HTMLElement): void;
declare function handleImageClickForResize(e: MouseEvent, editorEl?: HTMLElement): void;
declare function hideImageActiveOverlay(): void;
declare function selectEditorImage(img: HTMLImageElement, editorEl?: HTMLElement): void;
declare function hideResizeToolbar(): void;
declare function handleTableContext(e: Event, editorEl?: HTMLElement): void;
declare function hideTableToolbar(): void;
declare function tableAddRow(tableOrCell: HTMLElement, idxOrDir?: number | string): void;
declare function handleEditorAutocomplete(e: Event, editorEl?: HTMLElement): void;
declare function handleAutocompleteKeydown(e: KeyboardEvent, editorEl?: HTMLElement): boolean | void;
declare function closeAutocomplete(e?: Event): void;
declare function insertAtCursor(textOrEditor: HTMLElement | string | Node, text?: string): void;
declare function _setupEditorToolbarFocusListeners(): void;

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

const overlayWin = (): Record<string, any> => window as unknown as Record<string, any>;
const overlayGlobal = (): Record<string, any> => globalThis as unknown as Record<string, any>;
const appBridge = (): OverlayAppBridgeExtra | undefined => (typeof window !== 'undefined' ? (window.AppBridge as OverlayAppBridgeExtra | undefined) : undefined);
const firebaseSyncService = (): OverlayFirebaseSyncServiceExtra | undefined => (typeof window !== 'undefined' ? (window.FirebaseSyncService as OverlayFirebaseSyncServiceExtra | undefined) : undefined);
const pwaManager = (): OverlayPwaManagerExtra | undefined => (typeof window !== 'undefined' ? (window.PwaManager as OverlayPwaManagerExtra | undefined) : undefined);
const dailyReviewCtrl = (): OverlayDailyReviewControllerExtra | undefined => (typeof DailyReviewController !== 'undefined' ? DailyReviewController : undefined);

const _UI_REPOSITORIES = {
  noteEditor: noteEditorRepository,
  overlays: overlaysRepository,
  shareExport: shareExportRepository,
  templatePicker: templatePickerRepository,
  newNoteDraft: newNoteDraftRepository,
  refactor: refactorRepository,
};

function _uiRepo<R extends keyof typeof _UI_REPOSITORIES>(name: R): (typeof _UI_REPOSITORIES)[R] | null {
  return _UI_REPOSITORIES[name] || null;
}
function setNoteEditorUI<K extends keyof UiValues['noteEditor']>(key: K, value: UiValues['noteEditor'][K]): void {
  const repo = _uiRepo('noteEditor');
  if (repo && repo.get(key) !== value) repo.set(key, value);
}
function getNoteEditorUI<K extends keyof UiValues['noteEditor']>(key: K): UiValues['noteEditor'][K] | undefined {
  const repo = _uiRepo('noteEditor');
  return repo ? repo.get(key) : undefined;
}
function setOverlaysUI<K extends keyof UiValues['overlays']>(key: K, value: UiValues['overlays'][K]): void {
  const repo = _uiRepo('overlays');
  if (repo && repo.get(key) !== value) {
    repo.set(key, value);
    _flushNoteEditorUI();
  }
}
/** Renders pending state now, for code that then focuses, measures or reads the editor's elements. */
function _flushNoteEditorUI(): void {
  if (typeof window !== 'undefined') noteEditorStoreBridge?.flush?.();
}
/** Hides #note-edit-overlay (NoteEditorOverlay renders overlays.noteEdit and noteEditor.overlayZIndex). */
function _hideNoteEditOverlay(): void {
  setOverlaysUI('noteEdit', false);
  setNoteEditorUI('overlayZIndex', '');
}
function isNoteEditorViewMode(): boolean {
  return !!getNoteEditorUI('isViewMode');
}
function isNoteEditOverlayOpen(): boolean {
  const repo = _uiRepo('overlays');
  return !!(repo && repo.get('noteEdit'));
}
/** Writes to another UI repository (shareExport, templatePicker, newNoteDraft). */
function _setUI<R extends keyof typeof _UI_REPOSITORIES>(repoName: R, values: Partial<UiValues[R]>): void {
  const repo = _uiRepo(repoName) as { get: (k: string) => unknown; set: (k: string, v: unknown) => void } | null;
  if (!repo) return;
  Object.keys(values).forEach((key) => {
    const val = (values as Record<string, unknown>)[key];
    if (repo.get(key) !== val) repo.set(key, val);
  });
}
/** Title and date of the open note, as typed in the editor header. */
function getNoteEditorTitle(): string {
  return String(getNoteEditorUI('title') || '');
}
function getNoteEditorDate(): string {
  return String(getNoteEditorUI('date') || '');
}
if (typeof window !== 'undefined') {
  window.getNoteEditorTitle = getNoteEditorTitle;
  window.getNoteEditorDate = getNoteEditorDate;
  window.isNoteEditOverlayOpen = isNoteEditOverlayOpen;
}

function _getPlannerBlocksSummaryText(noteId?: string): string {
  const plannerReady = typeof plannerLoadState !== 'undefined' ? (plannerLoadState !== 'loading' && plannerLoadState !== 'idle') : true;
  if (!plannerReady) return '';
  const resolvedNoteId = noteId
    || ((currentNote?.path && typeof getMetaByPath === 'function') ? (getMetaByPath(currentNote.path)?.id || '') : '');
  if (!resolvedNoteId) return '';
  const linked = (typeof getPlannerEventsForNote === 'function')
    ? getPlannerEventsForNote(resolvedNoteId)
    : [];
  if (!linked.length) return '';
  const displayItems = _buildPlannerBlockDisplayItems(linked, currentNote?.date || '');
  const seriesCount = displayItems.filter(item => item.kind === 'series').length;
  const singleCount = displayItems.filter(item => item.kind === 'single').length;
  const parts: string[] = [];
  if (seriesCount > 0) parts.push(seriesCount === 1 ? '1 series' : `${seriesCount} series`);
  if (singleCount > 0) parts.push(singleCount === 1 ? '1 block' : `${singleCount} blocks`);
  return parts.join(' · ');
}

interface PlannerBlockDisplayItem {
  kind: 'single' | 'series';
  primary: OverlayPlannerEvent;
  count: number;
  events?: OverlayPlannerEvent[];
}

function _buildPlannerBlockDisplayItems(events: OverlayPlannerEvent[] | null | undefined, noteDate = ''): PlannerBlockDisplayItem[] {
  const singles: PlannerBlockDisplayItem[] = [];
  const grouped = new Map<string, OverlayPlannerEvent[]>();

  (events || []).forEach(ev => {
    if (!ev) return;
    if (ev.recurrenceId) {
      if (!grouped.has(ev.recurrenceId)) grouped.set(ev.recurrenceId, []);
      grouped.get(ev.recurrenceId)!.push(ev);
    } else {
      singles.push({ kind: 'single', primary: ev, count: 1 });
    }
  });

  const seriesItems: PlannerBlockDisplayItem[] = Array.from(grouped.values()).map(group => {
    const sorted = group.slice().sort((a, b) => {
      const dateDiff = (a.date || '').localeCompare(b.date || '');
      if (dateDiff !== 0) return dateDiff;
      return (a.startTime || '').localeCompare(b.startTime || '');
    });
    const primary = (noteDate && sorted.find(ev => ev.date === noteDate && ev.type !== 'prep'))
      || sorted.find(ev => ev.type !== 'prep')
      || sorted[0];
    return { kind: 'series', primary, count: sorted.length, events: sorted };
  });

  return [...singles, ...seriesItems].sort((a, b) => {
    const aDate = a.primary?.date || '';
    const bDate = b.primary?.date || '';
    const dateDiff = aDate.localeCompare(bDate);
    if (dateDiff !== 0) return dateDiff;
    return (a.primary?.startTime || '').localeCompare(b.primary?.startTime || '');
  });
}

function _tryCloseCurrentWindow(): boolean | void | Promise<boolean> {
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

// ═══ Delete current note ═══
let _isDeleting = false;
if (typeof window !== 'undefined') window._isDeleting = false;
if (typeof globalThis !== 'undefined') overlayGlobal()._isDeleting = false;

function showNoteDeletionProgress(noteName?: string): OverlayProgressController {
  if (typeof document === 'undefined' || !document.createElement) {
    return Object.assign(() => {}, { update: () => {} });
  }

  const titleText = typeof t === 'function' ? (t('trash.deletingNote') || 'Deleting note...') : 'Deleting note...';
  const msgText = noteName ? String(noteName) : '';
  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.showProgress === 'function') {
    const progressId = 'note-deletion-progress-overlay';
    overlaysBridge.showProgress({
      id: progressId,
      className: 'dialog-overlay planner-progress-overlay note-deletion-progress-overlay',
      zIndex: 99999,
      title: titleText,
      message: msgText,
      percent: 30,
    });
    if (appBridge()?.setProgressBar) {
      try { appBridge()?.setProgressBar?.(0.3); } catch (e) {}
    }
    let isClosed = false;
    const closeFn: OverlayProgressController = Object.assign(
      () => {
        if (isClosed) return;
        isClosed = true;
        clearTimeout(watchdogTimer);
        if (appBridge()?.setProgressBar) {
          try { appBridge()?.setProgressBar?.(-1); } catch (e) {}
        }
        overlaysBridge.hideProgress(progressId);
      },
      {
        update: (pct?: number) => {
          if (typeof pct === 'number') {
            const clamped = Math.min(100, Math.max(0, pct));
            overlaysBridge.updateProgress(undefined, clamped);
            if (appBridge()?.setProgressBar) {
              try { appBridge()?.setProgressBar?.(clamped / 100); } catch (e) {}
            }
          }
        },
        close: () => {
          closeFn();
        },
      }
    );
    const watchdogTimer = setTimeout(() => {
      if (!isClosed) {
        console.warn('[showNoteDeletionProgress] Watchdog timer fired: auto-dismissing note deletion progress');
        closeFn();
      }
    }, 8000);
    return closeFn;
  }

  const noop: OverlayProgressController = Object.assign(
    () => {},
    {
      update: () => {},
      close: () => {},
    }
  );
  return noop;
}
if (typeof window !== 'undefined') window.showNoteDeletionProgress = showNoteDeletionProgress;
if (typeof globalThis !== 'undefined') overlayGlobal().showNoteDeletionProgress = showNoteDeletionProgress;

async function deleteCurrentNote(): Promise<void> {
  if (!currentNote?.path) return;
  const name = currentNote.title || currentNote.path;
  const confirmed = await showConfirmDialog(t('confirm.deleteNote', { name }), { isDanger: true, confirmLabel: t('common.delete') || 'Delete' });
  if (!confirmed) return;

  _isDeleting = true;
  if (typeof window !== 'undefined') window._isDeleting = true;
  if (typeof globalThis !== 'undefined') overlayGlobal()._isDeleting = true;
  clearAutoSave();

  const deletedId = currentNote.id || '';
  const deletedPath = currentNote.path;
  const deletedTitle = currentNote.title || name;
  const deletedContent = currentNote.originalHTML || currentNote.mainHTML || '';

  const isDedicatedNoteWindow = (typeof isFocusedNoteWindow === 'function' ? isFocusedNoteWindow() : _isFocusedMode) ||
    (typeof document !== 'undefined' && document.body?.classList?.contains('focused-note-mode')) ||
    (typeof document !== 'undefined' && document.body?.classList?.contains('note-window-standalone'));

  let progressController: OverlayProgressController | null = null;

  // Instant visual feedback / dismissal
  if (isDedicatedNoteWindow) {
    let hidden = false;
    if (window.AppBridge?.windowControls?.hide) {
      try {
        window.AppBridge.windowControls.hide();
        hidden = true;
      } catch (e) {}
    }
    if (!hidden) {
      progressController = showNoteDeletionProgress(deletedTitle);
      setNoteEditorUI('isPanelFaded', true);
    }
  } else {
    _hideNoteEditOverlay();
    editMode = false;
    toast(t('trash.noteMovedToTrash') || t('common.noteDeleted'));
  }

  // 1. Immediately delete from Tier 1 (RAM & IDB)
  try {
    if (typeof StorageAPI !== 'undefined' && StorageAPI._deleteNoteTier1 && deletedId) {
      await StorageAPI._deleteNoteTier1(deletedId, deletedPath);
    }
  } catch (e) {}

  // 2. Immediately remove from manifest in memory
  const normDeleted = deletedPath ? String(deletedPath).replace(/\\/g, '/') : '';
  const idx = manifest.findIndex(m => m && (
    (deletedId && m.id === deletedId) ||
    m.path === deletedPath ||
    (m.path && normDeleted && String(m.path).replace(/\\/g, '/') === normDeleted)
  ));
  if (idx >= 0) setNotes([...manifest.slice(0, idx), ...manifest.slice(idx + 1)]);

  // 3. Immediately clean up plannerEvents in memory
  let plannerChanged = false;
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    plannerEvents.forEach(pe => {
      if (!pe) return;
      if (deletedId && String(pe.noteId || '').trim() === deletedId) {
        changePlannerEvent(pe, { noteId: '' });
        plannerChanged = true;
      }
      if (deletedId && Array.isArray(pe.linkedNoteIds) && pe.linkedNoteIds.includes(deletedId)) {
        changePlannerEvent(pe, { linkedNoteIds: pe.linkedNoteIds.filter(id => id !== deletedId) });
        plannerChanged = true;
      }
    });
  }
  if (plannerChanged) {
    if (typeof savePlanner === 'function') savePlanner().catch(() => {});
    if (typeof renderPlanner === 'function') renderPlanner();
    if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
  }

  // 4. Immediately clean up todosManifest in memory
  let todosChanged = false;
  if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
    todosManifest.forEach(td => {
      if (!td) return;
      if (deletedId && String(td.noteId || '').trim() === deletedId) {
        changeTodo(td, { noteId: '' });
        todosChanged = true;
      }
      if (deletedId && Array.isArray(td.linkedNoteIds) && td.linkedNoteIds.includes(deletedId)) {
        changeTodo(td, { linkedNoteIds: td.linkedNoteIds.filter(id => id !== deletedId) });
        todosChanged = true;
      }
    });
  }
  if (todosChanged && typeof saveTodosManifest === 'function') {
    saveTodosManifest().catch(() => {});
  }

  // 5. Broadcast NOTE_DELETED immediately across windows
  broadcastSync({ type: 'NOTE_DELETED', noteId: deletedId, path: deletedPath });

  // 6. Reset current note and render views
  setCurrentNote(null);
  editMode = false;
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof renderPlanner === 'function') renderPlanner();

  if (progressController) progressController.update(70);

  // 7. Background persistence & window closure (bounded with 3s timeout)
  let deletePersistTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    await Promise.race([
      (async () => {
        await StorageAPI.moveToTrash(deletedPath, { title: deletedTitle, content: deletedContent });
        await saveManifest({ force: true });
      })(),
      new Promise<void>(resolve => {
        deletePersistTimer = setTimeout(resolve, 3000);
      })
    ]);
  } catch(e) {
    console.warn('[deleteCurrentNote] Background trash persistence warning:', e);
  } finally {
    if (deletePersistTimer) clearTimeout(deletePersistTimer);
    if (progressController) {
      progressController.update(100);
      progressController();
    }
    _isDeleting = false;
    if (typeof window !== 'undefined') window._isDeleting = false;
    if (typeof globalThis !== 'undefined') overlayGlobal()._isDeleting = false;
    if (isDedicatedNoteWindow) {
      if (appBridge()?.setProgressBar) {
        try { appBridge()?.setProgressBar?.(-1); } catch (e) {}
      }
      _tryCloseCurrentWindow();
    }
  }
}
// Auto-save
let _autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
let _autoSaveMaxWaitTimer: ReturnType<typeof setTimeout> | null = null;
let _editorInputRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let _lastImageStripSignature: string | null = '';

const AUTOSAVE_DEBOUNCE_MS = 2000;
const AUTOSAVE_MAX_WAIT_MS = 15000;

// ═══ Auto-save ═══
function scheduleAutoSave(): void {
  if (_autoSaveTimer) {
    clearTimeout(_autoSaveTimer);
    _autoSaveTimer = null;
  }

  if (!_autoSaveMaxWaitTimer) {
    _autoSaveMaxWaitTimer = setTimeout(() => {
      _autoSaveMaxWaitTimer = null;
      if (_autoSaveTimer) {
        clearTimeout(_autoSaveTimer);
        _autoSaveTimer = null;
      }
      const autoSaveFn = (typeof globalThis !== 'undefined' && typeof overlayGlobal().autoSaveNote === 'function')
        ? (overlayGlobal().autoSaveNote as typeof autoSaveNote)
        : autoSaveNote;
      Promise.resolve(autoSaveFn({ silent: true })).catch(() => {});
    }, AUTOSAVE_MAX_WAIT_MS);
  }

  _autoSaveTimer = setTimeout(() => {
    _autoSaveTimer = null;
    if (_autoSaveMaxWaitTimer) {
      clearTimeout(_autoSaveMaxWaitTimer);
      _autoSaveMaxWaitTimer = null;
    }
    const autoSaveFn = (typeof globalThis !== 'undefined' && typeof overlayGlobal().autoSaveNote === 'function')
      ? (overlayGlobal().autoSaveNote as typeof autoSaveNote)
      : autoSaveNote;
    Promise.resolve(autoSaveFn({ silent: true })).catch(() => {});
  }, AUTOSAVE_DEBOUNCE_MS);
}

function clearAutoSave(): void {
  if (_autoSaveTimer) { clearTimeout(_autoSaveTimer); _autoSaveTimer = null; }
  if (_autoSaveMaxWaitTimer) { clearTimeout(_autoSaveMaxWaitTimer); _autoSaveMaxWaitTimer = null; }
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

function scheduleEditorInputRefresh(): void {
  if (_editorInputRefreshTimer) return;
  _editorInputRefreshTimer = setTimeout(() => {
    _editorInputRefreshTimer = null;
    syncPreview();
    syncImageStrip();
  }, 250);
}

async function finalizeReviewedNoteSnapshot(noteSnapshot: OverlayNoteRecord | null | undefined): Promise<boolean> {
  if (!noteSnapshot || !noteSnapshot.path) return false;

  try {
    const originalHTML = noteSnapshot.originalHTML || await StorageAPI.readNoteContent(noteSnapshot.path);
    const parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(originalHTML) : null;
    const changes: OverlaySaveChanges = {
      title: noteSnapshot.title ?? parsed?.title ?? '',
      date: noteSnapshot.date ?? parsed?.date ?? '',
      group_tags: noteSnapshot.group_tags ?? parsed?.group_tags ?? [],
      major_topic_tags: noteSnapshot.major_topic_tags ?? parsed?.major_topic_tags ?? [],
      topic_tags: noteSnapshot.topic_tags ?? parsed?.topic_tags ?? [],
      extra_tags: noteSnapshot.extra_tags ?? parsed?.extra_tags ?? [],
      mainHTML: noteSnapshot.mainHTML ?? parsed?.mainHTML ?? '<p></p>',
      summary: noteSnapshot.summary ?? parsed?.summary ?? '',
      reviewed: true
    };

    const updatedHTML = applyNoteEdits(originalHTML, changes);
    await StorageAPI.writeNoteContent(noteSnapshot.path, updatedHTML);

    const modified = new Date().toISOString();
    upsertManifest({
      ...noteSnapshot,
      ...changes,
      reviewed: true,
      originalHTML: updatedHTML,
      modified
    });
    await saveManifest({ force: true });

    if (typeof renderPlanner === 'function') {
      renderPlanner();
    }

    broadcastSync({
      type: 'NOTE_SAVED',
      noteId: noteSnapshot.id || '',
      path: noteSnapshot.path,
      modified
    });

    try { await updateNoteInCollabIndex(noteSnapshot.path as unknown as OverlayNoteRecord); } catch (e) {}
    return true;
  } catch (e) {
    console.error('Finalize note review failed:', e);
    return false;
  }
}

// The title rename hint (#title-rename-hint) stays hidden: the file path no longer follows the title.
function updateTitleRenameHint(): void {
  _updateMetaTitlePreview();
}

/**
 * Publishes the header fields to `noteEditorRepository`. The title, date and tag editors are still
 * written by other scripts through the DOM (js/app-init.js, js/app-board.js, js/app-utils.js), so
 * the DOM stays their source until wave 2 and the repository mirrors it.
 */
function _syncNoteEditorFieldsUI(): void {
  _syncNoteEditorTagsUI();
}

const _NOTE_EDITOR_TAG_KEYS: Record<string, 'groupTags' | 'majorTags' | 'topicTags' | 'extraTags'> = {
  'editor-group': 'groupTags',
  'editor-major': 'majorTags',
  'editor-topic': 'topicTags',
  'editor-extra': 'extraTags',
};
function _syncNoteEditorTagsUI(): void {
  Object.keys(_NOTE_EDITOR_TAG_KEYS).forEach((id) => {
    if (!getContainerElement(id)) return;
    const next = readTagEditor(id);
    const uiKey = _NOTE_EDITOR_TAG_KEYS[id];
    const prev = getNoteEditorUI(uiKey);
    const same = Array.isArray(prev) && prev.length === next.length && prev.every((v, i) => v === next[i]);
    if (!same) setNoteEditorUI(uiKey, next);
  });
}

// Update the metadata-collapsed header's title preview text
function _updateMetaTitlePreview(): void {
  _syncNoteEditorFieldsUI();
  const titleEl = getTitleInputElement();
  const dateEl = getDateInputElement();
  const title = (titleEl ? titleEl.value : String(getNoteEditorUI('title') || '')).trim();
  const dateVal = dateEl ? dateEl.value : String(getNoteEditorUI('date') || '');
  const groupTags = readTagEditor('editor-group');
  const wsName = (typeof getNoteWorkstreamName === 'function')
    ? (getNoteWorkstreamName(currentNote) || currentNote?.workstream || '')
    : (currentNote?.workstream || '');

  const parts = [title || (typeof t === 'function' ? t('common.untitledNote') : 'Untitled Note')];
  if (dateVal) parts.push(dateVal);
  if (wsName) {
    // When a workstream is present, show workstream and do not show group tags
    parts.push(wsName);
  } else if (groupTags && groupTags.length) {
    // When no workstream is present, show group tags
    parts.push(groupTags.join(', '));
  }
  setNoteEditorUI('metaTitlePreview', parts.join(' · '));
}

// Publish the metadataCollapsed state (js/app-state.js); NoteEditorHeader and NoteEditorMetadata render it.
function _applyMetadataCollapseState(): void {
  setNoteEditorUI('isMetaCollapsed', !!metadataCollapsed);
  if (typeof updateMetadataSummaryProposalUI === 'function') {
    updateMetadataSummaryProposalUI(currentNote);
  }
}

// Toggle metadata collapse
function toggleMetadataCollapse(): void {
  if (isNoteEditorViewMode()) return;
  metadataCollapsed = !metadataCollapsed;
  try { localStorage.setItem('secretaryMetaCollapsed', metadataCollapsed ? '1' : '0'); } catch(e) {}
  _applyMetadataCollapseState();
  if (metadataCollapsed) {
    const ta = getMainEditorElement();
    if (ta) ta.focus();
  }
}

let _noteSaveRetryCount = 0;
let _noteSaveRetryTimer: ReturnType<typeof setTimeout> | null = null;
let _lastNoteSaveError: OverlaySaveErrorInfo | null = null;

function classifySaveError(err: unknown): OverlaySaveErrorInfo {
  if (!err) {
    return {
      type: 'file',
      message: '',
      isNetwork: false
    };
  }

  const errObj = err as { message?: unknown; name?: unknown };
  const msg = String(errObj.message || err || '');
  const lowerMsg = msg.toLowerCase();
  const name = String(errObj.name || '').toLowerCase();
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  const isNetwork = isOffline ||
    name === 'networkerror' ||
    lowerMsg.includes('network') ||
    lowerMsg.includes('failed to fetch') ||
    lowerMsg.includes('offline') ||
    lowerMsg.includes('internet') ||
    lowerMsg.includes('econnrefused') ||
    lowerMsg.includes('enotfound') ||
    lowerMsg.includes('etimedout') ||
    lowerMsg.includes('timeout') ||
    lowerMsg.includes('unavailable') ||
    lowerMsg.includes('connection');

  if (isNetwork) {
    return {
      type: 'network',
      message: msg,
      isNetwork: true
    };
  }

  return {
    type: 'file',
    message: msg,
    isNetwork: false
  };
}

function getNextRetryDelayMs(retryCount: number): number {
  const delays = [1000, 2000, 4000, 8000, 16000, 30000];
  const idx = Math.max(0, Math.min(retryCount - 1, delays.length - 1));
  return delays[idx];
}

/**
 * Publishes the save state that NoteEditorHeader renders in #overlay-save-indicator:
 * '' | 'saving' | 'saved' | 'error' | 'closing'. For 'error', the label, retry interval and
 * tooltip are computed here.
 */
function setSaveIndicator(state: UiValues['noteEditor']['saveIndicator']['state'], options: OverlaySaveIndicatorOptions = {}): void {
  const tr = (key: string, params?: Record<string, string>, fallback = ''): string => (typeof t === 'function' ? t(key, params) : fallback);
  const next: UiValues['noteEditor']['saveIndicator'] = { state: state || '', label: '', interval: '', tooltip: '' };
  if (state === 'saving') {
    next.label = tr('common.saveIndicatorSaving', undefined, 'Saving...');
  } else if (state === 'saved') {
    next.label = tr('common.saveIndicatorSaved', undefined, 'Saved ✓');
    setTimeout(() => {
      if (getNoteEditorUI('saveIndicator')?.state === 'saved') {
        setNoteEditorUI('saveIndicator', { state: '', label: '', interval: '', tooltip: '' });
      }
    }, 2000);
  } else if (state === 'error') {
    const errorInfo = options?.errorInfo || _lastNoteSaveError || { type: 'file', message: '', isNetwork: false };
    const retryCount = options?.retryCount || _noteSaveRetryCount || 1;
    const delayMs = options?.delayMs || getNextRetryDelayMs(retryCount);
    const seconds = Math.max(1, Math.round(delayMs / 1000));
    const isNetwork = errorInfo.type === 'network';
    const detailMessage = errorInfo.message || '';

    let primaryLabel = isNetwork
      ? tr('common.saveErrorNetwork', undefined, 'Network issue')
      : tr('common.saveErrorFile', undefined, 'File issue');
    if (!isNetwork && retryCount >= 3 && detailMessage) {
      primaryLabel = `${primaryLabel}: ${detailMessage}`;
    }
    next.label = primaryLabel;
    next.interval = tr('common.saveRetryingInterval', { seconds: String(seconds) }, `(${seconds}s)`);
    if (isNetwork) {
      next.tooltip = tr('common.saveErrorNetworkTooltip', { seconds: String(seconds) }, `Network connectivity issue detected. Retrying automatically in ${seconds}s...`);
    } else {
      const fileTooltip = tr('common.saveErrorFileTooltip', { seconds: String(seconds) }, `File storage issue detected. Retrying automatically in ${seconds}s...`);
      next.tooltip = detailMessage ? `${fileTooltip}: ${detailMessage}` : fileTooltip;
    }
  }
  setNoteEditorUI('saveIndicator', next);
}

function flushTagEditorInputs(): void {
  ['editor-group','editor-major','editor-topic','editor-extra'].forEach(id => {
    const el = getContainerElement(id);
    if (!el) return;
    const input = el.querySelector<HTMLInputElement>('input.tag-add');
    if (input && input.value.trim()) {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }
  });
}

const _savedAssetPaths = new Set<string>();
const _savedAssetDataUrls = new Map<string, string>();
const _origSavedAssetPathsClear = _savedAssetPaths.clear.bind(_savedAssetPaths);
_savedAssetPaths.clear = function(): void {
  _savedAssetDataUrls.clear();
  return _origSavedAssetPathsClear();
};
if (typeof window !== 'undefined') {
  window._savedAssetPaths = _savedAssetPaths;
  window._savedAssetDataUrls = _savedAssetDataUrls;
}
if (typeof globalThis !== 'undefined') {
  overlayGlobal()._savedAssetPaths = _savedAssetPaths;
  overlayGlobal()._savedAssetDataUrls = _savedAssetDataUrls;
}

async function _ensureAssetSaved(relPath: string, fullDataUrl: string): Promise<boolean> {
  if (!relPath || !fullDataUrl) return false;
  const decoded = (() => {
    try { return typeof fullDataUrl === 'string' ? decodeURIComponent(fullDataUrl) : ''; } catch (e) { return fullDataUrl; }
  })();
  if (typeof fullDataUrl === 'string' && fullDataUrl.includes('data:image/svg+xml') && (decoded.includes('Image not loaded') || decoded.includes('locked'))) {
    console.warn('Refusing to save placeholder SVG to asset file:', relPath);
    return false;
  }
  if (_savedAssetPaths.has(relPath) && _savedAssetDataUrls.get(relPath) === fullDataUrl) return true;
  try {
    if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writeAsset === 'function') {
      await StorageAPI.writeAsset(relPath, fullDataUrl);
    } else {
      const fbSync = firebaseSyncService();
      if (fbSync?.saveAsset && overlayWin().StorageAPI?.getStorageEngine?.() === 'firebase') {
        await fbSync.saveAsset(relPath, fullDataUrl);
      }
      if (typeof writeFile === 'function') {
        await writeFile(relPath, fullDataUrl);
      }
    }
    _savedAssetPaths.add(relPath);
    _savedAssetDataUrls.set(relPath, fullDataUrl);
    return true;
  } catch (err) {
    console.warn('Failed to save image asset:', relPath, err);
    return false;
  }
}

async function processAndExternalizeImages(html: string): Promise<string> {
  if (!html || typeof html !== 'string') return html;
  if (!html.includes('data:image/')) return html;

  try {
    let updatedHtml = html;
    const imgRegex = /<img\b[^>]*\bsrc=["'](data:image\/[^"']+)["'][^>]*>/gi;
    let match: RegExpExecArray | null;
    const replacements: Array<{ fullTag: string; newTag: string }> = [];

    while ((match = imgRegex.exec(html)) !== null) {
      const fullTag = match[0];
      const dataUrl = match[1];
      const assetPathMatch = fullTag.match(/\bdata-asset-path=["']([^"']+)["']/i);
      let assetPath = assetPathMatch ? assetPathMatch[1] : null;

      // GUARD: Check if this is a pending or locked placeholder SVG (e.g. from resolveNoteImages)
      const decodedUrl = (() => {
        try { return typeof dataUrl === 'string' ? decodeURIComponent(dataUrl) : ''; } catch (e) { return dataUrl; }
      })();
      const isPlaceholder = fullTag.includes('data-pending-asset') ||
        (typeof dataUrl === 'string' && dataUrl.includes('data:image/svg+xml') && (decodedUrl.includes('Image not loaded') || decodedUrl.includes('locked')));

      if (isPlaceholder) {
        // MUST NEVER overwrite disk/cloud asset with placeholder SVG!
        // Instead, restore original relative asset path in the src attribute.
        const pendingPath = fullTag.match(/\bdata-pending-asset=["']([^"']+)["']/i)?.[1] || assetPath;
        if (pendingPath) {
          let restoredTag = fullTag
            .replace(dataUrl, pendingPath)
            .replace(/\s*data-pending-asset=["'][^"']*["']/gi, '');
          if (!restoredTag.match(/\bdata-asset-path=/i)) {
            restoredTag = restoredTag.replace(/<img\b/i, `<img data-asset-path="${pendingPath}"`);
          }
          replacements.push({ fullTag, newTag: restoredTag });
        }
        continue;
      }

      if (!assetPath) {
        const mimeSub = (dataUrl.match(/^data:image\/([a-zA-Z0-9+]+)/)?.[1] || 'png').replace('+xml', '');
        const ext = mimeSub === 'jpeg' ? 'jpg' : mimeSub;
        const commaIdx = dataUrl.indexOf(',');
        const base64Data = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        let hash1 = 0xdeadbeef ^ 2166136261;
        let hash2 = 0x41c6ce57 ^ 2166136261;
        for (let i = 0; i < base64Data.length; i++) {
          const ch = base64Data.charCodeAt(i);
          hash1 = Math.imul(hash1 ^ ch, 2654435761);
          hash2 = Math.imul(hash2 ^ ch, 1597334677);
        }
        const combinedHash = ((hash1 >>> 0) + (hash2 >>> 0)).toString(16);
        const assetId = `img_${combinedHash}_${base64Data.length}.${ext}`;
        assetPath = `notes/_assets/${assetId}`;
      }

      const saved = await _ensureAssetSaved(assetPath, dataUrl);
      if (saved) {
        if (typeof _assetDataUrlCache !== 'undefined') {
          _assetDataUrlCache.set(assetPath, dataUrl);
          const fileName = assetPath.split('/').pop();
          if (fileName) _assetDataUrlCache.set(fileName, dataUrl);
          _assetDataUrlCache.set(assetPath.replace(/^notes\//, ''), dataUrl);
        }
        let newTag = fullTag.replace(dataUrl, assetPath);
        if (!assetPathMatch) {
          newTag = newTag.replace(/<img\b/i, `<img data-asset-path="${assetPath}"`);
        } else {
          newTag = newTag.replace(/data-asset-path=["'][^"']*["']/i, `data-asset-path="${assetPath}"`);
        }
        replacements.push({ fullTag, newTag });
      }
    }

    for (const item of replacements) {
      updatedHtml = updatedHtml.replaceAll(item.fullTag, item.newTag);
    }
    return updatedHtml;
  } catch (e) {
    console.error('processAndExternalizeImages failed:', e);
    return html;
  }
}

/**
 * The pictures of a note that are stored as files. They are changed as elements: a replacement in the text would also
 * hit a path that is written inside another attribute, and end that attribute too early.
 */
function findAssetImages(html: string): { content: HTMLTemplateElement; images: Array<{ element: Element; path: string }> } {
  const content = document.createElement('template');
  content.innerHTML = html;
  const images = [...content.content.querySelectorAll('[src*="_assets/" i]')].flatMap((element) => {
    const src = element.getAttribute('src') || '';
    if (!/^(?:\.{1,2}\/)?(?:notes\/)?_assets\/./i.test(src)) return [];
    const cleanPath = src.replace(/^(\.\/|\.\.\/)+/, '');
    return [{ element, path: cleanPath.startsWith('notes/') ? cleanPath : `notes/${cleanPath}` }];
  });
  return { content, images };
}

function assetCache(): Map<string, string> | null {
  return (typeof _assetDataUrlCache !== 'undefined' ? _assetDataUrlCache : null)
    || (typeof window !== 'undefined' && window._assetDataUrlCache ? window._assetDataUrlCache : null)
    || (typeof globalThis !== 'undefined' && overlayGlobal()._assetDataUrlCache ? (overlayGlobal()._assetDataUrlCache as Map<string, string>) : null);
}

function cachedAsset(path: string): string | null {
  const cache = assetCache();
  return cache?.get(path) || cache?.get(path.slice('notes/'.length)) || cache?.get(path.split('/').pop() || '') || null;
}

const isLoadedAsset = (dataUrl: string | null): dataUrl is string =>
  Boolean(dataUrl) && !(dataUrl!.includes('data:image/svg+xml') && (dataUrl!.includes('Image not loaded') || dataUrl!.includes('locked')));

function resolveNoteImagesSync(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return rawHtml;
  const html = sanitizeUntrustedHtml(rawHtml);
  if (!html.includes('_assets/') || !assetCache()?.size) return html;
  const { content, images } = findAssetImages(html);
  for (const { element, path } of images) {
    const dataUrl = cachedAsset(path);
    if (!isLoadedAsset(dataUrl)) continue;
    element.setAttribute('src', dataUrl);
    element.setAttribute('data-asset-path', path);
  }
  return content.innerHTML;
}

/** Every note passes here just before it is shown, so this also filters out anything that could run code. */
async function resolveNoteImages(rawHtml: string): Promise<string> {
  if (!rawHtml || typeof rawHtml !== 'string') return rawHtml;
  const html = sanitizeUntrustedHtml(rawHtml);
  if (!html.includes('_assets/')) return html;

  try {
    const { content, images } = findAssetImages(html);
    if (!images.length) return html;
    for (const { element, path } of images) {
      const dataUrl = (typeof StorageAPI !== 'undefined' && typeof StorageAPI.readAsset === 'function' ? await StorageAPI.readAsset(path) : null)
        || (typeof readAssetAsDataUrl === 'function' ? await readAssetAsDataUrl(path) : null)
        || cachedAsset(path);
      element.setAttribute('data-asset-path', path);
      if (isLoadedAsset(dataUrl)) {
        element.setAttribute('src', dataUrl);
      } else {
        // Prevent web browsers and desktop environments from issuing 404 HTTP requests for missing or locked local assets
        const rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150" viewBox="0 0 300 150"><desc>Image not loaded</desc><rect width="300" height="150" fill="%231e1b4b" rx="8"/><text x="150" y="75" fill="%23a5b4fc" font-family="sans-serif" font-size="13" text-anchor="middle" dominant-baseline="middle">🖼️ [${escH(t('editor.imageNotLoaded'))}]</text></svg>`;
        element.setAttribute('src', `data:image/svg+xml;utf8,${encodeURIComponent(rawSvg)}`);
        element.setAttribute('data-pending-asset', path);
      }
    }
    return content.innerHTML;
  } catch (e) {
    console.error('resolveNoteImages failed:', e);
    return html;
  }
}

async function reResolvePendingEditorImages(): Promise<void> {
  if (typeof document === 'undefined') return;
  const editor = getMainEditorElement();
  if (!editor) return;
  const pendingImgs = editor.querySelectorAll<HTMLImageElement>('img[data-pending-asset]');
  if (!pendingImgs.length) return;
  for (const img of pendingImgs) {
    const assetPath = img.getAttribute('data-pending-asset');
    if (!assetPath) continue;
    const dataUrl = (typeof StorageAPI !== 'undefined' && typeof StorageAPI.readAsset === 'function' ? await StorageAPI.readAsset(assetPath) : null)
      || (typeof readAssetAsDataUrl === 'function' ? await readAssetAsDataUrl(assetPath) : null);
    if (dataUrl) {
      img.src = dataUrl;
      img.removeAttribute('data-pending-asset');
    }
  }
}

if (typeof window !== 'undefined') {
  window.resolveNoteImages = resolveNoteImages;
  window.resolveNoteImagesSync = resolveNoteImagesSync;
  window.reResolvePendingEditorImages = reResolvePendingEditorImages;
  if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.on === 'function') {
    StorageAPI.on('storage:change', (e: any) => {
      if (e?.entity === 'assets') {
        reResolvePendingEditorImages().catch(() => {});
      }
    });
  }
  const fbSync = firebaseSyncService();
  if (fbSync && typeof fbSync.onStatusChange === 'function') {
    fbSync.onStatusChange(() => {
      if (firebaseSyncService()?.state?.isUnlocked) {
        reResolvePendingEditorImages().catch(() => {});
      }
    });
  }
}

function getDefaultNoteTemplateHTML(lang?: string, options: string | { context?: string; description?: string } = {}): string {
  const l = lang || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en'));
  const goalHeader = t('common.goal', { lang: l }) || 'Goal';
  const notesHeader = t('common.notes', { lang: l }) || 'Notes';
  const decisionsHeader = t('common.decisions', { lang: l }) || 'Decisions';
  const actionsHeader = t('common.actions', { lang: l }) || 'Action Items';
  const context = (typeof options === 'string' ? options : (options?.context || options?.description || '')).trim();

  return `
<h1>${escH(goalHeader)}</h1>
<p>${context ? escH(context) : ''}</p>
<h1>${escH(notesHeader)}</h1>
<p></p>
<h1>${escH(decisionsHeader)}</h1>
<p></p>
<h1>${escH(actionsHeader)}</h1>
<p></p>
  `.trim();
}

function updateNoteWindowTitle(note: OverlayNoteRecord | null = null): void {
  const target = note || currentNote;
  if (!_isFocusedMode) return;
  const appName = typeof t === 'function' ? t('app.name') : 'Secretary';
  const untitledText = typeof t === 'function' ? (t('common.untitledNote') || t('common.untitled') || 'Untitled Note') : 'Untitled Note';
  const title = (target?.title || '').trim() || untitledText;
  document.title = `${title} — ${appName}`;
}

let _activeSavePromise: Promise<boolean> | null = null;
let _lastNoteSelfSavedAt = 0;
if (typeof window !== 'undefined') window._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;
if (typeof globalThis !== 'undefined') overlayGlobal()._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;

async function autoSaveNote(options: { silent?: boolean; isFinal?: boolean; noteToSave?: OverlayNoteRecord | null } = {}): Promise<boolean> {
  if (typeof _isDeleting !== 'undefined' && _isDeleting) return true;
  while (_activeSavePromise) {
    let waitTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      await Promise.race([
        _activeSavePromise,
        new Promise<void>(resolve => {
          waitTimer = setTimeout(resolve, 5000);
        })
      ]);
    } catch (e) {} finally {
      if (waitTimer) clearTimeout(waitTimer);
    }
  }
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  _activeSavePromise = Promise.race([
    _executeAutoSaveNote(options),
    new Promise<boolean>((_, reject) => {
      saveTimer = setTimeout(() => reject(new Error('autoSaveNote timeout')), 45000);
    })
  ]).finally(() => {
    if (saveTimer) clearTimeout(saveTimer);
  });
  try {
    return await _activeSavePromise;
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
    _activeSavePromise = null;
  }
}

async function _executeAutoSaveNote({ silent = false, isFinal = false, noteToSave = null }: { silent?: boolean; isFinal?: boolean; noteToSave?: OverlayNoteRecord | null } = {}): Promise<boolean> {
  if (_isNoteLoading || (typeof _isDeleting !== 'undefined' && _isDeleting)) return true;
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
        if (_noteCloseInProgress) {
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
    if (!_noteCloseInProgress && (isFinal || !isEditorActive)) {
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

async function saveCurrentNote(_silent?: boolean): Promise<boolean> {
  return await autoSaveNote({ silent: false, isFinal: true });
}

async function retrySaveNote(e?: Event): Promise<boolean> {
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

async function _doFullNoteSave(changes: OverlaySaveChanges, targetNote: OverlayNoteRecord | null = null): Promise<void> {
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
    };
    const html = buildNewNoteHTML(note);
    await StorageAPI.writeNoteContent(path, html);
    _lastNoteSelfSavedAt = Date.now();
    if (typeof window !== 'undefined') window._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;
    if (typeof globalThis !== 'undefined') overlayGlobal()._lastNoteSelfSavedAt = _lastNoteSelfSavedAt;
    changeNote(noteObj, { originalHTML: html, ...note });
    if (!currentNote || currentNote === noteObj) {
      setCurrentNote(noteObj);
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
  if (_noteCloseInProgress) {
    try { Promise.resolve(createMissingTodosFn()).catch(() => {}); } catch(e) {}
  } else {
    try { await createMissingTodosFn(); } catch(e) {}
  }
  if (typeof rebuildIndexHTML === 'function') await rebuildIndexHTML();
  if (typeof renderFilterChips === 'function') renderFilterChips();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof activeTab !== 'undefined' && activeTab === 'retro' && typeof renderRetroPanel === 'function') renderRetroPanel();
}
let overlayStack: Array<string | null | undefined> = [];
let activeInspectorTab: NoteInspectorTabId = 'A';
let showDecisionPicker = false;
let decisionPickerQuery = '';
let _activeOpenNotePath: string | null = null;
let _activeOpenNotePromise: Promise<void> | null = null;
let _isNoteLoading = false;
let _lastNoteOpenedAt = 0;
if (typeof window !== 'undefined') window._lastNoteOpenedAt = _lastNoteOpenedAt;
if (typeof globalThis !== 'undefined') overlayGlobal()._lastNoteOpenedAt = _lastNoteOpenedAt;

const _workstreamTagChangeListeners = new WeakMap<HTMLElement, EventListener>();
const _boundLiveTitleSyncInputs = new WeakSet<HTMLElement>();

async function openNoteOverlay(
  path: string | null | undefined,
  prefillGroup?: string | null,
  prefillMajor?: string | null,
  isPop = false,
  prefillTopic: string | null = null,
  options: OverlayOpenOptions = {}
): Promise<void> {
  const normKey = String(path || '__new__');
  if (_activeOpenNotePromise && _activeOpenNotePath === normKey) {
    return await _activeOpenNotePromise;
  }
  _activeOpenNotePath = normKey;
  _activeOpenNotePromise = (async () => {
    _isNoteLoading = true;
    try {
      await _doOpenNoteOverlay(path, prefillGroup, prefillMajor, isPop, prefillTopic, options);
    } finally {
      _isNoteLoading = false;
      _activeOpenNotePromise = null;
      _activeOpenNotePath = null;
    }
  })();
  return await _activeOpenNotePromise;
}

async function _doOpenNoteOverlay(
  path: string | null | undefined,
  prefillGroup?: string | null,
  prefillMajor?: string | null,
  isPop = false,
  prefillTopic: string | null = null,
  options: OverlayOpenOptions = {}
): Promise<void> {
  const isDedicatedNoteWindow = (typeof isFocusedNoteWindow === 'function' ? isFocusedNoteWindow() : (typeof _isFocusedMode !== 'undefined' && _isFocusedMode)) || (location.hash && !location.hash.includes('tab=') && (location.hash.includes('note=') || location.hash.includes('path=') || location.hash.includes('preloaded=true')));
  const isInDailyReview = (typeof activeTab !== 'undefined' && activeTab === 'daily-review') || !!options?.embeddedInDailyReview;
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
  if (bridge?.noteWindow?.open && (isStandaloneApp || options?.openInNewWindow) && (!isDedicatedNoteWindow || options?.openInNewWindow) && !options?.sameWindow && !isInDailyReview && !isViewOnly) {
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
      const savedOk = await autoSaveNote({ silent: true, isFinal: true });
      if (savedOk && currentNote?.id && currentNote?.path) {
        const opened = bridge.noteWindow.open(currentNote.id, currentNote.path.replace(/\\/g, '/'));
        if (opened !== false) return;
      }
    }
  }

  const overlay = getNoteEditOverlayElement();
  if (!overlay) return;

  activeInspectorTab = 'A';
  showDecisionPicker = false;
  decisionPickerQuery = '';
  _lastImageStripSignature = '';
  if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
    document.removeEventListener('click', _dismissDecisionPicker);
  }
  closeLinkNotePicker();

  // Always ensure editor elements are properly restored to #note-edit-overlay .overlay-panel
  const drCtrl = dailyReviewCtrl();
  if (drCtrl && typeof drCtrl.restoreStep3NoteEditor === 'function') {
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
      overlayStack.push(currentNote.path);
    }
  } else if (!currentNote || !isNoteEditOverlayOpen() || _isFocusedMode) {
    overlayStack = [];
  }

  setNoteEditorUI('isBackVisible', !_isFocusedMode && overlayStack.length > 0);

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
      cleanHTML = await resolveNoteImages(cleanHTML);
    }
    if (typeof window.cleanHtmlBeforeSave === 'function') {
      cleanHTML = window.cleanHtmlBeforeSave(cleanHTML);
    }
    if (!cleanHTML || cleanHTML.trim() === '<p><br></p>' || cleanHTML.trim() === '<p></p>') {
      cleanHTML = getDefaultNoteTemplateHTML();
    }
    editArea.innerHTML = cleanHTML;
    if (typeof renderLatexInElement === 'function') renderLatexInElement(editArea);
  }
  void keepRemoteImages(summaryEditorEl);
  void keepRemoteImages(editArea);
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
    metadataCollapsed = window.innerHeight < 750;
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

  _isNoteLoading = false;
  _lastNoteOpenedAt = Date.now();
  if (typeof window !== 'undefined') window._lastNoteOpenedAt = _lastNoteOpenedAt;
  if (typeof globalThis !== 'undefined') overlayGlobal()._lastNoteOpenedAt = _lastNoteOpenedAt;

  setNoteEditorUI('isPanelFaded', false);
  setOverlaysUI('noteEdit', true);
  updateUrlHash();
  updateNoteWindowTitle(currentNote);
  if (bridge?.noteWindow?.notifyActiveNote && currentNote) {
    bridge.noteWindow.notifyActiveNote(currentNote.id, currentNote.path);
  }
  notifyNoteWindowReady();
  const titleInputEl = getTitleInputElement();
  if (titleInputEl && !_boundLiveTitleSyncInputs.has(titleInputEl)) {
    _boundLiveTitleSyncInputs.add(titleInputEl);
    titleInputEl.addEventListener('input', () => {
      if (_isFocusedMode && currentNote) {
        updateNoteWindowTitle({ ...currentNote, title: titleInputEl.value });
      }
    });
  }
  if (typeof lastActiveNoteForTab !== 'undefined') {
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

// ═══ Note Templates UI Handlers ═══
function openNoteTemplatePicker(defaultLang?: string): void {
  const initialLang = defaultLang || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : 'en');

  // Detect whether note has existing text/content
  const ta = getMainEditorElement();
  let hasExistingContent = false;
  if (ta) {
    const rawContent = ta.contentEditable === 'true' ? ta.innerHTML : (currentNote?.mainHTML || (ta as unknown as HTMLTextAreaElement).value || '');
    const cleanText = (typeof stripHtmlTags === 'function' ? stripHtmlTags(rawContent) : rawContent).replace(/&nbsp;/g, ' ').trim();
    hasExistingContent = cleanText.length > 0;
  }

  _setUI('templatePicker', {
    lang: initialLang,
    isMerge: hasExistingContent,
    isMergeVisible: hasExistingContent,
  });

  renderTemplatePickerGrid(initialLang);
  openAppModal('modal-template-picker');
}
window.openNoteTemplatePicker = openNoteTemplatePicker;

function onTemplatePickerLanguageChange(val: string): void {
  renderTemplatePickerGrid(val);
}
overlayWin().onTemplatePickerLanguageChange = onTemplatePickerLanguageChange;

function renderTemplatePickerGrid(lang?: string): void {
  if (typeof NoteTemplateManager === 'undefined') return;

  const activeLang = lang || _uiRepo('templatePicker')?.get('lang') || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : 'en');
  const templates = NoteTemplateManager.getTemplates(activeLang);

  const modalsBridge = noteEditorModalsStoreBridge;
  if (modalsBridge && typeof modalsBridge.syncTemplatePicker === 'function') {
    modalsBridge.syncTemplatePicker({
      activeLang,
      templates: templates.map((tpl) => ({
        id: tpl.id,
        name: tpl.name || '',
        description: tpl.description || '',
        headers: Array.isArray(tpl.headers) ? tpl.headers : [],
      })),
      onSelectTemplate: (templateId: string, targetLang: string, shouldMerge: boolean) => {
        applyTemplateToCurrentNote(templateId, targetLang, { merge: shouldMerge });
        closeAppModal('modal-template-picker');
      },
    });
  }
}

function applyTemplateToCurrentNote(templateId: string, lang?: string, options: { merge?: boolean } = {}): void {
  if (typeof NoteTemplateManager === 'undefined') return;
  const targetLang = lang || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : 'en');
  const tplHTML = NoteTemplateManager.getTemplateHTML(templateId, targetLang);
  const ta = getMainEditorElement();
  if (!ta) return;

  const taInput = ta as unknown as { value?: string };
  const currentContent = ta.contentEditable === 'true' ? ta.innerHTML : (currentNote?.mainHTML || taInput.value || '');
  const cleanExisting = (typeof stripHtmlTags === 'function' ? stripHtmlTags(currentContent) : currentContent).replace(/&nbsp;/g, ' ').trim();
  const shouldMerge = Boolean(options.merge && cleanExisting.length > 0);

  // Auto-save pre-template snapshot
  if (currentNote && currentNote.path && typeof StorageAPI !== 'undefined' && StorageAPI.saveSnapshot) {
    try {
      if (currentContent && currentContent.trim()) {
        StorageAPI.saveSnapshot(currentNote.path, currentContent, 'pre-template');
      }
    } catch (e) {}
  }

  if (ta.contentEditable === 'true') {
    const rawApplied = shouldMerge ? currentContent.trim() + '<p><br></p>' + tplHTML : tplHTML;
    ta.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(rawApplied) : rawApplied;
  } else {
    if (shouldMerge) {
      taInput.value = currentContent.trim() + '\n\n' + tplHTML;
    } else {
      taInput.value = tplHTML;
    }
  }

  if (typeof syncPreview === 'function') syncPreview();
  if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  toast(t('templates.templateApplied', { lang: targetLang }) || 'Template applied!');
}
overlayWin().applyTemplateToCurrentNote = applyTemplateToCurrentNote;

// ═══ Note Version History UI Handlers ═══
async function openNoteHistoryModal(): Promise<void> {
  if (!currentNote || !currentNote.path) return;
  await renderNoteHistoryList();
  openAppModal('modal-note-history');
}
overlayWin().openNoteHistoryModal = openNoteHistoryModal;

async function renderNoteHistoryList(): Promise<void> {
  if (!currentNote || !currentNote.path) return;

  const snapshots = await StorageAPI.listSnapshots(currentNote.path);

  const modalsBridge = noteEditorModalsStoreBridge;
  if (modalsBridge && typeof modalsBridge.syncNoteHistory === 'function') {
    _setUI('shareExport', { isHistoryEmpty: !snapshots || snapshots.length === 0 });
    const mapped = (snapshots || []).map((snap) => {
      const dateStr = snap.timestamp ? new Date(snap.timestamp).toLocaleString() : snap.dateStr;
      let localizedReason = snap.reason || 'snapshot';
      if (snap.reason === 'conflict-declined-remote') {
        localizedReason = (typeof t === 'function' ? t('sync.historyDeclinedRemote') : null) || 'Conflict: Declined Remote';
      } else if (snap.reason === 'conflict-declined-local') {
        localizedReason = (typeof t === 'function' ? t('sync.historyDeclinedLocal') : null) || 'Conflict: Declined Local';
      } else if (snap.reason === 'save-error' || snap.reason === 'save-failed') {
        localizedReason = (typeof t === 'function' ? t('history.reasonSaveError') : null) || 'Automatic backup (Save failed)';
      }
      return {
        id: snap.id,
        dateStr: String(dateStr || ''),
        localizedReason: String(localizedReason || ''),
        size: Number(snap.size || 0),
      };
    });
    modalsBridge.syncNoteHistory({
      snapshots: mapped,
      onRestore: async (snapshotId: string) => {
        await restoreSnapshotFromUI(snapshotId);
      },
    });
  }
}
window.renderNoteHistoryList = renderNoteHistoryList;

async function restoreSnapshotFromUI(snapshotId: string): Promise<void> {
  if (!currentNote || !currentNote.path) return;
  const confirmed = await showConfirmDialog(t('confirm.rollbackNote') || 'Roll back note to this revision? An automatic snapshot of your current content will be preserved.', { confirmLabel: t('history.restore') || 'Restore' });
  if (!confirmed) return;

  try {
    const restoredContent = await StorageAPI.restoreSnapshot(currentNote.path, snapshotId);
    await showNoteHTMLInEditor(restoredContent);
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();

    await renderNoteHistoryList();
    closeAppModal('modal-note-history');
    toast(t('history.restoredSuccess') || 'Note restored to selected revision!');
  } catch (err: unknown) {
    toast((err as { message?: string })?.message || String(err), true);
  }
}
window.restoreSnapshotFromUI = restoreSnapshotFromUI;

async function createManualSnapshotFromUI(): Promise<void> {
  if (!currentNote || !currentNote.path) return;
  const ta = getMainEditorElement();
  const taInput = ta as unknown as { value?: string } | null;
  const content = (ta && ta.contentEditable === 'true') ? ta.innerHTML : (currentNote?.mainHTML || taInput?.value || '');

  try {
    await StorageAPI.saveSnapshot?.(currentNote.path, content, 'manual');
    await renderNoteHistoryList();
    toast(t('history.snapshotCreated') || 'Snapshot saved successfully!');
  } catch (err: unknown) {
    toast((err as { message?: string })?.message || String(err), true);
  }
}
overlayWin().createManualSnapshotFromUI = createManualSnapshotFromUI;

let _activeShareTab = 'slack';

function openNoteShareModal(): void {
  const defaultTitle = typeof t === 'function' ? (t('common.note') || 'Note') : 'Note';
  const noteTitle = (currentNote && currentNote.title) || getTitleInputElement()?.value || getNoteEditorTitle() || defaultTitle;
  const ta = getMainEditorElement();
  const taInput = ta as unknown as { value?: string } | null;
  const rawHTML = (ta && ta.contentEditable === 'true') ? ta.innerHTML : (currentNote?.mainHTML || taInput?.value || '');

  overlayWin()._currentShareNoteData = {
    title: noteTitle,
    mainHTML: rawHTML
  };

  switchShareTab(_activeShareTab || 'slack');
  openAppModal('modal-note-share');
}
overlayWin().openNoteShareModal = openNoteShareModal;

// WorkspaceModals renders the active tab and shows the text or, on the email tab, the preview.
function switchShareTab(tab: string): void {
  _activeShareTab = tab;
  const defaultTitle = typeof t === 'function' ? (t('common.note') || 'Note') : 'Note';
  const data = (overlayWin()._currentShareNoteData as { title: string; mainHTML: string } | undefined) || { title: defaultTitle, mainHTML: '' };

  if (tab === 'slack') {
    _setUI('shareExport', { text: NoteShareFormatter.formatForSlack(data.title, data.mainHTML), emailPreview: '' });
  } else if (tab === 'email') {
    const emailHTML = NoteShareFormatter.formatForEmail(data.title, data.mainHTML);
    _setUI('shareExport', { text: emailHTML, emailPreview: sanitizeUntrustedHtml(emailHTML) });
  } else if (tab === 'markdown') {
    _setUI('shareExport', { text: NoteShareFormatter.formatForMarkdown(data.title, data.mainHTML), emailPreview: '' });
  }
}
overlayWin().switchShareTab = switchShareTab;

let _shareCopiedTimer: ReturnType<typeof setTimeout> | null = null;

async function copyFormattedShareText(): Promise<void> {
  const text = _uiRepo('shareExport')?.get('text') || '';

  try {
    if (_activeShareTab === 'email' && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
      const blobHTML = new Blob([text], { type: 'text/html' });
      const blobText = new Blob([text], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': blobHTML,
          'text/plain': blobText
        })
      ]);
    } else {
      await navigator.clipboard.writeText(text);
    }

    _setUI('shareExport', { isCopied: true });
    if (_shareCopiedTimer) clearTimeout(_shareCopiedTimer);
    _shareCopiedTimer = setTimeout(() => _setUI('shareExport', { isCopied: false }), 2500);
    toast(t('share.copiedSuccess') || 'Copied to clipboard!');
  } catch (err: unknown) {
    toast(t('common.copyFailed', { message: (err as { message?: string })?.message || String(err) }), true);
  }
}
overlayWin().copyFormattedShareText = copyFormattedShareText;



function insertTextIntoNoteEditor(text: string): void {
  if (!text) return;
  const ta = getMainEditorElement();
  if (!ta) return;

  if (ta.contentEditable === 'true') {
    ta.focus();
    document.execCommand('insertHTML', false, `<p>${escH(text)}</p>`);
  } else {
    const taArea = ta as unknown as HTMLTextAreaElement;
    const start = taArea.selectionStart || taArea.value.length;
    const end = taArea.selectionEnd || taArea.value.length;
    const before = taArea.value.slice(0, start);
    const after = taArea.value.slice(end);
    taArea.value = `${before}\n\n${text}\n\n${after}`;
  }

  if (typeof syncPreview === 'function') syncPreview();
  if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
}
window.insertTextIntoNoteEditor = insertTextIntoNoteEditor;

function updateReviewNoteButtonState(): void {
  if (!currentNote) return;

  const hostMode = (typeof window !== 'undefined' && noteEditorStoreBridge?.getHost)
    ? noteEditorStoreBridge.getHost()
    : null;
  const drCtrl = dailyReviewCtrl();
  const isDailyReviewActive = hostMode
    ? hostMode === 'daily-review-step3'
    : (
        !!drCtrl
        && drCtrl.currentStep === 4
        && typeof activeTab !== 'undefined'
        && activeTab === 'daily-review'
      );

  // NoteEditorHeader renders the validate button's label and tooltip from isNoteReviewed.
  setNoteEditorUI('isNoteReviewed', !!currentNote.reviewed);
  setNoteEditorUI('isValidateVisible', !!isDailyReviewActive);
  setNoteEditorUI('isCloseVisible', !isDailyReviewActive);
}

async function toggleCurrentNoteReviewed(): Promise<void> {
  if (!currentNote || !currentNote.path) return;
  const targetState = !currentNote.reviewed;
  const drCtrl = dailyReviewCtrl();
  if (drCtrl && typeof drCtrl.toggleNoteReviewed === 'function') {
    await drCtrl.toggleNoteReviewed(currentNote.path, targetState);
  } else {
    changeNote(currentNote, { reviewed: targetState });
    await updateNoteAtPath(currentNote.path, data => {
      data.reviewed = targetState;
      return data;
    });
  }
  updateReviewNoteButtonState();
}
window.updateReviewNoteButtonState = updateReviewNoteButtonState;
window.toggleCurrentNoteReviewed = toggleCurrentNoteReviewed;

// Open the planner block modal (and if series, open to series parent)
function openMainBlockModal(eventId: string, isSeries?: boolean): void {
  if (!eventId) return;
  if (isSeries && typeof plannerEvents !== 'undefined') {
    const targetEv = plannerEvents.find(ev => ev.id === eventId);
    if (targetEv?.recurrenceId) {
      const holders = plannerEvents.filter(ev => ev.recurrenceId === targetEv.recurrenceId && ev.recurrenceRule);
      const parent = holders.sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).filter(ev => String(ev.date || '') <= String(targetEv.date || '')).pop() || holders[0] || targetEv;
      if (typeof editPlannerEvent === 'function') {
        editPlannerEvent(parent.id);
        return;
      }
    }
  }
  if (typeof editPlannerEvent === 'function') {
    editPlannerEvent(eventId);
  }
}
window.openMainBlockModal = openMainBlockModal;

/**
 * Formats a matched tag selection group rule for display in the note editor chip tooltip.
 * @param {Object} rule - { group, major, topic }
 * @returns {string} e.g. 'Group: "Engineering", Major: "Frontend", Topic: "UI"'
 */
function formatSelectionGroupForTooltip(rule: OverlayTagSelectionGroup | null | undefined): string {
  if (!rule || typeof rule !== 'object') return '';
  const parts: string[] = [];
  const gLabel = (typeof t === 'function' && t('editor.groupLabel')) || 'Group';
  const mLabel = (typeof t === 'function' && t('editor.majorLabel')) || 'Major';
  const tLabel = (typeof t === 'function' && t('editor.topicLabel')) || 'Topic';

  if (rule.group && rule.group !== '*') parts.push(`${gLabel}: "${rule.group}"`);
  if (rule.major && rule.major !== '*') parts.push(`${mLabel}: "${rule.major}"`);
  if (rule.topic && rule.topic !== '*') parts.push(`${tLabel}: "${rule.topic}"`);

  if (parts.length === 0) {
    if (typeof formatTagGroupSummary === 'function') {
      const summary = formatTagGroupSummary(rule);
      if (summary) return summary;
    }
    return (typeof t === 'function' && t('workstream.allMatching')) || 'All matching';
  }
  return parts.join(', ');
}
window.formatSelectionGroupForTooltip = formatSelectionGroupForTooltip;

// Calculate most used selection group across workspace for a workstream
function getMostUsedSelectionGroup(wsName: string, memory: OverlayWorkstreamMemory | null = null): OverlayTagSelectionGroup {
  if (!memory && typeof getMajorTopicMemorySync === 'function') {
    memory = getMajorTopicMemorySync(wsName) || null;
  }
  if (!memory && typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics) {
    memory = _topicMemoriesIndexCache.topics.find(top => (top.topicName || top.key || '').toLowerCase() === String(wsName || '').toLowerCase()) || null;
  }

  const mapped = memory?.mappedTags || {};
  const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups.filter(Boolean) : [];

  if (tagGroups.length === 0) {
    const g = (Array.isArray(mapped.group_tags) && mapped.group_tags.length && mapped.group_tags[0] !== '*') ? mapped.group_tags[0] : '';
    const m = (Array.isArray(mapped.major_topic_tags) && mapped.major_topic_tags.length && mapped.major_topic_tags[0] !== '*') ? mapped.major_topic_tags[0] : wsName;
    const top = (Array.isArray(mapped.topic_tags) && mapped.topic_tags.length && mapped.topic_tags[0] !== '*') ? mapped.topic_tags[0] : '';
    return { group: g, major: m, topic: top };
  }

  if (tagGroups.length === 1) {
    return tagGroups[0];
  }

  const notes = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];
  const events = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const todos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : [];
  const items: Array<Record<string, any>> = [...notes, ...events, ...todos];

  let bestGroup = tagGroups[0];
  let bestCount = -1;

  for (let i = 0; i < tagGroups.length; i++) {
    const tg = tagGroups[i];
    let count = 0;
    for (const item of items) {
      if (!item) continue;
      if (typeof matchTagsToSelectionGroup === 'function') {
        if (matchTagsToSelectionGroup(item, tg)) count++;
      } else {
        const itemGroups = ((item.group_tags as string[] | undefined) || []).map(x => String(x || '').trim().toLowerCase());
        const itemMajors = ((item.major_topic_tags as string[] | undefined) || (item.major_topic ? [String(item.major_topic)] : [])).map(x => String(x || '').trim().toLowerCase());
        const itemTopics = ((item.topic_tags as string[] | undefined) || []).map(x => String(x || '').trim().toLowerCase());
        const g = String(tg.group || '').trim().toLowerCase();
        const m = String(tg.major || '').trim().toLowerCase();
        const topTag = String(tg.topic || '').trim().toLowerCase();
        const matchG = !g || g === '*' || itemGroups.includes(g);
        const matchM = !m || m === '*' || itemMajors.includes(m);
        const matchT = !topTag || topTag === '*' || itemTopics.includes(topTag);
        if (matchG && matchM && matchT) count++;
      }
    }

    if (count > bestCount) {
      bestCount = count;
      bestGroup = tg;
    }
  }

  return bestGroup;
}
window.getMostUsedSelectionGroup = getMostUsedSelectionGroup;

interface OverlayWorkstreamDetail {
  name: string;
  isSelectionGroupMatch: boolean;
  matchedRule: OverlayTagSelectionGroup | null;
  matchedGroupIndex: number;
  isManual: boolean;
}

function _lookupTopicMemory(wsName: string): OverlayWorkstreamMemory | null {
  if (typeof _topicMemoryByTopicName !== 'undefined' && _topicMemoryByTopicName) {
    if (_topicMemoryByTopicName instanceof Map) {
      return _topicMemoryByTopicName.get(wsName) || null;
    }
    return (_topicMemoryByTopicName as Record<string, OverlayWorkstreamMemory>)[wsName] || null;
  }
  return null;
}

// Check if a tag was assigned from or matches a workstream
function isTagFromWorkstream(tagName: string, type: string, containerId = ''): boolean {
  if (!tagName) return false;
  const clean = String(tagName).trim().toLowerCase();
  if (type === 'major' && typeof isWorkstreamTag === 'function' && isWorkstreamTag(tagName)) {
    return true;
  }
  let activeDetails: OverlayWorkstreamDetail[] = [];
  const isPlanner = containerId && (containerId.startsWith('pe-') || containerId.startsWith('inspector-'));
  if (isPlanner) {
    const liveGroups = (typeof readTagEditor === 'function' && getContainerElement('pe-group-tags')) ? readTagEditor('pe-group-tags') : [];
    const liveMajors = (typeof readTagEditor === 'function' && getContainerElement('pe-major-tags')) ? readTagEditor('pe-major-tags') : [];
    const liveTopics = (typeof readTagEditor === 'function' && getContainerElement('pe-topic-tags')) ? readTagEditor('pe-topic-tags') : [];

    const testGroups = type === 'group' && !liveGroups.includes(tagName) ? [...liveGroups, tagName] : liveGroups;
    const testMajors = type === 'major' && !liveMajors.includes(tagName) ? [...liveMajors, tagName] : liveMajors;
    const testTopics = type === 'topic' && !liveTopics.includes(tagName) ? [...liveTopics, tagName] : liveTopics;

    const peWsSelector = getContainerElement('pe-workstream-chip-selector');
    const activeChipNames = peWsSelector
      ? Array.from(peWsSelector.querySelectorAll('.active-workstream-chip, .workstream-chip:not(.workstream-chip-empty)'))
          .map(el => el.textContent?.trim().replace(/✕$/, '').trim() || '')
          .filter(Boolean)
      : [];

    for (const ws of activeChipNames) {
      const mem = (typeof getMajorTopicMemorySync === 'function' ? getMajorTopicMemorySync(ws) : null) || _lookupTopicMemory(ws);
      const mapped = mem?.mappedTags || {};
      const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];
      for (const tg of tagGroups) {
        if (!tg) continue;
        if (type === 'group' && tg.group && tg.group !== '*' && tg.group.toLowerCase() === clean) return true;
        if (type === 'major' && ((tg.major && tg.major !== '*' && tg.major.toLowerCase() === clean) || (!tg.major && ws.toLowerCase() === clean))) return true;
        if (type === 'topic' && tg.topic && tg.topic !== '*' && tg.topic.toLowerCase() === clean) return true;
      }
      if (type === 'major' && ws.toLowerCase() === clean) return true;
    }

    if (typeof detectWorkstreamDetailsForNote === 'function') {
      activeDetails = detectWorkstreamDetailsForNote({
        workstreams: activeChipNames,
        group_tags: testGroups,
        major_topic_tags: testMajors,
        topic_tags: testTopics
      }, { group_tags: testGroups, major_topic_tags: testMajors, topic_tags: testTopics });
    }
  } else if (typeof currentNote !== 'undefined' && currentNote) {
    if (typeof detectWorkstreamDetailsForNote === 'function') {
      activeDetails = detectWorkstreamDetailsForNote(currentNote);
    }
  }

  for (const det of activeDetails) {
    const rule = det.matchedRule;
    if (rule) {
      if (type === 'group' && rule.group && rule.group !== '*' && rule.group.toLowerCase() === clean) return true;
      if (type === 'major' && rule.major && rule.major !== '*' && rule.major.toLowerCase() === clean) return true;
      if (type === 'topic' && rule.topic && rule.topic !== '*' && rule.topic.toLowerCase() === clean) return true;
    }
    if (type === 'major' && det.name && det.name.toLowerCase() === clean) return true;
  }
  return false;
}
window.isTagFromWorkstream = isTagFromWorkstream;

// Detect all workstreams associated with this note with match details
function detectWorkstreamDetailsForNote(
  note: OverlayNoteRecord | null | undefined = currentNote,
  liveTags: { group_tags?: string[]; major_topic_tags?: string[]; topic_tags?: string[]; extra_tags?: string[] } | null = null
): OverlayWorkstreamDetail[] {
  if (!note && !liveTags) return [];

  const explicit = (typeof getNoteWorkstreams === 'function')
    ? getNoteWorkstreams(note)
    : (note?.workstreams || (note?.workstream ? note.workstream.split(',').map(s => s.trim()).filter(Boolean) : []));

  const domGroupTags = (typeof readTagEditor === 'function' && getContainerElement('editor-group'))
    ? readTagEditor('editor-group')
    : [];
  const groupTags = (liveTags && Array.isArray(liveTags.group_tags))
    ? liveTags.group_tags
    : (domGroupTags.length ? domGroupTags : (note?.group_tags || []));

  const domMajorTags = (typeof readTagEditor === 'function' && getContainerElement('editor-major'))
    ? readTagEditor('editor-major')
    : [];
  const majorTags = (liveTags && Array.isArray(liveTags.major_topic_tags))
    ? liveTags.major_topic_tags
    : (domMajorTags.length ? domMajorTags : (note?.major_topic_tags || []));

  const domTopicTags = (typeof readTagEditor === 'function' && getContainerElement('editor-topic'))
    ? readTagEditor('editor-topic')
    : [];
  const topicTags = (liveTags && Array.isArray(liveTags.topic_tags))
    ? liveTags.topic_tags
    : (domTopicTags.length ? domTopicTags : (note?.topic_tags || []));

  const domExtraTags = (typeof readTagEditor === 'function' && getContainerElement('editor-extra'))
    ? readTagEditor('editor-extra')
    : [];
  const extraTags = (liveTags && Array.isArray(liveTags.extra_tags))
    ? liveTags.extra_tags
    : (domExtraTags.length ? domExtraTags : (note?.extra_tags || []));

  const candidateItem = {
    path: note?.path || '',
    id: note?.id || '',
    title: note?.title || '',
    group_tags: groupTags,
    major_topic_tags: majorTags,
    topic_tags: topicTags,
    extra_tags: extraTags,
    workstream: note?.workstream || '',
    workstreams: explicit
  };

  const knownList = (typeof getKnownWorkstreamsList === 'function')
    ? getKnownWorkstreamsList(typeof manifest !== 'undefined' ? manifest : [])
    : [];

  const cleanTags: (arr: unknown, opts?: Record<string, unknown>) => string[] = (typeof cleanTagList === 'function')
    ? cleanTagList
    : ((typeof globalThis !== 'undefined' && typeof overlayGlobal().cleanTagList === 'function')
      ? (overlayGlobal().cleanTagList as typeof cleanTagList)
      : ((typeof window !== 'undefined' && typeof window.cleanTagList === 'function')
        ? window.cleanTagList
        : (arr: unknown) => (Array.isArray(arr) ? arr : (arr ? [arr] : [])).map(tag => String(tag || '').trim().toLowerCase()).filter(Boolean)));

  const lowerMajors = cleanTags(majorTags, { toLowerCase: true });
  const lowerGroups = cleanTags(groupTags, { toLowerCase: true });
  const lowerTopics = cleanTags(topicTags, { toLowerCase: true });

  const excludedList = cleanTags(note?.excluded_workstreams, { toLowerCase: true });

  const getMemory = (wsName: string): OverlayWorkstreamMemory | null => {
    let mem: OverlayWorkstreamMemory | null = null;
    if (typeof getMajorTopicMemorySync === 'function') {
      mem = getMajorTopicMemorySync(wsName) || null;
    }
    if (!mem) mem = _lookupTopicMemory(wsName);
    if (!mem && typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics) {
      mem = _topicMemoriesIndexCache.topics.find(top => (top.topicName || top.key || '').toLowerCase() === wsName.toLowerCase()) || null;
    }
    return mem;
  };

  const findMatchingSelectionRule = (wsName: string, memory: OverlayWorkstreamMemory | null): { rule: OverlayTagSelectionGroup; groupIndex: number } | null => {
    // 1. Check selection groups using unified matcher if available
    const globalMatcher = typeof overlayGlobal().matchTagsToWorkstreamSelectionGroups === 'function'
      ? (overlayGlobal().matchTagsToWorkstreamSelectionGroups as typeof matchTagsToWorkstreamSelectionGroups)
      : null;
    const winMatcher = typeof window !== 'undefined' && typeof window.matchTagsToWorkstreamSelectionGroups === 'function'
      ? window.matchTagsToWorkstreamSelectionGroups
      : null;
    const matcher = typeof matchTagsToWorkstreamSelectionGroups === 'function'
      ? matchTagsToWorkstreamSelectionGroups
      : (globalMatcher || winMatcher);
    if (matcher) {
      const matchRes = matcher(candidateItem, memory || wsName);
      if (matchRes && matchRes.matched && matchRes.matchedGroup) {
        return { rule: { ...matchRes.matchedGroup }, groupIndex: matchRes.matchedGroupIndex ?? -1 };
      }
    }

    const mapped = memory?.mappedTags || {};
    const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];
    for (let i = 0; i < tagGroups.length; i++) {
      const tg = tagGroups[i] || {};
      const tgGroup = (tg.group || '').trim().toLowerCase();
      const tgMajor = (tg.major || '').trim().toLowerCase();
      const tgTopic = (tg.topic || '').trim().toLowerCase();

      const groupMatches = !tgGroup || tgGroup === '*' || lowerGroups.includes(tgGroup);
      const majorMatches = !tgMajor || tgMajor === '*' || lowerMajors.includes(tgMajor);
      const topicMatches = !tgTopic || tgTopic === '*' || lowerTopics.includes(tgTopic);

      if (groupMatches && majorMatches && topicMatches) {
        return {
          rule: { group: tg.group || '*', major: tg.major || '*', topic: tg.topic || '*' },
          groupIndex: i
        };
      }
    }

    const mappedMajors = cleanTags(mapped.major_topic_tags, { toLowerCase: true });
    const mappedGroups = cleanTags(mapped.group_tags, { toLowerCase: true });
    const mappedTopics = cleanTags(mapped.topic_tags, { toLowerCase: true });

    if (mappedMajors.length > 0 || mappedGroups.length > 0 || mappedTopics.length > 0) {
      const matchMajors = mappedMajors.includes('*') || mappedMajors.some(m => lowerMajors.includes(m));
      const matchGroups = mappedGroups.includes('*') || mappedGroups.some(g => lowerGroups.includes(g));
      const matchTopics = mappedTopics.includes('*') || mappedTopics.some(topTag => lowerTopics.includes(topTag));
      if (matchMajors || matchGroups || matchTopics) {
        return {
          rule: {
            group: matchGroups ? (mapped.group_tags?.[0] || '*') : '',
            major: matchMajors ? (mapped.major_topic_tags?.[0] || '*') : '',
            topic: matchTopics ? (mapped.topic_tags?.[0] || '*') : ''
          },
          groupIndex: 0
        };
      }
    }

    if (lowerMajors.includes(wsName.toLowerCase())) {
      return { rule: { major: wsName }, groupIndex: 0 };
    }

    // Check associatedNotes in memory
    const assocList = Array.isArray(memory?.associatedNotes) ? memory.associatedNotes : [];
    const isManuallyAssoc = assocList.some(an => {
      if (!an) return false;
      const p = typeof an === 'string' ? an : (an.path || an.id);
      const anTitle = typeof an === 'string' ? undefined : an.title;
      return Boolean(p && (p === candidateItem?.path || p === candidateItem?.id || (candidateItem?.title && (anTitle === candidateItem?.title || p === candidateItem?.title))));
    });
    if (isManuallyAssoc) {
      return { rule: { associatedNote: true }, groupIndex: -1 };
    }

    // Fallback match check via doesItemMatchWorkstream (check tags/associations only, not manual workstream assignment)
    const tagOnlyCandidate = { ...candidateItem, workstream: '', workstreams: [] };
    if (typeof doesItemMatchWorkstream === 'function' && doesItemMatchWorkstream(tagOnlyCandidate, wsName, memory)) {
      return { rule: { group: '*', major: '*', topic: '*' }, groupIndex: -1 };
    }
    if (typeof window !== 'undefined' && typeof window.doesItemMatchWorkstream === 'function' && window.doesItemMatchWorkstream(tagOnlyCandidate, wsName)) {
      return { rule: { group: '*', major: '*', topic: '*' }, groupIndex: -1 };
    }

    return null;
  };

  const results: OverlayWorkstreamDetail[] = [];
  const processed = new Set<string>();

  // 1. Process all known workstreams
  for (const ws of knownList) {
    const wsLower = ws.toLowerCase();
    if (excludedList.includes(wsLower)) continue;

    const mem = getMemory(ws);
    const matchResult = findMatchingSelectionRule(ws, mem);
    const isExplicit = explicit.some(w => w.toLowerCase() === wsLower);

    if (matchResult) {
      processed.add(wsLower);
      results.push({
        name: ws,
        isSelectionGroupMatch: true,
        matchedRule: matchResult.rule,
        matchedGroupIndex: matchResult.groupIndex !== undefined ? matchResult.groupIndex : -1,
        isManual: false
      });
    } else if (isExplicit) {
      const hasDefinedRules = Array.isArray(mem?.mappedTags?.tagGroups) && mem.mappedTags.tagGroups.length > 0;
      if (!hasDefinedRules) {
        processed.add(wsLower);
        results.push({
          name: ws,
          isSelectionGroupMatch: false,
          matchedRule: null,
          matchedGroupIndex: -1,
          isManual: true
        });
      }
    }
  }

  // 2. Process explicit workstreams not in knownList (e.g. custom assignments)
  for (const ws of explicit) {
    const wsLower = ws.toLowerCase();
    if (processed.has(wsLower) || excludedList.includes(wsLower)) continue;

    const mem = getMemory(ws);
    const matchResult = findMatchingSelectionRule(ws, mem);
    if (matchResult) {
      processed.add(wsLower);
      results.push({
        name: ws,
        isSelectionGroupMatch: true,
        matchedRule: matchResult.rule,
        matchedGroupIndex: matchResult.groupIndex !== undefined ? matchResult.groupIndex : -1,
        isManual: false
      });
    } else {
      const hasDefinedRules = Array.isArray(mem?.mappedTags?.tagGroups) && mem.mappedTags.tagGroups.length > 0;
      if (!hasDefinedRules) {
        processed.add(wsLower);
        results.push({
          name: ws,
          isSelectionGroupMatch: false,
          matchedRule: null,
          matchedGroupIndex: -1,
          isManual: true
        });
      }
    }
  }

  return results;
}

// Detect all workstreams associated with this note (names array)
function detectWorkstreamsForNote(note: OverlayNoteRecord | null | undefined = currentNote, liveTags: { group_tags?: string[]; major_topic_tags?: string[]; topic_tags?: string[]; extra_tags?: string[] } | null = null): string[] {
  const details = detectWorkstreamDetailsForNote(note, liveTags);
  return details.map(d => d.name);
}

// Populate workstream chip selector in info pane
function populateWorkstreamEditor(note: OverlayNoteRecord | null | undefined = currentNote): void {
  const container = getWorkstreamChipSelectorElement();
  if (!container) return;

  const workstreamDetails: Array<{ name: string; isSelectionGroupMatch: boolean; matchedRule?: OverlayTagSelectionGroup | null; isManual: boolean }> =
    (typeof detectWorkstreamDetailsForNote === 'function')
      ? detectWorkstreamDetailsForNote(note)
      : (typeof detectWorkstreamsForNote === 'function' ? detectWorkstreamsForNote(note).map(n => ({ name: n, isSelectionGroupMatch: false, isManual: true })) : []);

  const activeWorkstreamNames = workstreamDetails.map(d => d.name);
  if (note) {
    changeNote(note, { workstreams: activeWorkstreamNames, workstream: activeWorkstreamNames.join(', ') });
  }

  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.syncWorkstreamEditor === 'function') {
    const chips: NoteWorkstreamChipItem[] = workstreamDetails.map((wsDetail) => {
      const ws = wsDetail.name;
      const isAuto = !!wsDetail.isSelectionGroupMatch;
      let tooltip = '';
      if (isAuto && wsDetail.matchedRule) {
        const ruleSummary = typeof formatSelectionGroupForTooltip === 'function'
          ? formatSelectionGroupForTooltip(wsDetail.matchedRule)
          : (typeof formatTagGroupSummary === 'function' ? formatTagGroupSummary(wsDetail.matchedRule) : '');
        const template = (typeof t === 'function' && t('editor.workstreamMatchedSelectionGroup'))
          || 'Matched by selection group: {group} (change tags to modify)';
        tooltip = template.replace('{group}', ruleSummary || ws);
      } else if (isAuto) {
        tooltip = (typeof t === 'function' && t('editor.workstreamDetectedTooltip'))
          || 'Workstream hit by tag selection';
      } else {
        tooltip = (typeof t === 'function' && t('editor.workstreamManualTooltip'))
          || 'Manually assigned workstream (click ✕ to remove)';
      }
      return { name: ws, isAuto, tooltip };
    });

    const allWorkstreams = (typeof getKnownWorkstreamsList === 'function' ? getKnownWorkstreamsList() : []);
    overlaysBridge.syncWorkstreamEditor({
      chips,
      allWorkstreams,
      onRemoveWorkstream: (ws: string) => removeWorkstreamFromNote(ws),
      onAssignWorkstream: (ws: string) => assignNoteToWorkstream(ws),
      onClearAll: () => assignNoteToWorkstream(''),
      onCreateWorkstream: () => {
        if (typeof openCreateWorkstreamModal === 'function') openCreateWorkstreamModal();
      },
      onAutoMatchedBlockedToast: () => {
        if (typeof toast === 'function') {
          toast(t('editor.workstreamAutoMatchedCannotRemoveToast') || 'This workstream is matched by note tags. Change the note tags to remove it.');
        }
      },
    });
  }
}
window.populateWorkstreamEditor = populateWorkstreamEditor;

// Remove workstream from note
async function removeWorkstreamFromNote(wsName: string): Promise<void> {
  if (!currentNote) return;
  const cleanTarget = String(wsName || '').trim().toLowerCase();
  const currentList = (typeof getNoteWorkstreams === 'function')
    ? getNoteWorkstreams(currentNote)
    : (currentNote.workstreams || (currentNote.workstream ? currentNote.workstream.split(',').map(s => s.trim()).filter(Boolean) : []));

  const updated = currentList.filter(w => w.toLowerCase() !== cleanTarget);
  changeNote(currentNote, { workstreams: updated, workstream: updated.join(', ') });

  const excluded = Array.isArray(currentNote.excluded_workstreams) ? currentNote.excluded_workstreams : [];
  if (!excluded.some(w => w.toLowerCase() === cleanTarget)) {
    changeNote(currentNote, { excluded_workstreams: [...excluded, wsName] });
  }

  // If major tags contained this workstream name, also remove from editor-major
  const domMajors = (typeof readTagEditor === 'function' && getContainerElement('editor-major'))
    ? readTagEditor('editor-major')
    : [];
  const majors = domMajors.length ? domMajors : (currentNote.major_topic_tags || []);
  const newMajors = majors.filter(m => m.toLowerCase() !== cleanTarget);
  if (Array.isArray(currentNote.major_topic_tags)) {
    changeNote(currentNote, { major_topic_tags: currentNote.major_topic_tags.filter(m => m.toLowerCase() !== cleanTarget) });
  }
  if (typeof populateTagEditor === 'function' && getContainerElement('editor-major')) {
    populateTagEditor('editor-major', newMajors, 'major');
  }

  populateWorkstreamEditor(currentNote);
  _updateMetaTitlePreview();

  if (typeof scheduleAutoSave === 'function') {
    scheduleAutoSave();
  } else if (typeof scheduleAutosave === 'function') {
    scheduleAutosave();
  } else if (typeof saveCurrentNote === 'function') {
    saveCurrentNote();
  }
}
window.removeWorkstreamFromNote = removeWorkstreamFromNote;

// Assign note to workstream directly and fill tags from favored selection group
async function assignNoteToWorkstream(wsName: string): Promise<void> {
  if (!currentNote) return;

  if (!wsName) {
    changeNote(currentNote, { workstream: '', workstreams: [], excluded_workstreams: [] });
  } else {
    const names = (typeof getNoteWorkstreams === 'function')
      ? getNoteWorkstreams(currentNote)
      : (currentNote.workstreams || (currentNote.workstream ? currentNote.workstream.split(',').map(s => s.trim()).filter(Boolean) : []));
    const list = names.some(w => w.toLowerCase() === wsName.toLowerCase()) ? [...names] : [...names, wsName];
    changeNote(currentNote, { workstreams: list, workstream: list.join(', ') });

    if (Array.isArray(currentNote.excluded_workstreams)) {
      changeNote(currentNote, { excluded_workstreams: currentNote.excluded_workstreams.filter(w => w.toLowerCase() !== wsName.toLowerCase()) });
    }

    let memory: OverlayWorkstreamMemory | null = null;
    if (typeof WorkstreamMemoryEngine !== 'undefined' && typeof WorkstreamMemoryEngine.getMajorTopicMemory === 'function') {
      try {
        memory = await WorkstreamMemoryEngine.getMajorTopicMemory(wsName);
      } catch (e) {
        console.warn('Failed to load workstream memory for note assignment', e);
      }
    }

    const favGroup = (typeof getMostUsedSelectionGroup === 'function')
      ? getMostUsedSelectionGroup(wsName, memory)
      : (memory?.mappedTags?.tagGroups?.[0] || {});

    const tgGroup = (favGroup.group && favGroup.group !== '*') ? favGroup.group : '';
    let tgMajor = (favGroup.major && favGroup.major !== '*') ? favGroup.major : '';
    const tgTopic = (favGroup.topic && favGroup.topic !== '*') ? favGroup.topic : '';

    if (!tgMajor) {
      tgMajor = wsName;
    }

    if (tgGroup && typeof populateTagEditor === 'function') {
      populateTagEditor('editor-group', [tgGroup], 'group');
      changeNote(currentNote, { group_tags: [tgGroup] });
    }
    if (tgMajor && typeof populateTagEditor === 'function') {
      populateTagEditor('editor-major', [tgMajor], 'major');
      changeNote(currentNote, { major_topic_tags: [tgMajor] });
    }
    if (tgTopic && typeof populateTagEditor === 'function') {
      populateTagEditor('editor-topic', [tgTopic], 'topic');
      changeNote(currentNote, { topic_tags: [tgTopic] });
    }
  }

  populateWorkstreamEditor(currentNote);
  _updateMetaTitlePreview();

  if (typeof scheduleAutoSave === 'function') {
    scheduleAutoSave();
  } else if (typeof scheduleAutosave === 'function') {
    scheduleAutosave();
  } else if (typeof saveCurrentNote === 'function') {
    saveCurrentNote();
  }
}
window.assignNoteToWorkstream = assignNoteToWorkstream;

// Show planner blocks linked to this note inside the overlay (Main block on right of Date, Associated blocks below)
function _renderPlannerBlocksForNote(noteId?: string): void {
  const resolvedNoteId = noteId
    || ((currentNote?.path && typeof getMetaByPath === 'function') ? (getMetaByPath(currentNote.path)?.id || '') : '');
  if (typeof plannerLoadState !== 'undefined' && plannerLoadState === 'idle' && typeof loadPlanner === 'function' && typeof rootHandle !== 'undefined' && rootHandle) {
    loadPlanner().catch(() => {});
  }
  const plannerReady = typeof plannerLoadState !== 'undefined' ? (plannerLoadState !== 'loading' && plannerLoadState !== 'idle') : true;

  const linked = (plannerReady && resolvedNoteId && typeof getPlannerEventsForNote === 'function')
    ? getPlannerEventsForNote(resolvedNoteId)
    : [];

  // Separate main block (primary note) from associated blocks
  let mainBlock = null as OverlayPlannerEvent | null;
  const associatedEvents: OverlayPlannerEvent[] = [];

  linked.forEach(ev => {
    if (!ev) return;
    const isPrimary = String(ev.noteId || '').trim() === String(resolvedNoteId || '').trim();
    if (isPrimary && !mainBlock) {
      mainBlock = ev;
    } else if (isPrimary && ev.type !== 'prep' && mainBlock && mainBlock.type === 'prep') {
      mainBlock = ev;
    } else {
      associatedEvents.push(ev);
    }
  });

  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.syncPlannerBlocks === 'function') {
    const displayAssociated = plannerReady && typeof _buildPlannerBlockDisplayItems === 'function'
      ? _buildPlannerBlockDisplayItems(associatedEvents, currentNote?.date || '')
      : [];
    overlaysBridge.syncPlannerBlocks({
      ready: plannerReady,
      mainBlock: mainBlock
        ? {
            id: mainBlock.id,
            startTime: mainBlock.startTime || '',
            endTime: mainBlock.endTime || '',
            title: mainBlock.title || '',
            isSeries: !!mainBlock.recurrenceId,
          }
        : null,
      associatedBlocks: displayAssociated.map((item) => {
        const ev = item.primary;
        return {
          id: ev.id,
          type: ev.type || 'work',
          date: ev.date || '',
          startTime: ev.startTime || '',
          endTime: ev.endTime || '',
          isSeries: !!ev.recurrenceId || item.kind === 'series',
        };
      }),
      onOpenMainBlock: (id: string, isSeries?: boolean) => openMainBlockModal(id, isSeries),
      onEditBlock: (id: string) => {
        if (typeof editPlannerEvent === 'function') editPlannerEvent(id);
      },
      onJumpToPlanner: () => {
        if (typeof switchTab === 'function') switchTab('planner');
      },
      onUnlinkBlock: (id: string) => {
        if (typeof unlinkPlannerBlockFromNote === 'function') unlinkPlannerBlockFromNote(id);
      },
      onScheduleBlock: () => {
        if (typeof scheduleBlockForCurrentNote === 'function') scheduleBlockForCurrentNote();
      },
    });
    _updateMetaTitlePreview();
  }
}

async function unlinkPlannerBlockFromNote(eventId: string): Promise<void> {
  if (typeof plannerEvents === 'undefined') return;
  const evObj = plannerEvents.find(ev => ev.id === eventId);
  if (evObj) {
    const currentNoteId = currentNote?.id || '';
    if (!currentNoteId || String(evObj.noteId || '').trim() === String(currentNoteId).trim()) {
      changePlannerEvent(evObj, { noteId: '' });
    }
    if (Array.isArray(evObj.linkedNoteIds) && currentNoteId) {
      changePlannerEvent(evObj, { linkedNoteIds: evObj.linkedNoteIds.filter(id => String(id || '').trim() !== String(currentNoteId).trim()) });
    }
    if (evObj.type === 'call' || evObj.type === 'sync') {
      plannerEvents.forEach(pe => {
        if (pe.type === 'prep' && pe.prepForEventId === evObj.id) {
          if (!currentNoteId || String(pe.noteId || '').trim() === String(currentNoteId).trim()) {
            changePlannerEvent(pe, { noteId: '' });
          }
          if (Array.isArray(pe.linkedNoteIds) && currentNoteId) {
            changePlannerEvent(pe, { linkedNoteIds: pe.linkedNoteIds.filter(id => String(id || '').trim() !== String(currentNoteId).trim()) });
          }
        }
      });
    }
    if (typeof savePlanner === 'function') await savePlanner();
    if (currentNote) {
      _renderPlannerBlocksForNote(currentNote.id);
    }
    if (typeof renderPlanner === 'function') renderPlanner();
    if (typeof renderBoard === 'function') renderBoard();
    toast(t('editor.blockUnlinked'));
  }
}

async function scheduleBlockForCurrentNote(): Promise<void> {
  if (!currentNote) return;
  const noteId = currentNote.id;
  const noteTitle = currentNote.title;
  // Open planner modal directly
  if (typeof openPlanEventModal === 'function') {
    openPlanEventModal({
      noteId: noteId,
      title: noteTitle
    });
  }
}

function setOverlayViewMode(isView: boolean): void {
  // The rich text areas stay DOM-driven (out of step 3.4); NoteEditorOverlay, NoteEditorHeader and
  // NoteEditorToolbar render the rest from isViewMode.
  const textarea = getMainEditorElement();
  const summaryArea = getSummaryEditorElement();
  if (textarea) textarea.contentEditable = isView ? 'false' : 'true';
  if (summaryArea) summaryArea.contentEditable = isView ? 'false' : 'true';
  setNoteEditorUI('isViewMode', !!isView);
  if (typeof renderLatexInElement === 'function') {
    if (textarea) renderLatexInElement(textarea);
    if (summaryArea) renderLatexInElement(summaryArea);
  }

  setNoteEditorUI('isDeleteVisible', !!currentNote?.path);
  setNoteEditorUI('isNewWindowVisible', !!(currentNote?.id && !_isFocusedMode));
  if (typeof updateLLMToolbarVisibility === 'function') updateLLMToolbarVisibility();

  // Apply metadata collapse/view state
  _applyMetadataCollapseState();
}

function enterOverlayEditMode(): void {
  setOverlayViewMode(false);
  metadataCollapsed = false;
  _applyMetadataCollapseState();
  _flushNoteEditorUI();

  const titleInput = getTitleInputElement();
  const textarea = getMainEditorElement();

  const hasNoTitle = !currentNote || !currentNote.title || currentNote.title === t('common.untitledNote') || currentNote.title.trim() === '';
  if (hasNoTitle) {
    if (titleInput) titleInput.focus();
  } else {
    if (textarea) textarea.focus();
  }
}

async function openNoteOverlayInEditMode(path: string): Promise<void> {
  await openNoteOverlay(path);
  setOverlayViewMode(false);
}

// ═══ Todo Link Picker ═══
let _savedTodoRange: Range | null = null;
let _savedTodoText = '';

function showLinkTodoPicker(event?: Event): void {
  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && overlaysBridge.isTodoLinkPickerOpen?.()) {
    closeLinkTodoPicker();
    return; // second click toggles closed
  }

  const selection = window.getSelection();
  if (selection && selection.rangeCount > 0) {
    _savedTodoRange = selection.getRangeAt(0).cloneRange();
    _savedTodoText = _savedTodoRange.toString().trim();
  } else {
    _savedTodoRange = null;
    _savedTodoText = '';
  }

  const evtTarget = event ? ((event.currentTarget as HTMLElement | null) || (event.target as HTMLElement | null)) : null;
  const btn = evtTarget || getTodoLinkButtonElement() || document.body;
  const rect = (btn && typeof btn.getBoundingClientRect === 'function')
    ? btn.getBoundingClientRect()
    : { bottom: 60, left: 100 };

  if (overlaysBridge && typeof overlaysBridge.openTodoLinkPicker === 'function') {
    const mappedTodos: Array<TodoLinkPickerItem & { rawTodo?: OverlayTodoRecord }> = (todosManifest || []).map((todo) => {
      const priority = getTodoEffectivePriority(todo);
      const isWip = isTodoWip(todo);
      const quadrant = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(todo) : priority;
      return {
        id: todo.id,
        title: todo.title || '',
        priority: todo.priority || priority || 'Medium',
        quadrant: quadrant || priority || 'Medium',
        isWip,
        isDone: todo.priority === 'Done',
        rawTodo: todo,
      };
    });
    overlaysBridge.openTodoLinkPicker({
      top: (rect.bottom || 60) + 4,
      left: rect.left || 100,
      todos: mappedTodos,
      onSelectTodo: (rawTodo: TodoLinkPickerItem['rawTodo']) => insertLinkedTodo(rawTodo as OverlayTodoRecord),
      onClose: () => closeLinkTodoPicker(),
    });
  }
}

function closeLinkTodoPicker(): void {
  const overlaysBridge = noteEditorOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.closeTodoLinkPicker === 'function') {
    overlaysBridge.closeTodoLinkPicker();
  }
}

async function insertLinkedTodo(todo: OverlayTodoRecord): Promise<void> {
  const ta = getMainEditorElement();
  if (!ta) return;
  ta.focus();
  const priority = getTodoEffectivePriority(todo);
  const status = todo.status || '';
  const isRich = ta.contentEditable === 'true';

  if (isRich) {
    let range = _savedTodoRange;
    const selection = window.getSelection();
    if (!range && selection && selection.rangeCount > 0) {
      const activeRange = selection.getRangeAt(0);
      if (ta.contains(activeRange.commonAncestorContainer)) {
        range = activeRange;
      }
    }
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(ta);
      range.collapse(false);
    }
    if (range) {
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }

      const span = document.createElement('span');
      span.className = 'note-todo';
      span.dataset.todoId = todo.id;
      span.dataset.todoPriority = priority;
      if (status) span.dataset.todoStatus = status;
      span.setAttribute('contenteditable', 'false');

      const textSpan = document.createElement('span');
      textSpan.className = 'note-todo-text';
      textSpan.setAttribute('contenteditable', 'true');
      textSpan.textContent = _savedTodoText || todo.title || t('llm.todo');

      span.appendChild(textSpan);

      range.deleteContents();
      range.insertNode(span);
      
      _savedTodoRange = null;
      _savedTodoText = '';
      
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  } else {
    const todoSyntax = `{todo:${priority}:${todo.id}${status ? `:${status}` : ''}|${_savedTodoText || todo.title || 'Todo'}}`;
    insertAtCursor(ta, todoSyntax);
    _savedTodoRange = null;
    _savedTodoText = '';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Ensure the matching TODO tag is in extra_tags
  const desiredTag = todoTagText(status === 'WIP' ? 'WIP' : priority);
  if (desiredTag) {
    const el = getContainerElement('editor-extra');
    if (el && !readTagEditor('editor-extra').includes(desiredTag)) {
      const css = 'extra-tag ' + (status === 'WIP' ? 'todo-wip' : priority === 'High' ? 'todo-high' : priority === 'Medium' ? 'todo-med' : 'todo-low');
      addTagPill(el, desiredTag, 'extra', css);
      updateTodoButtonsState();
    }
  }

  if (currentNote?.id && todo && !todo.noteId) {
    changeTodo(todo, { noteId: currentNote.id });
    if (typeof saveTodosManifest === 'function') {
      try { await saveTodosManifest(); } catch (e) {}
    }
  }

  if (typeof renderInspectorPanel === 'function') {
    renderInspectorPanel().catch(() => {});
  }

  if (currentNote?.id && typeof syncPlannerAssociationsFromNote === 'function') {
    try {
      await syncPlannerAssociationsFromNote(currentNote.id, { addedTodoId: todo.id });
      if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote.id);
    } catch (e) {
      console.warn('Could not sync planner todo association from note link', e);
    }
  }
}

async function openNoteInNewWindow(): Promise<void> {
  if (!currentNote) return;

  const wasEditing = !isNoteEditorViewMode();
  if (wasEditing || !currentNote.path) {
    const saveOk = await autoSaveNote({ silent: true, isFinal: true });
    if (!saveOk) {
      toast(t('common.saveFailed', { message: t('editor.saveBeforeWindow') }), true);
      return;
    }
    // Auto-create any missing todos that were embedded as markers in the note
    try { await createMissingTodosForCurrentNote(); } catch (e) { console.warn('Auto-create todos failed', e); }
  }

  const noteIdToOpen = currentNote.id;
  const notePathToOpen = currentNote.path;

  const bridge = appBridge();
  if (bridge?.noteWindow?.open && (noteIdToOpen || notePathToOpen)) {
    bridge.noteWindow.open(noteIdToOpen, notePathToOpen || '');
  }
  overlayStack = []; // Clear overlay stack so popping out closes cleanly in main window without restoring older stack notes
  if (typeof closeNoteOverlay === 'function') {
    await closeNoteOverlay({ skipSave: true, forceCloseAll: true });
  }
}

/** Shows a saved version of the open note in the editor: text, summary, title, date and tags. */
async function showNoteHTMLInEditor(html: string): Promise<void> {
  const parsed = parseNoteHTML(html);
  setCurrentNote({ ...currentNote, originalHTML: html, ...parsed });
  if (!currentNote) return; // it was set just above
  setNoteEditorUI('title', currentNote.title || '');
  setNoteEditorUI('date', currentNote.date || '');
  const summaryEl = getSummaryEditorElement();
  if (summaryEl) {
    summaryEl.innerHTML = await resolveNoteImages(currentNote.summary || '<p><br></p>');
    if (typeof renderLatexInElement === 'function') renderLatexInElement(summaryEl);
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
  if (typeof populateTagEditor === 'function') {
    populateTagEditor('editor-group', currentNote.group_tags, 'group');
    populateTagEditor('editor-major', currentNote.major_topic_tags, 'major');
    populateTagEditor('editor-topic', currentNote.topic_tags, 'topic');
    populateTagEditor('editor-extra', currentNote.extra_tags, 'extra');
  }
  if (typeof populateWorkstreamEditor === 'function') populateWorkstreamEditor(currentNote);
  _updateMetaTitlePreview();
  syncPreview();
  updateNoteWindowTitle(currentNote);
  if (typeof renderInspectorPanel === 'function') renderInspectorPanel().catch(() => {});
  if (typeof syncImageStrip === 'function') syncImageStrip();
  if (typeof _renderPlannerBlocksForNote === 'function' && currentNote?.id) {
    _renderPlannerBlocksForNote(currentNote.id);
  }
}

async function reloadNoteFromDisk(): Promise<void> {
  if (!currentNote?.path) return;
  try {
    const html = await StorageAPI.readNoteContent(currentNote.path);
    await showNoteHTMLInEditor(html);
    dismissReloadBanner();
    toast(t('common.noteReloaded'));
  } catch(e: unknown) { toast(t('common.reloadFailed', { message: (e as { message?: string })?.message || String(e) }), true); }
}

function dismissReloadBanner(): void {
  setNoteEditorUI('isReloadBannerVisible', false);
}

let _noteCloseInProgress = false;

function showNoteCloseProgressDialog(message?: string): OverlayCloseProgressController {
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

async function closeNoteOverlay(forceCloseAll: boolean | { skipSave?: boolean; forceCloseAll?: boolean } = false): Promise<void> {
  if (_noteCloseInProgress) return;
  _noteCloseInProgress = true;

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
    if (shouldForceCloseAll) overlayStack = [];
    closeNestedNoteOverlay();
    hideTableToolbar();
    hideResizeToolbar();
    clearAutoSave();
    showDecisionPicker = false;
    decisionPickerQuery = '';
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('click', _dismissDecisionPicker);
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

    if (overlayStack.length > 0) {
      const prevPath = overlayStack.pop();
      await openNoteOverlay(prevPath, null, null, true);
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
      document.title = (typeof t === 'function' ? t('app.name') : 'Secretary');
      const closed = _tryCloseCurrentWindow();
      if (!closed || !appBridge()?.isElectron) {
        _isFocusedMode = false;
        document.body.classList.remove('focused-note-mode');
        document.body.style.overflow = '';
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
    _noteCloseInProgress = false;
  }
  if (typeof window !== 'undefined' && window._restoreRecoveredNotesModalOnClose) {
    window._restoreRecoveredNotesModalOnClose = false;
    if (getRecoveredNotesModalElement()) openAppModal('recovered-notes-modal');
  }
  if (window.syncFloatingChatContext) window.syncFloatingChatContext();
}

function _noteArraysEqual(a: unknown, b: unknown): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function hasUnsavedNoteOverlayChanges(): boolean {
  if (_isNoteLoading || !currentNote || (typeof _isDeleting !== 'undefined' && _isDeleting)) return false;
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

async function requestCloseNoteOverlay(options: { forceCloseAll?: boolean } = {}): Promise<void> {
  if (_noteCloseInProgress) return;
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

function getSelectionTagNode(tagName: string): Element | null {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  return parent && typeof parent.closest === 'function' ? parent.closest(tagName) : null;
}

function isSelectionInTag(tagName: string): boolean {
  return !!getSelectionTagNode(tagName);
}

function cleanHeaderFormatting(tagName: string): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  
  const block = parent?.closest?.(tagName);
  if (block) {
    block.removeAttribute('style');
    const children = block.querySelectorAll<HTMLElement>('[style], font');
    children.forEach(child => {
      if (child.tagName.toLowerCase() === 'font') {
        child.removeAttribute('size');
        child.removeAttribute('face');
        child.removeAttribute('color');
        if (child.attributes.length === 0) {
          _unwrapNodePreserveChildren(child);
        }
      } else {
        child.style.fontSize = '';
        child.style.fontWeight = '';
        if (!child.getAttribute('style')) {
          child.removeAttribute('style');
        }
        if (child.tagName.toLowerCase() === 'span' && child.attributes.length === 0) {
          _unwrapNodePreserveChildren(child);
        }
      }
    });
  }
}

function _unwrapNodePreserveChildren(node: Node | null | undefined): void {
  if (!node || !node.parentNode) return;
  const parent = node.parentNode;
  while (node.firstChild) {
    parent.insertBefore(node.firstChild, node);
  }
  parent.removeChild(node);
}

function _getEditorSelectionRange(editorEl: HTMLElement | null): Range | null {
  const selection = window.getSelection();
  if (!editorEl || !selection || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const anchorNode = selection.anchorNode;
  const focusNode = selection.focusNode;
  if (!anchorNode || !focusNode) return null;
  if (!editorEl.contains(anchorNode) || !editorEl.contains(focusNode)) return null;
  return range;
}

function _isRangeWithText(range: Range | null | undefined): boolean {
  return !!range && !range.collapsed && (range.toString() || '').trim().length > 0;
}

function _isRangeInsideEditor(editorEl: HTMLElement | null, range: Range | null | undefined): boolean {
  if (!editorEl || !range) return false;
  const startNode = range.startContainer;
  const endNode = range.endContainer;
  return !!(startNode && endNode && editorEl.contains(startNode) && editorEl.contains(endNode));
}

function _isNodeWithinSelector(node: Node | null, root: HTMLElement | null, selector: string): boolean {
  if (!node || !root) return false;
  const parent = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
  const closest = parent && typeof parent.closest === 'function' ? parent.closest(selector) : null;
  return !!(closest && root.contains(closest));
}

function _getClosestTag(node: Node | null, root: HTMLElement | null, selector: string): Element | null {
  if (!node || !root) return null;
  const parent = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
  const found = parent && typeof parent.closest === 'function' ? parent.closest(selector) : null;
  return found && root.contains(found) ? found : null;
}

function _removeInlineTagFromSelection(editorEl: HTMLElement | null, selector: string, range: Range | null): void {
  if (!editorEl || !range) return;
  const scope = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
    ? (range.commonAncestorContainer as Element)
    : range.commonAncestorContainer.parentElement;
  if (!scope) return;

  const nodes: Element[] = [];
  if (scope.matches && scope.matches(selector) && editorEl.contains(scope)) {
    nodes.push(scope);
  }

  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Element;
    if (!editorEl.contains(node) || !node.matches || !node.matches(selector)) continue;
    try {
      if (range.intersectsNode(node)) nodes.push(node);
    } catch (_) {
      // Ignore detached/intersection errors and continue.
    }
  }

  const containerParent = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
    ? range.commonAncestorContainer.parentElement
    : (range.commonAncestorContainer as Element);
  const containerMatch = containerParent && containerParent.closest ? containerParent.closest(selector) : null;
  if (containerMatch && editorEl.contains(containerMatch)) {
    nodes.push(containerMatch);
  }

  [...new Set(nodes)].forEach(_unwrapNodePreserveChildren);
}

function _selectionHasInlineFormat(editorEl: HTMLElement | null, selector: string, range: Range | null): boolean {
  if (!editorEl || !range || !_isRangeInsideEditor(editorEl, range)) return false;

  const walkNode = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
    ? (range.commonAncestorContainer as Element)
    : range.commonAncestorContainer.parentElement;
  if (!walkNode) return false;

  if (walkNode.matches && walkNode.matches(selector) && editorEl.contains(walkNode)) {
    return true;
  }

  const walker = document.createTreeWalker(walkNode, NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Element;
    if (!editorEl.contains(node) || !node.matches || !node.matches(selector)) continue;
    try {
      if (range.intersectsNode(node)) return true;
    } catch (_) {
      // Ignore transient range errors.
    }
  }
  return false;
}

function _clearPendingInlineFormatting(cmd: string): void {
  if (cmd === 'bold' && document.queryCommandState('bold')) {
    document.execCommand('bold', false);
  } else if (cmd === 'italic' && document.queryCommandState('italic')) {
    document.execCommand('italic', false);
  } else if (cmd === 'underline' && document.queryCommandState('underline')) {
    document.execCommand('underline', false);
  } else if (cmd === 'strike' && document.queryCommandState('strikeThrough')) {
    document.execCommand('strikeThrough', false);
  }
}

function toggleInlineTagSelection(tagName: string): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  
  const existingTag = parent?.closest?.(tagName);
  if (existingTag && existingTag.parentNode) {
    const parentNode = existingTag.parentNode;
    const textNode = document.createTextNode(existingTag.textContent || '');
    parentNode.replaceChild(textNode, existingTag);
    
    selection.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(textNode);
    selection.addRange(newRange);
  } else {
    wrapSelectionInTag(tagName);
  }
}

/* ── Editor Zoom Levels & Controls ── */
const ZOOM_LEVELS = [0.5, 0.75, 0.9, 1.0, 1.1, 1.25, 1.5, 2.0];
let currentZoomIndex = 3; // 1.0 default

function initEditorZoom(): void {
  const savedZoom = localStorage.getItem('secretaryEditorZoom');
  if (savedZoom) {
    const parsed = parseFloat(savedZoom);
    const idx = ZOOM_LEVELS.indexOf(parsed);
    if (idx >= 0) {
      currentZoomIndex = idx;
    }
  }
  applyEditorZoom();
}

function applyEditorZoom(): void {
  const zoom = ZOOM_LEVELS[currentZoomIndex];
  
  // Set inline on documentElement, pane, textarea, and page wrapper to ensure inheritance
  const zoomStr = String(zoom);
  [
    document.documentElement,
    getLeftPaneElement(),
    getMainEditorElement(),
    getEditorPageElement()
  ].forEach(el => {
    if (typeof el?.style?.setProperty === 'function') {
      el.style.setProperty('--editor-zoom', zoomStr);
    }
  });

  setNoteEditorUI('zoomLabel', Math.round(zoom * 100) + '%');
}

function zoomEditor(direction: number): void {
  if (direction === 0) {
    currentZoomIndex = ZOOM_LEVELS.indexOf(1.0);
  } else {
    currentZoomIndex = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, currentZoomIndex + direction));
  }
  const zoom = ZOOM_LEVELS[currentZoomIndex];
  localStorage.setItem('secretaryEditorZoom', String(zoom));
  applyEditorZoom();
}

/* ── HTML Paste Sanitizer (Merge Formatting) ── */
function sanitizePastedHTML(htmlString: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');
  const container = doc.body;

  const allowedTags = new Set([
    'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'mark', 'code', 'a',
    'ul', 'ol', 'li', 'p', 'br', 'h1', 'h2', 'h3', 'blockquote',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'figure', 'figcaption', 'pre', 'input'
  ]);

  function cleanNode(node: Node): Node | null {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.cloneNode(true);
    }
    
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      const tagName = el.tagName.toLowerCase();
      
      if (allowedTags.has(tagName)) {
        const cleanEl = document.createElement(tagName);
        
        if (tagName === 'a') {
          const href = el.getAttribute('href');
          if (href) cleanEl.setAttribute('href', href);
          cleanEl.setAttribute('target', '_blank');
        } else if (tagName === 'img') {
          const src = el.getAttribute('src');
          const alt = el.getAttribute('alt');
          const width = el.getAttribute('width');
          const height = el.getAttribute('height');
          const dataAssetPath = el.getAttribute('data-asset-path');
          const style = el.getAttribute('style');
          const newId = 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
          cleanEl.setAttribute('data-id', newId);
          if (alt) cleanEl.setAttribute('alt', alt);
          if (width) cleanEl.setAttribute('width', width);
          if (height) cleanEl.setAttribute('height', height);
          if (dataAssetPath) cleanEl.setAttribute('data-asset-path', dataAssetPath);
          if (style) cleanEl.setAttribute('style', style);

          let resolvedSrc = src;
          if (src && !src.startsWith('data:') && !src.startsWith('http://') && !src.startsWith('https://')) {
            const cache = (typeof _assetDataUrlCache !== 'undefined' ? _assetDataUrlCache : null) || (typeof window !== 'undefined' && window._assetDataUrlCache ? window._assetDataUrlCache : null);
            if (cache) {
              const cached = (dataAssetPath ? cache.get(dataAssetPath) : undefined) || cache.get(src) || cache.get(src.replace(/^(\.\/|\.\.\/)+/, ''));
              if (cached) resolvedSrc = cached;
            }
          }
          if (resolvedSrc) cleanEl.setAttribute('src', resolvedSrc);
          cleanEl.setAttribute('title', (typeof t === 'function' ? t('editor.imageDblClickFullscreen') : null) || 'Double-click to view fullscreen');
        } else if (tagName === 'figure') {
          cleanEl.className = el.className || 'note-image-figure';
          const style = el.getAttribute('style');
          if (style) cleanEl.setAttribute('style', style);
        } else if (tagName === 'figcaption') {
          cleanEl.className = 'note-image-caption';
          cleanEl.setAttribute('contenteditable', 'true');
          const placeholder = el.getAttribute('data-placeholder') || (typeof t === 'function' ? t('editor.imageCaptionPlaceholder') : null) || 'Add image caption...';
          cleanEl.setAttribute('data-placeholder', placeholder);
        } else if (tagName === 'input') {
          const type = el.getAttribute('type');
          if (type === 'checkbox') {
            cleanEl.setAttribute('type', 'checkbox');
            if ((el as HTMLInputElement).checked || el.hasAttribute('checked')) {
              cleanEl.setAttribute('checked', 'checked');
            }
          }
        }
        
        if (el.classList.contains('note-todo') || el.classList.contains('note-todo-text')) {
          cleanEl.className = el.className;
          for (const attr of el.attributes) {
            if (attr.name.startsWith('data-todo-')) {
              cleanEl.setAttribute(attr.name, attr.value);
            }
          }
        } else if (el.classList.contains('note-decision-wrapper') || el.classList.contains('note-decision-text')) {
          cleanEl.className = el.className;
          for (const attr of el.attributes) {
            if (attr.name.startsWith('data-decision-')) {
              cleanEl.setAttribute(attr.name, attr.value);
            }
          }
        } else if (el.classList.contains('note-highlight')) {
          cleanEl.className = 'note-highlight';
        } else if (el.classList.contains('pill-mention')) {
          cleanEl.className = el.className;
          const label = el.getAttribute('data-colleague-label');
          const id = el.getAttribute('data-colleague-id');
          if (label) cleanEl.setAttribute('data-colleague-label', label);
          if (id) cleanEl.setAttribute('data-colleague-id', id);
        }

        for (let i = 0; i < el.childNodes.length; i++) {
          const cleanedChild = cleanNode(el.childNodes[i]);
          if (cleanedChild) cleanEl.appendChild(cleanedChild);
        }
        
        return cleanEl;
      } else {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < el.childNodes.length; i++) {
          const cleanedChild = cleanNode(el.childNodes[i]);
          if (cleanedChild) frag.appendChild(cleanedChild);
        }
        return frag;
      }
    }
    return null;
  }

  const fragment = document.createDocumentFragment();
  while (container.firstChild) {
    const cleaned = cleanNode(container.firstChild);
    if (cleaned) fragment.appendChild(cleaned);
    container.removeChild(container.firstChild);
  }
  
  const tempDiv = document.createElement('div');
  tempDiv.appendChild(fragment);
  const resultHTML = tempDiv.innerHTML;
  if (typeof sanitizeHtmlContent === 'function') {
    return sanitizeHtmlContent(resultHTML);
  }
  return resultHTML;
}

// Initialize zoom on load
initEditorZoom();

async function formatRichText(cmd: string): Promise<void> {
  const ta = _lastFocusedEditor || getMainEditorElement();
  if (!ta) return;
  return formatRichTextInEditor(ta, cmd);
}

function wrapSelectionInTag(tagName: string): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const selectedText = range.toString();

  const el = document.createElement(tagName);
  if (selectedText) {
    const fragment = range.extractContents();
    el.appendChild(fragment);
    if (el.querySelector('ul, ol, li')) {
      el.classList.add('highlight-block');
    }
    range.insertNode(el);
    selection.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(el);
    selection.addRange(newRange);
  } else {
    el.innerHTML = '&#8203;';
    range.deleteContents();
    range.insertNode(el);
    selection.removeAllRanges();
    const newRange = document.createRange();
    if (el.firstChild) newRange.setStart(el.firstChild, 1);
    newRange.collapse(true);
    selection.addRange(newRange);
  }
}

function wrapSelectionInCodeBlock(): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const selectedText = range.toString();

  const pre = document.createElement('pre');
  const code = document.createElement('code');
  code.textContent = selectedText || `// ${t('editor.code')}`;
  pre.appendChild(code);
  
  range.deleteContents();
  range.insertNode(pre);
}

function insertTableRichText(): void {
  const html = '<table style="border-collapse: collapse; width: 100%; border: 1px solid var(--card-border); margin: 10px 0;">' +
    '<thead><tr style="background: var(--card-bg-alt);">' +
      '<th style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableHeader', { n: 1 })) + '</th>' +
      '<th style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableHeader', { n: 2 })) + '</th>' +
    '</tr></thead>' +
    '<tbody><tr>' +
      '<td style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableCell', { n: 1 })) + '</td>' +
      '<td style="border: 1px solid var(--card-border); padding: 8px;">' + escH(t('editor.tableCell', { n: 2 })) + '</td>' +
    '</tr></tbody>' +
  '</table><p><br></p>';
  document.execCommand('insertHTML', false, html);
}

// ═══ LaTeX Math Formula Editor Popover ═══
let _activeMathPopover: HTMLElement | null = null;
let _mathSavedRange: Range | null = null;
let _mathTargetEditor: HTMLElement | null = null;
let _editingMathNode: Element | null = null;

function openMathFormulaEditor(targetNode: Element | null = null, editorEl: HTMLElement | null = null): void {
  const targetEditor = editorEl || _lastFocusedEditor || getMainEditorElement();
  if (!targetEditor) return;
  _mathTargetEditor = targetEditor;
  _editingMathNode = targetNode && (targetNode.classList.contains('note-math') || targetNode.classList.contains('note-math-block')) ? targetNode : null;

  if (!_editingMathNode) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      _mathSavedRange = sel.getRangeAt(0).cloneRange();
    } else {
      _mathSavedRange = null;
    }
  }

  // Remove existing popover if any
  if (_activeMathPopover) {
    _activeMathPopover.remove();
    _activeMathPopover = null;
  }

  let initialLatex = '';
  let isBlock = false;
  if (_editingMathNode) {
    initialLatex = _editingMathNode.getAttribute('data-latex') || (_editingMathNode.textContent || '').replace(/^\$\$?|\$\$?$/g, '').trim();
    isBlock = _editingMathNode.classList.contains('note-math-block') || _editingMathNode.getAttribute('data-math-mode') === 'block';
  } else if (_mathSavedRange && !_mathSavedRange.collapsed) {
    initialLatex = _mathSavedRange.toString().trim();
  }

  const popover = document.createElement('div');
  popover.className = 'math-editor-popover';
  popover.id = 'math-formula-editor-popover';

  const modalTitle = typeof t === 'function' ? (t('editor.mathModalTitle') || 'LaTeX Formula') : 'LaTeX Formula';
  const typeInlineLabel = typeof t === 'function' ? (t('editor.mathTypeInline') || 'Inline ($...$)') : 'Inline ($...$)';
  const typeBlockLabel = typeof t === 'function' ? (t('editor.mathTypeBlock') || 'Display Block ($$...$$)') : 'Display Block ($$...$$)';
  const placeholderText = typeof t === 'function' ? (t('editor.mathPlaceholder') || 'e.g. \\frac{a}{b}, x^2 + y^2 = z^2') : 'e.g. \\frac{a}{b}, x^2 + y^2 = z^2';
  const insertLabel = _editingMathNode ? (typeof t === 'function' ? (t('editor.mathUpdate') || 'Update') : 'Update') : (typeof t === 'function' ? (t('editor.mathInsert') || 'Insert') : 'Insert');
  const cancelLabel = typeof t === 'function' ? (t('common.cancel') || 'Cancel') : 'Cancel';
  const previewLabel = typeof t === 'function' ? (t('editor.mathPreview') || 'Preview') : 'Preview';

  popover.innerHTML = `
    <div class="math-editor-header">
      <div style="display:flex;align-items:center;gap:6px;">
        <span style="font-family:'Times New Roman',serif;font-style:italic;font-weight:700;font-size:14px;color:var(--accent);">fx</span>
        <span>${escH(modalTitle)}</span>
      </div>
      <button type="button" class="btn btn-sm btn-ghost math-close-btn" style="padding:2px 6px;line-height:1;" title="${escA(cancelLabel)}">✕</button>
    </div>
    <div class="math-editor-types">
      <button type="button" class="math-type-btn ${!isBlock ? 'active' : ''}" data-mode="inline" title="${escA(t('editor.mathTypeInlineTooltip'))}">${escH(typeInlineLabel)}</button>
      <button type="button" class="math-type-btn ${isBlock ? 'active' : ''}" data-mode="block" title="${escA(t('editor.mathTypeBlockTooltip'))}">${escH(typeBlockLabel)}</button>
    </div>
    <div class="math-quick-symbols">
      <button type="button" class="math-sym-btn" data-insert="\\frac{a}{b}" title="${escA(t('editor.mathFraction'))}">\\frac{a}{b}</button>
      <button type="button" class="math-sym-btn" data-insert="\\sqrt{x}" title="${escA(t('editor.mathSquareRoot'))}">\\sqrt{x}</button>
      <button type="button" class="math-sym-btn" data-insert="x^{2}" title="${escA(t('editor.mathSuperscript'))}">x^{2}</button>
      <button type="button" class="math-sym-btn" data-insert="x_{i}" title="${escA(t('editor.mathSubscript'))}">x_{i}</button>
      <button type="button" class="math-sym-btn" data-insert="\\sum_{i=1}^{n} " title="${escA(t('editor.mathSum'))}">\\sum</button>
      <button type="button" class="math-sym-btn" data-insert="\\int_{a}^{b} " title="${escA(t('editor.mathIntegral'))}">\\int</button>
      <button type="button" class="math-sym-btn" data-insert="\\pm " title="${escA(t('editor.mathPlusMinus'))}">\\pm</button>
      <button type="button" class="math-sym-btn" data-insert="\\alpha " title="Alpha">\\alpha</button>
      <button type="button" class="math-sym-btn" data-insert="\\beta " title="Beta">\\beta</button>
      <button type="button" class="math-sym-btn" data-insert="\\theta " title="Theta">\\theta</button>
      <button type="button" class="math-sym-btn" data-insert="\\infty " title="${escA(t('editor.mathInfinity'))}">\\infty</button>
      <button type="button" class="math-sym-btn" data-insert="\\rightarrow " title="${escA(t('editor.mathRightArrow'))}">\\rightarrow</button>
    </div>
    <textarea id="math-editor-textarea" name="math-editor-textarea" class="math-editor-textarea" placeholder="${escA(placeholderText)}" rows="2" spellcheck="false" title="${escA(t('editor.mathInputLabel'))}">${escH(initialLatex)}</textarea>
    <div style="display:flex;flex-direction:column;gap:4px;">
      <div style="font-size:var(--font-size-caption);color:var(--text-muted);font-weight:600;">${escH(previewLabel)}</div>
      <div class="math-preview-box" id="math-preview-output"></div>
    </div>
    <div class="math-editor-actions">
      <button type="button" class="btn btn-sm btn-secondary math-btn-cancel">${escH(cancelLabel)}</button>
      <button type="button" class="btn btn-sm btn-primary math-btn-apply">${escH(insertLabel)}</button>
    </div>
  `;

  document.body.appendChild(popover);
  _activeMathPopover = popover;

  const textarea = popover.querySelector<HTMLTextAreaElement>('.math-editor-textarea');
  const previewBox = popover.querySelector<HTMLElement>('#math-preview-output');
  const typeBtns = popover.querySelectorAll<HTMLButtonElement>('.math-type-btn');
  let currentMode = isBlock ? 'block' : 'inline';
  if (!textarea || !previewBox) return;

  function updatePreview(): void {
    if (!textarea || !previewBox) return;
    const val = textarea.value.trim();
    if (!val) {
      previewBox.innerHTML = `<span style="color:var(--text-muted);font-size:var(--font-size-small);font-style:italic;">${escH(placeholderText)}</span>`;
      return;
    }
    const rendered = typeof renderLatexToString === 'function' ? renderLatexToString(val, currentMode === 'block') : escH(val);
    previewBox.innerHTML = (typeof sanitizeHTML === 'function' ? sanitizeHTML(rendered) : rendered) || `<span style="color:var(--danger,#ef4444);font-size:var(--font-size-small);">${escH(typeof t === 'function' ? t('editor.mathInvalid') || 'Syntax error' : 'Syntax error')}</span>`;
  }

  typeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      typeBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentMode = btn.getAttribute('data-mode') || 'inline';
      updatePreview();
    });
  });

  popover.querySelectorAll<HTMLElement>('.math-sym-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const snippet = btn.getAttribute('data-insert') || '';
      const start = textarea.selectionStart || 0;
      const end = textarea.selectionEnd || 0;
      const val = textarea.value;
      textarea.value = val.substring(0, start) + snippet + val.substring(end);
      textarea.focus();
      textarea.selectionStart = textarea.selectionEnd = start + snippet.length;
      updatePreview();
    });
  });

  textarea.addEventListener('input', updatePreview);
  textarea.addEventListener('keydown', (e: KeyboardEvent) => {
    if ((e.key === 'Enter' && (e.ctrlKey || e.metaKey)) || (e.key === 'Enter' && currentMode === 'inline' && !e.shiftKey)) {
      e.preventDefault();
      applyFormula();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeMathFormulaEditor();
    }
  });

  function closeMathFormulaEditor(): void {
    if (_activeMathPopover) {
      if (window.PopoverManager) window.PopoverManager.unregister('math-formula-editor');
      _activeMathPopover.remove();
      _activeMathPopover = null;
    }
  }

  function applyFormula(): void {
    if (!textarea || !_mathTargetEditor) return;
    const rawLatex = textarea.value.trim();
    if (!rawLatex) {
      if (_editingMathNode) {
        _editingMathNode.remove();
        _mathTargetEditor.dispatchEvent(new Event('input', { bubbles: true }));
      }
      closeMathFormulaEditor();
      return;
    }

    const isBlockMode = currentMode === 'block';
    const rawRendered = typeof renderLatexToString === 'function' ? renderLatexToString(rawLatex, isBlockMode) : escH(rawLatex);
    const rendered = (typeof sanitizeHTML === 'function') ? sanitizeHTML(rawRendered) : rawRendered;
    const safeLatex = typeof escA === 'function' ? escA(rawLatex) : rawLatex.replace(/"/g, '&quot;');

    if (_editingMathNode) {
      if (isBlockMode && _editingMathNode.tagName.toLowerCase() !== 'div') {
        const replacement = document.createElement('div');
        replacement.className = 'note-math-block';
        replacement.setAttribute('data-math-mode', 'block');
        replacement.setAttribute('data-latex', rawLatex);
        replacement.setAttribute('contenteditable', 'false');
        replacement.setAttribute('title', `LaTeX: ${safeLatex} (Block)`);
        replacement.innerHTML = rendered;
        _editingMathNode.parentNode?.replaceChild(replacement, _editingMathNode);
        _editingMathNode = replacement;
      } else if (!isBlockMode && _editingMathNode.tagName.toLowerCase() !== 'span') {
        const replacement = document.createElement('span');
        replacement.className = 'note-math';
        replacement.removeAttribute('data-math-mode');
        replacement.setAttribute('data-latex', rawLatex);
        replacement.setAttribute('contenteditable', 'false');
        replacement.setAttribute('title', `LaTeX: ${safeLatex} (Inline)`);
        replacement.innerHTML = rendered;
        _editingMathNode.parentNode?.replaceChild(replacement, _editingMathNode);
        _editingMathNode = replacement;
      } else {
        _editingMathNode.className = isBlockMode ? 'note-math-block' : 'note-math';
        if (isBlockMode) _editingMathNode.setAttribute('data-math-mode', 'block');
        else _editingMathNode.removeAttribute('data-math-mode');
        _editingMathNode.setAttribute('data-latex', rawLatex);
        _editingMathNode.setAttribute('contenteditable', 'false');
        _editingMathNode.setAttribute('title', `LaTeX: ${safeLatex} (${isBlockMode ? 'Block' : 'Inline'})`);
        _editingMathNode.innerHTML = rendered;
      }
    } else {
      _mathTargetEditor.focus();
      const node = document.createElement(isBlockMode ? 'div' : 'span');
      node.className = isBlockMode ? 'note-math-block' : 'note-math';
      if (isBlockMode) node.setAttribute('data-math-mode', 'block');
      node.setAttribute('data-latex', rawLatex);
      node.setAttribute('contenteditable', 'false');
      node.setAttribute('title', `LaTeX: ${safeLatex} (${isBlockMode ? 'Block' : 'Inline'})`);
      node.innerHTML = rendered;

      const sel = window.getSelection();
      if (_mathSavedRange && sel) {
        sel.removeAllRanges();
        sel.addRange(_mathSavedRange);
      }
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(node);
        range.setStartAfter(node);
        range.setEndAfter(node);
        sel.removeAllRanges();
        sel.addRange(range);
      } else {
        _mathTargetEditor.appendChild(node);
      }
    }

    _mathTargetEditor.dispatchEvent(new Event('input', { bubbles: true }));
    closeMathFormulaEditor();
  }

  popover.querySelector('.math-close-btn')?.addEventListener('click', closeMathFormulaEditor);
  popover.querySelector('.math-btn-cancel')?.addEventListener('click', closeMathFormulaEditor);
  popover.querySelector('.math-btn-apply')?.addEventListener('click', applyFormula);

  let targetRect: DOMRect | null = null;
  if (_editingMathNode) {
    targetRect = _editingMathNode.getBoundingClientRect();
  } else if (_mathSavedRange) {
    targetRect = _mathSavedRange.getBoundingClientRect();
  }

  if (targetRect && targetRect.width > 0 && targetRect.height > 0) {
    let top = targetRect.bottom + 8;
    let left = targetRect.left;
    const popoverWidth = 380;
    const popoverHeight = 280;
    if (left + popoverWidth > window.innerWidth - 16) {
      left = Math.max(16, window.innerWidth - popoverWidth - 16);
    }
    if (top + popoverHeight > window.innerHeight - 16) {
      top = Math.max(16, targetRect.top - popoverHeight - 10);
    }
    top = Math.max(16, Math.min(top, window.innerHeight - popoverHeight - 16));
    left = Math.max(16, Math.min(left, window.innerWidth - popoverWidth - 16));
    popover.style.top = top + 'px';
    popover.style.left = left + 'px';
  } else {
    popover.style.top = '50%';
    popover.style.left = '50%';
    popover.style.transform = 'translate(-50%, -50%)';
  }

  if (window.PopoverManager) {
    window.PopoverManager.register('math-formula-editor', popover, {
      onClose: () => {
        if (_activeMathPopover) {
          _activeMathPopover.remove();
          _activeMathPopover = null;
        }
      }
    });
  }

  updatePreview();
  setTimeout(() => textarea.focus(), 50);
}

function insertChecklistItemRichText(): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const selectedText = range.toString();
  const node = range.startContainer;
  const paragraph = (node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element))?.closest('p');

  const li = document.createElement('li');
  li.style.listStyleType = 'none';
  
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.style.marginRight = '6px';
  checkbox.style.verticalAlign = 'middle';
  
  const text = document.createTextNode(selectedText || ' Task');
  li.appendChild(checkbox);
  li.appendChild(text);

  const ul = document.createElement('ul');
  ul.style.listStyleType = 'none';
  ul.style.paddingLeft = '1.2rem';
  ul.appendChild(li);

  range.deleteContents();
  if (paragraph) {
    // A list cannot be inside a paragraph, so it goes between the text before and after the caret
    range.setEndAfter(paragraph);
    const rest = range.extractContents();
    paragraph.after(ul, rest);
    [paragraph, ul.nextElementSibling].forEach(p => {
      if (p?.tagName === 'P' && !p.textContent?.trim() && !p.querySelector('img, input')) p.remove();
    });
  } else {
    range.insertNode(ul);
  }

  // What is typed next replaces the sample text, but not the checkbox
  const newRange = document.createRange();
  newRange.setStart(text, selectedText ? text.length : 1);
  newRange.setEnd(text, text.length);
  selection.removeAllRanges();
  selection.addRange(newRange);
}

function isSelectionInChecklist(): boolean {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return false;
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  const li = parent?.closest?.('li');
  return !!(li && li.querySelector('input[type="checkbox"]'));
}

function removeChecklistItemRichText(): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor.nodeType === Node.TEXT_NODE ? ancestor.parentElement : (ancestor as Element | null);
  
  const li = parent?.closest?.('li');
  if (li) {
    const checkbox = li.querySelector('input[type="checkbox"]');
    if (checkbox) checkbox.remove();
    
    const p = document.createElement('p');
    while (li.firstChild) {
      p.appendChild(li.firstChild);
    }
    
    const ul = li.closest('ul');
    if (!p.textContent?.trim() && !p.querySelector('img')) p.innerHTML = '<br>';
    if (ul && ul.parentNode) {
      // The line takes the place it had: after the items above it and before those below it
      const rest = ul.cloneNode(false) as HTMLElement;
      while (li.nextSibling) rest.appendChild(li.nextSibling);
      ul.after(p);
      if (rest.querySelector('li')) p.after(rest);
      li.remove();
      if (!ul.querySelector('li')) {
        ul.remove();
      }
    } else if (li.parentNode) {
      li.parentNode.replaceChild(p, li);
    }
    
    const newRange = document.createRange();
    newRange.selectNodeContents(p);
    newRange.collapse(false);
    selection.removeAllRanges();
    selection.addRange(newRange);
    p.focus();
  }
}

// Track whether a mousedown started inside the overlay panel to prevent
// text-selection drags from accidentally closing the overlay.
let _overlayPanelMouseDown = false;
document.addEventListener('mousedown', (e: MouseEvent) => {
  const target = e.target as Node | null;
  const panel = getOverlayPanelElement();
  _overlayPanelMouseDown = !!(panel && target && panel.contains(target));
  
  // Prevent toolbar formatting buttons from stealing focus from contenteditable editor
  const btn = (target as Element | null)?.closest?.('.fmt-btn');
  if (btn) {
    e.preventDefault();
  }
}, true);

function overlayBackdropClick(e: Event): void {
  if (e.target === getNoteEditOverlayElement() && !_overlayPanelMouseDown) {
    requestCloseNoteOverlay({ forceCloseAll: true });
  }
  _overlayPanelMouseDown = false;
}

if (typeof window !== 'undefined') {
  overlayWin().overlayBackdropClick = overlayBackdropClick;
}

function syncPreview(): void {}

function closePreviewHighlightMenu(): void {}
function showPreviewHighlightContextMenu(): boolean { return false; }

// ═══ Note Editor Context Menu ═══
let _editorContextMenu: HTMLElement | null = null;

function closeEditorContextMenu(): void {
  if (_editorContextMenu) {
    _editorContextMenu.remove();
    _editorContextMenu = null;
  }
  document.removeEventListener('click', _dismissEditorContextMenu);
  document.removeEventListener('mousedown', _dismissEditorContextMenu);
  document.removeEventListener('keydown', _escEditorContextMenu);
}

function _dismissEditorContextMenu(e: MouseEvent): void {
  if (_editorContextMenu && !_editorContextMenu.contains(e.target as Node | null)) {
    closeEditorContextMenu();
  }
}

function _escEditorContextMenu(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    closeEditorContextMenu();
  }
}

// Custom editor context menu removed to allow native browser context menu (Copy/Paste/Cut).
// Formatting is available via the floating toolbar when text is selected.
function showEditorContextMenu(_event?: Event): void {
  closeEditorContextMenu();
}

if (typeof window !== 'undefined') {
  window.showEditorContextMenu = showEditorContextMenu;
  window.closeEditorContextMenu = closeEditorContextMenu;
}

// ═══ Floating Selection Format Toolbar & Rich Typing Shortcuts ═══
let _floatingFormatToolbar: HTMLElement | null = null;

function hideFloatingFormatToolbar(): void {
  if (_floatingFormatToolbar) {
    _floatingFormatToolbar.style.opacity = '0';
    _floatingFormatToolbar.style.pointerEvents = 'none';
    setTimeout(() => {
      if (_floatingFormatToolbar && _floatingFormatToolbar.style.opacity === '0') {
        _floatingFormatToolbar.remove();
        _floatingFormatToolbar = null;
      }
    }, 150);
  }
}

function updateFloatingFormatToolbarPosition(_targetEditor?: HTMLElement | null): void {
  if (!_floatingFormatToolbar) return;
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount || selection.isCollapsed) {
    hideFloatingFormatToolbar();
    return;
  }
  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    hideFloatingFormatToolbar();
    return;
  }

  const tbRect = _floatingFormatToolbar.getBoundingClientRect();
  let top = rect.top + window.scrollY - tbRect.height - 8;
  let left = rect.left + window.scrollX + (rect.width / 2) - (tbRect.width / 2);

  // If top is offscreen above viewport, position below selection
  if (top < window.scrollY + 8) {
    top = rect.bottom + window.scrollY + 8;
  }

  // Horizontal screen boundary safety
  if (left < 8) left = 8;
  if (left + tbRect.width > window.innerWidth - 8) {
    left = window.innerWidth - tbRect.width - 8;
  }

  _floatingFormatToolbar.style.top = `${top}px`;
  _floatingFormatToolbar.style.left = `${left}px`;
  _floatingFormatToolbar.style.opacity = '1';
  _floatingFormatToolbar.style.pointerEvents = 'auto';
}

function showFloatingFormatToolbarForSelection(targetEditor: HTMLElement | null): void {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount || selection.isCollapsed) {
    hideFloatingFormatToolbar();
    return;
  }

  const text = selection.toString().trim();
  if (!text) {
    hideFloatingFormatToolbar();
    return;
  }

  const range = selection.getRangeAt(0);
  if (!targetEditor || !targetEditor.contains(range.commonAncestorContainer)) {
    hideFloatingFormatToolbar();
    return;
  }

  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    hideFloatingFormatToolbar();
    return;
  }

  if (!_floatingFormatToolbar) {
    _floatingFormatToolbar = document.createElement('div');
    _floatingFormatToolbar.className = 'floating-format-toolbar';
    _floatingFormatToolbar.setAttribute('contenteditable', 'false');
    document.body.appendChild(_floatingFormatToolbar);
  }

  const makeBtn = (icon: string, labelKey: string, fallbackTitle: string, action: () => void): HTMLButtonElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'floating-fmt-btn';
    btn.innerHTML = icon;
    const titleText = (typeof t === 'function' ? t(labelKey) : '') || fallbackTitle;
    btn.title = titleText;
    btn.setAttribute('aria-label', titleText);
    btn.addEventListener('mousedown', (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      action();
      updateFloatingFormatToolbarPosition(targetEditor);
    });
    return btn;
  };

  const svgHighlight = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h3l6-6"/><path d="m22 6-4.6-4.6a1 1 0 0 0-1.4 0L5 12l7 7 10-10a1 1 0 0 0 0-1.4z"/></svg>`;
  const svgTodo = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`;
  const svgLink = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
  const svgChecklist = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`;
  const svgQuote = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/></svg>`;
  const svgClear = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><path d="M4 20h16"/></svg>`;

  _floatingFormatToolbar.innerHTML = '';
  _floatingFormatToolbar.appendChild(makeBtn('<b>B</b>', 'editor.boldTooltip', 'Bold', () => formatRichTextInEditor(targetEditor, 'bold')));
  _floatingFormatToolbar.appendChild(makeBtn('<i>I</i>', 'editor.italicTooltip', 'Italic', () => formatRichTextInEditor(targetEditor, 'italic')));
  _floatingFormatToolbar.appendChild(makeBtn('<u>U</u>', 'editor.underlineTooltip', 'Underline', () => formatRichTextInEditor(targetEditor, 'underline')));
  _floatingFormatToolbar.appendChild(makeBtn('<s>S</s>', 'editor.strikeTooltip', 'Strikethrough', () => formatRichTextInEditor(targetEditor, 'strike')));
  _floatingFormatToolbar.appendChild(makeBtn(svgHighlight, 'editor.highlightTextTooltip', 'Highlight', () => formatRichTextInEditor(targetEditor, 'mark')));
  _floatingFormatToolbar.appendChild(makeBtn('<span style="font-family:monospace;font-size:12px;font-weight:700;">`</span>', 'editor.codeTooltip', 'Code', () => formatRichTextInEditor(targetEditor, 'code')));
  _floatingFormatToolbar.appendChild(makeBtn(svgTodo, 'editor.addTodoBtn', 'Create Todo', () => toggleTodoPriority('Medium')));
  _floatingFormatToolbar.appendChild(makeBtn('<i>fx</i>', 'editor.mathTooltip', 'Formula', () => formatRichTextInEditor(targetEditor, 'math')));
  _floatingFormatToolbar.appendChild(makeBtn(svgLink, 'editor.linkTooltip', 'Link', () => formatRichTextInEditor(targetEditor, 'link')));

  const sep1 = document.createElement('span');
  sep1.className = 'floating-fmt-sep';
  _floatingFormatToolbar.appendChild(sep1);

  _floatingFormatToolbar.appendChild(makeBtn('H1', 'editor.h1Tooltip', 'Heading 1', () => formatRichTextInEditor(targetEditor, 'h1')));
  _floatingFormatToolbar.appendChild(makeBtn('H2', 'editor.h2Tooltip', 'Heading 2', () => formatRichTextInEditor(targetEditor, 'h2')));
  _floatingFormatToolbar.appendChild(makeBtn('H3', 'editor.h3Tooltip', 'Heading 3', () => formatRichTextInEditor(targetEditor, 'h3')));
  _floatingFormatToolbar.appendChild(makeBtn(svgChecklist, 'editor.checklistTooltip', 'Checklist', () => formatRichTextInEditor(targetEditor, 'checklist')));
  _floatingFormatToolbar.appendChild(makeBtn('•', 'editor.ulTooltip', 'Bullet List', () => formatRichTextInEditor(targetEditor, 'ul')));
  _floatingFormatToolbar.appendChild(makeBtn('1.', 'editor.olTooltip', 'Numbered List', () => formatRichTextInEditor(targetEditor, 'ol')));
  _floatingFormatToolbar.appendChild(makeBtn(svgQuote, 'editor.blockquoteTooltip', 'Quote', () => formatRichTextInEditor(targetEditor, 'blockquote')));

  const sep2 = document.createElement('span');
  sep2.className = 'floating-fmt-sep';
  _floatingFormatToolbar.appendChild(sep2);

  _floatingFormatToolbar.appendChild(makeBtn(svgClear, 'editor.clearFormattingTooltip', 'Clear Formatting', () => formatRichTextInEditor(targetEditor, 'clear')));

  updateFloatingFormatToolbarPosition(targetEditor);
}

document.addEventListener('mousedown', (e: MouseEvent) => {
  if (_floatingFormatToolbar && !_floatingFormatToolbar.contains(e.target as Node | null)) {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      hideFloatingFormatToolbar();
    }
  }
});

async function formatRichTextInEditor(editorEl: HTMLElement | null, cmd: string): Promise<void> {
  if (!editorEl) return;
  _lastFocusedEditor = editorEl;
  editorEl.focus();

  if (editorEl.id === 'edit-summary') {
    if (cmd === 'h3' || cmd === 'link' || cmd === 'table' || cmd === 'checklist') {
      if (typeof toast === 'function') {
        toast(typeof t === 'function' ? (t('summary.unauthorizedAction') || "Action non autorisée dans le résumé.") : "Action non autorisée dans le résumé.", true);
      }
      return;
    }
  }

  const range = _getEditorSelectionRange(editorEl);
  const hasSelectionText = _isRangeWithText(range);

  const inlineRemoveSelectorByCmd: Record<string, string> = {
    bold: 'strong, b',
    italic: 'em, i',
    underline: 'u',
    strike: 'strike, s, del',
    mark: 'mark',
    code: 'code'
  };

  if (cmd in inlineRemoveSelectorByCmd) {
    if (hasSelectionText) {
      const selector = inlineRemoveSelectorByCmd[cmd];
      const alreadyFormatted = _selectionHasInlineFormat(editorEl, selector, range);
      if (alreadyFormatted) {
        _removeInlineTagFromSelection(editorEl, selector, range);
      } else if (cmd === 'bold') {
        document.execCommand('bold', false);
      } else if (cmd === 'italic') {
        document.execCommand('italic', false);
      } else if (cmd === 'underline') {
        document.execCommand('underline', false);
      } else if (cmd === 'strike') {
        document.execCommand('strikeThrough', false);
      } else if (cmd === 'mark') {
        wrapSelectionInTag('mark');
      } else if (cmd === 'code') {
        wrapSelectionInTag('code');
      }
    } else if (cmd === 'bold') {
      document.execCommand('bold', false);
    } else if (cmd === 'italic') {
      document.execCommand('italic', false);
    } else if (cmd === 'underline') {
      document.execCommand('underline', false);
    } else if (cmd === 'strike') {
      document.execCommand('strikeThrough', false);
    } else if (cmd === 'mark') {
      const markNode = getSelectionTagNode('mark');
      if (markNode && markNode.parentNode) {
        let nextSibling = markNode.nextSibling;
        if (!nextSibling || nextSibling.nodeType !== Node.TEXT_NODE) {
          nextSibling = document.createTextNode('\u200B');
          markNode.parentNode.insertBefore(nextSibling, markNode.nextSibling);
        }
        const textSib = nextSibling as Text;
        const newRange = document.createRange();
        const targetOffset = (textSib.nodeValue && textSib.nodeValue.startsWith('\u200B')) ? 1 : 0;
        newRange.setStart(textSib, Math.min(targetOffset, textSib.length));
        newRange.collapse(true);
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(newRange);
        }
      } else {
        wrapSelectionInTag('mark');
      }
    } else if (cmd === 'code') {
      const codeNode = getSelectionTagNode('code');
      if (codeNode && codeNode.parentNode) {
        let nextSibling = codeNode.nextSibling;
        if (!nextSibling || nextSibling.nodeType !== Node.TEXT_NODE) {
          nextSibling = document.createTextNode('\u200B');
          codeNode.parentNode.insertBefore(nextSibling, codeNode.nextSibling);
        }
        const textSib = nextSibling as Text;
        const newRange = document.createRange();
        const targetOffset = (textSib.nodeValue && textSib.nodeValue.startsWith('\u200B')) ? 1 : 0;
        newRange.setStart(textSib, Math.min(targetOffset, textSib.length));
        newRange.collapse(true);
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(newRange);
        }
      } else {
        wrapSelectionInTag('code');
      }
    }

    editorEl.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
    return;
  }

  if (cmd === 'h1' || cmd === 'h1set') {
    if (isSelectionInTag('h1')) {
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand('formatBlock', false, '<h1>');
      cleanHeaderFormatting('h1');
    }
  } else if (cmd === 'h2' || cmd === 'h2set') {
    if (isSelectionInTag('h2')) {
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand('formatBlock', false, '<h2>');
      cleanHeaderFormatting('h2');
    }
  } else if (cmd === 'h3') {
    if (isSelectionInTag('h3')) {
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand('formatBlock', false, '<h3>');
      cleanHeaderFormatting('h3');
    }
  } else if (cmd === 'p' || cmd === 'body') {
    document.execCommand('formatBlock', false, '<p>');
  } else if (cmd === 'ul') {
    document.execCommand('insertUnorderedList', false);
  } else if (cmd === 'ol') {
    document.execCommand('insertOrderedList', false);
  } else if (cmd === 'blockquote') {
    if (isSelectionInTag('blockquote')) {
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand('formatBlock', false, '<blockquote>');
    }
  } else if (cmd === 'math') {
    if (typeof openMathFormulaEditor === 'function') openMathFormulaEditor(null, editorEl);
    return;
  } else if (cmd === 'link') {
    const selection = window.getSelection();
    let savedRange: Range | null = null;
    let selectedText = '';
    if (selection && selection.rangeCount > 0 && selection.anchorNode && editorEl.contains(selection.anchorNode)) {
      savedRange = selection.getRangeAt(0).cloneRange();
      selectedText = selection.toString();
    }
    const url = await showPromptDialog(typeof t === 'function' ? t('prompt.enterUrl') || 'Enter URL:' : 'Enter URL:', 'https://');
    if (url && url.trim()) {
      editorEl.focus();
      if (savedRange) {
        const sel = window.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(savedRange);
        }
      }
      let finalUrl = url.trim();
      if (/^www\./i.test(finalUrl)) finalUrl = 'https://' + finalUrl;
      const textToUse = selectedText || finalUrl;
      const anchorHtml = `<a href="${escA(finalUrl)}" target="_blank" rel="noopener noreferrer">${escH(textToUse)}</a>`;
      document.execCommand('insertHTML', false, anchorHtml);
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
    }
    return;
  } else if (cmd === 'hr') {
    document.execCommand('insertHorizontalRule', false);
  } else if (cmd === 'checklist') {
    if (typeof isSelectionInChecklist === 'function' && isSelectionInChecklist()) {
      if (typeof removeChecklistItemRichText === 'function') removeChecklistItemRichText();
    } else if (typeof insertChecklistItemRichText === 'function') {
      insertChecklistItemRichText();
    }
  } else if (cmd === 'codeblock') {
    if (typeof wrapSelectionInCodeBlock === 'function') wrapSelectionInCodeBlock();
  } else if (cmd === 'table') {
    if (typeof insertTableRichText === 'function') insertTableRichText();
  } else if (cmd === 'clear') {
    document.execCommand('removeFormat', false);
    document.execCommand('formatBlock', false, '<p>');

    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const clearRange = selection.getRangeAt(0);
      const marks = editorEl.querySelectorAll('mark, code');
      marks.forEach(m => {
        if (clearRange.intersectsNode ? clearRange.intersectsNode(m) : (selection.containsNode && selection.containsNode(m, true))) {
          const textNode = document.createTextNode(m.textContent || '');
          m.parentNode?.replaceChild(textNode, m);
        }
      });
    }
  }

  editorEl.dispatchEvent(new Event('input', { bubbles: true }));
  if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
}

function resolveLiFromBoundary(node: Node | null, offset: number): HTMLLIElement | null {
  if (!node) return null;
  const base = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element | null);
  if (!base) return null;

  if (base.closest) {
    const direct = base.closest('li');
    if (direct) return direct;
  }

  if (base.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test(base.tagName)) {
    const candidate = base.childNodes[offset] || base.childNodes[offset - 1] || null;
    if (candidate && candidate.nodeType === Node.ELEMENT_NODE) {
      const candEl = candidate as Element;
      if (candEl.tagName === 'LI') return candEl as HTMLLIElement;
      if (candEl.closest) {
        const li = candEl.closest('li');
        if (li) return li;
      }
    }
  }
  return null;
}

function collectSelectedListItems(selection: Selection | null, editorEl: HTMLElement): HTMLLIElement[] {
  const items: HTMLLIElement[] = [];
  if (!selection || !selection.rangeCount) return items;

  if (selection.isCollapsed) {
    const singleLi = resolveLiFromBoundary(selection.anchorNode, selection.anchorOffset)
      || resolveLiFromBoundary(selection.focusNode, selection.focusOffset);
    if (singleLi && editorEl.contains(singleLi)) {
      items.push(singleLi);
    }
    return items;
  }

  const range = selection.getRangeAt(0);
  const allLis = Array.from(editorEl.querySelectorAll<HTMLLIElement>('li'));
  for (const li of allLis) {
    try {
      if (range.intersectsNode(li)) items.push(li);
    } catch (_) {}
  }

  if (!items.length) return items;
  const itemSet = new Set(items);
  return items.filter(li => {
    const parentLi = li.parentElement ? li.parentElement.closest('li') : null;
    return !(parentLi && itemSet.has(parentLi));
  });
}

function getFirstTextNode(node: Node | null): Text | null {
  if (!node) return null;
  if (node.nodeType === Node.TEXT_NODE) return node as Text;
  for (const child of node.childNodes) {
    if (child.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test((child as Element).tagName)) continue;
    const found = getFirstTextNode(child);
    if (found) return found;
  }
  return null;
}

function getLastDeepNode(node: Node | null): Node | null {
  if (!node) return null;
  if (node.nodeType === Node.TEXT_NODE) return node;
  const nonListChildren = Array.from(node.childNodes).filter(c => !(c.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test((c as Element).tagName)));
  if (nonListChildren.length === 0) return node;
  const lastChild = nonListChildren[nonListChildren.length - 1];
  return getLastDeepNode(lastChild);
}

function restoreCaretInLi(li: HTMLElement | null, atStart = false): void {
  if (!li) return;
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  
  if (atStart) {
    const firstTextNode = getFirstTextNode(li);
    if (firstTextNode) {
      range.setStart(firstTextNode, 0);
    } else {
      range.selectNodeContents(li);
    }
    range.collapse(true);
  } else {
    const lastNode = getLastDeepNode(li);
    if (lastNode) {
      if (lastNode.nodeType === Node.TEXT_NODE) {
        range.setStart(lastNode, (lastNode as Text).length);
      } else {
        range.selectNodeContents(lastNode);
        range.collapse(false);
      }
    } else {
      range.selectNodeContents(li);
      range.collapse(false);
    }
  }
  sel.removeAllRanges();
  sel.addRange(range);
}

function getCaretOffsetInLi(li: HTMLElement): number | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !li.contains(sel.anchorNode)) return null;
  const range = sel.getRangeAt(0);

  if (range.startContainer === li) {
    if (range.startOffset === 0) return 0;
    let total = 0;
    for (let i = 0; i < range.startOffset && i < li.childNodes.length; i++) {
      const child = li.childNodes[i];
      if (child.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test((child as Element).tagName)) break;
      total += child.nodeType === Node.TEXT_NODE ? (child as Text).length : 1;
    }
    return Math.max(1, total);
  }
  
  let offset = 0;
  const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT, {
    acceptNode: (node: Node) => {
      let p = node.parentElement;
      while (p && p !== li) {
        if (/^(UL|OL)$/.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        p = p.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node === range.startContainer) {
      offset += Math.min(range.startOffset, node.length);
      break;
    } else {
      offset += node.length;
    }
  }
  return offset;
}

function setCaretOffsetInLi(li: HTMLElement, offset: number | null | undefined): void {
  if (offset === null || offset === undefined) {
    restoreCaretInLi(li);
    return;
  }
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  let current = 0;
  let set = false;
  
  const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT, {
    acceptNode: (node: Node) => {
      let p = node.parentElement;
      while (p && p !== li) {
        if (/^(UL|OL)$/.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        p = p.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (current + node.length >= offset) {
      range.setStart(node, Math.max(0, offset - current));
      range.collapse(true);
      set = true;
      break;
    }
    current += node.length;
  }
  
  if (!set) {
    restoreCaretInLi(li);
    return;
  }
  
  sel.removeAllRanges();
  sel.addRange(range);
}

function normalizeListStructure(container: Element | null): void {
  if (!container) return;

  // 1. Merge adjacent ULs/OLs of same type
  const lists = Array.from(container.querySelectorAll('ul, ol'));
  for (const list of lists) {
    if (!list.parentElement) continue;
    let next = list.nextElementSibling;
    while (next && next.tagName === list.tagName) {
      const siblingLis = Array.from(next.children);
      for (const child of siblingLis) {
        list.appendChild(child);
      }
      const toRemove = next;
      next = next.nextElementSibling;
      toRemove.remove();
    }
  }

  // 2. Unwrap <li> that contains only a sublist (ul/ol) and no direct text/inline content
  const lis = Array.from(container.querySelectorAll('li'));
  for (const li of lis) {
    if (!li.parentElement) continue;
    
    let hasOwnContent = false;
    for (const child of Array.from(li.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        if ((child.textContent || '').replace(/[\s\u200B\u00A0]/g, '') !== '') {
          hasOwnContent = true;
          break;
        }
      } else if (child.nodeType === Node.ELEMENT_NODE && !/^(UL|OL)$/.test((child as Element).tagName)) {
        if ((child as Element).tagName !== 'BR' || li.childNodes.length > 1) {
          hasOwnContent = true;
          break;
        }
      }
    }

    const sublists = Array.from(li.children).filter(c => /^(UL|OL)$/.test(c.tagName));
    if (!hasOwnContent && sublists.length === 1 && li.children.length === 1) {
      const sublist = sublists[0];
      const parentList = li.parentElement;
      while (sublist.firstChild) {
        parentList.insertBefore(sublist.firstChild, li);
      }
      li.remove();
    }
  }

  // 3. Clean lead bullet markers inside <li> text
  const allLis = Array.from(container.querySelectorAll('li'));
  for (const li of allLis) {
    if (li.querySelector('ul, ol')) continue;
    const firstTextNode = getFirstTextNode(li);
    if (firstTextNode && firstTextNode.nodeValue) {
      const text = firstTextNode.nodeValue;
      const cleaned = text.replace(/^[\s\u200B\u00A0]*([*+\-•]|(\d+|[a-zA-Z]+|[ivxlcdmIVXLCDM]+)[.)])\s+/, '');
      if (cleaned !== text) {
        firstTextNode.nodeValue = cleaned;
      }
    }
  }
}

function insertTextIntoListItem(li: HTMLElement, text: string, editorEl: HTMLElement): void {
  const lines = text.split(/\r?\n/);
  const cleanLine0 = lines[0].replace(/^[\s\u200B\u00A0]*([*+\-•]|(\d+|[a-zA-Z]+|[ivxlcdmIVXLCDM]+)[.)])\s+/, '');
  
  if (lines.length === 1) {
    document.execCommand('insertText', false, cleanLine0);
    return;
  }

  if (cleanLine0) {
    document.execCommand('insertText', false, cleanLine0);
  }
  
  let currentLi: HTMLElement = li;
  const parentList = li.parentElement;
  
  for (let i = 1; i < lines.length; i++) {
    let lineStr = lines[i].trim();
    if (!lineStr && i === lines.length - 1) continue;
    lineStr = lineStr.replace(/^[\s\u200B\u00A0]*([*+\-•]|(\d+|[a-zA-Z]+|[ivxlcdmIVXLCDM]+)[.)])\s+/, '');
    
    const newLi = document.createElement('li');
    if (lineStr) newLi.textContent = lineStr;
    else newLi.innerHTML = '<br>';
    
    if (parentList) parentList.insertBefore(newLi, currentLi.nextSibling);
    currentLi = newLi;
  }
  
  restoreCaretInLi(currentLi);
}

function insertHTMLIntoListItem(li: HTMLElement, htmlString: string, _editorEl?: HTMLElement): void {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');
  const pastedLis = Array.from(doc.body.querySelectorAll('li'));
  
  if (pastedLis.length === 0) {
    document.execCommand('insertHTML', false, htmlString);
    return;
  }

  for (const pLi of pastedLis) {
    const firstTextNode = getFirstTextNode(pLi);
    if (firstTextNode && firstTextNode.nodeValue) {
      firstTextNode.nodeValue = firstTextNode.nodeValue.replace(/^[\s\u200B\u00A0]*([*+\-•]|(\d+|[a-zA-Z]+|[ivxlcdmIVXLCDM]+)[.)])\s+/, '');
    }
  }

  const textOnly = li.cloneNode(true) as HTMLElement;
  const childLists = textOnly.querySelectorAll('ul, ol');
  childLists.forEach(cl => cl.remove());
  const isTargetLiEmpty = (textOnly.textContent || '').replace(/[\s\u200B\u00A0]/g, '') === '';
  const parentList = li.parentElement;

  if (isTargetLiEmpty && parentList) {
    let refNode: HTMLElement = li;
    let lastInserted: HTMLElement | null = null;
    for (const pLi of pastedLis) {
      const newLi = document.createElement('li');
      newLi.innerHTML = pLi.innerHTML;
      parentList.insertBefore(newLi, refNode.nextSibling);
      refNode = newLi;
      lastInserted = newLi;
    }
    li.remove();
    if (lastInserted) restoreCaretInLi(lastInserted);
  } else {
    if (pastedLis.length === 1 || !parentList) {
      document.execCommand('insertHTML', false, pastedLis[0].innerHTML);
    } else {
      let refNode: HTMLElement = li;
      let lastInserted: HTMLElement | null = null;
      for (let i = 0; i < pastedLis.length; i++) {
        const pLi = pastedLis[i];
        if (i === 0) {
          document.execCommand('insertHTML', false, pLi.innerHTML);
        } else {
          const newLi = document.createElement('li');
          newLi.innerHTML = pLi.innerHTML;
          parentList.insertBefore(newLi, refNode.nextSibling);
          refNode = newLi;
          lastInserted = newLi;
        }
      }
      if (lastInserted) restoreCaretInLi(lastInserted);
    }
  }
}

function checkAndConvertBlockPrefix(container: Node, offset: number, editorEl: HTMLElement, selection: Selection | null): boolean {
  if (!container || container.nodeType !== Node.TEXT_NODE) return false;
  const text = container.textContent || '';
  const beforeCursor = text.substring(0, offset).trim();

  // Check if container is inside a list item already
  const parentLi = container.parentElement ? container.parentElement.closest('li') : null;
  if (parentLi) return false;

  let block = container.parentElement;
  while (block && block !== editorEl && !/^(P|DIV|H1|H2|H3|H4|H5|H6|LI|BLOCKQUOTE)$/i.test(block.tagName)) {
    block = block.parentElement;
  }

  const isBullet = beforeCursor === '*' || beforeCursor === '-' || beforeCursor === '+' || beforeCursor === '•';
  const isNumeric = /^(\d+)[.)]$/.test(beforeCursor);
  const isAlpha = /^([a-zA-Z]+)[.)]$/.test(beforeCursor);
  const isChecklist = beforeCursor === '[]' || beforeCursor === '[ ]' || beforeCursor === '[x]' || beforeCursor === '[X]';
  const isH1 = beforeCursor === '#';
  const isH2 = beforeCursor === '##';
  const isH3 = beforeCursor === '###';
  const isH4 = beforeCursor === '####';
  const isQuote = beforeCursor === '>';

  if (isBullet || isNumeric || isAlpha || isChecklist || isH1 || isH2 || isH3 || isH4 || isQuote) {
    const remainingText = text.substring(offset).replace(/^[\s\u00A0]+/, '');

    if (isChecklist) {
      const isChecked = beforeCursor.includes('x') || beforeCursor.includes('X');
      const ul = document.createElement('ul');
      ul.style.listStyleType = 'none';
      ul.style.paddingLeft = '1.2rem';

      const li = document.createElement('li');
      li.style.listStyleType = 'none';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.style.marginRight = '6px';
      checkbox.style.verticalAlign = 'middle';
      if (isChecked) checkbox.checked = true;

      li.appendChild(checkbox);
      if (remainingText) {
        li.appendChild(document.createTextNode(remainingText));
      } else {
        li.appendChild(document.createTextNode(' '));
      }
      ul.appendChild(li);

      if (block && block !== editorEl && !/^(H1|H2|H3|H4|H5|H6|LI)$/i.test(block.tagName) && block.parentNode) {
        block.parentNode.replaceChild(ul, block);
      } else {
        container.textContent = '';
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          range.deleteContents();
          range.insertNode(ul);
        }
      }

      restoreCaretInLi(li, true);
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    } else if (isBullet || isNumeric || isAlpha) {
      const listTag = isBullet ? 'ul' : 'ol';
      const listEl = document.createElement(listTag);
      if (isAlpha) {
        const firstChar = beforeCursor[0];
        listEl.setAttribute('type', firstChar === firstChar.toUpperCase() ? 'A' : 'a');
      } else if (isNumeric) {
        listEl.setAttribute('type', '1');
      }
      const liEl = document.createElement('li');

      if (block && block !== editorEl && !/^(H1|H2|H3|H4|H5|H6|LI)$/i.test(block.tagName) && block.parentNode) {
        if (remainingText) liEl.textContent = remainingText;
        else liEl.innerHTML = '<br>';
        listEl.appendChild(liEl);
        block.parentNode.replaceChild(listEl, block);
      } else {
        container.textContent = remainingText;
        if (remainingText) liEl.textContent = remainingText;
        else liEl.innerHTML = '<br>';
        listEl.appendChild(liEl);
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          range.deleteContents();
          range.insertNode(listEl);
        }
      }

      normalizeListStructure(editorEl);
      restoreCaretInLi(liEl, true);
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    } else if (isH1 || isH2 || isH3 || isH4 || isQuote) {
      const tag = isH1 ? 'h1' : (isH2 ? 'h2' : (isH3 ? 'h3' : (isH4 ? 'h4' : 'blockquote')));
      const newBlock = document.createElement(tag);

      if (block && block !== editorEl && block.parentNode) {
        if (!remainingText) newBlock.innerHTML = '<br>';
        else newBlock.textContent = remainingText;
        block.parentNode.replaceChild(newBlock, block);
      } else {
        container.textContent = remainingText;
        if (!remainingText) newBlock.innerHTML = '<br>';
        else newBlock.textContent = remainingText;
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          range.deleteContents();
          range.insertNode(newBlock);
        }
      }

      const newRange = document.createRange();
      if (newBlock.firstChild && newBlock.firstChild.nodeType === Node.TEXT_NODE) {
        newRange.setStart(newBlock.firstChild, 0);
      } else {
        newRange.selectNodeContents(newBlock);
      }
      newRange.collapse(true);
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(newRange);
      }
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
  }
  return false;
}

function indentListItem(li: HTMLElement | null): boolean {
  if (!li || !li.parentElement) return false;
  const listEl = li.parentElement;
  if (!listEl || !/^(UL|OL)$/.test(listEl.tagName)) return false;

  const prevLi = li.previousElementSibling;
  if (prevLi && prevLi.tagName === 'LI') {
    let nestedList: HTMLElement | null = null;
    for (let i = 0; i < prevLi.children.length; i++) {
      const child = prevLi.children[i] as HTMLElement;
      if (child && child.tagName === listEl.tagName) {
        nestedList = child;
        break;
      }
    }

    if (!nestedList) {
      nestedList = document.createElement(listEl.tagName.toLowerCase());
      const typeAttr = listEl.getAttribute('type');
      if (typeAttr) nestedList.setAttribute('type', typeAttr);
      prevLi.appendChild(nestedList);
    }

    nestedList.appendChild(li);
    return true;
  } else {
    const wrapperLi = document.createElement('li');
    wrapperLi.style.listStyleType = 'none';
    const nestedList = document.createElement(listEl.tagName.toLowerCase());
    const typeAttr = listEl.getAttribute('type');
    if (typeAttr) nestedList.setAttribute('type', typeAttr);
    wrapperLi.appendChild(nestedList);
    listEl.insertBefore(wrapperLi, li);
    nestedList.appendChild(li);
    return true;
  }
}

function outdentListItem(li: HTMLElement | null, _editorEl?: HTMLElement): boolean {
  if (!li || !li.parentElement) return false;
  const listEl = li.parentElement;
  if (!listEl || !/^(UL|OL)$/.test(listEl.tagName)) return false;

  const parentLi = listEl.parentElement && listEl.parentElement.tagName === 'LI'
    ? listEl.parentElement
    : null;

  if (parentLi && parentLi.parentElement) {
    const outerList = parentLi.parentElement;
    if (!/^(UL|OL)$/.test(outerList.tagName)) return false;

    // Collect trailing siblings in nested list to preserve outline hierarchy
    const trailingSiblings: Element[] = [];
    let nextSib = li.nextElementSibling;
    while (nextSib) {
      trailingSiblings.push(nextSib);
      nextSib = nextSib.nextElementSibling;
    }

    // Place li immediately after parentLi in outer list
    outerList.insertBefore(li, parentLi.nextSibling);

    // If there were trailing siblings, nest them under li so visual order is preserved
    if (trailingSiblings.length > 0) {
      let liSublist: HTMLElement | null = null;
      for (let i = 0; i < li.children.length; i++) {
        const child = li.children[i] as HTMLElement;
        if (child && child.tagName === listEl.tagName) {
          liSublist = child;
          break;
        }
      }
      if (!liSublist) {
        liSublist = document.createElement(listEl.tagName.toLowerCase());
        li.appendChild(liSublist);
      }
      for (const sib of trailingSiblings) {
        liSublist.appendChild(sib);
      }
    }

    // Remove empty parent sublist if needed
    let hasLi = false;
    for (let i = 0; i < listEl.children.length; i++) {
      if (listEl.children[i].tagName === 'LI') {
        hasLi = true;
        break;
      }
    }
    if (!hasLi) {
      listEl.remove();
    }

    restoreCaretInLi(li);
    return true;
  } else {
    // Root level outdent -> convert to paragraph <p>
    const p = document.createElement('p');

    // Extract any nested sublists inside li
    const sublists: Element[] = [];
    const childNodes = Array.from(li.childNodes);
    for (const child of childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test((child as Element).tagName)) {
        sublists.push(child as Element);
        (child as Element).remove();
      } else {
        p.appendChild(child);
      }
    }

    if (!(p.textContent || '').trim() && p.children.length === 0) {
      p.innerHTML = '<br>';
    }

    // Collect following sibling LIs
    const nextLis: Element[] = [];
    let nextLi = li.nextElementSibling;
    while (nextLi) {
      nextLis.push(nextLi);
      nextLi = nextLi.nextElementSibling;
    }

    const listParent = listEl.parentNode;
    if (!listParent) return false;

    // Insert p after listEl
    listParent.insertBefore(p, listEl.nextSibling);
    let insertRef: Node = p;

    // Insert sublists that were inside li
    for (const sub of sublists) {
      listParent.insertBefore(sub, insertRef.nextSibling);
      insertRef = sub;
    }

    // Move following sibling LIs to a new list
    if (nextLis.length > 0) {
      const newList = document.createElement(listEl.tagName.toLowerCase());
      for (const sib of nextLis) {
        newList.appendChild(sib);
      }
      listParent.insertBefore(newList, insertRef.nextSibling);
    }

    // Remove li
    li.remove();

    // Remove empty listEl
    let hasLi = false;
    for (let i = 0; i < listEl.children.length; i++) {
      if (listEl.children[i].tagName === 'LI') {
        hasLi = true;
        break;
      }
    }
    if (!hasLi) {
      listEl.remove();
    }

    // Place caret in p
    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      if (p.firstChild) {
        range.setStart(p.firstChild, 0);
      } else {
        range.selectNodeContents(p);
      }
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }

    return true;
  }
}

function handleRichTextInputShortcuts(e: KeyboardEvent, editorEl: HTMLElement | null): boolean {
  if (!editorEl || !editorEl.isContentEditable) return false;
  if (e.defaultPrevented) return true;
  const key = e.key;

  if (key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const selection = window.getSelection();
    if (selection && selection.isCollapsed && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const li = resolveLiFromBoundary(range.startContainer, range.startOffset);
      if (li && editorEl.contains(li)) {
        const caretOffset = getCaretOffsetInLi(li);
        if (caretOffset === 0) {
          e.preventDefault();
          outdentListItem(li, editorEl);
          normalizeListStructure(editorEl);
          editorEl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }
      }
    }
  }

  if (key === 'ArrowRight' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
    const selection = window.getSelection();
    if (selection && selection.isCollapsed && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const node = range.startContainer;
      const mark = node.nodeType === Node.TEXT_NODE
        ? (node.parentElement ? node.parentElement.closest('mark, code') : null)
        : ((node as Element).closest ? (node as Element).closest('mark, code') : null);
      if (mark && editorEl.contains(mark) && mark.parentNode) {
        const markRange = document.createRange();
        markRange.selectNodeContents(mark);
        if (range.compareBoundaryPoints(Range.END_TO_END, markRange) >= 0) {
          e.preventDefault();
          let nextSibling = mark.nextSibling;
          if (!nextSibling || nextSibling.nodeType !== Node.TEXT_NODE) {
            nextSibling = document.createTextNode('\u200B');
            mark.parentNode.insertBefore(nextSibling, mark.nextSibling);
          }
          const textSib = nextSibling as Text;
          const newRange = document.createRange();
          const targetOffset = (textSib.nodeValue && textSib.nodeValue.startsWith('\u200B')) ? 1 : 0;
          newRange.setStart(textSib, Math.min(targetOffset, textSib.length));
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
          return true;
        }
      }
    }
  }

  if (key === 'ArrowLeft' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
    const selection = window.getSelection();
    if (selection && selection.isCollapsed && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const node = range.startContainer;
      const mark = node.nodeType === Node.TEXT_NODE
        ? (node.parentElement ? node.parentElement.closest('mark, code') : null)
        : ((node as Element).closest ? (node as Element).closest('mark, code') : null);
      if (mark && editorEl.contains(mark) && mark.parentNode) {
        const markRange = document.createRange();
        markRange.selectNodeContents(mark);
        if (range.compareBoundaryPoints(Range.START_TO_START, markRange) <= 0) {
          e.preventDefault();
          let prevSibling = mark.previousSibling;
          if (!prevSibling || prevSibling.nodeType !== Node.TEXT_NODE) {
            prevSibling = document.createTextNode('\u200B');
            mark.parentNode.insertBefore(prevSibling, mark);
          }
          const textSib = prevSibling as Text;
          const newRange = document.createRange();
          const targetOffset = (textSib.nodeValue && textSib.nodeValue.endsWith('\u200B')) ? Math.max(0, textSib.length - 1) : textSib.length;
          newRange.setStart(textSib, targetOffset);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          if (typeof updateToolbarActiveStates === 'function') updateToolbarActiveStates();
          return true;
        }
      }
    }
  }

  if (key === 'Tab') {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);

      // 1. Table cell navigation
      const tableNode = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentElement
        : (range.commonAncestorContainer as Element | null);
      const cell = tableNode ? tableNode.closest<HTMLElement>('td, th') : null;
      if (cell && editorEl.contains(cell)) {
        e.preventDefault();
        const table = cell.closest('table');
        if (table) {
          const cells = Array.from(table.querySelectorAll<HTMLElement>('th, td'));
          const idx = cells.indexOf(cell);
          if (!e.shiftKey) {
            if (idx < cells.length - 1) {
              const nextCell = cells[idx + 1];
              const r = document.createRange();
              r.selectNodeContents(nextCell);
              r.collapse(true);
              selection.removeAllRanges();
              selection.addRange(r);
              nextCell.focus();
            } else if (typeof tableAddRow === 'function') {
              tableAddRow(cell, 'below');
            }
          } else {
            if (idx > 0) {
              const prevCell = cells[idx - 1];
              const r = document.createRange();
              r.selectNodeContents(prevCell);
              r.collapse(true);
              selection.removeAllRanges();
              selection.addRange(r);
              prevCell.focus();
            }
          }
          return true;
        }
      }

      // 2. Mention / delegation pills navigation
      const anchorParent = selection.anchorNode && selection.anchorNode.nodeType === Node.TEXT_NODE
        ? selection.anchorNode.parentElement
        : (selection.anchorNode as Element | null);
      const focusParent = selection.focusNode && selection.focusNode.nodeType === Node.TEXT_NODE
        ? selection.focusNode.parentElement
        : (selection.focusNode as Element | null);
      const mention = (anchorParent && anchorParent.closest ? anchorParent.closest('.pill-mention, .pill-delegation') : null)
        || (focusParent && focusParent.closest ? focusParent.closest('.pill-mention, .pill-delegation') : null);
      if (mention && editorEl.contains(mention)) {
        e.preventDefault();
        const newRange = document.createRange();
        newRange.setStartAfter(mention);
        newRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(newRange);
        return true;
      }

      // 3. List item indentation / outdentation
      const selectedLis = collectSelectedListItems(selection, editorEl);
      if (selectedLis.length > 0) {
        e.preventDefault();
        const lisInOrder = e.shiftKey ? selectedLis.slice().reverse() : selectedLis.slice();

        for (const li of lisInOrder) {
          if (!editorEl.contains(li)) continue;
          const caretOffset = getCaretOffsetInLi(li);
          const ok = e.shiftKey ? outdentListItem(li, editorEl) : indentListItem(li);
          if (ok) {
            setCaretOffsetInLi(li, caretOffset);
          }
        }
        
        // 4. Block prefix transformation on Tab (e.g. *, -, +, 1., 1), A., A), a., a) followed by Tab)
        if (!e.shiftKey && range.startContainer.nodeType === Node.TEXT_NODE) {
          const converted = checkAndConvertBlockPrefix(range.startContainer, range.startOffset, editorEl, selection);
          if (converted) {
            e.preventDefault();
            return true;
          }
        }

        normalizeListStructure(editorEl);
        editorEl.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
    }

    // Default Tab in rich text: insert 4 non-breaking spaces
    e.preventDefault();
    document.execCommand('insertHTML', false, '&nbsp;&nbsp;&nbsp;&nbsp;');
    editorEl.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  if (key === ' ') {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return false;
    const range = selection.getRangeAt(0);
    const container = range.startContainer;
    
    if (container.nodeType === Node.TEXT_NODE) {
      const text = container.textContent || '';
      const offset = range.startOffset;

      const converted = checkAndConvertBlockPrefix(container, offset, editorEl, selection);
      if (converted) {
        e.preventDefault();
        return true;
      }

      const beforeCursor = text.substring(0, offset);

      // Check if container is inside a list item already
      const parentLi = container.parentElement ? container.parentElement.closest('li') : null;
      
      // 1. Block prefix transformation at beginning of line
      if (!parentLi) {
        let block = container.parentElement;
        while (block && block !== editorEl && !/^(P|DIV|H1|H2|H3|H4|H5|H6|LI|BLOCKQUOTE)$/i.test(block.tagName)) {
          block = block.parentElement;
        }

        const isBullet = beforeCursor === '*' || beforeCursor === '-' || beforeCursor === '+' || beforeCursor === '•';
        const isNumeric = /^(\d+)[.)]$/.test(beforeCursor);
        const isAlpha = /^([a-zA-Z])[.)]$/.test(beforeCursor);
        const isChecklist = beforeCursor === '[]' || beforeCursor === '[ ]' || beforeCursor === '[x]' || beforeCursor === '[X]';
        const isH1 = beforeCursor === '#';
        const isH2 = beforeCursor === '##';
        const isH3 = beforeCursor === '###';
        const isH4 = beforeCursor === '####';
        const isQuote = beforeCursor === '>';

        if (isBullet || isNumeric || isAlpha || isChecklist || isH1 || isH2 || isH3 || isH4 || isQuote) {
          e.preventDefault();
          const remainingText = text.substring(offset);
          
          if (isChecklist) {
            const isChecked = beforeCursor.includes('x') || beforeCursor.includes('X');
            const ul = document.createElement('ul');
            ul.style.listStyleType = 'none';
            ul.style.paddingLeft = '1.2rem';

            const liEl = document.createElement('li');
            liEl.style.listStyleType = 'none';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.style.marginRight = '6px';
            checkbox.style.verticalAlign = 'middle';
            if (isChecked) checkbox.checked = true;

            liEl.appendChild(checkbox);
            if (remainingText) liEl.appendChild(document.createTextNode(remainingText));
            else liEl.appendChild(document.createTextNode(' '));
            ul.appendChild(liEl);

            if (block && block !== editorEl && !/^(H1|H2|H3|H4|H5|H6|LI)$/i.test(block.tagName) && block.parentNode) {
              block.parentNode.replaceChild(ul, block);
            } else {
              container.textContent = '';
              range.deleteContents();
              range.insertNode(ul);
            }

            restoreCaretInLi(liEl, true);
            editorEl.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          } else if (isBullet || isNumeric || isAlpha) {
            const listTag = isBullet ? 'ul' : 'ol';
            const listEl = document.createElement(listTag);
            if (isAlpha) {
              const firstChar = beforeCursor[0];
              listEl.setAttribute('type', firstChar === firstChar.toUpperCase() ? 'A' : 'a');
            }
            const liEl = document.createElement('li');
            container.textContent = remainingText;

            if (block && block !== editorEl && !/^(H1|H2|H3|H4|H5|H6|LI)$/i.test(block.tagName) && block.parentNode) {
              while (block.firstChild) {
                liEl.appendChild(block.firstChild);
              }
              if (liEl.innerHTML.trim() === '') liEl.innerHTML = '<br>';
              listEl.appendChild(liEl);
              block.parentNode.replaceChild(listEl, block);
            } else {
              if (remainingText) liEl.textContent = remainingText;
              else liEl.innerHTML = '<br>';
              listEl.appendChild(liEl);
              range.deleteContents();
              range.insertNode(listEl);
            }

            const newRange = document.createRange();
            if (liEl.firstChild && liEl.firstChild.nodeType === Node.TEXT_NODE) {
              newRange.setStart(liEl.firstChild, 0);
            } else {
              newRange.selectNodeContents(liEl);
            }
            newRange.collapse(true);
            selection.removeAllRanges();
            selection.addRange(newRange);
            editorEl.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          } else if (isH1 || isH2 || isH3 || isH4 || isQuote) {
            const tag = isH1 ? 'h1' : (isH2 ? 'h2' : (isH3 ? 'h3' : (isH4 ? 'h4' : 'blockquote')));
            const newBlock = document.createElement(tag);
            container.textContent = remainingText;

            if (block && block !== editorEl && block.parentNode) {
              while (block.firstChild) {
                newBlock.appendChild(block.firstChild);
              }
              if (newBlock.innerHTML.trim() === '') newBlock.innerHTML = '<br>';
              block.parentNode.replaceChild(newBlock, block);
            } else {
              if (remainingText) newBlock.textContent = remainingText;
              else newBlock.innerHTML = '<br>';
              range.deleteContents();
              range.insertNode(newBlock);
            }

            const newRange = document.createRange();
            if (newBlock.firstChild && newBlock.firstChild.nodeType === Node.TEXT_NODE) {
              newRange.setStart(newBlock.firstChild, 0);
            } else {
              newRange.selectNodeContents(newBlock);
            }
            newRange.collapse(true);
            selection.removeAllRanges();
            selection.addRange(newRange);
            editorEl.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          }
        }
      }

      // 2. Inline markdown shortcuts auto-conversion on space (e.g. **bold**, *italic*, `code`, ~~strike~~, ==mark==)
      const inlineMatch = beforeCursor.match(/(\*\*|__|\*|_|`|~~|==)([^\s\x01].*?)\1$/);
      if (inlineMatch) {
        const fullMatch = inlineMatch[0];
        const delimiter = inlineMatch[1];
        const content = inlineMatch[2];
        const matchStart = offset - fullMatch.length;

        let tag = 'strong';
        if (delimiter === '*' || delimiter === '_') tag = 'em';
        else if (delimiter === '`') tag = 'code';
        else if (delimiter === '~~') tag = 's';
        else if (delimiter === '==') tag = 'mark';

        e.preventDefault();
        const beforeText = text.substring(0, matchStart);
        const afterText = text.substring(offset);

        const el = document.createElement(tag);
        el.textContent = content;
        const spaceNode = document.createTextNode('\u00A0');

        const frag = document.createDocumentFragment();
        if (beforeText) frag.appendChild(document.createTextNode(beforeText));
        frag.appendChild(el);
        frag.appendChild(spaceNode);
        if (afterText) frag.appendChild(document.createTextNode(afterText));

        const parent = container.parentNode;
        if (parent) parent.replaceChild(frag, container);

        const newRange = document.createRange();
        newRange.setStartAfter(spaceNode);
        newRange.collapse(true);
        selection.removeAllRanges();
        selection.addRange(newRange);
        editorEl.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
    }
  }

  // Handle Enter key inside list items or at end of headings
  if (key === 'Enter' && !e.shiftKey) {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const container = range.startContainer;
      const li = resolveLiFromBoundary(container, range.startOffset)
        || (container.nodeType === Node.ELEMENT_NODE ? (container as Element).closest('li') : container.parentElement?.closest('li'));

      if (li && editorEl.contains(li)) {
        const checkbox = li.querySelector('input[type="checkbox"]');
        const isChecklistLi = !!checkbox;
        const textOnly = li.cloneNode(true) as HTMLElement;
        const childLists = textOnly.querySelectorAll('ul, ol');
        childLists.forEach(cl => cl.remove());
        const hasOtherMedia = !!textOnly.querySelector('img, table, iframe, video, audio, .pill-mention, .pill-delegation');
        const liText = (textOnly.textContent || '').replace(/[\s\u200B\u00A0]/g, '');

        if (!hasOtherMedia && (!liText || liText === '')) {
          e.preventDefault();
          if (isChecklistLi) {
            removeChecklistItemRichText();
          } else {
            outdentListItem(li, editorEl);
          }
          normalizeListStructure(editorEl);
          editorEl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }

        const img = li.querySelector('img');
        if (img) {
          const parentList = li.parentElement;
          if (parentList && /^(UL|OL)$/.test(parentList.tagName)) {
            // Check content before caret
            let preText = '';
            let preImgCount = 0;
            try {
              const preRange = document.createRange();
              preRange.selectNodeContents(li);
              preRange.setEnd(range.startContainer, range.startOffset);
              preText = preRange.toString().replace(/[\s\u200B\u00A0]/g, '');
              preImgCount = preRange.cloneContents().querySelectorAll('img').length;
            } catch (_) {}

            // Check content after caret (excluding nested sublists)
            let postText = '';
            const sublists = Array.from(li.children).filter(c => /^(UL|OL)$/.test(c.tagName));
            try {
              const postRange = document.createRange();
              postRange.selectNodeContents(li);
              if (sublists.length > 0) {
                try { postRange.setEndBefore(sublists[0]); } catch (_) {}
              }
              postRange.setStart(range.endContainer, range.endOffset);
              postText = postRange.toString().replace(/[\s\u200B\u00A0]/g, '');
            } catch (_) {}

            const isAtVeryStart = (preText === '' && preImgCount === 0);
            const isAtOrAfterImage = (postText === '');

            // Case A: Caret is at the very beginning of a bullet item that has substantive text before image
            // -> User wants an empty bullet point ABOVE this item, leaving this item and its image intact.
            if (isAtVeryStart && postText !== '') {
              e.preventDefault();
              const newLi = document.createElement('li');
              if (isChecklistLi) {
                newLi.style.listStyleType = 'none';
                const chk = document.createElement('input');
                chk.type = 'checkbox';
                chk.style.marginRight = '6px';
                chk.style.verticalAlign = 'middle';
                newLi.appendChild(chk);
                newLi.appendChild(document.createTextNode(' '));
              } else {
                newLi.innerHTML = '<br>';
              }
              parentList.insertBefore(newLi, li);
              restoreCaretInLi(newLi, true);
              normalizeListStructure(editorEl);
              editorEl.dispatchEvent(new Event('input', { bubbles: true }));
              return true;
            }

            // Case B: Caret is on/after the image, or between text and image with no text following
            // (e.g. user typed bullet text, pasted image, now presses Enter to create next bullet item)
            // OR the bullet item only contains the image!
            // -> Current item keeps the image and text intact.
            // -> New empty bullet point is created below.
            if (isAtOrAfterImage || (typeof _activeEditorImage !== 'undefined' && _activeEditorImage === img)) {
              e.preventDefault();
              if (typeof hideImageActiveOverlay === 'function') hideImageActiveOverlay();

              const newLi = document.createElement('li');
              if (isChecklistLi) {
                newLi.style.listStyleType = 'none';
                const chk = document.createElement('input');
                chk.type = 'checkbox';
                chk.style.marginRight = '6px';
                chk.style.verticalAlign = 'middle';
                newLi.appendChild(chk);
                newLi.appendChild(document.createTextNode(' '));
              } else {
                newLi.innerHTML = '<br>';
              }
              parentList.insertBefore(newLi, li.nextSibling);
              restoreCaretInLi(newLi, true);
              normalizeListStructure(editorEl);
              editorEl.dispatchEvent(new Event('input', { bubbles: true }));
              return true;
            }
          }
        }

        if (isChecklistLi) {
          e.preventDefault();
          const parentList = li.parentElement;
          if (parentList) {
            const nextRange = range.cloneRange();
            nextRange.selectNodeContents(li);
            try {
              nextRange.setStart(range.endContainer, range.endOffset);
            } catch (_) {}

            const fragment = nextRange.extractContents();
            const newLi = document.createElement('li');
            newLi.style.listStyleType = 'none';

            const newChk = document.createElement('input');
            newChk.type = 'checkbox';
            newChk.style.marginRight = '6px';
            newChk.style.verticalAlign = 'middle';
            newLi.appendChild(newChk);

            if (fragment && fragment.childNodes.length > 0) {
              fragment.querySelectorAll?.('input[type="checkbox"]')?.forEach(c => c.remove());
              newLi.appendChild(fragment);
            }
            if (!(newLi.textContent || '').trim() && newLi.childNodes.length <= 1) {
              const textNode = document.createTextNode(' ');
              newLi.appendChild(textNode);
            }

            parentList.insertBefore(newLi, li.nextSibling);
            restoreCaretInLi(newLi, true);
            editorEl.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          }
        }

        // If list item contains media (such as an image) or text, cleanly create/split next <li> in list
        if (hasOtherMedia || li.querySelector('img')) {
          e.preventDefault();
          const parentList = li.parentElement;
          if (parentList && /^(UL|OL)$/.test(parentList.tagName)) {
            const sublists = Array.from(li.children).filter(c => /^(UL|OL)$/.test(c.tagName));
            const nextRange = range.cloneRange();
            nextRange.selectNodeContents(li);
            if (sublists.length > 0) {
              try {
                nextRange.setEndBefore(sublists[0]);
              } catch (_) {}
            }
            try {
              nextRange.setStart(range.endContainer, range.endOffset);
            } catch (_) {}

            const fragment = nextRange.extractContents();
            const newLi = document.createElement('li');
            newLi.appendChild(fragment);

            if (newLi.innerHTML.trim() === '') {
              newLi.innerHTML = '<br>';
            }

            parentList.insertBefore(newLi, li.nextSibling);

            restoreCaretInLi(newLi, true);
            normalizeListStructure(editorEl);
            editorEl.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          }
        }
      }

      // Exit heading on Enter at end
      const heading = container.nodeType === Node.ELEMENT_NODE
        ? (container as Element).closest('h1, h2, h3, h4')
        : container.parentElement?.closest('h1, h2, h3, h4');
      if (heading && editorEl.contains(heading) && range.collapsed) {
        const headingLen = (heading.textContent || '').length;
        if (range.startOffset >= headingLen && heading.parentNode) {
          e.preventDefault();
          const p = document.createElement('p');
          p.innerHTML = '<br>';
          heading.parentNode.insertBefore(p, heading.nextSibling);

          const newRange = document.createRange();
          newRange.setStart(p, 0);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          p.focus();
          editorEl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }
      }
    }
  }

  // Keyboard shortcut formatters (Ctrl/Cmd + B, I, U, etc.)
  if (e.ctrlKey || e.metaKey) {
    const k = e.key.toLowerCase();
    if (k === 'b') {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'bold');
      return true;
    } else if (k === 'i') {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'italic');
      return true;
    } else if (k === 'u') {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'underline');
      return true;
    } else if (k === 'x' && e.shiftKey) {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'strike');
      return true;
    } else if (k === 'h' && e.shiftKey) {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'mark');
      return true;
    } else if (k === 'k') {
      e.preventDefault();
      formatRichTextInEditor(editorEl, 'link');
      return true;
    }
  }

  return false;
}

const _attachedRichShortcutEditors = new WeakSet<HTMLElement>();

function attachRichTextShortcutsAndToolbar(editorEl: HTMLElement | null, _options: Record<string, unknown> = {}): void {
  if (!editorEl || _attachedRichShortcutEditors.has(editorEl)) return;
  _attachedRichShortcutEditors.add(editorEl);

  editorEl.addEventListener('keydown', (e: KeyboardEvent) => {
    handleRichTextInputShortcuts(e, editorEl);
  });

  editorEl.addEventListener('paste', (e: ClipboardEvent) => {
    handleImagePaste(e);
  });

  const checkSelection = () => {
    showFloatingFormatToolbarForSelection(editorEl);
  };

  editorEl.addEventListener('mouseup', () => {
    setTimeout(checkSelection, 10);
  });

  editorEl.addEventListener('keyup', (e: KeyboardEvent) => {
    if (e.key === 'Shift' || e.key.startsWith('Arrow')) {
      setTimeout(checkSelection, 10);
    }
  });

  editorEl.addEventListener('blur', () => {
    setTimeout(() => {
      const activeEl = document.activeElement;
      if (!_floatingFormatToolbar || !_floatingFormatToolbar.contains(activeEl)) {
        hideFloatingFormatToolbar();
      }
    }, 200);
  });
}

if (typeof window !== 'undefined') {
  overlayWin().attachRichTextShortcutsAndToolbar = attachRichTextShortcutsAndToolbar;
  window.formatRichTextInEditor = formatRichTextInEditor;
  window.handleRichTextInputShortcuts = handleRichTextInputShortcuts;
  window.showFloatingFormatToolbarForSelection = showFloatingFormatToolbarForSelection;
  window.hideFloatingFormatToolbar = hideFloatingFormatToolbar;
}


// Title/summary/textarea/preview/drop listeners are registered via bindNoteEditorDomEvents() below.
// ═══ Link Hover Action Menu ═══
let _editorLinkHoverMenu: HTMLElement | null = null;
let _linkHoverHideTimer: ReturnType<typeof setTimeout> | null = null;
let _linkHoverShowTimer: ReturnType<typeof setTimeout> | null = null;
let _activeHoverLink: HTMLElement | null = null;

function openExternalLink(url: string): void {
  if (!url) return;
  try {
    const bridge = appBridge();
    if (bridge?.isElectron && bridge.shell?.openExternal) {
      bridge.shell.openExternal(url);
      return;
    }
  } catch (err) {}
  window.open(url, '_blank', 'noopener,noreferrer');
}

function openNoteFromLink(linkEl: Element | null): void {
  if (!linkEl) return;
  const path = linkEl.getAttribute('data-note-path') || '';
  const id = linkEl.getAttribute('data-note-id') || '';
  let note: OverlayNoteRecord | null = null;
  if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
    note = (path ? manifest.find(n => n.path === path) : null) || (id ? manifest.find(n => n.id === id) : null) || null;
  }
  const targetPath = note?.path || path;
  if (!targetPath) return;

  const currentPath = typeof currentNote !== 'undefined' && currentNote?.path ? currentNote.path : '';
  if (currentPath && targetPath === currentPath) return;

  const globalOpenNested = overlayGlobal().openNestedNote as ((p: string) => unknown) | undefined;
  const openNestedFn = (typeof globalThis !== 'undefined' && typeof globalOpenNested === 'function')
    ? globalOpenNested
    : openNestedNote;
  if (typeof openNestedFn === 'function') {
    openNestedFn(targetPath);
  } else if (typeof openNoteOverlay === 'function') {
    openNoteOverlay(targetPath);
  }
}

function unwrapLinkElement(linkEl: Element | null, editorEl: HTMLElement | null): void {
  if (!linkEl || !linkEl.parentNode) return;
  const parent = linkEl.parentNode;
  while (linkEl.firstChild) {
    parent.insertBefore(linkEl.firstChild, linkEl);
  }
  linkEl.remove();
  hideEditorLinkHoverMenu();
  if (editorEl) {
    editorEl.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

async function editLinkElement(linkEl: Element | null, editorEl: HTMLElement | null): Promise<void> {
  if (!linkEl) return;
  const currentUrl = linkEl.getAttribute('href') || '';
  hideEditorLinkHoverMenu();
  const newUrl = await showPromptDialog(typeof t === 'function' ? t('editor.editLink') || 'Edit Link:' : 'Edit Link:', currentUrl);
  if (newUrl && newUrl.trim()) {
    let finalUrl = newUrl.trim();
    if (/^www\./i.test(finalUrl)) finalUrl = 'https://' + finalUrl;
    linkEl.setAttribute('href', finalUrl);
    if (linkEl.textContent === currentUrl) {
      linkEl.textContent = finalUrl;
    }
    if (editorEl) {
      editorEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
}

function copyLinkElementUrl(linkEl: Element | null): void {
  if (!linkEl) return;
  const url = linkEl.getAttribute('href') || linkEl.getAttribute('data-note-path') || linkEl.textContent || '';
  if (url && navigator?.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(() => {
      if (typeof toast === 'function') {
        toast(typeof t === 'function' ? t('editor.linkCopied') || 'Link copied to clipboard' : 'Link copied to clipboard');
      }
    }).catch(() => {});
  }
}

function hideEditorLinkHoverMenu(): void {
  if (_linkHoverShowTimer) { clearTimeout(_linkHoverShowTimer); _linkHoverShowTimer = null; }
  if (_editorLinkHoverMenu) {
    _editorLinkHoverMenu.classList.remove('active');
    _editorLinkHoverMenu.style.pointerEvents = 'none';
  }
  _activeHoverLink = null;
}

function showEditorLinkHoverMenu(linkEl: HTMLElement | null, editorEl: HTMLElement | null): void {
  if (!linkEl || !linkEl.isConnected) return;
  _activeHoverLink = linkEl;
  if (!_editorLinkHoverMenu) {
    _editorLinkHoverMenu = document.createElement('div');
    _editorLinkHoverMenu.className = 'editor-link-hover-menu';
    _editorLinkHoverMenu.setAttribute('contenteditable', 'false');
    document.body.appendChild(_editorLinkHoverMenu);

    _editorLinkHoverMenu.addEventListener('mouseenter', () => {
      if (_linkHoverHideTimer) { clearTimeout(_linkHoverHideTimer); _linkHoverHideTimer = null; }
    });
    _editorLinkHoverMenu.addEventListener('mouseleave', () => {
      _linkHoverHideTimer = setTimeout(hideEditorLinkHoverMenu, 250);
    });
  }

  const isNoteLink = linkEl.classList.contains('note-link') || linkEl.classList.contains('wiki-link') || linkEl.hasAttribute('data-note-id') || linkEl.hasAttribute('data-note-path');
  const href = linkEl.getAttribute('href') || '';
  const text = (linkEl.textContent || '').trim();

  _editorLinkHoverMenu.innerHTML = '';

  if (isNoteLink) {
    const preview = document.createElement('span');
    preview.className = 'editor-link-preview-text';
    preview.textContent = text || 'Note';
    preview.title = (typeof t === 'function' ? t('editor.openNoteLinkTooltip') : 'Open note');
    preview.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      openNoteFromLink(linkEl);
      hideEditorLinkHoverMenu();
    });
    _editorLinkHoverMenu.appendChild(preview);

    const divider = document.createElement('div');
    divider.className = 'editor-link-hover-divider';
    _editorLinkHoverMenu.appendChild(divider);

    const openBtn = document.createElement('button');
    openBtn.className = 'editor-link-hover-btn';
    openBtn.title = (typeof t === 'function' ? t('editor.openNoteLinkTooltip') : 'Open note');
    openBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg><span>${escH(typeof t === 'function' ? t('editor.openLink') || 'Open' : 'Open')}</span>`;
    openBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      openNoteFromLink(linkEl);
      hideEditorLinkHoverMenu();
    });
    _editorLinkHoverMenu.appendChild(openBtn);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'editor-link-hover-btn btn-remove';
    removeBtn.title = (typeof t === 'function' ? t('editor.removeLinkTooltip') : 'Remove link');
    removeBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg><span>${escH(typeof t === 'function' ? t('editor.removeLink') || 'Remove' : 'Remove')}</span>`;
    removeBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      unwrapLinkElement(linkEl, editorEl);
    });
    _editorLinkHoverMenu.appendChild(removeBtn);
  } else {
    const preview = document.createElement('span');
    preview.className = 'editor-link-preview-text';
    preview.textContent = href || text || 'Link';
    preview.title = href || text;
    preview.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      openExternalLink(href);
      hideEditorLinkHoverMenu();
    });
    _editorLinkHoverMenu.appendChild(preview);

    const divider = document.createElement('div');
    divider.className = 'editor-link-hover-divider';
    _editorLinkHoverMenu.appendChild(divider);

    const openBtn = document.createElement('button');
    openBtn.className = 'editor-link-hover-btn';
    openBtn.title = (typeof t === 'function' ? t('editor.openLinkTooltip') : 'Open link in browser');
    openBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg><span>${escH(typeof t === 'function' ? t('editor.openLink') || 'Open' : 'Open')}</span>`;
    openBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      openExternalLink(href);
      hideEditorLinkHoverMenu();
    });
    _editorLinkHoverMenu.appendChild(openBtn);

    const editBtn = document.createElement('button');
    editBtn.className = 'editor-link-hover-btn';
    editBtn.title = (typeof t === 'function' ? t('editor.editLinkTooltip') : 'Edit link');
    editBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg><span>${escH(typeof t === 'function' ? t('editor.editLink') || 'Edit' : 'Edit')}</span>`;
    editBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      editLinkElement(linkEl, editorEl);
    });
    _editorLinkHoverMenu.appendChild(editBtn);

    const copyBtn = document.createElement('button');
    copyBtn.className = 'editor-link-hover-btn';
    copyBtn.title = (typeof t === 'function' ? t('editor.copyLinkTooltip') : 'Copy link');
    copyBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>${escH(typeof t === 'function' ? t('editor.copyLink') || 'Copy' : 'Copy')}</span>`;
    copyBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      copyLinkElementUrl(linkEl);
    });
    _editorLinkHoverMenu.appendChild(copyBtn);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'editor-link-hover-btn btn-remove';
    removeBtn.title = (typeof t === 'function' ? t('editor.removeLinkTooltip') : 'Remove link');
    removeBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg><span>${escH(typeof t === 'function' ? t('editor.removeLink') || 'Remove' : 'Remove')}</span>`;
    removeBtn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      unwrapLinkElement(linkEl, editorEl);
    });
    _editorLinkHoverMenu.appendChild(removeBtn);
  }

  // Positioning
  _editorLinkHoverMenu.style.visibility = 'hidden';
  _editorLinkHoverMenu.style.display = 'flex';
  const rect = linkEl.getBoundingClientRect();
  const menuRect = _editorLinkHoverMenu.getBoundingClientRect();

  let top = rect.bottom + window.scrollY + 6;
  if (rect.bottom + menuRect.height + 12 > window.innerHeight && rect.top > menuRect.height + 12) {
    top = rect.top + window.scrollY - menuRect.height - 6;
  }
  const left = Math.max(10, Math.min(window.innerWidth - menuRect.width - 10, rect.left + window.scrollX));

  _editorLinkHoverMenu.style.top = `${top}px`;
  _editorLinkHoverMenu.style.left = `${left}px`;
  _editorLinkHoverMenu.style.visibility = '';
  _editorLinkHoverMenu.classList.add('active');
  _editorLinkHoverMenu.style.pointerEvents = 'auto';
}

if (typeof document !== 'undefined') {
  document.addEventListener('mouseover', (e: MouseEvent) => {
    const target = e.target as Element | null;
    const linkEl = target?.closest?.<HTMLElement>('#edit-textarea a, #edit-summary a, #nn-content a, .wiki-link, .note-link');
    if (!linkEl) return;
    const editorEl = linkEl.closest<HTMLElement>('#edit-textarea, #edit-summary, #nn-content');
    if (!editorEl) return;
    if (_linkHoverHideTimer) { clearTimeout(_linkHoverHideTimer); _linkHoverHideTimer = null; }
    if (_activeHoverLink === linkEl && _editorLinkHoverMenu?.classList.contains('active')) return;
    _activeHoverLink = linkEl;
    if (_linkHoverShowTimer) clearTimeout(_linkHoverShowTimer);
    _linkHoverShowTimer = setTimeout(() => {
      showEditorLinkHoverMenu(linkEl, editorEl);
    }, 120);
  });

  document.addEventListener('mouseout', (e: MouseEvent) => {
    const target = e.target as Element | null;
    const linkEl = target?.closest?.('#edit-textarea a, #edit-summary a, #nn-content a, .wiki-link, .note-link');
    if (!linkEl) return;
    if (_linkHoverShowTimer) { clearTimeout(_linkHoverShowTimer); _linkHoverShowTimer = null; }
    if (_linkHoverHideTimer) clearTimeout(_linkHoverHideTimer);
    _linkHoverHideTimer = setTimeout(() => {
      hideEditorLinkHoverMenu();
    }, 280);
  });

  window.addEventListener('scroll', () => {
    if (_editorLinkHoverMenu?.classList.contains('active')) {
      hideEditorLinkHoverMenu();
    }
  }, true);
}

window.openExternalLink = openExternalLink;
window.openNoteFromLink = openNoteFromLink;
window.unwrapLinkElement = unwrapLinkElement;
window.editLinkElement = editLinkElement;
window.copyLinkElementUrl = copyLinkElementUrl;
window.showEditorLinkHoverMenu = showEditorLinkHoverMenu;
window.hideEditorLinkHoverMenu = hideEditorLinkHoverMenu;

// #edit-textarea and #edit-summary click listeners are registered via bindNoteEditorDomEvents() below.

function getCaretRangeFromPoint(x: number, y: number): Range | null {
  if (document.caretRangeFromPoint) {
    return document.caretRangeFromPoint(x, y);
  }
  const docAny = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  if (docAny.caretPositionFromPoint) {
    const pos = docAny.caretPositionFromPoint(x, y);
    if (pos && pos.offsetNode) {
      const range = document.createRange();
      range.setStart(pos.offsetNode, pos.offset);
      range.collapse(true);
      return range;
    }
  }
  return null;
}

function handleEditorRowRightClick(e: MouseEvent): void {
  // Only primary mouse button (left-click), no keyboard modifiers, single click
  if (e.button !== 0 || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.detail > 1) return;

  const target = e.target as Element | null;
  if (!target) return;

  // Ignore interactive UI elements inside or above the editor
  if (target.closest('a, button, input, select, textarea, .summary-ai-btn, .fmt-btn, .img-resize-toolbar, .table-context-toolbar, .metadata-summary-proposal-box, .note-card-context-menu, .note-todo, .note-decision-wrapper, .pill-decision, .pill-mention, .pill-delegation, .note-summary-header, .note-body-header')) {
    return;
  }

  // Find target editor
  let targetEditor: HTMLElement | null = null;
  if (target.closest('#edit-summary')) {
    targetEditor = getSummaryEditorElement();
  } else if (target.closest('#refactor-proposal-preview-pane')) {
    targetEditor = getContainerElement('refactor-proposal-preview-pane');
  } else if (target.closest('#edit-textarea, .editor-page, #edit-pane-left, .edit-editor-pane, .edit-body')) {
    targetEditor = getMainEditorElement();
  }

  if (!targetEditor) return;

  // If the user clicked DIRECTLY inside the editor, let native browser contenteditable handle caret placement!
  if (targetEditor.contains(target)) {
    return;
  }

  // If in view mode, switch to edit mode first
  const isViewMode = isNoteEditorViewMode();
  if (isViewMode) {
    if (typeof enterOverlayEditMode === 'function') {
      enterOverlayEditMode();
    }
  }

  if (targetEditor.contentEditable !== 'true' && !targetEditor.isContentEditable) {
    targetEditor.setAttribute('contenteditable', 'true');
  }

  const editorRect = targetEditor.getBoundingClientRect();
  if (!editorRect.width || !editorRect.height) return;

  // User clicked in empty margin or below targetEditor
  if (e.clientY > editorRect.bottom) {
    // Clicked below editor content -> place caret at the end of editor
    e.preventDefault();
    targetEditor.focus();
    if (typeof _lastFocusedEditor !== 'undefined') _lastFocusedEditor = targetEditor;
    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      range.selectNodeContents(targetEditor);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return;
  }

  const style = window.getComputedStyle(targetEditor);
  const paddingRight = parseFloat(style.paddingRight) || 16;
  const paddingLeft = parseFloat(style.paddingLeft) || 16;
  const rightEdge = editorRect.right - paddingRight;
  const leftEdge = editorRect.left + paddingLeft;

  // Clamped Y inside editor bounds
  const clampedY = Math.max(editorRect.top + 4, Math.min(editorRect.bottom - 4, e.clientY));
  const probeX = e.clientX < editorRect.left ? leftEdge + 2 : rightEdge - 2;
  const range = getCaretRangeFromPoint(probeX, clampedY);

  if (range && targetEditor.contains(range.startContainer)) {
    e.preventDefault();
    targetEditor.focus();
    if (typeof _lastFocusedEditor !== 'undefined') _lastFocusedEditor = targetEditor;
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }
}

document.addEventListener('mousedown', handleEditorRowRightClick);

// Inline urgency selection handler
window.setTodoUrgencyInline = function(optEl: HTMLElement, priority: string): void {
  const todoSpan = optEl.closest('.note-todo');
  if (!todoSpan) return;
  todoSpan.setAttribute('data-todo-priority', priority);
  const valEl = todoSpan.querySelector('.todo-urgency-value');
  if (valEl) {
    valEl.textContent = priority;
  }
  
  // Update todo in global manifest if exists
  const todoId = todoSpan.getAttribute('data-todo-id');
  if (todoId && !todoId.startsWith('temp-')) {
    const existing = todosManifest.find(item => item.id === todoId);
    if (existing) {
      changeTodo(existing, { priority, modified: formatLocalDateValue(new Date()) });
      if (typeof saveTodosManifest === 'function') {
        saveTodosManifest().then(() => {
          if (typeof renderBoard === 'function') renderBoard();
        });
      }
    }
  }

  // Trigger input to sync and save
  const ta = getMainEditorElement();
  if (ta) ta.dispatchEvent(new Event('input', { bubbles: true }));
};

let _activeInlineCollabSelector: HTMLElement | null = null;

function showInlineCollaboratorSelector(pill: Element): void {
  if (_activeInlineCollabSelector) {
    _activeInlineCollabSelector.remove();
    _activeInlineCollabSelector = null;
  }
  
  const dropdown = document.createElement('div');
  dropdown.id = 'inline-collab-selector';
  _activeInlineCollabSelector = dropdown;
  dropdown.className = 'note-card-context-menu editor-text-context-menu';
  dropdown.style.position = 'absolute';
  dropdown.style.zIndex = '3000';
  
  const rect = pill.getBoundingClientRect();
  dropdown.style.top = (window.scrollY + rect.bottom) + 'px';
  dropdown.style.left = (window.scrollX + rect.left) + 'px';
  
  const collaborators = typeof getVisibleCollaboratorNames === 'function' ? getVisibleCollaboratorNames() : [];
  if (!collaborators.length) return;
  
  collaborators.forEach(name => {
    const btn = document.createElement('button');
    btn.className = 'ctx-btn';
    btn.textContent = name;
    btn.addEventListener('click', (ev: MouseEvent) => {
      ev.stopPropagation();
      
      const mentionData = typeof resolveMentionRenderData === 'function' ? resolveMentionRenderData(name) : { id: '', label: name };
      const isDelegation = pill.classList.contains('pill-delegation');
      const isOwnerTag = pill.classList.contains('owner-tag') || pill.classList.contains('inline-reassign-owner');
      const selectedName = mentionData.label || name;
      const ownerId = mentionData.id || selectedName;
      
      if (mentionData.id) {
        pill.setAttribute('data-colleague-id', mentionData.id);
      } else {
        pill.removeAttribute('data-colleague-id');
      }
      pill.setAttribute('data-colleague-label', selectedName);
      pill.setAttribute('data-owner', selectedName);
      
      if (isOwnerTag) {
        const badgeLabel = selectedName === 'me' ? '@me' : `@${selectedName.replace(/^@/, '')}`;
        pill.textContent = `👤 ${badgeLabel}`;
        const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';
        (pill as HTMLElement).title = reassignTooltip;

        const todoSpan = pill.closest('.note-todo');
        if (todoSpan) {
          todoSpan.setAttribute('data-owner', selectedName);
          todoSpan.setAttribute('data-owner-id', ownerId);

          const todoId = todoSpan.getAttribute('data-todo-id');
          if (todoId && typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
            const existing = todosManifest.find(item => item.id === todoId);
            if (existing) {
              changeTodo(existing, { owner: selectedName, ownerId, modified: formatLocalDateValue(new Date()) });
              if (typeof saveTodosManifest === 'function') {
                saveTodosManifest().then(() => {
                  if (typeof renderBoard === 'function') renderBoard();
                });
              }
            }
          }
        }

        const wrapper = pill.closest('.inline-proposal-wrapper');
        if (wrapper) {
          wrapper.setAttribute('data-todo-owner', selectedName);
          wrapper.setAttribute('data-colleague-name', selectedName);
          wrapper.setAttribute('data-owner', selectedName);
        }
      } else if (isDelegation) {
        pill.textContent = `⏳ Delegated to @${selectedName}`;
      } else {
        pill.textContent = `@${selectedName}`;
      }
      
      const ta = getMainEditorElement();
      if (ta) ta.dispatchEvent(new Event('input', { bubbles: true }));
      
      if (_activeInlineCollabSelector === dropdown) _activeInlineCollabSelector = null;
      dropdown.remove();
    });
    dropdown.appendChild(btn);
  });
  
  document.body.appendChild(dropdown);
  
  const dismiss = (ev: MouseEvent) => {
    if (!dropdown.contains(ev.target as Node | null)) {
      if (_activeInlineCollabSelector === dropdown) _activeInlineCollabSelector = null;
      dropdown.remove();
      document.removeEventListener('click', dismiss, true);
    }
  };
  setTimeout(() => {
    document.addEventListener('click', dismiss, true);
  }, 0);
}

/**
 * Bind Note Editor DOM event listeners idempotently across both classic HTML templates
 * and React-portaled NoteEditorOverlay mounts.
 */
function bindNoteEditorDomEvents(): void {
  if (typeof document === 'undefined') return;

  const overlay = getNoteEditOverlayElement();
  if (overlay && overlay.dataset.noteEditorBound !== '1') {
    overlay.dataset.noteEditorBound = '1';
    overlay.addEventListener('paste', (e: ClipboardEvent) => { if (typeof handleImagePaste === 'function') handleImagePaste(e); });
  }

  const titleInput = getTitleInputElement();
  if (titleInput && titleInput.dataset.noteEditorBound !== '1') {
    titleInput.dataset.noteEditorBound = '1';
    titleInput.addEventListener('input', () => {
      scheduleAutoSave();
      updateTitleRenameHint();
      if (_isFocusedMode) {
        const val = getTitleInputElement()?.value?.trim();
        document.title = (val || (typeof t === 'function' ? t('common.untitled') : 'Untitled')) + ' — ' + (typeof t === 'function' ? t('app.name') : 'Secretary');
      }
    });
  }

  const dateInput = getDateInputElement();
  if (dateInput && dateInput.dataset.noteEditorBound !== '1') {
    dateInput.dataset.noteEditorBound = '1';
    dateInput.addEventListener('input', () => {
      scheduleAutoSave();
      _updateMetaTitlePreview();
    });
  }

  const nnContent = getContainerElement('nn-content');
  if (nnContent && nnContent.dataset.noteEditorBound !== '1') {
    nnContent.dataset.noteEditorBound = '1';
    nnContent.addEventListener('paste', (e: ClipboardEvent) => { if (typeof handleImagePaste === 'function') handleImagePaste(e); });
    nnContent.addEventListener('dragover', (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    nnContent.addEventListener('drop', (e: DragEvent) => { if (typeof handleImageDrop === 'function') handleImageDrop(e); });
    nnContent.addEventListener('keyup', (e: KeyboardEvent) => {
      if (typeof handleEditorAutocomplete === 'function') handleEditorAutocomplete(e);
    });
    nnContent.addEventListener('click', (e: MouseEvent) => {
      if (typeof closeAutocomplete === 'function') closeAutocomplete(e);
    });
    nnContent.addEventListener('keydown', (e: KeyboardEvent) => {
      if (typeof handleAutocompleteKeydown === 'function' && handleAutocompleteKeydown(e)) {
        return;
      }
    });
  }

  const summaryEl = getSummaryEditorElement();
  if (summaryEl && summaryEl.dataset.noteEditorBound !== '1') {
    summaryEl.dataset.noteEditorBound = '1';
    summaryEl.addEventListener('click', (e: MouseEvent) => { if (typeof handleImageClickForResize === 'function') handleImageClickForResize(e); });
    summaryEl.addEventListener('input', () => { scheduleEditorInputRefresh(); scheduleAutoSave(); });
    summaryEl.addEventListener('dragover', (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    summaryEl.addEventListener('drop', (e: DragEvent) => { if (typeof handleImageDrop === 'function') handleImageDrop(e); });
    summaryEl.addEventListener('click', (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      const linkEl = target.closest('a, .wiki-link, .note-link');
      if (linkEl) {
        const isNoteLink = linkEl.classList.contains('note-link') || linkEl.classList.contains('wiki-link') || linkEl.hasAttribute('data-note-id') || linkEl.hasAttribute('data-note-path');
        if (isNoteLink) {
          e.preventDefault();
          e.stopPropagation();
          openNoteFromLink(linkEl);
          return;
        }
        const href = linkEl.getAttribute('href');
        if (href && href !== '#' && !/^(?:javascript|data|vbscript):/i.test(href.trim())) {
          if (e.metaKey || e.ctrlKey) {
            e.preventDefault();
            e.stopPropagation();
            openExternalLink(href);
            return;
          }
        }
      }

      const mathMarker = target.closest('.note-math, .note-math-block');
      if (mathMarker) {
        const isView = isNoteEditorViewMode();
        if (!isView) {
          e.stopPropagation();
          e.preventDefault();
          openMathFormulaEditor(mathMarker, getSummaryEditorElement());
          return;
        }
      }

      const isViewMode = isNoteEditorViewMode();
      if (isViewMode) {
        if (target.closest('a, .note-todo, button')) return;
        enterOverlayEditMode();
      }
    });
  }

  const ta = getMainEditorElement();
  if (ta && ta.dataset.noteEditorBound !== '1') {
    ta.dataset.noteEditorBound = '1';
    ta.addEventListener('click', (e: MouseEvent) => { if (typeof handleImageClickForResize === 'function') handleImageClickForResize(e); });
    ta.addEventListener('input', () => { scheduleEditorInputRefresh(); scheduleAutoSave(); });
    ta.addEventListener('dragover', (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    ta.addEventListener('drop', (e: DragEvent) => { if (typeof handleImageDrop === 'function') handleImageDrop(e); });
    ta.addEventListener('keydown', (e: KeyboardEvent) => { if (typeof handleEditorKeydown === 'function') handleEditorKeydown(e); });
    ta.addEventListener('keydown', (e: KeyboardEvent) => { if (typeof handleRichEditorKeydown === 'function') handleRichEditorKeydown(e); });
    ta.addEventListener('keyup', (e: KeyboardEvent) => {
      if (typeof handleEditorAutocomplete === 'function') handleEditorAutocomplete(e);
      if (typeof handleTableContext === 'function') handleTableContext(e);
    });
    ta.addEventListener('click', (e: MouseEvent) => {
      if (typeof closeAutocomplete === 'function') closeAutocomplete(e);
      if (typeof handleTableContext === 'function') handleTableContext(e);

      const target = e.target as Element | null;
      if (!target) return;

      const linkEl = target.closest('a, .wiki-link, .note-link');
      if (linkEl) {
        const isNoteLink = linkEl.classList.contains('note-link') || linkEl.classList.contains('wiki-link') || linkEl.hasAttribute('data-note-id') || linkEl.hasAttribute('data-note-path');
        if (isNoteLink) {
          e.preventDefault();
          e.stopPropagation();
          openNoteFromLink(linkEl);
          return;
        }
        const href = linkEl.getAttribute('href');
        if (href && href !== '#' && !/^(?:javascript|data|vbscript):/i.test(href.trim())) {
          if (e.metaKey || e.ctrlKey) {
            e.preventDefault();
            e.stopPropagation();
            openExternalLink(href);
            return;
          }
        }
      }

      const mathMarker = target.closest('.note-math, .note-math-block');
      if (mathMarker) {
        const isView = isNoteEditorViewMode();
        if (!isView) {
          e.stopPropagation();
          e.preventDefault();
          openMathFormulaEditor(mathMarker, getMainEditorElement());
          return;
        }
      }

      const todoMarker = target.closest('.note-todo, .note-todo-link, [data-todo-id]');
      if (todoMarker) {
        let id = todoMarker.getAttribute('data-todo-id');
        if (!id && todoMarker.tagName === 'A') {
          const href = todoMarker.getAttribute('href') || '';
          if (href.startsWith('#todo-')) id = href.replace('#todo-', '');
        }
        if (id && typeof openTodoFromMarkerEditMode === 'function') {
          openTodoFromMarkerEditMode(id);
          return;
        }
      }

      const decisionMarker = target.closest('.note-decision-wrapper, .pill-decision, .note-decision-badge');
      if (decisionMarker) {
        const wrapper = decisionMarker.closest('.note-decision-wrapper') || decisionMarker;
        if (typeof handleDecisionClick === 'function') {
          handleDecisionClick(wrapper, e);
          return;
        }
      }

      const isViewMode = isNoteEditorViewMode();
      if (isViewMode) {
        if (target.closest('a, .note-todo, .note-decision-wrapper, button, .fmt-btn')) return;
        enterOverlayEditMode();
      }
    });
    ta.addEventListener('click', (e: MouseEvent) => {
      const target = e.target as Element | null;
      const pill = target?.closest?.('.pill-mention, .pill-delegation, .owner-tag, .inline-reassign-owner');
      if (!pill) return;
      if (ta.contentEditable !== 'true') return;
      e.preventDefault();
      e.stopPropagation();
      showInlineCollaboratorSelector(pill);
    });
    // Double-click to open edit todo or decision modal dialog
    ta.addEventListener('dblclick', (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      const marker = target.closest('.note-todo, .note-todo-link, [data-todo-id]');
      if (marker) {
        let id = marker.getAttribute('data-todo-id');
        if (!id && marker.tagName === 'A') {
          const href = marker.getAttribute('href') || '';
          if (href.startsWith('#todo-')) id = href.replace('#todo-', '');
        }
        if (id && typeof openTodoFromMarkerEditMode === 'function') {
          openTodoFromMarkerEditMode(id);
          return;
        }
      }
      const decisionMarker = target.closest('.note-decision-wrapper');
      if (decisionMarker) {
        if (typeof handleDecisionClick === 'function') {
          handleDecisionClick(decisionMarker, e);
          return;
        }
      }
    });
    // Delegate blur handler for draft element committing (capture phase required because blur does not bubble)
    ta.addEventListener('blur', (e: FocusEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      const isTodoText = target.classList.contains('note-todo-text');
      const isDecisionText = target.classList.contains('note-decision-text');
      if (!isTodoText && !isDecisionText) return;

      const wrapper = target.closest('.note-todo, .note-decision-wrapper');
      if (wrapper) {
        if (wrapper.classList.contains('note-todo-draft') || wrapper.classList.contains('note-decision-draft')) {
          wrapper.classList.remove('note-todo-draft');
          wrapper.classList.remove('note-decision-draft');
          ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    }, true);
  }

  if (typeof window !== 'undefined' && typeof overlayWin()._setupEditorToolbarFocusListeners === 'function') {
    overlayWin()._setupEditorToolbarFocusListeners();
  }
}
if (typeof window !== 'undefined') {
  overlayWin().bindNoteEditorDomEvents = bindNoteEditorDomEvents;
}

/** Publishes the active formats (`formatStates`) that NoteEditorToolbar renders as `.fmt-btn.on`. */
function _setToolbarFormatStates(next: Partial<Record<NoteEditorFormatKey, boolean>>): void {
  const prev: Record<string, boolean | undefined> = (getNoteEditorUI('formatStates') as Record<string, boolean | undefined> | undefined) || {};
  const nextRec: Record<string, boolean | undefined> = next as Record<string, boolean | undefined>;
  const keys = new Set([...Object.keys(prev), ...Object.keys(nextRec)]);
  if ([...keys].some((key) => !!prev[key] !== !!nextRec[key])) setNoteEditorUI('formatStates', next);
}
/** Clears the pressed buttons; the 'Aa' marker stays until the next selection, as before. */
function _clearToolbarFormatStates(): void {
  _setToolbarFormatStates({ hasActiveStyle: !!getNoteEditorUI('formatStates')?.hasActiveStyle });
}

/** The formats at the selection in the editor `ta`, or null if the selection is not in it. */
function getActiveFormats(ta: HTMLElement): Partial<Record<NoteEditorFormatKey, boolean>> | null {
  const selection = window.getSelection();
  const anchorNode = selection?.anchorNode || null;
  const focusNode = selection?.focusNode || null;
  const inEditor = !!(selection && selection.rangeCount > 0 && anchorNode && focusNode && ta.contains(anchorNode) && ta.contains(focusNode));

  if (!inEditor) return null;

  const isCollapsed = !!selection.isCollapsed;
  const anchorBold = _isNodeWithinSelector(anchorNode, ta, 'strong, b');
  const focusBold = _isNodeWithinSelector(focusNode, ta, 'strong, b');
  const anchorItalic = _isNodeWithinSelector(anchorNode, ta, 'em, i');
  const focusItalic = _isNodeWithinSelector(focusNode, ta, 'em, i');
  const anchorUnderline = _isNodeWithinSelector(anchorNode, ta, 'u');
  const focusUnderline = _isNodeWithinSelector(focusNode, ta, 'u');
  const anchorStrike = _isNodeWithinSelector(anchorNode, ta, 'strike, s, del');
  const focusStrike = _isNodeWithinSelector(focusNode, ta, 'strike, s, del');
  const anchorCode = _isNodeWithinSelector(anchorNode, ta, 'code');
  const focusCode = _isNodeWithinSelector(focusNode, ta, 'code');
  const anchorMark = _isNodeWithinSelector(anchorNode, ta, 'mark');
  const focusMark = _isNodeWithinSelector(focusNode, ta, 'mark');

  const hasQueryCmd = typeof document.queryCommandState === 'function';
  const isBold = isCollapsed ? ((hasQueryCmd && document.queryCommandState('bold')) || anchorBold) : (anchorBold && focusBold);
  const isItalic = isCollapsed ? ((hasQueryCmd && document.queryCommandState('italic')) || anchorItalic) : (anchorItalic && focusItalic);
  const isUnderline = isCollapsed ? ((hasQueryCmd && document.queryCommandState('underline')) || anchorUnderline) : (anchorUnderline && focusUnderline);
  const isStrike = isCollapsed ? ((hasQueryCmd && document.queryCommandState('strikeThrough')) || anchorStrike) : (anchorStrike && focusStrike);


  // 2. Traverse up from anchor to check container tags
  let isH1 = false;
  let isH2 = false;
  let isH3 = false;
  let isBlockquote = false;
  const isCode = isCollapsed ? anchorCode : (anchorCode && focusCode);
  const isMark = isCollapsed ? anchorMark : (anchorMark && focusMark);
  let isUl = false;
  let isOl = false;
  const isChecklist = isSelectionInChecklist();

  const anchorH1 = _getClosestTag(anchorNode, ta, 'h1');
  const focusH1 = _getClosestTag(focusNode, ta, 'h1');
  const anchorH2 = _getClosestTag(anchorNode, ta, 'h2');
  const focusH2 = _getClosestTag(focusNode, ta, 'h2');
  const anchorH3 = _getClosestTag(anchorNode, ta, 'h3');
  const focusH3 = _getClosestTag(focusNode, ta, 'h3');
  const anchorQuote = _getClosestTag(anchorNode, ta, 'blockquote');
  const focusQuote = _getClosestTag(focusNode, ta, 'blockquote');
  const anchorUl = _getClosestTag(anchorNode, ta, 'ul');
  const focusUl = _getClosestTag(focusNode, ta, 'ul');
  const anchorOl = _getClosestTag(anchorNode, ta, 'ol');
  const focusOl = _getClosestTag(focusNode, ta, 'ol');

  isH1 = isCollapsed ? !!anchorH1 : !!anchorH1 && !!focusH1 && anchorH1 === focusH1;
  isH2 = isCollapsed ? !!anchorH2 : !!anchorH2 && !!focusH2 && anchorH2 === focusH2;
  isH3 = isCollapsed ? !!anchorH3 : !!anchorH3 && !!focusH3 && anchorH3 === focusH3;
  isBlockquote = isCollapsed ? !!anchorQuote : !!anchorQuote && !!focusQuote && anchorQuote === focusQuote;
  isUl = isCollapsed ? !!anchorUl : !!anchorUl && !!focusUl && anchorUl === focusUl;
  isOl = isCollapsed ? !!anchorOl : !!anchorOl && !!focusOl && anchorOl === focusOl;

  const hasFormatActive = isH1 || isH2 || isH3 || isBold || isItalic || isUnderline || isStrike || isCode || isMark || isBlockquote;
  return {
    bold: !!isBold,
    italic: !!isItalic,
    underline: !!isUnderline,
    strike: !!isStrike,
    h1: isH1,
    h2: isH2,
    h3: isH3,
    p: !isH1 && !isH2 && !isH3 && !isBlockquote && inEditor,
    quote: isBlockquote,
    code: !!isCode,
    highlight: !!isMark,
    ul: isUl,
    ol: isOl,
    checklist: !!isChecklist,
    hasActiveStyle: !!hasFormatActive,
  };
}
overlayWin().getActiveFormats = getActiveFormats; // FormatToolbar.tsx shows them for the editor it belongs to

/** Shows the active formats on the toolbar of the note editor. */
function updateToolbarActiveStates(): void {
  const ta = _lastFocusedEditor || getMainEditorElement();
  if (!ta) return;
  const isNoteEditor = ta.id === 'edit-textarea' || ta.id === 'edit-summary';
  const formats = isNoteEditor ? getActiveFormats(ta) : null;
  if (formats) _setToolbarFormatStates(formats);
  else _clearToolbarFormatStates();
}

// NoteEditorToolbar renders both popovers and their buttons from formatPopover and insertPopover.
function closeFormatAaPopover(): void {
  setNoteEditorUI('formatPopover', null);
  window.PopoverManager?.close?.('format-aa-popover');
}

function toggleFormatAaPopover(event?: Event): void {
  if (event) {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
  }
  const popover = getFormatAaPopoverElement();
  const btn = getFormatAaButtonElement();
  if (!popover || !btn) return;

  if (getNoteEditorUI('formatPopover')) {
    closeFormatAaPopover();
    return;
  }

  // Position popover directly below the 'Aa' button
  const rect = btn.getBoundingClientRect();
  setNoteEditorUI('formatPopover', { top: rect.bottom + 6, left: Math.max(12, rect.left) });

  if (window.PopoverManager) {
    window.PopoverManager.register('format-aa-popover', popover, {
      ignoreElements: [btn],
      onClose: () => closeFormatAaPopover()
    });
  }

  if (typeof updateToolbarActiveStates === 'function') {
    updateToolbarActiveStates();
  }
}

if (typeof window !== 'undefined') {
  overlayWin().toggleFormatAaPopover = toggleFormatAaPopover;
}

function toggleInsertItemsPopover(event?: Event): void {
  if (event) {
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
  }
  const popover = getInsertItemsPopoverElement();
  const btn = getInsertItemsButtonElement();
  if (!popover || !btn) return;

  if (getNoteEditorUI('insertPopover')) {
    closeInsertItemsPopover();
    return;
  }

  // Close format Aa popover if open
  closeFormatAaPopover();

  // Position popover directly below the 'Insert' button
  const rect = btn.getBoundingClientRect();
  const popoverWidth = 270;
  const left = Math.min(window.innerWidth - popoverWidth - 12, Math.max(12, rect.left));
  setNoteEditorUI('insertPopover', { top: rect.bottom + 6, left });

  if (window.PopoverManager) {
    window.PopoverManager.register('insert-items-popover', popover, {
      ignoreElements: [btn],
      onClose: () => {
        closeInsertItemsPopover();
      }
    });
  }
}

function closeInsertItemsPopover(): void {
  setNoteEditorUI('insertPopover', null);
  if (window.PopoverManager && typeof window.PopoverManager.close === 'function') {
    window.PopoverManager.close('insert-items-popover');
  }
}

if (typeof window !== 'undefined') {
  overlayWin().toggleInsertItemsPopover = toggleInsertItemsPopover;
  overlayWin().closeInsertItemsPopover = closeInsertItemsPopover;
}

let _lastFocusedEditor: HTMLElement | null = null;

// NoteEditorToolbar disables the task menu, H3, link, table and checklist buttons in the summary.
function updateToolbarForFocusedElement(focusedEl: Element | null): void {
  setNoteEditorUI('isSummaryFocused', !!focusedEl && focusedEl.id === 'edit-summary');
}

document.addEventListener('selectionchange', () => {
  const selection = window.getSelection();
  const anchorNode = selection?.anchorNode || null;
  const ta = getMainEditorElement();
  const summary = getSummaryEditorElement();
  const wsSummary = getContainerElement('ws-dossier-summary');
  const scratchEditor = getContainerElement('scratchpad-modal-editor');
  const refactorEditor = getContainerElement('refactor-proposal-preview-pane');

  if (ta && anchorNode && ta.contains(anchorNode)) {
    _lastFocusedEditor = ta;
    updateToolbarForFocusedElement(ta);
    updateToolbarActiveStates();
    if (selection && !selection.isCollapsed && (selection.toString() || '').trim().length > 0) {
      showFloatingFormatToolbarForSelection(ta);
    } else {
      hideFloatingFormatToolbar();
    }
  } else if (summary && anchorNode && summary.contains(anchorNode)) {
    _lastFocusedEditor = summary;
    updateToolbarForFocusedElement(summary);
    updateToolbarActiveStates();
    if (selection && !selection.isCollapsed && (selection.toString() || '').trim().length > 0) {
      showFloatingFormatToolbarForSelection(summary);
    } else {
      hideFloatingFormatToolbar();
    }
  } else if (wsSummary && anchorNode && wsSummary.contains(anchorNode)) {
    _lastFocusedEditor = wsSummary;
    if (selection && !selection.isCollapsed && (selection.toString() || '').trim().length > 0) {
      showFloatingFormatToolbarForSelection(wsSummary);
    } else {
      hideFloatingFormatToolbar();
    }
  } else if (scratchEditor && anchorNode && scratchEditor.contains(anchorNode)) {
    _lastFocusedEditor = scratchEditor;
    if (selection && !selection.isCollapsed && (selection.toString() || '').trim().length > 0) {
      showFloatingFormatToolbarForSelection(scratchEditor);
    } else {
      hideFloatingFormatToolbar();
    }
  } else if (refactorEditor && anchorNode && refactorEditor.contains(anchorNode)) {
    _lastFocusedEditor = refactorEditor;
    if (selection && !selection.isCollapsed && (selection.toString() || '').trim().length > 0) {
      showFloatingFormatToolbarForSelection(refactorEditor);
    } else {
      hideFloatingFormatToolbar();
    }
  } else {
    // Selection outside any editor
    const activeEl = document.activeElement;
    if (!_floatingFormatToolbar || (!_floatingFormatToolbar.contains(activeEl) && !_floatingFormatToolbar.contains(anchorNode))) {
      hideFloatingFormatToolbar();
    }
  }
});

// Focus listeners
const _toolbarFocusListenerElements = new WeakSet<HTMLElement>();
(function() {
  const setupFocusListeners = (): void => {
    if (typeof document === 'undefined') return;
    const ta = getMainEditorElement();
    const summary = getSummaryEditorElement();
    if (ta) {
      if (!_toolbarFocusListenerElements.has(ta)) {
        _toolbarFocusListenerElements.add(ta);
        ta.addEventListener('focus', () => {
          _lastFocusedEditor = ta;
          updateToolbarForFocusedElement(ta);
          updateToolbarActiveStates();
        });
        ta.addEventListener('keyup', () => updateToolbarActiveStates());
        ta.addEventListener('mouseup', () => updateToolbarActiveStates());
        ta.addEventListener('blur', () => {
          _clearToolbarFormatStates();
        }, true);
        attachRichTextShortcutsAndToolbar(ta);
      }
    }
    if (summary) {
      if (!_toolbarFocusListenerElements.has(summary)) {
        _toolbarFocusListenerElements.add(summary);
        summary.addEventListener('focus', () => {
          _lastFocusedEditor = summary;
          updateToolbarForFocusedElement(summary);
          updateToolbarActiveStates();
        });
        summary.addEventListener('keyup', () => updateToolbarActiveStates());
        summary.addEventListener('mouseup', () => updateToolbarActiveStates());
        summary.addEventListener('blur', () => {
          _clearToolbarFormatStates();
        }, true);
        attachRichTextShortcutsAndToolbar(summary);
      }
    }
  };
  
  // Set them up initially and whenever note is opened
  setTimeout(setupFocusListeners, 100);
  overlayWin()._setupEditorToolbarFocusListeners = setupFocusListeners;
})();

function handleEditorKeydown(e: KeyboardEvent): void {
  const ta = getMainEditorElement();
  if (!ta || !ta.contains(e.target as Node | null)) return;
  
  const isRich = ta.isContentEditable;
  const key = e.key;

  if (e.defaultPrevented) return;

  // Zoom shortcuts (Ctrl+=, Ctrl+-, Ctrl+0)
  if ((e.ctrlKey || e.metaKey) && (key === '=' || key === '+' || key === '-' || key === '0')) {
    e.preventDefault();
    if (key === '=' || key === '+') {
      zoomEditor(1);
    } else if (key === '-') {
      zoomEditor(-1);
    } else if (key === '0') {
      zoomEditor(0);
    }
    return;
  }

  // Autocomplete keydown handler
  if (typeof handleAutocompleteKeydown === 'function' && handleAutocompleteKeydown(e)) {
    return;
  }

  // Delegate rich text shortcuts (Tab, Space auto-lists, etc.)
  if (isRich) {
    if (typeof handleRichTextInputShortcuts === 'function' && handleRichTextInputShortcuts(e, ta)) {
      return;
    }
  }

  // Enter -> continue lists
  if (key === 'Enter') {
    if (isRich) {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const node = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
          ? range.commonAncestorContainer.parentElement
          : (range.commonAncestorContainer as Element | null);
        
        // 0. Enter inside code block (<pre>)
        const codePre = node?.closest?.('pre');
        if (codePre && codePre.parentNode) {
          const text = codePre.textContent || '';
          if (text.endsWith('\n\n') || text.trim() === '') {
            e.preventDefault();
            const p = document.createElement('p');
            p.innerHTML = '<br>';
            codePre.parentNode.insertBefore(p, codePre.nextSibling);
            const newRange = document.createRange();
            newRange.selectNodeContents(p);
            newRange.collapse(true);
            selection.removeAllRanges();
            selection.addRange(newRange);
            p.focus();
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            return;
          }
        }

        // 1. Enter inside colleague text (.pill-mention) -> close element (put cursor after it)
        const mention = node?.closest?.('.pill-mention');
        if (mention) {
          e.preventDefault();
          const br = document.createElement('br');
          const rangeAfter = document.createRange();
          rangeAfter.setStartAfter(mention);
          rangeAfter.collapse(true);
          rangeAfter.insertNode(br);
          
          const newRange = document.createRange();
          newRange.setStartAfter(br);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }

        // 2. Enter inside marked text (<mark>, <code>, etc.) -> close / end the format (type clean text next)
        const markOrInlineFmt = node?.closest?.('mark, code, strong, em, strike, u, a');
        if (markOrInlineFmt) {
          e.preventDefault();
          
          let p = markOrInlineFmt.closest('p, li, h1, h2, h3, div');
          if (p === ta) {
            p = null;
          }
          const pBlock = p || markOrInlineFmt;
          
          // Find everything after the caret inside pBlock
          const nextRange = range.cloneRange();
          nextRange.selectNodeContents(pBlock);
          nextRange.setStart(range.endContainer, range.endOffset);
          const fragment = nextRange.extractContents();
          
          // Re-create next block
          const isInlineBlock = /^(MARK|CODE|STRONG|EM|STRIKE|U|A)$/i.test(pBlock.tagName);
          const nextBlockTag = isInlineBlock ? 'P' : pBlock.tagName;
          const nextBlock = document.createElement(nextBlockTag);
          nextBlock.appendChild(fragment);
          
          // Clean up empty formatting elements in the new block
          const inlineTags = nextBlock.querySelectorAll('mark, code, strong, em, strike, u, a');
          inlineTags.forEach(tagEl => {
            if (tagEl.textContent === '') {
              tagEl.remove();
            }
          });
          
          if (nextBlock.innerHTML.trim() === '') {
            nextBlock.innerHTML = '<br>';
          }
          
          pBlock.parentNode?.insertBefore(nextBlock, pBlock.nextSibling);
          
          // Place caret at start of nextBlock
          const newRange = document.createRange();
          newRange.selectNodeContents(nextBlock);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          nextBlock.focus();
          
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }

        // 3. Enter inside quote (blockquote)
        const blockquote = node?.closest?.('blockquote');
        if (blockquote) {
          // If the blockquote contains only an empty line or is empty, convert it to standard paragraph
          if ((blockquote.textContent || '').trim() === '') {
            e.preventDefault();
            const p = document.createElement('p');
            p.innerHTML = '<br>';
            blockquote.parentNode?.replaceChild(p, blockquote);
            
            const newRange = document.createRange();
            newRange.selectNodeContents(p);
            newRange.collapse(true);
            selection.removeAllRanges();
            selection.addRange(newRange);
            p.focus();
            
            ta.dispatchEvent(new Event('input', { bubbles: true }));
            return;
          }
        }

        // 4. Enter inside a header element -> split/end the format (make the next block a <p>)
        const header = node?.closest?.('h1, h2, h3, h4, h5, h6');
        if (header && ta.contains(header)) {
          e.preventDefault();
          if (!range.collapsed) {
            range.deleteContents();
          }
          
          // Find everything after the caret inside the header
          const nextRange = range.cloneRange();
          nextRange.selectNodeContents(header);
          nextRange.setStart(range.endContainer, range.endOffset);
          const fragment = nextRange.extractContents();
          
          // The next block should be a <p> (format to text)
          const nextBlock = document.createElement('p');
          nextBlock.appendChild(fragment);
          
          if (nextBlock.innerHTML.trim() === '') {
            nextBlock.innerHTML = '<br>';
          }
          
          header.parentNode?.insertBefore(nextBlock, header.nextSibling);
          
          if (header.innerHTML.trim() === '') {
            header.innerHTML = '<br>';
          }
          
          // Place caret at start of nextBlock
          const newRange = document.createRange();
          newRange.selectNodeContents(nextBlock);
          newRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(newRange);
          nextBlock.focus();
          
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          updateToolbarActiveStates();
          return;
        }
      }
      return;
    }
    const taArea = ta as unknown as HTMLTextAreaElement;
    const val = taArea.value || '';
    const start = taArea.selectionStart || 0;
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = val.indexOf('\n', start);
    const lineEnd = (lineEndIdx === -1) ? val.length : lineEndIdx;
    const lineText = val.slice(lineStart, lineEnd);

    const ul = lineText.match(/^(\s*)([-*+])(\s+)(.*)$/);
    if (ul) {
      e.preventDefault();
      const indent = ul[1] || '';
      const marker = ul[2];
      const after = ul[4] || '';
      if (after.trim() === '') {
        const insert = '\n' + indent;
        const newVal = val.slice(0, start) + insert + val.slice(taArea.selectionEnd || 0);
        taArea.value = newVal;
        const pos = start + insert.length;
        taArea.selectionStart = taArea.selectionEnd = pos;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      } else {
        const insert = '\n' + indent + marker + ' ';
        const newVal = val.slice(0, start) + insert + val.slice(taArea.selectionEnd || 0);
        taArea.value = newVal;
        const pos = start + insert.length;
        taArea.selectionStart = taArea.selectionEnd = pos;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
    }

    const ol = lineText.match(/^(\s*)(\d+)\.(\s*)(.*)$/);
    if (ol) {
      e.preventDefault();
      const indent = ol[1] || '';
      const num = parseInt(ol[2], 10) || 0;
      const after = ol[4] || '';
      if (after.trim() === '') {
        const insert = '\n' + indent;
        const newVal = val.slice(0, start) + insert + val.slice(taArea.selectionEnd || 0);
        taArea.value = newVal;
        const pos = start + insert.length;
        taArea.selectionStart = taArea.selectionEnd = pos;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      } else {
        const next = num + 1;
        const insert = '\n' + indent + next + '. ';
        const newVal = val.slice(0, start) + insert + val.slice(taArea.selectionEnd || 0);
        taArea.value = newVal;
        const pos = start + insert.length;
        taArea.selectionStart = taArea.selectionEnd = pos;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
    }
  }
}
// Legacy split-view stubs (retained for backward compatibility)
let paneEditorOn = true;
let panePreviewOn = false;
function applyNotePaneSessionWidth(): void {}
function togglePane(): void {}
function _initNotePaneResizeHandle(): void {}

if (typeof window !== 'undefined') {
  window.togglePane = togglePane;
  window.applyNotePaneSessionWidth = applyNotePaneSessionWidth;
  window.initNotePaneResizeHandle = _initNotePaneResizeHandle;
  overlayWin().insertMd = formatRichText;
  overlayWin().saveCurrentNote = saveCurrentNote;
  overlayWin().zoomEditor = zoomEditor;
  overlayWin().toggleDecision = toggleDecision;
}
// ═══ Tag Editor ═══
const TAG_CSS: Record<string, string>  = { group:'group-tag', major:'major-tag', topic:'topic-tag', extra:'extra-tag' };
const TAG_BG: Record<string, string>   = { group:'#bfdbfe', major:'#fde68a', topic:'#bbf7d0', extra:'#e5e7eb' };
const TAG_TEXT: Record<string, string> = { group:'#1d4ed8', major:'#9a3412', topic:'#166534', extra:'#111827' };

const _tagChangeListeners = new WeakMap<HTMLElement, EventListener>();
const _tagClickListeners = new WeakMap<HTMLElement, EventListener>();

function populateTagEditor(
  containerId: string,
  tags: readonly string[] | null | undefined,
  type: string,
  onChange: EventListener | null = null
): void {
  const el  = getContainerElement(containerId);
  if (!el) return;
  const css = TAG_CSS[type] || 'extra-tag';
  el.innerHTML = '';

  // ── input element ──────────────────────────────────────────────────────────
  const input = document.createElement('input');
  input.className   = 'tag-add';
  input.placeholder = t('common.addTagPlaceholder');
  input.title = t('common.clickAndTypeToAddTag');

  if (onChange) {
    const prevChange = _tagChangeListeners.get(el);
    if (prevChange) {
      el.removeEventListener('tagchange', prevChange);
    }
    _tagChangeListeners.set(el, onChange);
    el.addEventListener('tagchange', onChange);
  }

  const prevClick = _tagClickListeners.get(el);
  if (prevClick) {
    el.removeEventListener('click', prevClick);
  }
  const clickListener: EventListener = () => input.focus();
  _tagClickListeners.set(el, clickListener);
  el.addEventListener('click', clickListener);

  (Array.isArray(tags) ? tags : []).forEach(tag => {
    let cls = css;
    const todoCls = getTodoClassForTag(tag);
    if (todoCls) cls += ' ' + todoCls;
    addTagPill(el, tag, type, cls, false);
  });

  const bg   = TAG_BG[type]   || TAG_BG.extra;
  const fg   = TAG_TEXT[type] || TAG_TEXT.extra;
  let dropdown: HTMLElement | null = null;

  // ── dropdown renderer ──────────────────────────────────────────────────────
  function renderDropdown(filter: string): void {
    if (!el) return;
    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.className = 'tag-suggest-dropdown';
      document.body.appendChild(dropdown);
    }
    dropdown.innerHTML  = '';

    const isPlanner = containerId.startsWith('pe-') || containerId.startsWith('inspector-');
    const groupContainerId = isPlanner ? (containerId.startsWith('pe-') ? 'pe-group-tags' : 'inspector-group-tags') : 'editor-group';
    const majorContainerId = isPlanner ? (containerId.startsWith('pe-') ? 'pe-major-tags' : 'inspector-major-tags') : 'editor-major';
    const topicContainerId = isPlanner ? (containerId.startsWith('pe-') ? 'pe-topic-tags' : 'inspector-topic-tags') : 'editor-topic';
    const extraContainerId = isPlanner ? null : 'editor-extra';

    const selectedGroups = groupContainerId && getContainerElement(groupContainerId) ? readTagEditor(groupContainerId) : [];
    const selectedMajors = majorContainerId && getContainerElement(majorContainerId) ? readTagEditor(majorContainerId) : [];
    const selectedTopics = topicContainerId && getContainerElement(topicContainerId) ? readTagEditor(topicContainerId) : [];
    const selectedExtras = extraContainerId && getContainerElement(extraContainerId) ? readTagEditor(extraContainerId) : [];

    const otherSelectedTags = [
      ...selectedGroups,
      ...selectedMajors,
      ...selectedTopics,
      ...selectedExtras
    ];

    const associatedTags = new Set<string>();
    if (isPlanner) {
      const todoId = (getContainerElement('pe-todo-id') as HTMLInputElement | null)?.value;
      if (todoId && typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
        const todoObj = todosManifest.find(td => td && String(td.id) === String(todoId));
        if (todoObj) {
          if (todoObj.major_topic) associatedTags.add(String(todoObj.major_topic).trim().toLowerCase());
          if (Array.isArray(todoObj.major_topic_tags)) todoObj.major_topic_tags.forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
          if (Array.isArray(todoObj.group_tags)) todoObj.group_tags.forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
          if (Array.isArray(todoObj.topic_tags)) todoObj.topic_tags.forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
        }
      }
      const mainNoteId = (getContainerElement('pe-note-id') as HTMLInputElement | null)?.value;
      const linkedNoteIdsRaw = (getContainerElement('pe-linked-note-ids') as HTMLInputElement | null)?.value || '';
      const noteIds = [mainNoteId, ...linkedNoteIdsRaw.split(',')].map(v => String(v || '').trim()).filter(Boolean);
      if (noteIds.length && typeof manifest !== 'undefined' && Array.isArray(manifest)) {
        manifest.forEach(n => {
          if (n && noteIds.includes(String(n.id))) {
            (n.group_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
            (n.major_topic_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
            (n.topic_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
            (n.extra_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
          }
        });
      }
    } else if (typeof currentNote !== 'undefined' && currentNote) {
      (currentNote.group_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
      (currentNote.major_topic_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
      (currentNote.topic_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));
      (currentNote.extra_tags || []).forEach(tg => associatedTags.add(String(tg).trim().toLowerCase()));

      if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
        todosManifest.forEach(td => {
          if (td && (td.noteId === currentNote?.id || td.notePath === currentNote?.path)) {
            if (td.major_topic) associatedTags.add(String(td.major_topic).trim().toLowerCase());
            (td.major_topic_tags || []).forEach(x => associatedTags.add(String(x).trim().toLowerCase()));
            (td.group_tags || []).forEach(x => associatedTags.add(String(x).trim().toLowerCase()));
            (td.topic_tags || []).forEach(x => associatedTags.add(String(x).trim().toLowerCase()));
          }
        });
      }
    }

    let activeTitle = '';
    if (isPlanner) {
      activeTitle = (getContainerElement('pe-title') as HTMLInputElement | null)?.value || '';
    } else {
      activeTitle = getTitleInputElement()?.value
        || (typeof currentNote !== 'undefined' && currentNote ? (currentNote.title || '') : '')
        || '';
    }

    const assigned = readTagEditor(containerId);
    const all = [...new Set([...knownTagsForType(type), ...(assigned || [])])];
    const scores: Record<string, number> = typeof window.computeTagScores === 'function'
      ? window.computeTagScores({
          type,
          candidates: all,
          title: activeTitle,
          selectedTags: otherSelectedTags,
          associatedTags,
          manifest: typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest : [],
          todosManifest: typeof todosManifest !== 'undefined' && Array.isArray(todosManifest) ? todosManifest : []
        })
      : {};

    function localNoteHasTag(n: OverlayNoteRecord, tag: string): boolean {
      if (typeof window.noteHasTag === 'function') return window.noteHasTag(n, tag);
      const lower = String(tag).toLowerCase();
      const check = (arr: readonly string[] | undefined) => (arr || []).some(tg => String(tg).toLowerCase() === lower);
      return check(n.group_tags) || check(n.major_topic_tags) || check(n.topic_tags) || check(n.extra_tags);
    }

    function suggestionMatches(tag: string): boolean {
      if (!otherSelectedTags.length) return false;
      const lowerTag = String(tag).toLowerCase();
      return manifest.some(n => {
        const tagsOfThisType = type === 'group'
          ? (n.group_tags || [])
          : type === 'major'
            ? (n.major_topic_tags || [])
            : type === 'topic'
              ? (n.topic_tags || [])
              : (n.extra_tags || []);
        const hasTagOfType = tagsOfThisType.some(tg => String(tg).toLowerCase() === lowerTag);
        if (!hasTagOfType) return false;
        return otherSelectedTags.every(o => localNoteHasTag(n, o));
      });
    }

    const isWs = (tg: string): boolean => (typeof isWorkstreamTag === 'function' ? isWorkstreamTag(tg) : ((typeof window !== 'undefined' && typeof window.isWorkstreamTag === 'function') ? window.isWorkstreamTag(tg) : false));

    function sortScoredTags(arr: string[]): string[] {
      return [...arr].sort((a, b) => {
        const scoreA = scores[a] || 0;
        const scoreB = scores[b] || 0;
        if (scoreB !== scoreA) {
          return scoreB - scoreA;
        }
        if (type === 'major') {
          const wsA = isWs(a);
          const wsB = isWs(b);
          if (wsA && !wsB) return -1;
          if (!wsA && wsB) return 1;
        }
        return a.localeCompare(b);
      });
    }

    function sortTagsWithWorkstream(arr: string[]): string[] {
      if (type !== 'major') return arr;
      return [...arr].sort((a, b) => {
        const wsA = isWs(a);
        const wsB = isWs(b);
        if (wsA && !wsB) return -1;
        if (!wsA && wsB) return 1;
        return a.localeCompare(b);
      });
    }

    const fl       = (filter || '').toLowerCase();
    let yes        = all.filter(tg =>  assigned.includes(tg) && (!fl || tg.toLowerCase().includes(fl)));
    const unassigned = all.filter(tg => !assigned.includes(tg) && (!fl || tg.toLowerCase().includes(fl)));

    const inGroupSet = new Set(
      selectedGroups.length
        ? manifest
            .filter(n => (n.group_tags || []).some(g => selectedGroups.includes(g)))
            .flatMap(n => type === 'group' ? (n.group_tags||[]) : type === 'major' ? (n.major_topic_tags||[]) : type === 'topic' ? (n.topic_tags||[]) : (n.extra_tags||[]))
        : []
    );
    let inGroup = unassigned.filter(tg =>  inGroupSet.has(tg));
    let no      = unassigned.filter(tg => !inGroupSet.has(tg));

    yes = sortTagsWithWorkstream(yes);
    inGroup = sortScoredTags(inGroup);
    no = sortScoredTags(no);

    function makeChip(tag: string, isAssigned: boolean, extraClass?: string): HTMLElement {
      const tagScore = scores[tag] || 0;
      const isMatch = !isAssigned && (tagScore >= 20 || suggestionMatches(tag));
      const isAssociated = !isAssigned && (associatedTags.has(String(tag).trim().toLowerCase()) || tagScore >= 40);
      const isWorkstream = type === 'major' && isWs(tag);

      if (typeof window.makeTagChip === 'function') {
        return window.makeTagChip(tag, {
          isAssigned,
          extraClass,
          isMatch,
          isAssociated,
          isWorkstream,
          bg,
          fg,
          onRemove: (tName: string) => {
            if (!el) return;
            const pill = [...el.querySelectorAll<HTMLElement>('.tag-pill')].find(p => p.dataset.tag === tName);
            if (pill) {
              pill.remove();
              el.dispatchEvent(new CustomEvent('tagchange'));
            }
            input.value = '';
            updateTodoButtonsState();
            renderDropdown('');
          },
          onSelect: (tName: string) => {
            if (!el) return;
            if (!readTagEditor(containerId).includes(tName)) addTagPill(el, tName, type, css);
            input.value = '';
            updateTodoButtonsState();
            renderDropdown('');
          }
        });
      }

      const chip       = document.createElement('button');
      chip.type        = 'button';

      let cls = 'tag-suggest-chip ' + (isAssigned ? 'assigned' : (extraClass || 'suggestion'));
      if (isMatch) cls += ' matching-highlight';
      if (isAssociated) cls += ' associated-highlight';
      if (isWorkstream) cls += ' workstream-tag';

      chip.className   = cls;
      chip.textContent = (isAssigned ? '✓ ' : '') + tag;
      chip.style.background = bg;
      chip.style.color      = fg;
      chip.title = isAssigned ? t('common.clickToRemoveTag', { tag }) : t('common.clickToAddTag', { tag });
      const handleTrigger = (e: Event) => {
        e.preventDefault();
        if (!el) return;
        if (isAssigned) {
          const pill = [...el.querySelectorAll<HTMLElement>('.tag-pill')].find(p => p.dataset.tag === tag);
          if (pill) {
            pill.remove();
            el.dispatchEvent(new CustomEvent('tagchange'));
          }
        } else {
          if (!readTagEditor(containerId).includes(tag)) addTagPill(el, tag, type, css);
        }
        input.value = '';
        updateTodoButtonsState();
        renderDropdown('');
      };
      chip.addEventListener('pointerdown', handleTrigger);
      chip.addEventListener('mousedown', handleTrigger);
      return chip;
    }

    function addSection(label: string, items: string[], isAssigned: boolean, extraClass?: string): void {
      if (!items.length || !dropdown) return;
      const sec = document.createElement('div');
      sec.className   = 'tag-suggest-section';
      sec.textContent = label;
      dropdown.appendChild(sec);
      const row = document.createElement('div');
      row.className   = 'tag-suggest-chips';
      items.forEach(tg => row.appendChild(makeChip(tg, isAssigned, extraClass)));
      dropdown.appendChild(row);
    }

    addSection(t('common.assigned'), yes, true);
    addSection(t('common.inThisGroup'), inGroup, false, 'in-group');
    addSection(t('common.other'), no, false);

    if (!yes.length && !inGroup.length && !no.length) {
      const em = document.createElement('div');
      em.className   = 'tag-suggest-empty';
      em.textContent = fl ? t('common.pressEnterToAdd', { value: filter }) : t('common.noExistingTagsYet');
      dropdown.appendChild(em);
    }

    if (typeof window.positionTagDropdown === 'function') {
      window.positionTagDropdown(dropdown, el);
    } else {
      const rect = el.getBoundingClientRect();
      const dropdownHeight = dropdown.offsetHeight || 180;
      const spaceBelow = window.innerHeight - rect.bottom;
      
      if (spaceBelow < dropdownHeight && rect.top > dropdownHeight) {
        dropdown.style.top = (rect.top - dropdownHeight - 4) + 'px';
      } else {
        dropdown.style.top = (rect.bottom + 4) + 'px';
      }
      dropdown.style.left = rect.left + 'px';
    }
  }

  function closeDropdown(): void {
    if (dropdown) { dropdown.remove(); dropdown = null; }
  }

  // ── input event listeners ───────────────────────────────────────────────
  input.addEventListener('focus',  () => renderDropdown(input.value.trim()));
  input.addEventListener('input',  () => renderDropdown(input.value.trim()));
  input.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      let val = input.value.replace(/,$/, '').trim();
      if (val) {
        const lowerVal = val.toLowerCase();
        const existing = knownTagsForType(type).find(tg => String(tg).toLowerCase() === lowerVal);
        if (existing) val = existing;
        if (!readTagEditor(containerId).includes(val)) {
          addTagPill(el, val, type, css);
          input.value = '';
          updateTodoButtonsState();
          if (dropdown) renderDropdown('');
        }
      }
    } else if (e.key === 'Backspace' && !input.value) {
      const pills = el.querySelectorAll<HTMLElement>('.tag-pill');
      if (pills.length) {
        const last = pills[pills.length - 1];
        const tagText = last.dataset.tag || (last.textContent || '').replace(/×$/, '').trim();
        last.remove();
        input.value = tagText;
        input.select();
        el.dispatchEvent(new CustomEvent('tagchange'));
        renderDropdown(input.value.trim());
      }
      updateTodoButtonsState();
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  });
  input.addEventListener('blur', () => {
    setTimeout(() => {
      let val = input.value.trim();
      if (val) {
        const lowerVal = val.toLowerCase();
        const existing = knownTagsForType(type).find(tg => String(tg).toLowerCase() === lowerVal);
        if (existing) val = existing;
        if (!readTagEditor(containerId).includes(val)) {
          addTagPill(el, val, type, css);
          input.value = '';
          updateTodoButtonsState();
        }
      }
      closeDropdown();
    }, 200);
  });

  if (typeof el.appendChild === 'function') {
    el.appendChild(input);
  }
  updateTodoButtonsState();
}

function addTagPill(container: HTMLElement, text: string, type: string, css: string, triggerEvent = true): void {
  const pill = document.createElement('span');
  let finalCss = css || '';
  if (type === 'major' && typeof isWorkstreamTag === 'function' && isWorkstreamTag(text)) {
    if (!finalCss.includes('workstream-tag')) finalCss += ' workstream-tag';
  }
  if (typeof isTagFromWorkstream === 'function' && isTagFromWorkstream(text, type, container?.id)) {
    if (!finalCss.includes('tag-from-workstream')) finalCss += ' tag-from-workstream';
  }
  pill.className = `tag-pill tag ${finalCss}`.trim();
  pill.dataset.tag = text;
  const rm = document.createElement('button');
  rm.className = 'rm';
  rm.textContent = '×';
  rm.title = typeof t === 'function' ? t('common.clickToRemoveTag', { tag: text }) : 'Click to remove tag';
  const handleRemove = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
    pill.remove();
    container.dispatchEvent(new CustomEvent('tagchange'));
  };
  rm.addEventListener('click', handleRemove);
  rm.addEventListener('pointerdown', handleRemove);

  // Clicking the pill text pops it back into the input field to fix typos easily
  pill.title = typeof t === 'function' ? (t('common.clickToEditTag', { tag: text }) || 'Click to edit tag') : 'Click to edit tag';
  pill.addEventListener('click', (e: MouseEvent) => {
    if (e.target === rm) return;
    const input = container.querySelector<HTMLInputElement>('.tag-add');
    if (input) {
      pill.remove();
      input.value = text;
      input.focus();
      input.select();
      container.dispatchEvent(new CustomEvent('tagchange'));
    }
  });

  pill.appendChild(document.createTextNode(text + ' '));
  pill.appendChild(rm);
  const input = container.querySelector('.tag-add');
  container.insertBefore(pill, input || null);
  if (triggerEvent) {
    container.dispatchEvent(new CustomEvent('tagchange'));
  }
}

function readTagEditor(containerId: string): string[] {
  const el = getContainerElement(containerId);
  if (!el) return [];
  const pills = [...el.getElementsByClassName('tag-pill')] as HTMLElement[];
  const raw = pills.map(p => p.dataset.tag || (p.textContent || '').replace(/×$/, '').trim());
  return [...new Set(raw.filter(Boolean))];
}

function getDelegationCollaborators(options: { includeMe?: boolean } = {}): Array<{ id: string; label: string }> {
  const includeMe = options.includeMe === true;
  const records = (typeof getAllColleagueRecords === 'function')
    ? getAllColleagueRecords({ includeMe: true, includeHidden: false })
    : [];

  // Single source of truth: only the colleague DB records.
  return records
    .filter(rec => includeMe || rec.id !== 'me')
    .map(rec => ({ id: String(rec.id || ''), label: String(rec.label || rec.id || '') }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function normalizeCollaboratorSelection(value: string, options: { includeMe?: boolean; allowCreate?: boolean } = {}): { id: string; label: string } | null {
  const includeMe = options.includeMe === true;
  const allowCreate = options.allowCreate === true;
  const clean = String(value || '').trim();
  if (!clean) return includeMe ? { id: 'me', label: (typeof getCollaboratorDisplayName === 'function' ? getCollaboratorDisplayName('me') : '') || 'Me' } : null;

  const known = getDelegationCollaborators({ includeMe });
  const exactById = known.find(item => item.id === clean);
  if (exactById) return exactById;

  const exactByLabel = known.find(item => item.label.toLowerCase() === clean.toLowerCase());
  if (exactByLabel) return exactByLabel;

  const resolvedId = (typeof resolveColleagueId === 'function')
    ? resolveColleagueId(clean, { allowCreate, allowMe: includeMe })
    : '';
  if (resolvedId) {
    const label = typeof getColleagueLabelById === 'function'
      ? getColleagueLabelById(resolvedId, clean)
      : clean;
    return { id: resolvedId, label };
  }

  if (includeMe && isUserCollaborator(clean)) {
    return { id: 'me', label: (typeof getCollaboratorDisplayName === 'function' ? getCollaboratorDisplayName('me') : '') || 'Me' };
  }
  return null;
}

function readCollaboratorPicker(containerId: string): string {
  const el = getContainerElement(containerId);
  const pill = el ? (el.getElementsByClassName('tag-pill')[0] as HTMLElement | undefined) : undefined;
  if (!pill) return '';
  const directId = String(pill.dataset.colleagueId || '').trim();
  if (directId) return directId;
  const fallback = String(pill.dataset.tag || '').trim();
  if (!fallback) return '';
  if (typeof resolveColleagueId === 'function') {
    return resolveColleagueId(fallback, { allowCreate: false, allowMe: true }) || '';
  }
  return fallback;
}

function getCollaboratorPickerValue(containerId: string): string {
  return readCollaboratorPicker(containerId);
}

if (typeof window !== 'undefined') {
  window.readCollaboratorPicker = readCollaboratorPicker;
  window.getCollaboratorPickerValue = getCollaboratorPickerValue;
  window.populateCollaboratorPicker = populateCollaboratorPicker;
}

interface CollabPickerDropdownItem {
  type: 'unassigned' | 'colleague' | 'create';
  label: string;
  data?: { id: string; label: string };
  element?: HTMLElement;
}

function populateCollaboratorPicker(
  containerId: string,
  selectedOwner = '',
  options: {
    allowEmpty?: boolean;
    includeMe?: boolean;
    createOnType?: boolean;
    placeholder?: string;
    title?: string;
    onChange?: (nextOwnerId: string) => void;
  } = {}
): void {
  const el = getContainerElement(containerId);
  if (!el) return;
  const allowEmpty = options.allowEmpty === true;
  const includeMe = options.includeMe !== false;
  const createOnType = options.createOnType !== false;
  const onChange = typeof options.onChange === 'function' ? options.onChange : null;
  const getCurrentCollaborators = () => getDelegationCollaborators({ includeMe });
  const selected = normalizeCollaboratorSelection(selectedOwner, { includeMe, allowCreate: false })
    || (!allowEmpty ? normalizeCollaboratorSelection('me', { includeMe, allowCreate: false }) : null);

  el.innerHTML = '';
  let dropdown: HTMLElement | null = null;
  let activeIndex = -1;
  let dropdownItems: CollabPickerDropdownItem[] = [];

  const notify = () => {
    const value = readCollaboratorPicker(containerId);
    if (onChange) onChange(value || '');
  };

  function setSelection(value: string, setOptions: { allowCreate?: boolean } = {}): void {
    if (!el) return;
    const normalized = normalizeCollaboratorSelection(value, {
      includeMe,
      allowCreate: setOptions.allowCreate === true && createOnType,
    });
    [...el.querySelectorAll('.tag-pill')].forEach(pill => pill.remove());
    if (normalized && (includeMe || normalized.id !== 'me')) {
      const pill = document.createElement('span');
      pill.className = 'tag-pill tag topic-tag';
      pill.dataset.tag = normalized.label;
      pill.dataset.colleagueId = normalized.id;
      const rm = document.createElement('button');
      rm.className = 'rm';
      rm.textContent = '×';
      rm.title = t('common.removeTag', { tag: normalized.label });
      rm.addEventListener('click', (e: MouseEvent) => {
        e.stopPropagation();
        pill.remove();
        notify();
      });
      pill.appendChild(document.createTextNode(normalized.label + ' '));
      pill.appendChild(rm);
      el.insertBefore(pill, inputWrap);
    }
    input.value = '';
    updateGhostText('');
    notify();
  }

  function closeDropdown(): void {
    if (dropdown) {
      dropdown.remove();
      dropdown = null;
    }
    activeIndex = -1;
    dropdownItems = [];
  }

  const getSortedMatches = (filterRaw = '') => {
    const filter = String(filterRaw || '').trim().toLowerCase();
    const collaborators = getCurrentCollaborators();
    if (!filter) return collaborators;
    const filtered = collaborators.filter(item => item.label.toLowerCase().includes(filter));
    return filtered.sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(filter);
      const bStarts = b.label.toLowerCase().startsWith(filter);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      return a.label.localeCompare(b.label);
    });
  };

  const getTabCandidate = (query: string) => {
    const clean = String(query || '').trim().toLowerCase();
    if (!clean) return null;
    const sorted = getSortedMatches(clean);
    return sorted[0] || null;
  };

  const updateGhostText = (filterVal = '', overrideLabel: string | null = null): void => {
    const typed = String(filterVal || '');
    const clean = typed.trim().toLowerCase();
    const targetLabel = overrideLabel || (clean ? getTabCandidate(clean)?.label : null);

    if (!clean || !targetLabel) {
      ghostPrefix.textContent = '';
      ghostSuffix.textContent = '';
      ghostBadge.style.display = 'none';
      return;
    }

    if (targetLabel.toLowerCase().startsWith(clean)) {
      ghostPrefix.textContent = typed;
      ghostSuffix.textContent = targetLabel.slice(clean.length);
      ghostBadge.style.display = 'inline-flex';
    } else {
      ghostPrefix.textContent = typed;
      ghostSuffix.textContent = ` (${targetLabel})`;
      ghostBadge.style.display = 'inline-flex';
    }
  };

  const updateActiveHighlight = (): void => {
    dropdownItems.forEach((it, idx) => {
      if (!it.element) return;
      const isAct = idx === activeIndex;
      it.element.classList.toggle('tab-candidate', isAct);
      it.element.classList.toggle('active', isAct);
      const hint = it.element.querySelector<HTMLElement>('.tag-tab-hint');
      if (hint) hint.style.display = isAct ? 'inline-flex' : 'none';
      else if (isAct && it.type === 'colleague') {
        const tabHint = document.createElement('kbd');
        tabHint.className = 'tag-tab-hint';
        tabHint.textContent = `${t('common.tabKey') || 'Tab'} ⇥`;
        it.element.appendChild(tabHint);
      }
    });

    if (activeIndex >= 0 && dropdownItems[activeIndex]) {
      const activeIt = dropdownItems[activeIndex];
      activeIt.element?.scrollIntoView({ block: 'nearest' });
      updateGhostText(input.value, activeIt.label);
    } else {
      updateGhostText(input.value);
    }
  };

  function renderDropdown(filterRaw = ''): void {
    if (!el) return;
    const filter = String(filterRaw || '').trim().toLowerCase();
    const currentId = readCollaboratorPicker(containerId);
    const collaborators = getCurrentCollaborators();
    const optionsList = getSortedMatches(filter);
    dropdownItems = [];

    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.className = 'tag-suggest-dropdown';
      document.body.appendChild(dropdown);
    }
    dropdown.innerHTML = '';

    const sec = document.createElement('div');
    sec.className = 'tag-suggest-section';
    sec.textContent = t('team.collaboratorsLabel') || 'Collaborators';
    dropdown.appendChild(sec);

    if (allowEmpty && !filter) {
      const row = document.createElement('div');
      row.className = 'tag-suggest-chips';
      const meBtn = document.createElement('button');
      meBtn.type = 'button';
      meBtn.className = 'tag-suggest-chip' + (!currentId ? ' assigned' : '');
      meBtn.textContent = t('team.unassignedLabel') || 'Unassigned';
      meBtn.addEventListener('mousedown', (e: MouseEvent) => {
        e.preventDefault();
        setSelection('');
        closeDropdown();
      });
      dropdownItems.push({
        type: 'unassigned',
        label: t('team.unassignedLabel') || 'Unassigned',
        element: meBtn
      });
      row.appendChild(meBtn);
      dropdown.appendChild(row);
    }

    if (optionsList.length) {
      const chips = document.createElement('div');
      chips.className = 'tag-suggest-chips';
      optionsList.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tag-suggest-chip' + (currentId === item.id ? ' assigned' : '');
        btn.textContent = item.label;
        btn.addEventListener('mousedown', (e: MouseEvent) => {
          e.preventDefault();
          setSelection(item.id);
          closeDropdown();
        });
        dropdownItems.push({
          type: 'colleague',
          data: item,
          label: item.label,
          element: btn
        });
        chips.appendChild(btn);
      });
      dropdown.appendChild(chips);
    }

    if (createOnType && filter && !collaborators.some(item => item.label.toLowerCase() === filter)) {
      const createBtn = document.createElement('button');
      createBtn.type = 'button';
      createBtn.className = 'tag-suggest-chip suggestion';
      createBtn.textContent = `+ ${filterRaw.trim()}`;
      createBtn.title = t('common.pressEnterToAdd', { value: filterRaw.trim() }) || `Create ${filterRaw.trim()}`;
      createBtn.addEventListener('mousedown', (e: MouseEvent) => {
        e.preventDefault();
        setSelection(filterRaw.trim(), { allowCreate: true });
        closeDropdown();
      });
      dropdownItems.push({
        type: 'create',
        label: filterRaw.trim(),
        element: createBtn
      });
      const createRow = document.createElement('div');
      createRow.className = 'tag-suggest-chips';
      createRow.style.marginTop = '4px';
      createRow.appendChild(createBtn);
      dropdown.appendChild(createRow);
    }

    if (!dropdownItems.length) {
      const empty = document.createElement('div');
      empty.className = 'tag-suggest-empty';
      empty.textContent = t('team.noKnownCollaborators') || 'No known collaborators.';
      dropdown.appendChild(empty);
      activeIndex = -1;
    } else {
      const bestIdx = dropdownItems.findIndex(it => it.type === 'colleague');
      activeIndex = bestIdx >= 0 ? bestIdx : 0;
      updateActiveHighlight();
    }

    const rect = el.getBoundingClientRect();
    const dropdownHeight = dropdown.offsetHeight || 180;
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow < dropdownHeight && rect.top > dropdownHeight) {
      dropdown.style.top = (rect.top - dropdownHeight - 4) + 'px';
    } else {
      dropdown.style.top = (rect.bottom + 4) + 'px';
    }
    dropdown.style.left = rect.left + 'px';
    dropdown.style.minWidth = Math.max(260, rect.width) + 'px';
  }

  const inputWrap = document.createElement('span');
  inputWrap.className = 'tag-input-wrap';

  const ghostSpan = document.createElement('span');
  ghostSpan.className = 'tag-ghost-text';
  ghostSpan.setAttribute('aria-hidden', 'true');

  const ghostPrefix = document.createElement('span');
  ghostPrefix.className = 'tag-ghost-prefix';

  const ghostSuffix = document.createElement('span');
  ghostSuffix.className = 'tag-ghost-suffix';

  const ghostBadge = document.createElement('kbd');
  ghostBadge.className = 'tag-ghost-tab-badge';
  ghostBadge.textContent = `${t('common.tabKey') || 'Tab'} ⇥`;
  ghostBadge.style.display = 'none';

  ghostSpan.appendChild(ghostPrefix);
  ghostSpan.appendChild(ghostSuffix);
  ghostSpan.appendChild(ghostBadge);

  const input = document.createElement('input');
  input.className = 'tag-add';
  input.placeholder = options.placeholder || (t('todo.todoOwnerPlaceholder') || 'Select collaborator...');
  input.title = options.title || (t('todo.clickToTypeOwner') || 'Select collaborator');

  inputWrap.appendChild(ghostSpan);
  inputWrap.appendChild(input);

  input.addEventListener('focus', () => renderDropdown(''));
  input.addEventListener('click', () => {
    updateGhostText(input.value);
    renderDropdown(input.value);
  });
  input.addEventListener('input', () => {
    updateGhostText(input.value);
    renderDropdown(input.value);
  });
  input.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeDropdown();
      updateGhostText('');
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      if (!dropdown || !dropdownItems.length) renderDropdown(input.value);
      if (dropdownItems.length > 0) {
        e.preventDefault();
        activeIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % dropdownItems.length;
        updateActiveHighlight();
      }
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      if (!dropdown || !dropdownItems.length) renderDropdown(input.value);
      if (dropdownItems.length > 0) {
        e.preventDefault();
        activeIndex = activeIndex < 0 ? dropdownItems.length - 1 : (activeIndex - 1 + dropdownItems.length) % dropdownItems.length;
        updateActiveHighlight();
      }
      return;
    }
    if (e.key === 'Tab') {
      const typed = input.value.trim();
      let chosen: CollabPickerDropdownItem | null = null;
      if (activeIndex >= 0 && dropdownItems[activeIndex]) {
        chosen = dropdownItems[activeIndex];
      } else if (typed) {
        const cand = getTabCandidate(typed);
        if (cand) chosen = { type: 'colleague', data: cand, label: cand.label };
        else if (createOnType) chosen = { type: 'create', label: typed };
      }

      if (chosen) {
        e.preventDefault();
        e.stopPropagation();
        if (chosen.type === 'colleague' && chosen.data) setSelection(chosen.data.id);
        else if (chosen.type === 'unassigned') setSelection('');
        else if (chosen.type === 'create') setSelection(chosen.label, { allowCreate: true });
        closeDropdown();
        return;
      }
      closeDropdown();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const typed = input.value.trim();
      let chosen: CollabPickerDropdownItem | null = null;
      if (activeIndex >= 0 && dropdownItems[activeIndex]) {
        chosen = dropdownItems[activeIndex];
      } else if (typed) {
        const cand = getTabCandidate(typed);
        if (cand) chosen = { type: 'colleague', data: cand, label: cand.label };
        else if (createOnType) chosen = { type: 'create', label: typed };
      }

      if (chosen) {
        if (chosen.type === 'colleague' && chosen.data) setSelection(chosen.data.id);
        else if (chosen.type === 'unassigned') setSelection('');
        else if (chosen.type === 'create') setSelection(chosen.label, { allowCreate: true });
      } else if (!typed && allowEmpty) {
        setSelection('');
      }
      closeDropdown();
    }
  });

  input.addEventListener('blur', () => {
    setTimeout(() => {
      const typed = input.value.trim();
      if (typed) {
        const cand = getTabCandidate(typed);
        if (cand) setSelection(cand.id);
        else if (createOnType) setSelection(typed, { allowCreate: true });
      }
      closeDropdown();
    }, 130);
  });

  el.appendChild(inputWrap);
  if (selected) setSelection(selected.id);
}

function getKnownCollaboratorRecords(options: { includeMe?: boolean; includeHidden?: boolean } = {}): Array<{ id: string; label: string }> {
  const includeMe = options.includeMe !== false;
  const includeHidden = options.includeHidden !== false;

  if (typeof getAllColleagueRecords === 'function') {
    return getAllColleagueRecords({ includeMe, includeHidden })
      .map(rec => ({
        id: String(rec.id || '').trim(),
        label: String(rec.label || rec.id || '').trim()
      }))
      .filter(rec => rec.label)
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  if (typeof getAllKnownCollaboratorNames === 'function') {
    return getAllKnownCollaboratorNames()
      .filter(Boolean)
      .map(label => ({ id: label, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  return [];
}

function resolveCollaboratorPickerEntry(
  value: string,
  options: { includeMe?: boolean; allowCreate?: boolean; allowEphemeral?: boolean; isExact?: boolean } = {}
): { id: string; label: string } | null {
  const includeMe = options.includeMe !== false;
  const allowCreate = options.allowCreate === true;
  const allowEphemeral = options.allowEphemeral === true;
  const clean = String(value || '').trim();
  if (!clean) return null;

  const known = getKnownCollaboratorRecords({ includeMe, includeHidden: true });
  const exactById = known.find(item => item.id === clean);
  if (exactById) return exactById;

  const exactByLabel = known.find(item => item.label.toLowerCase() === clean.toLowerCase());
  if (exactByLabel) return exactByLabel;

  const resolvedId = (typeof resolveColleagueId === 'function')
    ? resolveColleagueId(clean, { allowCreate, allowMe: includeMe })
    : '';
  if (resolvedId) {
    const label = typeof getColleagueLabelById === 'function'
      ? getColleagueLabelById(resolvedId, clean)
      : clean;
    return { id: resolvedId, label };
  }

  if (!options.isExact) {
    const prefixMatch = known.find(item => item.label.toLowerCase().startsWith(clean.toLowerCase()));
    if (prefixMatch && !allowCreate) return prefixMatch;

    const subMatch = known.find(item => item.label.toLowerCase().includes(clean.toLowerCase()));
    if (subMatch && !allowCreate) return subMatch;
  }

  if (allowCreate || allowEphemeral) return { id: clean, label: clean };
  return null;
}

function readCollaboratorMultiPicker(containerId: string): string[] {
  const el = getContainerElement(containerId);
  if (!el) return [];
  return ([...el.getElementsByClassName('tag-pill')] as HTMLElement[])
    .map(pill => String(pill.dataset.colleagueId || pill.dataset.tag || '').trim())
    .filter(Boolean);
}

function populateCollaboratorMultiPicker(
  containerId: string,
  selectedValues: string[] = [],
  options: {
    includeMe?: boolean;
    allowEmpty?: boolean;
    createOnType?: boolean;
    onChange?: (values: string[]) => void;
    placeholder?: string;
    title?: string;
  } = {}
): void {
  const el = getContainerElement(containerId);
  if (!el) return;

  const includeMe = options.includeMe !== false;
  const allowEmpty = options.allowEmpty === true;
  const createOnType = options.createOnType !== false;
  const onChange = typeof options.onChange === 'function' ? options.onChange : null;
  const placeholder = options.placeholder || (t('planner.addNewNamePlaceholder') || 'Add new name...');
  const title = options.title || (t('planner.peopleInputTitle') || t('common.typeOrClickSuggestion') || 'Type or click a suggestion');
  const selectedKeys = new Set<string>();
  let dropdown: HTMLElement | null = null;
  let activeIndex = -1;
  let dropdownItems: CollabPickerDropdownItem[] = [];
  let _tabNavigating = false;

  el.innerHTML = '';

  const notify = (): void => {
    if (onChange) onChange(readCollaboratorMultiPicker(containerId));
  };

  const closeDropdown = (): void => {
    if (dropdown) {
      dropdown.remove();
      dropdown = null;
    }
    activeIndex = -1;
    dropdownItems = [];
  };

  const getSortedMatches = (filterRaw = '') => {
    const filter = String(filterRaw || '').trim().toLowerCase();
    const known = getKnownCollaboratorRecords({ includeMe, includeHidden: true });
    if (!filter) {
      return [...known].sort((a, b) => {
        const aSel = selectedKeys.has(a.id || a.label.toLowerCase());
        const bSel = selectedKeys.has(b.id || b.label.toLowerCase());
        if (aSel !== bSel) return aSel ? 1 : -1;
        return a.label.localeCompare(b.label);
      });
    }
    const filtered = known.filter(item => item.label.toLowerCase().includes(filter));
    return filtered.sort((a, b) => {
      const aKey = a.id || a.label.toLowerCase();
      const bKey = b.id || b.label.toLowerCase();
      const aSel = selectedKeys.has(aKey);
      const bSel = selectedKeys.has(bKey);
      if (aSel !== bSel) return aSel ? 1 : -1;
      const aLower = a.label.toLowerCase();
      const bLower = b.label.toLowerCase();
      const aStarts = aLower.startsWith(filter);
      const bStarts = bLower.startsWith(filter);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      return a.label.localeCompare(b.label);
    });
  };

  const getTabCandidate = (query: string) => {
    const clean = String(query || '').trim().toLowerCase();
    if (!clean) return null;
    const sorted = getSortedMatches(clean);
    const unselected = sorted.find(item => !selectedKeys.has(item.id || item.label.toLowerCase()));
    if (unselected) return unselected;
    return sorted[0] || null;
  };

  const removeSelectionByKey = (key: string): void => {
    selectedKeys.delete(key);
    el.querySelectorAll<HTMLElement>('.tag-pill').forEach(pill => {
      const pillKey = String(pill.dataset.colleagueId || pill.dataset.tag || '').trim();
      if (pillKey === key) pill.remove();
    });
  };

  const inputWrap = document.createElement('span');
  inputWrap.className = 'tag-input-wrap';

  const ghostSpan = document.createElement('span');
  ghostSpan.className = 'tag-ghost-text';
  ghostSpan.setAttribute('aria-hidden', 'true');

  const ghostPrefix = document.createElement('span');
  ghostPrefix.className = 'tag-ghost-prefix';

  const ghostSuffix = document.createElement('span');
  ghostSuffix.className = 'tag-ghost-suffix';

  const ghostBadge = document.createElement('kbd');
  ghostBadge.className = 'tag-ghost-tab-badge';
  ghostBadge.textContent = `${t('common.tabKey') || 'Tab'} ⇥`;
  ghostBadge.style.display = 'none';

  ghostSpan.appendChild(ghostPrefix);
  ghostSpan.appendChild(ghostSuffix);
  ghostSpan.appendChild(ghostBadge);

  const input = document.createElement('input');
  input.className = 'tag-add';
  input.placeholder = placeholder;
  input.title = title;

  inputWrap.appendChild(ghostSpan);
  inputWrap.appendChild(input);

  const updateGhostText = (filterVal = '', overrideLabel: string | null = null): void => {
    const typed = String(filterVal || '');
    const clean = typed.trim().toLowerCase();
    const targetLabel = overrideLabel || (clean ? getTabCandidate(clean)?.label : null);

    if (!clean || !targetLabel) {
      ghostPrefix.textContent = '';
      ghostSuffix.textContent = '';
      ghostBadge.style.display = 'none';
      return;
    }

    if (targetLabel.toLowerCase().startsWith(clean)) {
      ghostPrefix.textContent = typed;
      ghostSuffix.textContent = targetLabel.slice(clean.length);
      ghostBadge.style.display = 'inline-flex';
    } else {
      ghostPrefix.textContent = typed;
      ghostSuffix.textContent = ` (${targetLabel})`;
      ghostBadge.style.display = 'inline-flex';
    }
  };

  const updateActiveHighlight = (): void => {
    dropdownItems.forEach((it, idx) => {
      if (!it.element) return;
      const isAct = idx === activeIndex;
      it.element.classList.toggle('tab-candidate', isAct);
      it.element.classList.toggle('active', isAct);
      const hint = it.element.querySelector<HTMLElement>('.tag-tab-hint');
      if (hint) {
        hint.style.display = isAct ? 'inline-flex' : 'none';
      } else if (isAct && it.type === 'colleague' && it.data && !selectedKeys.has(it.data.id || it.data.label.toLowerCase())) {
        const tabHint = document.createElement('kbd');
        tabHint.className = 'tag-tab-hint';
        tabHint.textContent = `${t('common.tabKey') || 'Tab'} ⇥`;
        tabHint.title = t('common.tabToAutofill', { name: it.label }) || `Press Tab to autofill ${it.label}`;
        it.element.appendChild(tabHint);
      }
    });

    if (activeIndex >= 0 && dropdownItems[activeIndex]) {
      const activeIt = dropdownItems[activeIndex];
      activeIt.element?.scrollIntoView({ block: 'nearest' });
      updateGhostText(input.value, activeIt.label);
    } else {
      updateGhostText(input.value);
    }
  };

  const addSelection = (value: string, { silent = false, isExact = false }: { allowCreate?: boolean; silent?: boolean; isExact?: boolean } = {}): boolean => {
    if (!el) return false;
    const normalized = resolveCollaboratorPickerEntry(value, {
      includeMe,
      allowCreate: false, // In multi-picker UI, defer DB creation until the form is saved
      allowEphemeral: createOnType,
      isExact,
    });
    if (!normalized) return false;

    const key = normalized.id || normalized.label.toLowerCase();
    if (selectedKeys.has(key)) return false;
    selectedKeys.add(key);

    const pill = document.createElement('span');
    pill.className = 'tag-pill tag topic-tag';
    pill.dataset.tag = normalized.label;
    pill.dataset.colleagueId = normalized.id;

    const rm = document.createElement('button');
    rm.className = 'rm';
    rm.type = 'button';
    rm.textContent = '×';
    rm.title = t('common.removeTag', { tag: normalized.label });
    rm.addEventListener('click', (e: MouseEvent) => {
      e.stopPropagation();
      removeSelectionByKey(key);
      notify();
    });

    // Clicking the pill text pops it back into the input field to fix typos easily
    pill.addEventListener('click', (e: MouseEvent) => {
      if (e.target === rm) return;
      const text = normalized.label;
      removeSelectionByKey(key);
      input.value = text;
      input.focus();
      input.select();
      notify();
      updateGhostText(input.value);
      renderDropdown(input.value);
    });

    pill.appendChild(document.createTextNode(`${normalized.label} `));
    pill.appendChild(rm);
    el.insertBefore(pill, inputWrap);
    if (!silent) notify();
    return true;
  };

  const renderDropdown = (filterRaw = ''): void => {
    if (!el) return;
    const filter = String(filterRaw || '').trim().toLowerCase();
    const known = getKnownCollaboratorRecords({ includeMe, includeHidden: true });
    const matches = getSortedMatches(filter);
    dropdownItems = [];

    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.className = 'tag-suggest-dropdown';
      document.body.appendChild(dropdown);
    }
    dropdown.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'tag-suggest-section';
    header.textContent = t('team.collaboratorsLabel') || 'Collaborators';
    dropdown.appendChild(header);

    const chips = document.createElement('div');
    chips.className = 'tag-suggest-chips';
    matches.forEach(item => {
      const itemKey = item.id || item.label.toLowerCase();
      const isSelected = selectedKeys.has(itemKey);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tag-suggest-chip${isSelected ? ' assigned' : ''}`;
      btn.textContent = `${isSelected ? '✓ ' : ''}${item.label}`;
      btn.title = isSelected
        ? t('common.removeTag', { tag: item.label })
        : (t('common.clickToAddTag', { tag: item.label }) || `Add ${item.label}`);

      dropdownItems.push({
        type: 'colleague',
        data: item,
        label: item.label,
        element: btn
      });

      btn.addEventListener('mousedown', (e: MouseEvent) => {
        e.preventDefault();
        if (isSelected) {
          removeSelectionByKey(itemKey);
          notify();
        } else {
          addSelection(item.id || item.label);
        }
        input.value = '';
        updateGhostText('');
        renderDropdown('');
      });
      chips.appendChild(btn);
    });

    if (chips.childElementCount > 0) {
      dropdown.appendChild(chips);
    }

    if (createOnType && filter && !known.some(item => item.label.toLowerCase() === filter)) {
      const createBtn = document.createElement('button');
      createBtn.type = 'button';
      createBtn.className = 'tag-suggest-chip suggestion';
      createBtn.textContent = `+ ${filterRaw.trim()}`;
      createBtn.title = t('common.pressEnterToAdd', { value: filterRaw.trim() }) || `Create ${filterRaw.trim()}`;
      createBtn.addEventListener('mousedown', (e: MouseEvent) => {
        e.preventDefault();
        addSelection(filterRaw.trim(), { allowCreate: false });
        input.value = '';
        updateGhostText('');
        closeDropdown();
      });
      dropdownItems.push({
        type: 'create',
        label: filterRaw.trim(),
        element: createBtn
      });
      const createRow = document.createElement('div');
      createRow.className = 'tag-suggest-chips';
      createRow.style.marginTop = '4px';
      createRow.appendChild(createBtn);
      dropdown.appendChild(createRow);
    }

    if (!dropdownItems.length) {
      const empty = document.createElement('div');
      empty.className = 'tag-suggest-empty';
      empty.textContent = filter
        ? (t('common.pressEnterToAdd', { value: filterRaw.trim() }) || `Press Enter to add "${filterRaw.trim()}"`)
        : (t('team.noKnownCollaborators') || 'No known collaborators.');
      dropdown.appendChild(empty);
      activeIndex = -1;
    } else {
      const bestIdx = dropdownItems.findIndex(it => it.type === 'colleague' && it.data && !selectedKeys.has(it.data.id || it.data.label.toLowerCase()));
      if (bestIdx >= 0) {
        activeIndex = bestIdx;
        updateActiveHighlight();
      } else {
        const anyColleagueIdx = dropdownItems.findIndex(it => it.type === 'colleague');
        if (anyColleagueIdx >= 0 && filter) {
          activeIndex = anyColleagueIdx;
          updateActiveHighlight();
        } else {
          activeIndex = -1;
          updateActiveHighlight();
        }
      }
    }

    const rect = el.getBoundingClientRect();
    const dropdownHeight = dropdown.offsetHeight || 180;
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow < dropdownHeight && rect.top > dropdownHeight) {
      dropdown.style.top = `${rect.top - dropdownHeight - 4}px`;
    } else {
      dropdown.style.top = `${rect.bottom + 4}px`;
    }
    dropdown.style.left = `${rect.left}px`;
    dropdown.style.minWidth = `${Math.max(260, rect.width)}px`;
  };

  input.addEventListener('focus', () => renderDropdown(''));
  input.addEventListener('click', () => {
    updateGhostText(input.value);
    renderDropdown(input.value);
  });
  input.addEventListener('input', () => {
    updateGhostText(input.value);
    renderDropdown(input.value);
  });
  input.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeDropdown();
      updateGhostText('');
      activeIndex = -1;
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      if (!dropdown || !dropdownItems.length) {
        renderDropdown(input.value);
      }
      if (dropdownItems.length > 0) {
        e.preventDefault();
        activeIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % dropdownItems.length;
        updateActiveHighlight();
      }
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      if (!dropdown || !dropdownItems.length) {
        renderDropdown(input.value);
      }
      if (dropdownItems.length > 0) {
        e.preventDefault();
        activeIndex = activeIndex < 0 ? dropdownItems.length - 1 : (activeIndex - 1 + dropdownItems.length) % dropdownItems.length;
        updateActiveHighlight();
      }
      return;
    }
    if (e.key === 'Backspace' && !input.value) {
      const pills = el.querySelectorAll<HTMLElement>('.tag-pill');
      const last = pills[pills.length - 1];
      if (last) {
        const text = String(last.dataset.tag || last.dataset.colleagueId || '').replace(/×$/, '').trim();
        removeSelectionByKey(String(last.dataset.colleagueId || last.dataset.tag || '').trim());
        input.value = text;
        input.focus();
        input.select();
        notify();
        updateGhostText(input.value);
        renderDropdown(input.value);
      }
      return;
    }
    if (e.key === 'Tab') {
      const typed = input.value.trim();
      let chosen: CollabPickerDropdownItem | null = null;

      if (activeIndex >= 0 && dropdownItems[activeIndex]) {
        chosen = dropdownItems[activeIndex];
      } else if (typed) {
        const cand = getTabCandidate(typed);
        if (cand) chosen = { type: 'colleague', data: cand, label: cand.label };
      }

      if (chosen && chosen.type === 'colleague' && chosen.data) {
        e.preventDefault();
        e.stopPropagation();
        const itemKey = chosen.data.id || chosen.data.label.toLowerCase();
        if (selectedKeys.has(itemKey)) {
          removeSelectionByKey(itemKey);
          notify();
        } else {
          addSelection(chosen.data.id || chosen.data.label);
        }
        input.value = '';
        updateGhostText('');
        closeDropdown();
        input.focus();
        return;
      } else if (chosen && chosen.type === 'create') {
        e.preventDefault();
        e.stopPropagation();
        addSelection(chosen.label, { allowCreate: false });
        input.value = '';
        updateGhostText('');
        closeDropdown();
        input.focus();
        return;
      }

      _tabNavigating = true;
      closeDropdown();
      updateGhostText('');
      return;
    }
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      e.stopPropagation();
      const typed = input.value.replace(/,$/, '').trim();
      let chosen: CollabPickerDropdownItem | null = null;

      if (activeIndex >= 0 && dropdownItems[activeIndex]) {
        chosen = dropdownItems[activeIndex];
      } else if (typed) {
        const cand = getTabCandidate(typed);
        if (cand) chosen = { type: 'colleague', data: cand, label: cand.label };
        else if (createOnType) chosen = { type: 'create', label: typed };
      }

      if (chosen) {
        if (chosen.type === 'colleague' && chosen.data) {
          const itemKey = chosen.data.id || chosen.data.label.toLowerCase();
          if (selectedKeys.has(itemKey)) {
            removeSelectionByKey(itemKey);
            notify();
          } else {
            addSelection(chosen.data.id || chosen.data.label);
          }
        } else if (chosen.type === 'create') {
          addSelection(chosen.label, { allowCreate: false });
        }
      } else if (!typed && allowEmpty) {
        notify();
      }

      input.value = '';
      updateGhostText('');
      closeDropdown();
      input.focus();
      return;
    }
  });

  input.addEventListener('blur', () => {
    setTimeout(() => {
      const typed = input.value.trim();
      if (typed && !_tabNavigating) {
        const cand = getTabCandidate(typed);
        if (cand) {
          addSelection(cand.id || cand.label, { allowCreate: false });
        } else {
          const resolved = resolveCollaboratorPickerEntry(typed, {
            includeMe,
            allowCreate: false,
            allowEphemeral: createOnType,
          });
          if (resolved) addSelection(resolved.id, { allowCreate: false });
        }
      }
      _tabNavigating = false;
      input.value = '';
      updateGhostText('');
      closeDropdown();
    }, 140);
  });

  el.appendChild(inputWrap);
  (Array.isArray(selectedValues) ? selectedValues : []).forEach(value => addSelection(value, { allowCreate: false, silent: true, isExact: true })); // "Tom" must not become "Tomas"
  notify();
  el.addEventListener('click', () => input.focus());
}

function todoTagText(level: string): string | null {
  if (!level) return null;
  if (level === 'High') return 'TODO HIGH';
  if (level === 'Medium') return 'TODO MED';
  if (level === 'WIP') return 'TODO WIP';
  if (level === 'Low') return 'TODO LOW';
  return null;
}

function getTodoMarkerState(marker: Element | null): { priority: string; status: string; rawPriority: string } {
  let rawPriority = marker?.getAttribute('data-todo-priority') || 'Medium';
  rawPriority = rawPriority.charAt(0).toUpperCase() + rawPriority.slice(1).toLowerCase();
  if (rawPriority === 'Med') rawPriority = 'Medium';
  if (rawPriority === 'Wip') rawPriority = 'WIP';
  
  const status = marker?.getAttribute('data-todo-status') || (rawPriority === 'WIP' ? 'WIP' : '');
  const priority = rawPriority === 'WIP'
    ? (marker?.getAttribute('data-todo-base-priority') || 'Medium')
    : rawPriority;
  return { priority, status, rawPriority };
}

async function toggleTodoPriority(level: string): Promise<void> {
  const containerId = 'editor-extra';
  const el = getContainerElement(containerId);
  if (!el) return;
  const desired = todoTagText(level);

  // If there's an active selection in the editor, wrap it as an inline todo marker
  const ta = getMainEditorElement();
  if (ta) ta.focus();
  try {
    const isRich = ta && ta.contentEditable === 'true';
    const sel = window.getSelection();
    const taInput = ta as unknown as HTMLTextAreaElement | null;
    const hasSelection = isRich
      ? !!(sel && sel.rangeCount && sel.toString().trim() !== '')
      : !!(taInput && taInput.selectionStart !== taInput.selectionEnd);
    if (hasSelection) {
      if (await wrapSelectionWithTodo(level)) { toast(t('common.selectionMarkedTodo', { level: level === 'WIP' ? t('todo.wip') : t(`todo.${level.toLowerCase()}`) })); return; }
    }
  } catch (e) { /* ignore selection errors */ }

  const existing = readTagEditor(containerId);
  const allTodoTags = ['TODO HIGH', 'TODO MED', 'TODO WIP', 'TODO LOW'];
  if (desired && existing.includes(desired)) {
    [...el.querySelectorAll<HTMLElement>('.tag-pill')].forEach(p => { if (p.dataset.tag === desired) p.remove(); });
    updateTodoButtonsState();
    return;
  }
  [...el.querySelectorAll<HTMLElement>('.tag-pill')].forEach(p => { if (p.dataset.tag && allTodoTags.includes(p.dataset.tag)) p.remove(); });
  const css = 'extra-tag ' + (level === 'High' ? 'todo-high' : level === 'Medium' ? 'todo-med' : level === 'WIP' ? 'todo-wip' : 'todo-low');
  if (desired) addTagPill(el, desired, 'extra', css);
  updateTodoButtonsState();
}

function updateTodoButtonsState(): void {
  const existing = readTagEditor('editor-extra');
  setNoteEditorUI('hasTodoTag', existing.some(tg => tg.startsWith('TODO ')));
}
async function toggleDecision(): Promise<void> {
  const ta = getMainEditorElement();
  if (ta) ta.focus();
  try {
    const isRich = ta && ta.contentEditable === 'true';
    const sel = window.getSelection();
    const taInput = ta as unknown as HTMLTextAreaElement | null;
    const hasSelection = isRich
      ? !!(sel && sel.rangeCount && sel.toString().trim() !== '')
      : !!(taInput && taInput.selectionStart !== taInput.selectionEnd);
    if (hasSelection) {
      if (await wrapSelectionWithDecision()) {
        toast(t('common.selectionMarkedDecision') || 'Selection marked as Decision');
        return;
      }
    } else {
      if (await wrapSelectionWithDecision()) {
        return;
      }
    }
  } catch (e) { console.error('Decision insertion failed:', e); }
}

async function wrapSelectionWithDecision(): Promise<boolean> {
  const ta = getMainEditorElement();
  if (!ta) return false;
  const isRich = ta.contentEditable === 'true';

  let range: Range | null = null;
  let selectedText = 'New Decision';
  let start: number | null = null;
  let end: number | null = null;

  if (isRich) {
    const selection = window.getSelection();
    if (selection && selection.rangeCount) {
      range = selection.getRangeAt(0).cloneRange();
      selectedText = range.toString().trim() || 'New Decision';
    }
  } else {
    const taInput = ta as unknown as HTMLTextAreaElement;
    start = taInput.selectionStart;
    end = taInput.selectionEnd;
  }

  const status = 'active';
  const badgeText = `!decision:${status}`;

  if (isRich) {
    if (!range) return false;
    const containerNode = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
      ? (range.commonAncestorContainer as Element)
      : range.commonAncestorContainer.parentElement;
    const existingDecWrapper = containerNode?.closest?.('.note-decision-wrapper');
    if (existingDecWrapper) {
      const textSpan = existingDecWrapper.querySelector<HTMLElement>('.note-decision-text');
      if (textSpan) {
        textSpan.focus();
        return true;
      }
    }
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }

    const span = document.createElement('span');
    span.className = 'note-decision-wrapper note-decision-draft';
    span.dataset.decisionStatus = status;
    span.dataset.decisionText = '';
    span.setAttribute('contenteditable', 'false');

    const badge = document.createElement('strong');
    badge.className = `pill-decision pill-decision-${status}`;
    badge.setAttribute('contenteditable', 'false');
    badge.textContent = badgeText;

    const textSpan = document.createElement('span');
    textSpan.className = 'note-decision-text';
    textSpan.setAttribute('contenteditable', 'true');
    textSpan.textContent = selectedText;

    span.appendChild(badge);
    span.appendChild(document.createTextNode(' '));
    span.appendChild(textSpan);

    range.deleteContents();
    range.insertNode(span);

    if (typeof window.focusAndSelectElementContents === 'function') {
      window.focusAndSelectElementContents(textSpan);
    } else {
      textSpan.focus();
    }

    ta.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    const taInput = ta as unknown as HTMLTextAreaElement;
    const s = start ?? 0;
    const e = end ?? 0;
    const template = `!decision:${status} "${selectedText}"`;
    const before = taInput.value.slice(0, s);
    const after = taInput.value.slice(e);
    taInput.value = before + template + after;
    taInput.selectionStart = s;
    taInput.selectionEnd = s + template.length;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return true;
}

async function wrapSelectionWithTodo(level: string): Promise<boolean> {
  const ta = getMainEditorElement();
  if (!ta) return false;
  const isRich = ta.contentEditable === 'true';
  const id = generateTodoId();

  let range: Range | null = null;
  let selectedText = 'New Todo';
  let start: number | null = null;
  let end: number | null = null;

  if (isRich) {
    const selection = window.getSelection();
    if (selection && selection.rangeCount) {
      range = selection.getRangeAt(0).cloneRange();
      selectedText = range.toString().trim() || 'New Todo';
    }
  } else {
    const taInput = ta as unknown as HTMLTextAreaElement;
    start = taInput.selectionStart;
    end = taInput.selectionEnd;
  }

  const statusAttr = level === 'WIP' ? 'WIP' : '';
  const priorityAttr = level === 'WIP' ? 'Medium' : (level || 'Medium');
  const imp = level === 'WIP' ? 'Medium' : priorityAttr;
  const impClass = imp.toLowerCase();
  const quadrant = priorityAttr === 'High' ? 'Q1' : priorityAttr === 'Low' ? 'Q3' : 'Q2';

  const date = formatLocalDateValue(new Date());
  const noteWs = (typeof currentNote !== 'undefined' && currentNote)
    ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
    : '';
  const todo: OverlayTodoRecord = {
    id: id,
    title: selectedText,
    priority: priorityAttr,
    status: statusAttr || undefined,
    eisenhowerQuadrant: quadrant,
    owner: 'me',
    noteId: (typeof currentNote !== 'undefined' && currentNote) ? currentNote.id || '' : '',
    noteTodoMarkerId: id,
    workstream: noteWs || '',
    major_topic_tags: noteWs ? [noteWs] : [],
    context: '',
    created: date,
    modified: date,
  };
  if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
    if (!todosManifest.some(td => td.id === id)) {
      addTodos(todo);
      if (typeof saveTodosManifest === 'function') {
        await saveTodosManifest();
      }
    }
  }

  if (isRich) {
    if (!range) return false;
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }

    const span = document.createElement('span');
    span.className = 'note-todo';
    span.dataset.todoId = id;
    span.dataset.todoPriority = priorityAttr;
    span.dataset.importance = imp;
    span.dataset.todoQuadrant = quadrant;
    if (statusAttr) span.dataset.todoStatus = statusAttr;
    span.setAttribute('contenteditable', 'false');

    const badge = document.createElement('span');
    badge.className = `note-todo-badge imp-${impClass}`;
    badge.setAttribute('contenteditable', 'false');
    badge.title = t('editor.importanceTitle', { level: imp });
    badge.textContent = `⚡ ${statusAttr === 'WIP' ? 'WIP' : imp.toUpperCase()}`;
    span.appendChild(badge);

    span.appendChild(document.createTextNode(' '));

    const textSpan = document.createElement('span');
    textSpan.className = 'note-todo-text';
    textSpan.setAttribute('contenteditable', 'true');
    textSpan.textContent = selectedText;

    span.appendChild(textSpan);

    range.deleteContents();
    range.insertNode(span);

    if (typeof window.focusAndSelectElementContents === 'function') {
      window.focusAndSelectElementContents(textSpan);
    } else {
      textSpan.focus();
    }

    ta.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    const taInput = ta as unknown as HTMLTextAreaElement;
    if (typeof start !== 'number' || typeof end !== 'number' || start === end) return false;
    const sel = taInput.value.slice(start, end);
    const todoSyntax = `{todo:${priorityAttr}:${id}${statusAttr ? `:${statusAttr}` : ''}|${sel}}`;
    const newVal = taInput.value.slice(0, start) + todoSyntax + taInput.value.slice(end);
    taInput.value = newVal;
    taInput.selectionStart = taInput.selectionEnd = start + todoSyntax.length;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // ensure extra tag present
  const containerId = 'editor-extra';
  const el = getContainerElement(containerId);
  const desired = todoTagText(level);
  if (el && desired && !readTagEditor(containerId).includes(desired)) {
    const css = 'extra-tag ' + (level === 'High' ? 'todo-high' : level === 'Medium' ? 'todo-med' : level === 'WIP' ? 'todo-wip' : 'todo-low');
    addTagPill(el, desired, 'extra', css);
  }
  updateTodoButtonsState();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof syncPreview === 'function') syncPreview();

  // Directly open the interactive todo overlay modal instead of old prompt dialog
  if (typeof openTodoOverlay === 'function') {
    setTimeout(() => {
      openTodoOverlay(id);
    }, 50);
  }

  return true;
}

async function createTodoFromMarker(todoId: string): Promise<void> {
  try {
    if (typeof currentNote === 'undefined' || !currentNote || !currentNote.path) { 
      const msg = (typeof t === 'function') ? t('common.noNoteSelected') : 'No note selected';
      toast(msg, true); return; 
    }
    const doc = new DOMParser().parseFromString(currentNote.originalHTML || '<!doctype html><html><head></head><body></body></html>', 'text/html');
    const marker = doc.querySelector(`[data-todo-id="${todoId}"]`);
    if (!marker) { 
      const msg = (typeof t === 'function') ? t('common.markerNotFound') : 'Marker not found';
      toast(msg, true); return; 
    }
    // Title should be the selected text (inner text). Description can be supplied via data-todo-desc
    const textSpan = marker.querySelector('.note-todo-text');
    const titleText = (typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(marker).slice(0, 120) : ((textSpan ? textSpan.textContent : marker.textContent) || '').replace(/^todo urgency:\s*(?:High|Medium|Low|Q1|Q2|Q3|Q4|\s*)*/i, '').trim().slice(0, 120);
    const descAttr = marker.getAttribute('data-todo-desc');
    const context = (descAttr && descAttr.trim()) ? descAttr.trim() : '';
    const markerState = getTodoMarkerState(marker);
    const date = formatLocalDateValue(new Date());
    const noteWs = (typeof currentNote !== 'undefined' && currentNote)
      ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
      : '';
    // Create manifest entry — use the marker's data-todo-id as the todo id
    const todo: OverlayTodoRecord = {
      id:               todoId,
      title:            titleText || `${typeof t === 'function' ? t('todo.newShort') : 'New Todo'} ${date}`,
      priority:         markerState.priority,
      status:           markerState.status || undefined,
      owner:            'me',
      noteId:           currentNote.id || '',
      noteTodoMarkerId: todoId,
      workstream:       noteWs || '',
      major_topic_tags: noteWs ? [noteWs] : [],
      context:          context,
      created:          date,
      modified:         date,
    };
    addTodos(todo);
    await saveTodosManifest();
    renderBoard();
    // Add extra-tags meta in note HTML
    const desiredTag = todoTagText(markerState.status === 'WIP' ? 'WIP' : markerState.priority);
    let meta = doc.querySelector('meta[name="extra-tags"]');
    if (!meta) {
      meta = doc.createElement('meta');
      meta.setAttribute('name', 'extra-tags');
      doc.head.appendChild(meta);
    }
    const existing = decodeTagListFromStorage(meta.getAttribute('content') || '');
    if (desiredTag && !existing.includes(desiredTag)) existing.push(desiredTag);
    meta.setAttribute('content', encodeTagListToStorage(existing));
    const newHTML = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
    await StorageAPI.writeNoteContent(currentNote.path, newHTML);
    changeNote(currentNote, {
      originalHTML: newHTML,
      mainHTML: doc.querySelector('main')?.innerHTML || currentNote.mainHTML,
    });
    upsertManifest(currentNote);
    await saveManifest();
    syncPreview();
    renderBoard();
    const msg = (typeof t === 'function') ? t('common.todoCreatedWithPriority', { priority: markerState.status === 'WIP' ? t('todo.wip') : t(`todo.${markerState.priority.toLowerCase()}`) }) : 'Todo created';
    toast(msg);
  } catch (e: unknown) { 
    const msg = (typeof t === 'function') ? t('common.createTodoFailed', { message: (e as { message?: string })?.message || String(e) }) : 'Failed to create todo';
    toast(msg, true); 
  }
}
async function openTodoFromMarker(todoId: string): Promise<void> {
  if (_uiRepo('refactor')?.get('isProposalsOpen')) {
    return;
  }
  let todo = getTodoById(todoId);
  if (!todo) {
    await createTodoFromMarker(todoId);
    todo = getTodoById(todoId);
  }
  if (todo) {
    await openTodoOverlay(todoId);
  }
}
window.openTodoFromMarker = openTodoFromMarker;

async function openTodoFileInModal(path: string): Promise<void> {
  try {
    const parts = path.split('/');
    if (parts.length < 3) { 
      const msg = (typeof t === 'function') ? t('common.invalidPath') : 'Invalid path';
      toast(msg, true); return; 
    }
    const priority = parts[1];
    const filename = parts.slice(2).join('/');
    await openTodoOverlay(filename, priority);
  } catch (e: unknown) { 
    const msg = (typeof t === 'function') ? t('common.couldNotOpenTodo', { message: (e as { message?: string })?.message || String(e) }) : 'Could not open todo';
    toast(msg, true); 
  }
}

async function markTodoDoneFromMarker(todoId: string): Promise<void> {
  try {
    if (typeof currentNote === 'undefined' || !currentNote || !currentNote.path) return;
    const todo = getTodoById(todoId);
    if (!todo) { 
      const msg = (typeof t === 'function') ? t('common.todoNotFoundManifest') : 'Todo not found in manifest';
      toast(msg, true); return; 
    }
    changeTodoPriority(todoId, 'Done');
    await saveTodosManifest();
    // Update span in the saved note
    const doc = new DOMParser().parseFromString(currentNote.originalHTML || '', 'text/html');
    const marker = doc.querySelector(`[data-todo-id="${todoId}"]`);
    if (marker) {
      marker.setAttribute('data-todo-priority', 'Done');
      marker.setAttribute('data-todo-original-priority', todo.originalPriority || todo.priority || '');
      if (todo.status === 'WIP') marker.setAttribute('data-todo-status', 'WIP');
      else marker.removeAttribute('data-todo-status');
      applyTodoPriorityToMarker(marker, 'Done', todo.originalPriority || todo.priority || '', todo.status || '');
      const newHTML = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
      await StorageAPI.writeNoteContent(currentNote.path, newHTML);
      changeNote(currentNote, {
        originalHTML: newHTML,
        mainHTML: doc.querySelector('main')?.innerHTML || currentNote.mainHTML,
      });
      upsertManifest(currentNote);
      await saveManifest();
      syncPreview();
    }
    toast((typeof t === 'function') ? t('common.todoMarkedDone') : 'Todo marked done');
  } catch(e: unknown) { 
    const msg = (typeof t === 'function') ? t('common.failed', { message: (e as { message?: string })?.message || String(e) }) : 'Failed';
    toast(msg, true); 
  }
}

// ─── Shared helpers for inline note-todo features ────────────────────────────

// Auto-create todos for any note-todo markers present in the saved note that
// don't yet have a corresponding todo in the todos manifest. Called after a
// final save when closing the overlay.
async function createMissingTodosForCurrentNote(): Promise<void> {
  if (typeof currentNote === 'undefined' || !currentNote || !currentNote.path) return;
  try {
    const activeHTML = getMainEditorElement()?.innerHTML || currentNote.mainHTML || currentNote.originalHTML || '';
    const doc = new DOMParser().parseFromString(`<div>${activeHTML}</div>`, 'text/html');
    const markers = doc.querySelectorAll('.note-todo[data-todo-id]');
    const newTodos: OverlayTodoRecord[] = [];
    let created = 0;
    for (const m of markers) {
      const id = m.getAttribute('data-todo-id');
      if (!id) continue;
      const title = ((typeof getTodoMarkerTitleText === 'function')
        ? getTodoMarkerTitleText(m).slice(0, 120)
        : ((typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(m.textContent || '') : (m.textContent || '').trim().slice(0, 120))) || `Todo ${formatLocalDateValue(new Date())}`;
      const descAttr = m.getAttribute('data-todo-desc');
      const context = (descAttr && descAttr.trim()) ? descAttr.trim() : ((typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(m).slice(0, 400) : (m.textContent || '').trim().slice(0, 400));
      const date = formatLocalDateValue(new Date());
      const markerState = getTodoMarkerState(m);
      
      const existing = getTodoById(id) || newTodos.find(td => td.id === id);
      if (existing) {
        let modified = false;
        if (title && existing.title !== title) {
          changeTodo(existing, { title });
          modified = true;
        }
        if (markerState.priority && existing.priority !== markerState.priority) {
          changeTodo(existing, { priority: markerState.priority });
          modified = true;
        }
        if (existing.status !== (markerState.status || undefined)) {
          changeTodo(existing, { status: markerState.status || undefined });
          modified = true;
        }
        if (modified) {
          changeTodo(existing, { modified: date });
          created++;
        }
        continue;
      }
      
      const noteWs = (typeof currentNote !== 'undefined' && currentNote)
        ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
        : '';
      const todo: OverlayTodoRecord = {
        id,
        title,
        priority: markerState.priority,
        status: markerState.status || undefined,
        owner: 'me',
        noteId: currentNote.id || '',
        noteTodoMarkerId: id,
        workstream: noteWs || '',
        major_topic_tags: noteWs ? [noteWs] : [],
        context,
        created: date,
        modified: date,
      };
      newTodos.push(todo);
      created++;
    }
    if (newTodos.length) addTodos(...newTodos);
    if (created) {
      await saveTodosManifest();
      renderBoard();
      const msg = (typeof t === 'function') ? t('common.todoCreatedFromMarkers', { count: created }) : `Created ${created} todos from markers`;
      toast(msg);
    }
  } catch (e) { console.error('createMissingTodosForCurrentNote failed', e); }
}


function applyTodoPriorityToMarker(marker: Element | null, priority: string, originalPriority = '', status = ''): void {
  if (!marker) return;
  marker.setAttribute('data-todo-priority', priority);
  if (status === 'WIP') marker.setAttribute('data-todo-status', 'WIP');
  else if (status === 'wont_do') marker.setAttribute('data-todo-status', 'wont_do');
  else marker.removeAttribute('data-todo-status');
  if (originalPriority) marker.setAttribute('data-todo-original-priority', originalPriority);
  else marker.removeAttribute('data-todo-original-priority');
  if (priority === 'Done') marker.classList.add('note-todo-done');
  else marker.classList.remove('note-todo-done');
  if (status === 'WIP') marker.classList.add('note-todo-wip');
  else marker.classList.remove('note-todo-wip');
  if (status === 'wont_do') marker.classList.add('note-todo-wontdo');
  else marker.classList.remove('note-todo-wontdo');
  const htmlMarker = marker as HTMLElement;
  if (!htmlMarker.title) htmlMarker.title = (typeof t === 'function' ? t('common.clickToOpenTodo') : '') || 'Click to open todo';

  const impBadge = marker.querySelector<HTMLElement>('.note-todo-badge[class*="imp-"]');
  if (impBadge) {
    const impClass = (priority || 'medium').toLowerCase();
    impBadge.className = `note-todo-badge imp-${impClass}`;
    impBadge.title = t('editor.importanceTitle', { level: priority });
    impBadge.textContent = `⚡ ${status === 'WIP' ? 'WIP' : (status === 'wont_do' ? "WON'T DO" : (priority || 'MEDIUM').toUpperCase())}`;
  }
}

function getTodoMarkerTitleText(marker: Element | null): string {
  if (!marker) return '';
  const textSpan = marker.querySelector('.note-todo-text');
  if (textSpan) {
    return (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(textSpan.textContent || '') : (textSpan.textContent || '').trim();
  }
  const clone = marker.cloneNode(true) as Element;
  clone.querySelectorAll('.note-todo-badge, .todo-urgency-label, .owner-tag, .inline-reassign-owner').forEach(el => el.remove());
  const raw = clone.textContent || '';
  return (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(raw) : raw.trim();
}
window.getTodoMarkerTitleText = getTodoMarkerTitleText;

// Update a note-todo span's text + priority inside a full note HTML string (disk)
function updateNoteTodoMarkerInHTML(html: string, todoId: string, newText: string, newPriority?: string, originalPriority = '', status = ''): string {
  if (!todoId) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const marker = doc.querySelector(`[data-todo-id="${CSS.escape(todoId)}"]`);
  if (!marker) return html;
  if (newText) {
    const cleanText = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(newText) : newText;
    const textSpan = marker.querySelector('.note-todo-text');
    if (textSpan) textSpan.textContent = cleanText;
    else marker.textContent = cleanText;
  }
  if (newPriority) applyTodoPriorityToMarker(marker, newPriority, originalPriority, status);
  return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
}

// Patch the opening tag of a note-todo span inside a raw markdown+html string (textarea)
function patchNoteSpanInText(text: string, todoId: string, { setAttr = {}, addClass = '' }: { setAttr?: Record<string, string>; addClass?: string } = {}): string {
  void addClass;
  const escapedId = todoId.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
  const re = new RegExp(`\\{todo:([a-zA-Z]+):(${escapedId})(?::([a-zA-Z_]+))?\\|([^\\}]+)\\}`, 'g');
  return text.replace(re, (_match, priority, id, status, contentText) => {
    const nextPriority = setAttr['data-todo-priority'] || priority;
    const nextStatus = setAttr['data-todo-status'] !== undefined ? setAttr['data-todo-status'] : (status || '');
    return `{todo:${nextPriority}:${id}${nextStatus ? `:${nextStatus}` : ''}|${contentText}}`;
  });
}
// Forward-sync: refresh span text + priority in a rendered container from the manifest
async function syncTodoMarkersFromDOM(container: HTMLElement | null): Promise<void> {
  if (!container) return;
  const markers = container.querySelectorAll<HTMLElement>('.note-todo[data-todo-id]');
  for (const m of markers) {
    const todoId = m.getAttribute('data-todo-id');
    if (!todoId) continue;
    const todo = getTodoById(todoId);
    if (!todo) continue;
    
    const cleanTitle = (typeof getCleanTaskTitle === 'function') ? getCleanTaskTitle(todo) : (todo.title || todoId);
    const textSpan = m.querySelector('.note-todo-text');
    if (textSpan) textSpan.textContent = cleanTitle;
    else m.textContent = cleanTitle;
    
    m.title = t('common.clickToOpenTodo');
    applyTodoPriorityToMarker(m, todo.priority || 'Medium', todo.originalPriority || '', todo.status || '');
  }
}

// Build the compact todo action bar DOM element from a HTML string
// isEditMode: true → actions operate on textarea content; false → operate on saved note
function buildTodoActionBarEl(htmlString: string | null | undefined, isEditMode: boolean): HTMLDivElement | null {
  const tmp = new DOMParser().parseFromString('<div>' + (htmlString || '') + '</div>', 'text/html');
  const markers = tmp.querySelectorAll('.note-todo');
  if (!markers.length) return null;

  const bar = document.createElement('div');
  bar.className = 'note-todo-bar';
  const lbl = document.createElement('span');
  lbl.className = 'note-todo-bar-label';
  lbl.textContent = t('todo.actionBarLabel');
  bar.appendChild(lbl);

  markers.forEach(m => {
    const id       = m.getAttribute('data-todo-id') || '';
    // Look up live state from manifest
    const todo     = id ? getTodoById(id) : null;
    const markerState = getTodoMarkerState(m);
    const priority = todo ? getTodoEffectivePriority(todo) : markerState.priority;
    const status = todo ? todo.status || markerState.status : markerState.status;
    const isDone   = todo ? todo.priority === 'Done' : (m.classList.contains('note-todo-done') || m.getAttribute('data-todo-priority') === 'Done');
    const rawText = todo ? (typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || '')) : getTodoMarkerTitleText(m);
    const text = ((typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(rawText) : (rawText || '')).slice(0, 70);
    const hasLinkedTodo = !!todo;
    const itemLabel = text || t('common.thisTodo');

    const item = document.createElement('span');
    item.className = 'note-todo-bar-item';
    item.title = hasLinkedTodo ? t('common.clickToOpenNamed', { value: itemLabel }) : t('common.clickToCreateNamed', { value: itemLabel });

    const qStr = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(todo) : priority;
    const badge = document.createElement('span');
    badge.className = `note-todo-badge p-${(isDone ? 'done' : status === 'WIP' ? 'wip' : priority).toLowerCase()}`;
    badge.textContent = isDone
      ? `${t('todo.done').toUpperCase()} · ${qStr}`
      : status === 'WIP'
        ? `${t('todo.wip')} · ${qStr}`
        : qStr;
    item.appendChild(badge);

    const textSpan = document.createElement('span');
    textSpan.textContent = text;
    item.appendChild(textSpan);

    if (isDone) {
      // nothing extra
    } else if (!hasLinkedTodo) {
      const btn = document.createElement('button');
      btn.className = 'note-todo-action-btn';
      btn.textContent = t('todo.createAction');
      btn.title = t('common.clickToCreateNamed', { value: itemLabel });
      btn.onclick = () => isEditMode ? createTodoFromMarkerEditMode(id) : createTodoFromMarker(id);
      item.appendChild(btn);
    } else {
      const btnOpen = document.createElement('button');
      btnOpen.className = 'note-todo-action-btn';
      btnOpen.textContent = t('todo.openAction');
      btnOpen.title = t('todo.openDetailsAction');
      btnOpen.onclick = () => isEditMode ? openTodoFromMarkerEditMode(id) : openTodoFromMarker(id);
      item.appendChild(btnOpen);
      const btnDone = document.createElement('button');
      btnDone.className = 'note-todo-action-btn';
      btnDone.textContent = t('todo.doneAction');
      btnDone.title = t('todo.markDoneAction');
      btnDone.onclick = () => isEditMode ? markTodoDoneFromMarkerEditMode(id) : markTodoDoneFromMarker(id);
      item.appendChild(btnDone);
    }
    bar.appendChild(item);
  });
  return bar;
}

// Edit-mode versions of the three todo actions (work on textarea content, not saved HTML)
async function createTodoFromMarkerEditMode(todoId: string): Promise<void> {
  const ta = getMainEditorElement();
  if (!ta) return;
  const marker = ta.querySelector(`[data-todo-id="${todoId}"]`);
  if (!marker) { toast(t('common.markerNotFound'), true); return; }
  if (!currentNote || !currentNote.path) { toast(t('common.saveTheNoteFirst'), true); return; }
  const titleText = (typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(marker).slice(0, 120) : ((marker.querySelector('.note-todo-text')?.textContent || marker.textContent) || '').trim().slice(0, 120);
  const descAttr = marker.getAttribute('data-todo-desc');
  const context = (descAttr && descAttr.trim()) ? descAttr.trim() : '';
  const markerState = getTodoMarkerState(marker);
  const date = formatLocalDateValue(new Date());
  const noteWs = (typeof currentNote !== 'undefined' && currentNote)
    ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
    : '';
  const todo: OverlayTodoRecord = {
      id:               todoId,
      title:            titleText || `${t('todo.newShort')} ${date}`,
      priority:         markerState.priority,
      status:           markerState.status || undefined,
    owner:            'me',
    noteId:           currentNote.id || '',
    noteTodoMarkerId: todoId,
    workstream:       noteWs || '',
    major_topic_tags: noteWs ? [noteWs] : [],
    context:          context,
    created:          date,
    modified:         date,
  };
  if (!getTodoById(todoId)) {
    addTodos(todo);
    await saveTodosManifest();
  }
  renderBoard();
  ta.dispatchEvent(new Event('input'));
  toast(t('common.todoCreatedWithPriority', { priority: markerState.status === 'WIP' ? t('todo.wip') : t(`todo.${markerState.priority.toLowerCase()}`) }));
}

async function openTodoFromMarkerEditMode(todoId: string): Promise<void> {
  if (_uiRepo('refactor')?.get('isProposalsOpen')) {
    return;
  }
  let todo = getTodoById(todoId);
  if (!todo) {
    await createTodoFromMarkerEditMode(todoId);
    todo = getTodoById(todoId);
  }
  if (todo) {
    await openTodoOverlay(todoId);
  }
}
window.openTodoFromMarkerEditMode = openTodoFromMarkerEditMode;

async function markTodoDoneFromMarkerEditMode(todoId: string): Promise<void> {
  const ta = getMainEditorElement();
  if (!ta) return;
  const todo = getTodoById(todoId);
  if (!todo) { toast(t('common.todoNotFoundManifest'), true); return; }
  changeTodoPriority(todoId, 'Done');
  await saveTodosManifest();
  const isRich = ta.contentEditable === 'true';
  if (isRich) {
    const marker = ta.querySelector(`[data-todo-id="${todoId}"]`);
    if (marker) {
      marker.setAttribute('data-todo-priority', 'Done');
      marker.setAttribute('data-todo-original-priority', todo.originalPriority || todo.priority || '');
      marker.removeAttribute('data-todo-status');
      marker.classList.add('note-todo-done');
      marker.classList.remove('note-todo-wip');
    }
  } else {
    const taInput = ta as unknown as HTMLTextAreaElement;
    taInput.value = patchNoteSpanInText(taInput.value, todoId, {
      setAttr: {
        'data-todo-priority': 'Done',
        'data-todo-original-priority': todo.originalPriority || todo.priority || '',
        'data-todo-status': todo.status || ''
      },
      addClass: 'note-todo-done'
    });
  }
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  syncPreview();
  await renderInspectorPanel();
  toast(t('common.todoMarkedDone'));
}


// New Note modal tab stub for backward compatibility
function showMdTab(_tab?: string): void {}

async function showNewNote(): Promise<void> {
  await openNoteOverlay(null);
  if (activeTab !== 'notes') await switchTab('notes');
}


async function createNewNote(): Promise<void> {
  const draft = _uiRepo('newNoteDraft');
  const field = (key: keyof UiValues['newNoteDraft']) => String(draft?.get(key) || '').trim();
  const title = field('title');
  const date  = field('date');
  const group = field('group');
  const major = field('major');
  const topic = field('topic');
  // The task helpers edit the textarea itself (text and cursor); the draft then takes the result.
  const nnContent = getContainerElement('nn-content') as HTMLTextAreaElement | null;
  if (nnContent) {
    normalizeRawTodoTagsInTextAndAdjustCursor(nnContent);
    await processDoneCommandsInText(nnContent.value, nnContent);
  }
  if (nnContent) _setUI('newNoteDraft', { content: nnContent.value });
  const md    = field('content');

  if (!title) { toast(t('common.titleRequired'), true); return; }
  if (!date)  { toast(t('common.dateRequired'),  true); return; }

  // Convert markdown → HTML for storage
  let mainHTML = md ? mdToPreviewHTML(md) : '<p></p>';
  for (const token in _imgTokenMap) {
    if (Object.prototype.hasOwnProperty.call(_imgTokenMap, token) && mainHTML.includes(token)) {
      mainHTML = mainHTML.replaceAll(token, _imgTokenMap[token]);
    }
  }
  mainHTML = await processAndExternalizeImages(mainHTML);

  const id        = generateNoteId();
  const path      = getCanonicalNotePath(id);

  const note: OverlayNoteRecord = {
    id,
    path, title, date,
    group_tags:       group ? [group] : [],
    major_topic_tags: major ? [major] : [],
    topic_tags:       topic ? [topic] : [],
    extra_tags:       [],
    mainHTML,
  };

  try {
    await StorageAPI.writeNoteContent(path, buildNewNoteHTML(note));
    upsertManifest(note);
    await saveManifest();
    await rebuildIndexHTML();
    renderFilterChips();
    await renderBoard();

    // Link newly created sync note to the collaborator's next scheduled sync planner event
    if (group && group.toLowerCase() === 'sync' && topic && typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
      const key = topic.trim().toLowerCase();
      const unsyncedSyncEv = plannerEvents.find(ev => {
        if ((ev.type || '').toLowerCase() !== 'sync') return false;
        if (ev.noteId) return false;
        const names = typeof extractPlannerCollaborators === 'function' ? extractPlannerCollaborators(ev) : [ev.title || ''];
        return names.some(n => n.trim().toLowerCase() === key);
      });

      if (unsyncedSyncEv) {
        changePlannerEvent(unsyncedSyncEv, { noteId: id });
        if (typeof normalizePlannerLinkedNoteIds === 'function') {
          changePlannerEvent(unsyncedSyncEv, { linkedNoteIds: normalizePlannerLinkedNoteIds([id, ...(unsyncedSyncEv.linkedNoteIds || [])], id) });
        }
        if (typeof savePlanner === 'function') {
          await savePlanner();
        }
        if (typeof renderPlanner === 'function') {
          renderPlanner();
        }
      }
    }

    closeAppModal('modal-new-note');
    _setUI('newNoteDraft', { title: '', content: '', major: '' });
    await openNoteOverlay(path);
    if (activeTab !== 'notes') await switchTab('notes');
    toast(t('common.noteCreated'));
  } catch (e: unknown) { toast(t('common.couldNotCreateNote', { message: (e as { message?: string })?.message || String(e) }), true); }
}
if (typeof window !== 'undefined') {
  overlayWin().createNewNote = createNewNote;
}

window.openNote = openNoteOverlay;
window.openMathFormulaEditor = openMathFormulaEditor;

// ═══ Window-Level Drag & Drop Navigation Safety ═══
window.addEventListener('dragover', (e: DragEvent) => {
  e.preventDefault();
}, false);

window.addEventListener('drop', (e: DragEvent) => {
  // If drop occurred outside an explicit text editor or file drop area, prevent BrowserWindow from navigating
  const targetEl = e.target as Element | null;
  if (!targetEl || !(targetEl.closest && targetEl.closest('#edit-textarea, .dropzone, input[type="file"], .attachment-drop-area'))) {
    e.preventDefault();
  }
}, false);

// Hide floating table toolbars on window resize
window.addEventListener('resize', () => {
  if (typeof hideTableToolbar === 'function') hideTableToolbar();
  if (typeof hideResizeToolbar === 'function') hideResizeToolbar();
});

// ── ConflictResolverController ──
interface OverlaySyncConflictItem {
  id: string;
  localNote: { updatedAt?: string | number; contentHtml?: string; html?: string };
  remoteNote: { updatedAt?: string | number; contentHtml?: string; html?: string };
}

function openConflictResolverModal(controller: typeof ConflictResolverController, conflict: OverlaySyncConflictItem): void {
  if (!conflict) return;
  controller.activeConflict = conflict;

  // Local info
  const localMetaEl = getContainerElement('conflict-local-meta');
  const localPreviewEl = getContainerElement('conflict-local-preview');
  const remoteMetaEl = getContainerElement('conflict-remote-meta');
  const remotePreviewEl = getContainerElement('conflict-remote-preview');
  if (!localMetaEl && !localPreviewEl && !remoteMetaEl && !remotePreviewEl) return;

  if (localMetaEl) {
    const localDate = conflict.localNote.updatedAt ? new Date(conflict.localNote.updatedAt).toLocaleString() : '';
    localMetaEl.textContent = localDate;
  }
  const safeSanitize = (raw: string): string => {
    if (typeof sanitizeHtmlContent === 'function') {
      return sanitizeHtmlContent(raw);
    }
    if (typeof escH === 'function') {
      return `<pre style="white-space:pre-wrap;margin:0;font-family:inherit;">${escH(raw)}</pre>`;
    }
    const div = document.createElement('div');
    div.textContent = String(raw || '');
    return `<pre style="white-space:pre-wrap;margin:0;font-family:inherit;">${div.innerHTML}</pre>`;
  };

  const rawLocal = conflict.localNote.contentHtml || conflict.localNote.html || `<p><em>${escH(t('todo.empty'))}</em></p>`;
  if (localPreviewEl) {
    localPreviewEl.innerHTML = safeSanitize(rawLocal);
  }

  // Remote info
  if (remoteMetaEl) {
    const remoteDate = conflict.remoteNote.updatedAt ? new Date(conflict.remoteNote.updatedAt).toLocaleString() : '';
    remoteMetaEl.textContent = remoteDate;
  }
  const rawRemote = conflict.remoteNote.contentHtml || conflict.remoteNote.html || `<p><em>${escH(t('todo.empty'))}</em></p>`;
  if (remotePreviewEl) {
    remotePreviewEl.innerHTML = safeSanitize(rawRemote);
  }

  openAppModal('modal-sync-conflict');
}

const ConflictResolverController = {
  activeConflict: null as OverlaySyncConflictItem | null,

  onConflictDetected(conflict: unknown): void {
    const typedConflict = conflict as OverlaySyncConflictItem | null | undefined;
    if (!typedConflict) return;
    if (typeof currentNote !== 'undefined' && currentNote) {
      const currentId = String(currentNote.id || currentNote.path || '').replace(/^notes\//, '').replace(/\.html$/, '');
      if (currentId === typedConflict.id) {
        this.showBanner();
        return;
      }
    }
    // Opening the note shows the banner; until then the edit is not sent
    const { title } = typedConflict.localNote as { title?: string };
    if (typeof toast === 'function') toast([title, t('sync.conflictDetectedBanner')].filter(Boolean).join(': '), true);
  },

  checkActiveNoteConflict(): void {
    if (typeof currentNote === 'undefined' || !currentNote) {
      this.hideBanner();
      return;
    }
    const currentId = String(currentNote.id || currentNote.path || '').replace(/^notes\//, '').replace(/\.html$/, '');
    if (firebaseSyncService()?.hasConflict?.(currentId)) {
      this.showBanner();
    } else {
      this.hideBanner();
    }
  },

  showBanner(): void {
    setNoteEditorUI('isConflictBannerVisible', true);
  },

  hideBanner(): void {
    setNoteEditorUI('isConflictBannerVisible', false);
  },

  dismissBanner(): void {
    this.hideBanner();
  },

  openModalForCurrentNote(): void {
    if (typeof currentNote === 'undefined' || !currentNote) return;
    const currentId = String(currentNote.id || currentNote.path || '').replace(/^notes\//, '').replace(/\.html$/, '');
    const conflict = firebaseSyncService()?.getConflict?.(currentId);
    if (conflict) {
      openConflictResolverModal(this, conflict);
    }
  },

  openModal: function(conflict: OverlaySyncConflictItem): void {
    openConflictResolverModal(this, conflict);
  },

  async resolve(choice: string): Promise<void> {
    if (!this.activeConflict) return;
    const noteId = this.activeConflict.id;
    try {
      const res = await firebaseSyncService()?.resolveConflict?.(noteId, choice);
      if (!res?.resolved) {
        if (typeof toast === 'function') toast(res?.error || t('sync.conflictResolveFailed'), true);
        return;
      }

      this.hideBanner();
      closeAppModal('modal-sync-conflict');

      if (choice === 'keep_remote') {
        if (typeof reloadNoteFromDisk === 'function') {
          await reloadNoteFromDisk();
        }
      }

      if (choice === 'keep_both') {
        const { id, path } = (res.copyNote || {}) as { id?: string; path?: string };
        scheduleSyncRefresh({ manifest: true, filters: true });
        broadcastSync({ type: 'NOTE_SAVED', noteId: id, path }); // the board is in the main window
      }

      const toastMsg = (typeof t === 'function' ? t('sync.conflictResolvedToast') : null) || 'Conflict resolved! The unselected version has been saved to Note History.';
      if (typeof toast === 'function') toast(toastMsg);
    } catch (err: unknown) {
      console.error(t('sync.conflictResolveFailed'), err);
      if (typeof toast === 'function') toast((err as { message?: string })?.message || String(err), true);
    }
  }
};
window.ConflictResolverController = ConflictResolverController;

// ── Image thumbnail strip in editor (inside info section below blocs) ─────────
function _findNoteImageInElement(container: Element | null, item: NoteImageStripItem | null): HTMLImageElement | null {
  if (!container || !item) return null;
  if (item.id) {
    const byId = container.querySelector<HTMLImageElement>(`img[data-id="${item.id}"]`);
    if (byId) return byId;
  }
  if (item.assetPath) {
    const byAsset = container.querySelector<HTMLImageElement>(`img[data-asset-path="${item.assetPath}"]`);
    if (byAsset) return byAsset;
  }
  return Array.from(container.querySelectorAll<HTMLImageElement>('img')).find(
    img => img.src === item.src || img.getAttribute('src') === item.src
  ) || null;
}

function focusNoteImageFromStrip(item: NoteImageStripItem | null): void {
  if (!item || !item.src) return;
  const ta = getMainEditorElement();
  const sum = getSummaryEditorElement();
  let targetImg: HTMLImageElement | null = null;
  let targetEditor: HTMLElement | null = null;

  if (ta) {
    targetImg = _findNoteImageInElement(ta, item);
    if (targetImg) targetEditor = ta;
  }
  if (!targetImg && sum) {
    targetImg = _findNoteImageInElement(sum, item);
    if (targetImg) targetEditor = sum;
  }

  if (targetImg && targetEditor) {
    try {
      targetImg.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      targetImg.scrollIntoView();
    }
    if (typeof selectEditorImage === 'function') {
      selectEditorImage(targetImg, targetEditor);
    }
  } else {
    const win = window.open();
    if (win) {
      win.document.write(`<img src="${escA(item.src)}" style="max-width:100%;display:block;margin:auto;background:#000;min-height:100vh">`);
      win.document.title = (typeof t === 'function' ? t('editor.imagePreview') : null) || 'Image preview';
    }
  }
}

function removeNoteImageFromStrip(item: NoteImageStripItem | null): void {
  if (!item || !item.src) return;
  const ta = getMainEditorElement();
  const sum = getSummaryEditorElement();
  let targetImg: HTMLImageElement | null = null;
  let targetEditor: HTMLElement | null = null;

  if (ta) {
    targetImg = _findNoteImageInElement(ta, item);
    if (targetImg) targetEditor = ta;
  }
  if (!targetImg && sum) {
    targetImg = _findNoteImageInElement(sum, item);
    if (targetImg) targetEditor = sum;
  }

  if (typeof hideImageActiveOverlay === 'function') {
    hideImageActiveOverlay();
  }

  if (targetImg) {
    const figure = targetImg.closest('.note-image-figure');
    if (figure) figure.remove();
    else targetImg.remove();
    if (targetEditor) {
      targetEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
  } else {
    if (typeof _imgTokenMap !== 'undefined') {
      for (const k in _imgTokenMap) {
        if (_imgTokenMap[k]?.includes(item.src) || (item.id && _imgTokenMap[k]?.includes(item.id))) {
          delete _imgTokenMap[k];
        }
      }
    }
    const taArea = ta as unknown as HTMLTextAreaElement | null;
    if (ta && taArea && typeof taArea.value === 'string') {
      const escapedSrc = item.src.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
      const regex = new RegExp(`<img[^>]*(${item.id ? `data-id="${item.id}"|` : ''}src="${escapedSrc}")[^>]*>`, 'g');
      taArea.value = taArea.value.replace(regex, '');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  _lastImageStripSignature = null;
  syncImageStrip();
}

if (typeof window !== 'undefined') {
  window.focusNoteImageFromStrip = focusNoteImageFromStrip;
  window.removeNoteImageFromStrip = removeNoteImageFromStrip;
}

function syncImageStrip(): void {
  const noteEdit = getNoteEditContainerElement();
  const ta = getMainEditorElement();
  const sum = getSummaryEditorElement();
  if (!noteEdit && !ta && !sum) return;

  // Clean up any legacy strip outside info section if present
  noteEdit?.querySelector(':scope > .edit-img-strip')?.remove();

  // Collect images from rich editor, summary, as well as token map
  const domImgsTa = ta ? Array.from(ta.querySelectorAll('img')).map(img => img.outerHTML) : [];
  const domImgsSum = sum ? Array.from(sum.querySelectorAll('img')).map(img => img.outerHTML) : [];
  const tokenImgs = typeof _imgTokenMap !== 'undefined' ? Object.values(_imgTokenMap || {}) : [];
  const imgs = [...new Set([...domImgsTa, ...domImgsSum, ...tokenImgs])];
  const signature = imgs.join('\u0001');
  if (signature === _lastImageStripSignature) return;
  _lastImageStripSignature = signature;

  const items: NoteImageStripItem[] = imgs.map((tagHtml): NoteImageStripItem | null => {
    const srcMatch = tagHtml.match(/src="([^"]+)"/);
    if (!srcMatch) return null;
    const idMatch = tagHtml.match(/data-id="([^"]+)"/);
    const assetMatch = tagHtml.match(/data-asset-path="([^"]+)"/);
    return {
      src: srcMatch[1],
      id: idMatch ? idMatch[1] : null,
      assetPath: assetMatch ? assetMatch[1] : null,
      tagHtml,
    };
  }).filter((x): x is NoteImageStripItem => Boolean(x));

  const editorBridge = noteEditorStoreBridge;
  if (editorBridge && typeof editorBridge.syncImageStrip === 'function') {
    editorBridge.syncImageStrip(items);
  }
}

// ── Right Inspector Panel ──────────────────────────────────────────────────
function _getInspectorPaneBounds(containerWidth: number): { minW: number; maxW: number } {
  const safeWidth = Math.max(320, Math.floor(containerWidth || 0));
  const minW = 180;
  const maxByRatio = Math.max(minW, Math.floor(safeWidth * 0.5));
  const maxByContainer = Math.max(minW, safeWidth - 140);
  const maxW = Math.max(minW, Math.min(560, maxByRatio, maxByContainer));
  return { minW: Math.min(minW, maxW), maxW };
}

function _applyInspectorPaneWidth(): void {
  const panel = getInspectorPanelElement();
  const main = getOverlayMainLayoutElement();
  if (!panel || !main || panel.classList.contains('collapsed') || panel.style.display === 'none') return;

  const mainW = main.getBoundingClientRect().width;
  if (!mainW) return;
  const { minW, maxW } = _getInspectorPaneBounds(mainW);
  const desired = (typeof noteInspectorPaneWidth === 'number' && !isNaN(noteInspectorPaneWidth))
    ? noteInspectorPaneWidth
    : (panel.getBoundingClientRect().width || 320);
  const clamped = Math.max(minW, Math.min(maxW, desired));

  panel.style.width = `${Math.round(clamped)}px`;
  panel.style.minWidth = `${Math.round(minW)}px`;
  panel.style.maxWidth = `${Math.round(maxW)}px`;
  noteInspectorPaneWidth = Math.round(clamped);
}

function _initInspectorPaneResizeHandle(): void {
  const panel = getInspectorPanelElement();
  const main = getOverlayMainLayoutElement();
  const handle = getInspectorResizeHandleElement();
  if (!panel || !main || !handle) return;

  const st = window._inspectorPaneResizeState || {
    dragging: false,
    mainRect: null,
    panel: null,
    handle: null,
    bound: false
  };

  st.panel = panel;
  st.handle = handle;
  window._inspectorPaneResizeState = st;

  handle.onmousedown = (e: MouseEvent) => {
    if (!st.panel || st.panel.classList.contains('collapsed') || st.panel.style.display === 'none') return;
    st.dragging = true;
    st.mainRect = main.getBoundingClientRect();
    st.handle?.classList.add('dragging');
    document.body.classList.add('note-inspector-resizing');
    e.preventDefault();
  };

  if (st.bound) return;
  st.bound = true;

  document.addEventListener('mousemove', (e: MouseEvent) => {
    if (!st.dragging || !st.mainRect || !st.panel) return;
    const { minW, maxW } = _getInspectorPaneBounds(st.mainRect.width);
    const next = st.mainRect.right - e.clientX;
    const width = Math.max(minW, Math.min(maxW, next));
    noteInspectorPaneWidth = Math.round(width);
    st.panel.style.width = `${noteInspectorPaneWidth}px`;
    st.panel.style.minWidth = `${Math.round(minW)}px`;
    st.panel.style.maxWidth = `${Math.round(maxW)}px`;
  });

  document.addEventListener('mouseup', () => {
    if (!st.dragging) return;
    st.dragging = false;
    if (st.handle) st.handle.classList.remove('dragging');
    document.body.classList.remove('note-inspector-resizing');
    if (typeof noteInspectorPaneWidth === 'number' && noteInspectorPaneWidth > 0) {
      try { localStorage.setItem('secretaryNoteInspectorPaneWidth', String(noteInspectorPaneWidth)); } catch (e) {}
    }
  });

  window.addEventListener('resize', () => {
    if (st.dragging) return;
    _applyInspectorPaneWidth();
  });
}

function toggleNoteInspectorCollapsed(): void {
  relatedNotesOpen = !relatedNotesOpen;
  try { localStorage.setItem('secretaryRelatedNotesOpen', relatedNotesOpen ? '1' : '0'); } catch(err) {}
  renderInspectorPanel();
}

function expandNoteInspectorFromDrag(event: unknown): void {
  const e = event as MouseEvent;
  const panel = getInspectorPanelElement();
  if (!panel || e.button !== 0) return;
  const downX = e.clientX;
  let isMouseDown = true;
  let didDrag = false;

  const onMouseMove = (moveEvt: MouseEvent) => {
    if (!isMouseDown) return;
    const diff = downX - moveEvt.clientX;
    if (diff > 6) {
      didDrag = true;
      isMouseDown = false;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);

      relatedNotesOpen = true;
      try { localStorage.setItem('secretaryRelatedNotesOpen', '1'); } catch(err) {}
      renderInspectorPanel();

      const main = getOverlayMainLayoutElement();
      if (main) {
        const mainRect = main.getBoundingClientRect();
        const { minW, maxW } = _getInspectorPaneBounds(mainRect.width);
        const next = mainRect.right - moveEvt.clientX;
        const width = Math.max(minW, Math.min(maxW, next));
        noteInspectorPaneWidth = Math.round(width);
        panel.style.width = `${noteInspectorPaneWidth}px`;
        panel.style.minWidth = `${Math.round(minW)}px`;
        panel.style.maxWidth = `${Math.round(maxW)}px`;

        const st = window._inspectorPaneResizeState;
        if (st) {
          st.dragging = true;
          st.mainRect = mainRect;
          if (st.handle) st.handle.classList.add('dragging');
          document.body.classList.add('note-inspector-resizing');
        }
      }
    }
  };

  const onMouseUp = () => {
    isMouseDown = false;
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
    if (!didDrag) {
      relatedNotesOpen = true;
      try { localStorage.setItem('secretaryRelatedNotesOpen', '1'); } catch(err) {}
      renderInspectorPanel();
    }
  };

  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
}

function openInspectorLinkNotePicker(anchorEl: HTMLElement | null): void {
  openLinkNotePicker(anchorEl);
}

function openInspectorBlocAssocPicker(anchorEl: HTMLElement | null, eventId: string): void {
  if (!currentNote?.id || typeof plannerEvents === 'undefined') return;
  const ev = plannerEvents.find(item => item && item.id === eventId);
  if (!ev) return;
  const currentAssociated = (typeof getPlannerEventLinkedNoteIds === 'function')
    ? getPlannerEventLinkedNoteIds(ev, { includePrimary: false })
    : [];
  openLinkNotePicker(anchorEl, {
    activeNoteId: currentNote.id,
    excludeNoteIds: [currentNote.id, ...currentAssociated],
    placeholder: t('editor.inspectorAssocPickerPlaceholder') || 'Search note to associate...',
    emptyText: t('editor.inspectorAssocPickerEmpty') || 'No note available to associate.',
    onSelect: async (noteMeta: OverlayNoteRecord) => {
      if (typeof setPlannerEventAssociatedNote !== 'function' || !noteMeta.id) return;
      await setPlannerEventAssociatedNote(ev.id, noteMeta.id, true);
      if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote?.id);
      await renderInspectorPanel();
    }
  });
}

async function removeInspectorBlocAssocNote(eventId: string, assocId: string): Promise<void> {
  if (typeof setPlannerEventAssociatedNote !== 'function' || !currentNote?.id) return;
  await setPlannerEventAssociatedNote(eventId, assocId, false);
  if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNote.id);
  await renderInspectorPanel();
}

async function linkifyInspectorUnlinkedMention(notePath: string): Promise<void> {
  try {
    let noteText: string | undefined = (htmlLRUCache.get(notePath)?.text) || (noteContentCache[notePath]?.text);
    if (!noteText && StorageAPI && StorageAPI.readNoteContent) {
      const raw = await StorageAPI.readNoteContent(notePath) as unknown;
      noteText = typeof raw === 'string' ? raw : ((raw as { text?: string } | null)?.text || '');
    }
    if (noteText && currentNote?.title) {
      const escapeReg = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const parser = new DOMParser();
      const doc = parser.parseFromString(noteText, 'text/html');
      const mainEl = doc.querySelector('main') || doc.body;

      let modified = false;
      const textNodes: Text[] = [];
      const walk = (node: Node): void => {
        if (node.nodeType === Node.TEXT_NODE) {
          if (node.parentElement && !['SCRIPT', 'STYLE', 'A', 'CODE', 'PRE'].includes(node.parentElement.tagName)) {
            textNodes.push(node as Text);
          }
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          Array.from(node.childNodes).forEach(walk);
        }
      };
      walk(mainEl);

      const regex = new RegExp(`(^|[^[\\w])(${escapeReg(currentNote.title)})(?=[^\\]\\w]|$)`, 'i');
      for (const tNode of textNodes) {
        if (tNode.nodeValue && regex.test(tNode.nodeValue)) {
          tNode.nodeValue = tNode.nodeValue.replace(regex, `$1[[${currentNote.title}]]`);
          modified = true;
          break;
        }
      }

      if (modified) {
        const nextText = doc.documentElement.outerHTML;
        await StorageAPI.writeNoteContent(notePath, nextText);
        const cacheEntry = noteContentCache[notePath];
        if (cacheEntry) cacheEntry.text = nextText;
        toast(t('editor.mentionLinkified') || 'Mention linked successfully!');
        if (typeof rebuildNoteGraphIndex === 'function') await rebuildNoteGraphIndex();
        if (typeof renderInspectorPanel === 'function') await renderInspectorPanel();
      }
    }
  } catch (err) {
    console.warn('Could not linkify mention', err);
  }
}

async function completeInspectorLinkedTodo(todoId: string): Promise<void> {
  const todo = (todosManifest || []).find(item => item && item.id === todoId);
  if (!todo) return;
  changeTodoPriority(todo.id, 'Done');
  await saveTodosManifest();

  const ta = getMainEditorElement();
  if (ta) {
    const isRich = ta.contentEditable === 'true';
    if (isRich) {
      const marker = ta.querySelector(`[data-todo-id="${todo.id}"]`);
      if (marker) {
        marker.setAttribute('data-todo-priority', 'Done');
        marker.removeAttribute('data-todo-status');
        marker.classList.add('note-todo-done');
        marker.classList.remove('note-todo-wip');
      }
    } else {
      const taInput = ta as unknown as HTMLTextAreaElement;
      taInput.value = patchNoteSpanInText(taInput.value, todo.id, {
        setAttr: {
          'data-todo-priority': 'Done',
          'data-todo-original-priority': todo.originalPriority || todo.priority || '',
          'data-todo-status': todo.status || ''
        },
        addClass: 'note-todo-done'
      });
    }
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  syncPreview();
  if (typeof renderBoard === 'function') renderBoard();
  await renderInspectorPanel();
  toast(t('common.todoMarkedDone'));
}

function updateInspectorAiSuggestionAssignee(idx: number, nextAssigneeId: string): void {
  const setAssigneeFn = overlayWin().setAiSuggestionAssignee as ((i: number, label: string) => void) | undefined;
  if (typeof setAssigneeFn !== 'function') return;
  const assigneeLabel = (typeof getColleagueLabelById === 'function')
    ? getColleagueLabelById(nextAssigneeId || '', nextAssigneeId || '')
    : (nextAssigneeId || '');
  setAssigneeFn(idx, assigneeLabel || '');
  toast(t('editor.delegationUpdatedOnProposal'));
}

async function updateInspectorLinkedTodoOwner(todoId: string, nextOwnerId: string): Promise<void> {
  const todo = (todosManifest || []).find(item => item && item.id === todoId);
  if (!todo) return;
  const targetOwnerId = String(nextOwnerId || '').trim() || 'me';
  if ((todo.ownerId || todo.owner || 'me') === targetOwnerId) return;
  changeTodo(todo, {
    ownerId: targetOwnerId,
    owner: (typeof getColleagueLabelById === 'function')
      ? getColleagueLabelById(targetOwnerId, targetOwnerId)
      : targetOwnerId,
    modified: formatLocalDateValue(new Date()),
  });
  if (typeof saveTodosManifest === 'function') await saveTodosManifest();
  if (typeof renderBoard === 'function') renderBoard();
  toast(t('editor.todoDelegationSaved'));
}

if (typeof window !== 'undefined') {
  window._applyInspectorPaneWidth = _applyInspectorPaneWidth;
  window._initInspectorPaneResizeHandle = _initInspectorPaneResizeHandle;
  window.toggleNoteInspectorCollapsed = toggleNoteInspectorCollapsed;
  window.expandNoteInspectorFromDrag = expandNoteInspectorFromDrag;
  window.openInspectorLinkNotePicker = openInspectorLinkNotePicker;
  window.openInspectorBlocAssocPicker = openInspectorBlocAssocPicker;
  window.removeInspectorBlocAssocNote = removeInspectorBlocAssocNote;
  window.linkifyInspectorUnlinkedMention = linkifyInspectorUnlinkedMention;
  window.completeInspectorLinkedTodo = completeInspectorLinkedTodo;
  window.updateInspectorAiSuggestionAssignee = updateInspectorAiSuggestionAssignee;
  window.updateInspectorLinkedTodoOwner = updateInspectorLinkedTodoOwner;
}

async function _buildInspectorStatePayload(currentNoteId: string | null | undefined, aiEnabled: boolean, isCollapsed: boolean): Promise<NoteInspectorState> {
  const activeTab: NoteInspectorTabId = (activeInspectorTab === 'B' || activeInspectorTab === 'C') ? activeInspectorTab : 'A';
  const payload: NoteInspectorState = {
    synced: true,
    visible: !!currentNote,
    collapsed: !!isCollapsed,
    currentNoteId: currentNoteId || '',
    activeTab,
    aiEnabled: !!aiEnabled,
    blocAssocStatus: 'empty',
    blocAssocEvents: [],
    backlinks: [],
    outgoingMentions: [],
    unlinkedMentions: [],
    pastSeriesNotes: [],
    similarNotes: [],
    showDecisionPicker: !!showDecisionPicker,
    decisionPickerQuery: decisionPickerQuery || '',
    decisionOptions: [],
    isDecisionMetadataLoading: false,
    activeDecisions: [],
    supersededDecisions: [],
    aiTodoSuggestions: [],
    linkedTodos: [],
    collaboratorGroups: [],
    knownCollaborators: [],
  };

  if (!currentNote || isCollapsed) {
    return payload;
  }

  const winManifest = overlayWin().manifest;
  const curManifest: OverlayNoteRecord[] = (typeof manifest !== 'undefined' && Array.isArray(manifest))
    ? manifest
    : (Array.isArray(winManifest) ? winManifest : []);

  if (activeTab === 'A') {
    if (currentNote.id) {
      if (!Array.isArray(plannerEvents) || (typeof plannerLoadState !== 'undefined' && (plannerLoadState === 'loading' || plannerLoadState === 'idle'))) {
        payload.blocAssocStatus = 'loading';
      } else {
        const curNoteId = String(currentNote.id || '').trim();
        const primaryEvents = plannerEvents
          .filter(ev => ev && String(ev.noteId || '').trim() === curNoteId)
          .sort((a, b) => {
            const d = String(a.date || '').localeCompare(String(b.date || ''));
            return d !== 0 ? d : String(a.startTime || '').localeCompare(String(b.startTime || ''));
          });
        payload.blocAssocStatus = primaryEvents.length ? 'ready' : 'empty';
        payload.blocAssocEvents = primaryEvents.map(ev => {
          const typeLabel = t(`planner.${String(ev.type || '').toLowerCase()}`) || String(ev.type || 'bloc');
          const assocIds = (typeof getPlannerEventLinkedNoteIds === 'function')
            ? getPlannerEventLinkedNoteIds(ev, { includePrimary: false }).filter(id => String(id || '').trim() !== curNoteId)
            : [];
          return {
            id: ev.id,
            headerText: `${ev.date || ''} ${ev.startTime || ''}-${ev.endTime || ''} · ${typeLabel}`,
            associatedNotes: assocIds.map(assocId => {
              const noteMeta = curManifest.find(n => String(n?.id || '').trim() === String(assocId || '').trim());
              return { id: assocId, title: noteMeta?.title || assocId, path: noteMeta?.path || '' };
            }),
          };
        });
      }
    }

    try {
      const backlinks = await getBacklinksForNote(currentNote);
      payload.backlinks = backlinks.map(n => ({ title: n.title || '', path: n.path || '', date: n.date || '' }));
    } catch (e) { console.warn(e); }

    const ta = getMainEditorElement();
    const taArea = ta as unknown as { value?: string } | null;
    const textVal = (ta ? (ta.contentEditable === 'true' ? ta.textContent : taArea?.value) : currentNote.mainHTML) || '';
    const outgoingMatches: string[] = [];
    const wikiLinkRegex = /\[\[([^\]]+)\]\]/g;
    let match: RegExpExecArray | null;
    while ((match = wikiLinkRegex.exec(textVal)) !== null) {
      outgoingMatches.push(match[1].trim());
    }
    if (ta && ta.querySelectorAll) {
      ta.querySelectorAll('.note-link, .wiki-link, a[data-note-path], a[data-note-id]').forEach(a => {
        const id = a.getAttribute('data-note-id');
        const path = a.getAttribute('data-note-path');
        const resolved = (id ? curManifest.find(n => n.id === id) : null) || (path ? curManifest.find(n => n.path === path) : null);
        const title = resolved?.title || (a.textContent || '').replace(/^📝\s*/, '').trim();
        if (title) outgoingMatches.push(title);
      });
    }
    payload.outgoingMentions = Array.from(new Set(outgoingMatches)).map(title => {
      const found = curManifest.find(n => (n.title || '').toLowerCase() === title.toLowerCase());
      return { title, path: found?.path || null };
    });

    try {
      if (typeof getUnlinkedMentionsForNote === 'function') {
        const unlinked = await getUnlinkedMentionsForNote(currentNote);
        payload.unlinkedMentions = unlinked.map(({ note: mNote, snippet }) => ({
          title: mNote?.title || '',
          path: mNote?.path || '',
          snippet: snippet || '',
        }));
      }
    } catch (e) { console.warn('Could not compute unlinked mentions', e); }

    try {
      const pastSeries = getPastSeriesNotesForNote(currentNote);
      payload.pastSeriesNotes = pastSeries.map(n => ({ title: n.title || '', path: n.path || '', date: n.date || '' }));
    } catch (e) { console.warn(e); }

    try {
      const similar = getNotesSharingTags(currentNote);
      payload.similarNotes = similar.map(n => ({ title: n.title || '', path: n.path || '', date: n.date || '' }));
    } catch (e) { console.warn(e); }
  } else if (activeTab === 'B') {
    const activeMajor = (currentNote.major_topic_tags || [])[0];
    const decisionMetadataReady = (typeof isNoteDecisionMetadataReady === 'function')
      ? isNoteDecisionMetadataReady(currentNote)
      : false;
    const isDecisionMetadataLoading = !decisionMetadataReady && !!metadataHydrationProgress?.running;
    const noteDecisionSource = (decisionMetadataReady && typeof getMetadataDecisionEntriesForNote === 'function')
      ? getMetadataDecisionEntriesForNote(currentNote)
      : [];
    const majorDecisionSource = (decisionMetadataReady && typeof getMetadataDecisionEntriesForMajor === 'function')
      ? getMetadataDecisionEntriesForMajor(activeMajor)
      : [];
    const decisionSource = (() => {
      if (!(decisionMetadataReady && typeof getMetadataDecisionEntriesForNote === 'function')) {
        return isDecisionMetadataLoading ? [] : decisionsList;
      }
      const seen = new Set<string>();
      const merged: OverlayDecisionRecord[] = [];
      for (const d of [...noteDecisionSource, ...majorDecisionSource]) {
        const key = `${d.status || 'active'}::${d.notePath || ''}::${d.text || ''}::${d.isLinked ? '1' : '0'}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(d);
      }
      return merged;
    })();

    const query = (decisionPickerQuery || '').toLowerCase().trim();
    let optionsList = decisionSource;
    if (showDecisionPicker) {
      if (decisionMetadataReady && typeof searchMetadataDecisionEntries === 'function') {
        optionsList = query
          ? searchMetadataDecisionEntries(query, { major: activeMajor })
          : (activeMajor ? getMetadataDecisionEntriesForMajor(activeMajor) : getAllMetadataDecisionEntries());
      } else if (query) {
        optionsList = decisionSource.filter(d => d.text.toLowerCase().includes(query) || (d.noteTitle || '').toLowerCase().includes(query));
      }
      payload.decisionOptions = optionsList.map(d => ({
        text: d.text || '',
        notePath: d.notePath || '',
        noteTitle: d.noteTitle || '',
        date: d.date || '',
        status: d.status || 'active',
      }));
    }

    const filterNoteOrMajor = (d: OverlayDecisionRecord, expectedStatus: string) => {
      if (d.status !== expectedStatus) return false;
      const isFromCurrentNote = (currentNote?.id && d.noteId === currentNote.id) || (currentNote?.path && d.notePath === currentNote.path);
      const hasSameMajor = (currentNote?.major_topic_tags || []).some(major =>
        (d.major_topic_tags || []).map(x => x.toLowerCase()).includes(major.toLowerCase())
      );
      return isFromCurrentNote || hasSameMajor;
    };

    payload.isDecisionMetadataLoading = isDecisionMetadataLoading;
    payload.activeDecisions = decisionSource
      .filter(d => filterNoteOrMajor(d, 'active'))
      .map(d => ({ text: d.text || '', notePath: d.notePath || '', noteTitle: d.noteTitle || '', date: d.date || '', status: 'active' }));
    payload.supersededDecisions = decisionSource
      .filter(d => filterNoteOrMajor(d, 'superseded'))
      .map(d => ({ text: d.text || '', notePath: d.notePath || '', noteTitle: d.noteTitle || '', date: d.date || '', status: 'superseded' }));
  } else if (activeTab === 'C') {
    const aiSuggestions = (Array.isArray(window._lastLLMSuggestions) ? window._lastLLMSuggestions : []) as Array<{ action?: string; properties?: Record<string, any> }>;
    const aiStates = (Array.isArray(window._lastLLMProposalStates) ? window._lastLLMProposalStates : []) as string[];
    payload.aiTodoSuggestions = aiSuggestions
      .map((item, idx) => ({ item, idx, state: aiStates[idx] || 'pending' }))
      .filter(entry => entry.item?.action === 'create_todo' && entry.state !== 'rejected')
      .map(({ item, idx, state }) => ({
        idx,
        title: String(item?.properties?.title || t('common.untitled') || 'Untitled').trim(),
        priority: String(item?.properties?.priority || 'Medium'),
        state,
        assignee: String(item?.properties?.assignee || ''),
      }));

    const linkedTodos = (todosManifest || [])
      .filter(todo => todo && todo.priority !== 'Done' && todo.noteId === currentNote?.id)
      .sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    payload.linkedTodos = linkedTodos.map(todo => ({
      id: todo.id,
      title: String(todo.title || '').trim() || (t('common.untitled') || 'Untitled'),
      priority: todo.priority || 'Medium',
      owner: todo.ownerId || todo.owner || 'me',
    }));

    const knownCollaborators: string[] = typeof getAllKnownCollaboratorNames === 'function'
      ? getAllKnownCollaboratorNames()
      : (typeof collaboratorsMap !== 'undefined' && collaboratorsMap
          ? (collaboratorsMap instanceof Map ? Array.from(collaboratorsMap.keys()) : Object.keys(collaboratorsMap))
          : []);
    const knownByKey = new Map(knownCollaborators.map(name => [String(name || '').trim().toLowerCase(), name]));
    const resolveCollaboratorName = (name: string): string => {
      const clean = String(name || '').trim();
      if (!clean || isUserCollaborator(clean)) return '';
      const lower = clean.toLowerCase();
      if (knownByKey.has(lower)) return knownByKey.get(lower) || '';
      if (typeof getCollaboratorDisplayName === 'function') return getCollaboratorDisplayName(clean);
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    };

    const noteCollaborators = new Set<string>();
    (currentNote.topic_tags || []).forEach(tag => {
      const matched = resolveCollaboratorName(tag);
      if (matched) noteCollaborators.add(matched);
    });
    if (typeof plannerEvents !== 'undefined') {
      plannerEvents
        .filter(ev => ev.noteId === currentNote?.id && ((ev.type || '').toLowerCase() === 'call' || (ev.type || '').toLowerCase() === 'sync'))
        .forEach(evt => {
          if (evt.collaborators && Array.isArray(evt.collaborators)) {
            evt.collaborators.forEach(collab => {
              const matched = resolveCollaboratorName(collab);
              if (matched) noteCollaborators.add(matched);
            });
          }
        });
    }

    payload.collaboratorGroups = Array.from(noteCollaborators).map(tag => ({
      name: tag,
      tasks: (todosManifest || [])
        .filter(item => item.priority !== 'Done' && item.owner && item.owner.trim().toLowerCase() === tag.toLowerCase())
        .map(task => ({ id: task.id, title: task.title || '', priority: task.priority || 'Medium' })),
    }));
    payload.knownCollaborators = knownCollaborators
      .filter(name => !isUserCollaborator(name))
      .sort()
      .map(name => {
        const color = colorForGroup(name);
        return { name, bg: color.bg, text: color.text };
      });
  }

  return payload;
}

async function renderInspectorPanel(): Promise<void> {
  const inspectorBridge = noteInspectorStoreBridge;
  if (!inspectorBridge || typeof inspectorBridge.syncState !== 'function') return;

  const currentNoteId = currentNote ? (currentNote.id || null) : null;
  const aiEnabled = typeof LLMService !== 'undefined' && LLMService.isEnabled();

  if (typeof unmountAiLane === 'function') {
    unmountAiLane();
  }

  const isCollapsed = typeof relatedNotesOpen !== 'undefined' ? !relatedNotesOpen : true;
  const payload = await _buildInspectorStatePayload(currentNoteId, aiEnabled, isCollapsed);
  inspectorBridge.syncState(payload);
}

function _dismissDecisionPicker(e: MouseEvent): void {
  const pickerEl = getDecisionPickerElement();
  if (!pickerEl) {
    document.removeEventListener('click', _dismissDecisionPicker);
    return;
  }
  const target = e.target as Element | null;
  const linkBtn = target && typeof target.closest === 'function' ? target.closest('button') : null;
  const isLinkBtn = Boolean(linkBtn && (linkBtn.title === t('editor.linkDecisionTooltip') || (linkBtn.textContent || '').includes('Lier Décision')));
  if (target && !pickerEl.contains(target) && !isLinkBtn) {
    showDecisionPicker = false;
    decisionPickerQuery = '';
    document.removeEventListener('click', _dismissDecisionPicker);
    renderInspectorPanel();
  }
}

window.switchInspectorTab = function(tab: NoteInspectorTabId | string): void {
  activeInspectorTab = tab as NoteInspectorTabId;
  showDecisionPicker = false;
  decisionPickerQuery = '';
  document.removeEventListener('click', _dismissDecisionPicker);
  closeLinkNotePicker();
  renderInspectorPanel();
};

window.toggleDecisionPicker = function(): void {
  showDecisionPicker = !showDecisionPicker;
  if (showDecisionPicker) {
    setTimeout(() => document.addEventListener('click', _dismissDecisionPicker), 0);
  } else {
    document.removeEventListener('click', _dismissDecisionPicker);
  }
  renderInspectorPanel();
};

window.updateDecisionPickerQuery = function(q: string): void {
  decisionPickerQuery = q;
  renderInspectorPanel();
};
window.linkDecisionAction = async function(notePath: string, decisionText: string, actionType: string): Promise<void> {
  const ta = getMainEditorElement();
  if (!ta) return;

  if (actionType === 'replace') {
    await updateDecisionStatusInFile(notePath, decisionText, 'superseded');
    const template = t('editor.supersedesText') || '(remplace: "{value}")';
    const insertText = `!decision:active "${decisionText}" ${template.replace('{value}', decisionText)}`;
    insertAtCursor(ta, insertText);
  } else if (actionType === 'reference') {
    const template = t('editor.referencesText') || '(référence: "{value}")';
    const insertText = `!decision:active "${decisionText}" ${template.replace('{value}', decisionText)}`;
    insertAtCursor(ta, insertText);
  }

  showDecisionPicker = false;
  decisionPickerQuery = '';

  syncPreview();
  scheduleAutoSave();
  await renderInspectorPanel();
};

window.convertToSyncCall = async function(collaboratorName: string): Promise<void> {
  if (!currentNote) return;

  // 1. Pre-populate group tags in editor UI with 'Sync'
  const currentGroups = readTagEditor('editor-group') || [];
  if (!currentGroups.includes('Sync')) {
    currentGroups.push('Sync');
  }
  populateTagEditor('editor-group', currentGroups, 'group');

  // 2. Pre-populate topic tags in editor UI with collaboratorName
  const currentTopics = readTagEditor('editor-topic') || [];
  const cleanName = collaboratorName.trim().charAt(0).toUpperCase() + collaboratorName.trim().slice(1);
  if (!currentTopics.includes(cleanName)) {
    currentTopics.push(cleanName);
  }
  populateTagEditor('editor-topic', currentTopics, 'topic');

  // 3. Save the note
  await saveCurrentNote();

  // Link newly created/converted sync note to the collaborator's next scheduled sync planner event
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    const key = cleanName.trim().toLowerCase();
    const unsyncedSyncEv = plannerEvents.find(ev => {
      if ((ev.type || '').toLowerCase() !== 'sync') return false;
      if (ev.noteId) return false;
      const names = typeof extractPlannerCollaborators === 'function' ? extractPlannerCollaborators(ev) : [ev.title || ''];
      return names.some(n => n.trim().toLowerCase() === key);
    });

    if (unsyncedSyncEv && currentNote.id) {
      changePlannerEvent(unsyncedSyncEv, { noteId: currentNote.id });
      if (typeof normalizePlannerLinkedNoteIds === 'function') {
        changePlannerEvent(unsyncedSyncEv, { linkedNoteIds: normalizePlannerLinkedNoteIds([currentNote.id, ...(unsyncedSyncEv.linkedNoteIds || [])], currentNote.id) });
      }
      if (typeof savePlanner === 'function') {
        await savePlanner();
      }
      if (typeof renderPlanner === 'function') {
        renderPlanner();
      }
    }
  }

  // 4. Update view metadata elements just in case we are in view mode
  const isViewMode = (typeof isNoteEditorViewMode === 'function' && isNoteEditorViewMode());
  if (isViewMode) {
    setOverlayViewMode(true);
  }

  // 5. Re-render the inspector panel
  await renderInspectorPanel();
};

async function updateDecisionStatusInFile(notePath: string, decisionText: string, newStatus: string): Promise<void> {
  try {
    const originalHTML = await StorageAPI.readNoteContent(notePath);
    const parsed = parseNoteHTML(originalHTML);
    // Update the decision status attribute directly in the DOM
    const doc2 = new DOMParser().parseFromString(originalHTML, 'text/html');
    let modified = false;
    doc2.querySelectorAll('.note-decision-wrapper').forEach(el => {
      const textEl = el.querySelector('.note-decision-text');
      const text = (textEl ? (textEl.textContent || '') : (el.getAttribute('data-decision-text') || el.textContent || '')).trim();
      if (text === decisionText) {
        el.setAttribute('data-decision-status', newStatus);
        const badge = el.querySelector('.pill-decision');
        if (badge) {
          badge.className = `pill-decision pill-decision-${newStatus}`;
          badge.textContent = `!decision:${newStatus}`;
        }
        modified = true;
      }
    });
    if (modified) {
      const newMainHTML = doc2.querySelector('main')?.innerHTML || parsed.mainHTML || '';
      const changes = {
        title: parsed.title,
        date: parsed.date || '',
        group_tags: parsed.group_tags || [],
        major_topic_tags: parsed.major_topic_tags || [],
        topic_tags: parsed.topic_tags || [],
        extra_tags: parsed.extra_tags || [],
        mainHTML: newMainHTML
      };
      const updatedHTML = applyNoteEdits(originalHTML, changes);
      await StorageAPI.writeNoteContent(notePath, updatedHTML);

      const meta = manifest.find(m => m.path === notePath);
      if (meta) {
        changeNote(meta, { modified: new Date().toISOString() });
      }

      if (typeof collaborativeDataCache !== 'undefined' && collaborativeDataCache && collaborativeDataCache[notePath]) {
        const entry = parseNoteContentForCollab(updatedHTML, notePath);
        collaborativeDataCache[notePath] = entry;
        rebuildCollaborativeAggregates();
      }
      if (typeof broadcastSync === 'function') {
        broadcastSync({ type: 'NOTE_SAVED', noteId: meta?.id || '', path: notePath, modified: new Date().toISOString() });
        broadcastSync({ type: 'DECISIONS_UPDATED' });
      }
    }
  } catch (e) {
    console.error('Failed to update decision status in file:', notePath, e);
  }
}

// Persist edits to a note-backed decision (matched by its original text) into the note file:
// status, authority, impact, per-decision major topics (data-decision-major), rationale, and optionally a new text.
window.updateDecisionInFile = async function(notePath: string, matchText: string, fields: Record<string, any> = {}): Promise<boolean> {
  const target = String(matchText || '').trim();
  if (!notePath || !target) return false;
  try {
    const originalHTML = await StorageAPI.readNoteContent(notePath);
    const parsed = parseNoteHTML(originalHTML);
    const doc2 = new DOMParser().parseFromString(originalHTML, 'text/html');
    let modified = false;
    doc2.querySelectorAll('.note-decision-wrapper').forEach(el => {
      const textEl = el.querySelector('.note-decision-text');
      const text = (textEl ? (textEl.textContent || '') : (el.getAttribute('data-decision-text') || el.textContent || '')).trim();
      if (text !== target) return;

      if (typeof fields.status === 'string') {
        el.setAttribute('data-decision-status', fields.status);
        const badge = el.querySelector('.pill-decision');
        if (badge) {
          badge.className = `pill-decision pill-decision-${fields.status}`;
          badge.textContent = `!decision:${fields.status}`;
        }
      }
      if (typeof fields.authority === 'string') {
        if (fields.authority) el.setAttribute('data-decision-authority', fields.authority);
        else el.removeAttribute('data-decision-authority');
      }
      if (typeof fields.impact === 'string') {
        if (fields.impact) el.setAttribute('data-decision-impact', fields.impact);
        else el.removeAttribute('data-decision-impact');
      }
      if (Array.isArray(fields.major)) {
        if (fields.major.length) el.setAttribute('data-decision-major', encodeTagListToStorage(fields.major));
        else el.removeAttribute('data-decision-major');
      }
      if (typeof fields.rationale === 'string') {
        if (fields.rationale) el.setAttribute('data-decision-context', fields.rationale);
        else el.removeAttribute('data-decision-context');
      }
      if (typeof fields.newText === 'string' && fields.newText.trim() && fields.newText.trim() !== target) {
        const nt = fields.newText.trim();
        el.setAttribute('data-decision-text', nt);
        if (textEl) textEl.textContent = nt;
      }
      modified = true;
    });
    if (!modified) return false;

    const newMainHTML = doc2.querySelector('main')?.innerHTML || parsed.mainHTML || '';
    const changes = {
      title: parsed.title,
      date: parsed.date || '',
      group_tags: parsed.group_tags || [],
      major_topic_tags: parsed.major_topic_tags || [],
      topic_tags: parsed.topic_tags || [],
      extra_tags: parsed.extra_tags || [],
      mainHTML: newMainHTML
    };
    const updatedHTML = applyNoteEdits(originalHTML, changes);
    await StorageAPI.writeNoteContent(notePath, updatedHTML);

    const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(notePath) : null;
    if (meta && typeof extractDecisionsFromHTML === 'function' && typeof upsertMeta === 'function') {
      const decisions = extractDecisionsFromHTML(newMainHTML);
      upsertMeta({ ...meta, decisions, decisionsReady: true, modified: new Date().toISOString() });
    }
    if (typeof collaborativeDataCache !== 'undefined' && collaborativeDataCache && collaborativeDataCache[notePath] && typeof parseNoteContentForCollab === 'function') {
      collaborativeDataCache[notePath] = parseNoteContentForCollab(updatedHTML, notePath);
      if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
    }
    if (typeof broadcastSync === 'function') {
      broadcastSync({ type: 'NOTE_SAVED', noteId: meta?.id || '', path: notePath, modified: new Date().toISOString() });
      broadcastSync({ type: 'DECISIONS_UPDATED' });
    }
    return true;
  } catch (e) {
    console.error('Failed to update decision in file:', notePath, e);
    return false;
  }
};

// Nested Note Overlay Slide-over (related notes)
let currentNestedNotePath: string | null = null;

async function openNestedNote(path: string): Promise<void> {
  const editorBridge = noteEditorStoreBridge;
  if (!editorBridge || typeof editorBridge.syncNestedNote !== 'function') return;

  currentNestedNotePath = path;
  setOverlaysUI('nestedNote', true);
  const loadingTitle = t('common.loading') || 'Loading…';

  editorBridge.syncNestedNote({
    visible: true,
    loading: true,
    path,
    title: loadingTitle,
    date: '',
    tags: [],
    bodyHtml: '',
  });

  try {
    const html = await StorageAPI.readNoteContent(path);
    if (currentNestedNotePath !== path) return;
    const parsed = parseNoteHTML(html);

    // Resolve any pasted images/tokens
    let finalHTML = parsed.mainHTML || '';
    if (parsed.images) {
      const parsedImages = parsed.images;
      Object.keys(parsedImages).forEach(tok => {
        finalHTML = finalHTML.replaceAll(tok, parsedImages[tok]);
      });
    }
    finalHTML = await resolveNoteImages(finalHTML);
    if (currentNestedNotePath !== path) return;

    const noteTitle = parsed.title || path.split('/').pop() || '';
    const rawTags = [...(parsed.group_tags || []), ...(parsed.major_topic_tags || []), ...(parsed.topic_tags || [])];
    const tags = rawTags.map(tagLabel => {
      const tc = colorForGroup(tagLabel);
      return { label: tagLabel, bg: tc.bg, text: tc.text };
    });

    editorBridge.syncNestedNote({
      visible: true,
      loading: false,
      path,
      title: noteTitle,
      date: parsed.date || '',
      tags,
      bodyHtml: finalHTML,
    });
  } catch (e: unknown) {
    if (currentNestedNotePath !== path) return;
    const errTitle = t('common.couldNotLoadNote') || 'Error';
    editorBridge.syncNestedNote({
      visible: true,
      loading: false,
      path,
      title: errTitle,
      date: '',
      tags: [],
      bodyHtml: '',
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

function closeNestedNoteOverlay(): void {
  const editorBridge = noteEditorStoreBridge;
  if (editorBridge && typeof editorBridge.syncNestedNote === 'function') {
    editorBridge.syncNestedNote({
      visible: false,
      loading: false,
      path: null,
      title: '',
      tags: [],
      bodyHtml: '',
    });
  }
  currentNestedNotePath = null;
  setOverlaysUI('nestedNote', false);
}
if (typeof window !== 'undefined') {
  window.openNestedNote = openNestedNote;
}

function popoutNestedNoteToWindow(): void {
  if (!currentNestedNotePath) return;
  if (editMode && typeof saveCurrentNote === 'function') {
    saveCurrentNote(true);
  }
  const path = currentNestedNotePath;
  const note = (manifest || []).find(n => n.path === path);
  const noteId = note ? note.id : null;
  const bridge = appBridge();
  if (bridge?.noteWindow?.open) {
    bridge.noteWindow.open(noteId, path);
    closeNestedNoteOverlay();
  }
}
window.popoutNestedNoteToWindow = popoutNestedNoteToWindow;

// Helpers for normalized raw todo tags in textarea
function normalizeRawTodoTagsInText(text: string): string {
  return text.replace(/\{todo:(high|medium|med|low|wip)\|([^\}]+)\}/gi, (_match, priority: string, contentText: string) => {
    let pr = priority.charAt(0).toUpperCase() + priority.slice(1).toLowerCase();
    if (pr === 'Med') pr = 'Medium';
    let status = '';
    if (pr === 'Wip') {
      pr = 'Medium';
      status = 'WIP';
    }
    const id = generateTodoId();
    return `{todo:${pr}:${id}${status ? `:${status}` : ''}|${contentText}}`;
  });
}

function normalizeRawTodoTagsInTextAndAdjustCursor(ta: HTMLTextAreaElement | null): void {
  if (!ta) return;
  const val = ta.value;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;

  let newVal = '';
  let lastIdx = 0;
  let cursorShiftStart = 0;
  let cursorShiftEnd = 0;

  const regex = /\{todo:(high|medium|med|low|wip)\|([^\}]+)\}/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(val)) !== null) {
    const matchIdx = match.index;
    const matchLen = match[0].length;

    let pr = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
    if (pr === 'Med') pr = 'Medium';
    let status = '';
    if (pr === 'Wip') {
      pr = 'Medium';
      status = 'WIP';
    }
    const id = generateTodoId();
    const replacement = `{todo:${pr}:${id}${status ? `:${status}` : ''}|${match[2]}}`;

    newVal += val.substring(lastIdx, matchIdx) + replacement;

    const diff = replacement.length - matchLen;
    if (matchIdx < start) {
      cursorShiftStart += diff;
    }
    if (matchIdx < end) {
      cursorShiftEnd += diff;
    }

    lastIdx = matchIdx + matchLen;
  }

  if (lastIdx === 0) return; // No matches found

  newVal += val.substring(lastIdx);
  ta.value = newVal;
  ta.selectionStart = start + cursorShiftStart;
  ta.selectionEnd = end + cursorShiftEnd;
}

async function processDoneCommandsInText(text: string, taElement: HTMLTextAreaElement | null = null): Promise<void> {
  if (!text) return;
  const regex = /!done\s*(?:@([a-zA-ZÀ-ÿ0-9_-]+)\s*)?"([^"]+)"/gi;
  let match: RegExpExecArray | null;
  let modifiedManifest = false;

  while ((match = regex.exec(text)) !== null) {
    const employee = match[1];
    const taskTitle = match[2].trim().toLowerCase();

    // Find the todo in todosManifest
    const matchedTodo = todosManifest.find(todo => {
      if (todo.priority === 'Done') return false; // already done
      const titleMatch = (todo.title || '').trim().toLowerCase() === taskTitle;
      if (!titleMatch) return false;

      if (employee) {
        return isSameCollaborator(todo.owner || '', employee);
      }
      return isUserTask(todo);
    });

    if (matchedTodo) {
      const prevPriority = matchedTodo.priority;
      const prevStatus = matchedTodo.status || '';
      changeTodoPriority(matchedTodo.id, 'Done');
      const updatedTodo = getTodoById(matchedTodo.id) || matchedTodo;

      // Update linked note if applicable
      await updateTodoLinkedNote(updatedTodo, updatedTodo.title, 'Done', updatedTodo.originalPriority || prevPriority || '', prevStatus);

      // If we have a textarea, update its content directly
      if (taElement) {
        const cursorStart = taElement.selectionStart;
        const cursorEnd = taElement.selectionEnd;
        taElement.value = patchNoteSpanInText(taElement.value, matchedTodo.noteTodoMarkerId || matchedTodo.id, {
          setAttr: {
            'data-todo-priority': 'Done',
            'data-todo-original-priority': updatedTodo.originalPriority || prevPriority || '',
            'data-todo-status': prevStatus
          }
        });
        taElement.selectionStart = cursorStart;
        taElement.selectionEnd = cursorEnd;
      }
      modifiedManifest = true;
    }
  }

  if (modifiedManifest) {
    await saveTodosManifest();
    if (typeof refreshTodoViews === 'function') refreshTodoViews();
  }
}

// ─── Interactive Decisions Modal & Status Editing ───
window.handleDecisionClick = function(element: Element | null, event?: Event): void {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  if (!element) return;

  // Suppress opening global decision modal if clicked inside Perfect Note (Refactor) modal
  if (element.closest('#modal-refactor-proposals, .refactor-proposals-modal')) {
    return;
  }

  const status = element.getAttribute('data-decision-status') || 'active';
  const textSpan = element.querySelector('.note-decision-text');
  let text = element.getAttribute('data-decision-text') || (textSpan ? (textSpan.textContent || '').trim() : (element.textContent || '').trim());
  text = String(text || '').replace(/^!decision:\w+\s*/i, '').trim();

  // Major topics: use the decision's own if set, else default to the note's major topics.
  let majors = decodeTagListFromStorage(element.getAttribute('data-decision-major') || '');
  if (!majors.length && typeof readTagEditor === 'function' && getContainerElement('editor-major')) {
    majors = readTagEditor('editor-major');
  }

  const normText = text.toLowerCase();
  const existsInRegistry = (typeof decisionsList !== 'undefined' && Array.isArray(decisionsList) && decisionsList.some(d => (d.text || '').trim().toLowerCase() === normText)) ||
                           (typeof pendingDecisionsList !== 'undefined' && Array.isArray(pendingDecisionsList) && pendingDecisionsList.some(d => (d.text || '').trim().toLowerCase() === normText)) ||
                           (typeof getAllMetadataDecisionEntries === 'function' && getAllMetadataDecisionEntries().some(d => (d.text || '').trim().toLowerCase() === normText));

  const dec: OverlayDecisionRecord = {
    id: text,
    text,
    status,
    authority: element.getAttribute('data-decision-authority') || 'team',
    impact: element.getAttribute('data-decision-impact') || 'high',
    major_topic_tags: majors,
    rationale: element.getAttribute('data-decision-context') || '',
    isNoteDecision: true,
    isNew: !existsInRegistry
  };

  if (typeof openEditDecisionModal === 'function') {
    openEditDecisionModal(dec, { element, mode: 'note' });
  }
};

// Write the good decision modal's values back onto an inline note-decision span, then persist through
// the editor's autosave (the cleanNode serializer preserves all data-decision-* attributes on save).
window.saveDecisionModalToNote = function(element: HTMLElement | null, v: Record<string, any>): void {
  if (!element) return;
  const status = String(v.status || 'active');

  element.setAttribute('data-decision-status', status);
  element.setAttribute('data-decision-text', String(v.text || ''));
  if (v.authority) element.setAttribute('data-decision-authority', String(v.authority));
  else element.removeAttribute('data-decision-authority');
  if (v.impact) element.setAttribute('data-decision-impact', String(v.impact));
  else element.removeAttribute('data-decision-impact');
  if (Array.isArray(v.major_topic_tags) && v.major_topic_tags.length) {
    element.setAttribute('data-decision-major', encodeTagListToStorage(v.major_topic_tags));
  } else {
    element.removeAttribute('data-decision-major');
  }
  if (v.rationale) element.setAttribute('data-decision-context', String(v.rationale));
  else element.removeAttribute('data-decision-context');

  const textSpan = element.querySelector('.note-decision-text');
  if (textSpan) textSpan.textContent = String(v.text || '');

  const badge = element.querySelector('.pill-decision');
  if (badge) {
    badge.className = `pill-decision pill-decision-${status}`;
    badge.textContent = `!decision:${status}`;
  }

  const editTa = getMainEditorElement();
  if (editTa) {
    editTa.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  }
  const cardEl = element?.closest('[data-note-path]');
  const targetPath = cardEl?.getAttribute('data-note-path') || (typeof currentNote !== 'undefined' ? currentNote?.path : null);
  if (targetPath && typeof notifyDailyReviewNoteChanged === 'function') {
    notifyDailyReviewNoteChanged(targetPath, { decisionText: v.text });
  }
  toast(t('common.noteSaved') || 'Saved ✓');
};

// Remove a decision (matched by text) from a note. If the note is currently open in the editor, edit
// the live DOM and let autosave persist; otherwise rewrite the note file directly and refresh metadata.
window.removeDecisionFromNoteFile = async function(notePath: string, decisionText: string): Promise<void> {
  const target = String(decisionText || '').trim();
  if (!notePath || !target) return;
  if (typeof notifyDailyReviewNoteChanged === 'function') {
    notifyDailyReviewNoteChanged(notePath, { decisionText });
  }

  const matchesText = (el: Element): boolean => {
    const textEl = el.querySelector('.note-decision-text');
    const text = (textEl ? (textEl.textContent || '') : (el.getAttribute('data-decision-text') || el.textContent || '')).trim();
    return text === target;
  };

  // Currently-open note: mutate live DOM + autosave to avoid racing a direct file write.
  if (typeof currentNote !== 'undefined' && currentNote && currentNote.path === notePath) {
    let removed = false;
    const editTa = getMainEditorElement();
    const sumEl = getSummaryEditorElement();
    for (const root of [editTa, sumEl]) {
      root?.querySelectorAll('.note-decision-wrapper').forEach(el => {
        if (matchesText(el)) { el.remove(); removed = true; }
      });
    }
    if (removed) {
      if (editTa) {
        editTa.dispatchEvent(new Event('input', { bubbles: true }));
        if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
      }
      toast(t('common.noteSaved') || 'Saved ✓');
    }
    return;
  }

  try {
    const originalHTML = await StorageAPI.readNoteContent(notePath);
    const parsed = parseNoteHTML(originalHTML);
    const doc2 = new DOMParser().parseFromString(originalHTML, 'text/html');
    let modified = false;
    doc2.querySelectorAll('.note-decision-wrapper').forEach(el => {
      if (matchesText(el)) { el.remove(); modified = true; }
    });
    if (!modified) return;

    const newMainHTML = doc2.querySelector('main')?.innerHTML || parsed.mainHTML || '';
    const changes = {
      title: parsed.title,
      date: parsed.date || '',
      group_tags: parsed.group_tags || [],
      major_topic_tags: parsed.major_topic_tags || [],
      topic_tags: parsed.topic_tags || [],
      extra_tags: parsed.extra_tags || [],
      mainHTML: newMainHTML
    };
    const updatedHTML = applyNoteEdits(originalHTML, changes);
    await StorageAPI.writeNoteContent(notePath, updatedHTML);

    // Refresh metadata decisions for this note so the registry reflects the removal.
    const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(notePath) : null;
    if (meta && typeof extractDecisionsFromHTML === 'function' && typeof upsertMeta === 'function') {
      const decisions = extractDecisionsFromHTML(newMainHTML);
      upsertMeta({ ...meta, decisions, decisionsReady: true, modified: new Date().toISOString() });
    }
    if (typeof collaborativeDataCache !== 'undefined' && collaborativeDataCache && collaborativeDataCache[notePath] && typeof parseNoteContentForCollab === 'function') {
      collaborativeDataCache[notePath] = parseNoteContentForCollab(updatedHTML, notePath);
      if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
    }
    toast(t('common.noteSaved') || 'Saved ✓');
  } catch (e) {
    console.error('Failed to remove decision from note:', notePath, e);
  }
};

function getPastSeriesNotesForNote(note: OverlayNoteRecord | null | undefined): OverlayNoteRecord[] {
  if (!note || !note.id || !plannerEvents) return [];
  const noteId = note.id;
  const readLinkedIds = (event: OverlayPlannerEvent | null | undefined): string[] => {
    if (typeof getPlannerEventLinkedNoteIds === 'function') {
      return getPlannerEventLinkedNoteIds(event as OverlayPlannerEvent, { includePrimary: false });
    }
    return Array.isArray(event?.linkedNoteIds)
      ? event.linkedNoteIds.map(v => String(v || '').trim()).filter(Boolean)
      : [];
  };

  const primaryLinkedEvents = (typeof getPlannerEventsForNote === 'function')
    ? getPlannerEventsForNote(noteId)
    : plannerEvents.filter(e => e.noteId === noteId || (Array.isArray(e.linkedNoteIds) && e.linkedNoteIds.includes(noteId)));
  const recurrenceIds = [...new Set(
    primaryLinkedEvents
      .filter((e): e is OverlayPlannerEvent & { recurrenceId: string } => Boolean(e && e.recurrenceId && e.type !== 'prep'))
      .map(e => e.recurrenceId)
  )];
  const connectedNoteIds = new Set<string>();

  primaryLinkedEvents.forEach(e => {
    if (!e || e.type === 'prep') return;
    if (e.noteId && e.noteId !== noteId) connectedNoteIds.add(e.noteId);
    const linked = readLinkedIds(e);
    linked.forEach(id => {
      if (id && id !== noteId) connectedNoteIds.add(id);
    });
  });

  plannerEvents
    .filter(e => e && e.recurrenceId && recurrenceIds.includes(e.recurrenceId) && e.type !== 'prep')
    .forEach(e => {
      if (e.noteId && e.noteId !== noteId) connectedNoteIds.add(e.noteId);
      const linked = readLinkedIds(e);
      linked.forEach(id => {
        if (id && id !== noteId) connectedNoteIds.add(id);
      });
    });

  if (connectedNoteIds.size === 0) return [];

  const pastNotes: OverlayNoteRecord[] = [];
  connectedNoteIds.forEach(id => {
    const n = getNoteById(id);
    if (n) pastNotes.push(n);
  });
  return pastNotes.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function getNotesSharingTags(note: OverlayNoteRecord | null | undefined): OverlayNoteRecord[] {
  if (!note) return [];
  const noteGroup = new Set(note.group_tags || []);
  const noteMajor = new Set(note.major_topic_tags || []);
  const noteTopic = new Set(note.topic_tags || []);
  const curManifest: OverlayNoteRecord[] = (typeof manifest !== 'undefined' && Array.isArray(manifest))
    ? manifest
    : ((typeof window !== 'undefined' && Array.isArray(overlayWin().manifest)) ? overlayWin().manifest as OverlayNoteRecord[] : []);

  const results: OverlayNoteRecord[] = [];
  for (const n of curManifest) {
    if (n.id === note.id) continue;
    const hasSharedGroup = (n.group_tags || []).some(t => noteGroup.has(t));
    const hasSharedMajor = (n.major_topic_tags || []).some(t => noteMajor.has(t));
    const hasSharedTopic = (n.topic_tags || []).some(t => noteTopic.has(t));
    if (hasSharedGroup || hasSharedMajor || hasSharedTopic) {
      results.push(n);
    }
  }
  return results.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

function closeLinkNotePicker(): void {
  if (typeof window !== 'undefined' && linkNotePickerStoreBridge?.close) {
    linkNotePickerStoreBridge.close();
  }
}

function openLinkNotePicker(anchorBtn: HTMLElement | null, options: Record<string, any> = {}): void {
  if (typeof window !== 'undefined' && linkNotePickerStoreBridge?.open) {
    linkNotePickerStoreBridge.open(anchorBtn, options);
  }
}

function insertLinkedNoteWikiLink(note: RetroNoteEntry | OverlayNoteRecord): void {
  const ta = getMainEditorElement();
  if (!ta) return;

  const isViewMode = (typeof isNoteEditorViewMode === 'function' && isNoteEditorViewMode());
  if (isViewMode) {
    enterOverlayEditMode();
  }

  ta.focus();

  const linkHtml = `<a href="#" class="note-link wiki-link" data-note-id="${escA(note.id || '')}" data-note-path="${escA(note.path || '')}" title="${escA(typeof t === 'function' ? t('editor.openNoteLinkTooltip') || 'Open note' : 'Open note')}: ${escA(note.title || '')}">📝 ${escH(note.title || 'Untitled')}</a>&nbsp;`;
  const isRich = ta.contentEditable === 'true';
  if (isRich) {
    const selection = window.getSelection();
    let inserted = false;
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      if (ta.contains(range.commonAncestorContainer)) {
        document.execCommand('insertHTML', false, linkHtml);
        inserted = true;
      }
    }
    if (!inserted) {
      const p = document.createElement('p');
      p.innerHTML = linkHtml;
      ta.appendChild(p);
    }
  } else {
    const textArea = ta as unknown as HTMLTextAreaElement;
    const linkText = `[[${note.title || ''}]] `;
    const start = textArea.selectionStart;
    const end = textArea.selectionEnd;
    const val = textArea.value || '';
    let newVal: string;
    if (start !== undefined) {
      newVal = val.slice(0, start) + linkText + val.slice(end);
      textArea.value = newVal;
      textArea.selectionStart = textArea.selectionEnd = start + linkText.length;
    } else {
      newVal = val + (val.endsWith('\n') ? '' : '\n') + '\n' + linkText;
      textArea.value = newVal;
    }
  }

  ta.dispatchEvent(new Event('input', { bubbles: true }));
  if (currentNote?.id && typeof syncPlannerAssociationsFromNote === 'function') {
    const currentNoteId = currentNote.id;
    Promise.resolve(syncPlannerAssociationsFromNote(currentNoteId, { addedNoteId: note.id }))
      .then(() => {
        if (typeof _renderPlannerBlocksForNote === 'function') _renderPlannerBlocksForNote(currentNoteId);
      })
      .catch((err: unknown) => console.warn('Could not sync planner note association from note link', err));
  }
  if (typeof renderInspectorPanel === 'function') renderInspectorPanel();
}

window.insertLinkedNoteWikiLink = insertLinkedNoteWikiLink;
window.insertNoteLink = function(anchorBtn?: HTMLElement | null): void {
  const btn = anchorBtn || getLinkNoteButtonElement();
  if (btn) {
    const pickerFn = (typeof globalThis !== 'undefined' && typeof overlayGlobal().openLinkNotePicker === 'function')
      ? (overlayGlobal().openLinkNotePicker as typeof openLinkNotePicker)
      : openLinkNotePicker;
    pickerFn(btn, { activeNoteId: currentNote?.id || undefined });
  }
};

window.focusAndSelectElementContents = function(el: HTMLElement | null): void {
  if (!el) return;
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(range);
  }
};

function handleRichEditorKeydown(e: KeyboardEvent): void {
  const target = e.target as HTMLElement | null;
  if (!target) return;
  const isTodoText = target.classList.contains('note-todo-text');
  const isDecisionText = target.classList.contains('note-decision-text');

  if (!isTodoText && !isDecisionText) return;

  if (e.key === 'Enter') {
    e.preventDefault();
    e.stopPropagation();

    const wrapper = target.closest('.note-todo, .note-decision-wrapper');
    if (!wrapper) return;

    const p = document.createElement('p');
    p.innerHTML = '<br>';
    wrapper.insertAdjacentElement('afterend', p);

    const range = document.createRange();
    const selection = window.getSelection();
    range.setStart(p, 0);
    range.setEnd(p, 0);
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    p.focus();

    const ta = getMainEditorElement();
    if (ta) ta.dispatchEvent(new Event('input', { bubbles: true }));
  }

  if (e.key === 'Backspace') {
    if (target.textContent === '') {
      e.preventDefault();
      e.stopPropagation();
      const wrapper = target.closest('.note-todo, .note-decision-wrapper');
      if (wrapper) {
        const range = document.createRange();
        const selection = window.getSelection();
        range.setStartBefore(wrapper);
        range.collapse(true);
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
        }

        wrapper.remove();

        const ta = getMainEditorElement();
        if (ta) ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }
}

async function generateNoteSummaryWithAI(): Promise<void> {
  if (typeof LLMService === 'undefined' || !LLMService.isEnabled()) {
    toast(typeof t === 'function' ? t('llm.disabledToast') || 'AI is not enabled' : 'AI is not enabled', true);
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }

  const ta = getMainEditorElement();
  if (!ta) {
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }

  const summaryEl = getSummaryEditorElement();
  if (!summaryEl) {
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }

  // Strictly capture the target note context
  const targetNote = (typeof currentNote !== 'undefined' && currentNote) ? { ...currentNote } : null;
  const targetPath = targetNote?.path || (typeof currentNote !== 'undefined' ? currentNote?.path : '');
  const targetId = targetNote?.id || (typeof currentNote !== 'undefined' ? currentNote?.id : '');
  if (!targetNote || !targetPath) {
    if (typeof setAiActionState === 'function') setAiActionState('idle');
    return;
  }

  if (typeof setAiActionState === 'function') {
    setAiActionState('summarizing');
  } else {
    const btn = getSummaryAiButtonElement() as HTMLButtonElement | null;
    if (btn) {
      btn.disabled = true;
      btn.classList.add('loading');
      btn.innerHTML = `${iconHtml('sparkles')} ${typeof t === 'function' ? t('editor.aiSummaryGenerating') || 'Generating...' : 'Generating...'}`;
      btn.title = typeof t === 'function' ? t('editor.aiSummaryGeneratingTooltip') || 'Generating meeting summary with AI...' : 'Generating meeting summary with AI...';
    }
  }

  try {
    const mainHTML = ta.innerHTML;
    const summaryResult = sanitizeAiHtml(await LLMService.generateNoteSummary?.(targetNote, mainHTML));
    if (summaryResult) {
      const isCurrent = typeof currentNote !== 'undefined' && currentNote && (currentNote.path === targetPath || (targetId && currentNote.id === targetId));

      if (isCurrent && currentNote) {
        summaryEl.innerHTML = summaryResult;
        changeNote(currentNote, { summary: summaryResult });
        summaryEl.dispatchEvent(new Event('input', { bubbles: true }));
        if (typeof autoSaveNote === 'function') {
          autoSaveNote({ silent: false });
        } else if (typeof saveCurrentNote === 'function') {
          saveCurrentNote();
        }
        if (typeof syncPreview === 'function') {
          syncPreview();
        }
      } else {
        // User switched to a different note while AI was summarizing — persist directly to target note file & manifest
        try {
          const originalHTML = await StorageAPI.readNoteContent(targetPath);
          const parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(originalHTML) : null;
          const changes = {
            title: targetNote.title ?? parsed?.title ?? '',
            date: targetNote.date ?? parsed?.date ?? '',
            group_tags: targetNote.group_tags ?? parsed?.group_tags ?? [],
            major_topic_tags: targetNote.major_topic_tags ?? parsed?.major_topic_tags ?? [],
            topic_tags: targetNote.topic_tags ?? parsed?.topic_tags ?? [],
            extra_tags: targetNote.extra_tags ?? parsed?.extra_tags ?? [],
            mainHTML: targetNote.mainHTML ?? parsed?.mainHTML ?? '<p></p>',
            summary: summaryResult,
            reviewed: targetNote.reviewed ?? parsed?.reviewed ?? false
          };
          const updatedHTML = applyNoteEdits(originalHTML, changes);
          await StorageAPI.writeNoteContent(targetPath, updatedHTML);
          upsertManifest({ ...targetNote, ...changes, summary: summaryResult, modified: new Date().toISOString() });
          await saveManifest({ force: true });
        } catch (saveErr) {
          console.warn('Failed to background-save summary for target note:', targetPath, saveErr);
        }
      }

      // Update Daily Review note list state if active
      if (typeof DailyReviewController !== 'undefined' && typeof DailyReviewController.updateNoteSummaryBadge === 'function') {
        DailyReviewController.updateNoteSummaryBadge(targetPath, summaryResult);
      }

      toast(typeof t === 'function' ? t('common.summaryGenerated') || 'Summary generated!' : 'Summary generated!');
    } else {
      toast(t('editor.summaryEmpty'), true);
    }
  } catch (e: unknown) {
    console.error('AI Summary generation failed:', e);
    toast(t('editor.summaryFailed', { message: e instanceof Error ? e.message : String(e) }), true);
  } finally {
    if (typeof setAiActionState === 'function') {
      setAiActionState('idle');
    } else {
      const btn = getSummaryAiButtonElement() as HTMLButtonElement | null;
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('loading');
        btn.innerHTML = `${iconHtml('sparkles')} ${typeof t === 'function' ? t('editor.aiSummaryShort') || 'AI' : 'AI'}`;
        btn.title = typeof t === 'function' ? t('editor.aiSummaryTooltip') || 'Generate summary with AI' : 'Generate summary with AI';
      }
    }
  }
}

function cleanHtmlBeforeSave(html: string): string {
  if (!html) return html;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
    const container = doc.body.firstElementChild;
    if (!container) return html;

    // Ensure interactive checkboxes sync checked state to HTML attributes
    container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(chk => {
      chk.toggleAttribute('checked', chk.checked);
    });

    // Clean corrections
    const corrections = container.querySelectorAll('.inline-correction-wrapper');
    corrections.forEach(wrapper => {
      const delSpan = wrapper.querySelector('.inline-correction-del-line');
      if (delSpan) {
        // Remove diff change tags inside delSpan before unwrapping
        delSpan.querySelectorAll('.diff-change-del').forEach(d => {
          const parentNode = d.parentNode;
          while (d.firstChild && parentNode) parentNode.insertBefore(d.firstChild, d);
          d.remove();
        });
        delSpan.querySelectorAll('.inline-correction-hover-actions, .diff-change-ins').forEach(el => el.remove());
        const parent = wrapper.parentNode;
        while (delSpan.firstChild && parent) {
          parent.insertBefore(delSpan.firstChild, wrapper);
        }
      }
      wrapper.remove();
    });

    // Clean proposals
    const proposals = container.querySelectorAll('.inline-proposal-wrapper');
    proposals.forEach(wrapper => {
      wrapper.remove();
    });

    // Clean KaTeX rendered elements so math stays clean
    container.querySelectorAll('.katex-rendered, [data-latex]').forEach(mathEl => {
      const rawFormula = mathEl.getAttribute('data-latex') || mathEl.getAttribute('data-formula') || '';
      if (rawFormula) {
        mathEl.innerHTML = '';
        mathEl.removeAttribute('data-katex-rendered');
      }
    });
    container.querySelectorAll('.katex, .katex-html').forEach(k => {
      const parentMath = k.closest('[data-latex], .katex-math-span');
      if (!parentMath) k.remove();
    });

    const cleanedHtml = container.innerHTML;
    if (typeof sanitizeHtmlContent === 'function') {
      return sanitizeHtmlContent(cleanedHtml);
    }
    return cleanedHtml;
  } catch(e) {
    console.error('cleanHtmlBeforeSave failed', e);
    return typeof sanitizeHtmlContent === 'function' ? sanitizeHtmlContent(html) : html;
  }
}
window.cleanHtmlBeforeSave = cleanHtmlBeforeSave;

function convertMentionsToPills(html: string): string {
  return html || '';
}
window.convertMentionsToPills = convertMentionsToPills;

function computeWordDiffHtml(oldStr: string, newStr: string): { redHTML: string; greenHTML: string } {
  const oldText = String(oldStr || '').trim();
  const newText = String(newStr || '').trim();
  if (!oldText) {
    return {
      redHTML: '',
      greenHTML: `<span class="diff-change-ins">${convertMentionsToPills(escH(newText))}</span>`
    };
  }
  if (!newText) {
    return {
      redHTML: `<span class="diff-change-del">${escH(oldText)}</span>`,
      greenHTML: ''
    };
  }

  const tokenize = (str: string): string[] => String(str || '').match(/\S+|\s+/g) || [];
  const oldTokens = tokenize(oldText);
  const newTokens = tokenize(newText);

  const n = oldTokens.length;
  const m = newTokens.length;

  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      if (oldTokens[i] === newTokens[j]) {
        dp[i + 1][j + 1] = dp[i][j] + 1;
      } else {
        dp[i + 1][j + 1] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  let i = n, j = m;
  const delTokens: Array<{ type: 'same' | 'del'; text: string }> = [];
  const insTokens: Array<{ type: 'same' | 'ins'; text: string }> = [];

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldTokens[i - 1] === newTokens[j - 1]) {
      delTokens.unshift({ type: 'same', text: oldTokens[i - 1] });
      insTokens.unshift({ type: 'same', text: newTokens[j - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      insTokens.unshift({ type: 'ins', text: newTokens[j - 1] });
      j--;
    } else if (i > 0 && (j === 0 || dp[i][j - 1] < dp[i - 1][j])) {
      delTokens.unshift({ type: 'del', text: oldTokens[i - 1] });
      i--;
    }
  }

  let redHTML = '';
  let curDel = '';
  for (const tok of delTokens) {
    if (tok.type === 'del') {
      curDel += tok.text;
    } else {
      if (curDel) {
        redHTML += `<span class="diff-change-del">${escH(curDel)}</span>`;
        curDel = '';
      }
      redHTML += escH(tok.text);
    }
  }
  if (curDel) {
    redHTML += `<span class="diff-change-del">${escH(curDel)}</span>`;
  }

  let greenHTML = '';
  let curIns = '';
  for (const tok of insTokens) {
    if (tok.type === 'ins') {
      curIns += tok.text;
    } else {
      if (curIns) {
        greenHTML += `<span class="diff-change-ins">${convertMentionsToPills(escH(curIns))}</span>`;
        curIns = '';
      }
      greenHTML += convertMentionsToPills(escH(tok.text));
    }
  }
  if (curIns) {
    greenHTML += `<span class="diff-change-ins">${convertMentionsToPills(escH(curIns))}</span>`;
  }

  return { redHTML, greenHTML };
}
window.computeWordDiffHtml = computeWordDiffHtml;

function acceptInlineCorrection(wrapper: Element | null): void {
  if (!wrapper) return;
  const parent = wrapper.parentNode as HTMLElement | null;
  if (!parent) return;

  let proposalType = wrapper.getAttribute('data-proposal-type');
  if (!proposalType) {
    if (wrapper.classList.contains('inline-todo-proposal') || wrapper.classList.contains('inline-proposal-todo')) proposalType = 'todo';
    else if (wrapper.classList.contains('inline-decision-proposal') || wrapper.classList.contains('inline-proposal-decision')) proposalType = 'decision';
    else if (wrapper.classList.contains('inline-colleague-proposal') || wrapper.classList.contains('inline-proposal-colleague') || wrapper.classList.contains('inline-proposal-delegation')) proposalType = 'colleague';
    else if (wrapper.classList.contains('inline-note-proposal') || wrapper.classList.contains('inline-proposal-note')) proposalType = 'note';
  }

  if (proposalType === 'todo') {
    const todoId = wrapper.getAttribute('data-todo-id') || (typeof generateTodoId === 'function' ? generateTodoId() : ('todo-' + Date.now() + Math.random().toString(36).slice(2, 6)));
    let title = wrapper.getAttribute('data-todo-title');
    if (!title) {
      title = (typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(wrapper as HTMLElement) : 'New Task';
    }
    title = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(title) : (title || 'New Task');
    const priority = wrapper.getAttribute('data-todo-priority') || wrapper.querySelector('.todo-urgency-value')?.textContent?.trim() || 'Medium';
    const ownerEl = wrapper.querySelector('.owner-tag, [data-owner]');
    const rawOwner = wrapper.getAttribute('data-todo-owner') || wrapper.getAttribute('data-owner') || (ownerEl ? (ownerEl.getAttribute('data-owner') || ownerEl.textContent || '').replace(/^[👤@\s]+/, '').trim() : '') || 'me';
    const ownerId = (typeof resolveColleagueId === 'function') ? (resolveColleagueId(rawOwner, { allowCreate: false, allowMe: true }) || 'me') : rawOwner;
    const ownerDisplayName = (typeof getColleagueLabelById === 'function') ? getColleagueLabelById(ownerId, ownerId === 'me' ? 'me' : rawOwner) : (ownerId === 'me' ? 'me' : rawOwner);
    const ownerBadgeLabel = ownerDisplayName ? (ownerDisplayName === 'me' ? '@me' : `@${ownerDisplayName.replace(/^@/, '')}`) : '';
    const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';

    const todoChipHtml = `<span class="note-todo" data-todo-id="${escA(todoId)}" data-importance="${escA(priority)}" data-urgency="Medium" data-owner="${escA(ownerDisplayName)}" data-owner-id="${escA(ownerId)}" data-todo-priority="${escA(priority)}" contenteditable="false">` +
      `<span class="note-todo-badge imp-${escA(priority.toLowerCase())}" contenteditable="false" title="Importance: ${escA(priority)}">⚡ ${escH(priority)}</span> ` +
      (ownerBadgeLabel ? `<span class="note-todo-badge owner-tag inline-reassign-owner" contenteditable="false" title="${escA(reassignTooltip)}">👤 ${escH(ownerBadgeLabel)}</span> ` : '') +
      `<span class="note-todo-text" contenteditable="true">${escH(title)}</span>` +
      `</span>`;

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    containerEl.innerHTML = convertMentionsToPills(todoChipHtml);

    parent.replaceChild(containerEl, wrapper);

    if (typeof AIChatController !== 'undefined' && typeof AIChatController.executeSuggestion === 'function') {
      const noteWs = (typeof currentNote !== 'undefined' && currentNote)
        ? ((typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(currentNote) : '') || currentNote.workstream || (Array.isArray(currentNote.workstreams) ? currentNote.workstreams[0] : '') || '')
        : '';
      AIChatController.executeSuggestion({
        action: 'create_todo',
        properties: { id: todoId, title, priority, context: title, workstream: noteWs }
      });
    }
  } else if (proposalType === 'decision') {
    let title = wrapper.getAttribute('data-decision-title');
    if (!title) {
      const textEl = wrapper.querySelector('.note-decision-text, strong, .inline-proposal-body');
      title = textEl ? (textEl.textContent || '').trim() : 'New Decision';
    }
    const status = wrapper.getAttribute('data-decision-status') || 'active';
    const badgeText = `!decision:${status}`;

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    const decisionContent = convertMentionsToPills(`<span class="note-decision-wrapper note-decision-draft" data-decision-status="${status}" data-decision-text="${escH(title)}" contenteditable="false"><strong class="pill-decision pill-decision-${status}" contenteditable="false">${escH(badgeText)}</strong> <span class="note-decision-text" contenteditable="true">${escH(title)}</span></span>`);
    containerEl.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(decisionContent) : decisionContent;

    parent.replaceChild(containerEl, wrapper);
  } else if (proposalType === 'colleague') {
    let name = wrapper.getAttribute('data-colleague-name');
    const task = wrapper.getAttribute('data-colleague-task') || '';
    if (!name) {
      const textEl = wrapper.querySelector('strong');
      name = textEl ? (textEl.textContent || '').replace(/^@/, '').trim() : 'Colleague';
    }

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    const colleagueContent = convertMentionsToPills(`<span class="pill-delegation" data-owner="${escH(name)}" contenteditable="false">@${escH(name)}</span> ${escH(task)}`);
    containerEl.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(colleagueContent) : colleagueContent;

    parent.replaceChild(containerEl, wrapper);
  } else if (proposalType === 'note') {
    const noteTitle = wrapper.getAttribute('data-note-title');
    const notePath = wrapper.getAttribute('data-note-path') || '';
    const noteId = wrapper.getAttribute('data-note-id') || '';
    let noteEntry: OverlayNoteRecord | undefined;
    if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
      noteEntry = (noteId ? manifest.find(n => n.id === noteId) : undefined) ||
                  (notePath ? manifest.find(n => n.path === notePath) : undefined) ||
                  (noteTitle ? manifest.find(n => (n.title || '').toLowerCase() === (noteTitle || '').toLowerCase()) : undefined);
    }
    const finalTitle = noteEntry?.title || noteTitle || 'Untitled';
    const finalPath = noteEntry?.path || notePath;
    const finalId = noteEntry?.id || noteId;
    const openTooltip = (typeof t === 'function' ? t('editor.openNoteLinkTooltip') || 'Open linked note' : 'Open linked note') + ': ' + finalTitle;

    const linkHtml = `<a href="#" class="note-link wiki-link" data-note-id="${escA(finalId)}" data-note-path="${escA(finalPath)}" title="${escA(openTooltip)}">📝 ${escH(finalTitle)}</a>&nbsp;`;

    const isInsideList = parent.tagName === 'UL' || parent.tagName === 'OL';
    const containerEl = document.createElement(isInsideList ? 'li' : 'p');
    containerEl.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(linkHtml) : linkHtml;

    parent.replaceChild(containerEl, wrapper);

    if (typeof currentNote !== 'undefined' && currentNote?.id && typeof syncPlannerAssociationsFromNote === 'function' && finalId) {
      Promise.resolve(syncPlannerAssociationsFromNote(currentNote.id, { addedNoteId: finalId })).catch((err: unknown) => console.warn(err));
    }
  } else {
    const insSpan = wrapper.querySelector('.inline-correction-ins-line');
    if (insSpan) {
      const temp = document.createElement('div');
      temp.innerHTML = insSpan.innerHTML;

      temp.querySelectorAll('.inline-correction-hover-actions, .inline-diff-gutter, .diff-change-del').forEach(el => el.remove());

      temp.querySelectorAll('.diff-change-ins').forEach(span => {
        const frag = document.createDocumentFragment();
        const div = document.createElement('div');
        div.innerHTML = span.innerHTML;
        while (div.firstChild) {
          frag.appendChild(div.firstChild);
        }
        span.parentNode?.replaceChild(frag, span);
      });

      const origTag = wrapper.getAttribute('data-original-tag');
      const safeTag = origTag && /^[a-z0-9]+$/i.test(origTag) && ['p', 'div', 'span', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote'].includes(origTag.toLowerCase()) ? origTag.toLowerCase() : null;
      const mentionsPilled = convertMentionsToPills(temp.innerHTML);
      const safePills = sanitizeAiHtml(mentionsPilled);
      if (safeTag) {
        const elem = document.createElement(safeTag);
        elem.innerHTML = safePills;
        parent.replaceChild(elem, wrapper);
      } else {
        const span = document.createElement('span');
        span.innerHTML = safePills;
        const frag = document.createDocumentFragment();
        while (span.firstChild) {
          frag.appendChild(span.firstChild);
        }
        parent.replaceChild(frag, wrapper);
      }
    } else {
      wrapper.remove();
    }
  }

  const cardIndexAttr = wrapper.getAttribute('data-card-index');
  if (cardIndexAttr !== null && typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
    const idx = parseInt(cardIndexAttr, 10);
    if (!isNaN(idx)) {
      const state = getAiState(currentNote);
      if (state) {
        if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
        state.proposalStates[idx] = 'applied';
      }
    }
  }

  const ta = getMainEditorElement();
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  }
}

function rejectInlineCorrection(wrapper: Element | null): void {
  if (!wrapper) return;
  const parent = wrapper.parentNode as HTMLElement | null;
  if (!parent) return;

  let proposalType = wrapper.getAttribute('data-proposal-type');
  if (!proposalType) {
    if (wrapper.classList.contains('inline-todo-proposal') || wrapper.classList.contains('inline-proposal-todo')) proposalType = 'todo';
    else if (wrapper.classList.contains('inline-decision-proposal') || wrapper.classList.contains('inline-proposal-decision')) proposalType = 'decision';
    else if (wrapper.classList.contains('inline-colleague-proposal') || wrapper.classList.contains('inline-proposal-colleague') || wrapper.classList.contains('inline-proposal-delegation')) proposalType = 'colleague';
  }

  if (proposalType === 'todo' || proposalType === 'decision' || proposalType === 'colleague') {
    wrapper.remove();
  } else {
    const delSpan = wrapper.querySelector('.inline-correction-del-line');
    if (delSpan) {
      const temp = document.createElement('div');
      temp.innerHTML = delSpan.innerHTML;

      temp.querySelectorAll('.inline-correction-hover-actions, .inline-diff-gutter, .diff-change-ins').forEach(el => el.remove());

      temp.querySelectorAll('.diff-change-del').forEach(span => {
        const frag = document.createDocumentFragment();
        const div = document.createElement('div');
        div.innerHTML = span.innerHTML;
        while (div.firstChild) {
          frag.appendChild(div.firstChild);
        }
        span.parentNode?.replaceChild(frag, span);
      });

      const origTag = wrapper.getAttribute('data-original-tag');
      const safeTag = origTag && /^[a-z0-9]+$/i.test(origTag) && ['p', 'div', 'span', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote'].includes(origTag.toLowerCase()) ? origTag.toLowerCase() : null;
      const mentionsPilled = convertMentionsToPills(temp.innerHTML);
      const safePills = sanitizeAiHtml(mentionsPilled);
      if (safeTag) {
        const elem = document.createElement(safeTag);
        elem.innerHTML = safePills;
        parent.replaceChild(elem, wrapper);
      } else {
        const span = document.createElement('span');
        span.innerHTML = safePills;
        const frag = document.createDocumentFragment();
        while (span.firstChild) {
          frag.appendChild(span.firstChild);
        }
        parent.replaceChild(frag, wrapper);
      }
    } else {
      wrapper.remove();
    }
  }

  const cardIndexAttr = wrapper.getAttribute('data-card-index');
  if (cardIndexAttr !== null && typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
    const idx = parseInt(cardIndexAttr, 10);
    if (!isNaN(idx)) {
      const state = getAiState(currentNote);
      if (state) {
        if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
        state.proposalStates[idx] = 'dropped';
      }
    }
  }

  const ta = getMainEditorElement();
  if (ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
  }
}

function renderAiSuggestions(parsedData: Record<string, any> | null | undefined, _note?: OverlayNoteRecord | null): void {
  if (!parsedData || !Array.isArray(parsedData.suggested_actions)) return;

  const editor = getMainEditorElement();
  if (!editor) return;

  let blocks = Array.from(editor.querySelectorAll<HTMLElement>('p, li, blockquote, h1, h2, h3, h4, h5, h6, div.note-block'));
  if (blocks.length === 0 && editor.children.length === 0 && (editor.textContent || '').trim()) {
    const p = document.createElement('p');
    p.innerHTML = editor.innerHTML;
    editor.innerHTML = '';
    editor.appendChild(p);
    blocks = [p];
  }

  let cardIndex = Date.now() + Math.floor(Math.random() * 1000);

  const blockCorrectionsMap = new Map<HTMLElement, Array<{ act: Record<string, any>; target: string; replacement: string }>>();
  const otherActions: Array<{ act: Record<string, any>; actionType: string; props: Record<string, any>; target: string }> = [];

  (parsedData.suggested_actions as Array<Record<string, any>>).forEach(act => {
    const actionType = String(act.action || act.kind || '').toLowerCase();
    const props = (act.properties || act) as Record<string, any>;
    const target = String(props.target_string || props.target || props.original || '');

    if (actionType === 'text_correction' || actionType === 'text_mutation' || actionType === 'correction') {
      if (!target) return;
      const block = blocks.find(b => b.isConnected && !b.closest('.inline-correction-wrapper, .inline-proposal-wrapper') && (b.innerText || b.textContent || '').includes(target));
      if (block) {
        let list = blockCorrectionsMap.get(block);
        if (!list) {
          list = [];
          blockCorrectionsMap.set(block, list);
        }
        const replacement = String(props.replacement_text || props.replacement || props.corrected || target);
        list.push({ act, target, replacement });
      }
    } else {
      otherActions.push({ act, actionType, props, target });
    }
  });

  // Render merged text corrections per block
  blockCorrectionsMap.forEach((corrections, block) => {
    if (!block.parentNode) return;

    const originalTag = block.tagName ? block.tagName.toLowerCase() : 'p';
    const originalText = (block.innerText || block.textContent || '').trim();
    let updatedText = originalText;

    corrections.forEach(c => {
      if (c.target && c.replacement && c.target !== c.replacement) {
        const escaped = c.target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        updatedText = updatedText.replace(new RegExp(escaped, 'g'), c.replacement);
      }
    });

    if (updatedText !== originalText) {
      const { redHTML, greenHTML } = computeWordDiffHtml(originalText, updatedText);

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-correction-wrapper';
      wrapper.setAttribute('data-card-index', String(cardIndex++));
      wrapper.setAttribute('data-original-tag', originalTag);
      wrapper.setAttribute('contenteditable', 'false');

      wrapper.innerHTML = `
        <div class="inline-correction-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" title="${escA(t('chat.accept'))}">✓ ${escH(t('chat.accept'))}</button>
          <button class="inline-hover-btn btn-reject" type="button" title="${escA(t('llm.reject'))}">✕ ${escH(t('llm.reject'))}</button>
        </div>
        <div class="inline-correction-del-line" contenteditable="false">${redHTML}</div>
        <div class="inline-correction-ins-line" contenteditable="true">${greenHTML}</div>
      `;

      block.parentNode.replaceChild(wrapper, block);
    }
  });

  // Render non-correction proposal cards (todos, decisions, colleagues)
  otherActions.forEach(({ actionType, props, target }) => {
    if (actionType === 'create_todo') {
      const title = String(props.title || target || 'New Task');
      const priority = String(props.priority || 'Medium');

      let targetBlock: HTMLElement | null = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target)) || null;
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const ownerName = String(props.owner || props.colleague || props.person || 'me');
      const ownerLabel = ownerName === 'me' ? '@me' : `@${ownerName.replace(/^@/, '')}`;
      const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-todo-proposal';
      wrapper.setAttribute('data-card-index', String(cardIndex++));
      wrapper.setAttribute('data-proposal-type', 'todo');
      wrapper.setAttribute('data-todo-title', title);
      wrapper.setAttribute('data-todo-priority', priority);
      wrapper.setAttribute('data-todo-owner', ownerName);
      wrapper.setAttribute('contenteditable', 'false');
      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" title="${escA(t('chat.accept'))}">✓ ${escH(t('chat.accept'))}</button>
          <button class="inline-hover-btn btn-reject" type="button" title="${escA(t('llm.reject'))}">✕ ${escH(t('llm.reject'))}</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: var(--font-size-ui); background: var(--bg-hover, rgba(16,185,129,0.08)); border-left: 3px solid #10b981; border-radius: var(--radius-xs); margin: 4px 0;">
          <span style="font-weight:600; color:#059669;">${escH(t('editor.proposedTask'))}</span> <strong>${escH(title)}</strong> (${escH(/^(High|Medium|Low)$/.test(priority) ? t(`todo.priority${priority}`) : priority)}) <span class="note-todo-badge owner-tag inline-reassign-owner" data-owner="${escA(ownerName)}" contenteditable="false" title="${escA(reassignTooltip)}" style="cursor:pointer; margin-left:6px;">👤 ${escH(ownerLabel)}</span>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    }
    else if (actionType === 'log_decision' || actionType === 'create_decision') {
      const title = String(props.title || props.text || target || 'New Decision');
      const status = String(props.status || 'active');

      let targetBlock: HTMLElement | null = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target)) || null;
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-decision-proposal';
      wrapper.setAttribute('data-card-index', String(cardIndex++));
      wrapper.setAttribute('data-proposal-type', 'decision');
      wrapper.setAttribute('data-decision-title', title);
      wrapper.setAttribute('data-decision-status', status);
      wrapper.setAttribute('contenteditable', 'false');
      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" title="${escA(t('chat.accept'))}">✓ ${escH(t('chat.accept'))}</button>
          <button class="inline-hover-btn btn-reject" type="button" title="${escA(t('llm.reject'))}">✕ ${escH(t('llm.reject'))}</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: var(--font-size-ui); background: var(--bg-hover, rgba(59,130,246,0.08)); border-left: 3px solid #3b82f6; border-radius: var(--radius-xs); margin: 4px 0;">
          <span style="font-weight:600; color:#2563eb;">${escH(t('editor.proposedDecision'))}</span> <strong>${escH(title)}</strong>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    }
    else if (actionType === 'create_colleague_mention' || actionType === 'mention_colleague') {
      const colleagueName = String(props.name || props.colleague || 'Colleague');
      const taskText = String(props.context || props.title || '');
      const reassignTooltip = typeof t === 'function' ? (t('todo.reassignColleagueTooltip') || 'Click to reassign colleague') : 'Click to reassign colleague';

      let targetBlock: HTMLElement | null = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target)) || null;
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-colleague-proposal';
      wrapper.setAttribute('data-card-index', String(cardIndex++));
      wrapper.setAttribute('data-proposal-type', 'colleague');
      wrapper.setAttribute('data-colleague-name', colleagueName);
      wrapper.setAttribute('data-colleague-task', taskText);
      wrapper.setAttribute('contenteditable', 'false');

      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" title="${escA(t('chat.accept'))}">✓ ${escH(t('chat.accept'))}</button>
          <button class="inline-hover-btn btn-reject" type="button" title="${escA(t('llm.reject'))}">✕ ${escH(t('llm.reject'))}</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: var(--font-size-ui); background: var(--bg-hover, rgba(168,85,247,0.08)); border-left: 3px solid #a855f7; border-radius: var(--radius-xs); margin: 4px 0;">
          <span style="font-weight:600; color:#9333ea;">${escH(t('editor.proposedColleague'))}</span> <span class="note-todo-badge owner-tag pill-delegation inline-reassign-owner" data-owner="${escA(colleagueName)}" contenteditable="false" title="${escA(reassignTooltip)}" style="cursor:pointer;">@${escH(colleagueName)}</span> <span style="font-size:var(--font-size-caption); opacity:0.8;">(${escH(taskText)})</span>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    } else if (actionType === 'link_note' || actionType === 'note_link' || actionType === 'propose_note_link') {
      const noteTitle = String(props.title || props.note_title || target || 'Linked Note');
      const notePath = String(props.path || props.note_path || '');
      const noteId = String(props.id || props.note_id || '');
      let noteEntry: OverlayNoteRecord | undefined;
      if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
        noteEntry = (noteId ? manifest.find(n => n.id === noteId) : undefined) ||
                    (notePath ? manifest.find(n => n.path === notePath) : undefined) ||
                    (noteTitle ? manifest.find(n => (n.title || '').toLowerCase() === noteTitle.toLowerCase()) : undefined);
      }
      const finalTitle = noteEntry?.title || noteTitle;
      const finalPath = noteEntry?.path || notePath;
      const finalId = noteEntry?.id || noteId;

      let targetBlock: HTMLElement | null = null;
      if (target) {
        targetBlock = blocks.find(b => b.isConnected && (b.innerText || b.textContent || '').includes(target)) || null;
      }
      if (!targetBlock && blocks.length > 0) {
        targetBlock = blocks[blocks.length - 1];
      }
      if (!targetBlock || !targetBlock.parentNode) return;

      const acceptTooltip = typeof t === 'function' ? (t('editor.acceptNoteLinkTooltip') || 'Accept note link') : 'Accept note link';
      const rejectTooltip = typeof t === 'function' ? (t('editor.rejectNoteLinkTooltip') || 'Reject note link') : 'Reject note link';

      const wrapper = document.createElement('div');
      wrapper.className = 'inline-proposal-wrapper inline-note-proposal';
      wrapper.setAttribute('data-card-index', String(cardIndex++));
      wrapper.setAttribute('data-proposal-type', 'note');
      wrapper.setAttribute('data-note-title', finalTitle);
      wrapper.setAttribute('data-note-path', finalPath);
      wrapper.setAttribute('data-note-id', finalId);
      wrapper.setAttribute('contenteditable', 'false');

      wrapper.innerHTML = `
        <div class="inline-proposal-hover-actions" contenteditable="false">
          <button class="inline-hover-btn btn-accept" type="button" title="${escA(acceptTooltip)}">✓ ${escH(t('chat.accept'))}</button>
          <button class="inline-hover-btn btn-reject" type="button" title="${escA(rejectTooltip)}">✕ ${escH(t('llm.reject'))}</button>
        </div>
        <div class="inline-proposal-content" style="padding: 6px 10px; font-size: var(--font-size-ui); background: var(--bg-hover, rgba(59,130,246,0.08)); border-left: 3px solid #3b82f6; border-radius: var(--radius-xs); margin: 4px 0;">
          <span style="font-weight:600; color:#2563eb;">${escH(t('editor.proposedNoteLink'))}</span> <strong>${escH(finalTitle)}</strong>
        </div>
      `;

      if (targetBlock.nextSibling) {
        targetBlock.parentNode.insertBefore(wrapper, targetBlock.nextSibling);
      } else {
        targetBlock.parentNode.appendChild(wrapper);
      }
    }
  });

  editor.dispatchEvent(new Event('input', { bubbles: true }));
}

overlayWin().renderAiSuggestions = renderAiSuggestions;
window.acceptInlineCorrection = acceptInlineCorrection;
window.rejectInlineCorrection = rejectInlineCorrection;

function _findInlineProposalWrapperByIndex(target: string | number): Element | null {
  const selector = `.inline-correction-wrapper[data-card-index="${target}"], .inline-proposal-wrapper[data-card-index="${target}"]`;
  return (
    getMainEditorElement()?.querySelector(selector) ||
    getSummaryEditorElement()?.querySelector(selector) ||
    null
  );
}

overlayWin().acceptInlineProposal = function(target: Element | string | number): void {
  let wrapper: Element | null = null;
  if (target && typeof target === 'object' && target.nodeType === 1) {
    wrapper = target.closest('.inline-proposal-wrapper, .inline-correction-wrapper');
  } else if (typeof target === 'string' || typeof target === 'number') {
    wrapper = _findInlineProposalWrapperByIndex(target);
  }

  if (wrapper) {
    acceptInlineCorrection(wrapper);
  } else if (typeof target === 'number' || typeof target === 'string') {
    const idx = typeof target === 'number' ? target : parseInt(target, 10);
    if (!isNaN(idx) && typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
      const state = getAiState(currentNote);
      if (state && Array.isArray(state.proposalCards)) {
        const card = state.proposalCards[idx];
        if (card) {
          if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
          state.proposalStates[idx] = 'applied';
          if (typeof AIChatController !== 'undefined' && typeof AIChatController.executeSuggestion === 'function') {
            AIChatController.executeSuggestion(card);
          }
        }
      }
    }
  }
};

overlayWin().rejectInlineProposal = function(target: Element | string | number): void {
  let wrapper: Element | null = null;
  if (target && typeof target === 'object' && target.nodeType === 1) {
    wrapper = target.closest('.inline-proposal-wrapper, .inline-correction-wrapper');
  } else if (typeof target === 'string' || typeof target === 'number') {
    wrapper = _findInlineProposalWrapperByIndex(target);
  }

  if (wrapper) {
    rejectInlineCorrection(wrapper);
  } else if (typeof target === 'number' || typeof target === 'string') {
    const idx = typeof target === 'number' ? target : parseInt(target, 10);
    if (!isNaN(idx) && typeof currentNote !== 'undefined' && currentNote && typeof getAiState === 'function') {
      const state = getAiState(currentNote);
      if (state && Array.isArray(state.proposalCards)) {
        if (!Array.isArray(state.proposalStates)) state.proposalStates = [];
        state.proposalStates[idx] = 'dropped';
      }
    }
  }
};

overlayWin().applyInlineProposal = overlayWin().acceptInlineProposal;

// Delegate Accept/Reject button clicks inside the editor (using capture phase for robust click handling)
const handleInlineProposalButtonClick = (e: Event): void => {
  const targetEl = e.target as Element | null;
  const urgencyOption = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest<HTMLElement>('.todo-urgency-opt') : null;
  if (urgencyOption) {
    if (e.type === 'click') {
      e.stopPropagation();
      window.setTodoUrgencyInline?.(urgencyOption, (urgencyOption.textContent || '').trim());
    }
    return;
  }
  const btn = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest('.inline-hover-btn, .btn-accept, .btn-reject') : null;
  if (!btn) return;

  const wrapper = btn.closest('.inline-proposal-wrapper, .inline-correction-wrapper');
  if (!wrapper) return;

  e.preventDefault();
  e.stopPropagation();

  if (btn.classList.contains('btn-accept')) {
    acceptInlineCorrection(wrapper);
  } else if (btn.classList.contains('btn-reject')) {
    rejectInlineCorrection(wrapper);
  }
};

if (typeof document !== 'undefined') {
  document.addEventListener('click', handleInlineProposalButtonClick, true);
  document.addEventListener('mousedown', handleInlineProposalButtonClick, true);

  // Cmd+Enter / Ctrl+Enter shortcut to accept inline line-level correction or proposal
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      let wrapper: Element | null = null;
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const container = sel.getRangeAt(0).commonAncestorContainer;
        const node = container && container.nodeType === 1 ? (container as Element) : (container ? container.parentElement : null);
        wrapper = node ? node.closest('.inline-correction-wrapper, .inline-proposal-wrapper') : null;
      }
      if (!wrapper && document.activeElement) {
        wrapper = document.activeElement.closest('.inline-correction-wrapper, .inline-proposal-wrapper');
      }
      if (wrapper) {
        e.preventDefault();
        e.stopPropagation();
        acceptInlineCorrection(wrapper);
      }
    }
  }, true);
}

window.generateNoteSummaryWithAI = generateNoteSummaryWithAI;






export function installOverlayModule(): void {
  if (typeof handleImagePaste === 'undefined') installOverlayMediaModule();
  installModalBackdropListeners();
  installModalWindowCompat();
  currentNestedNotePath = null;
  overlayStack = [];
  activeInspectorTab = 'A';
  paneEditorOn = true;
  panePreviewOn = false;
  _lastImageStripSignature = '';
  showDecisionPicker = false;
  decisionPickerQuery = '';
  _activeOpenNotePath = null;
  _activeOpenNotePromise = null;
  _isNoteLoading = false;
  _lastNoteOpenedAt = 0;
  _autoSaveTimer = null;
  _autoSaveMaxWaitTimer = null;
  _editorInputRefreshTimer = null;
  _noteCloseInProgress = false;
  _lastFocusedEditor = null;
  const stateBindings: Array<[string, () => unknown, (v: unknown) => void]> = [
    ["_activeSavePromise", () => _activeSavePromise, (v) => { _activeSavePromise = v as Promise<boolean> | null; }],
    ["_noteCloseInProgress", () => _noteCloseInProgress, (v) => { _noteCloseInProgress = v as boolean; }],
    ["_lastFocusedEditor", () => _lastFocusedEditor, (v) => { _lastFocusedEditor = v as HTMLElement | null; }],
    ["overlayStack", () => overlayStack, (v) => { overlayStack = v as Array<string | null | undefined>; }],
    ["activeInspectorTab", () => activeInspectorTab, (v) => { activeInspectorTab = v as NoteInspectorTabId; }],
    ["paneEditorOn", () => paneEditorOn, (v) => { paneEditorOn = v as boolean; }],
    ["panePreviewOn", () => panePreviewOn, (v) => { panePreviewOn = v as boolean; }],
    ["_lastImageStripSignature", () => _lastImageStripSignature, (v) => { _lastImageStripSignature = v as string | null; }],
    ["showDecisionPicker", () => showDecisionPicker, (v) => { showDecisionPicker = v as boolean; }],
    ["decisionPickerQuery", () => decisionPickerQuery, (v) => { decisionPickerQuery = v as string; }],
    ["_activeOpenNotePath", () => _activeOpenNotePath, (v) => { _activeOpenNotePath = v as string | null; }],
    ["_activeOpenNotePromise", () => _activeOpenNotePromise, (v) => { _activeOpenNotePromise = v as Promise<void> | null; }],
    ["_isNoteLoading", () => _isNoteLoading, (v) => { _isNoteLoading = v as boolean; }],
    ["_lastNoteOpenedAt", () => _lastNoteOpenedAt, (v) => { _lastNoteOpenedAt = v as number; }],
    ["_autoSaveTimer", () => _autoSaveTimer, (v) => { _autoSaveTimer = v as ReturnType<typeof setTimeout> | null; }],
    ["_autoSaveMaxWaitTimer", () => _autoSaveMaxWaitTimer, (v) => { _autoSaveMaxWaitTimer = v as ReturnType<typeof setTimeout> | null; }],
    ["_editorInputRefreshTimer", () => _editorInputRefreshTimer, (v) => { _editorInputRefreshTimer = v as ReturnType<typeof setTimeout> | null; }],
    ["currentNestedNotePath", () => currentNestedNotePath, (v) => { currentNestedNotePath = v as string | null; }]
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
