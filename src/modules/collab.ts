import { isAssociatedNote } from '../services/associatedNotes';
import { withNoteWindow } from '../services/noteWindowReservation';
import { sanitizeUntrustedHtml } from '../services/htmlSanitizer';
import type React from 'react';
import {
  collabStoreBridge,
  getCollabLayoutHostElement,
  getDecisionsExportFormat,
  getRegisterUnifiedToolbarElement,
  getTeamPanelElement,
  highlightDecisionInStore,
} from '../store/collabStore';
import { collabDialogsStoreBridge, collabOverlaysStoreBridge } from '../store/collabOverlaysStore';
import { closeBoardContextMenuStore } from '../store/boardOverlaysStore';
import { closeAppModal, openAppModal } from '../store/modalStore';
import { getMainEditorElement } from '../store/noteEditorHostStore';
import { closePlannerContextMenuStore } from '../store/plannerContextMenuStore';
import { closeTodoContextMenuStore } from '../store/todosOverlaysStore';
import { markdownToHtml, sanitizeHtml as sanitizeHtmlFromService } from '../services/richText';
import { touchCollabData } from '../store/domain/collabDataStore';
import { addPlannerEvents, changePlannerEvent, touchPlannerEvents, type EventDraft } from '../store/domain/plannerDataStore';
import { newNoteDraftRepository } from '../store/ui/newNoteDraftRepository';
import type {
  AssignTagGroupEvaluation,
  CollabContextMenuItem,
  CollabDetailsDelegationItem,
  CollabDetailsMeetingItem,
  CollabDetailsNoteItem,
  CollabDetailsPersonRef,
  CollabDetailsSyncGroup,
  CollabMePersonRef,
  CollabMeViewState,
  CollabMergeCandidate,
  CollabOrgBadgeKind,
  CollabOrgNodeCardData,
  CollabOrgTreeNode,
  CollabSecondManagerState,
  CollabOrgViewState,
  CollabRegisterDecisionItem,
  CollabRegisterDecisionViewMode,
  CollabRegisterNoteItem,
  CollabRegisterNoteWeekGroup,
  CollabRegisterSubTab,
  CollabRegisterTabItem,
  CollabRegisterTaskItem,
  CollabRegisterViewState,
  CollabViewMode,
  CreateWorkstreamEvaluation,
  PostMeetingSyncData,
  ScheduleMeetingExistingEvent,
  TeamSettingsLeaderOption,
  WorkstreamChatData,
  WorkstreamChatMessage,
  WorkstreamChatState,
  WorkstreamHeaderState,
  WorkstreamHierarchyNotice,
  WorkstreamMatchedDecisionItem,
  WorkstreamMatchedNoteItem,
  WorkstreamMatchedTaskItem,
  WorkstreamMeetingItem,
  WorkstreamMeetingsState,
  WorkstreamOverviewState,
  WorkstreamPointKind,
  WorkstreamSuggestedMeeting,
  WorkstreamSynthesisConsoleEntry,
  WorkstreamSynthesisProgress,
  WorkstreamSynthesisQuestion,
  WorkstreamTagGroupItem,
  WorkstreamTagRuleValue,
  WorkstreamTagSuggestionOption,
  WorkstreamTagType,
} from '../types/secretary';
import { iconHtml } from '../services/iconHtml';
import { offerInKeyboard } from '../services/touch';
import { addTodos, changeTodo } from '../store/domain/todosStore';

// ─── File-Local Types & Legacy Global Declarations ──────────────────────────

interface CollabDecisionRef {
  noteId?: string;
  notePath?: string;
  noteTitle?: string;
  date?: string;
}

interface DecisionModalNoteEntry {
  notePath: string;
  noteTitle: string;
  date: string;
  isCurrentNote?: boolean;
  isNewLink?: boolean;
}

interface CollabDecisionRecord {
  id?: string;
  text: string;
  title?: string;
  status?: string;
  authority?: string;
  impact?: string;
  rationale?: string;
  context?: string;
  project?: string;
  workstream?: string;
  workstreams?: string[];
  isNew?: boolean;
  isLinked?: boolean;
  date?: string;
  noteId?: string;
  notePath?: string;
  noteTitle?: string;
  takenNotes?: CollabDecisionRef[];
  linkedNotes?: CollabDecisionRef[];
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  group?: string;
  major?: string;
  topic?: string;
  [key: string]: unknown;
}

interface CollabMentionEntry {
  collaborator?: string;
  colleagueId?: string;
  text?: string;
  date?: string;
  noteId?: string;
  notePath?: string;
  noteTitle?: string;
  [key: string]: unknown;
}

interface CollabDelegationEntry {
  collaborator?: string;
  colleagueId?: string;
  text?: string;
  status?: string;
  todoId?: string;
  dueDate?: string;
  noteId?: string;
  notePath?: string;
  noteTitle?: string;
  [key: string]: unknown;
}

interface CollabCacheEntry {
  modified?: string;
  decisions?: CollabDecisionRecord[];
  mentions?: CollabMentionEntry[];
  delegations?: CollabDelegationEntry[];
  [key: string]: unknown;
}

interface CollaboratorMapRecord {
  agenda: CollabMentionEntry[];
  delegations: CollabDelegationEntry[];
  [key: string]: unknown;
}

interface CollabNoteRecord {
  readonly id?: string;
  readonly path: string;
  readonly title?: string;
  readonly date?: string;
  readonly modified?: string;
  readonly summary?: string;
  readonly originalHTML?: string;
  readonly mainHTML?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly collaborators?: readonly string[];
  readonly [key: string]: unknown;
}

interface CollabTodoRecord {
  readonly id: string;
  readonly title?: string;
  readonly text?: string;
  readonly priority?: string;
  readonly originalPriority?: string;
  readonly status?: string;
  readonly completed?: boolean;
  readonly done?: boolean;
  readonly dueDate?: string;
  readonly owner?: string;
  readonly ownerId?: string;
  readonly askedBy?: string;
  readonly askedById?: string;
  readonly delegatedTo?: string;
  readonly delegatedToColleagueId?: string;
  readonly workstream?: string;
  readonly workstreams?: readonly string[];
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly noteId?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly collaborators?: readonly string[];
  readonly updates?: ReadonlyArray<{ type?: string; text?: string }>;
  readonly [key: string]: unknown;
}

interface CollabPlannerEventRecord {
  readonly id: string;
  readonly title?: string;
  readonly date?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly type?: string;
  readonly description?: string;
  readonly notes?: string;
  readonly summary?: string;
  readonly noteId?: string;
  readonly notePath?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly prepNoteId?: string;
  readonly prepForEventId?: string;
  readonly linkedPrepEventId?: string;
  readonly agenda?: readonly string[];
  readonly workstream?: string;
  readonly major_topic_tags?: readonly string[];
  readonly allDay?: boolean;
  readonly collaborators?: readonly string[];
  readonly collaboratorIds?: readonly string[];
  readonly collaboratorName?: string;
  readonly recurrenceId?: string;
  readonly [key: string]: unknown;
}

interface CollabColleagueRecord {
  id: string;
  label: string;
  normLabel?: string;
  teamId?: string;
  managerId?: string;
  /** Someone the person also reports to, besides the manager of their team. */
  secondManagerId?: string;
  reportsTo?: string;
  role?: string;
  isManager?: boolean;
  email?: string;
  bio?: string;
  avatar?: string;
  important?: boolean;
  tags?: string[];
  autoCreated?: boolean;
  deleted?: boolean;
  [key: string]: unknown;
}

interface CollabTeamRecord {
  id: string;
  name: string;
  managerId?: string;
  order?: number;
  [key: string]: unknown;
}

interface ColleaguesDbState {
  version?: number;
  me: CollabColleagueRecord;
  colleagues: CollabColleagueRecord[];
  teams: CollabTeamRecord[];
  [key: string]: unknown;
}

interface TopicMemoryIndexEntry {
  topic?: string;
  topicName?: string;
  key?: string;
  pinned?: boolean;
  archived?: boolean;
  summary?: string;
  lastUpdated?: string;
  mappedTags?: {
    major_topic_tags?: string[];
    group_tags?: string[];
    topic_tags?: string[];
    tagGroups?: WorkstreamTagRuleValue[];
  };
  [key: string]: unknown;
}

interface TopicMemoryIndex {
  topics?: TopicMemoryIndexEntry[];
  [key: string]: unknown;
}

interface TopicMemoryRecord {
  topic?: string;
  topicName?: string;
  key?: string;
  summary?: string;
  oneSentenceSummary?: string;
  scratchpad?: string;
  keyFacts?: unknown[];
  milestones?: unknown[];
  openThreads?: unknown[];
  open_threads?: unknown[];
  status?: string;
  pinned?: boolean;
  archived?: boolean;
  userPrompt?: string;
  tagGroups?: WorkstreamTagRuleValue[];
  tagSelectionGroups?: WorkstreamTagRuleValue[];
  mappedTags?: {
    major_topic_tags?: string[];
    group_tags?: string[];
    topic_tags?: string[];
    tagGroups?: WorkstreamTagRuleValue[];
  };
  manualNoteIds?: string[];
  manualNotePaths?: string[];
  excludedNoteIds?: string[];
  excludedNotePaths?: string[];
  excludedTodoIds?: string[];
  suggestedMeetings?: WorkstreamSuggestedMeeting[];
  activeMilestones?: unknown[];
  decisions?: CollabDecisionRecord[];
  associatedNotes?: Array<string | { id?: string; title?: string; path?: string }>;
  participants?: string[];
  chat?: WorkstreamChatData;
  lastSynthesizedAt?: string;
  [key: string]: unknown;
}

interface TeamGroupEntry {
  id: string;
  name: string;
  hidden: boolean;
  members: string[];
}

interface CollabSettingsShape {
  pinnedProjects?: string[];
  archivedProjects?: string[];
  workstreamOrder?: string[];
  collaboratorLabels?: Record<string, string[]>;
  collaboratorAliases?: Record<string, string>;
  collaboratorRegistry?: { keys: string[]; initialized: boolean };
  hiddenCollaborators?: string[];
  teamGroups?: { groups: TeamGroupEntry[] };
  userDisplayName?: string;
  language?: string;
  ai?: { language?: string; [key: string]: unknown };
  aiLanguage?: string;
  workingLanguage?: string;
  [key: string]: unknown;
}

interface TeamComboboxOptions {
  currentTeamId?: string;
  onSelect?: (teamId: string, team: CollabTeamRecord) => void;
  allowCreate?: boolean;
  onCreateTeam?: () => Promise<void> | void;
  inputId?: string;
  placeholder?: string;
}

interface TeamComboboxElement extends HTMLDivElement {
  setValue: (id: string) => void;
  getValue: () => string;
  destroy: () => void;
}

interface CollabWindow {
  settings?: CollabSettingsShape;
  manifest?: CollabNoteRecord[];
  notesManifest?: CollabNoteRecord[];
  todosManifest?: CollabTodoRecord[];
  todosList?: CollabTodoRecord[];
  _collabReturnContext?: { restore?: boolean; collabView?: string; collaboratorName?: string };
  _activeWorkstreamSyntheses?: Map<string, WorkstreamSynthesisProgress>;
  openNewTodoForOwner?: (owner: string, opts?: Record<string, unknown>) => void;
  openCreateWorkstreamModal?: (initialData?: OpenCreateWorkstreamOptions) => void;
  openWorkstreamSynthesisModal?: (topicName: string, opts?: Record<string, unknown>) => void;
  openWorkstreamDossier?: (topicName: string) => void;
  openEditScratchpadModal?: (topicName: string, memory?: TopicMemoryRecord | null) => void;
  openDeleteWorkstreamModal?: (topicName: string) => void;
  openDecisionNoteOverlay?: (path: string, decId?: string) => void;
  openEditDecisionModal?: (rawDec: unknown, options?: { element?: HTMLElement | null; mode?: string }) => void;
  openNewProposedDecisionDialog?: () => void;
  openExportDecisionsModal?: () => void;
  saveDecisionFromModal?: () => Promise<void>;
  deleteDecisionFromModal?: () => Promise<void>;
  deleteDecisionItem?: (rawDec: unknown) => Promise<void>;
  persistKanbanDecisionStatus?: (rawDec: unknown, decIdOrText: string, newStatus: string) => Promise<void>;
  updateDecisionStatus?: (decIdOrText: string, newStatus: string) => void | Promise<void>;
  updateDecisionInFile?: (notePath: string, oldText: string, updates: Record<string, unknown>) => Promise<boolean>;
  saveDecisionModalToNote?: (element: HTMLElement, decObj: CollabDecisionRecord) => void;
  removeDecisionFromNoteFile?: (notePath: string, decText: string) => Promise<void>;
  promoteProposedDecisionToActive?: (decIdOrText: string) => Promise<void>;
  createTodoFromDecision?: (decText: string) => void;
  copyDecisionHashLink?: (decIdOrText: string) => void;
  copyDecisionToClipboard?: (decText: string) => void;
  highlightDecisionFromHash?: () => void;
  toggleFavoriteProject?: (topicName: string) => void | Promise<void>;
  renderTeamPanel?: () => void;
  renameCollaboratorGlobal?: (oldName: string) => Promise<void>;
  mergeColleagueGlobal?: (primaryName: string) => Promise<void>;
  deleteColleagueEntirelyGlobal?: (idOrName: string) => Promise<void>;
  pruneUnusedAutoCreatedColleagues?: () => boolean;
  registerCollaboratorsFromNoteHTML?: (html: string) => void;
  registerCollaboratorsFromEditedMarkdown?: (md: string) => void;
  createTeamCombobox?: (options?: TeamComboboxOptions) => TeamComboboxElement;
  doesItemMatchWorkstream?: (item: unknown, topicName: string, mem?: TopicMemoryRecord | null) => boolean;
  doesNoteMatchWorkstreamTags?: (note: CollabNoteRecord, topicName: string, mem?: TopicMemoryRecord | null) => boolean;
  formatTagGroupSummary?: (g: WorkstreamTagRuleValue) => string;
  detectTagGroupHierarchy?: (g: WorkstreamTagRuleValue, topicName?: string) => Array<{ type: string; workstream: string; otherRule: WorkstreamTagRuleValue; summary: string }>;
  buildWorkstreamSystemPrompt?: (topicName: string, memory?: TopicMemoryRecord, options?: Record<string, unknown>) => string;
  createTagPill?: (tag: string, options?: { type?: string; cssClass?: string; icon?: string; title?: string; onRemove?: () => void }) => HTMLElement;
  makeTagChip?: (tag: string, options?: { isAssigned?: boolean; isMatch?: boolean; bg?: string; fg?: string; onRemove?: () => void; onSelect?: (selectedTag: string) => void }) => HTMLElement;
  positionTagDropdown?: (dropdown: HTMLElement, anchor: HTMLElement) => void;
  exportDecisionsAsMarkdown?: (decisions: CollabDecisionRecord[], title?: string) => void;
  exportDecisionsAsJSON?: (decisions: CollabDecisionRecord[], title?: string) => void;
  exportDecisionsAsCSV?: (decisions: CollabDecisionRecord[], title?: string) => void;
  confirmExportDecisions?: () => void;
  [key: string]: unknown;
}

interface CollabGlobalScope {
  colleaguesDb?: ColleaguesDbState;
  colleaguesById?: Map<string, CollabColleagueRecord>;
  colleaguesByNormLabel?: Map<string, CollabColleagueRecord>;
  [key: string]: unknown;
}

const cbWin = (): CollabWindow => window as unknown as CollabWindow;
const cbGlobal = (): CollabGlobalScope => globalThis as unknown as CollabGlobalScope;

declare let colleaguesDb: ColleaguesDbState;
declare let colleaguesById: Map<string, CollabColleagueRecord>;
declare let colleaguesByNormLabel: Map<string, CollabColleagueRecord>;
declare let colleaguesLoadState: string;
declare let decisionsList: CollabDecisionRecord[];
declare let pendingDecisionsList: CollabDecisionRecord[];
declare let decisionsByMajor: Record<string, CollabDecisionRecord[]>;
declare const manifest: CollabNoteRecord[];
declare let notesManifest: CollabNoteRecord[];
declare const todosManifest: CollabTodoRecord[];
declare let todosList: CollabTodoRecord[];
declare let todosLoadState: string;
declare const plannerEvents: CollabPlannerEventRecord[];
declare const currentNote: CollabNoteRecord | null | undefined;
declare let settings: CollabSettingsShape;
declare let activeTab: string;
declare let rootHandle: unknown;
declare let _topicMemoriesIndexCache: TopicMemoryIndex | null;
declare let _topicMemoryFileCache: Map<string, TopicMemoryRecord> | Record<string, TopicMemoryRecord>;

declare const workstreamsList: string[];
declare const cachedPreviews: Record<string, string>;
declare const uncategorizedProjectLabel: string | undefined;
declare const APP_LANGUAGE_NAMES: Record<string, string>;

declare const StorageAPI: {
  getStorageEngine?: () => string;
  startLoad?: () => unknown;
  isLoadOutdated?: (load: unknown) => boolean;
  isWorkspaceLeft?: (load: unknown) => boolean;
  allowListSaves?: (list: string, load?: unknown, data?: unknown) => void;
  isListUnloaded?: (list: string) => boolean;
  isDataLost?: (path: string) => boolean;
  readJSON?: (path: string) => Promise<unknown>;
  writeJSON?: (path: string, data: unknown) => Promise<void>;
  fileExists?: (path: string) => Promise<boolean>;
  hasColleagues?: () => Promise<boolean>;
  readColleagues?: () => Promise<ColleaguesDbState | null>;
  writeColleagues?: (db: ColleaguesDbState) => Promise<void>;
  hasColleaguesMigration?: () => Promise<boolean>;
  writeColleaguesMigration?: (data: unknown) => Promise<void>;
  hasNoteContent?: (path: string) => Promise<boolean>;
  readNoteContent: (path: string) => Promise<string>;
  writeNoteContent: (path: string, content: string) => Promise<void>;
  readDecisions?: () => Promise<CollabDecisionRecord[]>;
  writeDecisions?: (decisions: CollabDecisionRecord[]) => Promise<void>;
  writePlanner?: (data: { events: CollabPlannerEventRecord[] }) => Promise<void>;
  deleteFile?: (path: string) => Promise<void>;
  [key: string]: unknown;
};

declare const WorkstreamMemoryEngine: {
  getTopicMemoriesCatalog: (opts?: { includeArchived?: boolean }) => Promise<TopicMemoryIndexEntry[]>;
  saveMajorTopicMemory: (topic: string, data: TopicMemoryRecord) => Promise<void>;
  archiveTopicMemory: (topic: string) => Promise<TopicMemoryRecord | null>;
  unarchiveTopicMemory: (topic: string) => Promise<TopicMemoryRecord | null>;
  deleteTopicMemory: (topic: string) => Promise<boolean>;
  synthesizeWorkstreamMemoryWithAI: (topic: string, opts?: Record<string, unknown>) => Promise<TopicMemoryRecord>;
  loadWorkstreamChat: (topic: string) => Promise<WorkstreamChatData | null>;
  saveWorkstreamChat: (topic: string, chat: WorkstreamChatData) => Promise<void>;
  getWorkstreamMeetings: (topic: string, opts?: Record<string, unknown>) => { upcoming: CollabPlannerEventRecord[]; past: CollabPlannerEventRecord[]; all?: CollabPlannerEventRecord[]; suggestions?: WorkstreamSuggestedMeeting[] };
  generateMeetingAgendaWithAI: (topic: string, event: CollabPlannerEventRecord, opts?: Record<string, unknown>) => Promise<Record<string, unknown>>;
  suggestWorkstreamMeetingsWithAI: (topic: string, opts?: Record<string, unknown>) => Promise<WorkstreamSuggestedMeeting[]>;
  syncPostMeetingWithAI: (topic: string, event: CollabPlannerEventRecord, noteText?: string) => Promise<PostMeetingSyncData | null>;
};

declare const LLMService: {
  isSetup?: () => boolean;
  isConfigured?: () => boolean;
  chat?: (messages: Array<Record<string, unknown>>, opts?: Record<string, unknown>) => Promise<{ reply?: string; parsed?: { suggestedMeetings?: WorkstreamSuggestedMeeting[] }; [key: string]: unknown } | null | undefined>;
  generateWorkstreamClarifyingQuestions?: (topicName: string, context?: Record<string, unknown>) => Promise<{ isAiGenerated?: boolean; isFromAi?: boolean; questions?: WorkstreamSynthesisQuestion[] } | (WorkstreamSynthesisQuestion[] & { isAiGenerated?: boolean })>;
  complete?: (...args: unknown[]) => Promise<string>;
};

declare const PlannerEngine: {
  findAvailableGaps: (dateStr: string, workStart?: string, workEnd?: string, eventsList?: CollabPlannerEventRecord[], options?: Record<string, unknown>) => Array<{ startTime: string; endTime: string; duration: number; [key: string]: unknown }>;
};

declare const DailyReviewController: {
  openWorkstreamDossier: (topicName: string) => void;
};

declare const turndownService: {
  turndown: (html: string) => string;
};

declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string): string;
declare function escA(s: string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showConfirmDialog(msg: string, opts?: { title?: string; confirmLabel?: string; cancelLabel?: string; isDanger?: boolean }): Promise<boolean>;
declare function showPromptDialog(msg: string, defaultVal?: string, opts?: Record<string, unknown>): Promise<string | null>;
declare function formatLocalDateValue(date: Date): string;
declare function getNoteWeekKey(dateOrStr: Date | string): { key: string };
declare function getWeekLaneLabel(laneVal: string, currentWeekKey: string, lastWeekKey: string): string;
declare function colorForGroup(label: string): { bg: string; text: string };
declare function renderBoard(): void;
declare function renderPlanner(): void;
declare function savePlanner(): Promise<void>;
declare function saveTodosManifest(opts?: unknown): Promise<void>;
declare function saveLocalSettings(): void;
declare function saveManifest(opts?: { force?: boolean }): Promise<void>;
declare function openNoteOverlay(path: string, ...args: unknown[]): Promise<void> | void;
declare function switchTab(tab: string): void;
declare function showMdTab(tab: string): void;
declare function renderNotesWorkstreamBar(): void;
declare function getKnownWorkstreamsList(notes?: CollabNoteRecord[]): string[];
declare function getMajorTopicMemory(topic: string, opts?: Record<string, unknown>): Promise<TopicMemoryRecord | null>;
declare function getMajorTopicMemorySync(topic: string): TopicMemoryRecord | null;
declare function saveMajorTopicMemory(topic: string, data: TopicMemoryRecord): Promise<void>;
declare function openTopicMemoryModal(topic: string): void;
declare function hasMetadataDecisionCoverage(): boolean;
declare function getAllMetadataDecisionEntries(): CollabDecisionRecord[];
declare function updateDecisionStatusInFile(notePath: string, decText: string, status: string): Promise<boolean>;
declare function extractDecisionsFromHTML(html: string): CollabDecisionRecord[];
declare function parseNoteHTML(html: string): Partial<CollabNoteRecord>;
declare function buildNewNoteHTML(opts: Record<string, unknown>): string;
declare function generateNoteId(): string;
declare function getCanonicalNotePath(path: string): string;
declare function getNoteById(id: string): CollabNoteRecord | undefined;
declare function getNoteByPath(path: string): CollabNoteRecord | undefined;
declare function getMetaByPath(path: string): (Record<string, unknown> & { decisions?: CollabDecisionRecord[]; title?: string; date?: string; summary?: string; modified?: string; group_tags?: string[]; major_topic_tags?: string[]; topic_tags?: string[] }) | undefined;
declare function upsertMeta(meta: Record<string, unknown>, options?: Record<string, unknown>): void;
declare function upsertManifest(entry: CollabNoteRecord): void;
declare function applyNoteEdits(html: string, changes: Record<string, unknown>): string;
declare function mergeEdits<T>(a: T, b: T, c: T): T;
declare function scheduleAutoSave(): void;
declare function stripHtmlTags(html: string): string;
declare function attachRichTextShortcutsAndToolbar(el: HTMLElement): void;
declare function encodeTagListToStorage(tags: readonly string[]): string;
declare function populateTagEditor(id: string, tags: readonly string[], type: string): void;
declare function readTagEditor(id: string): string[];
declare function knownTagsForType(type: string): string[];
declare function matchTagsToSelectionGroup(tags: WorkstreamTagRuleValue | { group_tags?: readonly string[]; major_topic_tags?: readonly string[]; topic_tags?: readonly string[] }, group: WorkstreamTagRuleValue | null | undefined): boolean;
declare function matchTagsToWorkstreamSelectionGroups(tags: WorkstreamTagRuleValue | { group_tags?: readonly string[]; major_topic_tags?: readonly string[]; topic_tags?: readonly string[] }, groups: string | TopicMemoryRecord | WorkstreamTagRuleValue[] | null | undefined): { matched: boolean; matchedGroup: WorkstreamTagRuleValue | null; matchedGroupIndex: number };
declare function isUserCollaborator(idOrName: string): boolean;
declare function isSameCollaborator(a: string, b: string): boolean;
declare function getPlannerEventLinkedNoteIds(ev: CollabPlannerEventRecord): string[];
declare function normalizePlannerLinkedNoteIds(noteIds: unknown, primaryNoteId?: string): string[];
declare function timeToMinutes(timeStr: string): number;
declare function minutesToTime(mins: number): string;
declare function openPlanEventModal(opts?: CollabPlannerEventRecord | Record<string, unknown>): void;
declare function openNewTodoDialog(opts?: Record<string, unknown>): void;
declare function showNewTodo(opts?: Record<string, unknown>): void;
declare function showCollaboratorModal(name: string): void;
declare function setTodoDoneById(id: string): Promise<boolean>;
declare function reopenTodoById(id: string, priority?: string): Promise<boolean>;
declare function isTodoWip(todo: CollabTodoRecord): boolean;
declare function removeTodoFromWorkstream(todo: CollabTodoRecord, ws?: string): void;
declare function getWorkingLanguage(): string;
declare function getNoteLanguage(sampleText?: string): string;
declare function detectTextLanguage(text: string, fallback?: string): string;
declare function broadcastSync(payload?: unknown): void;

function _closeOtherContextMenus(): void {
  closeBoardContextMenuStore();
  closeTodoContextMenuStore();
  closePlannerContextMenuStore();
}

// ── Secretary: Collaborative & Backlinks Features ──

let collaborativeDataCache: Record<string, CollabCacheEntry> = {}; // path -> { modified, decisions: [], mentions: [], delegations: [] }
let collaboratorsMap: Record<string, CollaboratorMapRecord> = {};       // name -> { agenda: [], delegations: [] }
let activeCollabSubTab = 'registry'; // 'registry', 'waiting', or 'collaborator:[name]'
let collabSearchQuery = '';
let activeCollabView: CollabViewMode = 'org';
let selectedRegistryProject = '';
let expandedCollaborators = new Set<string>();
let collabManagerSelection = new Set<string>();
let teamManagerPaneOpen = true;
let decisionProjectsPaneOpen = true;
let _teamTodosLoadingRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let activeTeamGroupTab = '__all__';
let activeTeamManagerTab = 'collaborators';
let teamPlannerPaneOpen = true;
let teamGroupInputMode: string | null = null; // null | 'create' | `rename:<groupId>`
let teamGroupInputValue = '';
let teamTabDragGroupId: string | null = null;
let teamGroupManagerDragId: string | null = null;
const REGISTRY_ALL_PROJECTS_KEY = '__all__';

const COLLEAGUES_DB_PATH = 'colleagues.json';
const COLLEAGUES_MIGRATION_MARKER_PATH = '.secretary/colleagues-migration-v1.done';
let _colleaguesSaveTimer: ReturnType<typeof setTimeout> | null = null;

try { teamManagerPaneOpen = (localStorage.getItem('secretaryTeamManagerPaneOpen') || '1') === '1'; } catch(e) {}
try { decisionProjectsPaneOpen = (localStorage.getItem('secretaryDecisionProjectsPaneOpen') || '1') === '1'; } catch(e) {}
try { teamPlannerPaneOpen = (localStorage.getItem('secretaryTeamPlannerPaneOpen') || '1') === '1'; } catch(e) {}

function refreshDecisionListFromMetadataIfAvailable() {
  if (typeof hasMetadataDecisionCoverage !== 'function' || typeof getAllMetadataDecisionEntries !== 'function') return false;
  if (!hasMetadataDecisionCoverage()) return false;
  decisionsList = getAllMetadataDecisionEntries();
  return true;
}

function toggleTeamManagerPane() {
  teamManagerPaneOpen = !teamManagerPaneOpen;
  try { localStorage.setItem('secretaryTeamManagerPaneOpen', teamManagerPaneOpen ? '1' : '0'); } catch(e) {}
  renderTeamPanel();
}

function toggleDecisionProjectsPane() {
  decisionProjectsPaneOpen = !decisionProjectsPaneOpen;
  try { localStorage.setItem('secretaryDecisionProjectsPaneOpen', decisionProjectsPaneOpen ? '1' : '0'); } catch(e) {}
  renderTeamPanel();
}

function toggleTeamPlannerPane() {
  teamPlannerPaneOpen = !teamPlannerPaneOpen;
  try { localStorage.setItem('secretaryTeamPlannerPaneOpen', teamPlannerPaneOpen ? '1' : '0'); } catch(e) {}
  renderTeamPanel();
}

function isTodoDataStillHydrating() {
  return todosLoadState === 'loading' || todosLoadState === 'partial';
}

function scheduleTeamTodosLoadingRefresh() {
  if (_teamTodosLoadingRefreshTimer) return;
  if (activeTab !== 'team') return;
  if (!isTodoDataStillHydrating()) return;
  _teamTodosLoadingRefreshTimer = setTimeout(() => {
    _teamTodosLoadingRefreshTimer = null;
    if (activeTab === 'team' && isTodoDataStillHydrating()) {
      renderTeamPanel();
    }
  }, 700);
}

function normalizeCollaboratorKey(name: string | null | undefined): string {
  return (name || '').trim().toLowerCase();
}

function getDefaultMeLabel(): string {
  const username = (typeof settings !== 'undefined' && settings && typeof settings.username === 'string') ? settings.username.trim() : '';
  return username || 'Me';
}

function normalizeColleagueLabel(value: unknown): string {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function toColleagueSlug(value: unknown): string {
  const base = normalizeColleagueLabel(value).toLowerCase();
  const cleaned = base
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'colleague';
}

function generateColleagueId(label = ''): string {
  const slug = toColleagueSlug(label);
  return `col-${slug}-${Math.random().toString(36).slice(2, 7)}`;
}

function looksLikeSyntheticColleagueToken(value: unknown): boolean {
  const raw = String(value || '').trim();
  if (!raw) return false;
  if (/^col-[a-z0-9-]+$/i.test(raw)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw)) return true;
  if (/^\d+$/.test(raw)) return true;
  return false;
}

function _colleagueLabelScore(label: unknown): number {
  const text = String(label || '').trim();
  if (!text) return -1000;
  let score = 0;
  if (!looksLikeSyntheticColleagueToken(text)) score += 100;
  if (/[A-Z]/.test(text)) score += 10;
  if (/\s/.test(text)) score += 2;
  score -= Math.max(0, text.length - 24) * 0.2;
  return score;
}

function pickPreferredColleagueLabel(existing: unknown, candidate: unknown): string {
  const a = normalizeColleagueLabel(existing);
  const b = normalizeColleagueLabel(candidate);
  if (!a) return b;
  if (!b) return a;
  const sa = _colleagueLabelScore(a);
  const sb = _colleagueLabelScore(b);
  if (sb > sa) return b;
  if (sa > sb) return a;
  return b.length < a.length ? b : a;
}

function scheduleColleaguesDbSave(): void {
  const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!isStorageReady) return;
  if (_colleaguesSaveTimer) return;
  _colleaguesSaveTimer = setTimeout(async () => {
    _colleaguesSaveTimer = null;
    try {
      await saveColleaguesDb();
    } catch (e) {
      console.warn('Could not persist colleagues DB', e);
    }
  }, 120);
}

function ensureColleaguesDbShape(raw: unknown): ColleaguesDbState {
  const meLabel = getDefaultMeLabel();
  const base = (raw && typeof raw === 'object') ? (raw as Record<string, unknown>) : {};
  const rawMe = (base.me && typeof base.me === 'object') ? (base.me as Record<string, unknown>) : {};
  // What a newer version of the app added is kept. Managers come from the team, so an old copy of them is left out.
  const known = ({ managerId, reportsTo, ...rest }: Record<string, unknown>) => rest;
  const next: ColleaguesDbState = {
    ...base,
    version: Number(base.version) || 1,
    me: {
      ...known(rawMe),
      id: 'me',
      label: normalizeColleagueLabel(rawMe.label ? rawMe.label : meLabel) || meLabel,
      teamId: rawMe.teamId ? String(rawMe.teamId).trim() : 'team-my-own-team',
      secondManagerId: String(rawMe.secondManagerId || '').trim(),
    },
    colleagues: [],
    teams: Array.isArray(base.teams) ? base.teams.map((tItem: Record<string, unknown>) => ({
      ...tItem,
      id: String(tItem.id).trim(),
      name: String(tItem.name).trim(),
      managerId: String(tItem.managerId || '').trim()
    })) : []
  };

  const seen = new Set(['me']);
  const incoming = Array.isArray(base.colleagues) ? base.colleagues : [];
  incoming.forEach((rawItem: unknown) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const item = rawItem as Record<string, unknown>;
    let id = String(item.id || '').trim();
    const label = normalizeColleagueLabel(item.label || item.name || '');
    if (!label) return;
    if (!id || id === 'me') id = generateColleagueId(label);
    if (seen.has(id)) return;
    seen.add(id);
    next.colleagues.push({
      ...known(item),
      id,
      label,
      teamId: item.teamId ? String(item.teamId).trim() : 'team-other-bucket',
      secondManagerId: String(item.secondManagerId || '').trim()
    });
  });

  // Ensure default teams
  if (!next.teams.some(t => t.id === 'team-my-team')) {
    next.teams.push({ id: 'team-my-team', name: 'My Directs', managerId: 'me' });
  }
  if (!next.teams.some(t => t.id === 'team-my-own-team')) {
    next.teams.push({ id: 'team-my-own-team', name: 'My Peers', managerId: '' });
  }
  if (!next.teams.some(t => t.id === 'team-other-bucket')) {
    next.teams.push({ id: 'team-other-bucket', name: 'Other colleagues', managerId: '' });
  }

  // Force other bucket to never have a manager
  next.teams.forEach(t => {
    if (t.id === 'team-other-bucket') {
      t.managerId = '';
    }
  });

  // Force all colleagues to have a teamId, falling back to 'team-other-bucket'
  next.colleagues.forEach(c => {
    if (!c.teamId || !next.teams.some(t => t.id === c.teamId)) {
      c.teamId = 'team-other-bucket';
    }
  });

  next.colleagues.sort((a, b) => a.label.localeCompare(b.label));
  return next;
}

function getTeamDisplayName(teamOrId: CollabTeamRecord | string | null | undefined): string {
  if (!teamOrId) return '';
  if (!colleaguesDb || !Array.isArray(colleaguesDb.teams)) {
    return typeof teamOrId === 'string' ? teamOrId : (teamOrId.name || '');
  }
  const team = typeof teamOrId === 'string' ? colleaguesDb.teams.find(t => t.id === teamOrId) : teamOrId;
  if (!team) return typeof teamOrId === 'string' ? teamOrId : '';
  
  const name = team.name || '';
  const nameLower = name.trim().toLowerCase();
  
  if (team.id === 'team-my-team' && (nameLower === 'my directs' || nameLower === 'my team' || nameLower === 'mon équipe' || nameLower === 'mes directs')) {
    return t('team.myDirects') || name;
  }
  if (team.id === 'team-my-own-team' && (nameLower === 'my peers' || nameLower === 'my own team' || nameLower === 'mes pairs' || nameLower === 'mes collègues')) {
    return t('team.myPeers') || name;
  }
  if (team.id === 'team-other-bucket' && (nameLower === 'other colleagues' || nameLower === 'other' || nameLower === 'autres collègues' || nameLower === 'autre')) {
    return t('team.otherColleagues') || name;
  }
  return name;
}

function reindexColleaguesDb(): void {
  if (typeof colleaguesDb === 'undefined' || !colleaguesDb || typeof colleaguesDb !== 'object') {
    cbGlobal().colleaguesDb = ensureColleaguesDbShape(null);
  }
  cbGlobal().colleaguesById = new Map<string, CollabColleagueRecord>();
  cbGlobal().colleaguesByNormLabel = new Map<string, CollabColleagueRecord>();

  // Ensure default teams exist on colleaguesDb.teams
  if (!colleaguesDb.teams) colleaguesDb.teams = [];
  if (!colleaguesDb.teams.some(t => t.id === 'team-my-team')) {
    colleaguesDb.teams.push({ id: 'team-my-team', name: 'My Directs', managerId: 'me' });
  }
  if (!colleaguesDb.teams.some(t => t.id === 'team-my-own-team')) {
    colleaguesDb.teams.push({ id: 'team-my-own-team', name: 'My Peers', managerId: '' });
  }
  if (!colleaguesDb.teams.some(t => t.id === 'team-other-bucket')) {
    colleaguesDb.teams.push({ id: 'team-other-bucket', name: 'Other colleagues', managerId: '' });
  }

  // Force other bucket to never have a manager
  colleaguesDb.teams.forEach(t => {
    if (t.id === 'team-other-bucket') {
      t.managerId = '';
    }
  });

  const meRecord: CollabColleagueRecord = {
    ...colleaguesDb.me,
    id: 'me',
    label: normalizeColleagueLabel(colleaguesDb.me && colleaguesDb.me.label ? colleaguesDb.me.label : getDefaultMeLabel()) || getDefaultMeLabel(),
    teamId: colleaguesDb.me && colleaguesDb.me.teamId ? String(colleaguesDb.me.teamId).trim() : 'team-my-own-team',
    role: colleaguesDb.me && colleaguesDb.me.role ? String(colleaguesDb.me.role).trim() : '',
    secondManagerId: String(colleaguesDb.me?.secondManagerId || '').trim(),
    managerId: colleaguesDb.me && colleaguesDb.me.managerId ? String(colleaguesDb.me.managerId).trim() : '',
    reportsTo: colleaguesDb.me && colleaguesDb.me.reportsTo ? String(colleaguesDb.me.reportsTo).trim() : '',
    isManager: colleaguesDb.me && colleaguesDb.me.isManager !== undefined ? !!colleaguesDb.me.isManager : false
  };
  colleaguesDb.me = meRecord;
  colleaguesById.set('me', meRecord);
  colleaguesByNormLabel.set(normalizeCollaboratorKey(meRecord.label), meRecord);
  colleaguesByNormLabel.set('me', meRecord);

  const clean: CollabColleagueRecord[] = [];
  const seen = new Set(['me']);
  (Array.isArray(colleaguesDb.colleagues) ? colleaguesDb.colleagues : []).forEach(item => {
    if (!item || typeof item !== 'object') return;
    const id = String(item.id || '').trim();
    const label = normalizeColleagueLabel(item.label || '');
    if (!id || !label || seen.has(id)) return;
    seen.add(id);
    const rec: CollabColleagueRecord = {
      ...item,
      id,
      label,
      teamId: item.teamId ? String(item.teamId).trim() : 'team-other-bucket',
      role: item.role ? String(item.role).trim() : '',
      secondManagerId: String(item.secondManagerId || '').trim(),
      managerId: item.managerId ? String(item.managerId).trim() : '',
      reportsTo: item.reportsTo ? String(item.reportsTo).trim() : '',
      isManager: item.isManager !== undefined ? !!item.isManager : false
    };
    clean.push(rec);
    colleaguesById.set(id, rec);
    colleaguesByNormLabel.set(normalizeCollaboratorKey(label), rec);
  });
  clean.sort((a, b) => a.label.localeCompare(b.label));
  colleaguesDb.colleagues = clean;

  // A second manager who was deleted is no manager any more.
  [meRecord, ...clean].forEach(rec => {
    if (rec.secondManagerId === rec.id || !colleaguesById.has(rec.secondManagerId || '')) rec.secondManagerId = '';
  });
}

// ── Hierarchy Helper Functions ──
function getColleagueManagerId(colleagueId?: string): string {
  if (!colleaguesDb) return '';
  const id = colleagueId || 'me';
  const rec = colleaguesById.get(id);
  if (!rec) return '';
  
  // 1. Explicit managerId / reportsTo directly on the colleague record
  if (rec.managerId && rec.managerId !== id) return rec.managerId;
  if (rec.reportsTo) {
    const resolvedId = resolveColleagueId(rec.reportsTo, { allowCreate: false, allowMe: true });
    if (resolvedId && resolvedId !== id) return resolvedId;
  }
  
  // 2. Fallback to team manager (excluding reporting to oneself)
  if (!rec.teamId) return '';
  const team = colleaguesDb.teams.find(t => t.id === rec.teamId);
  if (team) {
    if (team.managerId && team.managerId !== id) return team.managerId;
    if (team.managerId === id) return '';
    if (team.id === 'team-other-bucket') return '';
    return 'virtual-manager-' + team.id;
  }
  return '';
}

/** The second manager, or '' when there is none or when it is already the main manager. */
function getColleagueSecondManagerId(colleagueId: string): string {
  const secondId = colleaguesById.get(colleagueId)?.secondManagerId || '';
  return secondId && secondId !== getColleagueManagerId(colleagueId) ? secondId : '';
}

/** The people who have this person as their second manager. */
function getSecondManagerReports(managerId: string): CollabColleagueRecord[] {
  if (!colleaguesDb || !managerId) return [];
  return [colleaguesDb.me, ...colleaguesDb.colleagues].filter(rec => getColleagueSecondManagerId(rec.id) === managerId);
}

async function setColleagueSecondManager(colleagueId: string, managerId: string): Promise<void> {
  const rec = colleaguesById.get(colleagueId);
  if (!rec || managerId === colleagueId) return;
  rec.secondManagerId = managerId;
  await saveColleaguesDb();
  reindexColleaguesDb();
  renderTeamPanel();
}

/** What the person details and the "Me" view show about the second manager. */
function buildSecondManagerState(colleagueId: string, onSaved?: () => void): CollabSecondManagerState {
  const toPerson = (rec: CollabColleagueRecord): CollabMePersonRef => ({
    id: rec.id,
    label: rec.label,
    modalName: rec.id === 'me' ? 'me' : rec.label,
    isMe: rec.id === 'me',
  });
  const mainId = getColleagueManagerId(colleagueId);
  const secondId = getColleagueSecondManagerId(colleagueId);
  const second = colleaguesById.get(secondId);
  return {
    managerId: secondId,
    manager: second ? toPerson(second) : null,
    reports: getSecondManagerReports(colleagueId).map(toPerson),
    options: _getTeamSettingsLeaderOptions().filter(option => option.value !== colleagueId && (!option.value || option.value !== mainId)),
    onChange: async (managerId) => {
      await setColleagueSecondManager(colleagueId, managerId);
      onSaved?.();
    },
  };
}

function getColleagueManagerChain(colleagueId?: string): string[] {
  const chain: string[] = [];
  const visited = new Set<string>();
  let current = colleagueId || 'me';
  while (current) {
    visited.add(current);
    const mgrId = getColleagueManagerId(current);
    if (!mgrId || visited.has(mgrId)) {
      break;
    }
    if (!mgrId.startsWith('virtual-manager-')) {
      chain.push(mgrId);
    }
    current = mgrId;
  }
  return chain;
}

function getColleaguePeers(colleagueId?: string): CollabColleagueRecord[] {
  if (!colleaguesDb) return [];
  const id = colleagueId || 'me';
  const rec = colleaguesById.get(id);
  if (!rec || !rec.teamId) return [];
  const teamId = rec.teamId;
  
  const allMembers: CollabColleagueRecord[] = [];
  if (colleaguesDb.me.teamId === teamId) allMembers.push(colleaguesDb.me);
  colleaguesDb.colleagues.forEach(c => {
    if (c.teamId === teamId) allMembers.push(c);
  });
  
  return allMembers.filter(m => m.id !== id);
}

function getColleagueDirects(colleagueId?: string): CollabColleagueRecord[] {
  if (!colleaguesDb) return [];
  const id = colleagueId || 'me';
  
  if (typeof id === 'string' && id.startsWith('virtual-manager-')) {
    const teamId = id.substring('virtual-manager-'.length);
    const directs: CollabColleagueRecord[] = [];
    if (colleaguesDb.me.teamId === teamId && colleaguesDb.me.id !== id) {
      if (getColleagueManagerId('me') === id) directs.push(colleaguesDb.me);
    }
    colleaguesDb.colleagues.forEach(c => {
      if (c.teamId === teamId && c.id !== id) {
        if (getColleagueManagerId(c.id) === id) directs.push(c);
      }
    });
    return directs;
  }
  
  const directs: CollabColleagueRecord[] = [];
  if (id !== 'me' && getColleagueManagerId('me') === id) {
    directs.push(colleaguesDb.me);
  }
  colleaguesDb.colleagues.forEach(c => {
    if (c.id !== id && getColleagueManagerId(c.id) === id) {
      directs.push(c);
    }
  });
  return directs;
}

function isColleagueImportant(colleagueId: string): boolean {
  if (!colleagueId) return false;
  const rec = colleaguesById.get(colleagueId);
  const name = rec ? rec.label : colleagueId;
  
  // 1. Check if tagged with "VIP" or "Important" (case-insensitive)
  const labels = typeof getCollaboratorLabels === 'function' ? getCollaboratorLabels(name) : [];
  const hasVipTag = labels.some(l => {
    const cleanL = String(l || '').trim().toLowerCase();
    return cleanL === 'vip' || cleanL === 'important';
  });
  if (hasVipTag) return true;
  
  // 2. Check if in direct manager chain of the user "me"
  const chain = getColleagueManagerChain('me');
  if (chain.includes(colleagueId)) return true;
  
  return false;
}

function getUltimateManagerId(colleagueId?: string): string {
  const id = colleagueId || 'me';
  const chain = getColleagueManagerChain(id);
  if (chain.length === 0) {
    const mgrId = getColleagueManagerId(id);
    if (mgrId && mgrId.startsWith('virtual-manager-')) {
      return mgrId;
    }
    return id;
  }
  return chain[chain.length - 1];
}

function getAllColleagueRecords(options: { includeMe?: boolean; includeHidden?: boolean } = {}): Array<{ id: string; label: string }> {
  const includeMe = options.includeMe !== false;
  const includeHidden = options.includeHidden === true;
  if (typeof colleaguesDb === 'undefined' || !colleaguesDb) {
    cbGlobal().colleaguesDb = ensureColleaguesDbShape(null);
    reindexColleaguesDb();
  }
  const out: Array<{ id: string; label: string }> = [];
  if (includeMe) out.push({ id: 'me', label: colleaguesDb.me.label });
  colleaguesDb.colleagues.forEach(rec => out.push({ id: rec.id, label: rec.label }));
  if (!includeHidden && typeof isCollaboratorHidden === 'function') {
    return out.filter(rec => rec.id === 'me' || !isCollaboratorHidden(rec.label));
  }
  return out;
}

function normalizePlannerCollaboratorIds(values: unknown, options: { allowCreate?: boolean } = {}): string[] {
  const allowCreate = options.allowCreate === true;
  const source = Array.isArray(values) ? values : [];
  return Array.from(new Set(source
    .map(value => resolveColleagueId(value, { allowCreate, allowMe: false }))
    .filter(Boolean)
    .filter(id => id !== 'me')));
}

function pruneUnusedAutoCreatedColleagues(): boolean {
  if (typeof colleaguesDb === 'undefined' || !colleaguesDb || !Array.isArray(colleaguesDb.colleagues)) return false;

  const usedIds = new Set<string>();
  const usedLabels = new Set<string>();

  // 1. Planner events
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    plannerEvents.forEach(e => {
      (Array.isArray(e.collaboratorIds) ? e.collaboratorIds : []).forEach(id => {
        if (id) usedIds.add(String(id).trim());
      });
      (Array.isArray(e.collaborators) ? e.collaborators : []).forEach(c => {
        if (c) usedLabels.add(String(c).trim().toLowerCase());
      });
    });
  }

  // 2. Manifest notes
  if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
    manifest.forEach(n => {
      (Array.isArray(n.topic_tags) ? n.topic_tags : []).forEach(t => {
        if (t) {
          usedIds.add(String(t).trim());
          usedLabels.add(String(t).trim().toLowerCase());
        }
      });
    });
  }

  // 3. Todos
  if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
    todosManifest.forEach(t => {
      if (t.assignee) {
        usedIds.add(String(t.assignee).trim());
        usedLabels.add(String(t.assignee).trim().toLowerCase());
      }
      if (t.delegatedTo) {
        usedIds.add(String(t.delegatedTo).trim());
        usedLabels.add(String(t.delegatedTo).trim().toLowerCase());
      }
    });
  }

  // 4. Teams & managers
  if (Array.isArray(colleaguesDb.teams)) {
    colleaguesDb.teams.forEach(team => {
      if (team.managerId) usedIds.add(String(team.managerId).trim());
    });
  }
  [colleaguesDb.me, ...colleaguesDb.colleagues].forEach(rec => {
    if (rec?.secondManagerId) usedIds.add(rec.secondManagerId);
  });

  let modified = false;
  colleaguesDb.colleagues = colleaguesDb.colleagues.filter(col => {
    if (!col || !col.id) return false;
    // Preserve any colleague who has custom configured metadata (role, custom team, bio, email, avatar, etc.)
    const hasCustomMetadata = Boolean(
      (col.role && String(col.role).trim()) ||
      (col.teamId && String(col.teamId).trim() && col.teamId !== 'team-my-own-team') ||
      (col.email && String(col.email).trim()) ||
      (col.bio && String(col.bio).trim()) ||
      (col.managerId && String(col.managerId).trim()) ||
      col.secondManagerId ||
      (col.avatar && String(col.avatar).trim())
    );
    if (hasCustomMetadata) return true;

    const id = String(col.id).trim();
    const label = String(col.label || '').trim().toLowerCase();
    const isUsed = usedIds.has(id) || (label && usedLabels.has(label));
    if (!isUsed) {
      modified = true;
      return false;
    }
    return true;
  });

  if (modified) {
    reindexColleaguesDb();
    scheduleColleaguesDbSave();
  }
  return modified;
}
cbWin().pruneUnusedAutoCreatedColleagues = pruneUnusedAutoCreatedColleagues;

function getPlannerCollaboratorLabelsByIds(ids: unknown): string[] {
  return normalizePlannerCollaboratorIds(ids, { allowCreate: false })
    .map(id => getColleagueLabelById(id, ''))
    .filter(Boolean);
}

function getColleagueLabelById(id: string | null | undefined, fallback = ''): string {
  const cleanId = String(id || '').trim();
  if (!cleanId) return fallback;
  if (typeof colleaguesById === 'undefined' || !colleaguesById || !(colleaguesById instanceof Map) || colleaguesById.size === 0) {
    reindexColleaguesDb();
  }
  return (colleaguesById.get(cleanId) || { label: undefined }).label || fallback;
}

function resolveColleagueId(value: unknown, options: { allowCreate?: boolean; allowMe?: boolean } = {}): string {
  const allowCreate = options.allowCreate === true;
  const allowMe = options.allowMe !== false;
  const raw = String(value || '').trim();
  if (!raw) return allowMe ? 'me' : '';

  if (typeof colleaguesDb === 'undefined' || !colleaguesDb) {
    cbGlobal().colleaguesDb = ensureColleaguesDbShape(null);
    reindexColleaguesDb();
  }

  if (raw === 'me') return allowMe ? 'me' : '';
  if (colleaguesById && colleaguesById.has(raw)) return raw;

  const key = raw.toLowerCase();
  const byLabel = colleaguesByNormLabel && colleaguesByNormLabel.get(key);
  if (byLabel) {
    if (byLabel.id === 'me' && !allowMe) return '';
    return byLabel.id;
  }

  // Legacy alias fallback: map historical names to canonical colleague labels.
  if (typeof getCollaboratorAliasMap === 'function') {
    const aliases = getCollaboratorAliasMap();
    const aliasTarget = normalizeColleagueLabel((aliases && aliases[key]) || '');
    if (aliasTarget) {
      const aliasRec = colleaguesByNormLabel && colleaguesByNormLabel.get(aliasTarget.toLowerCase());
      if (aliasRec) {
        if (aliasRec.id === 'me' && !allowMe) return '';
        return aliasRec.id;
      }
    }
  }

  if (allowMe && isUserCollaborator(raw)) return 'me';
  if (!allowCreate) return '';

  const label = normalizeColleagueLabel(raw);
  if (!label) return allowMe ? 'me' : '';
  const id = generateColleagueId(label);
  colleaguesDb.colleagues.push({ id, label });
  colleaguesDb.colleagues.sort((a, b) => a.label.localeCompare(b.label));
  reindexColleaguesDb();
  scheduleColleaguesDbSave();
  return id;
}

function buildCanonicalColleagueSet(): { canonical: CollabColleagueRecord[]; idRemap: Map<string, string> } {
  const canonicalByKey = new Map<string, CollabColleagueRecord>();
  const idRemap = new Map<string, string>();
  const canonical: CollabColleagueRecord[] = [];

  (Array.isArray(colleaguesDb?.colleagues) ? colleaguesDb.colleagues : []).forEach(item => {
    if (!item || typeof item !== 'object') return;
    const id = String(item.id || '').trim();
    const label = normalizeColleagueLabel(item.label || '');
    if (!id || !label || id === 'me') return;

    const key = normalizeCollaboratorKey(label);
    if (!key || key === 'me') {
      idRemap.set(id, 'me');
      return;
    }

    const existing = canonicalByKey.get(key);
    if (!existing) {
      const rec: CollabColleagueRecord = {
        ...item,
        id,
        label,
        teamId: item.teamId ? String(item.teamId).trim() : 'team-other-bucket',
        secondManagerId: item.secondManagerId || ''
      };
      canonicalByKey.set(key, rec);
      canonical.push(rec);
      idRemap.set(id, id);
      return;
    }

    existing.label = pickPreferredColleagueLabel(existing.label, label);
    if (item.teamId && item.teamId !== 'team-other-bucket') {
      existing.teamId = String(item.teamId).trim();
    }
    for (const [field, value] of Object.entries(item)) {
      if (!existing[field]) existing[field] = value;
    }
    idRemap.set(id, existing.id);
  });

  [colleaguesDb?.me, ...canonical].forEach(rec => {
    if (rec?.secondManagerId) rec.secondManagerId = idRemap.get(rec.secondManagerId) || rec.secondManagerId;
  });
  canonical.sort((a, b) => a.label.localeCompare(b.label));
  return { canonical, idRemap };
}

async function dedupeColleaguesWorkspaceData(options: { persist?: boolean } = {}): Promise<boolean> {
  const persist = options.persist !== false;
  if (!colleaguesDb || typeof colleaguesDb !== 'object') return false;

  const { canonical, idRemap } = buildCanonicalColleagueSet();
  const prevColleagues = Array.isArray(colleaguesDb.colleagues) ? colleaguesDb.colleagues : [];
  const dbChanged = prevColleagues.length !== canonical.length
    || prevColleagues.some((rec, idx) => !canonical[idx] || rec.id !== canonical[idx].id || rec.label !== canonical[idx].label || rec.teamId !== canonical[idx].teamId);

  colleaguesDb.colleagues = canonical;
  reindexColleaguesDb();

  let todosChanged = false;
  if (Array.isArray(todosManifest)) {
    todosManifest.forEach(todo => {
      if (!todo || typeof todo !== 'object') return;
      const currentOwnerId = resolveColleagueId(todo.ownerId || todo.owner || 'me', { allowCreate: false, allowMe: true }) || 'me';
      const mappedOwnerId = idRemap.get(currentOwnerId) || currentOwnerId || 'me';
      const ownerLabel = getColleagueLabelById(mappedOwnerId, mappedOwnerId === 'me' ? getDefaultMeLabel() : String(todo.owner || '').trim());
      if (todo.ownerId !== mappedOwnerId) {
        changeTodo(todo, { ownerId: mappedOwnerId });
        todosChanged = true;
      }
      if (todo.owner !== ownerLabel) {
        changeTodo(todo, { owner: ownerLabel });
        todosChanged = true;
      }
    });
  }

  let plannerChanged = false;
  if (Array.isArray(plannerEvents)) {
    plannerEvents.forEach(event => {
      if (!event || typeof event !== 'object') return;
      const sourceIds: string[] = [];
      if (Array.isArray(event.collaboratorIds)) sourceIds.push(...event.collaboratorIds);
      if (Array.isArray(event.collaborators)) {
        event.collaborators.forEach(name => {
          const id = resolveColleagueId(name, { allowCreate: false, allowMe: false });
          if (id) sourceIds.push(id);
        });
      }

      const nextIds = Array.from(new Set(sourceIds
        .map(id => String(id || '').trim())
        .filter(Boolean)
        .map(id => idRemap.get(id) || id)
        .filter(id => id !== 'me' && !!getColleagueLabelById(id, ''))));
      const nextNames = nextIds
        .map(id => getColleagueLabelById(id, ''))
        .filter(Boolean);

      const prevIds = Array.isArray(event.collaboratorIds) ? event.collaboratorIds : [];
      const prevNames = Array.isArray(event.collaborators) ? event.collaborators : [];
      if (prevIds.length !== nextIds.length || prevIds.some((id, idx) => id !== nextIds[idx])) {
        changePlannerEvent(event, { collaboratorIds: nextIds });
        plannerChanged = true;
      }
      if (prevNames.length !== nextNames.length || prevNames.some((name, idx) => name !== nextNames[idx])) {
        changePlannerEvent(event, { collaborators: nextNames });
        plannerChanged = true;
      }
    });
  }

  if (!persist) return dbChanged || todosChanged || plannerChanged;

  if (dbChanged || todosChanged || plannerChanged) {
    await saveColleaguesDb();
  }
  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }
  return dbChanged || todosChanged || plannerChanged;
}

async function saveColleaguesDb(): Promise<void> {
  const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!isStorageReady) return;
  if (!colleaguesDb) {
    colleaguesDb = ensureColleaguesDbShape(null);
  }
  if (StorageAPI.isListUnloaded?.('colleagues')) {
    // Not loaded yet, and note windows never load it: add what is new to the stored data.
    const load = StorageAPI.startLoad?.();
    const stored = await StorageAPI.readColleagues?.();
    if (StorageAPI.isLoadOutdated?.(load)) return;
    colleaguesDb = ensureColleaguesDbShape(mergeEdits(undefined, colleaguesDb, stored || undefined));
    StorageAPI.allowListSaves?.('colleagues', load);
  }
  reindexColleaguesDb();
  await StorageAPI.writeColleagues?.(colleaguesDb);
  if (typeof broadcastSync === 'function') {
    broadcastSync({ type: 'COLLEAGUES_UPDATED' });
  }
}

function mergeLegacyCollaboratorsIntoDb(): boolean {
  return false;
}

async function loadColleaguesDb(): Promise<ColleaguesDbState> {
  colleaguesLoadState = 'loading';
  const load = StorageAPI.startLoad?.();
  const meLabel = getDefaultMeLabel();
  const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));

  if (!isStorageReady) {
    colleaguesDb = ensureColleaguesDbShape({ me: { id: 'me', label: meLabel } });
    reindexColleaguesDb();
    colleaguesLoadState = 'ready';
    return colleaguesDb;
  }

  let raw: ColleaguesDbState | null = null;
  try {
    if (await StorageAPI.hasColleagues?.()) {
      raw = (await StorageAPI.readColleagues?.()) ?? null;
    }
  } catch (e) {
    console.warn('Could not read colleagues DB, rebuilding', e);
  }
  if (StorageAPI.isLoadOutdated?.(load)) return colleaguesDb;

  colleaguesDb = ensureColleaguesDbShape(raw);
  if (settings && typeof settings.username === 'string') {
    colleaguesDb.me.label = meLabel;
  }
  reindexColleaguesDb();
  StorageAPI.allowListSaves?.('colleagues', load, colleaguesDb);
  const changed = mergeLegacyCollaboratorsIntoDb();
  // A vault without colleagues may just not have sent them yet.
  const isNewWorkspace = !raw && StorageAPI.getStorageEngine?.() !== 'firebase' && !StorageAPI.isDataLost?.('colleagues.json');
  if (isNewWorkspace || changed) {
    await saveColleaguesDb();
  }
  colleaguesLoadState = 'ready';
  return colleaguesDb;
}

async function migrateCollaboratorReferencesToIds(): Promise<void> {
  let todosChanged = false;
  let plannerChanged = false;

  if (Array.isArray(todosManifest)) {
    todosManifest.forEach(todo => {
      if (!todo || typeof todo !== 'object') return;
      const nextOwnerId = resolveColleagueId(todo.ownerId || todo.owner || 'me', { allowCreate: false, allowMe: true }) || 'me';
      const nextOwner = getColleagueLabelById(nextOwnerId, nextOwnerId === 'me' ? getDefaultMeLabel() : (todo.owner || ''));
      if (todo.ownerId !== nextOwnerId) {
        changeTodo(todo, { ownerId: nextOwnerId });
        todosChanged = true;
      }
      if (todo.owner !== nextOwner) {
        changeTodo(todo, { owner: nextOwner });
        todosChanged = true;
      }
    });
  }

  if (Array.isArray(plannerEvents)) {
    plannerEvents.forEach(event => {
      if (!event || typeof event !== 'object') return;
      const source: string[] = [];
      if (Array.isArray(event.collaboratorIds)) source.push(...event.collaboratorIds);
      if (Array.isArray(event.collaborators)) source.push(...event.collaborators);
      const nextIds = Array.from(new Set(source
        .map(value => resolveColleagueId(value, { allowCreate: false, allowMe: false }))
        .filter(Boolean)));
      const nextNames = nextIds
        .map(id => getColleagueLabelById(id, ''))
        .filter(Boolean);
      const prevIds = Array.isArray(event.collaboratorIds) ? event.collaboratorIds : [];
      const prevNames = Array.isArray(event.collaborators) ? event.collaborators : [];
      if (prevIds.length !== nextIds.length || prevIds.some((id, i) => id !== nextIds[i])) {
        changePlannerEvent(event, { collaboratorIds: nextIds });
        plannerChanged = true;
      }
      if (prevNames.length !== nextNames.length || prevNames.some((name, i) => name !== nextNames[i])) {
        changePlannerEvent(event, { collaborators: nextNames });
        plannerChanged = true;
      }
    });
  }

  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }
  if (todosChanged || plannerChanged) {
    await saveColleaguesDb();
  }
}

async function ensureColleaguesWorkspaceReady(): Promise<void> {
  await loadColleaguesDb();
  // Without the colleagues, the steps below would remove them from todos and events.
  if (StorageAPI.isDataLost?.('colleagues.json')) return;
  await dedupeColleaguesWorkspaceData();

  const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!isStorageReady) return;
  let hasMarker = false;
  try {
    hasMarker = Boolean(await StorageAPI.hasColleaguesMigration?.());
  } catch (e) {
    hasMarker = false;
  }

  if (!hasMarker) {
    await migrateCollaboratorReferencesToIds();
    await dedupeColleaguesWorkspaceData();
    try {
      await StorageAPI.writeColleaguesMigration?.({ version: 1, doneAt: new Date().toISOString() });
    } catch (e) {
      console.warn('Could not persist colleagues migration marker', e);
    }
  }
}

function getAppSettingsRef(): CollabSettingsShape {
  if (!cbWin().settings || typeof cbWin().settings !== 'object') cbWin().settings = {};
  return cbWin().settings!;
}

/** `knownNames` keeps the shown name of each person ('' for the user) while many events are read. */
function extractPlannerCollaborators(event: CollabPlannerEventRecord | null | undefined, knownNames?: Map<string, string>): string[] {
  if (!event || typeof event !== 'object') return [];
  const names = new Set<string>();

  const addName = (value: unknown) => {
    if (!value) return;
    const clean = String(value).trim();
    if (!clean) return;
    let name = knownNames?.get(clean);
    if (name === undefined) {
      name = isUserCollaborator(clean) ? '' : getCollaboratorDisplayName(clean);
      knownNames?.set(clean, name);
    }
    if (name) names.add(name);
  };

  if (Array.isArray(event.collaborators)) {
    event.collaborators.forEach(addName);
  } else if (typeof event.collaborators === 'string') {
    (event.collaborators as string)
      .split(/[;,/|]/)
      .map(x => x.trim())
      .forEach(addName);
  }

  if (names.size === 0 && event.type === 'sync' && typeof event.title === 'string' && /[;,/|]/.test(event.title)) {
    event.title
      .split(/[;,/|]/)
      .map(x => x.trim())
      .forEach(addName);
  }

  if (names.size === 0 && event.noteId && Array.isArray(manifest)) {
    const linkedNote = manifest.find(n => n && n.id === event.noteId);
    const isSyncNote = linkedNote && Array.isArray(linkedNote.group_tags)
      ? linkedNote.group_tags.some(g => (g || '').toLowerCase() === 'sync')
      : false;
    if (isSyncNote && linkedNote && Array.isArray(linkedNote.topic_tags)) {
      linkedNote.topic_tags.forEach(addName);
    }
  }

  return Array.from(names);
}

function comparePlannerEventsByStart(a: CollabPlannerEventRecord, b: CollabPlannerEventRecord): number {
  return (a.date || '').localeCompare(b.date || '') || (a.startTime || '').localeCompare(b.startTime || '');
}

function getUpcomingCollaboratorPlannerEvents(name: string, options: { syncOnly?: boolean; fromDate?: string } = {}): CollabPlannerEventRecord[] {
  const key = normalizeCollaboratorKey(name);
  if (!key) return [];
  const syncOnly = options.syncOnly === true;
  const todayStr = options.fromDate || formatLocalDateValue(new Date());
  if (!Array.isArray(plannerEvents)) return [];

  return plannerEvents
    .filter(e => {
      if (!e || !e.date || e.date < todayStr) return false;
      const isCollab = extractPlannerCollaborators(e).some(c => normalizeCollaboratorKey(c) === key);
      if (!isCollab) return false;
      if (syncOnly) return (e.type || '').toLowerCase() === 'sync';
      return true;
    })
    .sort(comparePlannerEventsByStart);
}

function getPlannerSeriesInfo(event: CollabPlannerEventRecord | null | undefined): { upcomingCount: number; totalCount: number; cadence: string } | null {
  if (!event || !event.recurrenceId || !Array.isArray(plannerEvents)) return null;
  const all = plannerEvents
    .filter(e => e && e.recurrenceId === event.recurrenceId)
    .sort(comparePlannerEventsByStart);
  if (all.length === 0) return null;

  const todayStr = formatLocalDateValue(new Date());
  const upcoming = all.filter(e => (e.date || '') >= todayStr);

  let cadence = '';
  if (all.length >= 2) {
    const d1 = new Date(`${all[0].date}T00:00:00`);
    const d2 = new Date(`${all[1].date}T00:00:00`);
    const dayDiff = Math.round((d2.getTime() - d1.getTime()) / (24 * 60 * 60 * 1000));
    if (dayDiff === 7) cadence = t('team.cadenceEveryWeek');
    else if (dayDiff === 14) cadence = t('team.cadenceEvery2Weeks');
    else if (dayDiff === 1) cadence = t('team.cadenceEveryDay');
    else if (dayDiff > 1) cadence = t('team.cadenceEveryNDays', { count: dayDiff });
  }

  return {
    upcomingCount: upcoming.length,
    totalCount: all.length,
    cadence
  };
}

function getPlannerEventLinkedNote(event: CollabPlannerEventRecord | null | undefined): CollabNoteRecord | null {
  if (!event || (typeof manifest === 'undefined' || !Array.isArray(manifest))) return null;
  if (typeof getPlannerEventLinkedNoteIds === 'function') {
    const ids = getPlannerEventLinkedNoteIds(event);
    if (!ids.length) return null;
    return manifest.find(n => n && n.id && ids.includes(n.id)) || null;
  }
  return manifest.find(n => n && n.id === event.noteId) || null;
}

function openNoteFromCollaborator(path: string, collaboratorName = ''): void {
  if (!path) return;
  cbWin()._collabReturnContext = {
    restore: true,
    collaboratorName: collaboratorName || '',
    collabView: activeCollabView || 'team'
  };
  void openNoteOverlay(path);
}

function assignTaskToCollaborator(name: string, options: { closeModalFirst?: boolean } = {}): void {
  if (options.closeModalFirst) closeAppModal('modal-collab-details');
  if (typeof cbWin().openNewTodoForOwner === 'function') {
    cbWin().openNewTodoForOwner!(name, { priority: 'Q1', focusTitle: true });
    return;
  }
  if (typeof showNewTodo === 'function') showNewTodo();
}

function getCollaboratorAliasMap(): Record<string, string> {
  const settingsRef = getAppSettingsRef();
  if (!settingsRef.collaboratorAliases || typeof settingsRef.collaboratorAliases !== 'object') {
    settingsRef.collaboratorAliases = {};
  }
  return settingsRef.collaboratorAliases;
}

function getCollaboratorLabelsMap(): Record<string, string[]> {
  const settingsRef = getAppSettingsRef();
  if (!settingsRef.collaboratorLabels || typeof settingsRef.collaboratorLabels !== 'object') {
    settingsRef.collaboratorLabels = {};
  }
  const labelsMap = settingsRef.collaboratorLabels;
  Object.keys(labelsMap).forEach(key => {
    if (!Array.isArray(labelsMap[key])) labelsMap[key] = [];
    labelsMap[key] = Array.from(new Set(labelsMap[key].map(v => String(v || '').trim()).filter(Boolean)));
  });
  return labelsMap;
}

function getCollaboratorLabels(name: string): string[] {
  const key = normalizeCollaboratorKey(name);
  if (!key) return [];
  const labelsMap = getCollaboratorLabelsMap();
  return Array.isArray(labelsMap[key]) ? [...labelsMap[key]] : [];
}

function setCollaboratorLabels(name: string, labels: string[]): boolean {
  const key = normalizeCollaboratorKey(name);
  if (!key) return false;
  const labelsMap = getCollaboratorLabelsMap();
  const clean = Array.from(new Set((Array.isArray(labels) ? labels : []).map(v => String(v || '').trim()).filter(Boolean)));
  const prev = Array.isArray(labelsMap[key]) ? labelsMap[key] : [];
  const changed = clean.length !== prev.length || clean.some((v, idx) => v !== prev[idx]);
  if (!changed) return false;
  labelsMap[key] = clean;
  saveCollaboratorSettings();
  return true;
}

function addCollaboratorLabel(name: string, label: string): boolean {
  const next = getCollaboratorLabels(name);
  const clean = String(label || '').trim();
  if (!clean || next.includes(clean)) return false;
  next.push(clean);
  return setCollaboratorLabels(name, next);
}

function removeCollaboratorLabel(name: string, label: string): boolean {
  const clean = String(label || '').trim();
  if (!clean) return false;
  const next = getCollaboratorLabels(name).filter(v => v !== clean);
  return setCollaboratorLabels(name, next);
}

function renameCollaboratorLabel(name: string, oldLabel: string, newLabel: string): boolean {
  const oldClean = String(oldLabel || '').trim();
  const newClean = String(newLabel || '').trim();
  if (!oldClean || !newClean || oldClean === newClean) return false;
  const next = getCollaboratorLabels(name);
  const idx = next.indexOf(oldClean);
  if (idx === -1) return false;
  next[idx] = newClean;
  return setCollaboratorLabels(name, next);
}

function getCollaboratorRegistryState(): { keys: string[]; initialized: boolean } {
  const settingsRef = getAppSettingsRef();
  const current = settingsRef.collaboratorRegistry;
  let touched = false;
  if (!current || typeof current !== 'object') {
    settingsRef.collaboratorRegistry = { keys: [], initialized: false };
    touched = true;
  }

  const registry = settingsRef.collaboratorRegistry!;
  if (!Array.isArray(registry.keys)) {
    registry.keys = [];
    touched = true;
  }
  if (typeof registry.initialized !== 'boolean') {
    registry.initialized = false;
    touched = true;
  }

  const cleaned = Array.from(new Set(
    registry.keys
      .map(normalizeCollaboratorKey)
      .filter(key => key && !isUserCollaborator(key))
  ));
  if (cleaned.length !== registry.keys.length || cleaned.some((k, idx) => k !== registry.keys[idx])) {
    registry.keys = cleaned;
    touched = true;
  }

  if (touched) saveCollaboratorSettings();
  return registry;
}

function getCollaboratorRegistryKeySet(): Set<string> {
  return new Set(getCollaboratorRegistryState().keys);
}

function setCollaboratorRegistryKeys(keys: string[], options: { persist?: boolean } = {}): boolean {
  const persist = options.persist !== false;
  const registry = getCollaboratorRegistryState();
  const cleaned = Array.from(new Set(
    (Array.isArray(keys) ? keys : [])
      .map(normalizeCollaboratorKey)
      .filter(key => key && !isUserCollaborator(key))
  ));
  const changed = cleaned.length !== registry.keys.length || cleaned.some((k, idx) => k !== registry.keys[idx]);
  if (!changed) return false;
  registry.keys = cleaned;
  if (persist) saveCollaboratorSettings();
  return true;
}

function markCollaboratorRegistryInitialized(options: { persist?: boolean } = {}): boolean {
  const persist = options.persist !== false;
  const registry = getCollaboratorRegistryState();
  if (registry.initialized) return false;
  registry.initialized = true;
  if (persist) saveCollaboratorSettings();
  return true;
}

function addCollaboratorsToRegistry(names: string[], options: { persist?: boolean } = {}): boolean {
  const persist = options.persist !== false;
  const registry = getCollaboratorRegistryState();
  const next = new Set(registry.keys);
  let changed = false;
  (Array.isArray(names) ? names : []).forEach(name => {
    const key = normalizeCollaboratorKey(name);
    if (!key || isUserCollaborator(key) || next.has(key)) return;
    next.add(key);
    changed = true;
  });
  if (!changed) return false;
  registry.keys = Array.from(next);
  if (persist) saveCollaboratorSettings();
  return true;
}

function collectCollaboratorBootstrapCandidates(): string[] {
  return [];
}

function ensureCollaboratorRegistryBootstrapped(): { keys: string[]; initialized: boolean } {
  const registry = getCollaboratorRegistryState();
  if (registry.initialized && registry.keys.length > 0) {
    return registry;
  }

  const candidates = collectCollaboratorBootstrapCandidates();
  const merged = new Set(registry.keys);
  candidates.forEach(name => {
    const key = normalizeCollaboratorKey(name);
    if (!key || isUserCollaborator(key)) return;
    merged.add(key);
  });

  const changedKeys = setCollaboratorRegistryKeys(Array.from(merged), { persist: false });
  const changedInit = markCollaboratorRegistryInitialized({ persist: false });
  if (changedKeys || changedInit) saveCollaboratorSettings();
  return getCollaboratorRegistryState();
}

function normalizeCollaboratorHiddenAgainstRegistry(options: { persist?: boolean } = {}): void {
  const persist = options.persist !== false;
  const registry = ensureCollaboratorRegistryBootstrapped();
  const allowed = new Set(registry.keys);
  const settingsRef = getAppSettingsRef();
  if (!Array.isArray(settingsRef.hiddenCollaborators)) {
    settingsRef.hiddenCollaborators = [];
    if (persist) saveCollaboratorSettings();
    return;
  }
  const clean = Array.from(new Set(
    settingsRef.hiddenCollaborators
      .map(normalizeCollaboratorKey)
      .filter(key => key && allowed.has(key))
  ));
  const changed = clean.length !== settingsRef.hiddenCollaborators.length
    || clean.some((k, idx) => k !== settingsRef.hiddenCollaborators![idx]);
  if (!changed) return;
  settingsRef.hiddenCollaborators = clean;
  if (persist) saveCollaboratorSettings();
}

function getCollaboratorHiddenSet(): Set<string> {
  normalizeCollaboratorHiddenAgainstRegistry({ persist: false });
  const settingsRef = getAppSettingsRef();
  if (!Array.isArray(settingsRef.hiddenCollaborators)) {
    settingsRef.hiddenCollaborators = [];
  }
  const clean = settingsRef.hiddenCollaborators
    .map(x => normalizeCollaboratorKey(x))
    .filter(Boolean);
  settingsRef.hiddenCollaborators = Array.from(new Set(clean));
  return new Set(settingsRef.hiddenCollaborators);
}

function saveCollaboratorSettings(): void {
  if (typeof saveLocalSettings === 'function') {
    saveLocalSettings();
  }
}

function getCollaboratorDisplayName(name: string): string {
  const key = normalizeCollaboratorKey(name);
  if (!key) return '';
  const aliases = getCollaboratorAliasMap();
  if (aliases[key] && aliases[key].trim()) return aliases[key].trim();
  const raw = (name || '').trim();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function getAllKnownCollaboratorNames(): string[] {
  if (colleaguesDb && Array.isArray(colleaguesDb.colleagues)) {
    return colleaguesDb.colleagues
      .map(c => c.label)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  }
  const registry = ensureCollaboratorRegistryBootstrapped();
  return registry.keys
    .map(getCollaboratorDisplayName)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}

function isCollaboratorHidden(name: string): boolean {
  return getCollaboratorHiddenSet().has(normalizeCollaboratorKey(name));
}

function setCollaboratorsHidden(names: string[], hidden: boolean): void {
  addCollaboratorsToRegistry(names, { persist: false });
  const hiddenSet = getCollaboratorHiddenSet();
  names.forEach(name => {
    const key = normalizeCollaboratorKey(name);
    if (!key || isUserCollaborator(name)) return;
    if (hidden) hiddenSet.add(key);
    else hiddenSet.delete(key);
  });
  const settingsRef = getAppSettingsRef();
  settingsRef.hiddenCollaborators = Array.from(hiddenSet).sort();
  saveCollaboratorSettings();
}

function getVisibleCollaboratorNames(): string[] {
  return getAllKnownCollaboratorNames().filter(name => !isCollaboratorHidden(name));
}

function hideCollaborator(name: string): void {
  setCollaboratorsHidden([name], true);
}

function unhideCollaborator(name: string): void {
  setCollaboratorsHidden([name], false);
}

function getTeamGroupsState(): { groups: TeamGroupEntry[] } {
  const settingsRef = getAppSettingsRef();
  if (!settingsRef.teamGroups || typeof settingsRef.teamGroups !== 'object') {
    settingsRef.teamGroups = { groups: [] };
  }
  if (!Array.isArray(settingsRef.teamGroups.groups)) {
    settingsRef.teamGroups.groups = [];
  }

  const seenIds = new Set<string>();
  const normalizedGroups: TeamGroupEntry[] = [];
  settingsRef.teamGroups.groups.forEach((raw, idx) => {
    const name = String(raw?.name || '').trim();
    if (!name) return;
    let id = String(raw?.id || '').trim();
    if (!id || seenIds.has(id)) {
      id = `team-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
    }
    seenIds.add(id);
    const members = Array.isArray(raw?.members)
      ? Array.from(new Set(raw.members.map(normalizeCollaboratorKey).filter(Boolean)))
      : [];
    normalizedGroups.push({
      id,
      name,
      hidden: !!raw?.hidden,
      members
    });
  });
  settingsRef.teamGroups.groups = normalizedGroups;
  return settingsRef.teamGroups;
}

function saveTeamGroupsState() {
  saveCollaboratorSettings();
}

function getTeamGroupById(groupId: string): TeamGroupEntry | null {
  if (!groupId || groupId === '__all__') return null;
  const state = getTeamGroupsState();
  return state.groups.find(g => g.id === groupId) || null;
}

function normalizeTeamGroupsUiState() {
  const state = getTeamGroupsState();
  const exists = state.groups.some(g => g.id === activeTeamGroupTab && !g.hidden);
  if (activeTeamGroupTab !== '__all__' && !exists) {
    activeTeamGroupTab = '__all__';
  }
}

function createTeamGroup(name: string) {
  const cleanName = String(name || '').trim();
  if (!cleanName) return { ok: false, reason: 'empty' };
  const state = getTeamGroupsState();
  const key = cleanName.toLowerCase();
  const exists = state.groups.some(g => g.name.trim().toLowerCase() === key);
  if (exists) return { ok: false, reason: 'duplicate' };

  state.groups.push({
    id: `team-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: cleanName,
    hidden: false,
    members: []
  });
  saveTeamGroupsState();
  return { ok: true };
}

function renameTeamGroup(groupId: string, nextName: string) {
  const group = getTeamGroupById(groupId);
  if (!group) return { ok: false, reason: 'missing' };
  const cleanName = String(nextName || '').trim();
  if (!cleanName) return { ok: false, reason: 'empty' };
  const state = getTeamGroupsState();
  const key = cleanName.toLowerCase();
  const exists = state.groups.some(g => g.id !== groupId && g.name.trim().toLowerCase() === key);
  if (exists) return { ok: false, reason: 'duplicate' };
  group.name = cleanName;
  saveTeamGroupsState();
  return { ok: true };
}

function setTeamGroupHidden(groupId: string, hidden: boolean) {
  const group = getTeamGroupById(groupId);
  if (!group) return;
  group.hidden = !!hidden;
  saveTeamGroupsState();
  normalizeTeamGroupsUiState();
}

function deleteTeamGroup(groupId: string) {
  const state = getTeamGroupsState();
  const idx = state.groups.findIndex(g => g.id === groupId);
  if (idx === -1) return;
  state.groups.splice(idx, 1);
  saveTeamGroupsState();
  normalizeTeamGroupsUiState();
}

function moveTeamGroupBefore(sourceId: string, targetId: string) {
  if (!sourceId || !targetId || sourceId === targetId) return;
  const state = getTeamGroupsState();
  const sourceIdx = state.groups.findIndex(g => g.id === sourceId);
  const targetIdx = state.groups.findIndex(g => g.id === targetId);
  if (sourceIdx === -1 || targetIdx === -1) return;
  const [moved] = state.groups.splice(sourceIdx, 1);
  const nextTargetIdx = state.groups.findIndex(g => g.id === targetId);
  state.groups.splice(nextTargetIdx, 0, moved);
  saveTeamGroupsState();
}

function getCollaboratorGroupIds(name: string): string[] {
  const state = getTeamGroupsState();
  const key = normalizeCollaboratorKey(name);
  if (!key) return [];
  return state.groups.filter(g => g.members.includes(key)).map(g => g.id);
}

function isCollaboratorInGroup(name: string, groupId: string): boolean {
  const group = getTeamGroupById(groupId);
  if (!group) return false;
  return group.members.includes(normalizeCollaboratorKey(name));
}

function addCollaboratorToGroup(name: string, groupId: string): boolean {
  const group = getTeamGroupById(groupId);
  if (!group) return false;
  const key = normalizeCollaboratorKey(name);
  if (!key) return false;
  addCollaboratorsToRegistry([name], { persist: false });
  if (group.members.includes(key)) return false;
  group.members.push(key);
  saveTeamGroupsState();
  return true;
}

function removeCollaboratorFromGroup(name: string, groupId: string): boolean {
  const group = getTeamGroupById(groupId);
  if (!group) return false;
  const key = normalizeCollaboratorKey(name);
  const before = group.members.length;
  group.members = group.members.filter(k => k !== key);
  if (group.members.length === before) return false;
  saveTeamGroupsState();
  return true;
}

function removeCollaboratorFromAllGroups(name: string): boolean {
  const key = normalizeCollaboratorKey(name);
  if (!key) return false;
  const state = getTeamGroupsState();
  let changed = false;
  state.groups.forEach(group => {
    const before = group.members.length;
    group.members = group.members.filter(k => k !== key);
    if (group.members.length !== before) changed = true;
  });
  if (changed) saveTeamGroupsState();
  return changed;
}

function getVisibleTeamGroups(): TeamGroupEntry[] {
  return getTeamGroupsState().groups.filter(g => !g.hidden);
}

function getCollaboratorsForActiveTeamGroup(sortedVisibleCollaborators: string[]): string[] {
  if (activeTeamGroupTab === '__all__') return sortedVisibleCollaborators;
  const group = getTeamGroupById(activeTeamGroupTab);
  if (!group) return [];
  const set = new Set(group.members);
  return sortedVisibleCollaborators.filter(name => set.has(normalizeCollaboratorKey(name)));
}

let _activeContextMenuCloser: ((e: MouseEvent) => void) | null = null;
function registerContextMenuCloser(closer: ((e: MouseEvent) => void) | null) {
  if (_activeContextMenuCloser) {
    document.removeEventListener('click', _activeContextMenuCloser);
  }
  _activeContextMenuCloser = closer;
  if (closer) {
    document.addEventListener('click', closer);
  }
}

function onTeamGroupTabContextMenu(e: MouseEvent | React.MouseEvent, groupId: string) {
  e.preventDefault();
  const group = getTeamGroupById(groupId);
  if (!group) return;

  _closeOtherContextMenus();

  const overlaysBridge = collabOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.openContextMenu === 'function') {
    overlaysBridge.openContextMenu({
      anchorX: e.clientX ?? e.pageX ?? 0,
      anchorY: e.clientY ?? e.pageY ?? 0,
      items: [
        {
          kind: 'action',
          id: 'group-rename',
          label: t('team.renameGroup'),
          tooltip: t('team.renameGroup'),
          onSelect: () => {
            teamGroupInputMode = `rename:${group.id}`;
            teamGroupInputValue = group.name;
            renderTeamPanel();
          },
        },
        {
          kind: 'action',
          id: 'group-hide',
          label: t('team.hideGroup'),
          tooltip: t('team.hideGroup'),
          onSelect: () => {
            setTeamGroupHidden(group.id, true);
            renderTeamPanel();
          },
        },
        {
          kind: 'action',
          id: 'group-delete',
          label: t('team.deleteGroup'),
          tooltip: t('team.confirmDeleteGroup', { name: group.name }) || t('team.deleteGroup'),
          danger: true,
          onSelect: async () => {
            if (!await showConfirmDialog(t('team.confirmDeleteGroup', { name: group.name }), { isDanger: true })) return;
            deleteTeamGroup(group.id);
            renderTeamPanel();
          },
        },
      ],
    });
  }
}

function highlightTextMatch(text: string, query: string): string {
  if (!text) return '';
  if (!query) return escH(text);
  const cleanQ = String(query).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!cleanQ) return escH(text);
  const regex = new RegExp(`(${cleanQ})`, 'gi');
  return escH(text).replace(regex, '<strong style="font-weight:700; color:var(--accent, #3b82f6); text-decoration:underline;">$1</strong>');
}

function getTeamBossInfo(team: CollabTeamRecord | null | undefined): { id: string; label: string; hasBoss: boolean } {
  if (!team || !team.managerId) {
    return { id: '', label: '', hasBoss: false };
  }
  const managerId = team.managerId;
  if (managerId === 'me') {
    const meLabel = (colleaguesDb && colleaguesDb.me && colleaguesDb.me.label) ? colleaguesDb.me.label : 'Me';
    return { id: 'me', label: meLabel + ' (Me)', hasBoss: true };
  }
  const rec = colleaguesById ? colleaguesById.get(managerId) : null;
  const label = rec ? rec.label : managerId;
  return { id: managerId, label, hasBoss: true };
}

function createTeamCombobox(options: TeamComboboxOptions = {}): TeamComboboxElement {
  const currentTeamId = options.currentTeamId || 'team-other-bucket';
  const onSelect = typeof options.onSelect === 'function' ? options.onSelect : () => {};
  const allowCreate = options.allowCreate !== false;
  const onCreateTeam = typeof options.onCreateTeam === 'function' ? options.onCreateTeam : null;
  const inputId = options.inputId || ('team-combo-' + Math.random().toString(36).slice(2, 9));
  const placeholder = options.placeholder || t('team.selectTeamPlaceholder') || 'Select or search a team...';

  let selectedId = currentTeamId;
  let isOpen = false;
  let activeIndex = -1;

  const container = document.createElement('div') as TeamComboboxElement;
  container.className = 'team-combobox-wrap';
  container.style.cssText = 'position:relative; width:100%; display:flex; flex-direction:column;';

  const inputRow = document.createElement('div');
  inputRow.style.cssText = 'display:flex; align-items:center; gap:6px; position:relative; width:100%;';

  const inputWrap = document.createElement('div');
  inputWrap.style.cssText = 'position:relative; flex:1; display:flex; align-items:center;';

  const teamIcon = document.createElement('span');
  teamIcon.style.cssText = 'position:absolute; left:10px; color:var(--text-muted); font-size:var(--font-size-ui); pointer-events:none; z-index:2;';
  teamIcon.innerHTML = iconHtml('users');
  inputWrap.appendChild(teamIcon);

  const input = document.createElement('input');
  input.type = 'text';
  input.id = inputId;
  input.className = 'dialog-input team-combobox-input';
  input.placeholder = placeholder;
  input.title = t('team.selectTeamTooltip') || 'Select a team for this colleague';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.style.cssText = 'width:100%; box-sizing:border-box; padding:8px 32px 8px 32px; background:var(--card-bg); color:var(--text); border:1px solid var(--card-border); border-radius:var(--radius-sm); font-size:var(--font-size-ui); outline:none; transition:border-color 0.15s ease, box-shadow 0.15s ease;';

  const getTeamName = (id: string) => {
    const tRec = (colleaguesDb && colleaguesDb.teams) ? colleaguesDb.teams.find(t => t.id === id) : null;
    return tRec ? getTeamDisplayName(tRec) : '';
  };

  input.value = getTeamName(selectedId);
  inputWrap.appendChild(input);

  const chevron = document.createElement('span');
  chevron.style.cssText = 'position:absolute; right:10px; color:var(--text-muted); font-size:var(--font-size-caption); cursor:pointer; user-select:none; z-index:2;';
  chevron.textContent = '▾';
  chevron.title = t('team.selectTeamTooltip') || 'Select team';
  chevron.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isOpen) closeDropdown();
    else { openDropdown(); input.focus(); }
  });
  inputWrap.appendChild(chevron);
  inputRow.appendChild(inputWrap);

  if (allowCreate && onCreateTeam) {
    const createBtn = document.createElement('button');
    createBtn.type = 'button';
    createBtn.className = 'btn btn-secondary';
    createBtn.textContent = '+';
    createBtn.style.cssText = 'padding:2px 10px; font-size:var(--font-size-body); font-weight:bold; height:34px;';
    createBtn.title = t('team.createNewTeamTooltip') || t('team.newTeamNamePrompt') || 'Create new team';
    createBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await onCreateTeam();
    });
    inputRow.appendChild(createBtn);
  }

  container.appendChild(inputRow);

  // Dropdown
  const dropdown = document.createElement('div');
  dropdown.className = 'team-combobox-dropdown';
  dropdown.style.cssText = 'position:absolute; top:calc(100% + 4px); left:0; right:0; max-height:220px; overflow-y:auto; background:var(--card-bg); border:1px solid var(--card-border); border-radius:var(--radius-md); box-shadow:0 8px 24px rgba(0,0,0,0.18); z-index:3200; display:none; padding:4px 0;';
  container.appendChild(dropdown);

  let filteredTeams: CollabTeamRecord[] = [];

  function renderList(query = '') {
    dropdown.innerHTML = '';
    const cleanQ = query.trim().toLowerCase();
    const teams = (colleaguesDb && Array.isArray(colleaguesDb.teams)) ? colleaguesDb.teams : [];

    filteredTeams = teams.filter(t => {
      if (!cleanQ) return true;
      const tName = getTeamDisplayName(t).toLowerCase();
      const boss = getTeamBossInfo(t);
      const bName = boss.label.toLowerCase();
      return tName.includes(cleanQ) || bName.includes(cleanQ);
    });

    if (filteredTeams.length === 0) {
      const emptyItem = document.createElement('div');
      emptyItem.style.cssText = 'padding:12px; font-size:var(--font-size-small); color:var(--text-muted); text-align:center; font-style:italic;';
      emptyItem.textContent = t('team.noMatchingTeams') || 'No matching teams found';
      dropdown.appendChild(emptyItem);
      return;
    }

    filteredTeams.forEach((tRec, idx) => {
      const itemEl = document.createElement('div');
      itemEl.className = 'team-combobox-item' + (tRec.id === selectedId ? ' selected' : '') + (idx === activeIndex ? ' active' : '');
      itemEl.style.cssText = `padding:8px 12px; cursor:pointer; display:flex; align-items:center; justify-content:space-between; gap:8px; border-bottom:1px solid rgba(0,0,0,0.04); ${tRec.id === selectedId ? 'background:color-mix(in srgb, var(--accent) 10%, transparent);' : ''}`;
      
      const leftCol = document.createElement('div');
      leftCol.style.cssText = 'display:flex; flex-direction:column; gap:2px; flex:1; min-width:0;';

      const nameRow = document.createElement('div');
      nameRow.style.cssText = 'display:flex; align-items:center; gap:6px;';
      
      const teamDisplayName = getTeamDisplayName(tRec);
      nameRow.innerHTML = `<span style="font-weight:600; font-size:var(--font-size-ui); color:var(--text);">${highlightTextMatch(teamDisplayName, cleanQ)}</span>`;
      leftCol.appendChild(nameRow);

      const boss = getTeamBossInfo(tRec);
      const bossRow = document.createElement('div');
      bossRow.style.cssText = 'font-size:var(--font-size-caption); color:var(--text-muted); display:flex; align-items:center; gap:4px;';
      if (boss.hasBoss) {
        bossRow.innerHTML = `<span>${iconHtml('crown', 12)}</span> <span>${escH(t('team.bossPrefix', { name: '' }) || 'Boss: ')}${highlightTextMatch(boss.label, cleanQ)}</span>`;
      } else {
        bossRow.innerHTML = `<span style="opacity:0.65; font-style:italic;">${escH(t('team.noLeaderAssigned') || 'No leader assigned')}</span>`;
      }
      leftCol.appendChild(bossRow);
      itemEl.appendChild(leftCol);

      if (tRec.id === selectedId) {
        const check = document.createElement('span');
        check.style.cssText = 'color:var(--accent, #3b82f6); font-weight:bold; font-size:var(--font-size-ui);';
        check.textContent = '✓';
        itemEl.appendChild(check);
      }

      itemEl.title = `${teamDisplayName} (${boss.hasBoss ? boss.label : (t('team.noLeaderAssigned') || 'No leader')})`;

      itemEl.addEventListener('mouseenter', () => {
        itemEl.style.background = 'var(--card-bg-alt, rgba(0,0,0,0.05))';
        activeIndex = idx;
      });
      itemEl.addEventListener('mouseleave', () => {
        itemEl.style.background = tRec.id === selectedId ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent';
      });

      itemEl.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectTeam(tRec);
      });

      dropdown.appendChild(itemEl);
    });
  }

  function selectTeam(tRec: CollabTeamRecord) {
    selectedId = tRec.id;
    input.value = getTeamDisplayName(tRec);
    closeDropdown();
    onSelect(tRec.id, tRec);
  }

  function openDropdown() {
    isOpen = true;
    activeIndex = -1;
    renderList(input.value);
    dropdown.style.display = 'block';
    chevron.textContent = '▴';
  }

  function closeDropdown() {
    isOpen = false;
    dropdown.style.display = 'none';
    chevron.textContent = '▾';
    input.value = getTeamName(selectedId);
  }

  input.addEventListener('focus', () => {
    openDropdown();
    input.select();
  });

  input.addEventListener('input', () => {
    if (!isOpen) {
      isOpen = true;
      dropdown.style.display = 'block';
      chevron.textContent = '▴';
    }
    activeIndex = 0;
    renderList(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) { openDropdown(); return; }
      activeIndex = Math.min(activeIndex + 1, filteredTeams.length - 1);
      updateActiveVisual();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) { openDropdown(); return; }
      activeIndex = Math.max(activeIndex - 1, 0);
      updateActiveVisual();
    } else if (e.key === 'Enter') {
      if (isOpen && activeIndex >= 0 && activeIndex < filteredTeams.length) {
        e.preventDefault();
        selectTeam(filteredTeams[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  });

  function updateActiveVisual() {
    const items = dropdown.querySelectorAll<HTMLElement>('.team-combobox-item');
    items.forEach((it, i) => {
      if (i === activeIndex) {
        it.style.background = 'var(--card-bg-alt, rgba(0,0,0,0.05))';
        it.scrollIntoView({ block: 'nearest' });
      } else {
        const isSel = filteredTeams[i] && filteredTeams[i].id === selectedId;
        it.style.background = isSel ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent';
      }
    });
  }

  const onDocClick = (e: PointerEvent) => {
    if (!container.contains(e.target as Node | null)) {
      if (isOpen) closeDropdown();
    }
  };
  document.addEventListener('pointerdown', onDocClick);

  container.setValue = (id: string) => {
    selectedId = id;
    input.value = getTeamName(id);
  };
  container.getValue = () => selectedId;
  container.destroy = () => {
    document.removeEventListener('pointerdown', onDocClick);
  };

  return container;
}
cbWin().createTeamCombobox = createTeamCombobox;

function _getTeamAssignPreviewInfo(teamId: string) {
  const team = colleaguesDb.teams.find(t => t.id === teamId);
  const teamName = team ? getTeamDisplayName(team) : '';
  const boss = getTeamBossInfo(team);
  const memberCount = (teamId === 'team-other-bucket' || !teamId)
    ? colleaguesDb.colleagues.filter(c => c.teamId === 'team-other-bucket' || !c.teamId).length
    : (colleaguesDb.colleagues.filter(c => c.teamId === teamId).length + (colleaguesDb.me.teamId === teamId ? 1 : 0));
  return { teamName, memberCount, bossLabel: boss.label, hasBoss: !!boss.hasBoss };
}

async function _applyTeamAssignment(targetId: string, newTeamId: string) {
  if (targetId === 'me') {
    colleaguesDb.me.teamId = newTeamId;
  } else {
    const colRecord = colleaguesDb.colleagues.find(c => c.id === targetId);
    if (colRecord) colRecord.teamId = newTeamId;
  }

  if (newTeamId === 'team-other-bucket') {
    colleaguesDb.teams.forEach(t => {
      if (t.managerId === targetId) t.managerId = '';
    });
  }

  await saveColleaguesDb();
  reindexColleaguesDb();
  if (typeof renderTeamPanel === 'function') renderTeamPanel();
  if (typeof renderBoard === 'function') renderBoard();
}

function _mountTeamAssignCombobox(mountEl: HTMLElement | null, currentTeamId: string, onTeamSelected?: (teamId: string) => void): TeamComboboxElement {
  const combobox = createTeamCombobox({
    currentTeamId,
    allowCreate: true,
    onCreateTeam: async () => {
      const teamName = await showPromptDialog(t('team.newTeamNamePrompt') || "Nom de la nouvelle équipe / New team name:");
      if (!teamName || !teamName.trim()) return;

      const newTeam = { id: 'team-' + Date.now(), name: teamName.trim(), managerId: '' };
      colleaguesDb.teams.push(newTeam);
      await saveColleaguesDb();
      reindexColleaguesDb();
      combobox.setValue(newTeam.id);
      if (typeof onTeamSelected === 'function') onTeamSelected(newTeam.id);
    },
    onSelect: (newId) => {
      if (typeof onTeamSelected === 'function') onTeamSelected(newId);
    }
  });
  if (mountEl) {
    mountEl.innerHTML = '';
    mountEl.appendChild(combobox);
  }
  return combobox;
}

function showTeamAssignDialog(colleagueName: string): Promise<boolean> {
  return new Promise(async (resolve) => {
    const cleanName = colleagueName.trim();
    if (!colleaguesDb) {
      colleaguesDb = ensureColleaguesDbShape(null);
      reindexColleaguesDb();
    }
    const targetId = (cleanName.toLowerCase() === (colleaguesDb.me.label || '').toLowerCase() || cleanName.toLowerCase() === 'me') 
      ? 'me' 
      : (colleaguesDb.colleagues.find(c => c.label.toLowerCase() === cleanName.toLowerCase())?.id || '');
    if (!targetId) {
      resolve(false);
      return;
    }
    const rec = colleaguesById.get(targetId);
    const currentTeamId = (rec ? rec.teamId : (targetId === 'me' ? (colleaguesDb.me.teamId || 'team-my-own-team') : 'team-other-bucket')) || 'team-other-bucket';
    const color = colorForGroup(cleanName);

    const overlaysBridge = collabOverlaysStoreBridge;
    if (overlaysBridge && typeof overlaysBridge.openTeamAssignModal === 'function') {
      let settled = false;
      const settle = (val: boolean) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      overlaysBridge.openTeamAssignModal({
        cleanName,
        initials: cleanName.slice(0, 2).toUpperCase(),
        colorBg: color.bg,
        colorText: color.text,
        currentTeamName: getTeamDisplayName(currentTeamId) || t('team.otherColleagues') || 'Other',
        initialTeamId: currentTeamId,
        getPreview: (teamId: string) => _getTeamAssignPreviewInfo(teamId),
        onMountCombobox: (el: HTMLElement, onTeamSelected: (teamId: string) => void) => {
          const combo = _mountTeamAssignCombobox(el, currentTeamId, onTeamSelected);
          return () => combo.destroy();
        },
        onSave: async (selectedTeamId: string) => {
          await _applyTeamAssignment(targetId, selectedTeamId);
          settle(true);
          return true;
        },
        onCancel: () => settle(false),
      });
      return;
    }
    resolve(false);
  });
}

function _buildCollaboratorCardContextActions(name: string) {
  const visibleGroups = getVisibleTeamGroups();
  const deleteViewOnlyAction = async () => {
    const targetId = resolveColleagueId(name, { allowCreate: false, allowMe: false });
    const rec = targetId ? colleaguesById.get(targetId) : null;

    removeCollaboratorFromAllGroups(name);
    hideCollaborator(name);

    if (rec && rec.teamId && rec.teamId !== 'team-other-bucket') {
      rec.teamId = 'team-other-bucket';
      await saveColleaguesDb();
      reindexColleaguesDb();
      renderTeamPanel();
      if (typeof renderBoard === 'function') renderBoard();
      toast(t('team.removedFromTeamsToast', { name }) || `Removed ${name} from teams.`);
    } else {
      await cbWin().deleteColleagueEntirelyGlobal?.(name);
    }
  };

  return { visibleGroups, deleteViewOnlyAction };
}

function onCollaboratorCardContextMenu(e: MouseEvent | React.MouseEvent, name: string) {
  try {
    e.preventDefault();
    _closeOtherContextMenus();

    const overlaysBridge = collabOverlaysStoreBridge;
    if (!overlaysBridge || typeof overlaysBridge.openContextMenu !== 'function') return;

    const { visibleGroups, deleteViewOnlyAction } = _buildCollaboratorCardContextActions(name);

    const items: CollabContextMenuItem[] = [
      {
        kind: 'action',
        id: 'collab-rename',
        label: t('team.renameCollaborator'),
        tooltip: t('team.renameCollaboratorPrompt', { name }) || t('team.renameCollaborator'),
        onSelect: async () => { await cbWin().renameCollaboratorGlobal?.(name); },
      },
      {
        kind: 'action',
        id: 'collab-merge',
        label: t('team.mergeColleague') || 'Merge colleague...',
        tooltip: t('team.mergeColleagueTooltip') || t('team.mergeColleague') || 'Merge colleague',
        onSelect: async () => { await cbWin().mergeColleagueGlobal?.(name); },
      },
      {
        kind: 'action',
        id: 'collab-assign-team',
        label: t('team.assignToTeamAction') || 'Assign to team...',
        tooltip: t('team.assignToTeamTitle', { name }) || t('team.assignToTeamAction') || 'Assign to team',
        onSelect: async () => { await showTeamAssignDialog(name); },
      },
      isCollaboratorHidden(name)
        ? {
            kind: 'action',
            id: 'collab-unhide',
            label: t('team.unhideCollaborator'),
            tooltip: t('team.unhideCollaborator'),
            onSelect: () => {
              unhideCollaborator(name);
              renderTeamPanel();
            },
          }
        : {
            kind: 'action',
            id: 'collab-hide',
            label: t('team.hideCollaborator'),
            tooltip: t('team.hideCollaborator'),
            onSelect: () => {
              hideCollaborator(name);
              toast(t('team.hiddenCollaboratorToast', { name }));
              renderTeamPanel();
            },
          },
      {
        kind: 'action',
        id: 'collab-remove-view',
        label: t('team.deleteCollaboratorViewOnly'),
        tooltip: t('team.confirmDeleteCollaboratorsViewOnly') || t('team.deleteCollaboratorViewOnly'),
        danger: true,
        onSelect: deleteViewOnlyAction,
      },
      {
        kind: 'action',
        id: 'collab-delete-entirely',
        label: t('team.deleteColleagueEntirely') || 'Delete colleague entirely',
        tooltip: t('team.deleteColleagueEntirelyConfirm', { name }) || t('team.deleteColleagueEntirely'),
        danger: true,
        onSelect: async () => {
          await cbWin().deleteColleagueEntirelyGlobal?.(name);
        },
      },
    ];

    if (visibleGroups.length > 0) {
      items.push({ kind: 'separator', id: 'collab-groups-sep' });
      items.push({ kind: 'label', id: 'collab-groups-label', text: t('team.addToGroup') });
      visibleGroups.forEach(group => {
        const inGroup = isCollaboratorInGroup(name, group.id);
        items.push({
          kind: 'action',
          id: `collab-group-${group.id}`,
          label: group.name,
          tooltip: t('team.addToGroup'),
          checked: inGroup,
          onSelect: () => {
            if (!inGroup) addCollaboratorToGroup(name, group.id);
            renderTeamPanel();
          },
        });
      });
    }

    if (activeTeamGroupTab !== '__all__' && isCollaboratorInGroup(name, activeTeamGroupTab)) {
      items.push({
        kind: 'action',
        id: 'collab-remove-current-group',
        label: t('team.removeFromCurrentGroup'),
        tooltip: t('team.removeFromCurrentGroup'),
        onSelect: () => {
          removeCollaboratorFromGroup(name, activeTeamGroupTab);
          renderTeamPanel();
        },
      });
    }

    overlaysBridge.openContextMenu({
      anchorX: e.clientX ?? e.pageX ?? 0,
      anchorY: e.clientY ?? e.pageY ?? 0,
      items,
    });
  } catch (err) {
    console.warn('Collaborator context menu failed', err);
  }
}

// Re-index all notes when mounting a folder, using cached results where possible
async function indexCollaborativeData({ maxAgeDays = null }: { maxAgeDays?: number | null } = {}) {
  const currentPaths = new Set(manifest.map(n => n.path));
  
  // Clean cache of deleted files
  for (const path in collaborativeDataCache) {
    if (!currentPaths.has(path)) {
      delete collaborativeDataCache[path];
    }
  }

  const cutoffMs = maxAgeDays && Number(maxAgeDays) > 0
    ? Date.now() - Number(maxAgeDays) * 24 * 60 * 60 * 1000
    : null;
  
  // Filter entries that actually need indexing
  const entriesToProcess = manifest.filter(entry => {
    if (!entry.path) return false;
    if (cutoffMs !== null) {
      const tsVal = entry.updatedAt || entry.modified || entry.date || entry.created;
      const ms = tsVal ? (typeof tsVal === 'number' ? tsVal : Date.parse(String(tsVal))) : NaN;
      if (!Number.isNaN(ms) && ms < cutoffMs) return false;
    }
    const cached = collaborativeDataCache[entry.path];
    if (cached && cached.modified === entry.modified) {
      return false;
    }
    return true;
  });

  // Concurrent batches of 50
  const batchSize = 50;
  for (let i = 0; i < entriesToProcess.length; i += batchSize) {
    const batch = entriesToProcess.slice(i, i + batchSize);
    await Promise.all(batch.map(async (entry) => {
      try {
        if (await StorageAPI.hasNoteContent?.(entry.path)) {
          const html = await StorageAPI.readNoteContent(entry.path);
          const parsed = parseNoteContentForCollab(html, entry.path);
          collaborativeDataCache[entry.path] = {
            modified: entry.modified || '',
            ...parsed
          };
        }
      } catch (e) {
        if ((e as { name?: string } | null)?.name !== 'NotFoundError') {
          console.warn('Could not index collaborative data for', entry.path, e);
        }
      }
    }));
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  
  rebuildCollaborativeAggregates();
}

// Re-index a single note when saved/modified
async function updateNoteInCollabIndex(notePath: string) {
  try {
    const entry = getNoteByPath(notePath);
    if (!entry) return;
    
    if (await StorageAPI.hasNoteContent?.(notePath)) {
      const html = await StorageAPI.readNoteContent(notePath);
      const parsed = parseNoteContentForCollab(html, notePath);
      collaborativeDataCache[notePath] = {
        modified: entry.modified || new Date().toISOString(),
        ...parsed
      };
      
      rebuildCollaborativeAggregates();
      
      if (activeTab === 'team') {
        renderTeamPanel();
      }
    }
  } catch (e) {
    console.warn('Failed to update note in collab index', notePath, e);
  }
}

// Parse helper to extract @mentions, !decisions and To-do -> @delegations
function normalizeDecisionText(rawText: string): string {
  if (!rawText) return '';
  let text = String(rawText);

  text = text.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  text = text.replace(/\((?:reference|r[ée]f[ée]rence|supersedes|remplace)\s*:\s*"[^"]*"\)\s*$/i, '');

  text = text
    .replace(/^[\s*\-\+\d\.)\]]+/, '')
    .replace(/^"+|"+$/g, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

function isMeaningfulDecisionText(text: string): boolean {
  if (!text) return false;
  if (text.length < 4) return false;
  if (!/[A-Za-zÀ-ÿ0-9]/.test(text)) return false;
  const punctuationNoise = text.replace(/[A-Za-zÀ-ÿ0-9\s]/g, '');
  if (punctuationNoise.length > 0 && punctuationNoise.length >= text.length * 0.6) return false;
  return true;
}

function isValidMentionPrefix(line: string, atIndex: number): boolean {
  if (atIndex <= 0) return true;
  const prev = line[atIndex - 1] || '';
  return /\s|[\(\[\{<>'"`]/.test(prev) || prev === '>';
}

function parseMentionAt(line: string, atIndex: number): { collaborator: string; start: number; end: number } | null {
  if (!line || atIndex < 0 || atIndex >= line.length || line[atIndex] !== '@') return null;
  if (!isValidMentionPrefix(line, atIndex)) return null;

  const tail = line.slice(atIndex + 1);
  if (tail.startsWith('"')) {
    const closeIdx = tail.indexOf('"', 1);
    if (closeIdx <= 1) return null;
    const quoted = tail.slice(1, closeIdx).trim();
    if (!quoted) return null;
    const nextChar = tail[closeIdx + 1] || '';
    if (nextChar && !/[\s,;:!?\)\]\}]/.test(nextChar)) return null;
    return {
      collaborator: quoted,
      start: atIndex,
      end: atIndex + 1 + closeIdx + 1
    };
  }

  const basic = tail.match(/^([a-zA-ZÀ-ÿ0-9_-]+)/);
  if (!basic) return null;
  const nextChar = tail[basic[1].length] || '';
  if (nextChar && !/[\s,;:!?\)\]\}]/.test(nextChar)) return null;
  if (nextChar === '.' && /[a-zA-Z0-9]/.test(tail[basic[1].length + 1] || '')) return null;
  return {
    collaborator: basic[1],
    start: atIndex,
    end: atIndex + 1 + basic[1].length
  };
}

function extractCollaboratorsFromEditorMarkdown(markdown: string): string[] {
  const text = String(markdown || '');
  const names: string[] = [];
  let scanIdx = 0;
  while (scanIdx < text.length) {
    const atIdx = text.indexOf('@', scanIdx);
    if (atIdx === -1) break;
    const mention = parseMentionAt(text, atIdx);
    if (!mention) {
      scanIdx = atIdx + 1;
      continue;
    }
    scanIdx = mention.end;
    names.push(mention.collaborator);
  }
  return Array.from(new Set(names.map(normalizeCollaboratorKey).filter(Boolean))).map(getCollaboratorDisplayName);
}

cbWin().registerCollaboratorsFromNoteHTML = function(_html: string) {
  return false;
};

// Legacy alias (kept for any remaining callers)
cbWin().registerCollaboratorsFromEditedMarkdown = function(_markdown: string) {
  return false;
};

function parseNoteContentForCollab(html: string, _path?: string) {
  const parsed = parseNoteHTML(html);
  const doc = new DOMParser().parseFromString(`<div>${parsed.mainHTML || ''}</div>`, 'text/html');

  const decisions: CollabDecisionRecord[] = [];
  const mentions: CollabMentionEntry[] = [];
  const delegations: CollabDelegationEntry[] = [];

  // 1. Decisions
  doc.querySelectorAll('.note-decision-wrapper').forEach(el => {
    const status = (el.getAttribute('data-decision-status') || 'active').trim().toLowerCase();
    const textEl = el.querySelector('.note-decision-text');
    const rawText = (textEl ? textEl.textContent : (el.getAttribute('data-decision-text') || el.textContent || '') || '').trim();
    const text = normalizeDecisionText(rawText);
    if (isMeaningfulDecisionText(text)) {
      decisions.push({ text, status, isLinked: false });
    }
  });

  // 2. Delegations
  doc.querySelectorAll('.pill-delegation').forEach(el => {
    const colId = el.getAttribute('data-colleague-id') || '';
    let col = '';
    if (colId && typeof getColleagueLabelById === 'function') {
      col = getColleagueLabelById(colId);
    }
    if (!col) {
      const rawCol = el.getAttribute('data-owner') || el.getAttribute('data-colleague-label') || (el.textContent || '').replace(/^⏳\s*Delegated to\s*/i, '').trim();
      const cleanCol = String(rawCol || '').replace(/^@/, '').trim();
      if (cleanCol && typeof resolveColleagueId === 'function') {
        const resolvedId = resolveColleagueId(cleanCol, { allowCreate: false, allowMe: false });
        if (resolvedId && typeof getColleagueLabelById === 'function') {
          col = getColleagueLabelById(resolvedId);
        }
      }
      if (!col) col = cleanCol;
    }
    if (!col) return;
    const parentText = (el.parentElement?.textContent || '').replace(el.textContent || '', '').trim();
    const isDone = el.closest('.note-todo-done') != null;
    const isWip = el.closest('[data-todo-status="WIP"]') != null;
    const status = isDone ? 'Done' : (isWip ? 'WIP' : 'Pending');
    delegations.push({ collaborator: col, colleagueId: colId, text: parentText || (typeof t === 'function' ? t('team.taskFallback') : 'Task'), status });
  });

  // 3. Mentions (excluding already-captured delegations)
  const delegationEls = new Set(doc.querySelectorAll('.pill-delegation'));
  doc.querySelectorAll('.pill-mention').forEach(el => {
    if (delegationEls.has(el)) return;
    const colId = el.getAttribute('data-colleague-id') || '';
    let col = '';
    if (colId && typeof getColleagueLabelById === 'function') {
      col = getColleagueLabelById(colId);
    }
    if (!col) {
      const rawCol = el.getAttribute('data-colleague-label') || (el.textContent || '').replace(/^@/, '').trim();
      const cleanCol = String(rawCol || '').replace(/^@/, '').trim();
      if (cleanCol && typeof resolveColleagueId === 'function') {
        const resolvedId = resolveColleagueId(cleanCol, { allowCreate: false, allowMe: false });
        if (resolvedId && typeof getColleagueLabelById === 'function') {
          col = getColleagueLabelById(resolvedId);
        }
      }
      if (!col) col = cleanCol;
    }
    if (!col) return;
    const text = (el.parentElement?.textContent || '').replace(el.textContent || '', '').trim();
    if (text) mentions.push({ collaborator: col, colleagueId: colId, text });
  });

  return { decisions, mentions, delegations };
}

// Rebuild aggregates after changes
function rebuildCollaborativeAggregates() {
  collaboratorsMap = {};
  const knownNames = new Map<string, string>();
  const discoveredCollaborators = new Set<string>();

  const trackDiscoveredCollaborator = (name: string) => {
    const key = normalizeCollaboratorKey(name);
    if (!key || isUserCollaborator(key)) return;
    discoveredCollaborators.add(key);
  };

  const metadataDecisionCoverage = (typeof hasMetadataDecisionCoverage === 'function')
    ? hasMetadataDecisionCoverage()
    : false;
  const decisions = (metadataDecisionCoverage && typeof getAllMetadataDecisionEntries === 'function')
    ? getAllMetadataDecisionEntries()
    : [];
  
  // Helper to get or create collaborator
  const getCol = (name: string) => {
    const cleanName = getCollaboratorDisplayName(name);
    if (!collaboratorsMap[cleanName]) {
      collaboratorsMap[cleanName] = { agenda: [], delegations: [] };
    }
    return collaboratorsMap[cleanName];
  };

  for (const [path, entry] of Object.entries(collaborativeDataCache)) {
    const note = getNoteByPath(path);
    if (!note) continue;
    
    const noteId = note.id || '';
    const noteTitle = note.title || (path.split('/').pop() || path).replace('.html', '');
    const noteDate = note.date || '';
    
    // Process Decisions (fallback path when metadata decisions are not ready yet)
    if (!metadataDecisionCoverage) {
      for (const d of entry.decisions || []) {
        decisions.push({
          text: d.text,
          status: d.status || 'active',
          isLinked: !!d.isLinked,
          noteId,
          noteTitle,
          notePath: path,
          date: noteDate,
          major_topic_tags: [...(note.major_topic_tags || [])],
          topic_tags: [...(note.topic_tags || [])]
        });
      }
    }
    
    // Process Mentions (Agenda items)
    for (const m of entry.mentions || []) {
      if (!m.collaborator || isUserCollaborator(m.collaborator)) continue;
      const col = getCol(m.collaborator);
      col.agenda.push({
        text: m.text,
        noteId,
        noteTitle,
        notePath: path
      });
    }
    
    // Process Delegations
    for (const d of entry.delegations || []) {
      if (!d.collaborator || isUserCollaborator(d.collaborator)) continue;
      const col = getCol(d.collaborator);
      
      const dTextClean = (d.text || '').trim().toLowerCase();
      const matchedTodo = (typeof todosManifest !== 'undefined') ? todosManifest.find(t => 
        (t.title || '').trim().toLowerCase() === dTextClean &&
        isSameCollaborator(t.owner || '', d.collaborator || '')
      ) : null;

      col.delegations.push({
        text: d.text,
        status: d.status,
        noteId,
        noteTitle,
        notePath: path,
        todoId: matchedTodo ? matchedTodo.id : ''
      });
    }
  }

  decisionsList = decisions;

  // Process global todosManifest for delegations
  if (typeof todosManifest !== 'undefined') {
    for (const todo of todosManifest) {
      if (!todo.owner) continue;
      const ownerClean = todo.owner.trim();
      if (isUserCollaborator(ownerClean)) continue;
      trackDiscoveredCollaborator(ownerClean);
      
      const col = getCol(ownerClean);
      const status = (todo.priority === 'Done') ? 'Done' : (isTodoWip(todo) ? 'WIP' : 'Pending');
      
      const existing = col.delegations.find(d => (d.text || '').trim().toLowerCase() === (todo.title || '').trim().toLowerCase());
      if (existing) {
        if (!existing.todoId) existing.todoId = todo.id;
      } else {
        const linkedNote = todo.noteId ? getNoteById(todo.noteId) : null;
        col.delegations.push({
          text: todo.title || t('team.taskFallback'),
          status: status,
          noteId: todo.noteId || '',
          noteTitle: linkedNote ? (linkedNote.title || todo.noteId || '') : (todo.noteId ? todo.noteId : t('team.boardTaskLabel')),
          notePath: linkedNote ? linkedNote.path : '',
          todoId: todo.id
        });
      }
    }
  }

  if (Array.isArray(plannerEvents)) {
    plannerEvents.forEach(event => {
      extractPlannerCollaborators(event, knownNames).forEach(trackDiscoveredCollaborator);
    });
  }

  ensureCollaboratorRegistryBootstrapped();
}

// ─── Team Tab UI Renderers ──────────────────────────────────────────────────

/**
 * Evaluates whether a given note meets the selection of tags (mapped tags & rules) for a workstream.
 * @param {Object} note - The note object or metadata snippet containing tags & title.
 * @param {string} [topicName] - Target workstream topic name. Defaults to selectedRegistryProject.
 * @returns {boolean} True if the note matches the selection of tags for the workstream.
 */
function doesNoteMatchWorkstreamTags(note: CollabNoteRecord | Record<string, unknown> | null | undefined, topicName?: string): boolean {
  if (!note || typeof note !== 'object') return false;

  const targetTopic = topicName || (typeof selectedRegistryProject !== 'undefined' ? selectedRegistryProject : '');

  // If viewing all projects or no specific workstream context exists, default to true
  if (!targetTopic || (typeof REGISTRY_ALL_PROJECTS_KEY !== 'undefined' && targetTopic === REGISTRY_ALL_PROJECTS_KEY)) {
    return true;
  }

  const clean = (s: unknown) => String(s || '').trim().toLowerCase();
  const cleanTopicName = clean(targetTopic);

  const noteRec = note as CollabNoteRecord;
  const noteMajors = (Array.isArray(noteRec.major_topic_tags) ? noteRec.major_topic_tags : []).map(clean).filter(Boolean);
  const noteGroups = (Array.isArray(noteRec.group_tags) ? noteRec.group_tags : []).map(clean).filter(Boolean);
  const noteTopics = (Array.isArray(noteRec.topic_tags) ? noteRec.topic_tags : []).map(clean).filter(Boolean);
  const noteTitle = clean(noteRec.title);

  let memory: TopicMemoryRecord | null = null;
  if (typeof getMajorTopicMemorySync === 'function') {
    memory = getMajorTopicMemorySync(targetTopic);
  }

  const mapped = memory?.mappedTags || {
    major_topic_tags: [targetTopic],
    group_tags: [] as string[],
    topic_tags: [] as string[],
    tagGroups: [] as WorkstreamTagRuleValue[]
  };

  const assignedMajors = Array.from(new Set([cleanTopicName, ...(mapped.major_topic_tags || []).map(clean)])).filter(Boolean);
  const assignedGroups = (mapped.group_tags || []).map(clean).filter(Boolean);
  const assignedTopics = (mapped.topic_tags || []).map(clean).filter(Boolean);
  const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];

  // 1. Check tagGroups rule matches
  if (typeof matchTagsToWorkstreamSelectionGroups === 'function') {
    const matchRes = matchTagsToWorkstreamSelectionGroups({ group_tags: noteGroups, major_topic_tags: noteMajors, topic_tags: noteTopics }, tagGroups);
    if (matchRes.matched) return true;
  } else if (tagGroups.length > 0) {
    const hasTagGroupMatch = tagGroups.some(tg => {
      if (!tg) return false;
      const g = clean(tg.group);
      const m = clean(tg.major);
      const t = clean(tg.topic);
      if (!g && !m && !t) return false;
      const matchG = !g || g === '*' || noteGroups.includes(g);
      const matchM = !m || m === '*' || noteMajors.includes(m);
      const matchT = !t || t === '*' || noteTopics.includes(t);
      return matchG && matchM && matchT;
    });
    if (hasTagGroupMatch) return true;
  }

  // 2. Check direct tag overlaps
  if (noteMajors.some(m => assignedMajors.includes(m))) return true;
  if (noteGroups.some(g => assignedGroups.includes(g))) return true;
  if (noteTopics.some(t => assignedTopics.includes(t))) return true;

  // 3. Check note title match
  if (cleanTopicName && noteTitle.includes(cleanTopicName)) return true;

  return false;
}
cbWin().doesNoteMatchWorkstreamTags = doesNoteMatchWorkstreamTags;

/**
 * Formats a tag selection rule/group into a concise human-readable string.
 * @param {Object} rule - { group, major, topic }
 * @returns {string} e.g. "Calls / Leo", "Calls", or "All matching"
 */
function formatTagGroupSummary(rule: WorkstreamTagRuleValue | null | undefined): string {
  if (!rule || typeof rule !== 'object') return '';
  const parts: string[] = [];
  if (rule.group && rule.group !== '*') parts.push(String(rule.group).trim());
  if (rule.major && rule.major !== '*') parts.push(String(rule.major).trim());
  if (rule.topic && rule.topic !== '*') parts.push(String(rule.topic).trim());
  if (parts.length === 0) {
    return (typeof t === 'function' && t('workstream.allMatching')) || 'All matching';
  }
  return parts.join(' / ');
}
cbWin().formatTagGroupSummary = formatTagGroupSummary;

/**
 * Detects relationships (part_of, contains, matches) between a tag group rule and other workstreams.
 * @param {Object} rule - { group, major, topic }
 * @param {string} [currentWorkstreamName] - Current workstream name to avoid comparing against self.
 * @returns {Array<{ type: string, workstream: string, otherRule: Object, summary: string }>}
 */
function detectTagGroupHierarchy(rule: WorkstreamTagRuleValue | null | undefined, currentWorkstreamName = '') {
  if (!rule || typeof rule !== 'object') return [];
  const clean = (s: unknown) => String(s || '').trim().toLowerCase();
  const curG = clean(rule.group);
  const curM = clean(rule.major);
  const curT = clean(rule.topic);

  // If rule is unconfigured/empty, do not compute hierarchy
  if (!curG && !curM && !curT) return [];

  const curTopicName = clean(currentWorkstreamName);

  // Gather list of workstream topics from cache, index, or catalog
  const topicsList: Array<TopicMemoryIndexEntry | TopicMemoryRecord> = [];
  if (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache && Array.isArray(_topicMemoriesIndexCache.topics)) {
    _topicMemoriesIndexCache.topics.forEach(t => topicsList.push(t));
  } else if (typeof _topicMemoryFileCache !== 'undefined' && _topicMemoryFileCache instanceof Map) {
    _topicMemoryFileCache.forEach(v => topicsList.push(v));
  }

  const results: Array<{ type: string; workstream: string; otherRule: WorkstreamTagRuleValue; summary: string }> = [];
  const seenWorkstreams = new Set<string>();

  for (const topicMeta of topicsList) {
    if (!topicMeta) continue;
    const wsName = topicMeta.topicName || topicMeta.key;
    if (!wsName || clean(wsName) === curTopicName) continue;
    if (seenWorkstreams.has(clean(wsName))) continue;

    let mem: TopicMemoryRecord | null = null;
    if (typeof getMajorTopicMemorySync === 'function') {
      mem = getMajorTopicMemorySync(wsName);
    }
    const mapped = mem?.mappedTags || topicMeta.mappedTags || { major_topic_tags: [], group_tags: [], topic_tags: [], tagGroups: [] };
    let otherGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];
    if (otherGroups.length === 0) {
      const g = (mapped.group_tags || [])[0] || '';
      const m = (mapped.major_topic_tags || [])[0] || '';
      const t = (mapped.topic_tags || [])[0] || '';
      if (g || m || t) {
        otherGroups = [{ group: g, major: m, topic: t }];
      }
    }

    for (const otherG of otherGroups) {
      if (!otherG) continue;
      const othG = clean(otherG.group);
      const othM = clean(otherG.major);
      const othT = clean(otherG.topic);

      const matchesField = (valSpecific: string, valBroad: string) => {
        if (!valBroad || valBroad === '*') return true;
        return valSpecific === valBroad;
      };

      // Exact match
      const isExact = (curG === othG) && (curM === othM) && (curT === othT);
      if (isExact) {
        seenWorkstreams.add(clean(wsName));
        results.push({
          type: 'matches',
          workstream: wsName,
          otherRule: otherG,
          summary: `${wsName}: ${formatTagGroupSummary(otherG)}`
        });
        break;
      }

      // Current rule is a subset of other (current is MORE SPECIFIC than other)
      const currentSatisfiesOther = matchesField(curG, othG) && matchesField(curM, othM) && matchesField(curT, othT);
      const isCurrentStrictSubset = currentSatisfiesOther && (
        (!othG && curG) || (!othM && curM) || (!othT && curT) ||
        (othG === '*' && curG !== '*') || (othM === '*' && curM !== '*') || (othT === '*' && curT !== '*')
      );

      if (isCurrentStrictSubset) {
        seenWorkstreams.add(clean(wsName));
        results.push({
          type: 'part_of',
          workstream: wsName,
          otherRule: otherG,
          summary: `${wsName}: ${formatTagGroupSummary(otherG)}`
        });
        break;
      }

      // Other rule is a subset of current (current is BROADER than other)
      const otherSatisfiesCurrent = matchesField(othG, curG) && matchesField(othM, curM) && matchesField(othT, curT);
      const isOtherStrictSubset = otherSatisfiesCurrent && (
        (!curG && othG) || (!curM && othM) || (!curT && othT) ||
        (curG === '*' && othG !== '*') || (curM === '*' && othM !== '*') || (curT === '*' && othT !== '*')
      );

      if (isOtherStrictSubset) {
        seenWorkstreams.add(clean(wsName));
        results.push({
          type: 'contains',
          workstream: wsName,
          otherRule: otherG,
          summary: `${wsName}: ${formatTagGroupSummary(otherG)}`
        });
        break;
      }
    }
  }

  return results;
}
cbWin().detectTagGroupHierarchy = detectTagGroupHierarchy;

function renderTeamPanel() {
  refreshDecisionListFromMetadataIfAvailable();
  if (isTodoDataStillHydrating()) scheduleTeamTodosLoadingRefresh();

  const panel = getTeamPanelElement();
  if (!panel) return;

  if (collabStoreBridge && typeof collabStoreBridge.syncView === 'function') {
    const container = collabStoreBridge.syncView(activeCollabView);
    if (container) {
      if (activeCollabView === 'org') {
        renderOrgView(container);
      } else if (activeCollabView === 'me') {
        renderMeView(container);
      } else {
        renderRegisterView(container);
      }
    }
  }
}
cbWin().renderTeamPanel = renderTeamPanel;

let orgZoomLevel = 1.0;
try {
  const savedZoom = localStorage.getItem('secretaryOrgZoomLevel');
  if (savedZoom) orgZoomLevel = parseFloat(savedZoom);
} catch(e) {}

let orgScrollLeft = 0;
let orgScrollTop = 0;
let orgHasStoredScrollPosition = false;
let isRestoringScroll = false;
try {
  const savedLeft = localStorage.getItem('secretaryOrgScrollLeft');
  const savedTop = localStorage.getItem('secretaryOrgScrollTop');
  if (savedLeft !== null && savedTop !== null) {
    orgScrollLeft = parseFloat(savedLeft);
    orgScrollTop = parseFloat(savedTop);
    orgHasStoredScrollPosition = true;
  }
} catch(e) {}

function saveOrgState() {
  try {
    localStorage.setItem('secretaryOrgZoomLevel', String(orgZoomLevel));
    localStorage.setItem('secretaryOrgScrollLeft', String(orgScrollLeft));
    localStorage.setItem('secretaryOrgScrollTop', String(orgScrollTop));
  } catch(e) {}
}

let orgSearchQuery = '';
let orgCollapsedNodes = new Set<string>();

function _buildOrgNodeCardData(nodeId: string): CollabOrgNodeCardData {
  const isMe = nodeId === 'me';
  const isVirtualManager = typeof nodeId === 'string' && nodeId.startsWith('virtual-manager-');
  if (isVirtualManager) {
    const teamId = nodeId.substring('virtual-manager-'.length);
    const team = colleaguesDb.teams.find(t => t.id === teamId);
    const teamName = getTeamDisplayName(team);
    return {
      id: nodeId,
      isMe: false,
      isVirtualManager: true,
      virtualTeamId: teamId,
      virtualTeamName: teamName,
      label: teamName,
      avatarBg: 'var(--card-border)',
      avatarText: 'var(--text-muted)',
      tags: [],
      badgeKind: null,
      displayTeamName: '',
    };
  }

  const rec = colleaguesById.get(nodeId);
  const label = isMe ? colleaguesDb.me.label : (rec ? rec.label : nodeId);
  const color = colorForGroup(label);
  const teamId = isMe ? colleaguesDb.me.teamId : (rec ? rec.teamId : '');
  const team = colleaguesDb.teams.find(t => t.id === teamId);
  const displayTeamName = getTeamDisplayName(team);
  const tags = typeof getCollaboratorLabels === 'function' ? getCollaboratorLabels(label) : [];

  const managerChain = getColleagueManagerChain('me');
  const chainIndex = managerChain.indexOf(nodeId);
  const manages = colleaguesDb.teams.filter(t => t.managerId === nodeId);
  const isTopBoss = manages.length > 0 && getColleagueManagerId(nodeId) === '';

  let badgeKind: CollabOrgBadgeKind = null;
  let directorLevel: number | undefined;
  if (isTopBoss) {
    badgeKind = 'topBoss';
  } else if (chainIndex === 0) {
    badgeKind = 'manager';
  } else if (chainIndex > 0) {
    badgeKind = 'director';
    directorLevel = chainIndex + 1;
  } else if (manages.length > 0) {
    badgeKind = 'otherManager';
  }

  return {
    id: nodeId,
    isMe,
    isVirtualManager: false,
    label,
    avatarBg: color.bg,
    avatarText: color.text,
    tags,
    badgeKind,
    directorLevel,
    displayTeamName,
    secondManagerLabel: getColleagueLabelById(getColleagueSecondManagerId(nodeId)),
  };
}

function _buildOrgTreeNodeData(nodeId: string, visited = new Set<string>(), globalRendered: Set<string> | null = null): CollabOrgTreeNode | null {
  if (!nodeId || visited.has(nodeId)) return null;
  if (globalRendered && globalRendered.has(nodeId)) return null;
  visited.add(nodeId);
  if (globalRendered) globalRendered.add(nodeId);

  const isMe = nodeId === 'me';
  const isVirtualManager = typeof nodeId === 'string' && nodeId.startsWith('virtual-manager-');
  const rec = colleaguesById.get(nodeId);
  if (!rec && !isMe && !isVirtualManager) return null;

  const managedTeamRaw = getTeamManagedBy(nodeId);
  const managedTeam = managedTeamRaw
    ? {
        id: managedTeamRaw.id,
        displayName: getTeamDisplayName(managedTeamRaw),
        leaderLabel: isMe ? (colleaguesDb.me.label || (t('team.meTab') || 'Me')) : (rec ? rec.label : ''),
      }
    : null;

  const directs = getColleagueDirects(nodeId);
  const isCollapsed = orgCollapsedNodes.has(nodeId);
  const children: CollabOrgTreeNode[] = [];

  if (!isCollapsed && directs.length > 0) {
    directs.forEach(child => {
      if (visited.has(child.id) || (globalRendered && globalRendered.has(child.id))) return;
      const childTree = _buildOrgTreeNodeData(child.id, visited, globalRendered);
      if (childTree) children.push(childTree);
    });
  }

  return {
    nodeId,
    card: _buildOrgNodeCardData(nodeId),
    managedTeam,
    hasDirects: directs.length > 0,
    isCollapsed,
    children,
  };
}

function _buildOrgViewState(container: HTMLElement): CollabOrgViewState {
  const cleanMeName = (colleaguesDb && colleaguesDb.me) ? (colleaguesDb.me.label || (t('team.meTab') || 'Me')) : (t('team.meTab') || 'Me');
  const globalRenderedIds = new Set<string>();
  const mainRootId = getUltimateManagerId('me');

  const allRoots = new Set<string>();
  if (mainRootId) allRoots.add(mainRootId);

  colleaguesDb.teams.forEach(t => {
    if (t.id === 'team-other-bucket') return;
    const managerId = t.managerId || ('virtual-manager-' + t.id);
    const rootId = getUltimateManagerId(managerId);
    if (rootId) {
      allRoots.add(rootId);
    }
  });

  const rootList = Array.from(allRoots);
  rootList.sort((a, b) => {
    if (a === mainRootId) return -1;
    if (b === mainRootId) return 1;
    const aDirects = getColleagueDirects(a).length;
    const bDirects = getColleagueDirects(b).length;
    return bDirects - aDirects;
  });

  const roots: CollabOrgTreeNode[] = [];
  rootList.forEach(rootId => {
    if (globalRenderedIds.has(rootId)) return;
    const treeNode = _buildOrgTreeNodeData(rootId, new Set<string>(), globalRenderedIds);
    if (treeNode) roots.push(treeNode);
  });

  const unassignedColleagues = colleaguesDb.colleagues.filter(c => c.teamId === 'team-other-bucket' || !c.teamId);
  const unassigned = unassignedColleagues.length > 0
    ? {
        count: unassignedColleagues.length,
        isCollapsed: orgCollapsedNodes.has('__unassigned__'),
        colleagues: unassignedColleagues.map(c => _buildOrgNodeCardData(c.id)),
      }
    : null;

  return {
    cleanMeName,
    searchQuery: orgSearchQuery,
    zoomLevel: orgZoomLevel,
    scrollLeft: orgScrollLeft,
    scrollTop: orgScrollTop,
    hasStoredScrollPosition: orgHasStoredScrollPosition,
    roots,
    unassigned,
    onSearchChange: (q) => {
      orgSearchQuery = q;
    },
    onZoomChange: (nextZoom) => {
      orgZoomLevel = nextZoom;
      saveOrgState();
    },
    onScrollChange: (left, top) => {
      orgScrollLeft = left;
      orgScrollTop = top;
      orgHasStoredScrollPosition = true;
      saveOrgState();
    },
    onAddColleague: async () => {
      const name = await showPromptDialog(t('team.enterColleagueName') || 'Enter the name of the new colleague:');
      if (!name) return;
      const cleanName = name.trim();
      if (!cleanName) return;

      const normName = cleanName.toLowerCase();
      if (colleaguesByNormLabel && colleaguesByNormLabel.has(normName)) {
        toast(t('team.colleagueAlreadyExists', { name: cleanName }) || `${cleanName} already exists`, true);
        return;
      }

      const id = resolveColleagueId(cleanName, { allowCreate: true });
      if (id) {
        toast(t('team.colleagueCreated', { name: cleanName }) || `Colleague ${cleanName} created!`);
        renderTeamPanel();
      }
    },
    onToggleCollapse: (nodeId) => {
      if (orgCollapsedNodes.has(nodeId)) orgCollapsedNodes.delete(nodeId);
      else orgCollapsedNodes.add(nodeId);
      if (nodeId === '__unassigned__') renderOrgView(container);
      else renderTeamPanel();
    },
    onOpenTeamSettings: (teamId) => {
      showTeamSettingsModal(teamId);
    },
    onOpenCollaborator: (modalName) => {
      showCollaboratorModal(modalName);
    },
    onContextMenu: (e, label) => {
      if (typeof onCollaboratorCardContextMenu === 'function') {
        onCollaboratorCardContextMenu(e, label);
      }
    },
  };
}

function renderOrgView(container: HTMLElement | null) {
  if (
    collabStoreBridge &&
    typeof collabStoreBridge.syncOrgView === 'function' &&
    container &&
    container.id === 'collab-team-layout-host'
  ) {
    collabStoreBridge.syncOrgView(_buildOrgViewState(container));
  }
}

function getTeamManagedBy(nodeId: string): CollabTeamRecord | null {
  if (!colleaguesDb) return null;
  if (typeof nodeId === 'string' && nodeId.startsWith('virtual-manager-')) {
    const teamId = nodeId.substring('virtual-manager-'.length);
    return colleaguesDb.teams.find(t => t.id === teamId) || null;
  }
  const managedTeam = colleaguesDb.teams.find(t => t.managerId === nodeId);
  if (managedTeam) return managedTeam;
  if (nodeId === 'me') {
    const myTeam = colleaguesDb.teams.find(t => t.id === 'team-my-team');
    if (myTeam && myTeam.managerId === 'me') return myTeam;
  }
  return null;
}

function _getTeamSettingsLeaderOptions(): TeamSettingsLeaderOption[] {
  const meTag = t('team.meTab') || 'Me';
  const options: TeamSettingsLeaderOption[] = [
    { value: '', label: t('team.notDefined') || 'Not set' },
    { value: 'me', label: `${colleaguesDb.me.label || meTag} (${meTag})` },
  ];
  colleaguesDb.colleagues.forEach(c => {
    options.push({ value: c.id, label: c.label });
  });
  return options;
}

async function _createColleagueQuickForTeam(): Promise<{ newId: string; leaderOptions: TeamSettingsLeaderOption[] } | null> {
  const name = await showPromptDialog(t('team.enterColleagueName') || 'Enter the name of the new colleague:');
  if (!name) return null;
  const cleanName = name.trim();
  if (!cleanName) return null;

  const normName = cleanName.toLowerCase();
  if (colleaguesByNormLabel && colleaguesByNormLabel.has(normName)) {
    toast(t('team.colleagueAlreadyExists', { name: cleanName }) || `${cleanName} already exists`, true);
    return null;
  }

  const id = resolveColleagueId(cleanName, { allowCreate: true });
  if (!id) return null;
  toast(t('team.colleagueCreated', { name: cleanName }) || `Colleague ${cleanName} created!`);
  return { newId: id, leaderOptions: _getTeamSettingsLeaderOptions() };
}

async function _saveTeamSettingsChanges(team: CollabTeamRecord, newName: string, newManagerId: string) {
  if (newName) {
    team.name = newName;
  }

  if (newManagerId !== team.managerId) {
    if (newManagerId) {
      colleaguesDb.teams.forEach(t => {
        if (t.id !== team.id && t.managerId === newManagerId) {
          t.managerId = '';
        }
      });
    }
    team.managerId = newManagerId;
  }

  await saveColleaguesDb();
  reindexColleaguesDb();
  renderTeamPanel();
}

function showTeamSettingsModal(teamId: string) {
  const team = colleaguesDb.teams.find(t => t.id === teamId);
  if (!team) return;

  const resolvedTeamName = getTeamDisplayName(team);

  const overlaysBridge = collabOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.openTeamSettingsModal === 'function') {
    overlaysBridge.openTeamSettingsModal({
      teamId,
      initialName: resolvedTeamName,
      initialManagerId: team.managerId || '',
      leaderOptions: _getTeamSettingsLeaderOptions(),
      onAddColleague: () => _createColleagueQuickForTeam(),
      onSave: (newName, newManagerId) => _saveTeamSettingsChanges(team, newName, newManagerId),
    });
  }
}

function _buildMeViewState(container: HTMLElement): CollabMeViewState {
  const cleanName = colleaguesDb.me.label || (t('team.meTab') || 'Me');
  const color = colorForGroup(cleanName);
  const currentTeamId = colleaguesDb.me.teamId || 'team-my-own-team';
  const currentTeam = colleaguesDb.teams.find(t => t.id === currentTeamId);
  const isManagerOfCurrentTeam = currentTeam ? currentTeam.managerId === 'me' : false;
  const collabTags = typeof getCollaboratorLabels === 'function' ? getCollaboratorLabels(cleanName) : [];

  const mgrId = getColleagueManagerId('me');
  let manager: CollabMePersonRef | null = null;
  if (mgrId && !mgrId.startsWith('virtual-manager-')) {
    const mgrLabel = mgrId === 'me' ? colleaguesDb.me.label : (colleaguesById.get(mgrId)?.label || mgrId);
    manager = {
      id: mgrId,
      label: mgrLabel,
      modalName: mgrId === 'me' ? 'me' : mgrLabel,
      isMe: mgrId === 'me',
    };
  }

  const peers = getColleaguePeers('me').map(p => ({
    id: p.id,
    label: p.label,
    modalName: p.id === 'me' ? 'me' : p.label,
    isMe: p.id === 'me',
  }));

  const directs = getColleagueDirects('me').map(d => ({
    id: d.id,
    label: d.label,
    modalName: d.id === 'me' ? 'me' : d.label,
    isMe: d.id === 'me',
  }));

  return {
    cleanName,
    avatarBg: color.bg,
    avatarText: color.text,
    currentTeamId,
    isOtherBucket: currentTeamId === 'team-other-bucket',
    isManagerOfCurrentTeam,
    tagsValue: collabTags.join(', '),
    manager,
    peers,
    directs,
    secondManager: buildSecondManagerState('me'),
    mountTeamCombobox: (mountEl: HTMLElement) => {
      const teamCombo = createTeamCombobox({
        currentTeamId,
        allowCreate: true,
        onCreateTeam: async () => {
          const teamName = await showPromptDialog(t('team.newTeamNamePrompt') || "Nom de la nouvelle équipe / New team name:");
          if (!teamName || !teamName.trim()) return;

          const newTeam = {
            id: 'team-' + Date.now(),
            name: teamName.trim(),
            managerId: ''
          };
          colleaguesDb.teams.push(newTeam);
          colleaguesDb.me.teamId = newTeam.id;

          await saveColleaguesDb();
          reindexColleaguesDb();
          if (typeof renderTeamPanel === 'function') renderTeamPanel();
          if (typeof renderBoard === 'function') renderBoard();
          renderMeView(container);
        },
        onSelect: async (newTeamId: string) => {
          colleaguesDb.me.teamId = newTeamId;
          if (newTeamId === 'team-other-bucket') {
            const team = colleaguesDb.teams.find(t => t.id === newTeamId);
            if (team && team.managerId === 'me') team.managerId = '';
          }
          await saveColleaguesDb();
          reindexColleaguesDb();
          if (typeof renderTeamPanel === 'function') renderTeamPanel();
          if (typeof renderBoard === 'function') renderBoard();
          renderMeView(container);
        }
      });
      mountEl.appendChild(teamCombo);
    },
    onToggleManager: async (checked: boolean) => {
      const activeTeamId = colleaguesDb.me.teamId;
      if (!activeTeamId || activeTeamId === 'team-other-bucket') return;

      const team = colleaguesDb.teams.find(t => t.id === activeTeamId);
      if (team) {
        if (checked) {
          team.managerId = 'me';
        } else if (team.managerId === 'me') {
          team.managerId = '';
        }
      }

      await saveColleaguesDb();
      reindexColleaguesDb();
      if (typeof renderTeamPanel === 'function') renderTeamPanel();
      if (typeof renderBoard === 'function') renderBoard();
    },
    onTagsChange: async (rawValue: string) => {
      const tags = String(rawValue || '').split(',').map(tag => tag.trim()).filter(Boolean);
      setCollaboratorLabels(cleanName, tags);
      if (typeof renderTeamPanel === 'function') renderTeamPanel();
      if (typeof renderBoard === 'function') renderBoard();
    },
    onOpenCollaborator: (modalName: string) => {
      showCollaboratorModal(modalName);
    },
  };
}

function renderMeView(container: HTMLElement | null) {
  if (
    collabStoreBridge &&
    typeof collabStoreBridge.syncMeView === 'function' &&
    container &&
    container.id === 'collab-team-layout-host'
  ) {
    collabStoreBridge.syncMeView(_buildMeViewState(container));
  }
}

let registrySearchQuery = '';
let registryStatusFilter = 'all'; // 'all' | 'active' | 'proposed' | 'superseded'
let registryViewMode = 'cards'; // 'cards' | 'compact' | 'timeline' | 'kanban' | 'analytics'
let registryAuthorityFilter = 'all'; // 'all' | 'manager'
let registryImpactFilter = 'all'; // 'all' | 'high' | 'med' | 'low'
let favoriteRegistryProjects = new Set<string>();
let _draggedWorkstreamTab: HTMLElement | null = null;
let workstreamCustomOrder: string[] = [];

function getWsIcon(name: string, size = 15, className = "") {
  const cls = className ? ` class="${className}"` : '';
  const s = size;
  switch (name) {
    case 'users':
      return `<svg${cls} width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
    case 'brain':
      return `<svg${cls} width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.04z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.04z"/></svg>`;
    case 'tag':
      return `<svg${cls} width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`;
    case 'globe':
      return `<svg${cls} width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`;
    case 'check':
      return `<svg${cls} width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
    default:
      return '';
  }
}
try {
  const savedOrder = localStorage.getItem('secretaryWorkstreamOrder');
  if (savedOrder) {
    const parsed = JSON.parse(savedOrder);
    if (Array.isArray(parsed)) workstreamCustomOrder = parsed;
  }
} catch (e) {}

function saveWorkstreamOrder(order: string[]) {
  workstreamCustomOrder = order;
  try {
    localStorage.setItem('secretaryWorkstreamOrder', JSON.stringify(order));
  } catch (e) {}
}


function openDecisionNoteOverlay(notePath: string) {
  cbWin()._collabReturnContext = { restore: true, collabView: 'registry' };
  if (typeof openNoteOverlay === 'function') openNoteOverlay(notePath);
}
cbWin().openDecisionNoteOverlay = openDecisionNoteOverlay;

function copyDecisionToClipboard(text: string) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      if (typeof toast === 'function') toast(t('team.decisionCopied') || 'Décision copiée dans le presse-papier !');
    }).catch(() => {});
  }
}
cbWin().copyDecisionToClipboard = copyDecisionToClipboard;

function copyDecisionHashLink(decId: string) {
  const url = `${window.location.origin}${window.location.pathname}#tab=decisions&dec=${encodeURIComponent(decId)}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => {
      if (typeof toast === 'function') toast(t('team.linkCopied') || 'Lien direct copié !');
    }).catch(() => {});
  }
}
cbWin().copyDecisionHashLink = copyDecisionHashLink;

function toggleFavoriteProject(major: string) {
  if (favoriteRegistryProjects.has(major)) favoriteRegistryProjects.delete(major);
  else favoriteRegistryProjects.add(major);
  _refreshTeamPanelRegisterView();
}
cbWin().toggleFavoriteProject = toggleFavoriteProject;

async function promoteProposedDecisionToActive(decId: string) {
  let dec = pendingDecisionsList.find(d => (d.id && d.id === decId) || d.text === decId);
  if (!dec) dec = decisionsList.find(d => (d.id && d.id === decId) || d.text === decId);

  if (dec) {
    const decisionText = dec.text || decId;
    const notePaths: string[] = [];
    for (const n of [...(dec.takenNotes || []), ...(dec.linkedNotes || [])]) {
      if (n && n.notePath && !notePaths.includes(n.notePath)) notePaths.push(n.notePath);
    }
    if (!notePaths.length && dec.notePath) notePaths.push(dec.notePath);

    if (notePaths.length && typeof updateDecisionStatusInFile === 'function') {
      for (const p of notePaths) {
        try {
          await updateDecisionStatusInFile(p, decisionText, 'active');
          const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(p) : null;
          if (meta && Array.isArray(meta.decisions) && typeof upsertMeta === 'function') {
            const updated = meta.decisions.map(d =>
              String(d.text || '').trim() === String(decisionText || '').trim()
                ? { ...d, status: 'active' }
                : d);
            upsertMeta({ ...meta, decisions: updated, decisionsReady: true, modified: new Date().toISOString() });
          }
        } catch (e) {
          console.error('Failed to update decision status in file:', p, e);
        }
      }
    }
  }

  const pendingIndex = pendingDecisionsList.findIndex(d => d.id === decId || d.text === decId);
  if (pendingIndex !== -1) {
    const item = pendingDecisionsList[pendingIndex];
    item.status = 'active';
    item.date = formatLocalDateValue(new Date());
    pendingDecisionsList = pendingDecisionsList.filter((_, idx) => idx !== pendingIndex);
    decisionsList = [item, ...decisionsList];
  } else {
    const item = decisionsList.find(d => d.id === decId || d.text === decId);
    if (item) {
      item.status = 'active';
      touchCollabData();
    }
  }
  if (typeof toast === 'function') toast(t('team.decisionValidated') || 'Décision validée et activée !');
  _refreshTeamPanelRegisterView();
}
cbWin().promoteProposedDecisionToActive = promoteProposedDecisionToActive;

function openNewProposedDecisionDialog(defaultMajor = '') {
  const newDec = {
    id: `prop-${Date.now()}`,
    text: '',
    status: 'proposed',
    isLinked: false,
    noteId: '',
    noteTitle: t('team.proposedDecisionNoteTitle') || 'Décision proposée',
    notePath: '',
    date: formatLocalDateValue(new Date()),
    major_topic_tags: [(defaultMajor || (typeof selectedRegistryProject !== 'undefined' && selectedRegistryProject !== REGISTRY_ALL_PROJECTS_KEY ? selectedRegistryProject : 'General')) || 'General'],
    topic_tags: [],
    authority: 'team',
    impact: 'high',
    rationale: '',
    isNew: true
  };

  openEditDecisionModal(newDec);
}
cbWin().openNewProposedDecisionDialog = openNewProposedDecisionDialog;

function openExportDecisionsModal() {
  openAppModal('modal-export-decisions');
}
cbWin().openExportDecisionsModal = openExportDecisionsModal;

function confirmExportDecisions() {
  const selectedFormat = getDecisionsExportFormat() || 'md';
  if (selectedFormat === 'json') exportDecisionsAsJSON();
  else if (selectedFormat === 'csv') exportDecisionsAsCSV();
  else exportDecisionsAsMarkdown();

  closeAppModal('modal-export-decisions');
  if (typeof toast === 'function') {
    toast(t('team.exportSuccessToast') || 'Fichier d\'exportation généré avec succès !');
  }
}
cbWin().confirmExportDecisions = confirmExportDecisions;

function exportDecisionsAsMarkdown() {
  refreshDecisionListFromMetadataIfAvailable();
  const allDecs = [...pendingDecisionsList, ...decisionsList];
  let md = `# ${t('team.decisionsRegistryExportTitle') || 'Decisions Registry'} — ${formatLocalDateValue(new Date())}\n\n`;
  
  allDecs.forEach((d, idx) => {
    const statusIcon = d.status === 'proposed' ? `${t('team.filterProposed') || 'Proposed'}` : d.status === 'superseded' ? `↩ ${t('team.filterSuperseded') || 'Superseded'}` : `✓ ${t('team.filterActive') || 'Active'}`;
    const auth = d.authority === 'manager' ? ' [Manager]' : '';
    const imp = d.impact === 'high' ? ' [High Impact]' : '';
    md += `### ${idx + 1}. ${d.text}\n`;
    md += `- **${t('team.status') || 'Status'}:** ${statusIcon}${auth}${imp}\n`;
    md += `- **${t('team.date') || 'Date'}:** ${d.date || 'N/A'}\n`;
    md += `- **${t('team.project') || 'Project'}:** ${(d.major_topic_tags || []).join(', ') || t('common.general') || 'General'}\n`;
    if (d.noteTitle) md += `- **${t('team.sourceNote') || 'Source'}:** ${d.noteTitle}\n`;
    md += `\n`;
  });

  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `decisions-export-${formatLocalDateValue(new Date())}.md`;
  a.click();
  URL.revokeObjectURL(url);
}
cbWin().exportDecisionsAsMarkdown = exportDecisionsAsMarkdown;

function exportDecisionsAsJSON() {
  refreshDecisionListFromMetadataIfAvailable();
  const allDecs = [...pendingDecisionsList, ...decisionsList];
  const jsonStr = JSON.stringify(allDecs, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `decisions-export-${formatLocalDateValue(new Date())}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
cbWin().exportDecisionsAsJSON = exportDecisionsAsJSON;

function exportDecisionsAsCSV() {
  refreshDecisionListFromMetadataIfAvailable();
  const allDecs = [...pendingDecisionsList, ...decisionsList];
  
  const headers = ['ID', t('team.date'), t('team.status'), t('team.authority'), t('decision.impactLabel'), t('team.project'), t('llm.decision'), 'Source']
    .map(h => `"${h.replace(/"/g, '""')}"`);
  const rows = allDecs.map(d => [
    `"${String(d.id || '').replace(/"/g, '""')}"`,
    `"${String(d.date || '').replace(/"/g, '""')}"`,
    `"${String(d.status || '').replace(/"/g, '""')}"`,
    `"${String(d.authority || '').replace(/"/g, '""')}"`,
    `"${String(d.impact || '').replace(/"/g, '""')}"`,
    `"${(Array.isArray(d.major_topic_tags) ? d.major_topic_tags.join('; ') : String(d.project || 'General')).replace(/"/g, '""')}"`,
    `"${String(d.text || '').replace(/"/g, '""')}"`,
    `"${String(d.noteTitle || '').replace(/"/g, '""')}"`
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `decisions-export-${formatLocalDateValue(new Date())}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
cbWin().exportDecisionsAsCSV = exportDecisionsAsCSV;

let editingDecisionRef: CollabDecisionRecord | null = null;
let editingDecisionElement: HTMLElement | null = null; // inline .note-decision-wrapper span when editing a note decision
let editingDecisionMode = 'registry'; // 'registry' | 'note'
let editingDecisionOriginalText = ''; // decision text at open time, used to match spans in note files
let editingDecisionAssocNotes: DecisionModalNoteEntry[] = []; // working list of associated notes
let editingDecisionRemovedNotes: DecisionModalNoteEntry[] = []; // notes removed during this modal session

// Note paths a (grouped) registry decision is recorded in, so edits can be written back to disk.
function _decisionNotePaths(dec: CollabDecisionRecord | null | undefined): string[] {
  const paths: string[] = [];
  const add = (p?: string | null) => { const v = String(p || '').trim(); if (v && !paths.includes(v)) paths.push(v); };
  if (dec) {
    for (const n of [...(dec.takenNotes || []), ...(dec.linkedNotes || [])]) add(n && n.notePath);
    add(dec.notePath);
  }
  return paths;
}

// Notes that contain the decision currently being edited (deduped by note path).
function _decisionModalAssocNoteEntries(): DecisionModalNoteEntry[] {
  const decText = editingDecisionRef?.text || '';
  if (!decText || typeof getAllMetadataDecisionEntries !== 'function') return [];
  const norm = decText.trim().toLowerCase();
  const byPath = new Map<string, DecisionModalNoteEntry>();
  for (const e of getAllMetadataDecisionEntries()) {
    if (String(e.text || '').trim().toLowerCase() !== norm) continue;
    if (e.notePath && !byPath.has(e.notePath)) {
      byPath.set(e.notePath, {
        notePath: e.notePath,
        noteTitle: e.noteTitle || '',
        date: e.date || '',
      });
    }
  }
  return Array.from(byPath.values());
}

function openEditDecisionModal(rawDec: unknown, options: { element?: HTMLElement | null; mode?: string } = {}) {
  const dec = rawDec as CollabDecisionRecord | null | undefined;
  if (!dec) return;
  editingDecisionRef = dec;
  editingDecisionElement = options.element || null;
  editingDecisionMode = options.mode || 'registry';
  editingDecisionOriginalText = dec.text || '';
  editingDecisionRemovedNotes = [];

  // Populate working list of associated notes
  const existingNotes = _decisionModalAssocNoteEntries();
  editingDecisionAssocNotes = [...existingNotes];

  // If in note mode and currentNote is open, ensure current note is in the list
  if (editingDecisionMode === 'note' && typeof currentNote !== 'undefined' && currentNote && currentNote.path) {
    if (!editingDecisionAssocNotes.some(n => n.notePath === currentNote?.path)) {
      editingDecisionAssocNotes.push({
        notePath: currentNote.path,
        noteTitle: currentNote.title || (currentNote.path.split('/').pop() || currentNote.path).replace('.html', ''),
        date: currentNote.date || '',
        isCurrentNote: true
      });
    }
  }

  const dialogsBridge = collabDialogsStoreBridge;
  if (!dialogsBridge) return;
  dialogsBridge.openDecisionEditModal({
    isNew: Boolean(dec.isNew),
    decisionId: dec.id || dec.text || '',
    text: dec.text || '',
    status: dec.status || 'proposed',
    authority: dec.authority || 'team',
    impact: dec.impact || 'high',
    rationale: dec.rationale || dec.context || '',
    // From the note editor overlay, the dialog goes above it (see WorkspaceModals).
    isAboveNoteEditor: editingDecisionMode === 'note',
    assocNotes: _decisionModalNoteLinks(),
    searchNotes: _searchDecisionModalNotes,
    onAddNote: _addDecisionModalNote,
    onRemoveNote: _removeDecisionModalNote,
    onOpenNote: _openDecisionModalNote,
  });

  // Major Topic: multi-tag autocomplete reusing the note editor's tag editor (filtering dropdown).
  const majorTags = (Array.isArray(dec.major_topic_tags) && dec.major_topic_tags.length)
    ? dec.major_topic_tags
    : (editingDecisionMode === 'note' ? [] : ['General']);
  if (typeof populateTagEditor === 'function') {
    populateTagEditor('ed-major-topic', majorTags, 'major');
  }

  openAppModal('modal-edit-decision');
}
cbWin().openEditDecisionModal = openEditDecisionModal;

function _decisionNoteTitle(note: CollabNoteRecord): string {
  return note.title || (note.path.split('/').pop() || note.path).replace('.html', '');
}

function _decisionModalNoteLinks() {
  return editingDecisionAssocNotes.map(n => ({
    notePath: n.notePath || '',
    noteTitle: n.noteTitle || '',
    date: n.date || '',
  }));
}

function _syncDecisionModalNotes() {
  collabDialogsStoreBridge?.updateDecisionEditModal({ assocNotes: _decisionModalNoteLinks() });
}

/** Notes that the decision dialog's search box offers: not linked yet, matching the query. */
function _searchDecisionModalNotes(rawQuery: string) {
  const query = String(rawQuery || '').trim().toLowerCase();
  const existingPaths = new Set(editingDecisionAssocNotes.map(n => n.notePath));
  const allNotes = Array.isArray(manifest) ? manifest : [];
  return allNotes.filter(m => {
    if (!m || !m.path || existingPaths.has(m.path)) return false;
    if (!query) return true;
    const titleMatch = (m.title || '').toLowerCase().includes(query);
    const pathMatch = (m.path || '').toLowerCase().includes(query);
    const dateMatch = (m.date || '').toLowerCase().includes(query);
    return titleMatch || pathMatch || dateMatch;
  }).slice(0, 15).map(m => ({ notePath: m.path, noteTitle: _decisionNoteTitle(m), date: m.date || '' }));
}

function _addDecisionModalNote(note: { notePath: string; noteTitle: string; date: string }) {
  if (!note || !note.notePath) return;
  editingDecisionAssocNotes.push({ ...note, isNewLink: true });
  // If it was in removed list, un-remove it
  editingDecisionRemovedNotes = editingDecisionRemovedNotes.filter(r => r.notePath !== note.notePath);
  _syncDecisionModalNotes();
}

function _removeDecisionModalNote(idx: number) {
  const removed = editingDecisionAssocNotes.splice(idx, 1)[0];
  if (removed && !removed.isNewLink) {
    editingDecisionRemovedNotes.push(removed);
  }
  _syncDecisionModalNotes();
}

function _openDecisionModalNote(notePath: string) {
  if (!notePath) return;
  if (typeof openDecisionNoteOverlay === 'function') openDecisionNoteOverlay(notePath);
  else if (typeof openNoteOverlay === 'function') openNoteOverlay(notePath);
}

async function saveDecisionFromModal() {
  if (!editingDecisionRef) {
    closeAppModal('modal-edit-decision');
    return;
  }

  const form = collabDialogsStoreBridge?.getDecisionEditModal();
  const majorTags = (typeof readTagEditor === 'function') ? readTagEditor('ed-major-topic') : [];

  const textVal = String(form?.text || '').trim();
  if (!textVal) {
    if (typeof toast === 'function') toast(t('team.decisionTitleRequired') || 'Veuillez saisir un intitulé de décision.');
    return;
  }

  const statusVal = form?.status || 'active';
  const authorityVal = form?.authority || 'team';
  const impactVal = form?.impact || 'high';
  const rationaleVal = String(form?.rationale || '').trim();

  // ── Note-backed decision opened from note editor: write attributes back to the inline span and persist via the editor. ──
  if (editingDecisionMode === 'note' && editingDecisionElement) {
    if (typeof cbWin().saveDecisionModalToNote === 'function') {
      cbWin().saveDecisionModalToNote?.(editingDecisionElement, {
        status: statusVal,
        text: textVal,
        authority: authorityVal,
        impact: impactVal,
        major_topic_tags: majorTags,
        rationale: rationaleVal
      });
    }
  }

  // ── Handle unlinking notes ──
  for (const r of editingDecisionRemovedNotes) {
    if (r.notePath && typeof cbWin().removeDecisionFromNoteFile === 'function') {
      await cbWin().removeDecisionFromNoteFile?.(r.notePath, editingDecisionOriginalText || textVal);
    }
  }

  // ── Handle newly linked notes ──
  for (const n of editingDecisionAssocNotes) {
    if (n.isNewLink && n.notePath) {
      try {
        const originalHTML = await StorageAPI.readNoteContent(n.notePath);
        const parsed = parseNoteHTML(originalHTML);
        const badgeHTML = `<strong class="pill-decision pill-decision-${escH(statusVal)}" contenteditable="false">!decision:${escH(statusVal)}</strong>`;
        const decisionHTML = `<span class="note-decision-wrapper note-decision-draft" data-decision-status="${escH(statusVal)}" data-decision-text="${escH(textVal)}" data-decision-authority="${escH(authorityVal)}" data-decision-impact="${escH(impactVal)}" data-decision-major="${escH(encodeTagListToStorage(majorTags))}" data-decision-context="${escH(rationaleVal)}" contenteditable="false">${badgeHTML} <span class="note-decision-text" contenteditable="true">${escH(textVal)}</span></span>`;
        
        // Into the list that ends the note, or else as a paragraph of its own
        const oldMainHTML = parsed.mainHTML || '';
        const listEnd = /<\/ul>\s*$/i;
        const newMainHTML = listEnd.test(oldMainHTML)
          ? oldMainHTML.replace(listEnd, () => `<li>${decisionHTML}</li></ul>`)
          : `${oldMainHTML}\n<p>${decisionHTML}</p>`;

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
        await StorageAPI.writeNoteContent(n.notePath, updatedHTML);
        
        const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(n.notePath) : null;
        if (meta && typeof extractDecisionsFromHTML === 'function' && typeof upsertMeta === 'function') {
          const decisions = extractDecisionsFromHTML(newMainHTML);
          upsertMeta({ ...meta, decisions, decisionsReady: true, modified: new Date().toISOString() });
        }
      } catch (err) {
        console.error('Failed to append decision to newly linked note:', n.notePath, err);
      }
    }
  }

  // ── Update existing note-backed decisions ──
  const notePaths = _decisionNotePaths(editingDecisionRef);
  for (const n of editingDecisionAssocNotes) {
    if (n.notePath && !n.isNewLink && !notePaths.includes(n.notePath)) notePaths.push(n.notePath);
  }

  if (notePaths.length && typeof cbWin().updateDecisionInFile === 'function') {
    for (const p of notePaths) {
      await cbWin().updateDecisionInFile?.(p, editingDecisionOriginalText, {
        status: statusVal,
        authority: authorityVal,
        impact: impactVal,
        major: majorTags,
        rationale: rationaleVal,
        newText: textVal
      });
    }
  }

  // Update in-memory reference
  const currentRef = editingDecisionRef;
  currentRef.text = textVal;
  currentRef.status = statusVal;
  currentRef.authority = authorityVal;
  currentRef.impact = impactVal;
  currentRef.major_topic_tags = majorTags;
  currentRef.rationale = rationaleVal;

  if (currentRef.isNew) {
    delete currentRef.isNew;
    pendingDecisionsList = [{ ...currentRef }, ...pendingDecisionsList];
  } else {
    const matchIndex = pendingDecisionsList.findIndex(d => d.id === currentRef.id || d.text === editingDecisionOriginalText);
    if (matchIndex !== -1) {
      pendingDecisionsList = pendingDecisionsList.map((d, idx) => idx === matchIndex ? { ...d, ...currentRef } : d);
    }
    const decIndex = decisionsList.findIndex(d => d.id === currentRef.id || d.text === editingDecisionOriginalText);
    if (decIndex !== -1) {
      decisionsList = decisionsList.map((d, idx) => idx === decIndex ? { ...d, ...currentRef } : d);
    }
    if (matchIndex === -1 && decIndex === -1) {
      pendingDecisionsList = [{ ...currentRef }, ...pendingDecisionsList];
    }
  }

  if (typeof toast === 'function') {
    toast(t('team.decisionSaved') || 'Décision enregistrée !');
  }

  editingDecisionRef = null;
  editingDecisionElement = null;
  editingDecisionMode = 'registry';

  closeAppModal('modal-edit-decision');

  _refreshTeamPanelRegisterView();
}
cbWin().saveDecisionFromModal = saveDecisionFromModal;

cbWin().deleteDecisionFromModal = async function() {
  if (!editingDecisionRef) return;
  const dec = editingDecisionRef;
  const decName = dec.text || t('team.thisDecision') || 'cette décision';
  const confirmMsg = t('team.confirmDeleteDecision', { name: decName }) || `Supprimer cette décision ?`;
  const ok = (typeof showConfirmDialog === 'function')
    ? await showConfirmDialog(confirmMsg, { isDanger: true, confirmLabel: t('common.delete') || 'Supprimer' })
    : confirm(confirmMsg);
  if (!ok) return;

  if (editingDecisionMode === 'note' && editingDecisionElement) {
    editingDecisionElement.remove();
    const editTa = getMainEditorElement();
    if (editTa) {
      editTa.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
    }
    editingDecisionRef = null;
    editingDecisionElement = null;
    editingDecisionMode = 'registry';
    closeAppModal('modal-edit-decision');
    toast(t('team.decisionDeleted') || 'Décision supprimée.');
    return;
  }

  // Registry mode: remove from all note files containing this decision
  const norm = (dec.text || '').trim().toLowerCase();
  if (typeof getAllMetadataDecisionEntries === 'function' && typeof cbWin().removeDecisionFromNoteFile === 'function') {
    const targets = getAllMetadataDecisionEntries().filter(e => String(e.text || '').trim().toLowerCase() === norm);
    const paths = [...new Set(targets.map(x => x.notePath).filter((p): p is string => Boolean(p)))];
    for (const p of paths) await cbWin().removeDecisionFromNoteFile?.(p, dec.text);
  }

  const pIdx = pendingDecisionsList.findIndex(d => d.id === dec.id || d.text === dec.text);
  if (pIdx !== -1) pendingDecisionsList = pendingDecisionsList.filter((_, idx) => idx !== pIdx);

  const dIdx = decisionsList.findIndex(d => d.id === dec.id || d.text === dec.text);
  if (dIdx !== -1) decisionsList = decisionsList.filter((_, idx) => idx !== dIdx);

  editingDecisionRef = null;
  editingDecisionElement = null;
  editingDecisionMode = 'registry';

  closeAppModal('modal-edit-decision');

  if (typeof toast === 'function') toast(t('team.decisionDeleted') || 'Décision supprimée.');
  _refreshTeamPanelRegisterView();
};

async function deleteDecisionItem(rawDec: unknown) {
  const dec = rawDec as CollabDecisionRecord | null | undefined;
  if (!dec) return;
  const decName = dec.text || t('team.thisDecision') || 'cette décision';
  const confirmMsg = t('team.confirmDeleteDecision', { name: decName }) || `Supprimer cette décision ?`;
  const ok = (typeof showConfirmDialog === 'function')
    ? await showConfirmDialog(confirmMsg, { isDanger: true, confirmLabel: t('common.delete') || 'Supprimer' })
    : confirm(confirmMsg);
  if (!ok) return;

  const norm = (dec.text || '').trim().toLowerCase();
  if (typeof getAllMetadataDecisionEntries === 'function' && typeof cbWin().removeDecisionFromNoteFile === 'function') {
    const targets = getAllMetadataDecisionEntries().filter(e => String(e.text || '').trim().toLowerCase() === norm);
    const paths = [...new Set(targets.map(x => x.notePath).filter((p): p is string => Boolean(p)))];
    for (const p of paths) await cbWin().removeDecisionFromNoteFile?.(p, dec.text);
  }

  const pIdx = pendingDecisionsList.findIndex(d => d.id === dec.id || d.text === dec.text);
  if (pIdx !== -1) pendingDecisionsList = pendingDecisionsList.filter((_, idx) => idx !== pIdx);

  const dIdx = decisionsList.findIndex(d => d.id === dec.id || d.text === dec.text);
  if (dIdx !== -1) decisionsList = decisionsList.filter((_, idx) => idx !== dIdx);

  if (typeof toast === 'function') toast(t('team.decisionDeleted') || 'Décision supprimée.');
  _refreshTeamPanelRegisterView();
}
cbWin().deleteDecisionItem = deleteDecisionItem;

function highlightDecisionFromHash() {
  const hash = window.location.hash || '';
  if (!hash.includes('dec=')) return;
  const match = hash.match(/dec=([^&]+)/);
  if (!match || !match[1]) return;
  const decId = decodeURIComponent(match[1]);
  
  setTimeout(() => {
    highlightDecisionInStore(decId);
  }, 250);
}
cbWin().highlightDecisionFromHash = highlightDecisionFromHash;


function createTodoFromDecision(decText: string) {
  if (typeof openNewTodoDialog === 'function') {
    openNewTodoDialog({
      title: `[${t('llm.decision')}] ${decText}`,
      priority: 'High'
    });
  }
}
cbWin().createTodoFromDecision = createTodoFromDecision;

let activeWorkstreamSubTab = 'overview'; // 'overview' | 'decisions' | 'tasks' | 'notes' | 'meetings' | 'chat'
let isWorkstreamLoading = false;
let workstreamLoadingName = '';
const REGISTRY_OTHER_PROJECTS_KEY = '__OTHER_WORKSTREAM__';

function _getCollabOverlaysBridge() {
  return collabOverlaysStoreBridge;
}

function _stripWorkstreamHtml(raw: unknown): string {
  return String(raw || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function _getWorkstreamNotesSource(): CollabNoteRecord[] {
  if (typeof manifest !== 'undefined' && Array.isArray(manifest)) return manifest;
  if (typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) return notesManifest;
  if (typeof window !== 'undefined' && Array.isArray(cbWin().manifest)) return cbWin().manifest || [];
  if (typeof window !== 'undefined' && Array.isArray(cbWin().notesManifest)) return cbWin().notesManifest || [];
  return [];
}

function _toWorkstreamNotePreview(n: CollabNoteRecord) {
  let summaryText = '';
  if (n.summary) {
    summaryText = _stripWorkstreamHtml(n.summary);
  } else if (typeof cachedPreviews !== 'undefined' && cachedPreviews[n.path]) {
    summaryText = _stripWorkstreamHtml(cachedPreviews[n.path]);
  }
  return {
    path: n.path,
    title: n.title || t('common.untitledNote'),
    date: n.date || '',
    summaryText: summaryText.slice(0, 150),
    groupTag: n.group_tags?.[0] || '',
    majorTag: n.major_topic_tags?.[0] || '',
    topicTag: n.topic_tags?.[0] || ''
  };
}

function _buildWorkstreamHierarchyNotice(rule: WorkstreamTagRuleValue, workstreamName: string): WorkstreamHierarchyNotice | null {
  const relations = detectTagGroupHierarchy(rule, workstreamName);
  if (!relations || relations.length === 0) return null;
  const primary = relations[0];
  const tagsFormatted = formatTagGroupSummary(primary.otherRule);
  const params = { workstream: primary.workstream, tags: tagsFormatted };
  let msg: string;
  let type: WorkstreamHierarchyNotice['type'];
  if (primary.type === 'part_of') {
    type = 'part_of';
    msg = (typeof t === 'function' && t('workstream.partOfWorkstream', params)) || `Part of workstream: ${primary.workstream}: ${tagsFormatted}`;
  } else if (primary.type === 'contains') {
    type = 'contains';
    msg = (typeof t === 'function' && t('workstream.includesWorkstream', params)) || `Includes workstream: ${primary.workstream}: ${tagsFormatted}`;
  } else {
    type = 'matches';
    msg = (typeof t === 'function' && t('workstream.matchesWorkstream', params)) || `Matches workstream: ${primary.workstream}: ${tagsFormatted}`;
  }
  return { type, msg };
}

function _suggestWorkstreamTags(type: 'group' | 'major' | 'topic', query: string, context?: WorkstreamTagRuleValue): WorkstreamTagSuggestionOption[] {
  const fl = String(query || '').trim().toLowerCase();
  const known = getKnownWorkstreamTags(type).filter(tag => !fl || tag.toLowerCase().includes(fl));
  const ctx: Partial<WorkstreamTagRuleValue> = context || {};
  const otherG = (type !== 'group' && ctx.group && ctx.group !== '*') ? ctx.group.toLowerCase() : null;
  const otherM = (type !== 'major' && ctx.major && ctx.major !== '*') ? ctx.major.toLowerCase() : null;
  const otherT = (type !== 'topic' && ctx.topic && ctx.topic !== '*') ? ctx.topic.toLowerCase() : null;
  const hasContext = !!(otherG || otherM || otherT);
  const notes = hasContext ? _getWorkstreamNotesSource() : [];
  return known.map(tag => {
    let isCoOccurring = false;
    if (hasContext && tag !== '*') {
      const lowerTag = String(tag).toLowerCase();
      isCoOccurring = notes.some(n => {
        const itemGs = (n.group_tags || []).map(v => String(v || '').toLowerCase());
        const itemMs = (n.major_topic_tags || []).map(v => String(v || '').toLowerCase());
        const itemTs = (n.topic_tags || []).map(v => String(v || '').toLowerCase());
        const hasThis = type === 'group' ? itemGs.includes(lowerTag) : type === 'major' ? itemMs.includes(lowerTag) : itemTs.includes(lowerTag);
        if (!hasThis) return false;
        if (otherG && !itemGs.includes(otherG)) return false;
        if (otherM && !itemMs.includes(otherM)) return false;
        if (otherT && !itemTs.includes(otherT)) return false;
        return true;
      });
    }
    return { tag, isCoOccurring };
  });
}

function _refreshTeamPanelRegisterView() {
  const c = getCollabLayoutHostElement();
  if (c && typeof renderRegisterView === 'function') renderRegisterView(c);
}

interface OpenCreateWorkstreamOptions {
  topicName?: string;
  scope?: string;
  prompt?: string;
  tags?: WorkstreamTagRuleValue;
  onCreated?: (name: string) => void;
}

function openCreateWorkstreamModal(initialData: OpenCreateWorkstreamOptions = {}) {
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  const evaluateSelection = (tags: WorkstreamTagRuleValue, currentWsName: string): CreateWorkstreamEvaluation => {
    const groupVal = (tags.group || '').trim().toLowerCase();
    const majorVal = (tags.major || '').trim().toLowerCase();
    const topicVal = (tags.topic || '').trim().toLowerCase();
    const notes = _getWorkstreamNotesSource();

    let matchingNotes: CollabNoteRecord[];
    if (!groupVal && !majorVal && !topicVal) {
      matchingNotes = notes.slice(0, 10);
    } else {
      matchingNotes = notes.filter(n => {
        if (!n) return false;
        const itemGs = (n.group_tags || []).map(v => String(v || '').trim().toLowerCase());
        const itemMs = (n.major_topic_tags || []).map(v => String(v || '').trim().toLowerCase());
        const itemTs = (n.topic_tags || []).map(v => String(v || '').trim().toLowerCase());
        const matchG = !groupVal || groupVal === '*' || itemGs.includes(groupVal);
        const matchM = !majorVal || majorVal === '*' || itemMs.includes(majorVal);
        const matchT = !topicVal || topicVal === '*' || itemTs.includes(topicVal);
        return matchG && matchM && matchT;
      });
    }

    return {
      hierarchy: _buildWorkstreamHierarchyNotice({ group: tags.group || '', major: tags.major || '', topic: tags.topic || '' }, currentWsName || ''),
      matchingNotes: matchingNotes.slice(0, 10).map(_toWorkstreamNotePreview),
      totalMatchedNotes: matchingNotes.length
    };
  };

  const finishCreation = async ({ name, prompt, tags }: { name: string; prompt: string; tags: WorkstreamTagRuleValue }, withSynthesis: boolean): Promise<'focus-name' | 'stay'> => {
    if (!name) {
      toast(t('workstream.nameRequired') || 'Workstream name required!');
      return 'focus-name';
    }
    const groupVal = (tags.group || '').trim();
    const majorVal = (tags.major || '').trim();
    const topicVal = (tags.topic || '').trim();
    if (!groupVal && !majorVal && !topicVal) {
      toast(t('workstream.tagGroupRequiredError') || 'Please configure at least one tag field to define this workstream');
      return 'stay';
    }
    const rule = { id: `rule_${Date.now()}`, group: groupVal, major: majorVal, topic: topicVal };

    const notifyCreated = () => {
      if (typeof initialData?.onCreated === 'function') {
        try { initialData.onCreated(name); } catch (e) { console.error('Error in onCreated callback:', e); }
      }
      window.dispatchEvent(new CustomEvent('workstream-created', { detail: { name } }));
    };

    const existing = typeof getMajorTopicMemory === 'function' ? await getMajorTopicMemory(name, { skipAutoArchive: true }) : null;
    if (existing) {
      const wantOpen = confirm(t('workstream.existsConfirm', { name }) || `A workstream named "${name}" already exists. Would you like to open it instead of overwriting?`);
      if (wantOpen) {
        bridge.closeCreateWorkstreamModal();
        selectedRegistryProject = name;
        _refreshTeamPanelRegisterView();
        notifyCreated();
        return 'stay';
      }
    }

    bridge.closeCreateWorkstreamModal();
    const payload = {
      summary: prompt || `Workstream memory dossier for ${name}.`,
      mappedTags: {
        major_topic_tags: [rule.major].filter(Boolean),
        group_tags: [rule.group].filter(Boolean),
        topic_tags: [rule.topic].filter(Boolean),
        tagGroups: [rule]
      }
    };

    if (withSynthesis) {
      if (typeof WorkstreamMemoryEngine !== 'undefined') {
        await WorkstreamMemoryEngine.saveMajorTopicMemory(name, payload);
      }
      selectedRegistryProject = name;
      _refreshTeamPanelRegisterView();
      notifyCreated();
      openWorkstreamSynthesisModal(name, { prompt });
      return 'stay';
    }

    if (typeof WorkstreamMemoryEngine !== 'undefined') {
      await WorkstreamMemoryEngine.saveMajorTopicMemory(name, payload);
      selectedRegistryProject = name;
      toast(`${t('workstream.createdToast') || 'Workstream memory created'}: "${name}"`);
      _refreshTeamPanelRegisterView();
      notifyCreated();
    }
    return 'stay';
  };

  const initTags: Partial<WorkstreamTagRuleValue> = initialData?.tags || {};
  bridge.openCreateWorkstreamModal({
    initialTopicName: initialData?.topicName || '',
    initialPrompt: initialData?.scope || initialData?.prompt || '',
    initialTags: { group: initTags.group || '', major: initTags.major || '', topic: initTags.topic || '' },
    getKnownTags: _suggestWorkstreamTags,
    evaluateSelection,
    onOpenNote: (path) => { if (path) openDecisionNoteOverlay(path); },
    onCreateEmpty: (params) => finishCreation(params, false),
    onCreateAndSynthesize: (params) => finishCreation(params, true)
  });
}
cbWin().openCreateWorkstreamModal = openCreateWorkstreamModal;
cbWin().openWorkstreamDossier = (topicName: string) => {
  if (typeof DailyReviewController !== 'undefined' && DailyReviewController.openWorkstreamDossier) {
    DailyReviewController.openWorkstreamDossier(topicName);
  } else {
    if (typeof switchTab === 'function') switchTab('decisions');
    if (typeof openTopicMemoryModal === 'function') openTopicMemoryModal(topicName);
  }
};

/**
 * Interactive Workstream AI Synthesis Modal
 * Features: Live step progress loop, candidate scanning stats, interactive agent scoping questions form, and deep synthesis with progress bar and console log
 */
async function openWorkstreamSynthesisModal(topicName: string, options: { prompt?: string } = {}) {
  if (!topicName) return;
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  let logSeq = 0;
  const stamp = () => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  const makeLog = (text: string, type: WorkstreamSynthesisConsoleEntry['type']) => ({ id: `ws-log-${++logSeq}`, timestamp: stamp(), text, type });
  const patch = (partial: Record<string, unknown>) => bridge.updateWorkstreamSynthesisModal((prev) => ({ ...prev, ...partial }));
  const addLog = (text: string, type: WorkstreamSynthesisConsoleEntry['type'] = 'info') => bridge.updateWorkstreamSynthesisModal((prev) => ({
    ...prev,
    consoleLogs: [...prev.consoleLogs, makeLog(text, type)]
  }));
  const progress = (percent: number | string, label?: string, logMessage?: string, logType: WorkstreamSynthesisConsoleEntry['type'] = 'active') => {
    const safePercent = Math.min(100, Math.max(0, parseInt(String(percent), 10) || 0));
    bridge.updateWorkstreamSynthesisModal((prev) => ({
      ...prev,
      progressPercent: safePercent,
      progressStageLabel: label || prev.progressStageLabel,
      consoleLogs: logMessage ? [...prev.consoleLogs, makeLog(logMessage, logType)] : prev.consoleLogs
    }));
  };

  let lastParams: { answers: Record<string, unknown>; selectedMode: 'incremental' | 'reset' } | null = null;

  const runSynthesisExecution = async (customAnswers: Record<string, unknown>, selectedMode: 'incremental' | 'reset') => {
    const isReset = selectedMode === 'reset';
    patch({
      step: 3,
      errorMessage: null,
      progressPercent: 20,
      progressStageLabel: isReset ? 'Secretary AI is rebuilding workstream memory from scratch (0)...' : 'Secretary AI is synthesizing & updating workstream memory...',
      consoleLogs: [makeLog(isReset ? 'Deep synthesis triggered (Start from 0). Rebuilding memory clean from notes...' : 'Deep synthesis triggered (Incremental baseline). Merging updates with current state...', 'active')]
    });

    try {
      progress(35, 'Analyzing candidate notes & context...', 'Parsing excerpts from top candidate notes...');

      let result: TopicMemoryRecord | null = null;
      if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.synthesizeWorkstreamMemoryWithAI) {
        result = await WorkstreamMemoryEngine.synthesizeWorkstreamMemoryWithAI(topicName, {
          prompt: options.prompt || '',
          userScopeAnswers: customAnswers,
          synthesisMode: selectedMode,
          onProgress: (stage: string, data?: { thinkingText?: string; topNotesCount?: number }) => {
            if (stage === 'thinking' && data?.thinkingText) {
              addLog(data.thinkingText, 'thinking');
            } else if (stage === 'synthesizing') {
              progress(70, 'Running neural LLM synthesis on deep contexts...', `Running LLM neural synthesis on ${data?.topNotesCount || 10} candidate notes...`);
              if (data?.thinkingText) addLog(data.thinkingText, 'thinking');
            }
          }
        });
      }

      progress(90, 'Formatting Scope & Agent Memory...', 'Writing structured Scope, key facts, milestones, and agent memory dossier...');
      await new Promise(r => setTimeout(r, 400));
      progress(100, 'Memory ready!', 'Synthesis complete! Scope and memory dossier saved.', 'success');

      patch({
        step: 4,
        metrics: {
          keyFactsCount: Array.isArray(result?.keyFacts) ? result.keyFacts.length : 0,
          milestonesCount: Array.isArray(result?.activeMilestones) ? result.activeMilestones.length : 0,
          decisionsCount: Array.isArray(result?.decisions) ? result.decisions.length : 0,
          linkedNotesCount: Array.isArray(result?.associatedNotes) ? result.associatedNotes.length : 0
        }
      });
      _refreshTeamPanelRegisterView();
    } catch (err) {
      console.error('Synthesis failed:', err);
      const errMsg = err instanceof Error ? err.message : String(err);
      progress(100, 'Synthesis failed', `Error: ${errMsg}`, 'error');
      patch({ errorMessage: `Failed to synthesize workstream: ${errMsg}` });
    }
  };

  bridge.openWorkstreamSynthesisModal({
    topicName,
    step: 1,
    progressPercent: 15,
    progressStageLabel: 'Scanning notes manifest & rules...',
    consoleLogs: [makeLog(`Initializing candidate scan for "${topicName}"...`, 'active')],
    hasExistingMemory: false,
    isQuestionsFromAi: false,
    scopingQuestions: [],
    initialPrompt: options.prompt || '',
    metrics: null,
    errorMessage: null,
    onSynthesize: ({ focusDimensions, userInstructions, selectedMode, quick }) => {
      const answers = quick
        ? { quick: true, instructions: userInstructions || options.prompt || '' }
        : { focusDimensions, userInstructions };
      lastParams = { answers, selectedMode };
      return runSynthesisExecution(answers, selectedMode);
    },
    onRetry: () => (lastParams ? runSynthesisExecution(lastParams.answers, lastParams.selectedMode) : undefined),
    onViewWorkstream: () => {
      selectedRegistryProject = topicName;
      if (typeof switchTab === 'function') switchTab('decisions');
      _refreshTeamPanelRegisterView();
    }
  });

  const memory = (typeof getMajorTopicMemory === 'function') ? await getMajorTopicMemory(topicName, { skipAutoArchive: true }) : null;
  const mapped = memory?.mappedTags || { major_topic_tags: [topicName], topic_tags: [], group_tags: [], tagGroups: [] };
  const allNotesList = _getWorkstreamNotesSource();

  const assignedMajors = Array.from(new Set([topicName, ...(mapped.major_topic_tags || [])])).map(v => String(v).toLowerCase());
  const assignedGroups = (mapped.group_tags || []).map(v => String(v).toLowerCase());
  const assignedTopics = (mapped.topic_tags || []).map(v => String(v).toLowerCase());

  const candidateNotes = allNotesList.filter(n => {
    if (!n) return false;
    const noteMajors = (n.major_topic_tags || []).map(v => String(v).toLowerCase());
    const noteGroups = (n.group_tags || []).map(v => String(v).toLowerCase());
    const noteTopics = (n.topic_tags || []).map(v => String(v).toLowerCase());
    const noteTitle = String(n.title || '').toLowerCase();

    const matchRes = (typeof matchTagsToWorkstreamSelectionGroups === 'function')
      ? matchTagsToWorkstreamSelectionGroups(n, mapped.tagGroups)
      : null;
    const hasTagGroupMatch = matchRes ? matchRes.matched : (mapped.tagGroups || []).some(tg => {
      if (!tg) return false;
      const g = (tg.group || '').trim().toLowerCase();
      const m = (tg.major || '').trim().toLowerCase();
      const tp = (tg.topic || '').trim().toLowerCase();
      if (!g && !m && !tp) return false;
      const matchG = !g || g === '*' || noteGroups.includes(g);
      const matchM = !m || m === '*' || noteMajors.includes(m);
      const matchT = !tp || tp === '*' || noteTopics.includes(tp);
      return matchG && matchM && matchT;
    });

    return hasTagGroupMatch || noteMajors.some(m => assignedMajors.includes(m)) || noteGroups.some(g => assignedGroups.includes(g)) || noteTopics.some(tp => assignedTopics.includes(tp)) || noteTitle.includes(topicName.toLowerCase());
  });

  progress(45, 'Evaluating candidate notes & decisions...', `Found ${candidateNotes.length} matching candidate notes across configured tag rules.`);

  const allDec = (typeof getAllMetadataDecisionEntries === 'function') ? getAllMetadataDecisionEntries() : (typeof decisionsList !== 'undefined' ? decisionsList : []);
  const activeDecisions = allDec.filter(d => {
    if (!d) return false;
    const mTags = (d.major_topic_tags || []).map(v => String(v).toLowerCase());
    const gTags = (d.group_tags || []).map(v => String(v).toLowerCase());
    return mTags.some(m => assignedMajors.includes(m)) || gTags.some(g => assignedGroups.includes(g)) || String(d.text || '').toLowerCase().includes(topicName.toLowerCase());
  });

  progress(75, 'Formulating scoping questions with Secretary AI...', `Identified ${activeDecisions.length} decisions associated with this workstream.`);

  let scopingQuestionsRes: { isAiGenerated?: boolean; isFromAi?: boolean; questions?: WorkstreamSynthesisQuestion[] } | (WorkstreamSynthesisQuestion[] & { isAiGenerated?: boolean }) | null = null;
  let isQuestionsFromAi = false;
  try {
    if (typeof LLMService !== 'undefined' && typeof LLMService.generateWorkstreamClarifyingQuestions === 'function') {
      scopingQuestionsRes = await LLMService.generateWorkstreamClarifyingQuestions(topicName, {
        notes: candidateNotes.slice(0, 10),
        decisions: activeDecisions,
        tasks: []
      });
    }
  } catch (_e) {}

  let scopingQuestions: WorkstreamSynthesisQuestion[] = [];
  if (scopingQuestionsRes && !Array.isArray(scopingQuestionsRes) && Array.isArray(scopingQuestionsRes.questions)) {
    scopingQuestions = scopingQuestionsRes.questions;
    isQuestionsFromAi = !!scopingQuestionsRes.isAiGenerated;
  } else if (Array.isArray(scopingQuestionsRes)) {
    scopingQuestions = scopingQuestionsRes;
    isQuestionsFromAi = !!scopingQuestionsRes.isAiGenerated;
  }

  if (!Array.isArray(scopingQuestions) || scopingQuestions.length === 0) {
    isQuestionsFromAi = false;
    const tr = (key: string, fallback: string) => (typeof t === 'function' ? (t(key) || fallback) : fallback);
    scopingQuestions = [
      {
        id: 'scope_focus',
        question: tr('workstream.scopeQuestionFocus', `Which core dimensions should define the scope of "${topicName}"?`),
        multiSelect: true,
        options: [
          { id: 'deliverables', label: tr('workstream.optDeliverables', 'Key deliverables, milestones & active deadlines'), selectedByDefault: true },
          { id: 'decisions_impact', label: tr('workstream.optDecisions', 'Strategic decisions taken & direct impacts'), selectedByDefault: true },
          { id: 'dependencies', label: tr('workstream.optDependencies', 'Cross-workstream dependencies & external blockers'), selectedByDefault: true },
          { id: 'stakeholders', label: tr('workstream.optStakeholders', 'Key stakeholders, ownership & team governance'), selectedByDefault: false }
        ]
      },
      {
        id: 'scope_boundaries',
        question: tr('workstream.scopeQuestionBoundaries', 'How should historical context and boundaries be recorded?'),
        multiSelect: true,
        options: [
          { id: 'explicit_non_goals', label: tr('workstream.optNonGoals', 'Define explicit Out-of-Scope / Non-Goals to avoid scope creep'), selectedByDefault: true },
          { id: 'include_escalations', label: tr('workstream.optEscalations', 'Document past escalations, critical incidents & resolved conflicts'), selectedByDefault: true },
          { id: 'strict_recent', label: tr('workstream.optRecentOnly', 'Focus primarily on recent notes from the last 30 days'), selectedByDefault: false }
        ]
      }
    ];
  }

  const hasExistingMemory = !!(memory && (memory.summary || memory.scratchpad || (memory.keyFacts && memory.keyFacts.length > 0)));
  patch({ step: 2, hasExistingMemory, isQuestionsFromAi, scopingQuestions });
}
cbWin().openWorkstreamSynthesisModal = openWorkstreamSynthesisModal;

/**
 * Edit Scratchpad Memory Modal (Dark & Light Theme Compliant with Tab Indentation Support)
 */
async function _saveWorkstreamScratchpad(topicName: string, memory: TopicMemoryRecord | null | undefined, finalContent: string) {
  if (typeof saveMajorTopicMemory !== 'function') return;
  await saveMajorTopicMemory(topicName, {
    ...(memory || {}),
    scratchpad: finalContent
  });
  toast(`${t('common.saved') || 'Scratchpad memory updated!'}`);
  _refreshTeamPanelRegisterView();
}

function openEditScratchpadModal(topicName: string, memory?: TopicMemoryRecord | null) {
  const initialText = (memory?.scratchpad || '').trim();
  const initialHtml =
    initialText && !initialText.includes('<') && (initialText.includes('#') || initialText.includes('*') || initialText.includes('-'))
      ? markdownToHtml(initialText)
      : initialText;

  const overlaysBridge = collabOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.openScratchpadModal === 'function') {
    overlaysBridge.openScratchpadModal({
      topicName,
      initialHtml: initialHtml || '',
      sanitizeHtml: (raw) => sanitizeHtmlFromService(raw || ''),
      onAttachRichText: (editorEl) => {
        if (typeof attachRichTextShortcutsAndToolbar === 'function' && editorEl) {
          attachRichTextShortcutsAndToolbar(editorEl);
        }
      },
      onSave: (finalContent) => _saveWorkstreamScratchpad(topicName, memory, finalContent),
    });
  }
}
cbWin().openEditScratchpadModal = openEditScratchpadModal;

function getKnownWorkstreamTags(type: string): string[] {
  const extraSet = new Set<string>();
  if (typeof knownTagsForType === 'function') {
    (knownTagsForType(type) || []).forEach(t => t && extraSet.add(String(t).trim()));
  }

  const allNotesList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) ? notesManifest : []);
  allNotesList.forEach(n => {
    const list = type === 'group' ? (n.group_tags || []) : type === 'major' ? (n.major_topic_tags || []) : (n.topic_tags || []);
    list.forEach(t => t && extraSet.add(String(t).trim()));
  });

  const allTodos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : ((typeof todosList !== 'undefined' && Array.isArray(todosList)) ? todosList : []);
  allTodos.forEach(t => {
    const list = type === 'group' ? (t.group_tags || []) : type === 'major' ? (t.major_topic_tags || []) : (t.topic_tags || []);
    list.forEach(item => item && extraSet.add(String(item).trim()));
  });

  if (typeof pendingDecisionsList !== 'undefined' && Array.isArray(pendingDecisionsList)) {
    pendingDecisionsList.forEach(d => {
      const list = type === 'group' ? (d.group_tags || []) : type === 'major' ? (d.major_topic_tags || []) : (d.topic_tags || []);
      list.forEach(item => item && extraSet.add(String(item).trim()));
    });
  }
  if (typeof decisionsList !== 'undefined' && Array.isArray(decisionsList)) {
    decisionsList.forEach(d => {
      const list = type === 'group' ? (d.group_tags || []) : type === 'major' ? (d.major_topic_tags || []) : (d.topic_tags || []);
      list.forEach(item => item && extraSet.add(String(item).trim()));
    });
  }

  return Array.from(extraSet).filter(Boolean).sort((a, b) => a.localeCompare(b));
}

function setupWorkstreamSelectionTagEditor(
  containerEl: HTMLElement | null,
  initialVal: string,
  type: 'group' | 'major' | 'topic' | string,
  onTagSelect: ((val: string) => void) | null = null,
  getContextSelected: (() => WorkstreamTagRuleValue | null) | null = null
) {
  if (!containerEl) return null;
  const tagCss = type === 'group' ? 'group-tag' : type === 'major' ? 'major-tag' : 'topic-tag';
  const tagBg = type === 'group' ? '#bfdbfe' : type === 'major' ? '#fde68a' : '#bbf7d0';
  const tagFg = type === 'group' ? '#1d4ed8' : type === 'major' ? '#9a3412' : '#166534';
  const typeIcon = type === 'group' ? getWsIcon('users', 11) : type === 'major' ? getWsIcon('brain', 11) : getWsIcon('tag', 11);

  containerEl.innerHTML = '';
  let currentVal = initialVal ? String(initialVal).trim() : '';

  const renderPill = (val: string) => {
    const existingPill = containerEl.querySelector('.tag-pill');
    if (existingPill) existingPill.remove();

    if (!val) return;
    const createTagPillFn = cbWin().createTagPill;
    if (typeof createTagPillFn === 'function') {
      const pill = createTagPillFn(val, {
        type,
        cssClass: val === '*' ? 'extra-tag' : '',
        icon: val === '*' ? getWsIcon('globe', 12) : typeIcon,
        title: t('common.clickToRemoveTag', { tag: val }) || 'Remove',
        onRemove: () => {
          pill.remove();
          currentVal = '';
          input.placeholder = t('common.addTagPlaceholder') || '+ Add tag...';
          input.focus();
          if (typeof onTagSelect === 'function') onTagSelect('');
        }
      });
      containerEl.insertBefore(pill, input);
      return;
    }

    const pill = document.createElement('span');
    pill.className = `tag-pill ${val === '*' ? 'extra-tag' : tagCss}`;
    pill.dataset.tag = val;
    pill.innerHTML = `<span>${val === '*' ? getWsIcon('globe', 12) + ' *' : typeIcon + ' ' + escH(val)}</span><button type="button" class="rm" title="${escA(t('common.clickToRemoveTag', { tag: val }) || 'Remove')}">✕</button>`;

    pill.querySelector('.rm')?.addEventListener('click', (e) => {
      e.stopPropagation();
      pill.remove();
      currentVal = '';
      input.placeholder = t('common.addTagPlaceholder') || '+ Add tag...';
      input.focus();
      if (typeof onTagSelect === 'function') onTagSelect('');
    });

    containerEl.insertBefore(pill, input);
  };

  const input = document.createElement('input');
  input.className = 'tag-add';
  input.placeholder = currentVal ? '' : (t('common.addTagPlaceholder') || '+ Add tag...');
  input.title = t('common.clickAndTypeToAddTag') || 'Click to choose tag';

  containerEl.appendChild(input);
  if (currentVal) renderPill(currentVal);

  let dropdown: HTMLDivElement | null = null;

  function closeDropdown() {
    if (dropdown) {
      dropdown.remove();
      dropdown = null;
    }
  }

  function isTagCoOccurring(tag: string): boolean {
    if (!tag || tag === '*' || typeof getContextSelected !== 'function') return false;
    const ctx = getContextSelected();
    if (!ctx) return false;
    const otherG = (type !== 'group' && ctx.group && ctx.group !== '*') ? ctx.group.toLowerCase() : null;
    const otherM = (type !== 'major' && ctx.major && ctx.major !== '*') ? ctx.major.toLowerCase() : null;
    const otherT = (type !== 'topic' && ctx.topic && ctx.topic !== '*') ? ctx.topic.toLowerCase() : null;
    if (!otherG && !otherM && !otherT) return false;

    const notes = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) ? notesManifest : []);
    const lowerTag = String(tag).toLowerCase();

    return notes.some(n => {
      const itemGs = (n.group_tags || []).map(t => String(t || '').toLowerCase());
      const itemMs = (n.major_topic_tags || []).map(t => String(t || '').toLowerCase());
      const itemTs = (n.topic_tags || []).map(t => String(t || '').toLowerCase());

      const hasThis = type === 'group' ? itemGs.includes(lowerTag) : type === 'major' ? itemMs.includes(lowerTag) : itemTs.includes(lowerTag);
      if (!hasThis) return false;

      if (otherG && !itemGs.includes(otherG)) return false;
      if (otherM && !itemMs.includes(otherM)) return false;
      if (otherT && !itemTs.includes(otherT)) return false;

      return true;
    });
  }

  function renderDropdown(filter: string) {
    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.className = 'tag-suggest-dropdown';
      dropdown.style.zIndex = '10050';
      document.body.appendChild(dropdown);
    }
    dropdown.innerHTML = '';

    const fl = (filter || '').toLowerCase();
    const allKnown = getKnownWorkstreamTags(type);
    const matching = allKnown.filter(t => !fl || t.toLowerCase().includes(fl));

    function makeChip(tag: string, isAssigned: boolean): HTMLElement {
      const isCoOccurring = !isAssigned && isTagCoOccurring(tag);
      const makeTagChipFn = cbWin().makeTagChip;
      if (typeof makeTagChipFn === 'function') {
        return makeTagChipFn(tag, {
          isAssigned,
          isMatch: isCoOccurring,
          bg: isAssigned ? 'var(--accent)' : tagBg,
          fg: isAssigned ? 'var(--text-on-accent)' : tagFg,
          onRemove: () => {
            currentVal = '';
            const p = containerEl?.querySelector('.tag-pill');
            if (p) p.remove();
            input.placeholder = t('common.addTagPlaceholder') || '+ Add tag...';
            closeDropdown();
            if (typeof onTagSelect === 'function') onTagSelect(currentVal);
          },
          onSelect: (selectedTag: string) => {
            currentVal = selectedTag;
            renderPill(selectedTag);
            input.value = '';
            input.placeholder = '';
            closeDropdown();
            if (typeof onTagSelect === 'function') onTagSelect(currentVal);
          }
        });
      }

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'tag-suggest-chip ' + (isAssigned ? 'assigned' : 'suggestion') + (isCoOccurring ? ' matching-highlight' : '');
      chip.innerHTML = (isAssigned ? getWsIcon('check', 11) + ' ' : '') + (tag === '*' ? getWsIcon('globe', 11) + ' * (Wildcard)' : escH(tag));
      chip.style.background = isAssigned ? 'var(--accent)' : tagBg;
      chip.style.color = isAssigned ? 'var(--text-on-accent)' : tagFg;
      if (isCoOccurring) {
        chip.style.fontWeight = '700';
        chip.style.opacity = '1';
      }
      chip.title = isAssigned ? t('common.clickToRemoveTag', { tag }) : t('common.clickToAddTag', { tag });

      chip.addEventListener('mousedown', (e) => {
        e.preventDefault();
        if (isAssigned) {
          currentVal = '';
          const p = containerEl?.querySelector('.tag-pill');
          if (p) p.remove();
          input.placeholder = t('common.addTagPlaceholder') || '+ Add tag...';
        } else {
          currentVal = tag;
          renderPill(tag);
          input.value = '';
          input.placeholder = '';
        }
        closeDropdown();
        if (typeof onTagSelect === 'function') onTagSelect(currentVal);
      });
      return chip;
    }

    if (currentVal && (!fl || currentVal.toLowerCase().includes(fl))) {
      const sec = document.createElement('div');
      sec.className = 'tag-suggest-section';
      sec.textContent = t('common.assigned') || 'Assigned';
      dropdown.appendChild(sec);
      const row = document.createElement('div');
      row.className = 'tag-suggest-chips';
      row.appendChild(makeChip(currentVal, true));
      dropdown.appendChild(row);
    }

    const unassigned = matching.filter(t => t.toLowerCase() !== currentVal.toLowerCase());
    if (unassigned.length > 0) {
      const sec = document.createElement('div');
      sec.className = 'tag-suggest-section';
      sec.textContent = t('common.other') || 'Existing Tags';
      dropdown.appendChild(sec);
      const row = document.createElement('div');
      row.className = 'tag-suggest-chips';
      unassigned.forEach(t => row.appendChild(makeChip(t, false)));
      dropdown.appendChild(row);
    }

    if (!currentVal && unassigned.length === 0) {
      const em = document.createElement('div');
      em.className = 'tag-suggest-empty';
      em.textContent = t('common.noExistingTagsYet') || 'No existing tags found';
      dropdown.appendChild(em);
    }

    const posFn = cbWin().positionTagDropdown;
    if (typeof posFn === 'function') {
      posFn(dropdown, containerEl!);
    } else {
      const rect = containerEl!.getBoundingClientRect();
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

  input.addEventListener('focus', () => renderDropdown(input.value.trim()));
  input.addEventListener('input', () => renderDropdown(input.value.trim()));
  offerInKeyboard(input, () => getKnownWorkstreamTags(type));

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      if (val === '*') {
        currentVal = '*';
        renderPill('*');
        input.value = '';
        input.placeholder = '';
        closeDropdown();
        if (typeof onTagSelect === 'function') onTagSelect('*');
        return;
      }
      // ONLY allow existing tags - creating new tags is disabled in workstream selection
      const allKnown = getKnownWorkstreamTags(type);
      const existing = allKnown.find(t => t.toLowerCase() === val.toLowerCase());
      if (existing) {
        currentVal = existing;
        renderPill(existing);
        input.value = '';
        input.placeholder = '';
        closeDropdown();
        if (typeof onTagSelect === 'function') onTagSelect(existing);
      } else {
        toast(t('workstream.unknownTag', { tag: val }));
        input.value = '';
        if (dropdown) renderDropdown('');
      }
    } else if (e.key === 'Backspace' && !input.value) {
      if (currentVal) {
        currentVal = '';
        const p = containerEl.querySelector('.tag-pill');
        if (p) p.remove();
        input.placeholder = t('common.addTagPlaceholder') || '+ Add tag...';
        renderDropdown('');
        if (typeof onTagSelect === 'function') onTagSelect('');
      }
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  });

  input.addEventListener('blur', () => {
    setTimeout(() => {
      closeDropdown();
    }, 200);
  });

  containerEl.addEventListener('click', () => {
    input.focus();
  });

  return {
    getValue: () => currentVal,
    setValue: (v: string) => {
      currentVal = v ? String(v).trim() : '';
      renderPill(currentVal);
      input.placeholder = currentVal ? '' : (t('common.addTagPlaceholder') || '+ Add tag...');
      if (!currentVal) {
        const p = containerEl.querySelector('.tag-pill');
        if (p) p.remove();
      }
    },
    closeDropdown
  };
}

function openAssignTagModal(topicName: string, memory: TopicMemoryRecord | null | undefined, editGroupIndex = -1) {
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  const currentMapped = memory?.mappedTags || { major_topic_tags: [], topic_tags: [], group_tags: [], tagGroups: [] };
  const currentTagGroups = Array.isArray(currentMapped.tagGroups) ? [...currentMapped.tagGroups] : [];

  const existingRule = (editGroupIndex >= 0 && currentTagGroups[editGroupIndex]) ? currentTagGroups[editGroupIndex] : null;
  const isEditMode = editGroupIndex >= 0 && !!existingRule;

  const pickList = <T>(primary: T[] | null | undefined, winKey: string): T[] => {
    if (Array.isArray(primary) && primary.length > 0) return primary;
    const winVal = cbWin()[winKey];
    if (typeof window !== 'undefined' && Array.isArray(winVal)) return winVal as T[];
    return Array.isArray(primary) ? primary : [];
  };

  const evaluateSelection = (tags: WorkstreamTagRuleValue): AssignTagGroupEvaluation => {
    const groupVal = (tags.group || '').trim().toLowerCase();
    const majorVal = (tags.major || '').trim().toLowerCase();
    const topicVal = (tags.topic || '').trim().toLowerCase();

    const isAllEmpty = !groupVal && !majorVal && !topicVal;
    const isWildcardAll = (!groupVal || groupVal === '*') && (!majorVal || majorVal === '*') && (!topicVal || topicVal === '*');

    const matchEntity = (item: { group_tags?: readonly string[]; group?: string; major_topic_tags?: readonly string[]; major?: string; workstream?: string; topic_tags?: readonly string[]; topic?: string } | null | undefined) => {
      if (!item) return false;
      if (isAllEmpty || isWildcardAll) return true;
      const itemGs = (item.group_tags || (item.group ? [item.group] : [])).map(v => String(v || '').trim().toLowerCase());
      const itemMs = (item.major_topic_tags || (item.major ? [item.major] : (item.workstream ? [item.workstream] : []))).map(v => String(v || '').trim().toLowerCase());
      const itemTs = (item.topic_tags || (item.topic ? [item.topic] : [])).map(v => String(v || '').trim().toLowerCase());
      const matchG = !groupVal || groupVal === '*' || itemGs.includes(groupVal);
      const matchM = !majorVal || majorVal === '*' || itemMs.includes(majorVal);
      const matchT = !topicVal || topicVal === '*' || itemTs.includes(topicVal);
      return matchG && matchM && matchT;
    };

    const notes = _getWorkstreamNotesSource();
    const matchingNotes = isAllEmpty ? notes : notes.filter(matchEntity);

    const decListSource = pickList(typeof decisionsList !== 'undefined' ? decisionsList : null, 'decisionsList');
    const pendingListSource = pickList(typeof pendingDecisionsList !== 'undefined' ? pendingDecisionsList : null, 'pendingDecisionsList');
    const allDecisions = [...pendingListSource, ...decListSource];
    const matchingDecisions = isAllEmpty ? allDecisions : allDecisions.filter(matchEntity);

    let allTasks: readonly CollabTodoRecord[] = [];
    if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest) && todosManifest.length > 0) allTasks = todosManifest;
    else if (typeof todosList !== 'undefined' && Array.isArray(todosList) && todosList.length > 0) allTasks = todosList;
    else if (typeof window !== 'undefined' && Array.isArray(cbWin().todosManifest)) allTasks = cbWin().todosManifest || [];
    else if (typeof window !== 'undefined' && Array.isArray(cbWin().todosList)) allTasks = cbWin().todosList || [];
    const matchingTasks = isAllEmpty ? allTasks : allTasks.filter(matchEntity);

    return {
      isAllEmpty,
      isWildcardAll,
      hierarchy: _buildWorkstreamHierarchyNotice({ group: groupVal, major: majorVal, topic: topicVal }, topicName),
      notesCount: matchingNotes.length,
      decisionsCount: matchingDecisions.length,
      tasksCount: matchingTasks.length,
      totalCovered: matchingNotes.length + matchingDecisions.length + matchingTasks.length,
      previewNotes: matchingNotes.slice(0, 10).map(_toWorkstreamNotePreview),
      previewDecisions: matchingDecisions.slice(0, 10).map(d => ({
        text: d.text || d.title || t('decision.titleLabel'),
        status: d.status || 'Active',
        groupTag: d.group_tags?.[0] || String(d.group || ''),
        majorTag: d.major_topic_tags?.[0] || String(d.major || ''),
        topicTag: d.topic_tags?.[0] || String(d.topic || '')
      })),
      previewTasks: matchingTasks.slice(0, 10).map(tItem => ({
        title: tItem.title || tItem.text || t('team.taskFallback'),
        dueDate: tItem.dueDate || '',
        isDone: Boolean(tItem.priority === 'Done' || tItem.status === 'completed' || tItem.completed === true || tItem.done === true),
        groupTag: tItem.group_tags?.[0] || String(tItem.group || ''),
        majorTag: tItem.major_topic_tags?.[0] || String(tItem.major || tItem.workstream || ''),
        topicTag: tItem.topic_tags?.[0] || String(tItem.topic || '')
      }))
    };
  };

  bridge.openAssignTagGroupModal({
    topicName,
    isEditMode,
    initialTags: {
      group: existingRule ? (existingRule.group || '') : '',
      major: existingRule ? (existingRule.major || '') : '',
      topic: existingRule ? (existingRule.topic || '') : ''
    },
    getKnownTags: _suggestWorkstreamTags,
    evaluateSelection,
    onOpenNote: (path) => { if (path) openDecisionNoteOverlay(path); },
    onSave: async (tags) => {
      const groupVal = (tags.group || '').trim();
      const majorVal = (tags.major || '').trim();
      const topicVal = (tags.topic || '').trim();
      const isWildcardAll = (!groupVal || groupVal === '*') && (!majorVal || majorVal === '*') && (!topicVal || topicVal === '*');
      if (isWildcardAll) {
        const confirmed = confirm(t('workstream.wildcardConfirm') || 'This selection group will match ALL notes, decisions, and tasks in your workspace. Are you sure you want to save this wildcard selection?');
        if (!confirmed) return false;
      }

      if (typeof saveMajorTopicMemory === 'function') {
        const memObj = memory || {};
        const mapped = memObj.mappedTags || { major_topic_tags: [], topic_tags: [], group_tags: [], tagGroups: [] };
        const tagGroups = Array.isArray(mapped.tagGroups) ? [...mapped.tagGroups] : [];
        const newRule = {
          id: (existingRule as (WorkstreamTagRuleValue & { id?: string }) | null)?.id || `rule_${Date.now()}`,
          group: groupVal,
          major: majorVal,
          topic: topicVal
        };
        if (isEditMode && editGroupIndex >= 0 && editGroupIndex < tagGroups.length) {
          tagGroups[editGroupIndex] = newRule;
        } else {
          tagGroups.push(newRule);
        }
        mapped.tagGroups = tagGroups;

        await saveMajorTopicMemory(topicName, { ...memObj, mappedTags: mapped });
        toast(`${t('common.saved') || 'Tag selection saved!'}`);
        _refreshTeamPanelRegisterView();
      }
      return true;
    },
    onDelete: isEditMode ? async () => {
      if (!confirm(t('workstream.deleteSelectionConfirm') || 'Delete this selection group?')) return false;
      if (typeof saveMajorTopicMemory === 'function') {
        const memObj = memory || {};
        const mapped = memObj.mappedTags || { major_topic_tags: [], topic_tags: [], group_tags: [], tagGroups: [] };
        const tagGroups = Array.isArray(mapped.tagGroups) ? [...mapped.tagGroups] : [];
        if (editGroupIndex >= 0 && editGroupIndex < tagGroups.length) {
          tagGroups.splice(editGroupIndex, 1);
        }
        mapped.tagGroups = tagGroups;
        await saveMajorTopicMemory(topicName, { ...memObj, mappedTags: mapped });
        toast(`${t('common.saved') || 'Selection group removed'}`);
        _refreshTeamPanelRegisterView();
      }
      return true;
    } : undefined
  });
}

function isFullTopicMemory(mem: TopicMemoryRecord | null | undefined): boolean {
  return !!(mem && (Array.isArray(mem.keyFacts) || Array.isArray(mem.activeMilestones) || Array.isArray(mem.decisions) || typeof mem.scratchpad === 'string' || mem.mappedTags));
}

function openDeleteWorkstreamModal(topicName: string) {
  if (!topicName) return;
  if (!collabDialogsStoreBridge?.openDeleteWorkstreamModal) {
    if (confirm((typeof t === 'function' ? t('workstream.deleteModalMessage', { name: topicName }) : '') || `Delete workstream "${topicName}"?`)) {
      if (typeof WorkstreamMemoryEngine !== 'undefined') {
        WorkstreamMemoryEngine.deleteTopicMemory(topicName).then(() => {
          toast(t('workstream.deletedToast') || 'Workstream memory deleted!');
          selectedRegistryProject = REGISTRY_OTHER_PROJECTS_KEY;
          if (typeof renderTeamPanel === 'function') renderTeamPanel();
          if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();
        });
      }
    }
    return;
  }

  collabDialogsStoreBridge.openDeleteWorkstreamModal({
    topicName,
    onConfirm: async () => {
      closeAppModal('modal-delete-workstream');
      if (typeof WorkstreamMemoryEngine !== 'undefined') {
        await WorkstreamMemoryEngine.deleteTopicMemory(topicName);
        toast(t('workstream.deletedToast') || 'Workstream memory deleted!');
        selectedRegistryProject = REGISTRY_OTHER_PROJECTS_KEY;
        if (typeof renderTeamPanel === 'function') renderTeamPanel();
        if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();
      }
    },
  });

  openAppModal('modal-delete-workstream');
}
cbWin().openDeleteWorkstreamModal = openDeleteWorkstreamModal;

/**
 * Resolve a workstream's memory and hand it to `build`. Answers synchronously when the memory is
 * cached, so React can render the view without an empty first frame.
 */
function _withWorkstreamMemory<T>(topicName: string, existingMemory: TopicMemoryRecord | null | undefined, build: (mem: TopicMemoryRecord) => T): T | Promise<T> {
  // Views reload while `existingMemory` may be outdated by their own autosave, so the cache goes first
  const cached = _latestWorkstreamMemory(topicName) || (isFullTopicMemory(existingMemory) ? existingMemory : null);
  if (cached) return build(cached);
  const loading = typeof getMajorTopicMemory === 'function'
    ? getMajorTopicMemory(topicName, { skipAutoArchive: true })
    : null;
  return Promise.resolve(loading).then(memory => build(memory || {
    topicName,
    summary: '',
    keyFacts: [],
    activeMilestones: [],
    decisions: [],
    openThreads: [],
    participants: [],
    associatedNotes: [],
    scratchpad: '',
    status: 'active',
    pinned: false,
    mappedTags: { major_topic_tags: [topicName], topic_tags: [], group_tags: [], tagGroups: [] }
  }));
}

/** Saving replaces the cached memory, so always edit the latest copy, never one captured at render time. */
function _latestWorkstreamMemory(topicName: string): TopicMemoryRecord | null {
  return typeof getMajorTopicMemorySync === 'function' ? getMajorTopicMemorySync(topicName) : null;
}

function _buildWorkstreamHeaderState(topicName: string, memory: TopicMemoryRecord): WorkstreamHeaderState {
  const isArchived = memory.status === 'archived';
  const isPinned = Boolean(memory.pinned);
  const refresh = () => {
    if (typeof renderTeamPanel === 'function') renderTeamPanel();
  };

  return {
    topicName,
    isPinned,
    isArchived,
    onOpenSynthesis: () => openWorkstreamSynthesisModal(topicName),
    onTogglePin: async () => {
      if (typeof saveMajorTopicMemory !== 'function') return;
      await saveMajorTopicMemory(topicName, { ...(_latestWorkstreamMemory(topicName) || memory), pinned: !isPinned });
      toast(isPinned ? t('workstream.unpinnedToast') : t('workstream.pinnedToast'));
      refresh();
    },
    onToggleArchive: async () => {
      if (typeof WorkstreamMemoryEngine === 'undefined') return;
      if (isArchived) {
        await WorkstreamMemoryEngine.unarchiveTopicMemory(topicName);
        toast(t('workstream.reactivatedToast'));
      } else {
        await WorkstreamMemoryEngine.archiveTopicMemory(topicName);
        toast(t('workstream.archivedToast'));
      }
      refresh();
    },
    onDelete: () => openDeleteWorkstreamModal(topicName),
  };
}

const WORKSTREAM_POINT_KINDS: Record<WorkstreamPointKind, {
  read: (memory: TopicMemoryRecord) => unknown;
  write: (list: unknown[]) => Partial<TopicMemoryRecord>;
  addedToast: string;
  updatedToast: string;
  removedToast: string;
}> = {
  fact: {
    read: memory => memory.keyFacts,
    write: list => ({ keyFacts: list }),
    addedToast: 'workstream.mainPointAddedToast',
    updatedToast: 'workstream.pointUpdatedToast',
    removedToast: 'workstream.mainPointRemovedToast'
  },
  milestone: {
    read: memory => memory.activeMilestones,
    write: list => ({ activeMilestones: list }),
    addedToast: 'workstream.milestoneAddedToast',
    updatedToast: 'workstream.pointUpdatedToast',
    removedToast: 'workstream.milestoneRemovedToast'
  },
  thread: {
    read: memory => (Array.isArray(memory.openThreads) ? memory.openThreads : memory.open_threads),
    write: list => ({ openThreads: list, open_threads: list }),
    addedToast: 'workstream.openTopicAddedToast',
    updatedToast: 'workstream.questionUpdatedToast',
    removedToast: 'workstream.openTopicRemovedToast'
  }
};

function _readWorkstreamPoints(memory: TopicMemoryRecord, kind: WorkstreamPointKind): unknown[] {
  const list = WORKSTREAM_POINT_KINDS[kind].read(memory);
  return Array.isArray(list) ? list : [];
}

function _workstreamPointText(point: unknown): string {
  if (typeof point === 'string') return point;
  if (point && typeof point === 'object') {
    const pObj = point as { title?: unknown; text?: unknown };
    return String(pObj.title || pObj.text || JSON.stringify(point));
  }
  return JSON.stringify(point);
}

function _buildWorkstreamTagGroupItem(tagGroup: WorkstreamTagRuleValue, topicName: string): WorkstreamTagGroupItem {
  const relation = detectTagGroupHierarchy(tagGroup, topicName)[0];
  const prefixMap: Record<string, string> = { part_of: '↳', contains: '↱' };
  const prefix = (relation?.type && prefixMap[relation.type]) || '≈';
  const note = typeof currentNote !== 'undefined' ? currentNote : null;
  return {
    group: tagGroup.group || '',
    major: tagGroup.major || '',
    topic: tagGroup.topic || '',
    isActiveMatch: Boolean(
      note && (tagGroup.group || tagGroup.major || tagGroup.topic) &&
      typeof matchTagsToSelectionGroup === 'function' && matchTagsToSelectionGroup(note, tagGroup)
    ),
    relation: relation
      ? { text: `${prefix} ${relation.workstream}: ${formatTagGroupSummary(relation.otherRule)}`, summary: relation.summary }
      : null
  };
}

function _buildWorkstreamOverviewState(topicName: string, memory: TopicMemoryRecord): WorkstreamOverviewState {
  const mapped = memory.mappedTags || {};
  const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];
  const looseTags: Array<{ type: WorkstreamTagType; tag: string }> = [
    ...(mapped.group_tags || []).map(tag => ({ type: 'group' as WorkstreamTagType, tag })),
    ...(mapped.major_topic_tags || []).map(tag => ({ type: 'major' as WorkstreamTagType, tag })),
    ...(mapped.topic_tags || []).map(tag => ({ type: 'topic' as WorkstreamTagType, tag }))
  ].filter(item => item.tag);
  const matchesEverything = tagGroups.length === 0 &&
    (looseTags.length === 0 || looseTags.some(item => item.tag === '*'));

  const latest = () => _latestWorkstreamMemory(topicName) || memory;
  const save = async (changes: Partial<TopicMemoryRecord>, toastKey: string) => {
    if (typeof saveMajorTopicMemory !== 'function') return;
    await saveMajorTopicMemory(topicName, { ...latest(), ...changes });
    toast(t(toastKey));
    _refreshTeamPanelRegisterView();
  };
  const savePoints = (kind: WorkstreamPointKind, change: (list: unknown[]) => void, toastKey: string) => {
    const list = [..._readWorkstreamPoints(latest(), kind)];
    change(list);
    return save(WORKSTREAM_POINT_KINDS[kind].write(list), toastKey);
  };

  return {
    topicName,
    summary: (memory.summary || '').trim() || (memory.oneSentenceSummary || '').trim(),
    scratchpad: memory.scratchpad || '',
    keyFacts: _readWorkstreamPoints(memory, 'fact').map(_workstreamPointText),
    milestones: _readWorkstreamPoints(memory, 'milestone').map(_workstreamPointText),
    openThreads: _readWorkstreamPoints(memory, 'thread').map(_workstreamPointText),
    tagGroups: tagGroups.map(tg => _buildWorkstreamTagGroupItem(tg, topicName)),
    matchesEverything,
    looseTags: tagGroups.length > 0 || matchesEverything ? [] : looseTags,
    synthesis: cbWin()._activeWorkstreamSyntheses?.get(topicName) || null,
    // Runs while the user is typing, so it neither shows a toast nor refreshes the view
    onSaveSummary: async (html, plainText) => {
      if (typeof saveMajorTopicMemory !== 'function') return;
      await saveMajorTopicMemory(topicName, {
        ...latest(),
        summary: html,
        oneSentenceSummary: plainText.split(/(?<=[.!?])\s+/)[0].trim()
      });
    },
    onEditScratchpad: () => openEditScratchpadModal(topicName, latest()),
    onAddPoint: (kind, text) =>
      savePoints(kind, list => list.push(text), WORKSTREAM_POINT_KINDS[kind].addedToast),
    onEditPoint: (kind, index, text) => savePoints(kind, list => {
      const point = list[index];
      list[index] = point && typeof point === 'object' ? { ...(point as Record<string, unknown>), title: text, text } : text;
    }, WORKSTREAM_POINT_KINDS[kind].updatedToast),
    onRemovePoint: (kind, index) =>
      savePoints(kind, list => list.splice(index, 1), WORKSTREAM_POINT_KINDS[kind].removedToast),
    onOpenTagGroup: (index) => openAssignTagModal(topicName, latest(), index),
    onRemoveTagGroup: (index) => {
      const current = latest().mappedTags || {};
      return save({
        mappedTags: { ...current, tagGroups: (current.tagGroups || []).filter((_, i) => i !== index) }
      }, 'common.saved');
    },
    onRemoveTag: (type, tag) => {
      const fieldMap: Record<WorkstreamTagType, 'group_tags' | 'major_topic_tags' | 'topic_tags'> = { group: 'group_tags', major: 'major_topic_tags', topic: 'topic_tags' };
      const field = fieldMap[type];
      const current = latest().mappedTags || {};
      return save({
        mappedTags: { ...current, [field]: (current[field] || []).filter(item => item !== tag) }
      }, 'common.saved');
    },
    onSynthesisCompleted: _refreshTeamPanelRegisterView
  };
}

async function _associateNoteWithWorkstream(topicName: string, note: { id?: string; title?: string; path: string }) {
  if (!note || typeof getMajorTopicMemory !== 'function') return;
  const memory = await getMajorTopicMemory(topicName, { skipAutoArchive: true }) || { topicName, associatedNotes: [] };
  const currentNotes = Array.isArray(memory.associatedNotes) ? [...memory.associatedNotes] : [];
  if (!currentNotes.some(x => (typeof x === 'string' ? x : x.path) === note.path)) {
    currentNotes.push({ id: note.id, title: note.title, path: note.path });
    await saveMajorTopicMemory(topicName, { ...memory, associatedNotes: currentNotes });
    toast(`${t('common.saved') || 'Note associated with'} "${topicName}"`);
    _refreshTeamPanelRegisterView();
  }
}

function openAssociateNoteModal(topicName: string) {
  const notes = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) ? notesManifest : []);

  const overlaysBridge = collabOverlaysStoreBridge;
  if (overlaysBridge && typeof overlaysBridge.openAssociateNoteModal === 'function') {
    overlaysBridge.openAssociateNoteModal({
      topicName,
      notes: notes.map(n => ({ id: n.id, title: n.title || '', path: n.path || '' })),
      onSelectNote: (note) => _associateNoteWithWorkstream(topicName, note),
    });
  }
}

async function deassociateNoteFromWorkstream(topicName: string, notePathOrId: string) {
  if (!topicName || typeof getMajorTopicMemory !== 'function') return;
  const memory = await getMajorTopicMemory(topicName, { skipAutoArchive: true });
  if (memory) {
    const updatedAssoc = (memory.associatedNotes || []).filter(n => {
      const p = typeof n === 'string' ? n : (n.path || n.id);
      return p !== notePathOrId;
    });
    await saveMajorTopicMemory(topicName, { ...memory, associatedNotes: updatedAssoc });
    toast(t('common.saved') || 'Note de-associated from workstream!');
    _refreshTeamPanelRegisterView();
  }
}

async function deassociateDecisionFromWorkstream(topicName: string, decisionIdOrText: string) {
  let found = pendingDecisionsList.find(d => (d.id && d.id === decisionIdOrText) || d.text === decisionIdOrText);
  if (!found) found = decisionsList.find(d => (d.id && d.id === decisionIdOrText) || d.text === decisionIdOrText);
  if (found) {
    const originalMajors = found.major_topic_tags || [];
    const newMajors = originalMajors.filter(t => t !== topicName);
    found.major_topic_tags = newMajors;
    touchCollabData();

    const notePaths = _decisionNotePaths(found);
    if (notePaths.length && typeof cbWin().updateDecisionInFile === 'function') {
      for (const p of notePaths) {
        await cbWin().updateDecisionInFile?.(p, found.text, {
          status: found.status || 'active',
          authority: found.authority || 'team',
          impact: found.impact || 'high',
          major: newMajors,
          rationale: found.rationale || found.context || '',
          newText: found.text
        });
      }
    }

    toast(t('common.saved') || 'Decision de-associated from workstream!');
    _refreshTeamPanelRegisterView();
  }
}

async function deassociateTaskFromWorkstream(topicName: string, taskIdOrTitle: string) {
  const rawTodos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest))
    ? todosManifest
    : (typeof todosList !== 'undefined' && Array.isArray(todosList) ? todosList : []);
  const task = rawTodos.find(t => t && (t.id === taskIdOrTitle || t.title === taskIdOrTitle));
  if (task) {
    removeTodoFromWorkstream(task, topicName);
    saveTodosManifest();
    toast(t('common.saved') || 'Task de-associated from workstream!');
    _refreshTeamPanelRegisterView();
  }
}

function doesItemMatchWorkstream(item: unknown, topicName: string, memory?: TopicMemoryRecord | null): boolean {
  if (!topicName || topicName === REGISTRY_ALL_PROJECTS_KEY) return true;
  if (topicName === REGISTRY_OTHER_PROJECTS_KEY) return false;
  const itemObj = (item && typeof item === 'object') ? (item as {
    id?: string;
    path?: string;
    title?: string;
    workstream?: string;
    workstreams?: string[];
    major_topic_tags?: string[];
    group_tags?: string[];
    topic_tags?: string[];
  }) : null;

  // 1. Check if explicitly in memory.associatedNotes (for notes)
  if (isAssociatedNote(memory?.associatedNotes, itemObj)) return true;

  const mapped = memory?.mappedTags || {};
  const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];

  const itemMajors = (itemObj?.major_topic_tags || []).map(t => String(t || '').trim().toLowerCase());
  const itemGroups = (itemObj?.group_tags || []).map(t => String(t || '').trim().toLowerCase());
  const itemTopics = (itemObj?.topic_tags || []).map(t => String(t || '').trim().toLowerCase());

  const topicLower = topicName.toLowerCase();
  if (itemMajors.includes(topicLower)) return true;
  if (itemObj?.workstream && String(itemObj.workstream).toLowerCase().split(',').map(s => s.trim()).includes(topicLower)) return true;
  if (Array.isArray(itemObj?.workstreams) && itemObj.workstreams.some(w => String(w || '').trim().toLowerCase() === topicLower)) return true;

  if (typeof matchTagsToWorkstreamSelectionGroups === 'function') {
    const matchRes = matchTagsToWorkstreamSelectionGroups(itemObj || {}, tagGroups);
    if (matchRes.matched) return true;
  } else if (tagGroups.length > 0) {
    const hasMatch = tagGroups.some(tg => {
      if (!tg) return false;
      const g = String(tg.group || '').trim().toLowerCase();
      const m = String(tg.major || '').trim().toLowerCase();
      const t = String(tg.topic || '').trim().toLowerCase();
      if (!g && !m && !t) return false;
      const matchG = !g || g === '*' || itemGroups.includes(g);
      const matchM = !m || m === '*' || itemMajors.includes(m);
      const matchT = !t || t === '*' || itemTopics.includes(t);
      return matchG && matchM && matchT;
    });
    if (hasMatch) return true;
  }

  const groupTags = (mapped.group_tags || []).map(t => String(t || '').trim().toLowerCase());
  const majorTags = (mapped.major_topic_tags || []).map(t => String(t || '').trim().toLowerCase());
  const topicTags = (mapped.topic_tags || []).map(t => String(t || '').trim().toLowerCase());

  if (majorTags.includes('*') || groupTags.includes('*') || topicTags.includes('*')) return true;
  if (majorTags.some(m => itemMajors.includes(m))) return true;
  if (groupTags.some(g => itemGroups.includes(g))) return true;
  if (topicTags.some(t => itemTopics.includes(t))) return true;

  return false;
}
cbWin().doesItemMatchWorkstream = doesItemMatchWorkstream;

let _isFetchingCatalogForRegistry = false;

function _serializeRegisterDecisionItem(d: CollabDecisionRecord): CollabRegisterDecisionItem {
  const taken = (d.takenNotes && d.takenNotes.length > 0)
    ? d.takenNotes.map(n => ({ noteTitle: n.noteTitle || 'Note', notePath: n.notePath || '' }))
    : (d.noteTitle && d.notePath ? [{ noteTitle: d.noteTitle, notePath: d.notePath }] : []);
  return {
    id: d.id || '',
    text: d.text || '',
    status: d.status || 'active',
    authority: d.authority || (String(d.text || '').toLowerCase().includes('manager') ? 'manager' : 'team'),
    impact: d.impact || 'high',
    date: d.date || '',
    noteTitle: d.noteTitle || '',
    notePath: d.notePath || '',
    takenNotes: taken,
    rawDecision: d,
  };
}

function _buildGroupedRegisterDecisions(projectDecs: CollabDecisionRecord[]): CollabDecisionRecord[] {
  const groupedProjectDecs: CollabDecisionRecord[] = [];
  const groupedByDecisionKey = new Map<string, {
    id: string;
    status: string;
    text: string;
    authority: string;
    impact: string;
    taken: CollabDecisionRecord[];
    linked: CollabDecisionRecord[];
  }>();
  for (const decision of projectDecs) {
    const key = `${decision.status || 'active'}::${(decision.text || '').trim().toLowerCase()}`;
    if (!groupedByDecisionKey.has(key)) {
      groupedByDecisionKey.set(key, {
        id: decision.id || key,
        status: decision.status || 'active',
        text: decision.text || '',
        authority: decision.authority || (String(decision.text || '').toLowerCase().includes('manager') ? 'manager' : 'team'),
        impact: decision.impact || 'high',
        taken: [],
        linked: []
      });
    }
    const bucket = groupedByDecisionKey.get(key)!;
    if (decision.isLinked) bucket.linked.push(decision);
    else bucket.taken.push(decision);
  }

  for (const bucket of groupedByDecisionKey.values()) {
    bucket.taken.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    bucket.linked.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (bucket.linked.length > 0 && bucket.taken.length > 0) {
      const canonical = bucket.taken[0];
      groupedProjectDecs.push({
        ...canonical,
        id: bucket.id,
        status: bucket.status,
        text: bucket.text,
        authority: bucket.authority,
        impact: bucket.impact,
        linkedNotes: bucket.linked,
        takenNotes: bucket.taken
      });
      continue;
    }
    if (bucket.taken.length > 0) {
      bucket.taken.forEach(item => groupedProjectDecs.push({ ...item, id: bucket.id, authority: bucket.authority, impact: bucket.impact, linkedNotes: [], takenNotes: [item] }));
      continue;
    }
    bucket.linked.forEach(item => groupedProjectDecs.push({ ...item, id: bucket.id, authority: bucket.authority, impact: bucket.impact, linkedNotes: [], takenNotes: [] }));
  }

  groupedProjectDecs.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return groupedProjectDecs;
}

function _buildRegisterNoteWeekGroups(projectNotes: CollabNoteRecord[], manualAssocList: Array<string | { id?: string; title?: string; path?: string }>): CollabRegisterNoteWeekGroup[] {
  if (!projectNotes || projectNotes.length === 0) return [];
  const sortedNotes = [...projectNotes].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const today = formatLocalDateValue(new Date());
  const currentWeekKey = typeof getNoteWeekKey === 'function' ? getNoteWeekKey(today).key : '';
  const lastWeekDate = new Date();
  lastWeekDate.setDate(lastWeekDate.getDate() - 7);
  const lastWeekStr = formatLocalDateValue(lastWeekDate);
  const lastWeekKey = typeof getNoteWeekKey === 'function' ? getNoteWeekKey(lastWeekStr).key : '';

  const weekGroupsMap = new Map<string, CollabRegisterNoteWeekGroup>();
  sortedNotes.forEach(n => {
    const weekInfo = (typeof getNoteWeekKey === 'function') ? getNoteWeekKey(n.date || '') : { key: 'unknown', label: n.date || t('common.other') };
    const wKey = weekInfo.key || 'unknown';
    if (!weekGroupsMap.has(wKey)) {
      const label = (typeof getWeekLaneLabel === 'function') ? getWeekLaneLabel(wKey, currentWeekKey, lastWeekKey) : ((weekInfo as { label?: string }).label || wKey);
      weekGroupsMap.set(wKey, { key: wKey, label, notes: [] });
    }
    let summaryHtml = '';
    if (n.summary) {
      summaryHtml = sanitizeUntrustedHtml(n.summary);
    } else if (typeof cachedPreviews !== 'undefined' && cachedPreviews[n.path]) {
      summaryHtml = markdownToHtml(cachedPreviews[n.path]);
    }
    const isManuallyAssoc = manualAssocList.some(an => {
      if (!an) return false;
      const p = typeof an === 'string' ? an : (an.path || an.id);
      return Boolean(p && (p === n.path || p === n.id || (n.title && (typeof an === 'object' && an.title === n.title || p === n.title))));
    });
    weekGroupsMap.get(wKey)!.notes.push({
      id: n.id || '',
      path: n.path || '',
      title: n.title || t('common.untitledNote'),
      date: n.date || '',
      summaryHtml,
      isManuallyAssoc,
      groupTag: n.group_tags?.[0] || '',
      majorTag: n.major_topic_tags?.[0] || '',
      topicTag: n.topic_tags?.[0] || '',
    });
  });
  return Array.from(weekGroupsMap.values());
}

function _buildRegisterViewState(container: HTMLElement, prevScrollTop: number): CollabRegisterViewState {
  refreshDecisionListFromMetadataIfAvailable();
  const decisionSource = [...pendingDecisionsList, ...decisionsList];
  const uncategorizedProjectLabel = t('team.uncategorizedDecisions') || 'Uncategorized';

  const registeredWorkstreams = new Set<string>();
  if (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache && Array.isArray(_topicMemoriesIndexCache.topics)) {
    _topicMemoriesIndexCache.topics.forEach(tm => {
      if (tm && tm.status !== 'archived') {
        const name = tm.topicName || tm.key;
        if (name) registeredWorkstreams.add(name);
      }
    });
  } else if (typeof localStorage !== 'undefined') {
    try {
      const cached = localStorage.getItem('secretary_topic_memories_index_v1');
      if (cached) {
        const parsed = JSON.parse(cached) as TopicMemoryIndex | null;
        if (parsed?.topics && Array.isArray(parsed.topics)) {
          parsed.topics.forEach(tm => {
            if (tm && tm.status !== 'archived') {
              const name = tm.topicName || tm.key;
              if (name) registeredWorkstreams.add(name);
            }
          });
        }
      }
    } catch (_) {}
  }

  if (typeof getKnownWorkstreamsList === 'function') {
    try {
      const allNotesList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) ? notesManifest : []);
      const known = getKnownWorkstreamsList(allNotesList);
      if (Array.isArray(known)) {
        known.forEach(name => {
          if (name && typeof name === 'string' && name.trim()) registeredWorkstreams.add(name.trim());
        });
      }
    } catch (_) {}
  }
  if (typeof settings !== 'undefined' && Array.isArray(settings?.workstreams)) {
    (settings.workstreams as Array<string | { name?: string; status?: string }>).forEach(ws => {
      const name = typeof ws === 'string' ? ws : ws?.name;
      const wsStatus = typeof ws === 'string' ? undefined : ws?.status;
      if (name && wsStatus !== 'archived') registeredWorkstreams.add(String(name).trim());
    });
  }
  if (typeof workstreamsList !== 'undefined' && Array.isArray(workstreamsList)) {
    (workstreamsList as Array<string | { name?: string; status?: string }>).forEach(ws => {
      const name = typeof ws === 'string' ? ws : ws?.name;
      const wsStatus = typeof ws === 'string' ? undefined : ws?.status;
      if (name && wsStatus !== 'archived') registeredWorkstreams.add(String(name).trim());
    });
  }
  for (const dec of decisionSource) {
    if (dec?.workstream) registeredWorkstreams.add(String(dec.workstream).trim());
    if (Array.isArray(dec?.major_topic_tags)) {
      dec.major_topic_tags.forEach(tag => { if (tag) registeredWorkstreams.add(String(tag).trim()); });
    }
  }

  if (typeof WorkstreamMemoryEngine !== 'undefined' && typeof WorkstreamMemoryEngine.getTopicMemoriesCatalog === 'function' && (!registeredWorkstreams.size) && !_isFetchingCatalogForRegistry) {
    _isFetchingCatalogForRegistry = true;
    WorkstreamMemoryEngine.getTopicMemoriesCatalog().then((catalog) => {
      _isFetchingCatalogForRegistry = false;
      if (Array.isArray(catalog) && catalog.length > 0) {
        const containerEl = getTeamPanelElement();
        if (containerEl && containerEl.style.display !== 'none' && activeCollabView === 'registry') {
          if (typeof renderTeamPanel === 'function') {
            renderTeamPanel();
          } else {
            _refreshTeamPanelRegisterView();
          }
        }
      }
    }).catch(() => {
      _isFetchingCatalogForRegistry = false;
    });
  }

  const decisionsByMajor = new Map<string, CollabDecisionRecord[]>();
  decisionsByMajor.set(uncategorizedProjectLabel, []);
  registeredWorkstreams.forEach(name => decisionsByMajor.set(name, []));

  for (const dec of decisionSource) {
    const majors = (dec?.major_topic_tags || []).map(x => String(x || '').trim()).filter(Boolean);
    let matchedAny = false;
    for (const major of majors) {
      if (decisionsByMajor.has(major)) {
        decisionsByMajor.get(major)!.push(dec);
        matchedAny = true;
      }
    }
    for (const wsName of registeredWorkstreams) {
      if (!majors.includes(wsName) && typeof doesItemMatchWorkstream === 'function' && doesItemMatchWorkstream(dec, wsName)) {
        const list = decisionsByMajor.get(wsName);
        if (list && !list.includes(dec)) {
          list.push(dec);
          matchedAny = true;
        }
      }
    }
    if (!matchedAny) {
      decisionsByMajor.get(uncategorizedProjectLabel)!.push(dec);
    }
  }

  const allMajors = Array.from(registeredWorkstreams).sort((a, b) => {
    const idxA = workstreamCustomOrder.indexOf(a);
    const idxB = workstreamCustomOrder.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    const isPinnedA = favoriteRegistryProjects.has(a) || (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics?.find(tm => tm.topicName === a || tm.key === a)?.pinned);
    const isPinnedB = favoriteRegistryProjects.has(b) || (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics?.find(tm => tm.topicName === b || tm.key === b)?.pinned);
    if (isPinnedA && !isPinnedB) return -1;
    if (!isPinnedA && isPinnedB) return 1;
    return a.localeCompare(b);
  });

  if (!selectedRegistryProject || (selectedRegistryProject !== REGISTRY_ALL_PROJECTS_KEY && selectedRegistryProject !== REGISTRY_OTHER_PROJECTS_KEY && !allMajors.includes(selectedRegistryProject))) {
    selectedRegistryProject = allMajors[0] || REGISTRY_OTHER_PROJECTS_KEY;
  }

  const isOther = selectedRegistryProject === REGISTRY_OTHER_PROJECTS_KEY;
  if (isOther && activeWorkstreamSubTab === 'overview') {
    activeWorkstreamSubTab = 'decisions';
  }

  let currentWsMemory: TopicMemoryRecord | null = (typeof getMajorTopicMemorySync === 'function') ? getMajorTopicMemorySync(selectedRegistryProject) : null;
  if (!currentWsMemory && typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics) {
    currentWsMemory = (_topicMemoriesIndexCache.topics.find(tm => tm.topicName === selectedRegistryProject || tm.key === selectedRegistryProject) as TopicMemoryRecord | undefined) || null;
  }

  let projectDecisions: CollabDecisionRecord[] = [];
  if (selectedRegistryProject === REGISTRY_OTHER_PROJECTS_KEY) {
    projectDecisions = decisionsByMajor.get(uncategorizedProjectLabel) || [];
  } else if (selectedRegistryProject === REGISTRY_ALL_PROJECTS_KEY) {
    projectDecisions = decisionSource;
  } else {
    projectDecisions = decisionSource.filter(d => doesItemMatchWorkstream(d, selectedRegistryProject, currentWsMemory));
    if (projectDecisions.length === 0) {
      projectDecisions = decisionsByMajor.get(selectedRegistryProject) || [];
    }
  }

  let projectNotes: CollabNoteRecord[] = [];
  const allNotesList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) ? notesManifest : []);
  if (selectedRegistryProject === REGISTRY_OTHER_PROJECTS_KEY) {
    projectNotes = allNotesList.filter(n => !(n.major_topic_tags || []).some(tag => allMajors.includes(tag)));
  } else {
    projectNotes = allNotesList.filter(n => doesItemMatchWorkstream(n, selectedRegistryProject, currentWsMemory));
  }

  let projectTasks: CollabTodoRecord[] = [];
  const allTasksList = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : ((typeof todosList !== 'undefined' && Array.isArray(todosList)) ? todosList : []);
  if (selectedRegistryProject === REGISTRY_OTHER_PROJECTS_KEY) {
    projectTasks = allTasksList.filter(tsk => !(tsk.major_topic_tags || []).some(tag => allMajors.includes(tag)));
  } else {
    projectTasks = allTasksList.filter(tsk => doesItemMatchWorkstream(tsk, selectedRegistryProject, currentWsMemory));
  }

  let projectMeetingsData: { upcoming: CollabPlannerEventRecord[]; past: CollabPlannerEventRecord[]; all?: CollabPlannerEventRecord[]; suggestions?: WorkstreamSuggestedMeeting[] } = { upcoming: [], past: [] };
  if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.getWorkstreamMeetings) {
    projectMeetingsData = WorkstreamMemoryEngine.getWorkstreamMeetings(selectedRegistryProject, { memory: currentWsMemory });
  }

  const manualAssocList = Array.isArray(currentWsMemory?.associatedNotes) ? currentWsMemory.associatedNotes : [];
  const groupedProjectDecs = _buildGroupedRegisterDecisions(projectDecisions);

  const topicName = selectedRegistryProject;

  return {
    allMajors: allMajors.map(major => ({
      name: major,
      isPinned: Boolean(favoriteRegistryProjects.has(major) || (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics?.find(tm => tm.topicName === major || tm.key === major)?.pinned)),
      decisionCount: (decisionsByMajor.get(major) || []).length,
    })),
    selectedProject: selectedRegistryProject,
    isOther,
    isWorkstreamLoading: Boolean(isWorkstreamLoading),
    workstreamLoadingName: workstreamLoadingName || '',
    activeSubTab: (activeWorkstreamSubTab || 'overview') as CollabRegisterSubTab,
    prevScrollTop,
    tasks: projectTasks.map(tItem => ({
      id: tItem.id || tItem.title || 'chk',
      title: tItem.title || tItem.text || t('team.taskFallback'),
      completed: tItem.priority === 'Done',
      dueDate: tItem.dueDate || '',
    })),
    noteCount: projectNotes.length,
    hasManualNotes: manualAssocList.length > 0,
    noteWeekGroups: _buildRegisterNoteWeekGroups(projectNotes, manualAssocList),
    upcomingMeetingsCount: projectMeetingsData.upcoming.length,
    decisionsTotalCount: projectDecisions.length,
    rawProjectDecisions: projectDecisions.map(_serializeRegisterDecisionItem),
    groupedDecisions: groupedProjectDecs.map(_serializeRegisterDecisionItem),
    searchQuery: registrySearchQuery,
    statusFilter: registryStatusFilter,
    authorityFilter: registryAuthorityFilter,
    impactFilter: registryImpactFilter,
    viewMode: registryViewMode as CollabRegisterDecisionViewMode,
    onSelectProject: (projectKey) => {
      selectedRegistryProject = projectKey;
      renderRegisterView(container);
    },
    onReorderWorkstreams: (newOrder) => {
      saveWorkstreamOrder(newOrder);
      renderRegisterView(container);
    },
    onOpenCreateWorkstream: () => openCreateWorkstreamModal(),
    onSubTabChange: (tabKey) => {
      activeWorkstreamSubTab = tabKey;
    },
    onSearchQueryChange: (q) => {
      registrySearchQuery = q;
    },
    onStatusFilterChange: (status) => {
      registryStatusFilter = status;
    },
    onAuthorityFilterChange: (authority) => {
      registryAuthorityFilter = authority;
    },
    onViewModeChange: (mode) => {
      registryViewMode = mode;
    },
    onOpenNewProposedDecision: () => openNewProposedDecisionDialog(),
    onToggleTaskCompleted: (taskId, completed) => {
      const task = projectTasks.find(tItem => (tItem.id || tItem.title || 'chk') === taskId);
      if (!task) return;
      if (completed) setTodoDoneById(task.id);
      else reopenTodoById(task.id, task.originalPriority);
    },
    onDeassociateTask: (taskIdOrTitle) => {
      deassociateTaskFromWorkstream(selectedRegistryProject, taskIdOrTitle);
    },
    onAssociateNote: () => openAssociateNoteModal(selectedRegistryProject),
    onClearManualNotes: async () => {
      if (typeof getMajorTopicMemory === 'function' && typeof saveMajorTopicMemory === 'function') {
        const mem = await getMajorTopicMemory(selectedRegistryProject, { skipAutoArchive: true });
        if (mem) {
          await saveMajorTopicMemory(selectedRegistryProject, { ...mem, associatedNotes: [] });
          toast(`${t('workstream.manualNotesClearedToast') || 'Manual note associations cleared!'}`);
          _refreshTeamPanelRegisterView();
        }
      }
    },
    onOpenNote: (notePath) => {
      if (notePath) openDecisionNoteOverlay(notePath);
    },
    onDeassociateNote: (notePathOrId) => {
      deassociateNoteFromWorkstream(selectedRegistryProject, notePathOrId);
    },
    onEditDecision: (rawDecision) => {
      openEditDecisionModal(rawDecision as CollabDecisionRecord);
    },
    onValidateDecision: (decIdOrText) => {
      promoteProposedDecisionToActive(decIdOrText);
    },
    onCreateTodoFromDecision: (decText) => {
      createTodoFromDecision(decText);
    },
    onCopyDecisionLink: (decIdOrText) => {
      copyDecisionHashLink(decIdOrText);
    },
    onCopyDecisionText: (decText) => {
      copyDecisionToClipboard(decText);
    },
    onDeleteDecision: (rawDecision) => {
      deleteDecisionItem(rawDecision as CollabDecisionRecord);
    },
    onPersistKanbanStatus: (rawDecision, decIdOrText, newStatus) => {
      persistKanbanDecisionStatus(rawDecision as CollabDecisionRecord, decIdOrText, newStatus);
    },
    loadWorkstreamHeader: () => topicName === REGISTRY_ALL_PROJECTS_KEY
      ? null
      : _withWorkstreamMemory(topicName, currentWsMemory, memory => _buildWorkstreamHeaderState(topicName, memory)),
    loadWorkstreamOverview: () => topicName === REGISTRY_ALL_PROJECTS_KEY || isOther
      ? null
      : _withWorkstreamMemory(topicName, currentWsMemory, memory => _buildWorkstreamOverviewState(topicName, memory)),
    loadWorkstreamMeetings: () => _withWorkstreamMemory(topicName, currentWsMemory, memory =>
      _buildWorkstreamMeetingsState(topicName, memory, projectMeetingsData)),
    workstreamChat: _buildWorkstreamChatState(topicName, allMajors),
  };
}

function renderRegisterView(container: HTMLElement | null) {
  let prevScrollTop = 0;
  const existingUnified = getRegisterUnifiedToolbarElement();
  if (existingUnified) {
    prevScrollTop = existingUnified.scrollTop;
  }

  if (
    collabStoreBridge &&
    typeof collabStoreBridge.syncRegisterView === 'function' &&
    container &&
    container.id === 'collab-team-layout-host'
  ) {
    collabStoreBridge.syncRegisterView(_buildRegisterViewState(container, prevScrollTop));
  }
}

// ── Workstream AI Copilot Tab View ──

interface WorkstreamPromptOptions {
  langInfo?: { code: string; name: string };
  allMajors?: string[];
  todosList?: CollabTodoRecord[];
  decisionsList?: CollabDecisionRecord[];
  activeDec?: CollabDecisionRecord[];
  activeTasks?: CollabTodoRecord[];
  meetingsData?: { upcoming: CollabPlannerEventRecord[]; past: CollabPlannerEventRecord[] };
}

function buildWorkstreamSystemPrompt(topicName: string, memory: TopicMemoryRecord = {}, options: WorkstreamPromptOptions = {}): string {
  const isOther = (topicName === REGISTRY_OTHER_PROJECTS_KEY);
  const langInfo = options.langInfo || { code: 'en', name: 'English' };

  if (isOther) {
    const allMajors = options.allMajors || (typeof decisionsByMajor !== 'undefined' ? Array.from(Object.keys(decisionsByMajor)).filter(k => k !== uncategorizedProjectLabel) : []);
    const rawTodos = options.todosList || (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest) ? todosManifest : []);
    const allDec = options.decisionsList || (typeof getAllMetadataDecisionEntries === 'function' ? getAllMetadataDecisionEntries() : []);

    const activeTasks = rawTodos.filter(t => t.priority !== 'Done');
    const uncategorizedTasks = activeTasks.filter(t => !(t.major_topic_tags || []).some(tag => allMajors.includes(tag)));
    const uncategorizedDecisions = (Array.isArray(allDec) ? allDec : []).filter(d => ((d.status || 'active') === 'active' || d.status === 'proposed') && !(d.major_topic_tags || []).some(tag => allMajors.includes(tag)));

    const workstreamsSummary = allMajors.map(wsName => {
      const wsMemory: TopicMemoryRecord = (typeof getMajorTopicMemorySync === 'function' ? getMajorTopicMemorySync(wsName) : null) || {};
      const wsTasks = activeTasks.filter(t => (t.major_topic_tags || []).includes(wsName));
      const wsMilestones = (wsMemory.activeMilestones || []).map(m => typeof m === 'string' ? m : (m as { title?: string })?.title || '');
      return {
        name: wsName,
        summary: wsMemory.oneSentenceSummary || wsMemory.summary || 'No summary registered',
        openTaskCount: wsTasks.length,
        topTasks: wsTasks.slice(0, 5),
        milestones: wsMilestones
      };
    });

    const totalOpenTasks = activeTasks.length;

    return `You are the Executive Portfolio Secretary AI Copilot. Your primary mission and purpose is to review all active workstreams, synthesize cross-workstream status, analyze remaining work across all workstreams and uncategorized items, and provide a comprehensive executive overview of remaining work, priorities, and potential bottlenecks.

You possess full access to all workstreams and remaining deliverables across the organization:

1. WORKSTREAM PORTFOLIO OVERVIEW (${workstreamsSummary.length} Workstreams):
${workstreamsSummary.map(ws => `• [${ws.name}] - Scope: ${ws.summary} | Remaining Tasks: ${ws.openTaskCount} | Milestones: ${ws.milestones.join(', ') || 'None'}`).join('\n') || 'No active workstreams'}

2. REMAINING WORK BREAKDOWN BY WORKSTREAM:
${workstreamsSummary.map(ws => `• ${ws.name} (${ws.openTaskCount} remaining tasks):\n` + (ws.topTasks.map(t => `  - ${t.title}${t.dueDate ? ' (Due: ' + t.dueDate + ')' : ''}`).join('\n') || '  - No open tasks')).join('\n') || 'None'}

3. UNCATEGORIZED / OTHER REMAINING WORK (${uncategorizedTasks.length} tasks, ${uncategorizedDecisions.length} decisions):
• Active Uncategorized Tasks:
${uncategorizedTasks.slice(0, 10).map(t => '  - ' + t.title + (t.dueDate ? ' (Due: ' + t.dueDate + ')' : '')).join('\n') || '  - None'}
• Active Uncategorized Decisions:
${uncategorizedDecisions.slice(0, 5).map(d => '  - [' + (d.status || 'active') + '] ' + (d.text || d.title)).join('\n') || '  - None'}

4. TOTAL REMAINING WORK SUMMARY:
• Total Open Tasks across organization: ${totalOpenTasks}
• Total Workstreams: ${workstreamsSummary.length}

EXCELLENCE & INTERACTION DIRECTIVES:
- MANDATORY LANGUAGE DIRECTIVE: You MUST formulate your entire response in ${langInfo.name}.
- Deliver crisp, executive-grade portfolio analysis, clear workstream progress review, remaining work estimate, and actionable priorities.
- If cross-workstream alignment or review is needed, proactively suggest scheduling a strategic meeting specifying attendees and agenda.
- When proposing a meeting, append a strict JSON block at the very end of your reply enclosed in \`\`\`json and \`\`\` with this exact schema:
{
  "suggestedMeetings": [
    {
      "title": "Meeting title in ${langInfo.name}",
      "targetParticipants": ["Name 1", "Name 2"],
      "durationMinutes": 30,
      "reason": "Strategic rationale in ${langInfo.name}",
      "agenda": ["Point 1", "Point 2", "Point 3"]
    }
  ]
}`;
  }

  const activeDec = (options.activeDec || []).filter(d => (d.status || 'active') === 'active' || (d.status === 'proposed'));
  const activeTasks = options.activeTasks || [];
  const meetingsData = options.meetingsData || { upcoming: [], past: [] };

  return `You are the dedicated Secretary AI Copilot and Executive Chief of Staff for the Workstream "${topicName}".
You possess full access to the strategic scope, decision log, open threads, active deliverables, and calendar events for this workstream:

1. WORKSTREAM SCOPE & BOUNDARIES:
${memory.summary || 'Not specified'}

2. KEY FACTS & CONTEXT (${(memory.keyFacts || []).length}):
${(memory.keyFacts || []).map(f => '- ' + f).join('\n') || 'None logged'}

3. ACTIVE MILESTONES & GOALS:
${(memory.activeMilestones || []).map(m => '- ' + (typeof m === 'string' ? m : (m as { title?: string })?.title || '')).join('\n') || 'None'}

4. DECISION REGISTER (${activeDec.length}):
${activeDec.map(d => '- [' + (d.status || 'active') + '] ' + (d.text || d.title)).join('\n') || 'None'}

5. OPEN THREADS & BLOCKERS (${(memory.openThreads || []).length}):
${(memory.openThreads || []).map(q => '- ❓ ' + q).join('\n') || 'None'}

6. ACTIVE TASKS & DELIVERABLES (${activeTasks.length}):
${activeTasks.slice(0, 10).map(t => '- ' + t.title + (t.dueDate ? ' (Due: ' + t.dueDate + ')' : '')).join('\n') || 'None'}

7. STAKEHOLDERS & COLLABORATORS:
${(memory.participants || []).join(', ') || 'Team'}

8. PLANNER MEETINGS (Upcoming: ${meetingsData.upcoming.length}, Past: ${meetingsData.past.length}):
${meetingsData.upcoming.slice(0, 5).map(e => '- [' + e.date + ' ' + (e.startTime || '') + '] ' + e.title + ' (Attendees: ' + (e.collaborators || []).join(', ') + ')').join('\n') || 'No upcoming meetings scheduled'}

EXCELLENCE & INTERACTION DIRECTIVES:
- MANDATORY LANGUAGE DIRECTIVE: You MUST formulate your entire response in ${langInfo.name}.
- Deliver crisp, executive-grade, structured analyses, sharp strategic clarity, and directly actionable solutions.
- If an open question, milestone, or blocker requires multi-stakeholder alignment, proactively suggest scheduling a strategic meeting specifying attendees and an itemized agenda.
- When proposing a meeting, append a strict JSON block at the very end of your reply enclosed in \`\`\`json and \`\`\` with this exact schema:
{
  "suggestedMeetings": [
    {
      "title": "Meeting title in ${langInfo.name}",
      "targetParticipants": ["Name 1", "Name 2"],
      "durationMinutes": 30,
      "reason": "Strategic rationale in ${langInfo.name}",
      "agenda": ["Point 1", "Point 2", "Point 3"]
    }
  ]
}`;
}

if (typeof window !== 'undefined') {
  cbWin().buildWorkstreamSystemPrompt = buildWorkstreamSystemPrompt;
}

/** Split a copilot reply into its text and the meetings it proposes as JSON. */
function _parseCopilotReply(reply: string, parsedReply?: { suggestedMeetings?: WorkstreamSuggestedMeeting[] } | null) {
  const match = reply.match(/```(?:json)?\s*(\{[\s\S]*?"suggestedMeetings"[\s\S]*?\})\s*```/i) ||
    reply.match(/(\{\s*"suggestedMeetings"[\s\S]*\})\s*$/i);
  let meetings = parsedReply?.suggestedMeetings;
  if (match && !Array.isArray(meetings)) {
    try {
      meetings = JSON.parse(match[1]).suggestedMeetings;
    } catch (_e) {
      console.warn('Could not read the meetings suggested by the copilot');
    }
  }
  return {
    content: match ? reply.replace(match[0], '').trim() : reply,
    suggestedMeetings: Array.isArray(meetings) ? meetings : []
  };
}

function _getCopilotLanguage(sampleText: string): { code: string; name: string } {
  const preferred = settings?.ai?.language;
  const appLang = settings?.language || 'en';
  let lang = appLang;
  if (preferred && preferred !== 'auto') lang = preferred;
  else if (typeof detectTextLanguage === 'function') lang = detectTextLanguage(sampleText, appLang);
  const code = String(lang).toLowerCase().split('-')[0];
  const name = APP_LANGUAGE_NAMES[code];
  return name ? { code, name } : { code: 'en', name: 'English' };
}

async function _requestCopilotReply(topicName: string, allMajors: string[], chat: WorkstreamChatData): Promise<WorkstreamChatMessage> {
  const memory: TopicMemoryRecord = _latestWorkstreamMemory(topicName) ||
    (await getMajorTopicMemory(topicName, { skipAutoArchive: true })) || {};
  const allDecisions = typeof getAllMetadataDecisionEntries === 'function' ? getAllMetadataDecisionEntries() : decisionsList;
  const decisions = Array.isArray(allDecisions) ? allDecisions : [];
  const todos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : [];
  const question = chat.messages[chat.messages.length - 1]?.content || '';

  const systemPrompt = buildWorkstreamSystemPrompt(topicName, memory, {
    activeDec: decisions.filter(d => ['active', 'proposed'].includes(d.status || 'active')),
    activeTasks: todos.filter(todo => todo.priority !== 'Done'),
    meetingsData: WorkstreamMemoryEngine.getWorkstreamMeetings(topicName, { memory }),
    langInfo: _getCopilotLanguage(`${topicName} ${memory.summary || ''} ${question}`),
    allMajors,
    todosList: todos,
    decisionsList: decisions
  });
  const res = await LLMService.chat?.([
    { role: 'system', content: systemPrompt },
    ...chat.messages.slice(-6).map(m => ({ role: m.role, content: m.content }))
  ], { reasoningEffort: chat.thinkingEffort });

  return {
    id: 'msg-' + Date.now(),
    role: 'assistant',
    timestamp: new Date().toISOString(),
    ..._parseCopilotReply(res?.reply || t('workstream.copilotEmptyReply'), res?.parsed)
  };
}

function _buildWorkstreamChatState(topicName: string, allMajors: string[]): WorkstreamChatState {
  const isPortfolio = topicName === REGISTRY_OTHER_PROJECTS_KEY;
  let displayName = topicName;
  if (isPortfolio) displayName = t('workstream.otherTab');
  else if (topicName === REGISTRY_ALL_PROJECTS_KEY) displayName = t('team.filterAll');

  // An answer can arrive after another workspace was opened.
  const storage = typeof StorageAPI !== 'undefined' ? StorageAPI : null;
  const load = storage?.startLoad?.();
  const saveChat = async (chat: WorkstreamChatData) => {
    if (!storage?.isWorkspaceLeft?.(load)) await WorkstreamMemoryEngine.saveWorkstreamChat(topicName, chat);
  };

  return {
    topicName,
    displayName,
    isPortfolio,
    isAiReady: typeof LLMService !== 'undefined' && typeof LLMService.isSetup === 'function' && LLMService.isSetup(),
    loadChat: async () => {
      let saved: WorkstreamChatData | null = null;
      try {
        saved = await WorkstreamMemoryEngine.loadWorkstreamChat(topicName);
      } catch (err) {
        console.warn('Could not load workstream chat history:', err);
      }
      return { messages: saved?.messages || [], thinkingEffort: saved?.thinkingEffort || 'medium' };
    },
    saveChat,
    onClearChat: async (chat) => {
      await saveChat(chat);
      toast(t('common.cleared'));
    },
    requestReply: async (chat) => {
      try {
        return await _requestCopilotReply(topicName, allMajors, chat);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        toast(`${t('common.error')}: ${errMsg}`, true);
        return null;
      }
    },
    onSchedule: (suggestion) => openScheduleMeetingModal(suggestion, topicName)
  };
}

// ── Workstream Meetings Tab View & Helpers ──

async function getMeetingLinkedNotes(meetingEvent: CollabPlannerEventRecord | null | undefined, topicName = '') {
  const rawPlanner = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const liveEvt: Partial<CollabPlannerEventRecord> = rawPlanner.find(e => e && e.id === meetingEvent?.id) || meetingEvent || {};

  const candidateIds = new Set<string>();
  if (liveEvt.noteId) candidateIds.add(String(liveEvt.noteId).trim());
  if (Array.isArray(liveEvt.linkedNoteIds)) {
    liveEvt.linkedNoteIds.forEach(id => {
      if (id) candidateIds.add(String(id).trim());
    });
  }
  if (liveEvt.notePath) candidateIds.add(String(liveEvt.notePath).trim());

  if (liveEvt.linkedPrepEventId) {
    const prepEvt = rawPlanner.find(e => e && e.id === liveEvt.linkedPrepEventId);
    if (prepEvt) {
      if (prepEvt.noteId) candidateIds.add(String(prepEvt.noteId).trim());
      if (Array.isArray(prepEvt.linkedNoteIds)) {
        prepEvt.linkedNoteIds.forEach(id => {
          if (id) candidateIds.add(String(id).trim());
        });
      }
      if (prepEvt.notePath) candidateIds.add(String(prepEvt.notePath).trim());
    }
  }

  const manifestList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];
  const resolvedNotes: CollabNoteRecord[] = [];

  candidateIds.forEach(cand => {
    if (!cand) return;
    const lower = cand.toLowerCase();
    const found = manifestList.find(n => {
      if (!n) return false;
      return String(n.id).toLowerCase() === lower ||
             String(n.path || '').toLowerCase() === lower ||
             String(n.path || '').toLowerCase().endsWith('/' + lower) ||
             String(n.path || '').toLowerCase().endsWith(lower) ||
             String(n.title || '').toLowerCase() === lower;
    });
    if (found && !resolvedNotes.some(rn => rn.path === found.path)) {
      resolvedNotes.push(found);
    }
  });

  // Fallback: Check if notes in manifest have matching eventId or same date + topic/title
  if (resolvedNotes.length === 0 && liveEvt.date) {
    const dateMatches = manifestList.filter(n => n && n.date === liveEvt.date);
    dateMatches.forEach(n => {
      const nTitle = String(n.title || '').toLowerCase();
      const eTitle = String(liveEvt.title || '').toLowerCase();
      const ws = String(topicName || '').toLowerCase();
      const nMajors = (n.major_topic_tags || []).map(t => String(t).toLowerCase());
      if (n.eventId === liveEvt.id || n.linkedEventId === liveEvt.id || (eTitle && nTitle.includes(eTitle)) || (ws && (nTitle.includes(ws) || nMajors.includes(ws)))) {
        if (!resolvedNotes.some(rn => rn.path === n.path)) {
          resolvedNotes.push(n);
        }
      }
    });
  }

  // Read contents of resolved notes
  const noteTexts: string[] = [];
  for (const n of resolvedNotes) {
    if (n && n.path && typeof StorageAPI !== 'undefined' && StorageAPI.readNoteContent) {
      try {
        const rawHtml = await StorageAPI.readNoteContent(n.path);
        let plain = '';
        if (typeof turndownService !== 'undefined') {
          plain = turndownService.turndown(rawHtml);
        } else if (rawHtml) {
          if (typeof stripHtmlTags === 'function') {
            plain = stripHtmlTags(rawHtml).replace(/\s{2,}/g, ' ').trim();
          } else {
            let str = rawHtml;
            let prev;
            do {
              prev = str;
              str = str.replace(/<[^>]+>/g, ' ');
            } while (str !== prev);
            plain = str.replace(/[<>]/g, '').replace(/\s{2,}/g, ' ').trim();
          }
        }
        if (plain) {
          noteTexts.push(`### Note: ${n.title || 'Untitled'} (${n.date || ''})\n${plain}`);
        }
      } catch (_e) {}
    }
  }

  return {
    notes: resolvedNotes,
    combinedText: noteTexts.join('\n\n---\n\n') || liveEvt.description || ''
  };
}

function _findLinkedNotes(candidateIds: Array<string | undefined | null>): CollabNoteRecord[] {
  const manifestList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];
  const found = new Set<CollabNoteRecord>();
  candidateIds.forEach(candidate => {
    const id = String(candidate || '').trim().toLowerCase();
    if (!id) return;
    const note = manifestList.find(n => n && (
      String(n.id).toLowerCase() === id ||
      String(n.path || '').toLowerCase().endsWith(id) ||
      String(n.title || '').toLowerCase() === id
    ));
    if (note) found.add(note);
  });
  return [...found];
}

function _buildWorkstreamMeetingItem(meeting: CollabPlannerEventRecord, rawPlanner: CollabPlannerEventRecord[], today: string): WorkstreamMeetingItem {
  const event = rawPlanner.find(pe => pe && pe.id && pe.id === meeting.id) || meeting;
  const hasPrep = Boolean(event.linkedPrepEventId) ||
    rawPlanner.some(pe => pe && pe.type === 'prep' && pe.prepForEventId === event.id);
  const linkedNotes = _findLinkedNotes([
    event.noteId,
    ...(Array.isArray(event.linkedNoteIds) ? event.linkedNoteIds : []),
    event.notePath
  ]);
  return {
    key: _workstreamMeetingKey(meeting),
    title: event.title || '',
    date: event.date || '',
    startTime: event.startTime || '',
    endTime: event.endTime || '',
    summary: event.description || (Array.isArray(event.agenda) ? event.agenda.join(' · ') : ''),
    status: String(event.date || '') < today ? 'past' : (hasPrep ? 'prepReady' : 'prepNeeded'),
    collaborators: [...new Set([...(event.collaborators || []), ...(event.collaboratorIds || [])])],
    linkedNotes: linkedNotes.map(n => ({ path: n.path, title: n.title || t('common.note') })),
    rawEvent: event
  };
}

function _workstreamMeetingKey(meeting: CollabPlannerEventRecord): string {
  return String(meeting.id || `${meeting.date}_${meeting.startTime}_${meeting.title}`);
}

/** Group a workstream's meetings by ISO week, newest first. */
function _groupWorkstreamMeetingsByWeek(meetings: CollabPlannerEventRecord[]) {
  const rawPlanner = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const today = formatLocalDateValue(new Date());
  const lastWeek = new Date();
  lastWeek.setDate(lastWeek.getDate() - 7);
  const currentWeekKey = getNoteWeekKey(today).key;
  const lastWeekKey = getNoteWeekKey(formatLocalDateValue(lastWeek)).key;

  const weeks = new Map<string, { key: string; label: string; meetings: WorkstreamMeetingItem[] }>();
  [...meetings]
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.startTime || '').localeCompare(a.startTime || ''))
    .forEach(meeting => {
      const { key } = getNoteWeekKey(meeting.date || '');
      if (!weeks.has(key)) {
        weeks.set(key, { key, label: getWeekLaneLabel(key, currentWeekKey, lastWeekKey), meetings: [] });
      }
      weeks.get(key)!.meetings.push(_buildWorkstreamMeetingItem(meeting, rawPlanner, today));
    });
  return [...weeks.values()];
}

/** Append a suggestion's context to the planned meeting it refers to; false if that meeting is gone. */
async function _applySuggestedContext(suggestion: WorkstreamSuggestedMeeting): Promise<boolean> {
  const events = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const wantedTitle = (suggestion.existingMeetingTitle || '').toLowerCase();
  const event = (suggestion.existingMeetingId && events.find(e => e.id === suggestion.existingMeetingId)) ||
    (wantedTitle && events.find(e => (e.title || '').toLowerCase() === wantedTitle));
  if (!event) {
    toast(t('planner.eventNotFound'), true);
    return false;
  }

  const agenda = Array.isArray(suggestion.agenda) ? suggestion.agenda : [];
  const context = [
    suggestion.proposedContext ? `\nContext: ${suggestion.proposedContext}` : '',
    agenda.length > 0 ? `\nAgenda:\n${agenda.map(a => `- ${a}`).join('\n')}` : ''
  ].filter(Boolean).join('\n');
  changePlannerEvent(event, { description: `${event.description || ''}\n${context}`.trim() });
  touchPlannerEvents();
  if (typeof StorageAPI !== 'undefined' && StorageAPI.writePlanner) {
    await StorageAPI.writePlanner({ events });
  }
  toast(t('workstream.contextAppliedSuccess'));
  return true;
}

function _buildWorkstreamMeetingsState(
  topicName: string,
  memory: TopicMemoryRecord,
  projectMeetingsData: { upcoming?: CollabPlannerEventRecord[]; past?: CollabPlannerEventRecord[]; all?: CollabPlannerEventRecord[]; suggestions?: WorkstreamSuggestedMeeting[] } | null | undefined
): WorkstreamMeetingsState {
  const provided = projectMeetingsData?.all ||
    [...(projectMeetingsData?.upcoming || []), ...(projectMeetingsData?.past || [])];
  const meetings = [...new Map(
    provided.filter(m => m && (m.id || m.title)).map(m => [_workstreamMeetingKey(m), m])
  ).values()];
  const suggestions = [memory.suggestedMeetings, projectMeetingsData?.suggestions]
    .find(list => Array.isArray(list) && list.length > 0) || null;

  return {
    topicName,
    participants: memory.participants || [],
    meetingCount: meetings.length,
    weekGroups: _groupWorkstreamMeetingsByWeek(meetings),
    suggestions,
    requestSuggestions: async () => (await WorkstreamMemoryEngine.suggestWorkstreamMeetingsWithAI(topicName, {
      memory: _latestWorkstreamMemory(topicName) || memory,
      forceRefresh: true
    })) || [],
    onRemoveSuggestion: async (suggestion) => {
      const latest = (await getMajorTopicMemory(topicName, { skipAutoArchive: true })) || memory;
      const removed = JSON.stringify(suggestion);
      await saveMajorTopicMemory(topicName, {
        ...latest,
        suggestedMeetings: (latest.suggestedMeetings || []).filter(s => JSON.stringify(s) !== removed)
      });
    },
    onApplyContext: _applySuggestedContext,
    onSchedule: (suggestion) => openScheduleMeetingModal(suggestion, topicName),
    onOpenMeeting: (meeting) => {
      if (typeof openPlanEventModal === 'function') openPlanEventModal(meeting.rawEvent as CollabPlannerEventRecord);
    },
    onSyncMeeting: (meeting) => openPostMeetingSyncModal(meeting.rawEvent as CollabPlannerEventRecord, topicName),
    onPrepareMeeting: (meeting) => openMeetingPrepBriefingModal(meeting.rawEvent as CollabPlannerEventRecord, topicName),
    onOpenNote: (path) => openDecisionNoteOverlay(path),
    onOpenPlanner: () => {
      if (typeof switchTab === 'function') switchTab('planner');
    }
  };
}

// ── Meeting Prep & Agenda Briefing Modal ──

interface PrepBriefingPayload {
  title?: string;
  date?: string;
  objective?: string;
  participants?: string[];
  talkingPoints?: string[];
  decisionsToValidate?: string[];
  criticalTasksOrRisks?: string[];
}

async function openMeetingPrepBriefingModal(meetingEvent: CollabPlannerEventRecord, topicName: string) {
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  let rawBriefing: PrepBriefingPayload | null = null;
  // The planner can be loaded again while the briefing is written, which replaces its events.
  const getLiveEvent = () => plannerEvents.find(e => e && e.id === meetingEvent.id) || meetingEvent;
  const persistPlanner = async () => {
    if (typeof savePlanner === 'function') await savePlanner();
    else if (typeof StorageAPI !== 'undefined' && StorageAPI.writePlanner) await StorageAPI.writePlanner({ events: plannerEvents });
  };

  const onCopyAgenda = () => {
    const b = rawBriefing;
    if (!b) return;
    const agendaText = `${t('workstream.agendaHeading')}: ${meetingEvent.title || t('team.meetingLabel')}
${t('workstream.meetingObjective')}: ${b.objective || ''}

${t('workstream.agendaPoints')}:
${(b.talkingPoints || []).map((p, i) => `${i + 1}. ${p}`).join('\n')}

${t('workstream.decisionsToMake')}:
${(b.decisionsToValidate || []).map(d => `- ${d}`).join('\n')}
`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(agendaText);
      toast(t('common.copied') || 'Ordre du jour copié !');
    }
  };

  const onInjectPlannerDesc = async () => {
    const b = rawBriefing;
    if (!b) return;
    const agendaDesc = `${t('workstream.meetingObjective')}: ${b.objective || ''}\n\n${t('workstream.agendaHeading')}:\n${(b.talkingPoints || []).map((p, i) => `${i + 1}. ${p}`).join('\n')}`;
    const liveEvent = getLiveEvent();
    changePlannerEvent(liveEvent, { description: (liveEvent.description ? liveEvent.description + '\n\n' : '') + agendaDesc });
    await persistPlanner();
    toast(t('workstream.agendaInjectedToast') || 'Description du Planner mise à jour !');
    bridge.closeMeetingPrepBriefingModal();
  };

  const onInjectPrepNote = () => withNoteWindow(createPrepNote);

  const createPrepNote = async () => {
    const b = rawBriefing;
    if (!b) return;
    const prepNoteHtml = `<h1>Prep: ${escH(meetingEvent.title || t('team.meetingLabel'))}</h1>
<p><strong>Workstream:</strong> ${escH(topicName)}</p>
<p><strong>${escH(t('omnibar.sectionDateTime'))}:</strong> ${escH(meetingEvent.date || '')} (${escH(meetingEvent.startTime || '')} - ${escH(meetingEvent.endTime || '')})</p>
<p><strong>${escH(t('planner.collaborators'))}:</strong> ${escH((b.participants || []).join(', ') || t('team.teamRole'))}</p>

<h2>${escH(t('workstream.meetingObjective'))}</h2>
<p>${escH(b.objective || '')}</p>

<h2>${escH(t('workstream.agendaPoints'))}</h2>
<ul>
  ${(b.talkingPoints || []).map(p => `<li>${escH(p)}</li>`).join('\n  ')}
</ul>

<h2>${escH(t('workstream.decisionsToMake'))}</h2>
<ul>
  ${(b.decisionsToValidate || []).map(d => `<li>${escH(d)}</li>`).join('\n  ')}
</ul>

<h2>${escH(t('workstream.risksToWatch'))}</h2>
<ul>
  ${(b.criticalTasksOrRisks || []).map(r => `<li>${escH(r)}</li>`).join('\n  ')}
</ul>

<h2>${escH(t('workstream.sessionNotes'))}</h2>
<p><em>${escH(t('workstream.sessionNotesHint'))}</em></p>
`;

    const noteId = (typeof generateNoteId === 'function') ? generateNoteId() : ('note-' + Date.now());
    const notePath = (typeof getCanonicalNotePath === 'function') ? getCanonicalNotePath(noteId) : `raw/notes/${noteId}.html`;

    const noteEntry: CollabNoteRecord = {
      id: noteId,
      path: notePath,
      title: t('planner.prepTitle', { title: meetingEvent.title || t('team.meetingLabel') }),
      date: meetingEvent.date || formatLocalDateValue(new Date()),
      group_tags: [],
      major_topic_tags: [topicName],
      topic_tags: ['Prep', t('team.meetingLabel')],
      summary: `<p>${escH(t('workstream.meetingObjective'))}: ${escH(b.objective || '')}</p>`,
      mainHTML: prepNoteHtml
    };

    try {
      await StorageAPI.writeNoteContent(notePath, buildNewNoteHTML(noteEntry));
      upsertManifest(noteEntry);
      await saveManifest({ force: true });

      const liveEvent = getLiveEvent();
      changePlannerEvent(liveEvent, {
        linkedNoteIds: normalizePlannerLinkedNoteIds([noteId, ...getPlannerEventLinkedNoteIds(liveEvent)], noteId),
        noteId,
      });
      await persistPlanner();

      toast(t('workstream.agendaInjectedToast') || 'Note de préparation créée et liée à la réunion !');
      bridge.closeMeetingPrepBriefingModal();

      if (typeof openNoteOverlay === 'function') {
        openNoteOverlay(notePath);
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      toast(t('workstream.prepNoteFailed', { error: errMsg }), true);
    }
  };

  bridge.openMeetingPrepBriefingModal({
    status: 'loading',
    briefing: null,
    onCopyAgenda,
    onInjectPlannerDesc,
    onInjectPrepNote
  });

  try {
    if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.generateMeetingAgendaWithAI) {
      rawBriefing = (await WorkstreamMemoryEngine.generateMeetingAgendaWithAI(topicName, meetingEvent)) as PrepBriefingPayload | null;
    }
  } catch (e) {
    console.error('Error generating agenda briefing:', e);
  }

  if (!rawBriefing) {
    bridge.updateMeetingPrepBriefingModal({ status: 'error', errorMessage: t('workstream.briefingFailed') });
    return;
  }

  bridge.updateMeetingPrepBriefingModal({
    status: 'ready',
    briefing: {
      title: meetingEvent.title || rawBriefing.title || '',
      date: meetingEvent.date || rawBriefing.date || '',
      startTime: meetingEvent.startTime || '',
      endTime: meetingEvent.endTime || '',
      participants: rawBriefing.participants || [],
      objective: rawBriefing.objective || '',
      talkingPoints: rawBriefing.talkingPoints || [],
      decisionsToValidate: Array.isArray(rawBriefing.decisionsToValidate) ? rawBriefing.decisionsToValidate : [],
      criticalTasksOrRisks: Array.isArray(rawBriefing.criticalTasksOrRisks) ? rawBriefing.criticalTasksOrRisks : []
    }
  });
}

// ── Schedule Meeting Modal ──

async function openScheduleMeetingModal(suggestion: WorkstreamSuggestedMeeting | null | undefined, topicName: string) {
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  const toMins = (tStr: string) => {
    if (typeof timeToMinutes === 'function') return timeToMinutes(tStr);
    const parts = String(tStr || '').split(':').map(Number);
    return (parts[0] || 0) * 60 + (parts[1] || 0);
  };

  const toTimeStr = (mins: number) => {
    if (typeof minutesToTime === 'function') return minutesToTime(mins);
    const clamped = Math.max(0, Math.min(1439, Math.round(mins)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  const formatDisplayDate = (dStr: string) => {
    try {
      const d = new Date(dStr + 'T00:00:00');
      const lang = (typeof settings !== 'undefined' && settings?.language) || document.documentElement.lang || 'en';
      return d.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' });
    } catch (_e) {
      return dStr;
    }
  };

  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (tomorrow.getDay() === 6) tomorrow.setDate(tomorrow.getDate() + 2);
  else if (tomorrow.getDay() === 0) tomorrow.setDate(tomorrow.getDate() + 1);

  const todayStr = formatLocalDateValue(today);
  const tomorrowStr = formatLocalDateValue(tomorrow);

  const durationMins = parseInt(String(suggestion?.durationMinutes ?? ''), 10) || 30;
  let initialStartMins = 600;

  if (typeof PlannerEngine !== 'undefined' && typeof PlannerEngine.findAvailableGaps === 'function') {
    const gaps = PlannerEngine.findAvailableGaps(tomorrowStr);
    if (gaps && gaps.length > 0) {
      initialStartMins = toMins(gaps[0].startTime || '10:00');
    }
  }

  bridge.openScheduleMeetingModal({
    topicName,
    todayStr,
    tomorrowStr,
    initialTitle: suggestion?.title || topicName,
    initialDate: tomorrowStr,
    initialStartMins,
    initialDurationMins: durationMins,
    initialParticipants: (suggestion?.targetParticipants || []).join(', '),
    initialAgenda: Array.isArray(suggestion?.agenda) ? suggestion.agenda.join('\n') : (suggestion?.reason || ''),
    getDayEvents: (dateStr) => {
      const rawEvents = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
      return rawEvents
        .filter(e => e && e.date === dateStr && !(e.type === 'ooo' && e.allDay))
        .map((e, idx) => ({
          id: String(e.id || `evt-${idx}`),
          title: e.title || '',
          startTime: e.startTime || '09:00',
          endTime: e.endTime || toTimeStr(toMins(e.startTime || '09:00') + 30)
        }));
    },
    formatDisplayDate,
    onConfirm: async ({ title, dateStr, startTime, durationMins: dur, hasPrep, prepDurationMins, participantsRaw, agendaRaw }) => {
      const parts = String(participantsRaw || '').split(',').map(s => s.trim()).filter(Boolean);
      const agendaText = String(agendaRaw || '').trim();
      const startMins = toMins(startTime);
      const endTime = toTimeStr(startMins + dur);

      const newMeetingEvt: EventDraft<CollabPlannerEventRecord> = {
        id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        type: 'call',
        title,
        date: dateStr,
        startTime,
        endTime,
        duration: dur,
        description: agendaText,
        workstream: topicName,
        major_topic_tags: [topicName],
        collaborators: parts,
        collaboratorIds: parts
      };

      const newEvents: CollabPlannerEventRecord[] = [];
      if (hasPrep) {
        const prepStartTime = toTimeStr(Math.max(0, startMins - prepDurationMins));
        const prepEvt: CollabPlannerEventRecord = {
          id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
          type: 'prep',
          title: t('planner.prepTitle', { title }),
          date: dateStr,
          startTime: prepStartTime,
          endTime: startTime,
          duration: prepDurationMins,
          description: `${t('workstream.prepDescription', { title })}\n${t('workstream.agendaHeading')}:\n${agendaText}`,
          workstream: topicName,
          major_topic_tags: [topicName],
          prepForEventId: newMeetingEvt.id,
          collaborators: parts,
          collaboratorIds: parts
        };
        newMeetingEvt.linkedPrepEventId = prepEvt.id;
        newEvents.push(prepEvt);
      }

      newEvents.push(newMeetingEvt);
      addPlannerEvents(...newEvents);

      if (typeof savePlanner === 'function') await savePlanner();
      else if (typeof StorageAPI !== 'undefined' && StorageAPI.writePlanner) await StorageAPI.writePlanner({ events: plannerEvents });
      if (typeof renderPlanner === 'function') renderPlanner();

      if (suggestion && topicName && typeof getMajorTopicMemory === 'function' && typeof saveMajorTopicMemory === 'function') {
        try {
          const mem = await getMajorTopicMemory(topicName, { skipAutoArchive: true });
          if (mem && Array.isArray(mem.suggestedMeetings) && mem.suggestedMeetings.length > 0) {
            const updatedSug = mem.suggestedMeetings.filter(s => s && s.title !== suggestion.title);
            await saveMajorTopicMemory(topicName, { ...mem, suggestedMeetings: updatedSug });
          }
        } catch (_e) {}
      }

      toast(t('workstream.meetingScheduledToast') || 'Réunion planifiée avec succès dans le Planner !');
      bridge.closeScheduleMeetingModal();
      _refreshTeamPanelRegisterView();
    }
  });
}

// ── Post-Meeting Sync Modal ──

async function openPostMeetingSyncModal(meetingEvent: CollabPlannerEventRecord | null | undefined, topicName: string) {
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  const rawPlanner = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const liveEvt: Partial<CollabPlannerEventRecord> = rawPlanner.find(e => e && e.id === meetingEvent?.id) || meetingEvent || {};

  let resThreads: string[] = [];
  let valDecisions: string[] = [];
  let newFacts: string[] = [];
  let newTasks: Array<string | { title: string; assignee?: string; dueDate?: string }> = [];

  const onApply = async (selected: {
    resolvedThreadIndices: number[];
    validatedDecisionIndices: number[];
    newFactIndices: number[];
    newTaskIndices: number[];
  }) => {
    try {
      const memory = (typeof getMajorTopicMemory === 'function') ? await getMajorTopicMemory(topicName, { skipAutoArchive: true }) : null;
      if (!memory) return;

      const checkedThreads = selected.resolvedThreadIndices.map(i => resThreads[i]);
      if (checkedThreads.length > 0 && Array.isArray(memory.openThreads)) {
        memory.openThreads = memory.openThreads.filter(th => !checkedThreads.some(ct => String(th).toLowerCase().includes(String(ct).toLowerCase()) || String(ct).toLowerCase().includes(String(th).toLowerCase())));
      }

      const checkedDecisions = selected.validatedDecisionIndices.map(i => valDecisions[i]);
      if (checkedDecisions.length > 0 && Array.isArray(memory.decisions)) {
        memory.decisions = memory.decisions.map(d => {
          if (checkedDecisions.some(cd => String(d.text).toLowerCase().includes(String(cd).toLowerCase()))) {
            return { ...d, status: 'active' };
          }
          return d;
        });
      }

      const checkedFacts = selected.newFactIndices.map(i => newFacts[i]);
      if (checkedFacts.length > 0) {
        memory.keyFacts = [...(memory.keyFacts || []), ...checkedFacts];
      }

      if (typeof saveMajorTopicMemory === 'function') {
        await saveMajorTopicMemory(topicName, memory);
      }

      const checkedTasks = selected.newTaskIndices.map(i => newTasks[i]);
      if (checkedTasks.length > 0 && typeof todosManifest !== 'undefined') {
        const addedTodos: CollabTodoRecord[] = checkedTasks.map(taskObj => {
          const taskTitle = typeof taskObj === 'string' ? taskObj : taskObj.title;
          return {
            id: 'todo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
            title: taskTitle,
            completed: false,
            workstream: topicName,
            major_topic_tags: [topicName],
            owner: typeof taskObj === 'string' ? '' : (taskObj.assignee || ''),
            dueDate: typeof taskObj === 'string' ? '' : (taskObj.dueDate || '')
          };
        });
        addTodos(...addedTodos);
        await saveTodosManifest();
      }

      toast(t('workstream.syncSuccessToast') || 'Mémoire du workstream mise à jour avec succès !');
      bridge.closePostMeetingSyncModal();
      _refreshTeamPanelRegisterView();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e);
      toast(t('workstream.syncFailed', { error: errMsg }), true);
    }
  };

  bridge.openPostMeetingSyncModal({ status: 'loading', data: null, onApply });

  const linkedData = await getMeetingLinkedNotes(liveEvt as CollabPlannerEventRecord, topicName);
  const noteText = linkedData.combinedText || liveEvt.description || liveEvt.title || '';

  let syncResult: PostMeetingSyncData | null = null;
  try {
    if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.syncPostMeetingWithAI) {
      syncResult = await WorkstreamMemoryEngine.syncPostMeetingWithAI(topicName, liveEvt as CollabPlannerEventRecord, noteText);
    }
  } catch (e) {
    console.error('Post meeting sync error:', e);
  }

  if (!syncResult) {
    bridge.updatePostMeetingSyncModal({ status: 'error', errorMessage: t('workstream.noUsableNotes') });
    return;
  }

  resThreads = Array.isArray(syncResult.resolvedThreads) ? syncResult.resolvedThreads : [];
  valDecisions = Array.isArray(syncResult.validatedDecisions) ? syncResult.validatedDecisions : [];
  newFacts = Array.isArray(syncResult.newFacts) ? syncResult.newFacts : [];
  newTasks = Array.isArray(syncResult.newTasks) ? syncResult.newTasks : [];

  bridge.updatePostMeetingSyncModal({
    status: 'ready',
    data: {
      meetingTitle: liveEvt.title || t('team.meetingLabel'),
      linkedNotes: (linkedData.notes || []).map(n => ({ title: n.title || n.path, path: n.path })),
      resolvedThreads: resThreads,
      validatedDecisions: valDecisions,
      newFacts,
      newTasks: newTasks.map(tk => (typeof tk === 'string' ? { title: tk } : { title: tk.title, assignee: tk.assignee, dueDate: tk.dueDate }))
    }
  });
}



function updateDecisionStatus(decIdOrText: string, newStatus: string) {
  let found = pendingDecisionsList.find(d => (d.id && d.id === decIdOrText) || d.text === decIdOrText);
  if (found) {
    found.status = newStatus;
    touchCollabData();
  } else {
    found = decisionsList.find(d => (d.id && d.id === decIdOrText) || d.text === decIdOrText);
    if (found) {
      pendingDecisionsList = [{ ...found, status: newStatus }, ...pendingDecisionsList];
    }
  }
  if (typeof toast === 'function') {
    const statusLabels: Record<string, string> = {
      active: t('team.filterActive') || 'Active',
      proposed: t('team.filterProposed') || 'Proposée',
      superseded: t('team.filterSuperseded') || 'Remplacée'
    };
    toast(t('team.decisionStatusUpdated', { status: statusLabels[newStatus] || newStatus }) || `Statut mis à jour : ${statusLabels[newStatus] || newStatus}`);
  }
  const container = getCollabLayoutHostElement();
  if (container) renderRegisterView(container);
}
cbWin().updateDecisionStatus = updateDecisionStatus;

// Persist a status change coming from the decision kanban.
// Note-backed decisions are written to their note file(s) (source of truth) and mirrored into the
// in-memory metadata buffer so the registry reflects the change instead of overwriting it on re-render.
async function persistKanbanDecisionStatus(rawDec: unknown, decIdOrText: string, newStatus: string) {
  const dec = rawDec as CollabDecisionRecord | null | undefined;
  const decisionText = (dec && dec.text) ? dec.text : decIdOrText;
  const notePaths: string[] = [];
  if (dec) {
    for (const n of [...(dec.takenNotes || []), ...(dec.linkedNotes || [])]) {
      if (n && n.notePath && !notePaths.includes(n.notePath)) notePaths.push(n.notePath);
    }
    if (!notePaths.length && dec.notePath) notePaths.push(dec.notePath);
  }

  if (notePaths.length && typeof updateDecisionStatusInFile === 'function') {
    for (const p of notePaths) {
      try {
        await updateDecisionStatusInFile(p, decisionText, newStatus);
        // Mirror the change into the metadata buffer so refreshDecisionListFromMetadataIfAvailable()
        // (called at the top of renderRegisterView) surfaces the new status rather than the old one.
        const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(p) : null;
        if (meta && Array.isArray(meta.decisions) && typeof upsertMeta === 'function') {
          const updated = meta.decisions.map(d =>
            String(d.text || '').trim() === String(decisionText || '').trim()
              ? { ...d, status: newStatus }
              : d);
          upsertMeta({ ...meta, decisions: updated, decisionsReady: true });
        }
      } catch (e) {
        console.error('Failed to persist decision status from kanban:', p, e);
      }
    }
    if (typeof toast === 'function') {
      const statusLabels: Record<string, string> = {
        active: t('team.filterActive') || 'Active',
        proposed: t('team.filterProposed') || 'Proposée',
        superseded: t('team.filterSuperseded') || 'Remplacée'
      };
      toast(t('team.decisionStatusUpdated', { status: statusLabels[newStatus] || newStatus }) || `Statut mis à jour : ${statusLabels[newStatus] || newStatus}`);
    }
    _refreshTeamPanelRegisterView();
  } else {
    // Registry-only (non note-backed) decision: fall back to the in-memory update path.
    updateDecisionStatus(decIdOrText, newStatus);
  }
}
cbWin().persistKanbanDecisionStatus = persistKanbanDecisionStatus;

async function createSyncNoteForCollaborator(name: string) {
  const col = collaboratorsMap[name] || { agenda: [], delegations: [] };
  const dateStr = formatLocalDateValue(new Date());
  const lang = typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en');
  
  const strings = {
    agendaPoints: t('team.syncNote.agendaPoints', { lang, fallback: "Agenda / Points to Discuss" }),
    discuterPointsEnCours: t('team.syncNote.discuterPointsEnCours', { lang, fallback: "Discuss points in progress with" }),
    suiviTachesDeleguees: t('team.syncNote.suiviTachesDeleguees', { lang, fallback: "Follow-up on Delegated Tasks (Waiting For)" }),
    suiviTask: t('team.syncNote.suiviTask', { lang, fallback: "Follow-up on task" }),
    meetingNotes: t('team.syncNote.meetingNotes', { lang, fallback: "Meeting Notes" })
  };

  // Format agenda items checklist
  let agendaMarkdown = '';
  if (col.agenda.length === 0) {
    agendaMarkdown = `- [ ] ${strings.discuterPointsEnCours} @${name}\n`;
  } else {
    for (const item of col.agenda) {
      agendaMarkdown += `- [ ] @${name} ${item.text} (ref: [[${item.noteTitle}]])\n`;
    }
  }

  const pendingDel = col.delegations.filter(d => (d.status || '').toLowerCase() !== 'done');
  
  // Also collect active delegated tasks from todosManifest
  const manifestDelTodos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest))
    ? todosManifest.filter(t => t && t.priority !== 'Done' && (
        (t.owner && t.owner.toLowerCase() === name.toLowerCase()) ||
        (t.ownerId && t.ownerId.toLowerCase() === name.toLowerCase()) ||
        (t.delegatedTo && t.delegatedTo.toLowerCase() === name.toLowerCase()) ||
        (t.delegatedToColleagueId && t.delegatedToColleagueId.toLowerCase() === name.toLowerCase())
      ))
    : [];

  let delegationMarkdown = '';
  if (pendingDel.length > 0 || manifestDelTodos.length > 0) {
    delegationMarkdown = `\n# ${strings.suiviTachesDeleguees}\n`;
    for (const item of pendingDel) {
      delegationMarkdown += `- [ ] ${strings.suiviTask} @${name}: ${item.text} (ref: [[${item.noteTitle}]])\n`;
    }
    for (const tItem of manifestDelTodos) {
      const returnDateInfo = tItem.dueDate ? ` (Expected: ${tItem.dueDate})` : '';
      const latestUpdate = (Array.isArray(tItem.updates) && tItem.updates.length > 0)
        ? ` [${tItem.updates[tItem.updates.length - 1].type}: ${tItem.updates[tItem.updates.length - 1].text}]`
        : '';
      delegationMarkdown += `- [ ] ${strings.suiviTask} @${name}: ${tItem.title}${returnDateInfo}${latestUpdate}\n`;
    }
  }
  
  const content = `# ${strings.agendaPoints}\n${agendaMarkdown}${delegationMarkdown}\n# ${strings.meetingNotes}\n- \n`;
  
  // Prefill and open the new note dialog
  const draft = newNoteDraftRepository;
  draft.set('title', `Sync Point @${name}`);
  draft.set('date', dateStr);
  draft.set('group', 'Sync');
  draft.set('topic', name);
  draft.set('content', content);
  openAppModal('modal-new-note');

  // Update preview
  showMdTab('write');
}


export function installCollabModule(): void {
  collaborativeDataCache = {};
  collaboratorsMap = {};
  activeCollabSubTab = 'registry';
  collabSearchQuery = '';
  activeCollabView = 'org';
  selectedRegistryProject = '';
  expandedCollaborators = new Set();
  collabManagerSelection = new Set();
  teamManagerPaneOpen = true;
  decisionProjectsPaneOpen = true;
  _teamTodosLoadingRefreshTimer = null;
  activeTeamGroupTab = '__all__';
  activeTeamManagerTab = 'collaborators';
  teamPlannerPaneOpen = true;
  teamGroupInputMode = null;
  teamGroupInputValue = '';
  teamTabDragGroupId = null;
  teamGroupManagerDragId = null;
  _colleaguesSaveTimer = null;
  _isFetchingCatalogForRegistry = false;
  try { teamManagerPaneOpen = (localStorage.getItem('secretaryTeamManagerPaneOpen') || '1') === '1'; } catch (e) {}
  try { decisionProjectsPaneOpen = (localStorage.getItem('secretaryDecisionProjectsPaneOpen') || '1') === '1'; } catch (e) {}
  try { teamPlannerPaneOpen = (localStorage.getItem('secretaryTeamPlannerPaneOpen') || '1') === '1'; } catch (e) {}
  orgZoomLevel = 1.0;
  try {
    const savedZoom = localStorage.getItem('secretaryOrgZoomLevel');
    if (savedZoom) orgZoomLevel = parseFloat(savedZoom);
  } catch (e) {}
  orgScrollLeft = 0;
  orgScrollTop = 0;
  orgHasStoredScrollPosition = false;
  isRestoringScroll = false;
  try {
    const savedLeft = localStorage.getItem('secretaryOrgScrollLeft');
    const savedTop = localStorage.getItem('secretaryOrgScrollTop');
    if (savedLeft !== null && savedTop !== null) {
      orgScrollLeft = parseFloat(savedLeft);
      orgScrollTop = parseFloat(savedTop);
      orgHasStoredScrollPosition = true;
    }
  } catch (e) {}

  const g: Record<string, unknown> = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : (globalThis as unknown as Record<string, unknown>);
  const stateBindings: Array<[string, () => unknown, (v: unknown) => void]> = [
    ['collaborativeDataCache', () => collaborativeDataCache, (v) => { collaborativeDataCache = v as Record<string, CollabCacheEntry>; }],
    ['collaboratorsMap', () => collaboratorsMap, (v) => { collaboratorsMap = v as Record<string, CollaboratorMapRecord>; }],
    ['activeCollabSubTab', () => activeCollabSubTab, (v) => { activeCollabSubTab = v as string; }],
    ['collabSearchQuery', () => collabSearchQuery, (v) => { collabSearchQuery = v as string; }],
    ['activeCollabView', () => activeCollabView, (v) => { activeCollabView = v as CollabViewMode; }],
    ['selectedRegistryProject', () => selectedRegistryProject, (v) => { selectedRegistryProject = v as string; }],
    ['expandedCollaborators', () => expandedCollaborators, (v) => { expandedCollaborators = v as Set<string>; }],
    ['collabManagerSelection', () => collabManagerSelection, (v) => { collabManagerSelection = v as Set<string>; }],
    ['teamManagerPaneOpen', () => teamManagerPaneOpen, (v) => { teamManagerPaneOpen = v as boolean; }],
    ['decisionProjectsPaneOpen', () => decisionProjectsPaneOpen, (v) => { decisionProjectsPaneOpen = v as boolean; }],
    ['activeTeamGroupTab', () => activeTeamGroupTab, (v) => { activeTeamGroupTab = v as string; }],
    ['activeTeamManagerTab', () => activeTeamManagerTab, (v) => { activeTeamManagerTab = v as string; }],
    ['workstreamCustomOrder', () => workstreamCustomOrder, (v) => { workstreamCustomOrder = v as string[]; }],
    ['favoriteRegistryProjects', () => favoriteRegistryProjects, (v) => { favoriteRegistryProjects = v as Set<string>; }],
    ['teamPlannerPaneOpen', () => teamPlannerPaneOpen, (v) => { teamPlannerPaneOpen = v as boolean; }],
  ];
  for (const [name, getter, setter] of stateBindings) {
    Object.defineProperty(globalThis, name, { get: getter, set: setter, configurable: true });
    if (typeof window !== 'undefined' && (window as unknown) !== globalThis) {
      Object.defineProperty(window, name, { get: getter, set: setter, configurable: true });
    }
  }

  const exportsObj: Record<string, unknown> = {
    REGISTRY_ALL_PROJECTS_KEY,
    COLLEAGUES_DB_PATH,
    COLLEAGUES_MIGRATION_MARKER_PATH,
    refreshDecisionListFromMetadataIfAvailable,
    toggleTeamManagerPane,
    toggleDecisionProjectsPane,
    toggleTeamPlannerPane,
    isTodoDataStillHydrating,
    scheduleTeamTodosLoadingRefresh,
    normalizeCollaboratorKey,
    getDefaultMeLabel,
    normalizeColleagueLabel,
    toColleagueSlug,
    generateColleagueId,
    looksLikeSyntheticColleagueToken,
    _colleagueLabelScore,
    pickPreferredColleagueLabel,
    scheduleColleaguesDbSave,
    ensureColleaguesDbShape,
    getTeamDisplayName,
    reindexColleaguesDb,
    getColleagueManagerId,
    getColleagueSecondManagerId,
    getSecondManagerReports,
    setColleagueSecondManager,
    buildSecondManagerState,
    getColleagueManagerChain,
    getColleaguePeers,
    getColleagueDirects,
    isColleagueImportant,
    getUltimateManagerId,
    getAllColleagueRecords,
    normalizePlannerCollaboratorIds,
    pruneUnusedAutoCreatedColleagues,
    getPlannerCollaboratorLabelsByIds,
    getColleagueLabelById,
    resolveColleagueId,
    buildCanonicalColleagueSet,
    dedupeColleaguesWorkspaceData,
    saveColleaguesDb,
    mergeLegacyCollaboratorsIntoDb,
    loadColleaguesDb,
    migrateCollaboratorReferencesToIds,
    ensureColleaguesWorkspaceReady,
    getAppSettingsRef,
    extractPlannerCollaborators,
    comparePlannerEventsByStart,
    getUpcomingCollaboratorPlannerEvents,
    getPlannerSeriesInfo,
    getPlannerEventLinkedNote,
    openNoteFromCollaborator,
    assignTaskToCollaborator,
    getCollaboratorAliasMap,
    getCollaboratorLabelsMap,
    getCollaboratorLabels,
    setCollaboratorLabels,
    addCollaboratorLabel,
    removeCollaboratorLabel,
    renameCollaboratorLabel,
    getCollaboratorRegistryState,
    getCollaboratorRegistryKeySet,
    setCollaboratorRegistryKeys,
    markCollaboratorRegistryInitialized,
    addCollaboratorsToRegistry,
    collectCollaboratorBootstrapCandidates,
    ensureCollaboratorRegistryBootstrapped,
    normalizeCollaboratorHiddenAgainstRegistry,
    getCollaboratorHiddenSet,
    saveCollaboratorSettings,
    getCollaboratorDisplayName,
    getAllKnownCollaboratorNames,
    isCollaboratorHidden,
    setCollaboratorsHidden,
    getVisibleCollaboratorNames,
    hideCollaborator,
    unhideCollaborator,
    getTeamGroupsState,
    saveTeamGroupsState,
    getTeamGroupById,
    normalizeTeamGroupsUiState,
    createTeamGroup,
    renameTeamGroup,
    setTeamGroupHidden,
    deleteTeamGroup,
    moveTeamGroupBefore,
    getCollaboratorGroupIds,
    isCollaboratorInGroup,
    addCollaboratorToGroup,
    removeCollaboratorFromGroup,
    removeCollaboratorFromAllGroups,
    getVisibleTeamGroups,
    getCollaboratorsForActiveTeamGroup,
    registerContextMenuCloser,
    onTeamGroupTabContextMenu,
    highlightTextMatch,
    getTeamBossInfo,
    createTeamCombobox,
    _getTeamAssignPreviewInfo,
    _applyTeamAssignment,
    _mountTeamAssignCombobox,
    showTeamAssignDialog,
    _buildCollaboratorCardContextActions,
    onCollaboratorCardContextMenu,
    indexCollaborativeData,
    updateNoteInCollabIndex,
    normalizeDecisionText,
    isMeaningfulDecisionText,
    isValidMentionPrefix,
    parseMentionAt,
    extractCollaboratorsFromEditorMarkdown,
    parseNoteContentForCollab,
    rebuildCollaborativeAggregates,
    doesNoteMatchWorkstreamTags,
    formatTagGroupSummary,
    detectTagGroupHierarchy,
    renderTeamPanel,
    saveOrgState,
    _buildOrgNodeCardData,
    _buildOrgTreeNodeData,
    _buildOrgViewState,
    renderOrgView,
    getTeamManagedBy,
    _getTeamSettingsLeaderOptions,
    _createColleagueQuickForTeam,
    _saveTeamSettingsChanges,
    showTeamSettingsModal,
    _buildMeViewState,
    renderMeView,
    getWsIcon,
    saveWorkstreamOrder,
    openDecisionNoteOverlay,
    copyDecisionToClipboard,
    copyDecisionHashLink,
    toggleFavoriteProject,
    promoteProposedDecisionToActive,
    openNewProposedDecisionDialog,
    openExportDecisionsModal,
    confirmExportDecisions,
    exportDecisionsAsMarkdown,
    exportDecisionsAsJSON,
    exportDecisionsAsCSV,
    _decisionNotePaths,
    _decisionModalAssocNoteEntries,
    openEditDecisionModal,
    _decisionNoteTitle,
    _decisionModalNoteLinks,
    _syncDecisionModalNotes,
    _searchDecisionModalNotes,
    _addDecisionModalNote,
    _removeDecisionModalNote,
    _openDecisionModalNote,
    saveDecisionFromModal,
    deleteDecisionItem,
    highlightDecisionFromHash,
    createTodoFromDecision,
    REGISTRY_OTHER_PROJECTS_KEY,
    _getCollabOverlaysBridge,
    _stripWorkstreamHtml,
    _getWorkstreamNotesSource,
    _toWorkstreamNotePreview,
    _buildWorkstreamHierarchyNotice,
    _suggestWorkstreamTags,
    _refreshTeamPanelRegisterView,
    openCreateWorkstreamModal,
    openWorkstreamSynthesisModal,
    _saveWorkstreamScratchpad,
    openEditScratchpadModal,
    getKnownWorkstreamTags,
    setupWorkstreamSelectionTagEditor,
    openAssignTagModal,
    isFullTopicMemory,
    openDeleteWorkstreamModal,
    _withWorkstreamMemory,
    _latestWorkstreamMemory,
    _buildWorkstreamHeaderState,
    WORKSTREAM_POINT_KINDS,
    _readWorkstreamPoints,
    _workstreamPointText,
    _buildWorkstreamTagGroupItem,
    _buildWorkstreamOverviewState,
    _associateNoteWithWorkstream,
    openAssociateNoteModal,
    deassociateNoteFromWorkstream,
    deassociateDecisionFromWorkstream,
    deassociateTaskFromWorkstream,
    doesItemMatchWorkstream,
    _serializeRegisterDecisionItem,
    _buildGroupedRegisterDecisions,
    _buildRegisterNoteWeekGroups,
    _buildRegisterViewState,
    renderRegisterView,
    buildWorkstreamSystemPrompt,
    _parseCopilotReply,
    _getCopilotLanguage,
    _requestCopilotReply,
    _buildWorkstreamChatState,
    getMeetingLinkedNotes,
    _findLinkedNotes,
    _buildWorkstreamMeetingItem,
    _workstreamMeetingKey,
    _groupWorkstreamMeetingsByWeek,
    _applySuggestedContext,
    _buildWorkstreamMeetingsState,
    openMeetingPrepBriefingModal,
    openScheduleMeetingModal,
    openPostMeetingSyncModal,
    updateDecisionStatus,
    persistKanbanDecisionStatus,
    createSyncNoteForCollaborator,
    registerCollaboratorsFromNoteHTML: g.registerCollaboratorsFromNoteHTML,
    registerCollaboratorsFromEditedMarkdown: g.registerCollaboratorsFromEditedMarkdown,
    openWorkstreamDossier: g.openWorkstreamDossier,
    deleteDecisionFromModal: g.deleteDecisionFromModal,
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== 'undefined') {
      g[k] = v;
      if (typeof globalThis !== 'undefined') {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
