// ── Secretary: Planner Mode ──
// Replaces legacy `js/app-planner.js`.
import { getPlannerPanelWidthStore, plannerStoreBridge } from '../store/plannerStore';
import { parseTimeToMinutes as timeToMinutes } from '../services/dateTime';
import { plannerDialogsStoreBridge } from '../store/plannerDialogsStore';
import {
  closePlannerContextMenuStore,
  openPlannerContextMenuStore,
} from '../store/plannerContextMenuStore';
import { overlaysRepository } from '../store/ui/overlaysRepository';
import type {
  PlannerContinueWorkPayload,
  PlannerContinueWorkSaveValues,
  PlannerContextMenuIcon,
  PlannerContextMenuItem,
  PlannerDeleteConfirmResult,
  PlannerEventCallOption,
  PlannerEventFormValues,
  PlannerEventModalPayload,
  PlannerEventNoteOption,
  PlannerEventPrepSessionItem,
  PlannerEventTodoOption,
  PlannerGridDay,
  PlannerGridEventItem,
  PlannerGridOffHoursZone,
  PlannerGridOooBanner,
  PlannerGridState,
  PlannerGridUnplannedSlot,
  PlannerGridWeekTitle,
  PlannerInspectorAssocRow,
  PlannerInspectorRecurrenceChip,
  PlannerInspectorState,
  PlannerProgressPayload,
  PlannerProgressUpdatePayload,
  PlannerRecurrenceDraft,
  PlannerScopeChoice,
  PlannerSeriesModalPayload,
  PlannerSeriesRuleDraft,
  PlannerSeriesSaveValues,
  PlannerSeriesSessionItem,
  PlannerShellState,
  PlannerSideTodoItem,
  PlannerWorkstreamChipInfo,
} from '../types/secretary';
import { iconHtml } from '../services/iconHtml';

// ─── File-Local Types & Legacy Global Declarations ──────────────────────────

interface PlannerRecurrenceRule {
  enabled?: boolean;
  unit?: 'day' | 'week' | 'month' | 'workdays' | string;
  interval?: number;
  startDate?: string;
  endDate?: string;
  until?: string | null;
  workdaysOnly?: boolean;
  weekdays?: number[];
  monthMode?: 'date' | 'weekday' | string;
  monthlyType?: 'day_of_month' | 'nth_workday' | 'nth_weekday' | string;
  monthlyDay?: number;
  monthlyNth?: number;
  monthlyWeekday?: number;
  endMode?: 'never' | 'after' | 'on' | string;
  count?: number;
  customDates?: string[];
  [key: string]: unknown;
}

interface PlannerEventItem {
  id: string;
  title?: string;
  date: string;
  originalDate?: string;
  isRescheduled?: boolean;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  duration?: number;
  type?: string;
  description?: string;
  notes?: string;
  context?: string;
  location?: string;
  allDay?: boolean;
  autoPlaced?: boolean;
  withWhom?: string;
  todoId?: string;
  linkedTodoIds?: string[];
  noteId?: string;
  noteTemplateId?: string;
  notePath?: string;
  linkedNoteIds?: string[];
  prepNoteId?: string;
  prepForEventId?: string;
  linkedPrepEventId?: string;
  recurrenceId?: string;
  recurrenceRule?: PlannerRecurrenceRule;
  recurrenceExceptions?: string[];
  recurrenceOverrides?: Record<string, Partial<PlannerEventItem>>;
  collaborators?: string[];
  collaboratorIds?: unknown[];
  collaboratorName?: string;
  workstream?: string;
  workstreams?: string[];
  excluded_workstreams?: string[];
  tags?: string[];
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  isDraft?: boolean;
  isProposal?: boolean;
  proposalId?: string;
  _proposalId?: string;
  _isDraft?: boolean;
  _proposalSource?: string;
  _stashId?: string;
  status?: string;
  source?: string;
  originalTimezone?: string;
  timezone?: string;
  completed?: boolean;
  color?: string;
  icsUid?: string;
  [key: string]: unknown;
}

interface PlannerTodoItem {
  id: string;
  title?: string;
  priority?: string;
  originalPriority?: string;
  status?: string;
  dueDate?: string;
  durationMins?: number;
  eisenhowerQuadrant?: string;
  isHighPriority?: boolean;
  owner?: string;
  ownerId?: string;
  askedBy?: string;
  askedById?: string;
  noteId?: string;
  linkedNoteIds?: string[];
  plannerEventId?: string;
  workstream?: string;
  major_topic?: string;
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  context?: string;
  collaborators?: string[];
  [key: string]: unknown;
}

interface PlannerNoteItem {
  id?: string;
  path: string;
  title?: string;
  date?: string;
  modified?: string;
  summary?: string;
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  extra_tags?: string[];
  collaborators?: string[];
  collaboratorIds?: string[];
  plannerEventId?: string;
  workstream?: string;
  workstreams?: string[];
  [key: string]: unknown;
}

interface PlannerProposalItem {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  duration: number;
  type: string;
  description: string;
  context?: string;
  source: string;
  collaborators: string[];
  status: string;
  timezone?: string;
  originalTimezone?: string;
  originalStartTime?: string;
  originalDate?: string;
  originalEndTime?: string;
  isDraft?: boolean;
  collaboratorIds?: unknown[];
  todoId?: string;
  prepForEventId?: string;
  noteId?: string;
  linkedNoteIds?: string[];
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  allDay?: boolean;
  [key: string]: unknown;
}

interface PlannerDraggedEventState {
  type?: 'todo' | 'event' | string;
  id?: string;
  eventId?: string;
  todoId?: string;
  title?: string;
  duration?: number;
  offsetY?: number;
  isClone?: boolean;
  [key: string]: unknown;
}

interface PlannerSeriesBaseline {
  recurrenceId?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  duration?: number;
  type?: string;
  description?: string;
  title?: string;
  noteId?: string;
  linkedNoteIds?: string[];
  linkedTodoIds?: string[];
  collaborators?: string[];
  collaboratorIds?: unknown[];
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  recurrenceRule?: PlannerRecurrenceRule;
  [key: string]: unknown;
}

interface PlannerWindow {
  AIChatController?: typeof AIChatController;
  AppBridge?: typeof AppBridge;
  DailyReviewController?: typeof DailyReviewController;
  PlannerReminderEngine?: typeof PlannerReminderEngine;
  _draggedEventState?: PlannerDraggedEventState | null;
  _getNthWeekdayOfMonth?: typeof _getNthWeekdayOfMonth;
  _getNthWorkdayOfMonth?: typeof _getNthWorkdayOfMonth;
  _getPlannerEventTypeSvg?: (type: string, size?: number) => string;
  _handlePlannerSeriesCardDblClick?: (eventId: string) => void;
  _handlePlannerSeriesNoteClick?: (event: Event | null | undefined, eventId: string) => void;
  _isPlannerWorkday?: (date: Date) => boolean;
  _lastPlannerDropTs?: number;
  _onPlannerWheelSwipe?: (e: WheelEvent) => void;
  _plannerInitialScrollDone?: boolean;
  _plannerOnSideSearchInput?: (val: string) => void;
  _plannerSeriesBaseline?: PlannerSeriesBaseline | null;
  _plannerSetRightPaneWidth?: (w: number) => void;
  _plannerSetSidePriority?: (p: string) => void;
  _renderPlannerSvgIcon?: typeof _renderPlannerSvgIcon;
  _renderPlannerTypeSegmentedControl?: typeof _renderPlannerTypeSegmentedControl;
  _startPlannerEventResize?: typeof _startPlannerEventResize;
  assignPlannerEventToWorkstream?: typeof assignPlannerEventToWorkstream;
  clearPlannerCurrentTimeLineRefresh?: typeof clearPlannerCurrentTimeLineRefresh;
  closePlannerDynamicModal?: typeof closePlannerDynamicModal;
  closePlannerSeriesModal?: typeof closePlannerSeriesModal;
  computePlannerWheelSwipe?: typeof computePlannerWheelSwipe;
  currentPlannerWeekStart?: Date | null;
  deletePlannerSeries?: typeof deletePlannerSeries;
  drawCurrentTimeLine?: typeof drawCurrentTimeLine;
  duplicatePlannerEventById?: typeof duplicatePlannerEventById;
  formatLocalDateValue?: typeof formatLocalDateValue;
  formatPlannerRecurrenceRuleSummary?: typeof formatPlannerRecurrenceRuleSummary;
  getNextWorkingDay?: typeof getNextWorkingDay;
  getPlannerDaysToDisplay?: typeof getPlannerDaysToDisplay;
  getPlannerNoteSavingStageText?: typeof getPlannerNoteSavingStageText;
  getPreviousWorkingDay?: typeof getPreviousWorkingDay;
  handlePlannerDayColDragOver?: typeof handlePlannerDayColDragOver;
  handlePlannerDayColDrop?: typeof handlePlannerDayColDrop;
  handlePlannerEmptyMouseDown?: typeof handlePlannerEmptyMouseDown;
  handlePlannerEventDragStart?: typeof handlePlannerEventDragStart;
  hasPlannerDayGap?: typeof hasPlannerDayGap;
  loadPlanner?: typeof loadPlanner;
  manifest?: PlannerNoteItem[];
  navigatePlannerWeek?: typeof navigatePlannerWeek;
  openNoteOverlay?: typeof openNoteOverlay;
  openPlanEventModal?: typeof openPlanEventModal;
  openPlanEventModalById?: typeof openPlanEventModalById;
  openPlannerLinkedNote?: typeof openPlannerLinkedNote;
  openPlannerSeriesModal?: typeof openPlannerSeriesModal;
  parseLocalDateValue?: typeof parseLocalDateValue;
  plannerEvents?: PlannerEventItem[];
  plannerProposals?: PlannerProposalItem[];
  precreateRecurringEventsForWeek?: typeof precreateRecurringEventsForWeek;
  quickCreateCallAndOpenNote?: typeof quickCreateCallAndOpenNote;
  removePlannerCreatePreview?: typeof removePlannerCreatePreview;
  removeWorkstreamFromPlannerEvent?: typeof removeWorkstreamFromPlannerEvent;
  renderPlanner?: typeof renderPlanner;
  renderPlannerEventsForDayHTML?: typeof renderPlannerEventsForDayHTML;
  renderPlannerInspector?: typeof renderPlannerInspector;
  saveManifest?: typeof saveManifest;
  savePlanner?: typeof savePlanner;
  savePlannerSeriesFromModal?: typeof savePlannerSeriesFromModal;
  schedulePlannerCurrentTimeLineRefresh?: typeof schedulePlannerCurrentTimeLineRefresh;
  selectPlannerEvent?: typeof selectPlannerEvent;
  setPlannerPaneTab?: typeof setPlannerPaneTab;
  setPlannerViewMode?: typeof setPlannerViewMode;
  shouldEventOccurOnDate?: typeof shouldEventOccurOnDate;
  showPlannerBlocCreationProgress?: typeof showPlannerBlocCreationProgress;
  showPlannerEmptyContextMenu?: typeof showPlannerEmptyContextMenu;
  showPlannerEventContextMenu?: typeof showPlannerEventContextMenu;
  showPlannerProposals?: boolean;
  syncFloatingChatContext?: () => void;
  syncPlannerEventTagsToLinkedNote?: typeof syncPlannerEventTagsToLinkedNote;
  syncPlannerModalCreationPreview?: typeof syncPlannerModalCreationPreview;
  tagArrayContains?: (arr: unknown, tag: string) => boolean;
  togglePlannerRightSidebar?: typeof togglePlannerRightSidebar;
  togglePlannerTypeFilter?: typeof togglePlannerTypeFilter;
  updateOrCreatePlannerCreationPreview?: typeof updateOrCreatePlannerCreationPreview;
  [key: string]: unknown;
}

interface PlannerGlobalScope {
  currentPlannerWeekStart?: Date | null;
  getPlannerNoteSavingStageText?: typeof getPlannerNoteSavingStageText;
  _customRecurrenceDates?: string[];
  [key: string]: unknown;
}

const plWin = (): PlannerWindow => window as unknown as PlannerWindow;
const plGlobal = (): PlannerGlobalScope => globalThis as unknown as PlannerGlobalScope;

declare let plannerEvents: PlannerEventItem[];
declare let selectedPlannerEventId: string | null;
declare let currentPlannerWeekStart: Date | null;
declare let plannerViewMode: PlannerShellState['viewMode'];
declare let plannerRightSidebarCollapsed: boolean;
declare let plannerLeftSidebarCollapsed: boolean;
declare let plannerRightPaneWidth: number;
declare let plannerActivePaneTab: string;
declare let plannerDisplayDateOverride: string[] | null | undefined;
declare let plannerInitialFocusDate: string | null | undefined;
declare let plannerProposals: PlannerProposalItem[];
declare let showPlannerProposals: boolean;
declare let _customRecurrenceDates: string[];
declare let _plannerSideSearchQuery: string;
declare let _plannerSidePriorityFilter: string;
declare let _plannerUndoStack: Array<{ description: string; events: PlannerEventItem[] }>;
declare let _plannerRedoStack: Array<{ events: PlannerEventItem[] }>;
declare let _plannerCategoryFilters: Set<string>;
declare let _plannerQuietHoursCollapsed: boolean;
declare let _plannerSelectedEventIds: Set<string>;
declare let _lastProposalsJSON: string;
declare let _lastPlannerFileCheckedAt: number;
declare let _lastPlannerSelfSavedAt: number;
declare let _isPlannerRefreshing: boolean;
declare let _plannerTypeFilter: string | null;
declare let manifest: PlannerNoteItem[];
declare let todosManifest: PlannerTodoItem[];
declare let currentNote: PlannerNoteItem | null | undefined;
declare let activeTab: string;
declare let rootHandle: unknown;

declare const workStartTime: string;
declare const workEndTime: string;
declare const defaultPlannerDuration: number;
declare const plannerWorkingDays: number[];
declare const NOTE_TRANSLATIONS: Record<string, Record<string, string>>;

declare const StorageAPI: {
  getStorageEngine?: () => string;
  hasPlanner?: () => Promise<boolean>;
  readPlanner?: () => Promise<{ events?: PlannerEventItem[] } | null>;
  hasPlannerProposals?: () => Promise<boolean>;
  readPlannerProposals?: () => Promise<{ proposals?: unknown[]; events?: unknown[] } | unknown[]>;
  writeNoteContent: (path: string, content: string) => Promise<void>;
  deleteNoteContent?: (path: string) => Promise<void>;
  _persistNoteTier1?: (...args: unknown[]) => Promise<void>;
  _isProcessingSyncQueue?: boolean;
  _syncQueue?: Set<string>;
  _noteCache?: Map<string, string>;
  [key: string]: unknown;
};

declare const WorkstreamMemoryEngine: {
  getMajorTopicMemory?: (topic: string, opts?: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
  [key: string]: unknown;
};

declare const NoteTemplateManager: {
  getTemplates?: (lang?: string) => Array<{ id: string; name: string; icon?: string }>;
  getTemplateHTML?: (id: string, lang?: string, opts?: Record<string, unknown>) => string;
  [key: string]: unknown;
};

declare const AIChatController: {
  activeSuggestionRoute?: { proposalId?: string; eventId?: string; msgIdx?: number; actIdx?: number; [key: string]: unknown } | null;
  messages?: Array<{ parsed?: { suggested_actions?: Array<{ accepted?: boolean; createdId?: string }> }; [key: string]: unknown }>;
  renderMessages?: () => void;
  saveCurrentConversation?: () => Promise<void>;
  [key: string]: unknown;
};

declare const DailyReviewController: {
  onRoutingSuccess?: (stashId: string) => Promise<void> | void;
  [key: string]: unknown;
};

declare const AppBridge: {
  isElectron?: boolean;
  setProgressBar?: (progress: number) => void;
  notifications?: { show?: (title: string, opts?: Record<string, unknown>) => void };
  [key: string]: unknown;
};

declare const PlannerScheduler: {
  detectCollisions?: (dateStr: string, eventsList?: PlannerEventItem[]) => Map<string, PlannerEventItem[]>;
  [key: string]: unknown;
};

declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string): string;
declare function escA(s: string): string;
declare function jq(val: unknown): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;
declare function showUnsavedChangesDialog(...args: unknown[]): Promise<string>;
declare function broadcastSync(payload: unknown): void;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function getAppLocale(): string;
declare function getWorkingLanguage(): string;
declare function getNoteLanguage(sampleText?: string): string;
declare function stripHtmlTags(html: string): string;
declare function mdToPreviewHTML(md: string): string;
declare function generateNoteId(): string;
declare function getCanonicalNotePath(noteId: string): string;
declare function getNoteById(id: string): PlannerNoteItem | null | undefined;
declare function buildNewNoteHTML(opts: Record<string, unknown>): string;
declare function upsertManifest(entry: PlannerNoteItem): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function openNoteOverlay(path: string, ...args: unknown[]): Promise<void> | void;
declare function closeNoteOverlay(opts?: unknown): Promise<void> | void;
declare function openTodoOverlay(todoId: string, opts?: Record<string, unknown>): Promise<void> | void;
declare function getTodoById(id: string): PlannerTodoItem | null | undefined;
declare function isUserTask(todo: PlannerTodoItem): boolean;
declare function isTodoWip(todo: PlannerTodoItem): boolean;
declare function getTodoQuadrant(todo: PlannerTodoItem): string;
declare function getTodoDueDateInfo(todo: PlannerTodoItem): { label?: string; text?: string; urgent?: boolean; overdue?: boolean; urgencyClass?: string; date?: string; bracket?: string; [key: string]: unknown } | null;
declare function getCleanTaskTitle(todo: PlannerTodoItem): string;
declare function cleanTaskTitleText(title: string): string;
declare function compareTodosByDueDate(a: PlannerTodoItem, b: PlannerTodoItem): number;
declare function saveTodosManifest(opts?: unknown): Promise<void>;
declare function renderFilterChips(): void;
declare function knownTagsForType(type: string): string[];
declare function getKnownWorkstreamsList(notes?: PlannerNoteItem[]): string[];
declare function detectWorkstreamDetailsForNote(note: PlannerNoteItem | Record<string, unknown>, liveTags?: Record<string, unknown> | null): Array<{ name: string; isSelectionGroupMatch?: boolean; matchedRule?: Record<string, unknown> }>;
declare function populateTagEditor(id: string, tags: string[], type: string, onChange?: () => void): void;
declare function readTagEditor(id: string): string[];
declare function populateCollaboratorMultiPicker(containerId: string, ids?: unknown[], opts?: { onChange?: (ids: string[]) => void; [key: string]: unknown }): void;
declare function readCollaboratorMultiPicker(containerId: string): string[];
declare function resolveColleagueId(nameOrId: string, opts?: Record<string, unknown>): string;
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function normalizePlannerCollaboratorIds(idsOrNames: unknown[], optsOrNames?: Record<string, unknown> | string[]): string[];
declare function getPlannerCollaboratorLabelsByIds(ids: unknown[], names?: string[]): string[];
declare function pruneUnusedAutoCreatedColleagues(): boolean;
declare function isAskedByManagerChain(todo: PlannerTodoItem): boolean;
declare function formatTagGroupSummary(rule: Record<string, unknown>): string;
declare function getMostUsedSelectionGroup(topic: string, memory?: Record<string, unknown> | null): { group?: string; major?: string; topic?: string } | null;
declare function formatSelectionGroupForTooltip(rule: Record<string, unknown>): string;
declare function rememberDialogFormState(container: HTMLElement | null | undefined): void;
declare function clearDialogFormState(container: HTMLElement | null | undefined): void;
declare function loadPlanner(): Promise<void>;
declare function savePlanner(): Promise<void>;
declare function getPlannerProposals(): PlannerProposalItem[];
declare function setPlannerProposals(list: PlannerProposalItem[]): void;
declare function loadPlannerProposals(): Promise<void>;
declare function persistPlannerProposals(changes?: PlannerProposalItem[]): Promise<void>;
declare function markPlannerProposalAccepted(proposalId: string): Promise<void>;
declare function discardPlannerDraft(draft: PlannerProposalItem): Promise<void>;
declare function isPlannerProposalInPast(proposal: PlannerProposalItem | null | undefined, now?: Date): boolean;
declare function parsePlannerDuration(val: unknown, fallback?: number | null): number | null;
declare function inferPlannerEventType(title?: string, description?: string): string;
declare function normalizePlannerEventsStrict(events: PlannerEventItem[]): { events: PlannerEventItem[]; mutated: boolean };
declare function getTodoPlannerAssociations(todoId: string): { workSessions: PlannerEventItem[]; meetings: PlannerEventItem[] };
declare function isDateCoveredByOoo(dateStr: unknown, events?: PlannerEventItem[] | null): boolean;
declare function syncTagsBetweenBlocAndNote(evt: PlannerEventItem, note: PlannerNoteItem): Promise<void>;
declare function rebuildIndexHTML(): Promise<void>;
declare function pushPlannerUndoState(desc?: string): void;
declare function undoPlannerAction(): void;
declare function redoPlannerAction(): void;
declare function duplicatePlannerSelectedEvent(): void;
declare function nudgePlannerSelectedEventTime(deltaMins: number): void;
declare function shiftPlannerSelectedEventDay(daysOffset: number): void;
declare function deletePlannerEventWithDissolve(eventId: string): void;
declare function setPlannerEventDuration(eventId: string, durationMins: number): void;
declare function recordPlannerSeriesMoveException(evt: PlannerEventItem | null | undefined, prevDate: string, newDate: string): void;
declare function detectVideoCallUrl(evt: PlannerEventItem | null | undefined): string | null;
declare function getPlannerWeeklyStats(): { totalHours: string; callHours: string; workHours: string; prepHours: string };
declare function isDailyReviewDateReviewed(dateStr: string): boolean;

const _plannerBridge = plannerStoreBridge;
const _plannerDialogsBridge = plannerDialogsStoreBridge;
const _plannerContextMenuBridge = {
  open: openPlannerContextMenuStore,
  close: closePlannerContextMenuStore,
};

// ── Clipboard & Clone State ──
let _plannerClipboard: PlannerEventItem | null = null;   // copied event object
let _plannerCloneState: { sourceEvent: PlannerEventItem; ghostEl: HTMLElement; durationMins: number; offsetY?: number } | null = null;  // { sourceEvent, ghostEl, durationMins } for clone-drag
let _plannerCurrentTimeRefreshTimer: ReturnType<typeof setInterval> | null = null;
let _plannerCurrentTimeRefreshKickoff: ReturnType<typeof setTimeout> | null = null;

// ── 150 Points Usability & Search State ──
let _plannerHudVisible = false;
let _plannerHudTimer: ReturnType<typeof setTimeout> | null = null;
let _activeCreationModalValues: Partial<PlannerEventFormValues> | null = null;

function togglePlannerHudOverlay() {
  _plannerHudVisible = !_plannerHudVisible;
  if (_plannerHudTimer) {
    clearTimeout(_plannerHudTimer);
    _plannerHudTimer = null;
  }
  _plannerBridge?.setHudVisible?.(_plannerHudVisible);
  if (_plannerHudVisible) {
    _plannerHudTimer = setTimeout(() => {
      _plannerHudVisible = false;
      _plannerHudTimer = null;
      _plannerBridge?.setHudVisible?.(false);
    }, 4500);
  }
}



// Set active start date based on view mode and given date
function initPlannerWeek(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const viewMode = (typeof plannerViewMode !== 'undefined') ? plannerViewMode : 'week';
  let start: Date;
  if (viewMode === 'week') {
    const day = d.getDay();
    // Monday is 1, Sunday is 0. If Sunday, go back 6 days, otherwise go back day-1 days.
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    start = new Date(d.setDate(diff));
  } else {
    start = d;
  }
  const g = plWin();
  g.currentPlannerWeekStart = start;
  if (typeof globalThis !== 'undefined') plGlobal().currentPlannerWeekStart = start;
}

function getPlannerDaysToDisplay(): Date[] {
  if (typeof plannerDisplayDateOverride !== 'undefined' && Array.isArray(plannerDisplayDateOverride) && plannerDisplayDateOverride.length > 0) {
    return plannerDisplayDateOverride
      .map(dateStr => parseLocalDateValue(dateStr))
      .filter((d): d is Date => Boolean(d));
  }

  const startWeek = (typeof currentPlannerWeekStart !== 'undefined' && currentPlannerWeekStart) ? currentPlannerWeekStart : new Date();
  const startDate = new Date(startWeek);
  const activeWorkingDays = (typeof plannerWorkingDays !== 'undefined' && Array.isArray(plannerWorkingDays) && plannerWorkingDays.length > 0) ? plannerWorkingDays : [1, 2, 3, 4, 5];
  const viewMode = (typeof plannerViewMode !== 'undefined') ? plannerViewMode : 'week';

  if (viewMode === 'today') {
    return [new Date(startDate)];
  }

  const countNeeded = viewMode === '3days' ? 3 : viewMode === '5days' ? 5 : 7;

  if (viewMode === 'week') {
    const baseDate = new Date(startWeek);
    const weekDays: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() + i);
      if (!activeWorkingDays.includes(d.getDay())) continue;
      weekDays.push(d);
    }
    return weekDays;
  }

  const days: Date[] = [];
  const curr = new Date(startDate);
  let iterations = 0;

  while (days.length < countNeeded && iterations < 30) {
    iterations++;
    if (activeWorkingDays.includes(curr.getDay())) {
      days.push(new Date(curr));
    }
    curr.setDate(curr.getDate() + 1);
  }
  return days;
}

/**
 * Determines whether two displayed calendar dates have a gap between them
 * (i.e. are non-neighbouring calendar days separated by 1 or more hidden days,
 * such as weekends or non-working days).
 *
 * @param {Date|string} prevDate - The preceding date displayed in the calendar.
 * @param {Date|string} currDate - The current date displayed in the calendar.
 * @returns {boolean} True if currDate is more than 1 calendar day after prevDate.
 */
function hasPlannerDayGap(prevDate: Date | string, currDate: Date | string): boolean {
  if (!prevDate || !currDate) return false;
  const p = (prevDate instanceof Date)
    ? prevDate
    : ((typeof parseLocalDateValue === 'function' ? parseLocalDateValue(prevDate) : null) || new Date(prevDate));
  const c = (currDate instanceof Date)
    ? currDate
    : ((typeof parseLocalDateValue === 'function' ? parseLocalDateValue(currDate) : null) || new Date(currDate));
  if (!p || !c || isNaN(p.getTime()) || isNaN(c.getTime())) return false;
  const utc1 = Date.UTC(p.getFullYear(), p.getMonth(), p.getDate());
  const utc2 = Date.UTC(c.getFullYear(), c.getMonth(), c.getDate());
  const diffDays = Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
  return diffDays > 1;
}
if (typeof window !== 'undefined') {
  plWin().hasPlannerDayGap = hasPlannerDayGap;
}

/**
 * Calculates the previous working day before a given date based on activeWorkingDays.
 * @param {Date|string} date - Base date
 * @param {number[]} activeWorkingDays - Array of active day numbers (0=Sun, 1=Mon, ..., 6=Sat)
 * @returns {Date}
 */
function getPreviousWorkingDay(date: Date | string, activeWorkingDays: number[] = [1, 2, 3, 4, 5]): Date {
  const d = (date instanceof Date)
    ? new Date(date)
    : ((typeof parseLocalDateValue === 'function' ? parseLocalDateValue(date) : null) || new Date(date));
  d.setHours(0, 0, 0, 0);
  const validDays = (Array.isArray(activeWorkingDays) && activeWorkingDays.length > 0) ? activeWorkingDays : [1, 2, 3, 4, 5];
  let iterations = 0;
  do {
    d.setDate(d.getDate() - 1);
    iterations++;
  } while (!validDays.includes(d.getDay()) && iterations < 14);
  return d;
}

/**
 * Calculates the next working day after a given date based on activeWorkingDays.
 * @param {Date|string} date - Base date
 * @param {number[]} activeWorkingDays - Array of active day numbers (0=Sun, 1=Mon, ..., 6=Sat)
 * @returns {Date}
 */
function getNextWorkingDay(date: Date | string, activeWorkingDays: number[] = [1, 2, 3, 4, 5]): Date {
  const d = (date instanceof Date)
    ? new Date(date)
    : ((typeof parseLocalDateValue === 'function' ? parseLocalDateValue(date) : null) || new Date(date));
  d.setHours(0, 0, 0, 0);
  const validDays = (Array.isArray(activeWorkingDays) && activeWorkingDays.length > 0) ? activeWorkingDays : [1, 2, 3, 4, 5];
  let iterations = 0;
  do {
    d.setDate(d.getDate() + 1);
    iterations++;
  } while (!validDays.includes(d.getDay()) && iterations < 14);
  return d;
}

function setPlannerViewMode(mode: PlannerShellState['viewMode']) {
  plannerViewMode = mode;
  try { localStorage.setItem('secretaryPlannerViewMode', mode); } catch (e) { }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (mode === 'today') {
    currentPlannerWeekStart = today;
  } else if (mode !== 'week') {
    // If the active week start matches the current week's Monday, default to today
    const currentWeekMon = new Date();
    const day = currentWeekMon.getDay();
    const diff = currentWeekMon.getDate() - day + (day === 0 ? -6 : 1);
    currentWeekMon.setDate(diff);
    currentWeekMon.setHours(0, 0, 0, 0);

    if (currentPlannerWeekStart && currentPlannerWeekStart.getTime() === currentWeekMon.getTime()) {
      currentPlannerWeekStart = today;
    } else if (!currentPlannerWeekStart) {
      currentPlannerWeekStart = today;
    }
  } else {
    initPlannerWeek(currentPlannerWeekStart || today);
  }
  renderPlanner();
}

function togglePlannerLeftSidebar() {
  plannerLeftSidebarCollapsed = !plannerLeftSidebarCollapsed;
  try { localStorage.setItem('secretaryPlannerLeftCollapsed', plannerLeftSidebarCollapsed ? '1' : '0'); } catch (e) { }
  renderPlanner();
}

function togglePlannerRightSidebar() {
  plannerRightSidebarCollapsed = !plannerRightSidebarCollapsed;
  try { localStorage.setItem('secretaryPlannerRightCollapsed', plannerRightSidebarCollapsed ? '1' : '0'); } catch (e) { }
  renderPlanner();
}

function setPlannerPaneTab(tab: string) {
  const allowed = new Set(['unassigned', 'notdone', 'details']);
  plannerActivePaneTab = allowed.has(tab) ? tab : 'unassigned';
  try { sessionStorage.setItem('secretaryPlannerActivePaneTab', plannerActivePaneTab); } catch (e) { }
  renderPlanner();
}

function _filterTodosBySideQueryAndPriority(todos: PlannerTodoItem[]): PlannerTodoItem[] {
  const prioFilter = (typeof _plannerSidePriorityFilter !== 'undefined' && _plannerSidePriorityFilter) ? _plannerSidePriorityFilter : 'All';
  const searchQuery = (typeof _plannerSideSearchQuery !== 'undefined' && _plannerSideSearchQuery) ? String(_plannerSideSearchQuery).trim() : '';
  return todos.filter(t => {
    if (prioFilter !== 'All') {
      if (['Q1', 'Q2', 'Q3', 'Q4'].includes(prioFilter)) {
        const quad = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(t) : (t.eisenhowerQuadrant || 'Q2');
        if (quad !== prioFilter) return false;
      } else if ((t.priority || 'Medium') !== prioFilter) {
        return false;
      }
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const title = (t.title || t.id || '').toLowerCase();
      if (!title.includes(q)) return false;
    }
    return true;
  });
}

function openPlanSyncModalForTodo(todoId: string) {
  const todo = (todosManifest || []).find(t => t.id === todoId);
  if (!todo) return;
  const cleanTitle = typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || todo.id);
  const title = `Sync: ${cleanTitle}`;
  const owner = todo.owner || '';
  openPlanEventModal({
    type: 'sync',
    title: title,
    todoId: todo.id,
    linkedTodoIds: [todo.id],
    withWhom: owner
  });
}

function _plannerTodoCardHTML(todo: PlannerTodoItem, { scheduledTodoIds = null, hideWhenScheduled = false, draggable = false }: { scheduledTodoIds?: Set<string> | null; hideWhenScheduled?: boolean; draggable?: boolean } = {}): string {
  const q = getTodoQuadrant(todo);
  const badgeCls = q === 'Q1' ? 'sl-badge-q1' : q === 'Q2' ? 'sl-badge-q2' : q === 'Q3' ? 'sl-badge-q3' : 'sl-badge-q4';
  const dueInfo = getTodoDueDateInfo(todo);
  const isScheduled = scheduledTodoIds ? scheduledTodoIds.has(todo.id) : false;
  const isHighStar = Boolean(todo.isHighPriority);
  const isManagerTask = typeof isAskedByManagerChain === 'function' && isAskedByManagerChain(todo);

  const plannerAssoc = typeof getTodoPlannerAssociations === 'function' ? getTodoPlannerAssociations(todo.id) : { workSessions: [], meetings: [] };
  const hasWorkSession = plannerAssoc.workSessions.length > 0;
  const hasMeeting = plannerAssoc.meetings.length > 0;
  const displayTitle = typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || todo.id);

  const dragAttrs = draggable
    ? `draggable="true" ondragstart="handlePlannerTodoDragStart(event, ${jq(todo.id)}, ${jq(displayTitle)})"`
    : '';

  const qIcons: Record<string, string> = {
    Q1: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    Q2: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>`,
    Q3: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
    Q4: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`
  };
  const qLabels: Record<string, string> = {
    Q1: `${t('todo.q1Short') || 'Do First'}`,
    Q2: `${t('todo.q2Short') || 'Schedule'}`,
    Q3: `${t('todo.q3Short') || 'Delegate'}`,
    Q4: `${t('todo.q4Short') || 'Eliminate'}`
  };
  const qIcon = qIcons[q] || '';
  const qLabel = qLabels[q] || q;

  const actionHtml = hideWhenScheduled && isScheduled
    ? `<span class="planner-todo-pill scheduled">${escH(_plannerText('planner.assigned', 'Assigned'))}</span>`
    : `
      <button class="planner-todo-card-btn btn-plan-work" onclick="event.stopPropagation(); quickScheduleTodo(${jq(todo.id)}, ${jq(displayTitle)})" title="${escA(t('todo.scheduleWorkSession'))}">+ ${escH(t('planner.workShort'))}</button>
      <button class="planner-todo-card-btn btn-plan-sync" onclick="event.stopPropagation(); openPlanSyncModalForTodo(${jq(todo.id)})" title="${escA(t('todo.scheduleSyncCall'))}">+ ${escH(t('team.syncButton'))}</button>
    `;

  return `
    <div class="planner-todo-card${isHighStar ? ' todo-high-priority' : ''}${hasWorkSession || hasMeeting ? ' todo-commitment-ring' : ''}${dueInfo ? ` ${dueInfo.urgencyClass || ''}` : ''}" ${dragAttrs}
      onclick="openTodoOverlay(${jq(todo.id)})"
      oncontextmenu="return showTodoCardContextMenu(event, ${jq(todo.id)})"
      title="${escA(t('todo.clickToOpen'))}">
      <div class="planner-todo-card-title">${isHighStar ? '<span class="planner-star-icon" title="Priority"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span> ' : ''}${escH(displayTitle)}</div>
      ${isManagerTask ? `<div style="font-size:var(--font-size-micro); color:#92400e; font-weight:700; margin-top:2px;">${escH(t('todo.fromManager') || 'Manager Requested')}</div>` : ''}
      ${dueInfo ? `<div class="planner-todo-card-due ${escA(dueInfo.urgencyClass || '')}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg> ${escH(dueInfo.date || '')} ${escH(dueInfo.bracket || '')}</div>` : ''}
      <div class="planner-todo-card-footer" style="margin-top:4px;">
        <span class="planner-todo-card-badge ${badgeCls}" style="font-weight:700;">${qIcon ? `<span class="planner-side-pill-icon">${qIcon}</span> ` : ''}${escH(qLabel)}</span>
        <div style="display:flex; gap:3px;">${actionHtml}</div>
      </div>
    </div>
  `;
}

function getPlannerNotDoneTodos(): PlannerTodoItem[] {
  const todos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : [];
  const checkUser = (typeof isUserTask === 'function') ? isUserTask : (() => true);
  const base = todos.filter(t => t && t.priority !== 'Done' && checkUser(t));
  return _filterTodosBySideQueryAndPriority(base);
}

function getPlannerActiveScheduledTodoIds(): Set<string> {
  const todayStr = formatLocalDateValue(new Date());
  const ids = new Set<string>();
  const events = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  events
    .filter(e => e && e.date && e.date >= todayStr)
    .forEach(e => {
      if (e.type === 'todo' && e.todoId) ids.add(String(e.todoId));
      getPlannerEventLinkedTodoIds(e, { includePrimary: false }).forEach(id => ids.add(String(id)));
    });
  return ids;
}

function getPlannerUnassignedTodos(): PlannerTodoItem[] {
  const scheduledTodoIds = getPlannerActiveScheduledTodoIds();
  const todos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : [];
  const checkUser = (typeof isUserTask === 'function') ? isUserTask : (() => true);
  const base = todos.filter(t => t && t.priority !== 'Done' && checkUser(t) && !scheduledTodoIds.has(t.id));
  return _filterTodosBySideQueryAndPriority(base);
}

function _plannerOnSideSearchInput(val: string) {
  _plannerSideSearchQuery = String(val || '').trim();
  renderPlannerSidePaneContent();
}

function _plannerSetSidePriority(prio: string) {
  _plannerSidePriorityFilter = prio;
  renderPlanner();
}

plWin()._plannerOnSideSearchInput = _plannerOnSideSearchInput;
plWin()._plannerSetSidePriority = _plannerSetSidePriority;

function _plannerText(key: string, fallback: string): string {
  const v = typeof t === 'function' ? t(key) : key;
  return (!v || v === key) ? fallback : v;
}

function _plannerTabLabel(base: string, count: number): string {
  return `${base} (${count})`;
}

function _plannerSetRightPaneWidth(width: number | string) {
  plannerRightPaneWidth = Math.round(Number(width) || 320);
}
if (typeof window !== 'undefined') {
  plWin()._plannerSetRightPaneWidth = _plannerSetRightPaneWidth;
}

function renderPlannerSidePaneContent() {
  renderUnscheduledTodos();
  renderNotDoneTodos();

  const unassignedLabel = _plannerTabLabel(_plannerText('planner.plannedTasksTab', 'Planned Tasks'), getPlannerUnassignedTodos().length);
  const notDoneLabel = _plannerTabLabel(_plannerText('planner.tasksTab', 'Tasks'), getPlannerNotDoneTodos().length);
  if (typeof window !== 'undefined' && _plannerBridge && typeof _plannerBridge.setTabLabels === 'function') {
    _plannerBridge.setTabLabels(unassignedLabel, notDoneLabel);
  }

  renderPlannerInspector();
}

function togglePlannerTypeFilter(type: string) {
  if (_plannerTypeFilter === type) {
    _plannerTypeFilter = null;
  } else {
    _plannerTypeFilter = type;
  }
  renderPlanner();
}
plWin().togglePlannerTypeFilter = togglePlannerTypeFilter;

/** A copy is an event of its own: with the rule or the id of the series it would repeat the series a second time. */
function detachPlannerEventCopy(copy: PlannerEventItem): void {
  delete copy.recurrenceRule;
  delete copy.recurrenceId;
  delete copy.recurrenceExceptions;
  delete (copy as { originalDate?: string }).originalDate;
  delete (copy as { isRescheduled?: boolean }).isRescheduled;
}

function duplicatePlannerEventById(id: string) {
  const evt = plannerEvents.find(e => e.id === id);
  if (!evt) return;
  pushPlannerUndoState('Duplicate event');
  const clone = JSON.parse(JSON.stringify(evt)) as PlannerEventItem;
  clone.id = 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
  detachPlannerEventCopy(clone);
  const startMins = timeToMinutes(clone.startTime);
  const endMins = timeToMinutes(clone.endTime);
  const dur = (endMins > startMins) ? (endMins - startMins) : 30;
  clone.startTime = minutesToTime(Math.min(1440 - dur, endMins));
  clone.endTime = minutesToTime(Math.min(1440, endMins + dur));
  plannerEvents = [...plannerEvents, clone];
  savePlanner();
  renderPlanner();
  toast(t('planner.quickDuplicate') || 'Event duplicated');
}
plWin().duplicatePlannerEventById = duplicatePlannerEventById;

async function openPlannerLinkedNote(noteId: string) {
  const note = manifest.find(n => n.id === noteId);
  if (note && typeof openNoteOverlay === 'function') {
    const linkedEvent = (Array.isArray(plannerEvents) ? plannerEvents : []).find(e => e && (String(e.noteId || '').trim() === String(noteId).trim() || (Array.isArray(e.linkedNoteIds) && e.linkedNoteIds.includes(noteId))));
    if (linkedEvent && typeof syncTagsBetweenBlocAndNote === 'function') {
      await syncTagsBetweenBlocAndNote(linkedEvent, note);
    }
    openNoteOverlay(note.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: linkedEvent || null });
  }
}
plWin().openPlannerLinkedNote = openPlannerLinkedNote;

function _getPlannerIsoWeekNumber(d: Date): number {
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setUTCMonth(0, 1);
  if (target.getUTCDay() !== 4) {
    target.setUTCMonth(0, 1 + ((4 - target.getUTCDay()) + 7) % 7);
  }
  return 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
}

// Main render entry point
function renderPlanner() {
  if (plWin().syncFloatingChatContext) plWin().syncFloatingChatContext?.();

  if (typeof currentPlannerWeekStart === 'undefined' || !currentPlannerWeekStart) {
    if (typeof initPlannerWeek === 'function') initPlannerWeek();
  }

  const activeWeekStart = (typeof currentPlannerWeekStart !== 'undefined' && currentPlannerWeekStart) ? currentPlannerWeekStart : new Date();
  const daysToDisplay = getPlannerDaysToDisplay().map(d => formatLocalDateValue(d));
  precreateRecurringEventsForWeek(daysToDisplay);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const prevDate = new Date(activeWeekStart);
  prevDate.setDate(activeWeekStart.getDate() - 1);
  prevDate.setHours(0, 0, 0, 0);

  const nextDate = new Date(activeWeekStart);
  nextDate.setDate(activeWeekStart.getDate() + 1);
  nextDate.setHours(0, 0, 0, 0);

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  yesterday.setHours(0, 0, 0, 0);

  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  const locale = (typeof getAppLocale === 'function') ? getAppLocale() : 'en';

  const _t = (typeof t === 'function') ? t : ((k: string) => k);
  let prevLabel = '';
  let nextLabel = '';
  let prevOffset = -7;
  let nextOffset = 7;
  let prevTitle = _t('planner.prevWeekTooltip');
  let nextTitle = _t('planner.nextWeekTooltip');

  const activeWorkingDays = (typeof plannerWorkingDays !== 'undefined' && Array.isArray(plannerWorkingDays) && plannerWorkingDays.length > 0) ? plannerWorkingDays : [1, 2, 3, 4, 5];
  const viewMode = (typeof plannerViewMode !== 'undefined') ? plannerViewMode : 'week';

  if (viewMode === 'week') {
    prevLabel = _t('planner.prevWeek');
    nextLabel = _t('planner.nextWeek');
  } else if (viewMode === '3days' || viewMode === '5days') {
    const prevWorkingDay = getPreviousWorkingDay(activeWeekStart, activeWorkingDays);
    const nextWorkingDay = getNextWorkingDay(activeWeekStart, activeWorkingDays);

    prevOffset = Math.round((prevWorkingDay.getTime() - activeWeekStart.getTime()) / (1000 * 60 * 60 * 24));
    nextOffset = Math.round((nextWorkingDay.getTime() - activeWeekStart.getTime()) / (1000 * 60 * 60 * 24));

    const yesterdayWorkingDay = getPreviousWorkingDay(today, activeWorkingDays);
    const tomorrowWorkingDay = getNextWorkingDay(today, activeWorkingDays);

    if (prevWorkingDay.getTime() === today.getTime()) {
      prevLabel = `‹ ${_t('planner.today')}`;
    } else if (prevWorkingDay.getTime() === yesterdayWorkingDay.getTime()) {
      prevLabel = `‹ ${_t('planner.yesterday')}`;
    } else {
      prevLabel = `‹ ${new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(prevWorkingDay)}`;
    }
    prevTitle = _t('planner.prevDayTooltip');

    if (nextWorkingDay.getTime() === today.getTime()) {
      nextLabel = `${_t('planner.today')} ›`;
    } else if (nextWorkingDay.getTime() === tomorrowWorkingDay.getTime()) {
      nextLabel = `${_t('planner.tomorrow')} ›`;
    } else {
      nextLabel = `${new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(nextWorkingDay)} ›`;
    }
    nextTitle = _t('planner.nextDayTooltip');
  } else {
    prevOffset = -1;
    nextOffset = 1;

    if (prevDate.getTime() === today.getTime()) {
      prevLabel = `‹ ${_t('planner.today')}`;
    } else if (prevDate.getTime() === yesterday.getTime()) {
      prevLabel = `‹ ${_t('planner.yesterday')}`;
    } else {
      prevLabel = `‹ ${new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(prevDate)}`;
    }
    prevTitle = _t('planner.prevDayTooltip');

    if (nextDate.getTime() === today.getTime()) {
      nextLabel = `${_t('planner.today')} ›`;
    } else if (nextDate.getTime() === tomorrow.getTime()) {
      nextLabel = `${_t('planner.tomorrow')} ›`;
    } else {
      nextLabel = `${new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(nextDate)} ›`;
    }
    nextTitle = _t('planner.nextDayTooltip');
  }

  // Clear context menus
  closePlannerContextMenu();

  // Deselect block if it is not in one of the visible days
  const eventsList = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  if (typeof selectedPlannerEventId !== 'undefined' && selectedPlannerEventId) {
    const selectedEvt = eventsList.find(e => e && e.id === selectedPlannerEventId);
    const evtEndDate = selectedEvt?.endDate;
    const isVisibleInDays = selectedEvt && (
      daysToDisplay.includes(selectedEvt.date) ||
      (evtEndDate && daysToDisplay.some(d => d >= selectedEvt.date && d <= evtEndDate))
    );
    if (!isVisibleInDays) {
      selectedPlannerEventId = null;
    }
  }

  const sidebarCollapsed = typeof plannerRightSidebarCollapsed !== 'undefined' ? Boolean(plannerRightSidebarCollapsed) : false;
  const unassigned = getPlannerUnassignedTodos();
  const notDone = getPlannerNotDoneTodos();
  const tabUnassigned = _plannerTabLabel(_plannerText('planner.plannedTasksTab', 'Planned Tasks'), unassigned.length);
  const tabNotDone = _plannerTabLabel(_plannerText('planner.tasksTab', 'Tasks'), notDone.length);
  const tabDetails = _plannerText('planner.eventDetails', 'Block Details');
  const hasSelectedBlock = typeof selectedPlannerEventId !== 'undefined' && !!selectedPlannerEventId && !!eventsList.find(e => e.id === selectedPlannerEventId);
  let activePaneTab = typeof plannerActivePaneTab !== 'undefined' ? plannerActivePaneTab : 'unassigned';
  if (hasSelectedBlock) {
    activePaneTab = 'details';
  } else if (activePaneTab === 'details') {
    activePaneTab = 'unassigned';
  }
  if (typeof plannerActivePaneTab !== 'undefined') {
    plannerActivePaneTab = activePaneTab;
  }
  const measuredWidth = typeof getPlannerPanelWidthStore === 'function' ? getPlannerPanelWidthStore() : 0;
  const panelWidth = Math.max(0, measuredWidth || window.visualViewport?.width || window.innerWidth || 0);
  const paneMaxWidth = Math.max(220, Math.floor(panelWidth * 0.45));
  const rawPaneWidth = typeof plannerRightPaneWidth !== 'undefined' ? plannerRightPaneWidth : 320;
  const paneWidth = Math.max(180, Math.min(paneMaxWidth, rawPaneWidth || 320));

  if (typeof getPlannerWeeklyStats === 'function') getPlannerWeeklyStats();

  const allProposals = (typeof plannerProposals !== 'undefined' && typeof getPlannerProposals === 'function')
    ? getPlannerProposals()
    : (typeof plannerProposals !== 'undefined' ? plannerProposals : (typeof window !== 'undefined' && Array.isArray(plWin().plannerProposals) ? plWin().plannerProposals : []));
  const pendingProposalsCount = (Array.isArray(allProposals) ? allProposals : []).filter(p => {
    if (!p || p.status !== 'pending') return false;
    if (eventsList.some(e => e && e.proposalId === p.id)) return false;
    if (typeof isPlannerProposalInPast === 'function' && isPlannerProposalInPast(p)) return false;
    return true;
  }).length;

  const sidebarTitleText = hasSelectedBlock
    ? tabDetails
    : _plannerText('planner.tasksTab', 'Tasks');
  const prevTextOnly = String(prevLabel || '').replace(/^[‹<]\s*/, '').trim();
  const nextTextOnly = String(nextLabel || '').replace(/\s*[›>]$/, '').trim();

  if (typeof window === 'undefined' || !_plannerBridge || typeof _plannerBridge.syncShell !== 'function') {
    return;
  }
  _plannerBridge.syncShell({
    viewMode,
    pendingProposalsCount,
    showPlannerProposals: typeof showPlannerProposals !== 'undefined' ? Boolean(showPlannerProposals) : false,
    prevOffset,
    nextOffset,
    prevTextOnly,
    nextTextOnly,
    prevTitle,
    nextTitle,
    rightSidebarCollapsed: sidebarCollapsed,
    paneWidth,
    sidebarTitleText,
    hasSelectedBlock,
    activePaneTab: (activePaneTab === 'details' || activePaneTab === 'notdone' ? activePaneTab : 'unassigned'),
    tabUnassigned,
    tabNotDone,
    tabDetails,
    sideSearchQuery: (typeof _plannerSideSearchQuery !== 'undefined' && _plannerSideSearchQuery) ? _plannerSideSearchQuery : '',
    sidePriorityFilter: (typeof _plannerSidePriorityFilter !== 'undefined' && _plannerSidePriorityFilter) ? _plannerSidePriorityFilter : 'All',
  });

  renderCalendarGrid();
  if (!sidebarCollapsed) {
    renderPlannerSidePaneContent();
  }

  // Scroll to current time / today on initial render only
  if (!plWin()._plannerInitialScrollDone) {
    const focusDateStr = (typeof plannerInitialFocusDate !== 'undefined' ? plannerInitialFocusDate : null) || formatLocalDateValue(new Date());
    const workStartMin = timeToMinutes((typeof workStartTime !== 'undefined' && workStartTime) ? workStartTime : '09:00');
    _plannerBridge?.requestInitialScroll?.(workStartMin, focusDateStr);
    plWin()._plannerInitialScrollDone = true;
  }

  // Play a short slide-in animation after a swipe-driven navigation
  if (_plannerPendingSwipeAnim) {
    const dir = _plannerPendingSwipeAnim > 0 ? 'next' : 'prev';
    _plannerPendingSwipeAnim = 0;
    _plannerBridge?.triggerSwipeAnim?.(dir);
  }
}

// ── Horizontal swipe navigation (macOS trackpad two-finger swipe) ──
const PLANNER_SWIPE_THRESHOLD_PX = 80;   // accumulated horizontal delta before navigating
const PLANNER_SWIPE_GESTURE_GAP_MS = 220; // pause that marks the end of one gesture (incl. inertia)
let _plannerPendingSwipeAnim = 0;
const _plannerSwipeState = { accum: 0, lastEventAt: 0, locked: false };

interface PlannerSwipeState {
  accum: number;
  lastEventAt: number;
  locked: boolean;
}

interface PlannerSwipeInput {
  deltaX?: number;
  deltaY?: number;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  now?: number;
  scrollLeft?: number;
  scrollWidth?: number;
  clientWidth?: number;
}

/**
 * Pure gesture interpreter for wheel events on the planner.
 * Returns { direction, handled }:
 *  - direction: -1 (previous), 1 (next) or 0 (no navigation yet)
 *  - handled: true when the event is a horizontal gesture the planner owns
 *    (caller should preventDefault to block the browser back/forward swipe).
 * One physical swipe (including macOS momentum events) triggers at most one navigation.
 */
function computePlannerWheelSwipe(state: PlannerSwipeState, input: PlannerSwipeInput) {
  const deltaX = Number(input.deltaX) || 0;
  const deltaY = Number(input.deltaY) || 0;
  const now = Number(input.now) || Date.now();
  if (input.ctrlKey) return { direction: 0, handled: false }; // pinch-zoom

  // Shift + vertical mouse wheel acts as horizontal scroll (classic mice)
  let dx = deltaX;
  if (input.shiftKey && dx === 0) dx = deltaY;
  else if (Math.abs(deltaX) <= Math.abs(deltaY)) return { direction: 0, handled: false };
  if (dx === 0) return { direction: 0, handled: false };

  // Let native horizontal scroll run while the grid can still scroll that way
  const sl = Number(input.scrollLeft) || 0;
  const maxSl = Math.max(0, (Number(input.scrollWidth) || 0) - (Number(input.clientWidth) || 0));
  if ((dx > 0 && sl < maxSl - 1) || (dx < 0 && sl > 1)) {
    // Native scroll owns this gesture; its trailing momentum must not flip the date
    state.accum = 0;
    state.locked = true;
    state.lastEventAt = now;
    return { direction: 0, handled: false };
  }

  if (now - state.lastEventAt > PLANNER_SWIPE_GESTURE_GAP_MS) {
    state.accum = 0;
    state.locked = false;
  }
  state.lastEventAt = now;
  if (state.locked) return { direction: 0, handled: true };

  if (state.accum !== 0 && Math.sign(state.accum) !== Math.sign(dx)) state.accum = 0;
  state.accum += dx;
  if (Math.abs(state.accum) >= PLANNER_SWIPE_THRESHOLD_PX) {
    const direction = state.accum > 0 ? 1 : -1;
    state.accum = 0;
    state.locked = true;
    return { direction, handled: true };
  }
  return { direction: 0, handled: true };
}

function _onPlannerWheelSwipe(e: WheelEvent, scrollMetrics: { scrollLeft?: number; scrollWidth?: number; clientWidth?: number } | null = null) {
  if (typeof plannerDisplayDateOverride !== 'undefined' && Array.isArray(plannerDisplayDateOverride) && plannerDisplayDateOverride.length > 0) return;
  const res = computePlannerWheelSwipe(_plannerSwipeState, {
    deltaX: e.deltaX,
    deltaY: e.deltaY,
    shiftKey: e.shiftKey,
    ctrlKey: e.ctrlKey,
    now: (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(),
    scrollLeft: scrollMetrics ? scrollMetrics.scrollLeft : 0,
    scrollWidth: scrollMetrics ? scrollMetrics.scrollWidth : 0,
    clientWidth: scrollMetrics ? scrollMetrics.clientWidth : 0
  });
  if (!res.handled) return;
  e.preventDefault();
  if (res.direction !== 0) {
    let step = res.direction;
    if (plannerViewMode === 'week') {
      step = res.direction * 7;
    } else if (plannerViewMode === '3days' || plannerViewMode === '5days') {
      const activeWorkingDays = (typeof plannerWorkingDays !== 'undefined' && Array.isArray(plannerWorkingDays) && plannerWorkingDays.length > 0) ? plannerWorkingDays : [1, 2, 3, 4, 5];
      const activeStart = (typeof currentPlannerWeekStart !== 'undefined' && currentPlannerWeekStart) ? currentPlannerWeekStart : new Date();
      if (res.direction < 0) {
        const prevWork = getPreviousWorkingDay(activeStart, activeWorkingDays);
        step = Math.round((prevWork.getTime() - activeStart.getTime()) / (1000 * 60 * 60 * 24));
      } else {
        const nextWork = getNextWorkingDay(activeStart, activeWorkingDays);
        step = Math.round((nextWork.getTime() - activeStart.getTime()) / (1000 * 60 * 60 * 24));
      }
    }
    _plannerPendingSwipeAnim = res.direction;
    navigatePlannerWeek(step);
  }
}

if (typeof window !== 'undefined') {
  plWin().computePlannerWheelSwipe = computePlannerWheelSwipe;
  plWin()._onPlannerWheelSwipe = _onPlannerWheelSwipe;
}


// Navigate week
function navigatePlannerWeek(daysOffset: number) {
  if (daysOffset === 0 || !currentPlannerWeekStart) {
    initPlannerWeek(new Date());
  } else {
    const nextStart = new Date(currentPlannerWeekStart);
    nextStart.setDate(currentPlannerWeekStart.getDate() + daysOffset);
    currentPlannerWeekStart = nextStart;
  }
  renderPlanner();
}


function _buildPlannerSideTodoItem(todo: PlannerTodoItem, scheduledTodoIds: Set<string> | null = null): PlannerSideTodoItem {
  const dueInfo = typeof getTodoDueDateInfo === 'function' ? getTodoDueDateInfo(todo) : null;
  const plannerAssoc = typeof getTodoPlannerAssociations === 'function'
    ? getTodoPlannerAssociations(todo.id)
    : { workSessions: [], meetings: [] };
  const displayTitle = typeof getCleanTaskTitle === 'function'
    ? getCleanTaskTitle(todo)
    : (todo.title || todo.id);

  return {
    id: todo.id,
    title: displayTitle,
    quadrant: typeof getTodoQuadrant === 'function' ? getTodoQuadrant(todo) : (todo.eisenhowerQuadrant || 'Q2'),
    isHighPriority: Boolean(todo.isHighPriority),
    isManagerTask: typeof isAskedByManagerChain === 'function' && isAskedByManagerChain(todo),
    hasCommitmentRing: plannerAssoc.workSessions.length > 0 || plannerAssoc.meetings.length > 0,
    isScheduled: scheduledTodoIds ? scheduledTodoIds.has(todo.id) : false,
    dueDate: dueInfo ? dueInfo.date : undefined,
    dueBracket: dueInfo ? dueInfo.bracket : undefined,
    dueUrgencyClass: dueInfo ? dueInfo.urgencyClass : undefined
  };
}

// ── Left Sidebar: Unscheduled Todos ──
function renderUnscheduledTodos(container: HTMLElement | null = null) {
  const bridge = typeof window !== 'undefined' ? _plannerBridge : null;
  if ((!container || container.id === 'planner-pane-tab-unassigned') && bridge && typeof bridge.syncUnassignedTodos === 'function') {
    const uncompletedTodos = getPlannerUnassignedTodos();
    const sortedTodos = typeof compareTodosByDueDate === 'function' ? [...uncompletedTodos].sort(compareTodosByDueDate) : [...uncompletedTodos];
    bridge.syncUnassignedTodos(sortedTodos.map(todo => _buildPlannerSideTodoItem(todo)));
  }
}

function renderNotDoneTodos(container: HTMLElement | null = null) {
  const bridge = typeof window !== 'undefined' ? _plannerBridge : null;
  if ((!container || container.id === 'planner-pane-tab-notdone') && bridge && typeof bridge.syncNotDoneTodos === 'function') {
    const allNotDone = getPlannerNotDoneTodos();
    const scheduledTodoIds = getPlannerActiveScheduledTodoIds();
    const sortedTodos = typeof compareTodosByDueDate === 'function' ? [...allNotDone].sort(compareTodosByDueDate) : [...allNotDone];
    bridge.syncNotDoneTodos(sortedTodos.map(todo => _buildPlannerSideTodoItem(todo, scheduledTodoIds)));
  }
}

// Quick schedule action from the sidebar list
function quickScheduleTodo(todoId: string, todoTitle: string) {
  const cleanTitle = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(todoTitle) : (todoTitle || '');
  // Finds the first free slot starting today or during the visible week
  const todayStr = formatLocalDateValue(new Date());
  const eventDate = todayStr; // default to today
  openPlanEventModal({
    type: 'todo',
    title: cleanTitle,
    todoId: todoId,
    date: eventDate,
    startTime: '10:00',
    endTime: '10:30'
  });
}

function _buildPlannerGridState(): PlannerGridState {
  const days = getPlannerDaysToDisplay();
  const locale = (typeof getAppLocale === 'function') ? getAppLocale() : 'en';

  let weekTitle: PlannerGridWeekTitle;
  if (days.length === 0) {
    weekTitle = { mode: 'empty', text: '' };
  } else if (days.length === 1) {
    const d = days[0];
    const options: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' };
    weekTitle = { mode: 'single', text: new Intl.DateTimeFormat(locale, options).format(d) };
  } else {
    const startStr = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(days[0]);
    const endStr = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(days[days.length - 1]);
    const year = days[0].getFullYear();
    const weekNum = _getPlannerIsoWeekNumber(days[0]);
    weekTitle = { mode: 'range', text: `${startStr} – ${endStr}, ${year}`, weekNum };
  }

  const todayStr = formatLocalDateValue(new Date());
  const rawDayNames = typeof t === 'function' ? t('week.dayNames') : null;
  const dayNames = Array.isArray(rawDayNames) ? rawDayNames : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const gridDays: PlannerGridDay[] = days.map((colDate, idx) => {
    const colDateStr = formatLocalDateValue(colDate);
    const isToday = colDateStr === todayStr;
    const isReviewed = (typeof isDailyReviewDateReviewed === 'function') ? isDailyReviewDateReviewed(colDateStr) : false;
    const isFuture = colDateStr > todayStr;
    const hasGapBefore = idx > 0 && hasPlannerDayGap(days[idx - 1], colDate);
    const jsDay = colDate.getDay();
    const dayName = dayNames[jsDay === 0 ? 6 : jsDay - 1] || '';
    const dateNum = colDate.getDate();

    const { plannedMins, availableMins } = _getDayCapacity(colDateStr);
    const plannedH = (plannedMins / 60).toFixed(1).replace('.0', '');
    const availableH = (availableMins / 60).toFixed(1).replace('.0', '');
    const ratio = availableMins > 0 ? Math.min(1, plannedMins / availableMins) : 0;
    const percentage = Math.round(ratio * 100);
    const hue = Math.round(120 - ratio * 120);
    const scoreCls = ratio >= 1 ? 'phc-full' : ratio >= 0.75 ? 'phc-high' : ratio >= 0.4 ? 'phc-mid' : 'phc-low';

    const coveringOooHeaders = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
      ? plannerEvents.filter(ev => ev.type === 'ooo' && (ev.allDay || (!ev.startTime && !ev.endTime)) && colDateStr >= ev.date && colDateStr <= (ev.endDate || ev.date))
      : [];
    const isCoveredByOoo = (typeof isDateCoveredByOoo === 'function')
      ? isDateCoveredByOoo(colDateStr)
      : (coveringOooHeaders.length > 0);
    const oooHeaders = coveringOooHeaders.map(ev => ({
      id: ev.id,
      title: ev.title || t('planner.oooFullDayBanner'),
    }));

    const { offHoursZones, unplannedSlots } = _computePlannerDayZonesData(colDateStr);
    const events = _buildPlannerDayGridEvents(colDateStr);

    return {
      dateStr: colDateStr,
      dayName,
      dateNum,
      isToday,
      isReviewed,
      isFuture,
      hasGapBefore,
      plannedH,
      availableH,
      percentage,
      hue,
      scoreCls,
      isCoveredByOoo,
      oooHeaders,
      offHoursZones,
      unplannedSlots,
      events,
    };
  });

  return { weekTitle, days: gridDays };
}

function openPlanEventModalById(eventId: string) {
  const evObj = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
    ? (plannerEvents.find(e => e.id === eventId) || {})
    : {};
  openPlanEventModal(evObj);
}

// ── Calendar Grid Area ──
function renderCalendarGrid() {
  const bridge = typeof window !== 'undefined' ? _plannerBridge : null;
  if (bridge && typeof bridge.syncGrid === 'function') {
    bridge.syncGrid(_buildPlannerGridState());
    drawCurrentTimeLine();
    schedulePlannerCurrentTimeLineRefresh();
    if (_activeCreationModalValues) {
      syncPlannerModalCreationPreview(_activeCreationModalValues);
    } else if (!_dragCreateState) {
      removePlannerCreatePreview();
    }
  }
}

// ── Drag-to-Create & Preview Event State ──
interface PlannerDragCreateState {
  dateStr: string;
  originMins: number;
  startMins: number;
  endMins: number;
  defaultEndMins: number;
  maxMins: number;
  startY: number;
  hasDragged: boolean;
  colEl: HTMLElement | null;
}

let _dragCreateState: PlannerDragCreateState | null = null;

function removePlannerCreatePreview() {
  _plannerBridge?.setCreationPreview?.(null);
}

function updateOrCreatePlannerCreationPreview({ dateStr, startMins, endMins, type = 'call', title = '' }: { dateStr: string; startMins: number; endMins: number; type?: string; title?: string }) {
  if (!dateStr || isNaN(startMins) || isNaN(endMins) || endMins <= startMins) {
    removePlannerCreatePreview();
    return null;
  }

  const preview = { dateStr, startMins, endMins, type, title };
  _plannerBridge?.setCreationPreview?.(preview);
  return preview;
}

function syncPlannerModalCreationPreview(values: Partial<PlannerEventFormValues> | null = null) {
  const v = values || _activeCreationModalValues;
  if (!v) {
    removePlannerCreatePreview();
    return;
  }

  const type = v.type || 'call';
  const title = (v.title || '').trim();
  const dateStr = v.date || '';
  const startTime = v.startTime || '';
  const endTime = v.endTime || '';
  const isAllDay = type === 'ooo' && Boolean(v.allDay);

  if (isAllDay || !dateStr || !startTime || !endTime) {
    removePlannerCreatePreview();
    return;
  }

  const startMins = timeToMinutes(startTime);
  const endMins = timeToMinutes(endTime);
  if (isNaN(startMins) || isNaN(endMins) || endMins <= startMins) {
    return;
  }

  updateOrCreatePlannerCreationPreview({
    dateStr,
    startMins,
    endMins,
    type,
    title
  });
}

function handlePlannerEmptyMouseDown(e: MouseEvent, dateStr: string, slotStartMins: number) {
  if (e.button !== 0) return; // Only left click
  if (_plannerCloneState) return; // Clone mode: let the clone placement handler deal with this click

  const duration = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
  const maxMins = 1440; // 24:00 cap, allowing overlapping blocks anywhere

  const actualDuration = Math.min(duration, maxMins - slotStartMins);

  const curTarget = e.currentTarget as HTMLElement | null;
  _dragCreateState = {
    dateStr,
    originMins: slotStartMins,
    startMins: slotStartMins,
    endMins: slotStartMins + actualDuration,
    defaultEndMins: slotStartMins + actualDuration, // used on quick click
    maxMins: maxMins,
    startY: e.clientY,
    hasDragged: false,
    colEl: curTarget ? curTarget.closest('.planner-day-col') : null
  };

  updateOrCreatePlannerCreationPreview({
    dateStr,
    startMins: slotStartMins,
    endMins: slotStartMins + actualDuration,
    type: 'call',
    title: ''
  });

  document.addEventListener('mousemove', _plannerEmptyMouseMove);
  document.addEventListener('mouseup', _plannerEmptyMouseUp);
}

function _plannerEmptyMouseMove(e: MouseEvent) {
  if (!_dragCreateState) return;

  const dist = Math.abs(e.clientY - _dragCreateState.startY);
  if (dist > 8) {
    _dragCreateState.hasDragged = true;
  }

  if (_dragCreateState.hasDragged && _dragCreateState.colEl) {
    const colRect = _dragCreateState.colEl.getBoundingClientRect();
    const y = e.clientY - colRect.top;

    const minMins = 0; // 00:00
    let currentMins = minMins + (y / (80 / 60));

    // snap to 15 mins
    currentMins = Math.round(currentMins / 15) * 15;

    const origin = _dragCreateState.originMins != null ? _dragCreateState.originMins : _dragCreateState.startMins;
    let start: number, end: number;
    if (currentMins >= origin) {
      start = origin;
      end = Math.max(origin + 15, Math.min(_dragCreateState.maxMins, currentMins));
    } else {
      start = Math.max(0, currentMins);
      end = Math.max(start + 15, origin + 30);
    }

    _dragCreateState.startMins = start;
    _dragCreateState.endMins = end;
    updateOrCreatePlannerCreationPreview({
      dateStr: _dragCreateState.dateStr,
      startMins: _dragCreateState.startMins,
      endMins: _dragCreateState.endMins,
      type: 'call',
      title: ''
    });
  }
}

function _plannerEmptyMouseUp(_e: MouseEvent) {
  if (!_dragCreateState) return;

  document.removeEventListener('mousemove', _plannerEmptyMouseMove);
  document.removeEventListener('mouseup', _plannerEmptyMouseUp);

  const state = _dragCreateState;
  _dragCreateState = null;

  // Quick click (no drag): always use the configured default duration.
  // Drag: use wherever the mouse was released.
  const resolvedStartMins = state.hasDragged ? state.startMins : state.startMins;
  const resolvedEndMins = state.hasDragged
    ? state.endMins
    : state.defaultEndMins;

  updateOrCreatePlannerCreationPreview({
    dateStr: state.dateStr,
    startMins: resolvedStartMins,
    endMins: resolvedEndMins,
    type: 'call',
    title: ''
  });

  const startHour = Math.floor(resolvedStartMins / 60);
  const startMin = resolvedStartMins % 60;
  const endHour = Math.floor(resolvedEndMins / 60);
  const endMin = resolvedEndMins % 60;

  const startTime = `${String(startHour).padStart(2, '0')}:${String(startMin).padStart(2, '0')}`;
  const endTime = `${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}`;

  clickEmptySlot(state.dateStr, startTime, endTime);
}

// Render planned blocks in the day column
function isPlannerEventLinked(evtA: PlannerEventItem | null | undefined, evtB: PlannerEventItem | null | undefined): boolean {
  if (!evtA || !evtB) return false;
  if (evtA.id === evtB.id) return true;
  if (evtA.type === 'prep' && evtA.prepForEventId === evtB.id) return true;
  if (evtB.type === 'prep' && evtB.prepForEventId === evtA.id) return true;
  if (evtA.noteId && evtB.noteId && evtA.noteId === evtB.noteId) return true;
  if (evtA.todoId && evtB.todoId && evtA.todoId === evtB.todoId) return true;
  const todosA = new Set(getPlannerEventLinkedTodoIds(evtA));
  const todosB = getPlannerEventLinkedTodoIds(evtB);
  if (todosB.some(id => todosA.has(id))) return true;
  return false;
}

interface PlannerDayLayoutInternalItem {
  event: PlannerEventItem | PlannerProposalItem;
  start: number;
  end: number;
  isTimeInvalid?: boolean;
  isContinuationFromYesterday?: boolean;
  isAllDayOoo?: boolean;
  isProposed?: boolean;
  colIdx?: number;
  totalCols?: number;
}

function _computePlannerDayEventLayoutItems(dateStr: string): Array<PlannerGridEventItem & { _rawEvent: PlannerEventItem | PlannerProposalItem }> {
  // 1. Find events that start today (excluding full-day OOO — those are shown as banners in the header)
  const startsToday = plannerEvents.filter(e => e.date === dateStr && !(e.type === 'ooo' && e.allDay));

  // 2. Find events that started yesterday but cross midnight (end on dateStr)
  let startsYesterday: PlannerEventItem[] = [];
  try {
    const parsedPrev = parseLocalDateValue(dateStr);
    if (parsedPrev) {
      const prevDate = new Date(parsedPrev);
      prevDate.setDate(prevDate.getDate() - 1);
      const prevDateStr = formatLocalDateValue(prevDate);
      startsYesterday = plannerEvents.filter(e => e.date === prevDateStr && timeToMinutes(e.endTime) < timeToMinutes(e.startTime));
    }
  } catch (err) {
    console.error('Failed to get yesterday date:', err);
  }

  // 3. Find covering all-day OOO events
  const coveringOooEvents = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
    ? plannerEvents.filter(e => e.type === 'ooo' && e.allDay && dateStr >= e.date && dateStr <= (e.endDate || e.date))
    : [];

  // 4. Map to rendering item format: { event, start, end }
  const defaultWorkStartMins = timeToMinutes((typeof workStartTime !== 'undefined' && workStartTime) ? workStartTime : '09:00');
  const defaultWorkEndMins = timeToMinutes((typeof workEndTime !== 'undefined' && workEndTime) ? workEndTime : '18:30');
  const fallbackStart = !isNaN(defaultWorkStartMins) ? defaultWorkStartMins : 540;
  const fallbackEnd = (!isNaN(defaultWorkEndMins) && defaultWorkEndMins > fallbackStart) ? defaultWorkEndMins : Math.min(1440, fallbackStart + 570);

  const todayItems: PlannerDayLayoutInternalItem[] = startsToday.map(e => {
    let start = timeToMinutes(e.startTime, false);
    let end = timeToMinutes(e.endTime, true);
    const isTimeInvalid = isNaN(start) || isNaN(end) || (end <= start && !(end === 1440 && start < 1440));

    if (isTimeInvalid) {
      start = fallbackStart;
      const dur = parseInt(String(e.duration ?? ''), 10) || 30;
      end = start + dur;
    }

    const crossesMidnight = !isTimeInvalid && (end < start);
    return {
      event: e,
      start: start,
      end: crossesMidnight ? 1440 : end,
      isTimeInvalid: isTimeInvalid
    };
  });

  const yesterdayItems: PlannerDayLayoutInternalItem[] = startsYesterday.map(e => {
    const end = timeToMinutes(e.endTime);
    return {
      event: e,
      start: 0,
      end: isNaN(end) ? 0 : end,
      isContinuationFromYesterday: true
    };
  });

  const oooItems: PlannerDayLayoutInternalItem[] = coveringOooEvents.map(e => ({
    event: e,
    start: fallbackStart,
    end: fallbackEnd,
    isAllDayOoo: true
  }));

  let proposalItems: PlannerDayLayoutInternalItem[] = [];
  const MAX_DAY_PROPOSALS_RENDERED = 50;
  const isProposalsActive = (typeof showPlannerProposals !== 'undefined' && showPlannerProposals) || (typeof window !== 'undefined' && plWin().showPlannerProposals);
  const currentProposals = (typeof plannerProposals !== 'undefined' && typeof getPlannerProposals === 'function')
    ? getPlannerProposals()
    : (typeof plannerProposals !== 'undefined' ? plannerProposals : (typeof window !== 'undefined' && Array.isArray(plWin().plannerProposals) ? plWin().plannerProposals : []));
  if (isProposalsActive && Array.isArray(currentProposals)) {
    let dayProposals = currentProposals.filter(p => {
      if (!p || p.status !== 'pending') return false;
      if (plannerEvents.some(e => e && e.proposalId === p.id)) return false;
      if (typeof isPlannerProposalInPast === 'function' && isPlannerProposalInPast(p)) return false;
      return p.date === dateStr;
    });
    if (dayProposals.length > MAX_DAY_PROPOSALS_RENDERED) {
      dayProposals = dayProposals.slice(0, MAX_DAY_PROPOSALS_RENDERED);
    }
    proposalItems = dayProposals.map(p => {
      let start = timeToMinutes(p.startTime, false);
      let end = timeToMinutes(p.endTime, true);
      const isTimeInvalid = isNaN(start) || isNaN(end) || (end <= start && !(end === 1440 && start < 1440));
      if (isTimeInvalid) {
        start = fallbackStart;
        const dur = (typeof parsePlannerDuration === 'function' ? parsePlannerDuration(p.duration, 30) : null) ?? (parseInt(String(p.duration ?? ''), 10) || 30);
        end = start + dur;
      }
      return {
        event: p,
        start: start,
        end: end,
        isProposed: true,
        isTimeInvalid: isTimeInvalid
      };
    });
  }

  const allItems = [...todayItems, ...yesterdayItems, ...oooItems, ...proposalItems].filter(item => item.end > item.start);
  if (allItems.length === 0) return [];

  const activeSelectedId = (typeof selectedPlannerEventId !== 'undefined') ? selectedPlannerEventId : null;
  const selectedEvent = activeSelectedId ? plannerEvents.find(e => e.id === activeSelectedId) : null;

  const sortedEvents = allItems.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - a.end; // longer events first
  });

  // Group into contiguous overlapping clusters
  const clusters: PlannerDayLayoutInternalItem[][] = [];
  let currentCluster: PlannerDayLayoutInternalItem[] = [];
  let clusterEnd = -1;

  for (const item of sortedEvents) {
    if (currentCluster.length === 0 || item.start < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.end);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.end;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  // Assign columns side-by-side within each cluster
  for (const cluster of clusters) {
    const columns: PlannerDayLayoutInternalItem[][] = [];
    for (const item of cluster) {
      let placed = false;
      for (let i = 0; i < columns.length; i++) {
        const lastInCol = columns[i][columns[i].length - 1];
        if (item.start >= lastInCol.end) {
          columns[i].push(item);
          item.colIdx = i;
          placed = true;
          break;
        }
      }
      if (!placed) {
        columns.push([item]);
        item.colIdx = columns.length - 1;
      }
    }
    const numCols = columns.length;
    for (const item of cluster) {
      item.totalCols = numCols;
    }
  }

  const matchesTypeFilter = (evType: string | undefined, filter: string | null) => {
    if (!filter) return true;
    if (filter === 'call') return evType === 'call' || evType === 'sync';
    if (filter === 'work') return evType === 'work' || evType === 'todo';
    if (filter === 'prep') return evType === 'prep';
    return evType === filter;
  };

  return sortedEvents.map((item, idx) => {
    const event = item.event as PlannerEventItem;
    const topPx = item.start * (80 / 60);
    const heightPx = (item.end - item.start) * (80 / 60);
    const colIdx = item.colIdx || 0;
    const totalCols = item.totalCols || 1;
    const rightGutter = 24;
    const leftVal = totalCols > 1
      ? `calc(4px + ${colIdx} * ((100% - ${rightGutter + 4}px) / ${totalCols}))`
      : '4px';
    const widthVal = totalCols > 1
      ? `calc(((100% - ${rightGutter + 4}px) / ${totalCols}) - 3px)`
      : `calc(100% - ${rightGutter + 4}px)`;
    const isShort = (item.end - item.start) <= 15;
    const safeType = event.type && /^[a-z]+$/.test(event.type) ? event.type : 'work';

    const _t = (typeof t === 'function') ? t : ((k: string) => k);
    if (item.isProposed) {
      const isDraft = !!(event.isDraft || event.source === 'Draft');
      const timeLabel = item.isTimeInvalid ? '??:??' : `${event.startTime} - ${event.endTime}`;
      const ariaLabel = isDraft
        ? `${event.title || 'Draft Event'}, ${_t('planner.draftBadge') || 'Draft'}`
        : `${event.title || 'Proposed Event'}, ${_t('planner.proposedByAgent')}`;
      return {
        key: `${dateStr}:prop:${event.id || idx}:${item.start}`,
        id: event.id,
        title: event.title || _t('planner.blockLabel') || 'Event',
        type: safeType,
        topPx,
        heightPx,
        leftVal,
        widthVal,
        isShort,
        isTimeInvalid: !!item.isTimeInvalid,
        isAllDayOoo: false,
        isContinuationFromYesterday: false,
        isProposed: true,
        isDraft,
        source: event.source || undefined,
        isSelected: false,
        isHighlighted: false,
        isDimmed: false,
        isFilteredOut: false,
        autoPlaced: false,
        timeLabel,
        ariaLabel,
        collaborators: [],
        recurrenceId: undefined,
        noteId: undefined,
        _rawEvent: event,
      };
    }

    const isSelected = activeSelectedId === event.id;
    let isHighlighted = false;
    let isDimmed = false;
    if (selectedEvent) {
      if (event.id === activeSelectedId || isPlannerEventLinked(selectedEvent, event)) {
        isHighlighted = true;
      } else {
        isDimmed = true;
      }
    }
    const activeTypeFilter = (typeof _plannerTypeFilter !== 'undefined') ? _plannerTypeFilter : null;
    const isFilteredOut = !!(activeTypeFilter && !matchesTypeFilter(event.type, activeTypeFilter));
    const timeLabel = item.isAllDayOoo
      ? (_t('planner.allDayBadge') || 'All day')
      : (item.isTimeInvalid ? '??:??' : (event.startTime || '??:??'));
    const ariaLabel = `${event.title || 'Event'}${item.isAllDayOoo ? `, ${_t('planner.allDayBadge') || 'All day'}` : (event.startTime && event.endTime ? `, ${event.startTime} to ${event.endTime}` : '')}`;

    return {
      key: `${dateStr}:${item.isContinuationFromYesterday ? 'cont' : 'ev'}:${event.id || idx}:${item.start}`,
      id: event.id,
      title: event.title || _t('planner.oooFullDayBanner') || 'Out of Office',
      type: safeType,
      topPx,
      heightPx,
      leftVal,
      widthVal,
      isShort,
      isTimeInvalid: !!item.isTimeInvalid,
      isAllDayOoo: !!item.isAllDayOoo,
      isContinuationFromYesterday: !!item.isContinuationFromYesterday,
      isProposed: false,
      isDraft: false,
      source: undefined,
      isSelected,
      isHighlighted,
      isDimmed,
      isFilteredOut,
      autoPlaced: !!event.autoPlaced,
      timeLabel,
      ariaLabel,
      collaborators: Array.isArray(event.collaborators) ? [...event.collaborators] : [],
      recurrenceId: event.recurrenceId || undefined,
      noteId: event.noteId || undefined,
      _rawEvent: event,
    };
  });
}

function _buildPlannerDayGridEvents(dateStr: string): PlannerGridEventItem[] {
  return _computePlannerDayEventLayoutItems(dateStr).map(({ _rawEvent, ...rest }) => rest);
}

function renderPlannerEventsForDayHTML(dateStr: string): string {
  const layoutItems = _computePlannerDayEventLayoutItems(dateStr);
  if (layoutItems.length === 0) return '';

  let html = '';

  for (const item of layoutItems) {
    const event = item._rawEvent as PlannerEventItem;
    const top = item.topPx;
    const height = item.heightPx;
    const leftVal = item.leftVal;
    const widthVal = item.widthVal;

    if (item.isProposed) {
      const isDraft = item.isDraft;
      let cardClsFinal = `planner-event-card proposed-event ${isDraft ? 'event-draft ' : ''}event-${item.type}`;
      if (item.isShort) cardClsFinal += ' short-event';
      if (item.isTimeInvalid) cardClsFinal += ' invalid-time';

      const quickActionsHtml = isDraft
        ? `
          <div class="planner-event-quick-actions" onclick="event.stopPropagation()">
            <button type="button" class="planner-event-act-btn" onclick="event.stopPropagation(); openPlanEventModalFromProposal(${jq(event.id)})" title="${escA(t('planner.editDraftTooltip') || 'Edit draft')}">${_renderPlannerSvgIcon('pencil', 12)}</button>
            <button type="button" class="planner-event-act-btn planner-event-act-btn--danger" onclick="event.stopPropagation(); dismissPlannerProposal(${jq(event.id)})" title="${escA(t('planner.discardDraftTooltip') || 'Discard draft')}">${_renderPlannerSvgIcon('trash', 12)}</button>
          </div>
        `
        : `
          <div class="planner-event-quick-actions" onclick="event.stopPropagation()">
            <button type="button" class="planner-event-act-btn" onclick="event.stopPropagation(); openPlanEventModalFromProposal(${jq(event.id)})" title="${escA(t('planner.acceptProposalTooltip'))}">${_renderPlannerSvgIcon('pencil', 12)}</button>
            <button type="button" class="planner-event-act-btn" onclick="event.stopPropagation(); quickAcceptPlannerProposal(${jq(event.id)})" title="${escA(t('planner.quickAcceptProposalTooltip'))}">${_renderPlannerSvgIcon('check', 12)}</button>
            <button type="button" class="planner-event-act-btn planner-event-act-btn--danger" onclick="event.stopPropagation(); dismissPlannerProposal(${jq(event.id)})" title="${escA(t('planner.dismissProposalTooltip'))}">${_renderPlannerSvgIcon('close', 12)}</button>
          </div>
        `;

      const badgeHtml = isDraft
        ? `
          <div class="planner-proposal-badge planner-draft-badge">
            <svg class="app-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            <span>${escH(t('planner.draftBadge') || 'Draft')}</span>
          </div>
        `
        : `
          <div class="planner-proposal-badge">
            <svg class="app-icon" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>
            <span>${escH(event.source || t('planner.proposedBadge'))}</span>
          </div>
        `;

      html += `
        <div class="${cardClsFinal}" 
          style="top: ${top}px; height: ${height}px; left: ${leftVal}; width: ${widthVal};"
          data-event-id="${escA(event.id)}"
          data-is-proposed="true"
          ${isDraft ? 'data-is-draft="true"' : ''}
          onmousedown="event.stopPropagation()"
          onclick="event.stopPropagation(); openPlanEventModalFromProposal(${jq(event.id)})"
          title="${escA(isDraft ? (t('planner.editDraftTooltip') || 'Edit draft') : (t('planner.clickToReviewProposalTooltip')))}"
          role="button"
          tabindex="0"
          aria-label="${escA(item.ariaLabel)}"
        >
          ${quickActionsHtml}
          <div class="planner-event-main-col">
            <div class="planner-event-title">
              ${escH(item.title)}
            </div>
            ${badgeHtml}
          </div>
          <div class="planner-event-time-col">
            <span class="planner-event-time-pill">${escH(item.timeLabel)}</span>
          </div>
        </div>
      `;
      continue;
    }

    let cardClsFinal = `planner-event-card event-${item.type}`;
    if (item.isAllDayOoo) cardClsFinal += ' event-allday-ooo';
    if (item.isSelected) cardClsFinal += ' selected';
    if (item.isHighlighted) cardClsFinal += ' highlighted';
    if (item.isDimmed) cardClsFinal += ' dimmed';
    if (item.isFilteredOut) cardClsFinal += ' event-dimmed-by-filter';
    if (item.autoPlaced) cardClsFinal += ' auto-placed';
    if (item.isShort) cardClsFinal += ' short-event';
    if (item.isTimeInvalid) cardClsFinal += ' invalid-time';

    const collabText = (item.collaborators.length > 0)
      ? `<span style="font-size:var(--font-size-caption);opacity:0.85;display:block;margin-top:2px;">${iconHtml('users', 11)} ${escH(item.collaborators.join(', '))}</span>`
      : '';

    const contBadge = item.isContinuationFromYesterday
      ? `<span class="planner-continuation-badge">${escH(t('planner.continuedFromYesterday') || 'cont. from yesterday')}</span>`
      : '';

    html += `
      <div class="${cardClsFinal}" 
        style="top: ${top}px; height: ${height}px; left: ${leftVal}; width: ${widthVal};"
        draggable="true"
        data-event-id="${escA(event.id)}"
        ondragstart="handlePlannerEventDragStart(event, ${jq(event.id)})"
        onmousedown="event.stopPropagation()"
        onclick="event.stopPropagation(); selectPlannerEvent(${jq(event.id)})"
        ondblclick="event.stopPropagation(); openPlanEventModal(plannerEvents.find(e => e.id === ${jq(event.id)}) || {})"
        oncontextmenu="return showPlannerEventContextMenu(event, ${jq(event.id)})"
        role="button"
        tabindex="0"
        aria-label="${escA(item.ariaLabel)}"
      >
        <div class="planner-event-quick-actions" onclick="event.stopPropagation()">
          <button type="button" class="planner-event-act-btn" onclick="event.stopPropagation(); openPlanEventModal(plannerEvents.find(e => e.id === ${jq(event.id)}) || {})" title="${escA(t('planner.editBlockTooltip') || t('planner.quickEdit') || 'Edit')}">${_renderPlannerSvgIcon('pencil', 12)}</button>
          ${event.recurrenceId ? `<button type="button" class="planner-event-act-btn" onclick="event.stopPropagation(); openPlannerSeriesModal(${jq(event.recurrenceId)}, ${jq(event.id)})" title="${escA(t('planner.editSeriesTooltip') || 'Edit entire recurring series')}">${_renderPlannerSvgIcon('repeat', 12)}</button>` : ''}
          <button type="button" class="planner-event-act-btn" onclick="event.stopPropagation(); duplicatePlannerEventById(${jq(event.id)})" title="${escA(t('planner.quickDuplicate') || 'Duplicate')}">${_renderPlannerSvgIcon('copy', 12)}</button>
          ${event.noteId ? `<button type="button" class="planner-event-act-btn" onclick="event.stopPropagation(); openPlannerLinkedNote(${jq(event.noteId)})" title="${escA(t('planner.quickOpenNote') || 'Open Note')}">${_renderPlannerSvgIcon('fileText', 12)}</button>` : ''}
          <button type="button" class="planner-event-act-btn planner-event-act-btn--danger" onclick="event.stopPropagation(); deletePlannerEventWithDissolve(${jq(event.id)})" title="${escA(t('planner.quickDelete') || 'Delete')}">${_renderPlannerSvgIcon('trash', 12)}</button>
        </div>
        <div class="planner-event-main-col">
          <div class="planner-event-title">
            ${escH(item.title)}
          </div>
          ${contBadge}
          ${item.isShort ? '' : collabText}
        </div>
        <div class="planner-event-time-col">
          <span class="planner-event-time-pill">${escH(item.timeLabel)}</span>
        </div>
        <div class="planner-event-resize-handle top" data-resize-id="${escA(event.id)}"></div>
        <div class="planner-event-resize-handle bottom" data-resize-id="${escA(event.id)}"></div>
      </div>
    `;
  }

  return html;
}

function plannerEventSupportsNoteAction(event: PlannerEventItem | null | undefined): boolean {
  return !!event && event.type !== 'custom' && event.type !== 'ooo';
}

function getPlannerEventEffectiveNoteId(event: PlannerEventItem | null | undefined): string | null {
  if (!event) return null;
  if (event.noteId) return event.noteId;
  if (Array.isArray(event.linkedNoteIds) && event.linkedNoteIds.length > 0) return event.linkedNoteIds[0];
  if (event.notePath) return event.notePath;
  if (event.type === 'prep' && event.prepForEventId) {
    const mainEv = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).find(e => e.id === event.prepForEventId);
    if (mainEv) {
      if (mainEv.noteId) return mainEv.noteId;
      if (Array.isArray(mainEv.linkedNoteIds) && mainEv.linkedNoteIds.length > 0) return mainEv.linkedNoteIds[0];
      if (mainEv.notePath) return mainEv.notePath;
    }
  }
  if (event.type === 'todo' && event.todoId && typeof getTodoById === 'function') {
    const todo = getTodoById(event.todoId);
    if (todo) {
      if (todo.noteId) return todo.noteId;
      if (Array.isArray(todo.linkedNoteIds) && todo.linkedNoteIds.length > 0) return todo.linkedNoteIds[0];
    }
  }
  return null;
}

function getPlannerEventNoteActionLabel(event: PlannerEventItem | null | undefined): string {
  if (!event) return t('planner.openNote');
  const effectiveNoteId = getPlannerEventEffectiveNoteId(event);
  if (effectiveNoteId && (typeof getNoteById !== 'function' || getNoteById(effectiveNoteId))) {
    return t('planner.openNote');
  }
  return t('planner.generateNewNote') || 'Generate new note';
}

function getPlannerNoteSavingStageText(): string {
  const isCloud = typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase';
  return isCloud
    ? (t('planner.writingNoteContent') || 'Encrypting and saving note content...')
    : (t('planner.savingNoteContentLocal') || 'Saving note content...');
}
if (typeof window !== 'undefined') plWin().getPlannerNoteSavingStageText = getPlannerNoteSavingStageText;
if (typeof globalThis !== 'undefined') plGlobal().getPlannerNoteSavingStageText = getPlannerNoteSavingStageText;

interface PlannerProgressCloser {
  (): void;
  updateStage: (stageText?: string, detailText?: string | null, percentage?: number) => void;
  update: (nextMessage?: string, percentage?: number) => void;
  close: () => void;
}

function _createPlannerProgressDialog(logName: string, resolvedTitle: string, resolvedMessage: string): PlannerProgressCloser {
  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.showProgress === 'function') {
    dialogsBridge.showProgress({ title: resolvedTitle, message: resolvedMessage });
    let isClosed = false;
    const closeCore = () => {
      if (isClosed) return;
      isClosed = true;
      clearTimeout(watchdogTimer);
      if (typeof window !== 'undefined' && plWin().AppBridge?.setProgressBar) {
        try { plWin().AppBridge?.setProgressBar?.(-1); } catch (_e) {}
      }
      dialogsBridge.hideProgress?.();
    };
    const updateStage = (stageText?: string, detailText?: string | null, percentage?: number) => {
      dialogsBridge.updateProgress?.({
        message: stageText || undefined,
        detail: detailText || '',
        percentage,
      });
      if (percentage !== undefined && typeof window !== 'undefined' && plWin().AppBridge?.setProgressBar) {
        const pct = Math.max(0, Math.min(100, typeof percentage === 'number' ? percentage : 0));
        try { plWin().AppBridge?.setProgressBar?.(pct / 100); } catch (_e) {}
      }
    };
    const closeFn: PlannerProgressCloser = Object.assign(closeCore, {
      updateStage,
      update: (nextMessage?: string, percentage?: number) => updateStage(nextMessage, null, percentage),
      close: closeCore,
    });
    const watchdogTimer = setTimeout(() => {
      if (!isClosed) {
        console.warn(`[${logName}] Watchdog timer fired: auto-dismissing progress dialog`);
        closeFn();
      }
    }, 10000);
    return closeFn;
  }
  const noopCore = () => {};
  const noopClose: PlannerProgressCloser = Object.assign(noopCore, {
    updateStage: () => {},
    update: () => {},
    close: noopCore,
  });
  return noopClose;
}

function showPlannerNoteGenerationProgress(message?: string, customTitle?: string): PlannerProgressCloser {
  return _createPlannerProgressDialog(
    'showPlannerNoteGenerationProgress',
    customTitle || t('planner.generatingNoteTitle') || 'Generating note',
    message || t('planner.generatingNoteMessage') || 'Please wait while the note is being generated...'
  );
}

function showPlannerBlocCreationProgress(message?: string, customTitle?: string): PlannerProgressCloser {
  return _createPlannerProgressDialog(
    'showPlannerBlocCreationProgress',
    customTitle || t('planner.creatingBlocTitle') || 'Creating bloc',
    message || t('planner.creatingBlocMessage') || 'Please wait while the bloc is being scheduled...'
  );
}

function findNextAvailablePlannerSlot(durationMins: number): { date: string; startTime: string; endTime: string } {
  const now = new Date();
  const startMins = timeToMinutes(workStartTime || '09:00');
  const endMins = timeToMinutes(workEndTime || '18:30');
  const workingDays = (plannerWorkingDays && plannerWorkingDays.length > 0) ? plannerWorkingDays : [1, 2, 3, 4, 5];

  // Try up to 14 days
  for (let i = 0; i < 14; i++) {
    const checkDate = new Date(now);
    checkDate.setDate(now.getDate() + i);

    // Check if it is a working day
    const dayOfWeek = checkDate.getDay();
    if (!workingDays.includes(dayOfWeek)) {
      continue;
    }

    const dateStr = formatLocalDateValue(checkDate);
    // Find all existing events on this date
    const dayEvents = plannerEvents.filter(e => e.date === dateStr);

    let searchStartMins = startMins;
    if (i === 0) {
      // It's today, so start searching from max(startMins, now aligned to next 15-minute boundary)
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const alignedNowMins = Math.ceil(nowMins / 15) * 15;
      searchStartMins = Math.max(startMins, alignedNowMins);
    }

    for (let currentMins = searchStartMins; currentMins + durationMins <= endMins; currentMins += 15) {
      const slotStart = currentMins;
      const slotEnd = currentMins + durationMins;

      const hasOverlap = dayEvents.some(ev => {
        const evStart = timeToMinutes(ev.startTime);
        const evEnd = timeToMinutes(ev.endTime);
        return (slotStart < evEnd && slotEnd > evStart);
      });

      if (!hasOverlap) {
        return {
          date: dateStr,
          startTime: minutesToTime(slotStart),
          endTime: minutesToTime(slotEnd)
        };
      }
    }
  }

  // Fallback
  return {
    date: formatLocalDateValue(now),
    startTime: '10:00',
    endTime: minutesToTime(timeToMinutes('10:00') + durationMins)
  };
}

// Find the best available slot for a prep block before a given call.
// Priority:
//   1. Right before the call (callStart - duration) if free and within working hours
//   2. Next available slot scanning backwards through same-day working hours
//   3. Previous calendar day in working hours (future slots only)
//   4. Fallback: after working hours on the call's day
function _findSmartPrepSlot(callDate: string, callStartTime: string, prepDurationMins: number, events: PlannerEventItem[] = plannerEvents) {
  const workStartMin = timeToMinutes(workStartTime || '09:00');
  const workEndMin = timeToMinutes(workEndTime || '18:30');
  const callStartMin = timeToMinutes(callStartTime);

  const now = new Date();
  const nowDateStr = formatLocalDateValue(now);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  function eventsOnDate(dateStr: string) {
    return events.filter(e => e.date === dateStr);
  }

  function isSlotFree(dateStr: string, slotStart: number, slotEnd: number) {
    return !eventsOnDate(dateStr).some(ev => {
      const evStart = timeToMinutes(ev.startTime);
      const evEnd = timeToMinutes(ev.endTime);
      return slotStart < evEnd && slotEnd > evStart;
    });
  }

  function isInFuture(dateStr: string, slotStart: number) {
    if (dateStr > nowDateStr) return true;
    if (dateStr < nowDateStr) return false;
    return slotStart >= nowMins;
  }

  // Step 1: ideal slot — immediately before the call, within working hours
  const idealStart = callStartMin - prepDurationMins;
  if (idealStart >= workStartMin && isSlotFree(callDate, idealStart, callStartMin)) {
    return { date: callDate, startTime: minutesToTime(idealStart), endTime: callStartTime };
  }

  // Step 2: scan backwards through same-day working hours for any free slot before the call
  const upperBound = Math.min(callStartMin, workEndMin) - prepDurationMins;
  for (let s = upperBound; s >= workStartMin; s -= 15) {
    const e = s + prepDurationMins;
    if (e > callStartMin) continue; // must end before the call
    if (isSlotFree(callDate, s, e)) {
      return { date: callDate, startTime: minutesToTime(s), endTime: minutesToTime(e) };
    }
  }

  // Step 3: previous calendar day, working hours, future slots only
  const prevDate = parseLocalDateValue(callDate) || new Date(); // new Date('YYYY-MM-DD') is UTC: a day early in the Americas
  prevDate.setDate(prevDate.getDate() - 1);
  const prevDateStr = formatLocalDateValue(prevDate);
  for (let s = workStartMin; s + prepDurationMins <= workEndMin; s += 15) {
    const e = s + prepDurationMins;
    if (!isInFuture(prevDateStr, s)) continue;
    if (isSlotFree(prevDateStr, s, e)) {
      return { date: prevDateStr, startTime: minutesToTime(s), endTime: minutesToTime(e) };
    }
  }

  // Step 4: fallback — after working hours on the call's day
  return {
    date: callDate,
    startTime: minutesToTime(workEndMin),
    endTime: minutesToTime(workEndMin + prepDurationMins),
    afterHours: true
  };
}

// Draw red visual line for the current hour/minute
function drawCurrentTimeLine() {
  const todayStr = (typeof formatLocalDateValue === 'function')
    ? formatLocalDateValue(new Date())
    : new Date().toISOString().slice(0, 10);

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  _plannerBridge?.setCurrentTime?.({
    todayStr,
    minutes: currentMinutes,
    timeStr,
  });
}
plWin().drawCurrentTimeLine = drawCurrentTimeLine;

function clearPlannerCurrentTimeLineRefresh() {
  if (_plannerCurrentTimeRefreshKickoff) {
    clearTimeout(_plannerCurrentTimeRefreshKickoff);
    _plannerCurrentTimeRefreshKickoff = null;
  }
  if (_plannerCurrentTimeRefreshTimer) {
    clearInterval(_plannerCurrentTimeRefreshTimer);
    _plannerCurrentTimeRefreshTimer = null;
  }
}
plWin().clearPlannerCurrentTimeLineRefresh = clearPlannerCurrentTimeLineRefresh;

function schedulePlannerCurrentTimeLineRefresh() {
  clearPlannerCurrentTimeLineRefresh();

  let shownDay = formatLocalDateValue(new Date());
  const tick = () => {
    if (typeof activeTab === 'undefined' || activeTab === 'planner') {
      const day = formatLocalDateValue(new Date());
      if (day !== shownDay) {
        shownDay = day;
        renderPlanner(); // "today" moved to the next column
        return;
      }
      drawCurrentTimeLine();
    }
  };

  drawCurrentTimeLine();

  const now = new Date();
  const delayToNextMinute = Math.max(250, ((60 - now.getSeconds()) * 1000) - now.getMilliseconds());

  _plannerCurrentTimeRefreshKickoff = setTimeout(() => {
    tick();
    _plannerCurrentTimeRefreshTimer = setInterval(tick, 60 * 1000);
  }, delayToNextMinute);
}
plWin().schedulePlannerCurrentTimeLineRefresh = schedulePlannerCurrentTimeLineRefresh;

function _computePlannerDayZonesData(dateStr: string): { offHoursZones: PlannerGridOffHoursZone[]; unplannedSlots: PlannerGridUnplannedSlot[] } {
  const workStartMin = timeToMinutes((typeof workStartTime !== 'undefined' && workStartTime) ? workStartTime : '09:00');
  const workEndMin = timeToMinutes((typeof workEndTime !== 'undefined' && workEndTime) ? workEndTime : '18:30');
  const gridStart = 0; // 00:00
  const gridEnd = 1440; // 24:00
  const pxPerMin = 80 / 60;

  const offHoursZones: PlannerGridOffHoursZone[] = [];
  const preWorkH = Math.max(0, workStartMin - gridStart);
  if (preWorkH > 0) {
    offHoursZones.push({ topPx: 0, heightPx: preWorkH * pxPerMin });
  }
  const postWorkStart = Math.min(gridEnd, workEndMin);
  const postWorkH = gridEnd - postWorkStart;
  if (postWorkH > 0) {
    offHoursZones.push({ topPx: (postWorkStart - gridStart) * pxPerMin, heightPx: postWorkH * pxPerMin });
  }

  const eventsList = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const dayEvents = eventsList
    .filter(e => e && e.date === dateStr)
    .map(e => ({ s: timeToMinutes(e.startTime), en: timeToMinutes(e.endTime) }))
    .filter(e => !isNaN(e.s) && !isNaN(e.en) && e.en > e.s)
    .sort((a, b) => a.s - b.s);

  const unplannedSlots: PlannerGridUnplannedSlot[] = [];
  let cursor = Math.max(gridStart, workStartMin);
  const workEnd = Math.min(gridEnd, workEndMin);

  for (const ev of dayEvents) {
    const evStart = Math.max(workStartMin, ev.s);
    const evEnd = Math.min(workEndMin, ev.en);
    if (evStart > cursor && cursor < workEnd) {
      const gapStart = cursor;
      const gapEnd = Math.min(evStart, workEnd);
      if (gapEnd > gapStart) {
        unplannedSlots.push({
          topPx: (gapStart - gridStart) * pxPerMin,
          heightPx: (gapEnd - gapStart) * pxPerMin,
          startTime: minutesToTime(gapStart),
          endTime: minutesToTime(gapEnd),
        });
      }
    }
    if (evEnd > cursor) cursor = evEnd;
  }

  if (cursor < workEnd) {
    unplannedSlots.push({
      topPx: (cursor - gridStart) * pxPerMin,
      heightPx: (workEnd - cursor) * pxPerMin,
      startTime: minutesToTime(cursor),
      endTime: minutesToTime(workEnd),
    });
  }

  return { offHoursZones, unplannedSlots };
}

// Add off-hours dim zones and unplanned-time indicators for each day column

interface PlannerResizeCardEl extends HTMLElement {
  _pendingEndTime?: string;
  _pendingStartTime?: string;
}

function _startPlannerEventResize(e: MouseEvent, eventId: string, edge: string) {
  e.stopPropagation();
  e.preventDefault();
  const evObj = plannerEvents.find(ev => ev.id === eventId);
  if (!evObj) return;

  const targetEl = e.currentTarget as HTMLElement | null;
  const card = targetEl?.closest?.('.planner-event-card') as PlannerResizeCardEl | null;
  const col = card?.closest?.('.planner-day-col') as HTMLElement | null;
  if (!card || !col) return;

  // The card stays mounted between renders, so a time left over from an earlier drag must not be applied
  delete card._pendingStartTime;
  delete card._pendingEndTime;

  const colRect = col.getBoundingClientRect();
  const pxPerMin = 80 / 60;
  const gridStart = 0;

  const startMinRaw = timeToMinutes(evObj.startTime);
  const endMinRaw = timeToMinutes(evObj.endTime);
  const isTimeInvalid = isNaN(startMinRaw) || isNaN(endMinRaw) || endMinRaw <= startMinRaw;
  const defaultWorkStartMins = timeToMinutes(workStartTime || '09:00');
  const isBottom = edge === 'bottom';
  const anchorStartMin = isTimeInvalid ? defaultWorkStartMins : startMinRaw;
  const anchorEndMin = isTimeInvalid ? (defaultWorkStartMins + (parseInt(String(evObj.duration ?? ''), 10) || 30)) : endMinRaw;

  const tooltip = document.createElement('div');
  tooltip.className = 'planner-resize-tooltip';
  document.body.appendChild(tooltip);

  function onMove(mv: MouseEvent) {
    if (!card) return;
    const y = mv.clientY - colRect.top;
    const rawMin = gridStart + y / pxPerMin;
    const snapped = Math.round(rawMin / 15) * 15;
    if (isBottom) {
      const newEndMin = Math.max(anchorStartMin + 15, Math.min(1440, snapped));
      const newEndTime = minutesToTime(newEndMin);
      card.style.height = `${(newEndMin - anchorStartMin) * pxPerMin}px`;
      const elStart = card.querySelector('.planner-event-time-start');
      const elEnd = card.querySelector('.planner-event-time-end');
      if (elStart) elStart.textContent = evObj?.startTime || '';
      if (elEnd) elEnd.textContent = newEndTime;
      card.classList.toggle('short-event', (newEndMin - anchorStartMin) <= 15);
      card._pendingEndTime = newEndTime;
      tooltip.textContent = `${evObj?.startTime || ''} – ${newEndTime}`;
    } else {
      const newStartMin = Math.min(anchorEndMin - 15, Math.max(0, snapped));
      const newStartTime = minutesToTime(newStartMin);
      card.style.top = `${(newStartMin - gridStart) * pxPerMin}px`;
      card.style.height = `${(anchorEndMin - newStartMin) * pxPerMin}px`;
      const elStart = card.querySelector('.planner-event-time-start');
      const elEnd = card.querySelector('.planner-event-time-end');
      if (elStart) elStart.textContent = newStartTime;
      if (elEnd) elEnd.textContent = evObj?.endTime || '';
      card.classList.toggle('short-event', (anchorEndMin - newStartMin) <= 15);
      card._pendingStartTime = newStartTime;
      tooltip.textContent = `${newStartTime} – ${evObj?.endTime || ''}`;
    }
    tooltip.style.left = `${mv.clientX + 14}px`;
    tooltip.style.top = `${mv.clientY - 18}px`;
  }

  function onUp() {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    tooltip.remove();
    if (!card || !evObj) return;
    if (isBottom && card._pendingEndTime && card._pendingEndTime !== evObj.endTime) {
      if (isTimeInvalid) evObj.startTime = minutesToTime(anchorStartMin);
      evObj.endTime = card._pendingEndTime;
      delete card._pendingEndTime;
      savePlanner();
      renderPlanner();
    } else if (!isBottom && card._pendingStartTime && card._pendingStartTime !== evObj.startTime) {
      evObj.startTime = card._pendingStartTime;
      if (isTimeInvalid) evObj.endTime = minutesToTime(anchorEndMin);
      delete card._pendingStartTime;
      savePlanner();
      renderPlanner();
    }
  }

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}

// Initialise top and bottom drag resize handles on rendered event cards

// Select event to inspect
function selectPlannerEvent(eventId: string) {
  selectedPlannerEventId = selectedPlannerEventId === eventId ? null : eventId;
  if (selectedPlannerEventId) {
    plannerActivePaneTab = 'details';
    try { sessionStorage.setItem('secretaryPlannerActivePaneTab', plannerActivePaneTab); } catch (e) { }
  }
  renderPlanner();
}

// Click empty space cell to schedule
function clickEmptySlot(dateStr: string, startTime: string, endTime: string) {
  openPlanEventModal({
    type: 'call',
    title: '',
    date: dateStr,
    startTime: startTime,
    endTime: endTime
  });
}

// ── Right Sidebar: Inspector ──
function renderPlannerInspector() {
  const bridge = typeof window !== 'undefined' ? _plannerBridge : null;
  if (!bridge || typeof bridge.syncInspector !== 'function') return;

  if (typeof selectedPlannerEventId === 'undefined' || !selectedPlannerEventId) {
    bridge.syncInspector(null);
    return;
  }

  const event = plannerEvents.find(e => e.id === selectedPlannerEventId);
  if (!event) {
    bridge.syncInspector(null);
    return;
  }

  // Find tags of note/todo
  let notePath = '';
  let todoId = '';
  let hasNoteOrCustom = false;
  let eventGroupTags: string[] = [];
  let eventMajorTags: string[] = [];
  let eventTopicTags: string[] = [];
  let tags: string[] = [];

  const effectiveNoteId = getPlannerEventEffectiveNoteId(event);
  if (effectiveNoteId) {
    const note = getNoteById(effectiveNoteId);
    if (note) {
      notePath = note.path;
      hasNoteOrCustom = true;
      eventGroupTags = note.group_tags || [];
      eventMajorTags = note.major_topic_tags || [];
      eventTopicTags = note.topic_tags || [];
      tags = [...new Set([...eventGroupTags, ...eventMajorTags, ...eventTopicTags])];
    }
  } else if ((event.group_tags && event.group_tags.length) || (event.major_topic_tags && event.major_topic_tags.length) || (event.topic_tags && event.topic_tags.length)) {
    hasNoteOrCustom = true;
    eventGroupTags = event.group_tags || [];
    eventMajorTags = event.major_topic_tags || [];
    eventTopicTags = event.topic_tags || [];
    tags = [...new Set([...eventGroupTags, ...eventMajorTags, ...eventTopicTags])];
  } else if (event.type === 'todo' && event.todoId) {
    todoId = event.todoId;
    const todo = getTodoById(todoId);
    if (todo) {
      if (todo.noteId) {
        const note = getNoteById(todo.noteId);
        if (note) {
          notePath = note.path;
          hasNoteOrCustom = true;
          eventGroupTags = note.group_tags || [];
          eventMajorTags = note.major_topic_tags || [];
          eventTopicTags = note.topic_tags || [];
          tags = [...new Set([...eventGroupTags, ...eventMajorTags, ...eventTopicTags])];
        }
      } else {
        tags = [...new Set([todo.priority, todo.status].filter((x): x is string => Boolean(x)))];
      }
    }
  }

  const editorGroupTags = eventGroupTags.length ? eventGroupTags : (event.group_tags || []);
  const editorMajorTags = eventMajorTags.length ? eventMajorTags : (event.major_topic_tags || []);
  const editorTopicTags = eventTopicTags.length ? eventTopicTags : (event.topic_tags || []);

  // Associated notes intrinsically linked via the same recurrence series,
  // then complemented by tag-based related notes.
  const intrinsicAssociatedNotes = getIntrinsicAssociatedNotesForPlannerEvent(event, 6);
  const relatedNotesByTags = getRelatedNotesForTags(tags, event.noteId || (todoId ? getTodoById(todoId)?.noteId : ''), 6);
  const relatedNotes: PlannerNoteItem[] = [];
  const seenRelated = new Set<string>();
  intrinsicAssociatedNotes.forEach(n => {
    if (!n || !n.id || seenRelated.has(n.id)) return;
    seenRelated.add(n.id);
    relatedNotes.push(n);
  });
  relatedNotesByTags.forEach(n => {
    if (!n || !n.id || seenRelated.has(n.id)) return;
    seenRelated.add(n.id);
    relatedNotes.push(n);
  });

  const eventTypeLabel: string = (event.type ? t(`planner.${event.type}`) : '') || event.type || '';

  let btnContainer = '';
  if (plannerEventSupportsNoteAction(event)) {
    const noteActionLabel = getPlannerEventNoteActionLabel(event);
    btnContainer += `
      <button class="planner-inspector-action-btn primary" onclick="openNoteForEvent(plannerEvents.find(e => e.id === ${jq(event.id)}))" title="${escA(noteActionLabel)}">
        ${escH(noteActionLabel)}
      </button>
    `;
  }

  const noteAssociationEntries: Array<{ note: PlannerNoteItem; selected: boolean }> = [];
  const noteSeenIds = new Set<string>();
  const pushNoteEntry = (note: PlannerNoteItem | null | undefined, selected = false): void => {
    if (!note || !note.id || noteSeenIds.has(note.id)) return;
    noteSeenIds.add(note.id);
    noteAssociationEntries.push({ note, selected });
  };
  if (effectiveNoteId) pushNoteEntry(getNoteById(effectiveNoteId), true);
  relatedNotes.forEach(note => pushNoteEntry(note, false));
  noteAssociationEntries.sort((a, b) => _plannerInspectorEventSortDate(a.note, b.note));

  const linkedTodoIds = getPlannerEventLinkedTodoIds(event, { includePrimary: false });
  const todoAssociationEntries: Array<{ todo: PlannerTodoItem; selected: boolean }> = [];
  const todoSeenIds = new Set<string>();
  const pushTodoEntry = (todo: PlannerTodoItem | null | undefined, selected = false): void => {
    if (!todo || !todo.id || todoSeenIds.has(todo.id)) return;
    todoSeenIds.add(todo.id);
    todoAssociationEntries.push({ todo, selected });
  };
  if (event.todoId) pushTodoEntry(getTodoById(event.todoId), true);
  linkedTodoIds.forEach(id => pushTodoEntry(getTodoById(id), false));
  todoAssociationEntries.sort((a, b) => _plannerInspectorTodoSort(a.todo, b.todo));

  const prepAssociationEntries = (plannerEvents || [])
    .filter(pe => pe && pe.type === 'prep' && pe.prepForEventId === event.id)
    .sort((a, b) => `${a.date || ''} ${a.startTime || ''}`.localeCompare(`${b.date || ''} ${b.startTime || ''}`));

  const chainEvents = event.recurrenceId
    ? (plannerEvents || []).filter(e => e.recurrenceId === event.recurrenceId)
    : [];
  chainEvents.sort((a, b) => {
    const aTime = `${a.date || ''}T${a.startTime || '00:00'}`;
    const bTime = `${b.date || ''}T${b.startTime || '00:00'}`;
    return aTime.localeCompare(bTime);
  });

  const allInspectorTags = [...new Set([
    ...(eventGroupTags || []),
    ...(eventMajorTags || []),
    ...(eventTopicTags || []),
    ...(event.group_tags || []),
    ...(event.major_topic_tags || []),
    ...(event.topic_tags || [])
  ])].filter(Boolean);

  {
    const prepRows = prepAssociationEntries.map(prep => ({
      id: `prep-${prep.id}`,
      title: prep.title || t('planner.prepHours'),
      subtitle: `${prep.date || ''} · ${prep.startTime || ''}-${prep.endTime || ''}`.trim(),
      rowTitle: t('planner.focusPrepSessionTooltip') || 'Click or double-click to focus preparation session',
      removeTitle: t('planner.removePreparationSession') || 'Remove preparation session',
      onClick: () => selectPlannerEventAndFocus(prep.id),
      onDblClick: () => selectPlannerEventAndFocus(prep.id),
      onRemove: () => removePlannerInspectorPrepAssociation(event.id, prep.id)
    }));

    const noteRows: PlannerInspectorAssocRow[] = [];
    if (!effectiveNoteId && !noteAssociationEntries.some(e => e.selected)) {
      noteRows.push({
        id: `note-dummy-${event.id}`,
        title: t('planner.defaultDummyNoteLabel') || 'Create Template Note',
        subtitle: t('planner.defaultDummyNoteHint') || 'Click here to create now, remove to change',
        rowTitle: t('planner.defaultDummyNoteHint') || 'Click here to create note template',
        dummy: true,
        onClick: () => openNoteForEvent(event),
        onDblClick: () => openNoteForEvent(event)
      });
    }
    noteAssociationEntries.forEach(entry => {
      const note = entry.note;
      const noteIdStr = String(note.id || '');
      noteRows.push({
        id: `note-${noteIdStr}`,
        title: note.title || t('common.untitled'),
        subtitle: _plannerNoteSubtitle(note, event),
        selected: !!entry.selected,
        rowTitle: t('planner.openLinkedNoteTooltip') || 'Click or double-click to open note',
        removeTitle: t('planner.removeToChange') || 'Remove to change',
        onClick: () => openPlannerLinkedNote(noteIdStr),
        onDblClick: () => openPlannerLinkedNote(noteIdStr),
        onRemove: () => removePlannerInspectorNoteAssociation(event.id, noteIdStr)
      });
    });

    const todoRows = [
      {
        id: `todo-dummy-${event.id}`,
        title: t('planner.associateTaskToType', { type: eventTypeLabel }) || `Associate Task to this ${eventTypeLabel}`,
        subtitle: t('planner.clickHereCreateNow') || 'Click here to create now',
        rowTitle: t('planner.clickHereCreateNow') || 'Click here to create now',
        dummy: true,
        onClick: () => editPlannerEvent(event.id),
        onDblClick: () => editPlannerEvent(event.id)
      },
      ...todoAssociationEntries.map(entry => {
        const todo = entry.todo;
        return {
          id: `todo-${todo.id}`,
          title: todo.title || todo.id,
          subtitle: _plannerTodoSubtitle(todo),
          selected: !!entry.selected,
          rowTitle: t('todo.openTodoTooltip') || 'Click or double-click to open task',
          removeTitle: t('planner.removeToChange') || 'Remove to change',
          onClick: () => openTodoOverlay(todo.id),
          onDblClick: () => openTodoOverlay(todo.id),
          onRemove: () => removePlannerInspectorTodoAssociation(event.id, todo.id)
        };
      })
    ];

    bridge.syncInspector({
      eventId: event.id,
      eventType: event.type || 'custom',
      eventTypeLabel,
      title: event.title || '',
      date: event.date || '',
      endDate: event.endDate || undefined,
      allDay: Boolean(event.allDay),
      startTime: event.startTime || '',
      endTime: event.endTime || '',
      collaborators: Array.isArray(event.collaborators) ? [...event.collaborators] : [],
      tags: allInspectorTags,
      showPrepSection: event.type === 'call' || event.type === 'sync' || prepAssociationEntries.length > 0,
      prepRows,
      showNoteSection: plannerEventSupportsNoteAction(event),
      noteRows,
      showTodoSection: event.type === 'todo' || todoAssociationEntries.length > 0,
      todoRows,
      recurrenceId: event.recurrenceId || undefined,
      recurrenceChain: chainEvents.map(e => ({
        id: e.id,
        date: e.date || '',
        startTime: e.startTime || '',
        endTime: e.endTime || '',
        active: e.id === event.id
      })),
      canContinueWork: event.type !== 'ooo'
    });
  }
}

// Find notes sharing the same tags prioritised by hierarchical overlap, then sorted by date (excluding active note)
function getRelatedNotesForTags(tags: string[], excludeNoteId: string | null | undefined, limit = 6): PlannerNoteItem[] {
  if (!tags || !tags.length) return [];

  // Find source note if possible to extract exact tag fields
  const sourceNote = manifest.find(n => n.id === excludeNoteId || n.path === excludeNoteId);

  let sourceGroups: string[] = [];
  let sourceMajors: string[] = [];
  let sourceTopics: string[] = [];

  if (sourceNote) {
    sourceGroups = (sourceNote.group_tags || []).map((t: string) => String(t).toLowerCase());
    sourceMajors = (sourceNote.major_topic_tags || []).map((t: string) => String(t).toLowerCase());
    sourceTopics = (sourceNote.topic_tags || []).map((t: string) => String(t).toLowerCase());
  } else {
    // Fallback classification
    const knownGroups = new Set(knownTagsForType('group').map((t: string) => String(t).toLowerCase()));
    const knownMajors = new Set(knownTagsForType('major').map((t: string) => String(t).toLowerCase()));
    const knownTopics = new Set(knownTagsForType('topic').map((t: string) => String(t).toLowerCase()));

    tags.forEach((t: string) => {
      const lower = String(t).toLowerCase();
      if (knownGroups.has(lower)) sourceGroups.push(lower);
      if (knownMajors.has(lower)) sourceMajors.push(lower);
      if (knownTopics.has(lower)) sourceTopics.push(lower);
    });
  }

  function noteHasTag(noteList: string[] | undefined, sourceList: string[]): boolean {
    const tagContainsFn = plWin().tagArrayContains;
    if (typeof tagContainsFn === 'function') {
      return (sourceList || []).some((srcTag: string) => tagContainsFn(noteList, srcTag));
    }
    return (noteList || []).some((t: string) => (sourceList || []).includes(String(t).toLowerCase()));
  }

  const scoredNotes: Array<{ note: PlannerNoteItem; score: number }> = [];
  for (const n of manifest) {
    if (excludeNoteId && (n.id === excludeNoteId || n.path === excludeNoteId)) continue;

    const hasSameGroup = noteHasTag(n.group_tags, sourceGroups);
    const hasSameMajor = noteHasTag(n.major_topic_tags, sourceMajors);
    const hasSameTopic = noteHasTag(n.topic_tags, sourceTopics);

    let score = 0;
    if (hasSameGroup && hasSameMajor && hasSameTopic) {
      score = 4;
    } else if (hasSameTopic) {
      score = 3;
    } else if (hasSameMajor) {
      score = 2;
    } else if (hasSameGroup) {
      score = 1;
    }

    if (score > 0) {
      scoredNotes.push({ note: n, score });
    }
  }

  // Sort by score descending, then by date descending (newest first)
  scoredNotes.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const dateA = a.note.date || '';
    const dateB = b.note.date || '';
    if (dateB !== dateA) {
      return dateB > dateA ? 1 : -1;
    }
    return 0;
  });

  return scoredNotes.map(x => x.note).slice(0, limit);
}

function normalizePlannerLinkedNoteIds(noteIds: unknown, primaryNoteId = ''): string[] {
  const primary = String(primaryNoteId || '').trim();
  const cleaned = Array.from(new Set((Array.isArray(noteIds) ? noteIds : [])
    .map(v => String(v || '').trim())
    .filter(Boolean)));
  if (primary && !cleaned.includes(primary)) cleaned.unshift(primary);
  return cleaned;
}

function getPlannerEventLinkedNoteIds(event: PlannerEventItem | null | undefined, options: { includePrimary?: boolean } = {}): string[] {
  const includePrimary = options.includePrimary !== false;
  if (!event) return [];
  const primary = String(event.noteId || '').trim();
  const linked = Array.isArray(event.linkedNoteIds) ? event.linkedNoteIds : [];
  if (includePrimary) return normalizePlannerLinkedNoteIds([primary, ...linked], primary);
  return normalizePlannerLinkedNoteIds(linked).filter(id => id !== primary);
}

function normalizePlannerLinkedTodoIds(todoIds: unknown, primaryTodoId = ''): string[] {
  const primary = String(primaryTodoId || '').trim();
  const cleaned = Array.from(new Set((Array.isArray(todoIds) ? todoIds : [])
    .map(v => String(v || '').trim())
    .filter(Boolean)));
  if (primary && !cleaned.includes(primary)) cleaned.unshift(primary);
  return cleaned;
}

function getPlannerEventLinkedTodoIds(event: PlannerEventItem | null | undefined, options: { includePrimary?: boolean } = {}): string[] {
  const includePrimary = options.includePrimary !== false;
  if (!event) return [];
  const primary = String(event.todoId || '').trim();
  const linked = Array.isArray(event.linkedTodoIds) ? event.linkedTodoIds : [];
  if (includePrimary) return normalizePlannerLinkedTodoIds([primary, ...linked], primary);
  return normalizePlannerLinkedTodoIds(linked).filter(id => id !== primary);
}

async function setPlannerEventAssociatedNote(eventId: string, noteId: string, shouldLink = true): Promise<boolean> {
  const targetEventId = String(eventId || '').trim();
  const targetNoteId = String(noteId || '').trim();
  if (!targetEventId || !targetNoteId) return false;

  const event = (plannerEvents || []).find(e => String(e?.id || '').trim() === targetEventId);
  if (!event) return false;

  const type = String(event.type || '').toLowerCase();
  if (type === 'ooo' || type === 'custom') return false;

  const primary = String(event.noteId || '').trim();
  if (shouldLink && primary && primary === targetNoteId) return false;

  const before = normalizePlannerLinkedNoteIds(event.linkedNoteIds || []);
  const next = shouldLink
    ? normalizePlannerLinkedNoteIds([...before, targetNoteId], primary).filter(id => id !== primary)
    : normalizePlannerLinkedNoteIds(before.filter(id => id !== targetNoteId), primary).filter(id => id !== primary);

  if (JSON.stringify(before) === JSON.stringify(next)) return false;
  event.linkedNoteIds = next;

  if (type === 'call' || type === 'sync') {
    (plannerEvents || []).forEach(pe => {
      if (pe.type === 'prep' && pe.prepForEventId === event.id) {
        pe.linkedNoteIds = normalizePlannerLinkedNoteIds(next, pe.noteId || '').filter(id => id !== String(pe.noteId || '').trim());
      }
    });
  }

  await savePlanner();
  if (typeof renderPlanner === 'function') renderPlanner();
  return true;
}

async function syncPlannerAssociationsFromNote(noteId: string, { addedNoteId = '', addedTodoId = '' }: { addedNoteId?: string; addedTodoId?: string } = {}): Promise<boolean> {
  const sourceNoteId = String(noteId || '').trim();
  const nextNoteId = String(addedNoteId || '').trim();
  const nextTodoId = String(addedTodoId || '').trim();
  if (!sourceNoteId) return false;

  let changed = false;
  plannerEvents.forEach(event => {
    if (!event || String(event.noteId || '').trim() !== sourceNoteId) return;
    const type = String(event.type || '').toLowerCase();

    if (nextNoteId && nextNoteId !== sourceNoteId && type !== 'ooo' && type !== 'custom') {
      const nextLinkedNotes = normalizePlannerLinkedNoteIds([...(Array.isArray(event.linkedNoteIds) ? event.linkedNoteIds : []), nextNoteId], sourceNoteId);
      if (JSON.stringify(nextLinkedNotes) !== JSON.stringify(event.linkedNoteIds || [])) {
        event.linkedNoteIds = nextLinkedNotes;
        changed = true;
      }
    }

    if (!nextTodoId) return;
    if (type === 'todo') {
      if (!event.todoId) {
        event.todoId = nextTodoId;
        changed = true;
      }
      return;
    }
    if (type === 'call' || type === 'sync' || type === 'prep') {
      const nextLinkedTodos = normalizePlannerLinkedTodoIds([...(Array.isArray(event.linkedTodoIds) ? event.linkedTodoIds : []), nextTodoId]);
      if (JSON.stringify(nextLinkedTodos) !== JSON.stringify(event.linkedTodoIds || [])) {
        event.linkedTodoIds = nextLinkedTodos;
        changed = true;
      }
    }
  });

  if (!changed) return false;
  await savePlanner();
  if (typeof renderPlanner === 'function') renderPlanner();
  return true;
}

function getIntrinsicAssociatedNotesForPlannerEvent(event: PlannerEventItem | null | undefined, limit = 6): PlannerNoteItem[] {
  if (!event || !Array.isArray(plannerEvents)) return [];

  const sourceNoteId = event.noteId || '';
  const sourceDate = event.date || '';
  type IntrinsicPseudoOrEvent = { id?: string; noteId?: string; date?: string; startTime?: string };
  const byNoteId = new Map<string, IntrinsicPseudoOrEvent>();

  const explicitLinked = getPlannerEventLinkedNoteIds(event, { includePrimary: false });
  explicitLinked.forEach(id => {
    if (id === sourceNoteId) return;
    const pseudoEvent: IntrinsicPseudoOrEvent = {
      id: `linked-${id}`,
      noteId: id,
      date: sourceDate,
      startTime: event.startTime || ''
    };
    byNoteId.set(id, pseudoEvent);
  });

  if (!event.recurrenceId) {
    return Array.from(byNoteId.values())
      .map(e => (e.noteId ? getNoteById(e.noteId) : null))
      .filter((n): n is PlannerNoteItem => Boolean(n))
      .slice(0, Math.max(0, limit));
  }

  plannerEvents
    .filter(e => e && e.recurrenceId === event.recurrenceId && e.type !== 'prep' && e.noteId && e.noteId !== sourceNoteId)
    .forEach(e => {
      const noteIdKey = e.noteId!;
      const existing = byNoteId.get(noteIdKey);
      if (!existing) {
        byNoteId.set(noteIdKey, e);
        return;
      }
      const existingDelta = Math.abs(new Date(existing.date || 0).getTime() - new Date(sourceDate || 0).getTime());
      const nextDelta = Math.abs(new Date(e.date || 0).getTime() - new Date(sourceDate || 0).getTime());
      if (nextDelta < existingDelta || (nextDelta === existingDelta && (e.startTime || '') < (existing.startTime || ''))) {
        byNoteId.set(noteIdKey, e);
      }

      const linkedIds = getPlannerEventLinkedNoteIds(e, { includePrimary: false });
      linkedIds.forEach(id => {
        if (!id || id === sourceNoteId) return;
        if (!byNoteId.has(id)) {
          byNoteId.set(id, {
            id: `linked-${id}`,
            noteId: id,
            date: e.date || sourceDate,
            startTime: e.startTime || ''
          });
        }
      });
    });

  const noteEntries = Array.from(byNoteId.values())
    .map(e => ({ event: e, note: e.noteId ? getNoteById(e.noteId) : null }))
    .filter((entry): entry is { event: IntrinsicPseudoOrEvent; note: PlannerNoteItem } => !!entry.note)
    .sort((a, b) => {
      const aDate = a.event?.date || '';
      const bDate = b.event?.date || '';
      const dateCmp = bDate.localeCompare(aDate);
      if (dateCmp !== 0) return dateCmp;
      return (a.event?.startTime || '').localeCompare(b.event?.startTime || '');
    })
    .slice(0, Math.max(0, limit));

  return noteEntries.map(entry => entry.note);
}

// ── Event Modals: Creation & Editing ──

function closePlannerDynamicModal() {
  if (typeof window !== 'undefined' && _plannerDialogsBridge?.closeEventModal) {
    _plannerDialogsBridge.closeEventModal();
  }
}
if (typeof window !== 'undefined') plWin().closePlannerDynamicModal = closePlannerDynamicModal;

function getHeaderPrefixAndSuffix(type: string, _lang?: string, isEdit = false): { prefix: string; suffix: string } {
  let prefix = '';
  let suffix = '';

  // Types that are grammatically feminine in French
  const feminineTypes = new Set(['sync', 'prep', 'todo', 'work']);
  const isFeminine = feminineTypes.has(type);

  if (isEdit) {
    if (type === 'ooo') {
      prefix = t('planner.headerModifyOoo');
    } else if (isFeminine) {
      prefix = t('planner.headerEditFeminine');
    } else {
      prefix = t('planner.headerEdit');
    }
    suffix = t('planner.headerSuffixEdit');
  } else {
    if (type === 'ooo') {
      prefix = t('planner.headerMarkOoo');
      suffix = t('planner.headerSuffixOoo');
    } else if (isFeminine) {
      prefix = t('planner.headerScheduleFeminine');
      suffix = t('planner.headerSuffixSchedule');
    } else {
      prefix = t('planner.headerSchedule');
      suffix = t('planner.headerSuffixSchedule');
    }
  }
  return {
    prefix: typeof prefix === 'string' ? prefix : '',
    suffix: typeof suffix === 'string' ? suffix : ''
  };
}

function getHeaderOptionsHtml(_lang: string | undefined, currentType: string): string {
  const isSelected = (t_val: string): string => t_val === currentType ? 'selected' : '';
  const types = currentType === 'personal'
    ? ['call', 'sync', 'prep', 'todo', 'work', 'ooo', 'custom', 'personal']
    : ['call', 'sync', 'prep', 'todo', 'work', 'ooo', 'custom'];
  return types.map(type => {
    const label = t('planner.' + type) || type;
    // Nur das reine Label zurückgeben, da die Erklärung im separaten Info-Kasten steht
    return `<option value="${type}" ${isSelected(type)}>${escH(label)}</option>`;
  }).join('\n        ');
}

// Open Plan Event overlay
// ─── OOO full-day helpers ────────────────────────────────────────────────────

/**
 * Return an array of YYYY-MM-DD strings for every date in [startStr, endStr] inclusive.
 */
function getAllDatesInRange(startStr: string, endStr?: string): string[] {
  const dates: string[] = [];
  const start = parseLocalDateValue(startStr);
  const end = parseLocalDateValue(endStr || startStr);
  if (!start || !end) return dates;
  const cur = new Date(start);
  while (cur <= end) {
    dates.push(formatLocalDateValue(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

/**
 * After saving a full-day OOO event, prompt the user to remove overlapping non-OOO events.
 */
async function promptCancelOverlappingBlocs(oooEvent: PlannerEventItem): Promise<void> {
  const dates = getAllDatesInRange(oooEvent.date || '', oooEvent.endDate || oooEvent.date || '');
  if (!dates.length) return;
  const overlapping = plannerEvents.filter(e =>
    e.id !== oooEvent.id &&
    e.type !== 'ooo' &&
    Boolean(e.date && dates.includes(e.date))
  );
  if (!overlapping.length) return;

  const msgTemplate = t('planner.oooRemoveOverlappingConfirm') ||
    'This OOO period covers {count} event(s) across {days} day(s). Would you like to remove them all?';
  const msg = msgTemplate
    .replace('{count}', String(overlapping.length))
    .replace('{days}', String(dates.length));

  const confirmed = await showConfirmDialog(msg, {
    title: t('planner.oooRemoveOverlappingTitle') || 'Remove overlapping events?',
    confirmLabel: t('planner.oooRemoveOverlappingBtn') || 'Remove events',
    isDanger: true
  });
  if (!confirmed) return;

  const toRemove = new Set(overlapping.map(e => e.id));
  plannerEvents = plannerEvents.filter(e => !toRemove.has(e.id));
  await savePlanner();
  renderPlanner();
  const toastTemplate = t('planner.oooOverlappingRemovedToast') || '{count} event(s) removed.';
  toast(toastTemplate.replace('{count}', String(overlapping.length)));
}

// ─── End OOO full-day helpers ────────────────────────────────────────────────

// Remove workstream from planner event
async function removeWorkstreamFromPlannerEvent(event: PlannerEventItem | null | undefined, wsName: string, liveMajorsOverride: string[] | null = null): Promise<{ majorTags?: string[] }> {
  if (!event) return {};
  const cleanTarget = String(wsName || '').trim().toLowerCase();
  const currentList = Array.isArray(event.workstreams)
    ? [...event.workstreams]
    : (event.workstream ? event.workstream.split(',').map(s => s.trim()).filter(Boolean) : []);

  const updated = currentList.filter(w => w.toLowerCase() !== cleanTarget);
  event.workstreams = updated;
  event.workstream = updated.join(', ');

  if (!Array.isArray(event.excluded_workstreams)) {
    event.excluded_workstreams = [];
  }
  if (!event.excluded_workstreams.some(w => w.toLowerCase() === cleanTarget)) {
    event.excluded_workstreams.push(wsName);
  }

  const domMajors = Array.isArray(liveMajorsOverride)
    ? liveMajorsOverride
    : (typeof readTagEditor === 'function' ? readTagEditor('pe-major-tags') : (event.major_topic_tags || []));
  const newMajors = domMajors.filter(m => m.toLowerCase() !== cleanTarget);
  event.major_topic_tags = newMajors;
  if (typeof populateTagEditor === 'function') {
    populateTagEditor('pe-major-tags', newMajors, 'major');
  }

  if (event.noteId && typeof syncPlannerEventTagsToLinkedNote === 'function') {
    syncPlannerEventTagsToLinkedNote(event);
  }

  return { majorTags: newMajors };
}
plWin().removeWorkstreamFromPlannerEvent = removeWorkstreamFromPlannerEvent;

// Assign planner event to workstream and fill tags from favored selection group
async function assignPlannerEventToWorkstream(event: PlannerEventItem | null | undefined, wsName: string): Promise<{ groupTags?: string[]; majorTags?: string[]; topicTags?: string[] }> {
  if (!event) return {};

  const patch: { groupTags?: string[]; majorTags?: string[]; topicTags?: string[] } = {};
  if (!wsName) {
    event.workstream = '';
    event.workstreams = [];
    event.excluded_workstreams = [];
  } else {
    const list = Array.isArray(event.workstreams)
      ? [...event.workstreams]
      : (event.workstream ? event.workstream.split(',').map(s => s.trim()).filter(Boolean) : []);
    if (!list.some(w => w.toLowerCase() === wsName.toLowerCase())) {
      list.push(wsName);
    }
    event.workstreams = list;
    event.workstream = list.join(', ');

    if (Array.isArray(event.excluded_workstreams)) {
      event.excluded_workstreams = event.excluded_workstreams.filter(w => w.toLowerCase() !== wsName.toLowerCase());
    }

    let memory: Record<string, unknown> | null = null;
    if (typeof WorkstreamMemoryEngine !== 'undefined' && typeof WorkstreamMemoryEngine.getMajorTopicMemory === 'function') {
      try {
        memory = await WorkstreamMemoryEngine.getMajorTopicMemory(wsName);
      } catch (e) {
        console.warn('Failed to load workstream memory for planner event assignment', e);
      }
    }

    const mappedTags = (memory as { mappedTags?: { tagGroups?: Array<{ group?: string; major?: string; topic?: string }> } } | null)?.mappedTags;
    const favGroup: { group?: string; major?: string; topic?: string } = (typeof getMostUsedSelectionGroup === 'function'
      ? getMostUsedSelectionGroup(wsName, memory)
      : mappedTags?.tagGroups?.[0]) || {};

    const tgGroup = (favGroup.group && favGroup.group !== '*') ? favGroup.group : '';
    let tgMajor = (favGroup.major && favGroup.major !== '*') ? favGroup.major : '';
    const tgTopic = (favGroup.topic && favGroup.topic !== '*') ? favGroup.topic : '';

    if (!tgMajor) {
      tgMajor = wsName;
    }

    if (tgGroup && typeof populateTagEditor === 'function') {
      populateTagEditor('pe-group-tags', [tgGroup], 'group');
      event.group_tags = [tgGroup];
      patch.groupTags = [tgGroup];
    }
    if (tgMajor && typeof populateTagEditor === 'function') {
      populateTagEditor('pe-major-tags', [tgMajor], 'major');
      event.major_topic_tags = [tgMajor];
      patch.majorTags = [tgMajor];
    }
    if (tgTopic && typeof populateTagEditor === 'function') {
      populateTagEditor('pe-topic-tags', [tgTopic], 'topic');
      event.topic_tags = [tgTopic];
      patch.topicTags = [tgTopic];
    }

    if (event.noteId && typeof syncPlannerEventTagsToLinkedNote === 'function') {
      syncPlannerEventTagsToLinkedNote(event);
    }
  }

  return patch;
}
plWin().assignPlannerEventToWorkstream = assignPlannerEventToWorkstream;

function _detectPlannerEventWorkstreamChips(
  event: PlannerEventItem | null | undefined,
  values?: { groupTags?: string[]; majorTags?: string[]; topicTags?: string[] } | null
): PlannerWorkstreamChipInfo[] {
  const liveGroups = Array.isArray(values?.groupTags) ? values.groupTags : (event?.group_tags || []);
  const liveMajors = Array.isArray(values?.majorTags) ? values.majorTags : (event?.major_topic_tags || []);
  const liveTopics = Array.isArray(values?.topicTags) ? values.topicTags : (event?.topic_tags || []);

  const tempItem = {
    ...event,
    group_tags: liveGroups,
    major_topic_tags: liveMajors,
    topic_tags: liveTopics,
    workstream: event?.workstream || '',
    workstreams: Array.isArray(event?.workstreams)
      ? event.workstreams
      : (event?.workstream ? event.workstream.split(',').map(s => s.trim()).filter(Boolean) : [])
  };

  const workstreamDetails = (typeof detectWorkstreamDetailsForNote === 'function')
    ? detectWorkstreamDetailsForNote(tempItem, { group_tags: liveGroups, major_topic_tags: liveMajors, topic_tags: liveTopics })
    : [];

  const activeWorkstreamNames = workstreamDetails.map(d => d.name);
  if (event) {
    event.workstreams = activeWorkstreamNames;
    event.workstream = activeWorkstreamNames.join(', ');
  }

  return workstreamDetails.map(wsDetail => {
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
    return {
      name: ws,
      isSelectionGroupMatch: isAuto,
      tooltip
    };
  });
}

function sanitizePlannerInputText(val: unknown): string {
  if (val === null || val === undefined) return '';
  const text = (typeof stripHtmlTags === 'function') ? stripHtmlTags(String(val)) : String(val);
  return String(text).replace(/[&<>"']/g, '').trim();
}

function openPlanEventModal(prefill: Partial<PlannerEventItem> = {}): void {
  plGlobal()._customRecurrenceDates = [];
  const isDraft = Boolean(prefill._isDraft || prefill._proposalSource === 'Draft' || (prefill._proposalId && getPlannerProposals().some(p => p.id === prefill._proposalId && (p.isDraft || p.source === 'Draft'))));
  const winPlannerEvents = typeof window !== 'undefined' && Array.isArray(plWin().plannerEvents) ? plWin().plannerEvents : undefined;
  const currentPlannerEvents: PlannerEventItem[] = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
    ? plannerEvents
    : (winPlannerEvents || []);
  const isExistingEvent = Boolean(prefill.id && currentPlannerEvents.some(e => e && e.id === prefill.id));
  const isProposal = !isExistingEvent && !isDraft && Boolean(prefill._proposalId || (prefill.proposalId && !prefill.id));
  const isEdit = isExistingEvent || (!isProposal && !isDraft && !!prefill.id);
  const defDur = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;

  let nextDate = prefill.date;
  let nextStart = prefill.startTime;
  let nextEnd = prefill.endTime;

  if (!isEdit && (!nextDate || !nextStart)) {
    const slot = findNextAvailablePlannerSlot(defDur);
    if (!nextDate) nextDate = slot.date;
    if (!nextStart) nextStart = slot.startTime;
    if (!nextEnd) nextEnd = slot.endTime;
  }

  const validTypes = new Set(['call', 'sync', 'prep', 'todo', 'work', 'ooo', 'custom', 'personal']);
  let initialType = String(prefill.type || '').trim().toLowerCase();
  if (!validTypes.has(initialType)) {
    initialType = (typeof inferPlannerEventType === 'function')
      ? inferPlannerEventType(prefill.title || '', prefill.context || prefill.description || '')
      : 'call';
  }

  const event: PlannerEventItem = isEdit
    ? {
        ...prefill,
        id: String(prefill.id || ''),
        date: String(prefill.date || formatLocalDateValue(new Date())),
        type: validTypes.has(String(prefill.type || '').trim().toLowerCase()) ? prefill.type : initialType
      }
    : {
        id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        proposalId: prefill._proposalId || prefill.proposalId || '',
        _isDraft: isDraft,
        type: initialType,
        title: (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(prefill.title || '') : (prefill.title || ''),
        date: nextDate || formatLocalDateValue(new Date()),
        startTime: nextStart || '10:00',
        endTime: nextEnd || minutesToTime(timeToMinutes(nextStart || '10:00') + defDur),
        todoId: prefill.todoId || '',
        prepForEventId: prefill.prepForEventId || '',
        noteId: prefill.noteId || '',
        collaboratorIds: prefill.collaboratorIds || [],
        collaborators: prefill.collaborators || [],
        group_tags: prefill.group_tags || [],
        major_topic_tags: prefill.major_topic_tags || [],
        topic_tags: prefill.topic_tags || [],
        context: prefill.context || prefill.description || '',
        description: prefill.description || prefill.context || '',
        linkedNoteIds: prefill.linkedNoteIds || []
      };

  if (isEdit && !validTypes.has(String(event.type || '').trim().toLowerCase())) {
    event.type = initialType;
  }
  if (prefill.allDay !== undefined) event.allDay = prefill.allDay;
  if (prefill.endDate !== undefined) event.endDate = prefill.endDate;
  const initialEventDate = isEdit ? String(prefill.date || event.date || '').trim() : '';

  const inferredLinkedIds = (isEdit && typeof getIntrinsicAssociatedNotesForPlannerEvent === 'function')
    ? getIntrinsicAssociatedNotesForPlannerEvent(event, 12).map(n => n.id || '').filter(Boolean)
    : [];
  const initialLinkedNoteIds = Array.from(new Set([
    ...(Array.isArray(event.linkedNoteIds) ? event.linkedNoteIds : []),
    ...inferredLinkedIds
  ].map(v => String(v || '').trim()).filter(Boolean))).filter(id => id !== event.noteId);
  const initialLinkedTodoIds = Array.from(new Set(
    getPlannerEventLinkedTodoIds(event, { includePrimary: false }).map(v => String(v || '').trim()).filter(Boolean)
  ));
  const pendingPrimaryNoteTransferByNoteId = new Map<string, string>();

  let parentEvent: PlannerEventItem | null | undefined = null;
  if (!event.recurrenceId && event.recurrenceRule) {
    event.recurrenceId = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const existing = (plannerEvents || []).find(e => e && e.id === event.id);
    if (existing) existing.recurrenceId = event.recurrenceId;
  }
  if (!event.recurrenceId && isEdit) {
    const candidateParent = (plannerEvents || []).find(p => p && p.id !== event.id && p.recurrenceRule && p.type === event.type && p.title === event.title && typeof shouldEventOccurOnDate === 'function' && shouldEventOccurOnDate(p, event.date));
    if (candidateParent) {
      if (!candidateParent.recurrenceId) {
        candidateParent.recurrenceId = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      }
      event.recurrenceId = candidateParent.recurrenceId;
      parentEvent = candidateParent;
      const existing = (plannerEvents || []).find(e => e && e.id === event.id);
      if (existing) existing.recurrenceId = event.recurrenceId;
    }
  }
  if (event.recurrenceId && !parentEvent) {
    parentEvent = event.recurrenceRule ? event : findPlannerSeriesRuleEvent(event.recurrenceId, event.date);
  }
  const recRule = parentEvent ? parentEvent.recurrenceRule : (event.recurrenceRule || null);
  const evDate = parseLocalDateValue(event.date) || new Date();
  const ruleStart = (recRule && parseLocalDateValue(recRule.startDate || parentEvent?.date || '')) || evDate;
  const defaultUntil = new Date(evDate);
  defaultUntil.setMonth(defaultUntil.getMonth() + 6);
  const defaultUntilStr = formatLocalDateValue(defaultUntil);

  // People that a proposal names, but who are not colleagues yet. They are only added once the form is saved.
  const newPeople = (isEdit || typeof resolveColleagueId !== 'function' || !Array.isArray(event.collaborators))
    ? []
    : event.collaborators.map(name => String(name || '').trim()).filter(name => name && !resolveColleagueId(name));

  if (event.noteId) {
    const note = manifest.find(n => n.id === event.noteId);
    if (note) {
      if (note.topic_tags && note.topic_tags.length > 0 && (!event.collaborators || event.collaborators.length === 0)) {
        event.collaborators = [...note.topic_tags];
      }
      if ((!Array.isArray(event.collaboratorIds) || event.collaboratorIds.length === 0) && Array.isArray(event.collaborators)) {
        event.collaboratorIds = (typeof normalizePlannerCollaboratorIds === 'function')
          ? normalizePlannerCollaboratorIds(event.collaborators, { allowCreate: false })
          : event.collaborators;
      }
      if (Array.isArray(event.collaboratorIds) && event.collaboratorIds.length > 0 && typeof getPlannerCollaboratorLabelsByIds === 'function') {
        event.collaborators = getPlannerCollaboratorLabelsByIds(event.collaboratorIds);
      }
      if (!event.group_tags || event.group_tags.length === 0) event.group_tags = note.group_tags || [];
      if (!event.major_topic_tags || event.major_topic_tags.length === 0) event.major_topic_tags = note.major_topic_tags || [];
      if (!event.topic_tags || event.topic_tags.length === 0) event.topic_tags = note.topic_tags || [];
      if (!isEdit) {
        const isSync = (note.group_tags || []).some(g => g.toLowerCase() === 'sync');
        if (isSync) event.type = 'sync';
      }
    }
  }

  let initialGroupTags = event.group_tags && event.group_tags.length
    ? [...event.group_tags]
    : (event.type === 'sync' ? ['Sync'] : []);
  let initialMajorTags = event.major_topic_tags && event.major_topic_tags.length
    ? [...event.major_topic_tags]
    : [];
  let initialTopicTags = event.topic_tags && event.topic_tags.length
    ? [...event.topic_tags]
    : [];
  if (event.noteId && (!initialGroupTags.length || !initialMajorTags.length || !initialTopicTags.length)) {
    const linkedNote = manifest.find(n => n.id === event.noteId);
    if (linkedNote) {
      if (!initialGroupTags.length) initialGroupTags = linkedNote.group_tags || initialGroupTags;
      if (!initialMajorTags.length) initialMajorTags = linkedNote.major_topic_tags || [];
      if (!initialTopicTags.length) initialTopicTags = linkedNote.topic_tags || [];
    }
  }
  if (event.todoId && (!initialGroupTags.length || !initialMajorTags.length || !initialTopicTags.length)) {
    const linkedTodo = (todosManifest || []).find(t => String(t.id) === String(event.todoId));
    if (linkedTodo) {
      if (!initialMajorTags.length && linkedTodo.workstream) initialMajorTags = [linkedTodo.workstream];
      if (!initialMajorTags.length && linkedTodo.major_topic) initialMajorTags = [linkedTodo.major_topic];
      if (!initialMajorTags.length && Array.isArray(linkedTodo.major_topic_tags)) initialMajorTags = [...linkedTodo.major_topic_tags];
      if (!initialGroupTags.length && Array.isArray(linkedTodo.group_tags)) initialGroupTags = [...linkedTodo.group_tags];
      if (!initialTopicTags.length && Array.isArray(linkedTodo.topic_tags)) initialTopicTags = [...linkedTodo.topic_tags];
    }
  }

  const initialCollabIds: string[] = Array.from(new Set([
    ...(Array.isArray(event.collaboratorIds) ? event.collaboratorIds.map(id => String(id || '').trim()) : []),
    ...(Array.isArray(event.collaborators)
      ? event.collaborators.map(name => (typeof resolveColleagueId === 'function')
        ? resolveColleagueId(name, { allowCreate: false, allowMe: false })
        : String(name || '').trim())
      : []),
    ...newPeople
  ].filter(Boolean)));

  const currentEventId = String(event.id || '').trim();
  const linkedNoteMap = new Map<string, PlannerEventItem>();
  (plannerEvents || []).forEach(pe => {
    if (pe && String(pe.id || '').trim() !== currentEventId && pe.noteId) {
      linkedNoteMap.set(String(pe.noteId).trim(), pe);
    }
  });

  const noteOptions: PlannerEventNoteOption[] = (manifest || []).filter((n): n is PlannerNoteItem => Boolean(n && n.id)).map(n => {
    const noteIdStr = String(n.id || '');
    const owner = linkedNoteMap.get(noteIdStr.trim());
    return {
      id: noteIdStr,
      title: n.title || t('common.untitled'),
      date: n.date || '',
      path: n.path || '',
      ownerEventId: owner ? String(owner.id || '') : undefined,
      ownerEventTitle: owner ? (owner.title || `${t('planner.blockLabel') || 'Block'} ${owner.id || ''}`) : undefined,
      ownerEventDate: owner ? (owner.date || '') : undefined,
      groupTags: Array.isArray(n.group_tags) ? [...n.group_tags] : [],
      majorTags: Array.isArray(n.major_topic_tags) ? [...n.major_topic_tags] : [],
      topicTags: Array.isArray(n.topic_tags) ? [...n.topic_tags] : []
    };
  });

  const mapTodoOption = (todo: PlannerTodoItem): PlannerEventTodoOption => {
    const isDone = todo.priority === 'Done';
    const isWip = typeof isTodoWip === 'function' ? isTodoWip(todo) : (todo.status === 'WIP' || todo.priority === 'WIP');
    const rawQuad = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(todo) : 'Q2';
    const quadrant: PlannerEventTodoOption['quadrant'] =
      (rawQuad === 'Q1' || rawQuad === 'Q2' || rawQuad === 'Q3' || rawQuad === 'Q4') ? rawQuad : 'Q2';
    return {
      id: String(todo.id),
      title: (typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : todo.title) || String(todo.id),
      priority: todo.priority || 'Medium',
      originalPriority: todo.originalPriority,
      quadrant,
      isHighPriority: Boolean(todo.isHighPriority),
      isDone,
      isWip,
      groupTags: Array.isArray(todo.group_tags) ? [...todo.group_tags] : [],
      majorTags: todo.workstream ? [todo.workstream] : (todo.major_topic ? [todo.major_topic] : (Array.isArray(todo.major_topic_tags) ? [...todo.major_topic_tags] : [])),
      topicTags: Array.isArray(todo.topic_tags) ? [...todo.topic_tags] : []
    };
  };

  const userTodos = (todosManifest || []).filter(todo => todo && todo.id && (typeof isUserTask !== 'function' || isUserTask(todo)));
  const allTodoOptions = userTodos.map(mapTodoOption);
  const openTodoOptions = userTodos.filter(todo => todo.priority !== 'Done').map(mapTodoOption);

  const callOptions: PlannerEventCallOption[] = (plannerEvents || [])
    .filter(e => e && e.type === 'call')
    .map(c => ({ id: c.id, title: c.title || t('planner.call'), date: c.date || '', startTime: c.startTime || '', endTime: c.endTime || '' }));

  const buildPrepSessionsList = (evtId: string): PlannerEventPrepSessionItem[] => (plannerEvents || [])
    .filter(pe => pe && pe.type === 'prep' && pe.prepForEventId === evtId)
    .sort((a, b) => `${a.date || ''} ${a.startTime || ''}`.localeCompare(`${b.date || ''} ${b.startTime || ''}`))
    .map(p => ({ id: p.id, title: p.title || t('planner.prepHours'), date: p.date || '', startTime: p.startTime || '', endTime: p.endTime || '' }));

  const todoOverlayOpen = Boolean(overlaysRepository.get('todoEdit'));
  const drOverlayOpen = Boolean(overlaysRepository.get('dailyReview'));
  let modalZIndex = 2100;
  if (todoOverlayOpen) modalZIndex = 3000;
  else if (drOverlayOpen) modalZIndex = 10000;

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (!dialogsBridge || typeof dialogsBridge.openEventModal !== 'function') return;

  // The people and tag widgets keep their values in the DOM, not in the form values.
  const readFormState = (values: PlannerEventFormValues): string => JSON.stringify([
    values,
    typeof readCollaboratorMultiPicker === 'function' ? readCollaboratorMultiPicker('pe-collaborators-list') : [],
    ...['pe-group-tags', 'pe-major-tags', 'pe-topic-tags'].map(id => (typeof readTagEditor === 'function' ? readTagEditor(id) : []))
  ]);
  let savedFormState: string | null = null;

  const rawRecUnit = recRule ? (recRule.unit || 'week') : 'week';
  const recUnit: PlannerRecurrenceDraft['unit'] =
    (rawRecUnit === 'day' || rawRecUnit === 'week' || rawRecUnit === 'month' || rawRecUnit === 'year')
      ? rawRecUnit
      : 'week';
  const rawMonthlyType = recRule ? (recRule.monthlyType || 'day_of_month') : 'day_of_month';
  const monthlyType: PlannerRecurrenceDraft['monthlyType'] =
    (rawMonthlyType === 'day_of_month' || rawMonthlyType === 'nth_workday' || rawMonthlyType === 'nth_weekday')
      ? rawMonthlyType
      : 'day_of_month';

  const initialFormValues: PlannerEventFormValues = {
    eventId: event.id,
    type: event.type || 'call',
    title: event.title || '',
    date: event.date || '',
    startTime: event.startTime || '10:00',
    endTime: event.endTime || '10:30',
    allDay: Boolean(event.allDay),
    endDate: event.endDate || event.date || '',
    createPrep: false,
    context: event.context || '',
    prepForEventId: event.prepForEventId || '',
    todoId: event.todoId || '',
    noteId: event.noteId || '',
    linkedNoteIds: initialLinkedNoteIds,
    linkedTodoIds: initialLinkedTodoIds,
    recurrence: {
      enabled: Boolean(recRule),
      interval: recRule ? (recRule.interval || 1) : 1,
      unit: recUnit,
      workdaysOnly: recRule ? Boolean(recRule.workdaysOnly) : false,
      weekdays: (recRule && Array.isArray(recRule.weekdays) && recRule.weekdays.length) ? [...recRule.weekdays] : [ruleStart.getDay()],
      monthlyType,
      monthlyDay: recRule?.monthlyDay || ruleStart.getDate(),
      monthlyWorkdayNth: recRule && recRule.monthlyNth !== undefined ? Number(recRule.monthlyNth) : 1,
      monthlyWeekdayNth: recRule && recRule.monthlyNth !== undefined ? Number(recRule.monthlyNth) : 1,
      monthlyWeekday: recRule && recRule.monthlyWeekday !== undefined ? Number(recRule.monthlyWeekday) : evDate.getDay(),
      until: (recRule && recRule.until) ? recRule.until : defaultUntilStr,
      noEnd: recRule ? !recRule.until : false
    },
    collaboratorIds: initialCollabIds,
    groupTags: initialGroupTags,
    majorTags: initialMajorTags,
    topicTags: initialTopicTags
  };

  _activeCreationModalValues = !isEdit ? initialFormValues : null;

  dialogsBridge.openEventModal({
    eventId: event.id,
    isEdit,
    isDraft,
    isProposal,
    proposalSource: prefill._proposalSource || (typeof t === 'function' ? t('planner.proposedByAgent') : 'Agent'),
    recurrenceId: event.recurrenceId || undefined,
    hasRecurrenceParent: Boolean(parentEvent),
    zIndex: modalZIndex,
    defaultDuration: defDur,
    defaultUntil: defaultUntilStr,
    initialValues: initialFormValues,
    knownWorkstreams: typeof getKnownWorkstreamsList === 'function' ? getKnownWorkstreamsList() : [],
    onDetectWorkstreams: (values) => _detectPlannerEventWorkstreamChips(event, values),
    onAssignWorkstream: (wsName) => assignPlannerEventToWorkstream(event, wsName),
    onRemoveWorkstream: (wsName, values) => removeWorkstreamFromPlannerEvent(event, wsName, values?.majorTags),
    callOptions,
    noteOptions,
    openTodoOptions,
    allTodoOptions,
    prepSessions: isEdit ? buildPrepSessionsList(event.id) : [],
    onGetSuggestions: (dateVal, startVal, durationMins, evtId) => {
      if (!dateVal || !startVal) return [];
      const startMins = timeToMinutes(startVal);
      const workEndMins = timeToMinutes(workEndTime || '18:30');
      if (isNaN(startMins) || isNaN(workEndMins)) return [];
      const dayEvents = (plannerEvents || []).filter(e => e && e.date === dateVal && e.id !== evtId);
      const slots: Array<{ time: string; booked: boolean }> = [];
      for (let currentMins = startMins + 15; currentMins + durationMins <= workEndMins && slots.length < 8; currentMins += 15) {
        const slotStart = currentMins;
        const slotEnd = currentMins + durationMins;
        const hasOverlap = dayEvents.some(ev => {
          const evStart = timeToMinutes(ev.startTime);
          const evEnd = timeToMinutes(ev.endTime);
          return slotStart < evEnd && slotEnd > evStart;
        });
        slots.push({ time: minutesToTime(slotStart), booked: hasOverlap });
      }
      return slots;
    },
    onOpenSeries: (recurrenceId, evtId) => {
      if (typeof openPlannerSeriesModal === 'function') openPlannerSeriesModal(recurrenceId, evtId || null);
    },
    onConfirmNoteTransfer: async (noteOpt) => {
      const msg = t('planner.noteAlreadyLinkedToOtherMeeting', {
        noteTitle: noteOpt.title || 'Untitled',
        blockTitle: noteOpt.ownerEventTitle || '',
        date: noteOpt.ownerEventDate || ''
      }) || `The note "${noteOpt.title || 'Untitled'}" is already linked as primary note to "${noteOpt.ownerEventTitle || ''}". Unlink it from that block and use it here?`;
      const confirmed = await showConfirmDialog(msg, {
        confirmLabel: t('planner.unlinkFromOtherMeeting') || 'Unlink from other meeting'
      });
      if (confirmed) {
        pendingPrimaryNoteTransferByNoteId.set(String(noteOpt.id).trim(), String(noteOpt.ownerEventId || '').trim());
      }
      return Boolean(confirmed);
    },
    onConfirmCreateNoteNow: () => showConfirmDialog(t('planner.confirmCreateNoteNow') || 'Do you really want to create the note now?'),
    onOpenNoteOverlay: (notePath) => {
      if (notePath && typeof openNoteOverlay === 'function') openNoteOverlay(notePath);
    },
    onOpenTodoOverlay: (todoId) => {
      if (todoId && typeof openTodoOverlay === 'function') openTodoOverlay(todoId);
    },
    onSyncNoteTagsToWidgets: (noteOpt) => {
      if (typeof populateTagEditor === 'function') {
        populateTagEditor('pe-group-tags', noteOpt.groupTags || [], 'group');
        populateTagEditor('pe-major-tags', noteOpt.majorTags || [], 'major');
        populateTagEditor('pe-topic-tags', noteOpt.topicTags || [], 'topic');
      }
    },
    onSyncTodoTagsToWidgets: (todoOpt) => {
      const currentGroups = typeof readTagEditor === 'function' ? (readTagEditor('pe-group-tags') || []) : [];
      const currentMajors = typeof readTagEditor === 'function' ? (readTagEditor('pe-major-tags') || []) : [];
      const currentTopics = typeof readTagEditor === 'function' ? (readTagEditor('pe-topic-tags') || []) : [];
      if (!currentGroups.length && !currentMajors.length && !currentTopics.length && typeof populateTagEditor === 'function') {
        if (todoOpt.groupTags?.length) populateTagEditor('pe-group-tags', todoOpt.groupTags, 'group');
        if (todoOpt.majorTags?.length) populateTagEditor('pe-major-tags', todoOpt.majorTags, 'major');
        if (todoOpt.topicTags?.length) populateTagEditor('pe-topic-tags', todoOpt.topicTags, 'topic');
      }
    },
    onOpenOrCreateNote: async (noteId, values) => {
      if (values.type === 'ooo') { toast(t('planner.oooNoNotes')); return; }
      if (values.type === 'custom' || values.type === 'personal') { toast(t('planner.customNoNotes')); return; }
      if (noteId) {
        const existing = manifest.find(n => String(n?.id || '').trim() === noteId);
        if (existing?.path) {
          if (typeof syncTagsBetweenBlocAndNote === 'function') {
            Promise.resolve(syncTagsBetweenBlocAndNote(event, existing)).catch(() => {});
          }
          openNoteOverlay(existing.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
        }
        return;
      }
      try {
        const newNoteId = generateNoteId();
        const notePath = getCanonicalNotePath(newNoteId);
        const noteDate = values.date || event.date || formatLocalDateValue(new Date());
        const noteTitle = (values.title || event.title || '').trim() || 'Untitled Session';
        const groupTags = typeof readTagEditor === 'function' ? (readTagEditor('pe-group-tags') || []) : values.groupTags;
        const majorTags = typeof readTagEditor === 'function' ? (readTagEditor('pe-major-tags') || []) : values.majorTags;
        const topicTags = typeof readTagEditor === 'function' ? (readTagEditor('pe-topic-tags') || []) : values.topicTags;
        const workingLang = typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en');
        const effectiveTemplateId = (values.type === 'sync' ? 'meeting_1on1' : (event.noteTemplateId || null));
        let mainHTML = '';
        if (effectiveTemplateId && typeof NoteTemplateManager !== 'undefined' && typeof NoteTemplateManager.getTemplateHTML === 'function') {
          mainHTML = NoteTemplateManager.getTemplateHTML(effectiveTemplateId, workingLang, { context: values.context });
        }
        if (!mainHTML) {
          const markdown = await generateEventNoteMarkdown(event, values.type, { lang: workingLang, context: values.context });
          mainHTML = mdToPreviewHTML(markdown);
        }
        const note: PlannerNoteItem = { id: newNoteId, path: notePath, title: noteTitle, date: noteDate, group_tags: groupTags, major_topic_tags: majorTags, topic_tags: topicTags, extra_tags: [], mainHTML };
        const fullHTML = buildNewNoteHTML(note);
        if (StorageAPI?._noteCache) StorageAPI._noteCache.set(notePath, fullHTML);
        if (plWin().AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
          await StorageAPI._persistNoteTier1(newNoteId, notePath, fullHTML, note);
        }
        upsertManifest(note);
        event.noteId = newNoteId;
        event.group_tags = [...groupTags];
        event.major_topic_tags = [...majorTags];
        event.topic_tags = [...topicTags];
        event.tags = [...new Set([...groupTags, ...majorTags, ...topicTags])];
        event.linkedNoteIds = normalizePlannerLinkedNoteIds([newNoteId, ...(event.linkedNoteIds || [])], newNoteId);
        const liveEv = (isEdit && Array.isArray(plannerEvents)) ? plannerEvents.find(e => e && e.id === event.id) : null;
        if (liveEv && liveEv !== event) Object.assign(liveEv, { noteId: event.noteId, group_tags: event.group_tags, major_topic_tags: event.major_topic_tags, topic_tags: event.topic_tags, tags: event.tags, linkedNoteIds: event.linkedNoteIds });
        if (liveEv) { renderPlanner(); if (typeof renderPlannerInspector === 'function') renderPlannerInspector(); }
        renderFilterChips();
        void Promise.all([
          StorageAPI.writeNoteContent(notePath, fullHTML),
          saveManifest({ force: true }),
          rebuildIndexHTML(),
          liveEv ? savePlanner() : Promise.resolve()
        ]).catch((err: unknown) => toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true));
        if (typeof openNoteOverlay === 'function') {
          openNoteOverlay(notePath, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
        }
        return { id: newNoteId, title: noteTitle, date: noteDate, path: notePath, groupTags, majorTags, topicTags };
      } catch (err) {
        toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true);
      }
    },
    onCreatePrepSession: (evtId) => {
      if (typeof schedulePrepBeforeCall === 'function') schedulePrepBeforeCall(evtId);
      return buildPrepSessionsList(evtId);
    },
    onRemovePrepSession: async (evtId) => {
      if (typeof deleteLinkedPrepSession === 'function') await deleteLinkedPrepSession(evtId);
      return buildPrepSessionsList(evtId);
    },
    onMountTagWidgets: (overlayEl, initVals, callbacks) => {
      if (typeof populateCollaboratorMultiPicker === 'function') {
        populateCollaboratorMultiPicker('pe-collaborators-list', initVals.collaboratorIds || [], {
          includeMe: false,
          allowEmpty: true,
          createOnType: true,
          placeholder: t('planner.addNewNamePlaceholder') || 'Add new name...',
          title: t('planner.peopleInputTitle') || t('common.typeOrClickSuggestion') || 'Type or click a suggestion',
          onChange: (ids) => {
            callbacks?.onCollaboratorIdsChange?.(Array.isArray(ids) ? ids : []);
          }
        });
      }
      if (typeof populateTagEditor === 'function') {
        populateTagEditor('pe-group-tags', initVals.groupTags || [], 'group', () => {
          callbacks?.onGroupTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('pe-group-tags') : []);
        });
        populateTagEditor('pe-major-tags', initVals.majorTags || [], 'major', () => {
          callbacks?.onMajorTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('pe-major-tags') : []);
        });
        populateTagEditor('pe-topic-tags', initVals.topicTags || [], 'topic', () => {
          callbacks?.onTopicTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('pe-topic-tags') : []);
        });
      }
      savedFormState = readFormState(initVals);
      if (overlayEl && typeof rememberDialogFormState === 'function') {
        rememberDialogFormState(overlayEl);
      }
      return undefined;
    },
    onChangePreview: (values) => {
      _activeCreationModalValues = !isEdit ? values : null;
      if (!isEdit && typeof syncPlannerModalCreationPreview === 'function') {
        syncPlannerModalCreationPreview(values);
      }
    },
    onSave: async (values) => {
      const rawType = values.type || '';
      const type = ['call', 'sync', 'prep', 'work', 'todo', 'personal', 'ooo', 'custom'].includes(rawType) ? rawType : 'custom';
      const date = /^\d{4}-\d{2}-\d{2}$/.test(values.date || '') ? values.date : '';
      const startTime = /^\d{1,2}:\d{2}$/.test(values.startTime || '') ? values.startTime : '';
      const endTime = /^\d{1,2}:\d{2}$/.test(values.endTime || '') ? values.endTime : '';
      const isAllDay = type === 'ooo' && Boolean(values.allDay);

      if (isAllDay) {
        if (!date) throw new Error(t('common.fillRequiredFields'));
      } else {
        if (!date || !startTime || !endTime) throw new Error(t('planner.fillDateTimeError'));
        if (timeToMinutes(endTime) <= timeToMinutes(startTime)) throw new Error(t('planner.endAfterStartError'));
      }

      const closeCreateProgress = !isEdit ? (plWin().showPlannerBlocCreationProgress || showPlannerBlocCreationProgress)() : null;
      try {
        if (closeCreateProgress) {
          closeCreateProgress.updateStage?.(t('planner.validatingBloc') || 'Validating schedule details...', '', 20);
          await new Promise(r => setTimeout(r, 16));
        }

        event.type = type;
        event.date = date;
        if (isAllDay) {
          delete event.startTime;
          delete event.endTime;
        } else {
          event.startTime = startTime;
          event.endTime = endTime;
        }

        let recurrenceRule: PlannerRecurrenceRule | null = null;
        let recurrenceId = event.recurrenceId || '';
        const rec = values.recurrence;
        if (rec?.enabled && (!parentEvent || event.id === parentEvent.id)) {
          const intervalVal = rec.interval || 1;
          const unitVal = rec.unit || 'week';
          const untilVal = rec.noEnd ? null : (rec.until || null);
          recurrenceRule = { interval: intervalVal, unit: unitVal, until: untilVal };
          // A moved first session keeps the start of its series: weeks and days are counted from there
          if (event.recurrenceRule?.startDate) recurrenceRule.startDate = event.recurrenceRule.startDate;
          if (unitVal === 'day' && rec.workdaysOnly) recurrenceRule.workdaysOnly = true;
          if (unitVal === 'week') {
            const evD = parseLocalDateValue(recurrenceRule.startDate || initialEventDate || date);
            const defaultDay = evD ? evD.getDay() : 1;
            if ((rec.weekdays || []).length > 1 || ((rec.weekdays || []).length === 1 && rec.weekdays[0] !== defaultDay)) {
              recurrenceRule.weekdays = [...rec.weekdays];
            }
          }
          if (unitVal === 'month') {
            if (rec.monthlyType !== 'day_of_month') recurrenceRule.monthlyType = rec.monthlyType;
            if (rec.monthlyType === 'day_of_month') {
              const evD = parseLocalDateValue(recurrenceRule.startDate || initialEventDate || date);
              const defaultDom = evD ? evD.getDate() : 1;
              if (rec.monthlyDay !== defaultDom) recurrenceRule.monthlyDay = rec.monthlyDay;
            } else if (rec.monthlyType === 'nth_workday') {
              recurrenceRule.monthlyNth = rec.monthlyWorkdayNth;
            } else if (rec.monthlyType === 'nth_weekday') {
              recurrenceRule.monthlyNth = rec.monthlyWeekdayNth;
              recurrenceRule.monthlyWeekday = rec.monthlyWeekday;
            }
          }
          if (!recurrenceId) recurrenceId = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        }

        const selectedCollabIds = (typeof readCollaboratorMultiPicker === 'function')
          ? readCollaboratorMultiPicker('pe-collaborators-list')
          : (values.collaboratorIds || []);
        const normalizedCollabIds = (typeof normalizePlannerCollaboratorIds === 'function')
          ? normalizePlannerCollaboratorIds(selectedCollabIds, { allowCreate: true })
          : Array.from(new Set(selectedCollabIds.map(v => String(v || '').trim()).filter(Boolean)));
        event.collaboratorIds = normalizedCollabIds;
        event.collaborators = (typeof getPlannerCollaboratorLabelsByIds === 'function')
          ? getPlannerCollaboratorLabelsByIds(normalizedCollabIds)
          : normalizedCollabIds.map(id => (typeof getColleagueLabelById === 'function' ? getColleagueLabelById(id, id) : id));

        const rawTitle = sanitizePlannerInputText(values.title || '');
        const rawContext = sanitizePlannerInputText(values.context || '');
        event.context = rawContext;

        if (type === 'call' || type === 'sync') {
          event.title = rawTitle || (type === 'sync' ? (t('planner.sync') || 'Sync Up') : t('planner.call'));
          event.todoId = '';
          event.prepForEventId = '';
        } else if (type === 'prep') {
          const callId = /^[a-zA-Z0-9_\-.]+$/.test(values.prepForEventId || '') ? values.prepForEventId : '';
          if (!callId) throw new Error(t('planner.selectCall'));
          event.prepForEventId = callId;
          const linkedCall = plannerEvents.find(c => c.id === callId);
          event.title = t('planner.prepTitle', { title: String(linkedCall?.title || t('planner.call')).replace(/^Prep:\s*/i, '') });
          event.todoId = '';
          event.noteId = linkedCall?.noteId || '';
          event.linkedNoteIds = getPlannerEventLinkedNoteIds(linkedCall);
        } else if (type === 'todo') {
          const todoId = /^[a-zA-Z0-9_\-.]+$/.test(values.todoId || '') ? values.todoId : '';
          event.todoId = todoId;
          if (rawTitle) {
            event.title = rawTitle;
          } else if (todoId) {
            const matchingTodo = (Array.isArray(todosManifest) ? todosManifest : []).find(td => String(td.id) === String(todoId));
            event.title = matchingTodo ? (typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(matchingTodo) : (matchingTodo.title || 'Todo Work')) : (t('planner.todoWork') || 'Todo Work');
          } else {
            event.title = t('planner.todoWork') || 'Todo Work';
          }
          event.prepForEventId = '';
        } else if (type === 'ooo') {
          event.title = rawTitle || 'Out of Office';
          event.todoId = '';
          event.prepForEventId = '';
          event.allDay = isAllDay;
          if (isAllDay) {
            const endDateVal = /^\d{4}-\d{2}-\d{2}$/.test(values.endDate || '') ? values.endDate : '';
            event.endDate = (endDateVal && endDateVal >= event.date) ? endDateVal : event.date;
          } else {
            delete event.endDate;
          }
        } else if (type === 'work') {
          event.title = rawTitle || 'Work Session';
          event.todoId = '';
          event.prepForEventId = '';
        } else {
          event.title = rawTitle || 'Event';
          event.todoId = '';
          event.prepForEventId = '';
        }

        if (type !== 'prep') {
          const rawNoteId = (type !== 'ooo' && type !== 'custom' && type !== 'personal') ? (values.noteId || '') : '';
          event.noteId = /^[a-zA-Z0-9_\-.]+$/.test(rawNoteId) ? rawNoteId : '';
        }

        const supportsLinkedNotes = (type !== 'ooo' && type !== 'custom' && type !== 'personal' && type !== 'prep');
        const linkedIdsRaw = (type === 'prep') ? (event.linkedNoteIds || []) : (values.linkedNoteIds || []);
        event.linkedNoteIds = supportsLinkedNotes
          ? normalizePlannerLinkedNoteIds([event.noteId, ...linkedIdsRaw], event.noteId || '')
          : [];
        event.linkedTodoIds = (type === 'call' || type === 'sync' || type === 'prep')
          ? normalizePlannerLinkedTodoIds(values.linkedTodoIds || [])
          : [];

        event.group_tags = (typeof readTagEditor === 'function' ? readTagEditor('pe-group-tags') : values.groupTags) || [];
        event.major_topic_tags = (typeof readTagEditor === 'function' ? readTagEditor('pe-major-tags') : values.majorTags) || [];
        event.topic_tags = (typeof readTagEditor === 'function' ? readTagEditor('pe-topic-tags') : values.topicTags) || [];
        event.tags = [...new Set([...event.group_tags, ...event.major_topic_tags, ...event.topic_tags])];

        if (typeof detectWorkstreamDetailsForNote === 'function') {
          const wsDetails = detectWorkstreamDetailsForNote(event, {
            group_tags: event.group_tags,
            major_topic_tags: event.major_topic_tags,
            topic_tags: event.topic_tags
          });
          const activeWsNames = wsDetails.map(d => d.name);
          event.workstreams = activeWsNames;
          event.workstream = activeWsNames.join(', ');
        }

        if (event.noteId) {
          const linkedNote = manifest.find(n => n.id === event.noteId);
          if (linkedNote) {
            linkedNote.group_tags = [...event.group_tags];
            linkedNote.major_topic_tags = [...event.major_topic_tags];
            linkedNote.topic_tags = [...event.topic_tags];
            linkedNote.workstreams = event.workstreams ? [...event.workstreams] : [];
            linkedNote.workstream = event.workstream || '';
            if (typeof saveManifest === 'function') saveManifest();
          }
        }

        if (closeCreateProgress) {
          closeCreateProgress.updateStage?.(t('planner.schedulingBloc') || 'Scheduling block and linked associations...', '', 50);
          await new Promise(r => setTimeout(r, 16));
        }
        if (!isEdit && prefill._proposalId) {
          event.proposalId = prefill._proposalId;
          await markPlannerProposalAccepted(prefill._proposalId);
        }
        if (closeCreateProgress) {
          closeCreateProgress.updateStage?.(t('planner.savingPlannerData') || 'Saving planner timeline to disk...', '', 75);
          await new Promise(r => setTimeout(r, 16));
        }

        // Do not await between here and savePlanner(): checkPlannerRefresh() could reload the file
        // in the meantime and drop the unsaved changes.
        if (pendingPrimaryNoteTransferByNoteId.size > 0) {
          pendingPrimaryNoteTransferByNoteId.forEach((ownerEventId, transferredNoteId) => {
            const owner = (plannerEvents || []).find(pe => String(pe?.id || '').trim() === String(ownerEventId || '').trim());
            if (!owner || String(owner.noteId || '').trim() !== String(transferredNoteId || '').trim()) return;
            owner.noteId = '';
            owner.linkedNoteIds = normalizePlannerLinkedNoteIds(owner.linkedNoteIds || []).filter(id => id !== transferredNoteId);
            if (owner.type === 'call' || owner.type === 'sync') {
              plannerEvents.forEach(pe => {
                if (pe.type === 'prep' && pe.prepForEventId === owner.id) {
                  pe.noteId = '';
                  pe.linkedNoteIds = normalizePlannerLinkedNoteIds(pe.linkedNoteIds || []).filter(id => id !== transferredNoteId);
                }
              });
            }
          });
        }

        if (type === 'call' || type === 'sync') {
          plannerEvents.forEach(e => {
            if (e.type === 'prep' && e.prepForEventId === event.id) {
              e.noteId = event.noteId || '';
              e.linkedNoteIds = getPlannerEventLinkedNoteIds(event);
              e.linkedTodoIds = normalizePlannerLinkedTodoIds(event.linkedTodoIds || []);
            }
          });
        }

        if (!isEdit) {
          if (recurrenceRule) {
            event.recurrenceRule = recurrenceRule;
            event.recurrenceId = recurrenceId;
          }
          plannerEvents = [...plannerEvents, event];
          if (plWin().AIChatController && AIChatController.activeSuggestionRoute) {
            const { msgIdx, actIdx } = AIChatController.activeSuggestionRoute;
            const msg = typeof msgIdx === 'number' ? AIChatController.messages?.[msgIdx] : undefined;
            if (typeof actIdx === 'number' && msg?.parsed?.suggested_actions?.[actIdx]) {
              msg.parsed.suggested_actions[actIdx].accepted = true;
              msg.parsed.suggested_actions[actIdx].createdId = event.id;
              AIChatController.saveCurrentConversation?.();
              AIChatController.renderMessages?.();
            }
            AIChatController.activeSuggestionRoute = null;
          }
          if ((type === 'call' || type === 'sync') && values.createPrep) {
            const prepSlot = _findSmartPrepSlot(date, startTime, 30);
            plannerEvents = [...plannerEvents, {
              id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
              type: 'prep',
              title: t('planner.prepTitle', { title: event.title }),
              date: prepSlot.date,
              startTime: prepSlot.startTime,
              endTime: prepSlot.endTime,
              prepForEventId: event.id,
              recurrenceId: recurrenceId || '',
              noteId: event.noteId || '',
              linkedNoteIds: getPlannerEventLinkedNoteIds(event),
              linkedTodoIds: normalizePlannerLinkedTodoIds(event.linkedTodoIds || []),
              autoPlaced: true
            }];
          }
        } else {
          if (recurrenceRule) {
            event.recurrenceRule = recurrenceRule;
            event.recurrenceId = recurrenceId;
          } else if (!parentEvent && event.recurrenceRule && !rec?.enabled) {
            delete event.recurrenceRule;
            delete event.recurrenceId;
          }
          if (initialEventDate && initialEventDate !== date) {
            recordPlannerSeriesMoveException(event, initialEventDate, date);
          }
          const idx = plannerEvents.findIndex(e => e && e.id === event.id);
          if (idx >= 0) plannerEvents = plannerEvents.map((e, i) => (i === idx ? event : e));
          if (event.noteId) syncPlannerEventTagsToLinkedNote(event);
        }

        if (recurrenceRule && typeof precreateRecurringEventsForWeek === 'function') {
          const getDaysFn = typeof getPlannerDaysToDisplay === 'function' ? getPlannerDaysToDisplay : plWin().getPlannerDaysToDisplay;
          const formatFn = typeof formatLocalDateValue === 'function' ? formatLocalDateValue : ((d: Date) => d.toISOString().slice(0, 10));
          const parseFn = typeof parseLocalDateValue === 'function' ? parseLocalDateValue : ((s: string) => new Date(s));
          const horizonDays = new Set((getDaysFn ? getDaysFn() : []).map((d: Date) => formatFn(d)));
          const baseDate = parseFn(event.date) || new Date();
          for (let i = 0; i <= 60; i++) {
            const d = new Date(baseDate);
            d.setDate(baseDate.getDate() + i);
            horizonDays.add(formatFn(d));
          }
          precreateRecurringEventsForWeek(Array.from(horizonDays), { skipSave: true });
        }

        await savePlanner();

        if (closeCreateProgress) {
          closeCreateProgress.updateStage?.(t('planner.finalizingBloc') || 'Finalizing schedule and updating view...', '', 95);
          await new Promise(r => setTimeout(r, 16));
        }
        if (isProposal || isDraft) {
          const pId = event.proposalId || event._proposalId;
          if (pId) {
            if (typeof markPlannerProposalAccepted === 'function') await markPlannerProposalAccepted(pId);
          }
        }
        if (typeof pruneUnusedAutoCreatedColleagues === 'function') pruneUnusedAutoCreatedColleagues();
        if (typeof renderPlanner === 'function') renderPlanner();
        if (typeof toast === 'function') {
          toast(isProposal ? (t('planner.proposalAccepted') || 'Proposed event added to planner') : (isEdit ? t('planner.eventUpdated') : t('planner.eventPlanned')));
        }
        if (prefill._stashId && typeof plWin().DailyReviewController?.onRoutingSuccess === 'function') {
          await plWin().DailyReviewController!.onRoutingSuccess!(prefill._stashId);
        }
        if (type === 'ooo' && event.allDay) {
          setTimeout(() => promptCancelOverlappingBlocs(event), 150);
        }
        return true;
      } finally {
        if (typeof closeCreateProgress === 'function') closeCreateProgress();
      }
    },
    onCancel: async () => {
      const pId = event._proposalId || event.proposalId;
      if (pId) {
        const draft = getPlannerProposals().find(p => p.id === pId && (p.isDraft || p.source === 'Draft'));
        if (draft) {
          await discardPlannerDraft(draft);
          renderPlanner();
          toast(t('planner.draftDiscarded') || 'Draft discarded');
        }
      }
    },
    onBackdropClick: async (values) => {
      if (isEdit && !event._isDraft) {
        if (savedFormState === null || readFormState(values) === savedFormState) return true;
        const choice = await showUnsavedChangesDialog();
        if (choice === 'save') return 'save';
        return choice === 'discard';
      }
      const rawType = values.type || event.type || 'call';
      const type = /^[a-z]+$/.test(rawType) ? rawType : 'call';
      const date = /^\d{4}-\d{2}-\d{2}$/.test(values.date || '') ? values.date : formatLocalDateValue(new Date());
      const startTime = /^\d{2}:\d{2}$/.test(values.startTime || '') ? values.startTime : '10:00';
      const endTime = /^\d{2}:\d{2}$/.test(values.endTime || '') ? values.endTime : '10:30';
      const rawTitle = sanitizePlannerInputText(values.title || '');
      const context = sanitizePlannerInputText(values.context || '');
      const todoId = /^[a-zA-Z0-9_\-.]+$/.test(values.todoId || '') ? values.todoId : '';
      const prepForEventId = /^[a-zA-Z0-9_\-.]+$/.test(values.prepForEventId || '') ? values.prepForEventId : '';
      const noteId = /^[a-zA-Z0-9_\-.]+$/.test(values.noteId || '') ? values.noteId : '';
      const selectedCollabIds = (typeof readCollaboratorMultiPicker === 'function') ? readCollaboratorMultiPicker('pe-collaborators-list') : (values.collaboratorIds || []);
      const groupTags = (typeof readTagEditor === 'function') ? readTagEditor('pe-group-tags') : (values.groupTags || []);
      const majorTags = (typeof readTagEditor === 'function') ? readTagEditor('pe-major-tags') : (values.majorTags || []);
      const topicTags = (typeof readTagEditor === 'function') ? readTagEditor('pe-topic-tags') : (values.topicTags || []);
      const defaultTitle = type === 'sync' ? (t('planner.sync') || 'Sync Up') : (type === 'call' ? (t('planner.call') || 'Call') : (type === 'prep' ? 'Prep' : (type === 'ooo' ? (t('planner.oooFullDayBanner') || 'Out of Office') : (t('planner.blockLabel') || 'Event'))));
      const draftId = event._proposalId || event.proposalId || ('draft-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6));
      const draftProposal: PlannerProposalItem = {
        id: draftId,
        title: rawTitle || defaultTitle,
        date,
        startTime,
        endTime,
        duration: _calcDurationMins(startTime, endTime) || 30,
        type,
        description: context,
        context,
        collaboratorIds: selectedCollabIds,
        collaborators: (typeof getPlannerCollaboratorLabelsByIds === 'function') ? getPlannerCollaboratorLabelsByIds(selectedCollabIds) : selectedCollabIds,
        todoId,
        prepForEventId,
        noteId,
        linkedNoteIds: Array.isArray(values.linkedNoteIds) ? [...values.linkedNoteIds] : [],
        group_tags: groupTags,
        major_topic_tags: majorTags,
        topic_tags: topicTags,
        source: 'Draft',
        isDraft: true,
        status: 'pending'
      };
      const existingProposals = getPlannerProposals();
      const existingIdx = existingProposals.findIndex(p => p.id === draftId);
      if (existingIdx >= 0) existingProposals[existingIdx] = draftProposal;
      else existingProposals.push(draftProposal);
      setPlannerProposals(existingProposals);
      await persistPlannerProposals([draftProposal]);
      showPlannerProposals = true;
      if (typeof window !== 'undefined') plWin().showPlannerProposals = true;
      renderPlanner();
      toast(t('planner.savedAsDraft') || 'Saved as draft in planner');
      return true;
    },
    onDelete: (isEdit && !isProposal && event.id) ? async () => {
      const confirmMsg = t('planner.deleteEventNamed', { title: event.title || t('planner.event') }) || `Delete "${event.title || 'Event'}"?`;
      const confirmed = await showConfirmDialog(confirmMsg, {
        title: t('planner.deleteBlock') || 'Delete Block',
        confirmLabel: t('planner.deleteBlock') || 'Delete',
        isDanger: true
      });
      if (!confirmed) return false;
      if (typeof deletePlannerEventWithDissolve === 'function') deletePlannerEventWithDissolve(event.id);
      return true;
    } : undefined,
    onCleanup: (overlayEl) => {
      _activeCreationModalValues = null;
      if (typeof removePlannerCreatePreview === 'function') removePlannerCreatePreview();
      if (typeof clearDialogFormState === 'function' && overlayEl) clearDialogFormState(overlayEl);
      const aiCtrl = plWin().AIChatController as { activeSuggestionRoute?: unknown } | undefined;
      if (aiCtrl) aiCtrl.activeSuggestionRoute = null;
    }
  });
}

// Duration helpers for the event modal
function _calcDurationMins(start?: string | null, end?: string | null): number {
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  if (isNaN(s) || isNaN(e) || e <= s) return typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
  return e - s;
}

// Edit existing planned block
function editPlannerEvent(eventId: string): void {
  const event = plannerEvents.find(e => e.id === eventId);
  if (event) {
    openPlanEventModal(event);
  }
}

// Synchronize event tags to linked note in manifest
function syncPlannerEventTagsToLinkedNote(event: PlannerEventItem | null | undefined): void {
  const mf = (typeof window !== 'undefined' && Array.isArray(plWin().manifest))
    ? plWin().manifest
    : ((typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : null);
  if (!event || !event.noteId || !mf) return;
  const linkedNote = mf.find(n => n && (n.id === event.noteId || n.path === event.noteId));
  if (linkedNote) {
    linkedNote.group_tags = Array.isArray(event.group_tags) ? [...event.group_tags] : [];
    linkedNote.major_topic_tags = Array.isArray(event.major_topic_tags) ? [...event.major_topic_tags] : [];
    linkedNote.topic_tags = Array.isArray(event.topic_tags) ? [...event.topic_tags] : [];
    const saveFn = (typeof saveManifest === 'function')
      ? saveManifest
      : ((typeof window !== 'undefined' && typeof plWin().saveManifest === 'function') ? plWin().saveManifest : null);
    if (saveFn) {
      try {
        saveFn({ force: true });
      } catch (err) {
        console.warn('Error saving manifest after tag sync:', err);
      }
    }
  }
}

// Close the dedicated series modal
function closePlannerSeriesModal() {
  if (typeof window !== 'undefined' && _plannerDialogsBridge?.closeSeriesModal) {
    _plannerDialogsBridge.closeSeriesModal();
  }
  plWin()._plannerSeriesBaseline = null;
}

// A repeating prep block is a series of its own: only its first block links to a call, its repeats have no link.
function _isPrepSeries(recurrenceId: string): boolean {
  const members = plannerEvents.filter(e => e.recurrenceId === recurrenceId);
  return members.some(e => e.type === 'prep' && e.recurrenceRule) || members.every(e => e.type === 'prep');
}

// Every event left once a whole series is removed. In a call or work series, only prep linked to a removed event goes too.
function _withoutPlannerSeries(recurrenceId: string): PlannerEventItem[] {
  if (_isPrepSeries(recurrenceId)) return plannerEvents.filter(e => e.recurrenceId !== recurrenceId);
  const removedMainIds = new Set(
    plannerEvents.filter(e => e.recurrenceId === recurrenceId && e.type !== 'prep').map(e => e.id)
  );
  return plannerEvents.filter(e => {
    if (e.recurrenceId !== recurrenceId) return true;
    return e.type === 'prep' && !(e.prepForEventId && removedMainIds.has(e.prepForEventId));
  });
}

// Delete an entire recurring series
async function deletePlannerSeries(recurrenceId: string): Promise<void> {
  if (!recurrenceId) return;
  const confirmMsg = t('planner.confirmDeleteSeries') || 'Are you sure you want to delete all sessions in this series?';
  const confirmed = (typeof showConfirmDialog === 'function')
    ? await showConfirmDialog(confirmMsg, { isDanger: true, confirmLabel: t('planner.deleteEvent') || 'Delete Series' })
    : confirm(confirmMsg);
  if (!confirmed) return;

  pushPlannerUndoState('Delete series');
  plannerEvents = _withoutPlannerSeries(recurrenceId);
  closePlannerSeriesModal();
  await savePlanner();
  renderPlanner();
  toast(t('planner.seriesDeletedSuccess') || 'Series deleted');
}

// Open Dedicated Series Edit Modal
function openPlannerSeriesModal(recurrenceId: string, _initialEventId: string | null = null): void {
  if (!recurrenceId) return;
  closePlannerSeriesModal();
  closePlannerDynamicModal();

  // Find all series events (excluding auto prep blocks)
  const seriesEvents = (typeof plannerEvents !== 'undefined' ? plannerEvents : [])
    .filter(e => e.recurrenceId === recurrenceId && e.type !== 'prep');

  if (!seriesEvents.length) {
    toast(t('planner.eventNotFound') || 'Series events not found', true);
    return;
  }

  // Chronological order
  seriesEvents.sort((a, b) => {
    const aTime = `${a.date || ''}T${a.startTime || '00:00'}`;
    const bTime = `${b.date || ''}T${b.startTime || '00:00'}`;
    return aTime.localeCompare(bTime);
  });

  // Identify master event (has recurrenceRule or is first event)
  const masterEvent = findPlannerSeriesRuleEvent(recurrenceId, '', seriesEvents) || seriesEvents[0];
  const recRule: PlannerRecurrenceRule = masterEvent.recurrenceRule || { interval: 1, unit: 'week', until: null };
  const baseInterval = recRule.interval || 1;
  const baseUnit = recRule.unit || 'week';
  const baseUntil = recRule.until || '';
  const baseStartTime = masterEvent.startTime || '09:00';
  const baseEndTime = masterEvent.endTime || '10:00';
  const baseDuration = _calcDurationMins(baseStartTime, baseEndTime);
  const baseTemplateId = masterEvent.noteTemplateId || 'standard';
  const baseType = masterEvent.type || 'work';
  const baseTitle = masterEvent.title || '';

  const baseGroupTags = Array.isArray(masterEvent.group_tags) ? [...masterEvent.group_tags] : [];
  const baseMajorTags = Array.isArray(masterEvent.major_topic_tags) ? [...masterEvent.major_topic_tags] : [];
  const baseTopicTags = Array.isArray(masterEvent.topic_tags) ? [...masterEvent.topic_tags] : [];
  const baseTagsCanonical = [...new Set([...baseGroupTags, ...baseMajorTags, ...baseTopicTags])].map(t => String(t).trim().toLowerCase()).sort();

  const baseCollabIds = (Array.isArray(masterEvent.collaboratorIds) ? masterEvent.collaboratorIds : []).map(c => String(c).trim().toLowerCase()).sort();
  const baseCollabs = (Array.isArray(masterEvent.collaborators) ? masterEvent.collaborators : []).map(c => String(c).trim().toLowerCase()).sort();

  const todayStr = formatLocalDateValue(new Date());

  // Detect drift for each session
  const analyzedSessions = seriesEvents.map(ev => {
    const isPast = (ev.date || '') < todayStr;
    const evDuration = _calcDurationMins(ev.startTime, ev.endTime);

    // Schedule drift: check start time and occurrence date against recurrence rule
    let isScheduleDrifted = false;
    if (ev.startTime !== baseStartTime) {
      isScheduleDrifted = true;
    } else if (ev.date && masterEvent && masterEvent.recurrenceRule) {
      if (!shouldEventOccurOnDate(masterEvent, ev.date)) {
        isScheduleDrifted = true;
      }
    }
    if (ev.isRescheduled || (ev.originalDate && ev.originalDate !== ev.date)) {
      isScheduleDrifted = true;
    }

    // Duration drift
    const isDurationDrifted = (evDuration !== baseDuration);

    // Tags drift
    const evGroupTags = Array.isArray(ev.group_tags) ? ev.group_tags : [];
    const evMajorTags = Array.isArray(ev.major_topic_tags) ? ev.major_topic_tags : [];
    const evTopicTags = Array.isArray(ev.topic_tags) ? ev.topic_tags : [];
    const evAllTags = [...new Set([...evGroupTags, ...evMajorTags, ...evTopicTags, ...(ev.tags || [])])].filter(Boolean);
    const evTagsCanonical = evAllTags.map(t => String(t).trim().toLowerCase()).sort();

    const isTagsDrifted = (evTagsCanonical.length !== baseTagsCanonical.length) ||
      evTagsCanonical.some((t, i) => t !== baseTagsCanonical[i]);

    // Collabs drift
    const evCollabIds = (Array.isArray(ev.collaboratorIds) ? ev.collaboratorIds : []).map(c => String(c).trim().toLowerCase()).sort();
    const evCollabs = (Array.isArray(ev.collaborators) ? ev.collaborators : []).map(c => String(c).trim().toLowerCase()).sort();
    const isCollabDrifted = (baseCollabIds.length > 0 || evCollabIds.length > 0)
      ? (evCollabIds.length !== baseCollabIds.length || evCollabIds.some((c, i) => c !== baseCollabIds[i]))
      : (evCollabs.length !== baseCollabs.length || evCollabs.some((c, i) => c !== baseCollabs[i]));

    return {
      event: ev,
      isPast,
      duration: evDuration,
      isScheduleDrifted,
      isDurationDrifted,
      isTagsDrifted,
      isCollabDrifted,
      tags: evAllTags
    };
  });

  const availableTemplates = (typeof NoteTemplateManager !== 'undefined' && typeof NoteTemplateManager.getTemplates === 'function')
    ? NoteTemplateManager.getTemplates()
    : [
        { id: 'standard', name: 'Standard Note', icon: '📝' },
        { id: 'meeting_1on1', name: '1-on-1 Meeting', icon: '👥' },
        { id: 'project_kickoff', name: 'Project Kickoff', icon: '🚀' },
        { id: 'decision_rfc', name: 'Decision / RFC', icon: '⚖️' },
        { id: 'postmortem', name: 'Incident Postmortem', icon: '🛠️' },
        { id: 'daily_standup', name: 'Daily Standup', icon: '☀️' }
      ];

  const standardDurOpts = [15, 30, 45, 60, 90, 120, 180];
  const isCustomDur = !standardDurOpts.includes(baseDuration);

  // Recurrence rule summary text
  const masterEventDate = parseLocalDateValue(recRule.startDate || masterEvent.date);
  const ruleSummaryText = formatPlannerRecurrenceRuleSummary(recRule, masterEvent.date);

  // Store baseline snapshot for field modification detection
  plWin()._plannerSeriesBaseline = {
    title: baseTitle,
    type: baseType,
    startTime: baseStartTime,
    endTime: baseEndTime,
    duration: baseDuration,
    templateId: baseTemplateId,
    groupTags: [...baseGroupTags],
    majorTags: [...baseMajorTags],
    topicTags: [...baseTopicTags],
    collabIds: [...baseCollabIds]
  };

  // Find index of first upcoming session for scroll target
  const firstUpcomingIndex = analyzedSessions.findIndex(s => !s.isPast);
  const rawCollabIds = Array.isArray(masterEvent.collaboratorIds) ? masterEvent.collaboratorIds.map(id => String(id || '').trim()).filter(Boolean) : [];

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openSeriesModal === 'function') {
    const selectedWeekdays = (recRule.weekdays && recRule.weekdays.length)
      ? recRule.weekdays
      : [masterEventDate ? masterEventDate.getDay() : 1];
    dialogsBridge.openSeriesModal({
      recurrenceId,
      ruleSummaryText,
      baseTitle,
      baseType,
      baseStartTime,
      baseEndTime,
      baseDuration,
      isCustomDur,
      baseInterval,
      baseUnit,
      baseUntil,
      workdaysOnly: Boolean(recRule.workdaysOnly),
      weekdays: _PLANNER_WEEKDAY_DEFS.map(d => ({
        day: d.day,
        key: d.key,
        fallback: d.fallback,
        fullKey: d.fullKey,
        fallbackFull: d.fallbackFull,
        selected: selectedWeekdays.includes(d.day)
      })),
      monthlyType: recRule.monthlyType || 'day_of_month',
      monthlyDay: recRule.monthlyDay || (masterEventDate ? masterEventDate.getDate() : 1),
      monthlyNth: String(recRule.monthlyNth || '1'),
      monthlyWeekday: recRule.monthlyWeekday !== undefined ? parseInt(String(recRule.monthlyWeekday), 10) : (masterEventDate ? masterEventDate.getDay() : 2),
      baseTemplateId,
      availableTemplates,
      sessions: analyzedSessions.map(item => ({
        id: item.event.id,
        date: item.event.date || '',
        startTime: item.event.startTime || '',
        endTime: item.event.endTime || '',
        title: item.event.title || '',
        isPast: Boolean(item.isPast),
        hasNote: Boolean(item.event.noteId),
        duration: item.duration,
        isScheduleDrifted: Boolean(item.isScheduleDrifted),
        isDurationDrifted: Boolean(item.isDurationDrifted),
        isTagsDrifted: Boolean(item.isTagsDrifted),
        isCollabDrifted: Boolean(item.isCollabDrifted),
        tags: Array.isArray(item.tags) ? [...item.tags] : []
      })),
      firstUpcomingIndex,
      baseGroupTags: [...baseGroupTags],
      baseMajorTags: [...baseMajorTags],
      baseTopicTags: [...baseTopicTags],
      baseCollabIds: rawCollabIds,
      onMountTagWidgets: (callbacks) => {
        if (typeof populateTagEditor === 'function') {
          populateTagEditor('ps-group-tags', baseGroupTags, 'group', () => {
            callbacks?.onGroupTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('ps-group-tags') : []);
          });
          populateTagEditor('ps-major-tags', baseMajorTags, 'major', () => {
            callbacks?.onMajorTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('ps-major-tags') : []);
          });
          populateTagEditor('ps-topic-tags', baseTopicTags, 'topic', () => {
            callbacks?.onTopicTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('ps-topic-tags') : []);
          });
        }
        if (typeof populateCollaboratorMultiPicker === 'function') {
          populateCollaboratorMultiPicker('ps-collaborators-list', rawCollabIds, {
            includeMe: false,
            allowEmpty: true,
            createOnType: true,
            placeholder: t('planner.addNewNamePlaceholder') || 'Add new name...',
            title: t('planner.peopleInputTitle') || t('common.typeOrClickSuggestion') || 'Type or click a suggestion',
            onChange: (ids) => {
              callbacks?.onCollaboratorIdsChange?.(Array.isArray(ids) ? ids : []);
            }
          });
        }
        return undefined;
      },
      onComputeRuleSummary: (draft) => formatPlannerRecurrenceRuleSummary(draft, masterEvent.date),
      onSave: (values) => savePlannerSeriesFromModal(recurrenceId, values)
    });
  }
}

plWin()._handlePlannerSeriesCardDblClick = function(eventId: string): void {
  closePlannerSeriesModal();
  const ev = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).find(e => e.id === eventId);
  if (ev && typeof openPlanEventModal === 'function') {
    openPlanEventModal(ev);
  }
};

plWin()._handlePlannerSeriesNoteClick = function(event: Event | null | undefined, eventId: string): void {
  if (event) event.stopPropagation();
  closePlannerSeriesModal();
  const ev = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).find(e => e.id === eventId);
  if (ev && typeof openNoteForEvent === 'function') {
    openNoteForEvent(ev);
  }
};

// Save series modifications from modal
/** A rule as text with its defaults filled in, without its start and end dates. */
function canonicalPlannerRule(rule: PlannerRecurrenceRule, eventDate: string | undefined): string {
  const start = parseLocalDateValue(rule.startDate || eventDate || '');
  const unit = rule.unit || 'week';
  const parts: unknown[] = [Number(rule.interval) || 1, unit];
  if (unit === 'day') parts.push(Boolean(rule.workdaysOnly));
  if (unit === 'week') parts.push(rule.weekdays?.length ? [...rule.weekdays].sort((a, b) => a - b) : [start?.getDay()]);
  if (unit === 'month') {
    const type = rule.monthlyType || 'day_of_month';
    parts.push(type);
    if (type === 'day_of_month') parts.push(Number(rule.monthlyDay ?? start?.getDate()));
    else parts.push(Number(rule.monthlyNth ?? 1));
    if (type === 'nth_weekday') parts.push(Number(rule.monthlyWeekday ?? start?.getDay()));
  }
  return JSON.stringify(parts);
}

/** The first date from `fromDate` on which the series takes place (looks two years ahead, or five for yearly ones). */
function findNextPlannerOccurrence(parent: PlannerEventItem, fromDate: string): string | null {
  const day = parseLocalDateValue(fromDate);
  if (!day) return null;
  const skipped = new Set(parent.recurrenceExceptions || []);
  for (let i = 0; i < (parent.recurrenceRule?.unit === 'year' ? 1830 : 731); i++) {
    const dateStr = formatLocalDateValue(day);
    if (!skipped.has(dateStr) && shouldEventOccurOnDate(parent, dateStr)) return dateStr;
    day.setDate(day.getDate() + 1);
  }
  return null;
}

async function savePlannerSeriesFromModal(recurrenceId: string, values: Partial<PlannerSeriesSaveValues> | null = null): Promise<void> {
  if (!recurrenceId) return;

  const seriesEvents = (typeof plannerEvents !== 'undefined' ? plannerEvents : [])
    .filter(e => e.recurrenceId === recurrenceId && e.type !== 'prep');

  if (!seriesEvents.length) {
    closePlannerSeriesModal();
    return;
  }

  seriesEvents.sort((a, b) => {
    const aTime = `${a.date || ''}T${a.startTime || '00:00'}`;
    const bTime = `${b.date || ''}T${b.startTime || '00:00'}`;
    return aTime.localeCompare(bTime);
  });

  const masterEvent = findPlannerSeriesRuleEvent(recurrenceId, '', seriesEvents) || seriesEvents[0];
  const originalDuration = _calcDurationMins(masterEvent.startTime, masterEvent.endTime);
  const originalStartTime = masterEvent.startTime || '09:00';
  const originalEndTime = masterEvent.endTime || '10:00';
  const originalGroupTags = [...(masterEvent.group_tags || [])];
  const originalMajorTags = [...(masterEvent.major_topic_tags || [])];
  const originalTopicTags = [...(masterEvent.topic_tags || [])];
  const originalCollaboratorIds = [...(masterEvent.collaboratorIds || [])];

  const v: Partial<PlannerSeriesSaveValues> = values || {};
  const newTitle = (v.title !== undefined ? String(v.title).trim() : '') || masterEvent.title || 'Event';
  const newType = v.type || masterEvent.type || 'work';
  const newStartTime = v.startTime || masterEvent.startTime || '09:00';
  const newEndTime = v.endTime || masterEvent.endTime || '10:00';

  const noEndDate = Boolean(v.noEndDate);
  const newUntilDate = noEndDate ? null : (v.untilDate || null);
  const newTemplateId = v.noteTemplateId || masterEvent.noteTemplateId || 'standard';

  const newGroupTags = Array.isArray(v.groupTags) ? [...v.groupTags] : [];
  const newMajorTags = Array.isArray(v.majorTags) ? [...v.majorTags] : [];
  const newTopicTags = Array.isArray(v.topicTags) ? [...v.topicTags] : [];
  const newTags = [...new Set([...newGroupTags, ...newMajorTags, ...newTopicTags])];

  const rawCollabIds = Array.isArray(v.collaboratorIds) ? v.collaboratorIds : [];
  const normalizedCollabIds = (typeof normalizePlannerCollaboratorIds === 'function')
    ? normalizePlannerCollaboratorIds(rawCollabIds, { allowCreate: true })
    : Array.from(new Set(rawCollabIds.map(id => String(id || '').trim()).filter(Boolean)));
  const newCollabs = (typeof getPlannerCollaboratorLabelsByIds === 'function')
    ? getPlannerCollaboratorLabelsByIds(normalizedCollabIds)
    : normalizedCollabIds.map(id => (typeof getColleagueLabelById === 'function' ? getColleagueLabelById(id, id) : id));

  // Determine dirty state relative to baseline / masterEvent
  const isTitleDirty = (newTitle !== masterEvent.title) || (newType !== (masterEvent.type || 'work'));
  const isScheduleDirty = (newStartTime !== originalStartTime) || (newEndTime !== originalEndTime);

  const baseGroupCanon = originalGroupTags.map(t => String(t).trim().toLowerCase()).sort();
  const curGroupCanon = newGroupTags.map(t => String(t).trim().toLowerCase()).sort();
  const baseMajorCanon = originalMajorTags.map(t => String(t).trim().toLowerCase()).sort();
  const curMajorCanon = newMajorTags.map(t => String(t).trim().toLowerCase()).sort();
  const baseTopicCanon = originalTopicTags.map(t => String(t).trim().toLowerCase()).sort();
  const curTopicCanon = newTopicTags.map(t => String(t).trim().toLowerCase()).sort();

  const isTagsDirty = (baseGroupCanon.length !== curGroupCanon.length || baseGroupCanon.some((t, i) => t !== curGroupCanon[i])) ||
    (baseMajorCanon.length !== curMajorCanon.length || baseMajorCanon.some((t, i) => t !== curMajorCanon[i])) ||
    (baseTopicCanon.length !== curTopicCanon.length || baseTopicCanon.some((t, i) => t !== curTopicCanon[i]));

  const baseCollabCanon = originalCollaboratorIds.map(c => String(c).trim().toLowerCase()).sort();
  const curCollabCanon = normalizedCollabIds.map(c => String(c).trim().toLowerCase()).sort();
  const isCollabDirty = (baseCollabCanon.length !== curCollabCanon.length) || baseCollabCanon.some((c, i) => c !== curCollabCanon[i]);

  const isTemplateDirty = (newTemplateId !== (masterEvent.noteTemplateId || 'standard'));

  // Read scopes
  const scopeTitle = v.scopeTitle || v.scopeSchedule || 'all_history';
  const scopeSchedule = v.scopeSchedule || 'all_history';
  const scopeTags = v.scopeTags || 'all_history';
  const scopeCollab = v.scopeCollab || 'all_history';
  const scopeTemplate = v.scopeTemplate || 'all_history';

  // Selected sessions in explorer
  const checkedEventIds = new Set(Array.isArray(v.selectedEventIds) ? v.selectedEventIds : []);

  const todayStr = formatLocalDateValue(new Date());

  // Helper to determine if a session should be updated for a given dimension
  function shouldUpdateSession(ev: PlannerEventItem, scope: string, isDimensionDrifted: boolean): boolean {
    if (scope === 'selection') {
      return checkedEventIds.has(ev.id);
    }
    if (scope === 'coming') {
      return (ev.date || '') >= todayStr;
    }
    if (scope === 'unmodified') {
      return !isDimensionDrifted;
    }
    // 'all_history':
    return true;
  }

  // Read recurrence inputs from modal values if present
  let ruleChanged = false;
  let updatedRule: PlannerRecurrenceRule | null = masterEvent.recurrenceRule ? { ...masterEvent.recurrenceRule, until: newUntilDate } : null;
  if (v.interval !== undefined && v.unit !== undefined) {
    const newInterval = parseInt(String(v.interval || '1'), 10) || 1;
    const newUnit = v.unit || 'week';
    const newWorkdaysOnly = (newUnit === 'day') && Boolean(v.workdaysOnly);

    let newWeekdays: number[] = [];
    if (newUnit === 'week' && Array.isArray(v.weekdays)) {
      newWeekdays = v.weekdays.map(n => parseInt(String(n), 10)).filter(n => !isNaN(n));
      newWeekdays.sort((a, b) => a - b);
    }

    let newMonthlyType = 'day_of_month';
    let newMonthlyDay = 1;
    let newMonthlyNth = 1;
    let newMonthlyWeekday = 2;
    if (newUnit === 'month') {
      newMonthlyType = v.monthlyType || 'day_of_month';
      newMonthlyDay = parseInt(String(v.monthlyDay || '1'), 10) || 1;
      newMonthlyNth = parseInt(String(newMonthlyType === 'nth_workday' ? (v.monthlyWorkdayNth ?? 1) : (v.monthlyWeekdayNth ?? 1)), 10);
      newMonthlyWeekday = parseInt(String(v.monthlyWeekday ?? 2), 10);
    }

    updatedRule = {
      interval: newInterval,
      unit: newUnit,
      until: newUntilDate
    };
    if (newUnit === 'day' && newWorkdaysOnly) {
      updatedRule.workdaysOnly = true;
    }
    if (newUnit === 'week' && newWeekdays.length) {
      const mDate = parseLocalDateValue(masterEvent.recurrenceRule?.startDate || masterEvent.date);
      const defaultDay = mDate ? mDate.getDay() : 1;
      if (newWeekdays.length > 1 || (newWeekdays.length === 1 && newWeekdays[0] !== defaultDay)) {
        updatedRule.weekdays = newWeekdays;
      }
    }
    if (newUnit === 'month') {
      if (newMonthlyType !== 'day_of_month') {
        updatedRule.monthlyType = newMonthlyType;
      }
      if (newMonthlyType === 'day_of_month') {
        const mDate = parseLocalDateValue(masterEvent.recurrenceRule?.startDate || masterEvent.date);
        const defaultDom = mDate ? mDate.getDate() : 1;
        if (newMonthlyDay !== defaultDom) {
          updatedRule.monthlyDay = newMonthlyDay;
        }
      } else if (newMonthlyType === 'nth_workday') {
        updatedRule.monthlyNth = newMonthlyNth;
      } else if (newMonthlyType === 'nth_weekday') {
        updatedRule.monthlyNth = newMonthlyNth;
        updatedRule.monthlyWeekday = newMonthlyWeekday;
      }
    }
    if (masterEvent.recurrenceRule?.startDate) updatedRule.startDate = masterEvent.recurrenceRule.startDate;
    // Compare with the defaults filled in: the dialog always sends the weekday or day, the stored rule often omits it
    ruleChanged = Boolean(masterEvent.recurrenceRule) &&
      canonicalPlannerRule(masterEvent.recurrenceRule!, masterEvent.date) !== canonicalPlannerRule(updatedRule, masterEvent.date);
  }
  const isMasterPast = (masterEvent.date || '') < todayStr;
  let activeMasterForRecurrence = masterEvent;

  const changesOnlyComing = (isScheduleDirty && scopeSchedule === 'coming') || (isTitleDirty && scopeTitle === 'coming') ||
    (isTagsDirty && scopeTags === 'coming') || (isCollabDirty && scopeCollab === 'coming') || (isTemplateDirty && scopeTemplate === 'coming');
  const nextOccurrence = isMasterPast && changesOnlyComing && masterEvent.recurrenceRule ? findNextPlannerOccurrence(masterEvent, todayStr) : null;

  if (nextOccurrence && masterEvent.recurrenceRule) {
    // The past sessions keep the old rule until yesterday; an upcoming one carries the rule from here on
    let firstUpcoming = seriesEvents.find(e => (e.date || '') >= todayStr);
    if (!firstUpcoming) {
      precreateRecurringEventsForWeek([nextOccurrence], { skipSave: true });
      firstUpcoming = plannerEvents.find(e => e.recurrenceId === recurrenceId && e.type !== 'prep' && e.date === nextOccurrence);
      if (firstUpcoming) {
        seriesEvents.push(firstUpcoming);
        checkedEventIds.add(firstUpcoming.id);
      }
    }
    if (firstUpcoming) {
      const oldRule = masterEvent.recurrenceRule;
      const oldStart = parseLocalDateValue(oldRule.startDate || masterEvent.date);
      const rule: PlannerRecurrenceRule = { ...(updatedRule || oldRule), until: newUntilDate, startDate: nextOccurrence };
      if (oldStart && rule.unit === 'week' && !rule.weekdays?.length) rule.weekdays = [oldStart.getDay()];
      if (oldStart && rule.unit === 'month' && !rule.monthlyType && rule.monthlyDay === undefined) rule.monthlyDay = oldStart.getDate();
      const yesterday = parseLocalDateValue(todayStr);
      if (yesterday) {
        yesterday.setDate(yesterday.getDate() - 1);
        masterEvent.recurrenceRule = { ...oldRule, until: formatLocalDateValue(yesterday) };
      }
      firstUpcoming.recurrenceRule = rule;
      firstUpcoming.recurrenceExceptions = [...(masterEvent.recurrenceExceptions || [])];
      activeMasterForRecurrence = firstUpcoming;
    }
  } else if (masterEvent.recurrenceRule && updatedRule) {
    masterEvent.recurrenceRule = updatedRule;
  }

  // Keep track of modified events and notes to synchronize
  let updatedCount = 0;
  const notesToSync = new Set<PlannerEventItem>();
  const upcomingEventIds = new Set(
    seriesEvents.filter(e => (e.date || '') >= todayStr).map(e => e.id)
  );

  seriesEvents.forEach(ev => {
    let touched = false;

    // 1. Basic properties (title & type) apply only if title/type was changed
    if (isTitleDirty && shouldUpdateSession(ev, scopeTitle, false)) {
      ev.title = newTitle;
      ev.type = newType;
      touched = true;
    }

    // 2. Schedule & Duration apply only if schedule was changed
    const isDurationDrifted = (_calcDurationMins(ev.startTime, ev.endTime) !== originalDuration);
    const isScheduleDrifted = Boolean((ev.startTime !== originalStartTime) || ev.isRescheduled || (ev.originalDate && ev.originalDate !== ev.date));
    if (isScheduleDirty && shouldUpdateSession(ev, scopeSchedule, isScheduleDrifted || isDurationDrifted)) {
      ev.startTime = newStartTime;
      ev.endTime = newEndTime;
      touched = true;
    }

    // 3. Tags apply only if tags were changed
    const baseGroupCanonical = originalGroupTags.map(t => String(t).trim().toLowerCase()).sort();
    const evGroupCanonical = (ev.group_tags || []).map(t => String(t).trim().toLowerCase()).sort();
    const isTagsDrifted = (baseGroupCanonical.length !== evGroupCanonical.length) ||
      baseGroupCanonical.some((t, i) => t !== evGroupCanonical[i]);

    if (isTagsDirty && shouldUpdateSession(ev, scopeTags, isTagsDrifted)) {
      ev.group_tags = [...newGroupTags];
      ev.major_topic_tags = [...newMajorTags];
      ev.topic_tags = [...newTopicTags];
      ev.tags = [...newTags];
      touched = true;
      if (ev.noteId) notesToSync.add(ev);
    }

    // 4. Participants apply only if participants were changed
    const baseCollabCanonical = originalCollaboratorIds.map(c => String(c).trim().toLowerCase()).sort();
    const evCollabCanonical = (ev.collaboratorIds || []).map(c => String(c).trim().toLowerCase()).sort();
    const isCollabDrifted = (baseCollabCanonical.length !== evCollabCanonical.length) ||
      baseCollabCanonical.some((c, i) => c !== evCollabCanonical[i]);

    if (isCollabDirty && shouldUpdateSession(ev, scopeCollab, isCollabDrifted)) {
      ev.collaboratorIds = [...normalizedCollabIds];
      ev.collaborators = [...newCollabs];
      touched = true;
    }

    // 5. Note Template applies only if template was changed
    if (isTemplateDirty && shouldUpdateSession(ev, scopeTemplate, false)) {
      ev.noteTemplateId = newTemplateId;
      touched = true;
    }

    if (touched) updatedCount++;
  });

  // Synchronize linked prep session times for affected calls/syncs
  if (isScheduleDirty) {
    const callStartMins = timeToMinutes(newStartTime);
    const newPrepStart = minutesToTime(Math.max(0, callStartMins - 30));
    const newPrepEnd = newStartTime;
    (plannerEvents || []).forEach(pe => {
      if (pe && pe.type === 'prep' && pe.prepForEventId) {
        if (scopeSchedule === 'coming') {
          if (upcomingEventIds.has(pe.prepForEventId)) {
            pe.startTime = newPrepStart;
            pe.endTime = newPrepEnd;
          }
        } else if (scopeSchedule === 'all_history') {
          if (seriesEvents.some(e => e.id === pe.prepForEventId)) {
            pe.startTime = newPrepStart;
            pe.endTime = newPrepEnd;
          }
        }
      }
    });
  }

  // Prune future occurrences if until date was set and events exist beyond it
  if (newUntilDate) {
    plannerEvents = plannerEvents.filter(e => {
      if (e.recurrenceId !== recurrenceId) return true;
      return (e.date || '') <= newUntilDate;
    });
  }

  // If recurrence rule or schedule changed and schedule scope applies to upcoming/all, prune upcoming non-master occurrences and reschedule
  if ((ruleChanged || isScheduleDirty) && (scopeSchedule === 'all_history' || scopeSchedule === 'coming')) {
    const anchorId = activeMasterForRecurrence.id;
    const removedOccIds = new Set<string>();
    // Times were already changed in place, so only sessions that no longer fit a new pattern go. The others keep their notes.
    plannerEvents = plannerEvents.filter(e => {
      if (!ruleChanged || e.recurrenceId !== recurrenceId || e.type === 'prep') return true;
      if (e.id === anchorId) return true;
      if ((e.date || '') < todayStr) return true; // preserve past sessions
      if (shouldEventOccurOnDate(activeMasterForRecurrence, e.date || '')) return true;
      removedOccIds.add(e.id);
      return false;
    });
    if (removedOccIds.size > 0) {
      plannerEvents = plannerEvents.filter(e => !(e.type === 'prep' && e.prepForEventId && removedOccIds.has(e.prepForEventId)));
    }

    if (typeof precreateRecurringEventsForWeek === 'function') {
      const winGetDays = typeof window !== 'undefined' ? plWin().getPlannerDaysToDisplay : undefined;
      const getDaysFn = typeof getPlannerDaysToDisplay === 'function'
        ? getPlannerDaysToDisplay
        : (typeof winGetDays === 'function' ? winGetDays : null);
      const winFormatFn = typeof window !== 'undefined' ? plWin().formatLocalDateValue : undefined;
      const formatFn = typeof formatLocalDateValue === 'function'
        ? formatLocalDateValue
        : (typeof winFormatFn === 'function' ? winFormatFn : ((d: Date) => d.toISOString().slice(0, 10)));
      const winParseFn = typeof window !== 'undefined' ? plWin().parseLocalDateValue : undefined;
      const parseFn = typeof parseLocalDateValue === 'function'
        ? parseLocalDateValue
        : (typeof winParseFn === 'function' ? winParseFn : ((s: string) => new Date(s)));

      const displayedDays = (getDaysFn ? getDaysFn() : []).map((d: Date) => formatFn(d));
      const horizonDays = new Set<string>(displayedDays);
      const baseDate = parseFn(activeMasterForRecurrence.date) || new Date();
      for (let i = 0; i <= 60; i++) {
        const d = new Date(baseDate);
        d.setDate(baseDate.getDate() + i);
        horizonDays.add(formatFn(d));
      }
      precreateRecurringEventsForWeek(Array.from(horizonDays));
    }
  }

  // Synchronize note tags for all affected linked notes
  if (isTagsDirty) {
    notesToSync.forEach(ev => {
      syncPlannerEventTagsToLinkedNote(ev);
    });
  }

  closePlannerSeriesModal();
  await savePlanner();
  if (typeof pruneUnusedAutoCreatedColleagues === 'function') {
    pruneUnusedAutoCreatedColleagues();
  }
  renderPlanner();

  const toastMsg = (t('planner.seriesUpdatedToast') || 'Recurring series updated across {count} session(s)')
    .replace('{count}', String(updatedCount));
  toast(toastMsg);
}

plWin().openPlannerSeriesModal = openPlannerSeriesModal;
plWin().closePlannerSeriesModal = closePlannerSeriesModal;
plWin().deletePlannerSeries = deletePlannerSeries;
plWin().savePlannerSeriesFromModal = savePlannerSeriesFromModal;
plWin().syncPlannerEventTagsToLinkedNote = syncPlannerEventTagsToLinkedNote;
plWin().shouldEventOccurOnDate = shouldEventOccurOnDate;
plWin().formatPlannerRecurrenceRuleSummary = formatPlannerRecurrenceRuleSummary;
plWin()._isPlannerWorkday = _isPlannerWorkday;
plWin()._getNthWeekdayOfMonth = _getNthWeekdayOfMonth;
plWin()._getNthWorkdayOfMonth = _getNthWorkdayOfMonth;
plWin()._renderPlannerSvgIcon = _renderPlannerSvgIcon;
plWin().precreateRecurringEventsForWeek = precreateRecurringEventsForWeek;

function _getPlannerReferencedNoteIds(events: PlannerEventItem[] = plannerEvents): Set<string> {
  const ids = new Set<string>();
  (events || []).forEach(ev => {
    const primary = String(ev?.noteId || '').trim();
    if (primary) ids.add(primary);
    const linked = normalizePlannerLinkedNoteIds(Array.isArray(ev?.linkedNoteIds) ? ev.linkedNoteIds : []);
    linked.forEach(id => ids.add(id));
  });
  return ids;
}

async function _deletePlannerNotesById(noteIds: string[] = []): Promise<number> {
  const uniqueIds = Array.from(new Set((noteIds || []).map(id => String(id || '').trim()).filter(Boolean)));
  if (!uniqueIds.length) return 0;

  let deletedCount = 0;
  for (const noteId of uniqueIds) {
    const noteMeta = manifest.find(n => String(n?.id || '').trim() === noteId);
    if (!noteMeta?.path) continue;
    try {
      await StorageAPI.deleteNoteContent?.(noteMeta.path);
      const idx = manifest.findIndex(n => String(n?.id || '').trim() === noteId);
      if (idx >= 0) manifest = manifest.filter((_, i) => i !== idx);
      broadcastSync({ type: 'NOTE_DELETED', noteId, path: noteMeta.path });
      deletedCount += 1;
    } catch (err) {
      console.warn('Planner note delete failed', noteId, err);
    }
  }

  if (deletedCount > 0) {
    await saveManifest({ force: true });
    if (currentNote && uniqueIds.includes(String(currentNote.id || '').trim())) {
      try {
        await closeNoteOverlay();
      } catch (err) {
        console.warn('Failed to close deleted note overlay', err);
      }
    }
  }
  return deletedCount;
}

function showPlannerDeleteConfirmDialog(event: PlannerEventItem | null | undefined, scope = 'only'): Promise<PlannerDeleteConfirmResult> {
  const scopeLabel = scope === 'all'
    ? (t('planner.deleteAllInSeries') || 'Delete all in series')
    : scope === 'following'
      ? (t('planner.deleteThisAndFollowing') || 'Delete this and following')
      : (t('planner.deleteOnlyThis') || 'Delete this bloc only');
  const messageText = scope === 'only'
    ? (t('planner.deleteEventNamed', { title: event?.title || '' }) || `Delete "${event?.title || ''}"?`)
    : `${scopeLabel}: ${event?.title || ''}`;
  const noteId = String(event?.noteId || '').trim();
  const noteMeta = noteId ? manifest.find(n => String(n?.id || '').trim() === noteId) : null;

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openDeleteConfirm === 'function') {
    return dialogsBridge.openDeleteConfirm({
      message: messageText,
      noteTitle: noteMeta ? (noteMeta.title || noteMeta.id || noteId) : undefined,
    });
  }
  return Promise.resolve({ confirmed: false, deleteBlocNote: false });
}

// Delete planned block — uses custom in-app confirm dialog (native confirm() conflicts with context menu listeners)
async function deletePlannerEvent(eventId: string): Promise<void> {
  const event = plannerEvents.find(e => e.id === eventId);
  if (!event) return;

  // Close the context menu first to avoid listener conflicts
  closePlannerContextMenu();

  const shouldRemoveLinkedPrep = event.type === 'call' || event.type === 'sync';
  let shouldDeleteBlocNotes = false;

  if (event.recurrenceId) {
    const scope = await showScopePromptDialog(
      t('planner.deleteEvent') || 'Delete Event',
      t('planner.deleteSeriesScope') || 'Which blocs should be deleted?',
      true
    );
    if (!scope) return; // user cancelled

    const confirmResult = await showPlannerDeleteConfirmDialog(event, scope);
    if (!confirmResult?.confirmed) return;
    shouldDeleteBlocNotes = !!confirmResult.deleteBlocNote;

    const recurrenceId = event.recurrenceId;
    if (scope === 'only') {
      // Keep the deleted date as an exception on the rule in force so it won't be regenerated
      if (event.recurrenceRule) {
        passOnPlannerSeriesRule(event);
      } else {
        const parent = findPlannerSeriesRuleEvent(recurrenceId, event.date);
        if (parent && event.date) {
          parent.recurrenceExceptions = Array.from(new Set([...(parent.recurrenceExceptions || []), event.date]));
        }
      }
      plannerEvents = plannerEvents.filter(e => e.id !== eventId && !(shouldRemoveLinkedPrep && e.type === 'prep' && e.prepForEventId === event.id));
    } else if (scope === 'all') {
      plannerEvents = _withoutPlannerSeries(recurrenceId);
    } else if (scope === 'following') {
      const targetDate = event.date;
      const isPrepSeries = _isPrepSeries(recurrenceId);
      const removedIds = new Set(
        plannerEvents
          .filter(e => e.recurrenceId === recurrenceId && (isPrepSeries || e.type !== 'prep') && e.date >= targetDate)
          .map(e => e.id)
      );
      plannerEvents = plannerEvents.filter(e => {
        if (removedIds.has(e.id)) return false;
        if (e.type === 'prep' && e.prepForEventId && removedIds.has(e.prepForEventId)) return false;
        return true;
      });
      // Limit the parent's recurrence rule to stop before targetDate so it won't regenerate removed occurrences
      const parent = findPlannerSeriesRuleEvent(recurrenceId, targetDate);
      if (parent) {
        const limitDate = parseLocalDateValue(targetDate);
        if (limitDate) {
          limitDate.setDate(limitDate.getDate() - 1);
          parent.recurrenceRule = { ...parent.recurrenceRule, until: formatLocalDateValue(limitDate) };
        }
      }
    }
  } else {
    const confirmResult = await showPlannerDeleteConfirmDialog(event, 'only');
    if (!confirmResult?.confirmed) return;
    shouldDeleteBlocNotes = !!confirmResult.deleteBlocNote;
    plannerEvents = plannerEvents.filter(e => e.id !== eventId && !(shouldRemoveLinkedPrep && e.type === 'prep' && e.prepForEventId === event.id));
  }

  if (shouldDeleteBlocNotes) {
    const removedPrimaryNoteIds = Array.from(new Set([String(event?.noteId || '').trim()].filter(Boolean)));
    if (removedPrimaryNoteIds.length) {
      const stillReferenced = _getPlannerReferencedNoteIds(plannerEvents);
      const deletableNoteIds = removedPrimaryNoteIds.filter(id => !stillReferenced.has(id));
      await _deletePlannerNotesById(deletableNoteIds);
    }
  }

  if (selectedPlannerEventId === eventId || (selectedPlannerEventId && !plannerEvents.find(e => e.id === selectedPlannerEventId))) {
    selectedPlannerEventId = null;
  }
  await savePlanner();
  if (typeof pruneUnusedAutoCreatedColleagues === 'function') {
    pruneUnusedAutoCreatedColleagues();
  }
  renderPlanner();
  toast(t('planner.blockDeleted'));
}

async function deleteLinkedPrepSession(eventId: string): Promise<void> {
  const event = plannerEvents.find(e => e.id === eventId);
  if (!event) return;

  const linkedPreps = plannerEvents.filter(e => e.type === 'prep' && e.prepForEventId === event.id);
  if (linkedPreps.length === 0) {
    toast(t('planner.noPrepToRemove') || 'No prep session to remove.', true);
    return;
  }

  closePlannerContextMenu();

  const confirmed = await showConfirmDialog(
    t('planner.deletePrepConfirm', { title: event.title }) || `Delete the prep session for "${event.title}"?`,
    { isDanger: true, confirmLabel: t('common.delete') || 'Delete' }
  );
  if (!confirmed) return;

  const linkedIds = new Set(linkedPreps.map(e => e.id));
  plannerEvents = plannerEvents.filter(e => !linkedIds.has(e.id));
  if (selectedPlannerEventId && linkedIds.has(selectedPlannerEventId)) selectedPlannerEventId = null;
  await savePlanner();
  renderPlanner();
  toast(t('planner.prepDeleted') || 'Prep session deleted');
}

// ── Schedule prep session action ──
function schedulePrepBeforeCall(eventId: string): void {
  const callEv = plannerEvents.find(e => e.id === eventId);
  if (!callEv || (callEv.type !== 'call' && callEv.type !== 'sync')) return;

  const callStartMins = timeToMinutes(callEv.startTime);
  const prepStartMins = callStartMins - 30;

  if (prepStartMins < 0) {
    toast(t('planner.prepBeforeMidnightError'), true);
    return;
  }

  const prepStartTime = minutesToTime(prepStartMins);
  const prepEndTime = callEv.startTime;

  const prepEv: PlannerEventItem = {
    id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
    type: 'prep',
    title: t('planner.prepTitle', { title: callEv.title }),
    date: callEv.date,
    startTime: prepStartTime,
    endTime: prepEndTime,
    prepForEventId: callEv.id,
    noteId: callEv.noteId || '',
    linkedNoteIds: getPlannerEventLinkedNoteIds(callEv)
  };

  plannerEvents = [...plannerEvents, prepEv];
  savePlanner();
  renderPlanner();
  toast(t('planner.prepScheduled'));
}

// Keep the old name as alias to avoid breaking inspector or other places
function schedulePrepForCall(eventId: string): void {
  schedulePrepBeforeCall(eventId);
}

function schedulePrepAfterCall(eventId: string): void {
  const callEv = plannerEvents.find(e => e.id === eventId);
  if (!callEv || (callEv.type !== 'call' && callEv.type !== 'sync')) return;

  const callEndMins = timeToMinutes(callEv.endTime);
  const prepEndMins = callEndMins + 30;

  if (prepEndMins > 1440) {
    toast(t('planner.prepAfterMidnightError'), true);
    return;
  }

  const prepStartTime = callEv.endTime;
  const prepEndTime = minutesToTime(prepEndMins);

  const prepEv: PlannerEventItem = {
    id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
    type: 'prep',
    title: t('planner.prepTitle', { title: callEv.title }),
    date: callEv.date,
    startTime: prepStartTime,
    endTime: prepEndTime,
    prepForEventId: callEv.id,
    noteId: callEv.noteId || '',
    linkedNoteIds: getPlannerEventLinkedNoteIds(callEv)
  };

  plannerEvents = [...plannerEvents, prepEv];
  savePlanner();
  renderPlanner();
  toast(t('planner.prepFollowupScheduled'));
}



// ── Todo Note link and creation in inspector ──
async function createNoteForPlannerTodo(todoId: string): Promise<void> {
  const todo = getTodoById(todoId);
  if (!todo) return;

  const noteId = generateNoteId();
  const notePath = getCanonicalNotePath(noteId);
  const noteTitle = todo.title || 'Todo Note';

  const markdown = `# Todo Details\n\n- Todo ID: ${todo.id}\n- Priority: ${todo.priority}\n- Status: ${todo.status}\n\n# Tasks / Checklist\n\n- `;
  const mainHTML = mdToPreviewHTML(markdown);

  const note: PlannerNoteItem = {
    id: noteId,
    path: notePath,
    title: noteTitle,
    date: formatLocalDateValue(new Date()),
    group_tags: ['Todos'], // Default group tags
    major_topic_tags: [],
    topic_tags: [],
    extra_tags: [],
    mainHTML
  };
  const fullHTML = buildNewNoteHTML(note);

  try {
    if (StorageAPI?._noteCache) StorageAPI._noteCache.set(notePath, fullHTML);
    if (plWin().AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
      await StorageAPI._persistNoteTier1(noteId, notePath, fullHTML, note);
    }
    upsertManifest(note);

    // Link todo to note
    todo.noteId = noteId;

    // Link event to note too if the planner event was selected and matches
    let linkedPlannerEvent = false;
    if (selectedPlannerEventId) {
      const event = plannerEvents.find(e => e.id === selectedPlannerEventId);
      if (event && event.todoId === todoId) {
        event.noteId = noteId;
        event.linkedNoteIds = normalizePlannerLinkedNoteIds([noteId], noteId);
        if (event.type === 'call' || event.type === 'sync') {
          plannerEvents.forEach(pe => {
            if (pe.type === 'prep' && pe.prepForEventId === event.id) {
              pe.noteId = noteId;
              pe.linkedNoteIds = normalizePlannerLinkedNoteIds([noteId], noteId);
            }
          });
        }
        linkedPlannerEvent = true;
      }
    }

    toast(t('planner.noteCreatedLinkedTodo'));
    renderFilterChips();
    renderPlannerInspector();
    renderPlanner();

    Promise.all([
      StorageAPI.writeNoteContent(notePath, fullHTML),
      saveTodosManifest(),
      linkedPlannerEvent ? savePlanner() : Promise.resolve(),
      saveManifest({ force: true }),
      rebuildIndexHTML()
    ]).then(() => {
      if (typeof broadcastSync === 'function') {
        broadcastSync({ type: 'NOTE_SAVED', noteId, path: notePath, modified: new Date().toISOString(), isInitialCreate: true });
      }
    }).catch((e: unknown) => {
      console.error('Failed to persist note for todo:', e);
      const msg = e instanceof Error ? e.message : String(e);
      toast(t('planner.createNoteFailed', { message: msg }) || ('Failed to create note: ' + msg), true);
    });
  } catch (e: unknown) {
    console.error('Failed to create note for todo:', e);
    const msg = e instanceof Error ? e.message : String(e);
    toast(t('planner.createNoteFailed', { message: msg }) || ('Failed to create note: ' + msg), true);
  }
}

async function associateNoteWithPlannerTodo(todoId: string, noteId: string): Promise<void> {
  if (!noteId) {
    toast(t('planner.selectNoteToAssociate'), true);
    return;
  }
  const todo = getTodoById(todoId);
  if (!todo) return;

  todo.noteId = noteId;

  try {
    await saveTodosManifest();

    // Link event to note too if the planner event was selected and matches
    if (selectedPlannerEventId) {
      const event = plannerEvents.find(e => e.id === selectedPlannerEventId);
      if (event && event.todoId === todoId) {
        event.noteId = noteId;
        event.linkedNoteIds = normalizePlannerLinkedNoteIds([noteId], noteId);
        if (event.type === 'call' || event.type === 'sync') {
          plannerEvents.forEach(pe => {
            if (pe.type === 'prep' && pe.prepForEventId === event.id) {
              pe.noteId = noteId;
              pe.linkedNoteIds = normalizePlannerLinkedNoteIds([noteId], noteId);
            }
          });
        }
        await savePlanner();
      }
    }

    toast(t('planner.noteLinkedTodo'));
    renderPlannerInspector();
    renderPlanner();
  } catch (e: unknown) {
    console.error('Failed to associate note with todo:', e);
    toast(t('planner.linkNoteFailed', { message: e instanceof Error ? e.message : String(e) }), true);
  }
}


// Find all planner events linked to a note by noteId
function getPlannerEventsForNote(noteId: string): PlannerEventItem[] {
  if (!noteId || !plannerEvents) return [];
  const events = plannerEvents.filter(e => {
    if (!e) return false;
    if (e.noteId === noteId) return true;
    return getPlannerEventLinkedNoteIds(e).includes(noteId);
  });
  if (events.length === 0) return [];

  const note = getNoteById(noteId);
  const noteDate = note?.date || '';
  const byRecurrence = new Map<string, PlannerEventItem[]>();
  const selected: PlannerEventItem[] = [];

  const toDateObj = (dateStr?: string): Date | null => {
    const d = parseLocalDateValue(dateStr || '');
    return !d || Number.isNaN(d.getTime()) ? null : d;
  };

  const getWeekStartKey = (dateStr?: string): string => {
    const d = toDateObj(dateStr);
    if (!d) return '';
    const day = d.getDay();
    const diff = day === 0 ? -6 : (1 - day);
    d.setDate(d.getDate() + diff);
    return formatLocalDateValue(d);
  };

  const pickPrimaryRecurringEvent = (groupEvents: PlannerEventItem[]): PlannerEventItem | null => {
    const mains = (groupEvents || [])
      .filter(e => e && e.type !== 'prep')
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.startTime || '').localeCompare(b.startTime || ''));
    if (mains.length === 0) {
      return (groupEvents || [])[0] || null;
    }

    if (!noteDate) return mains[0];

    const sameDay = mains.find(e => e.date === noteDate);
    if (sameDay) return sameDay;

    const noteWeekKey = getWeekStartKey(noteDate);
    if (noteWeekKey) {
      const sameWeek = mains.find(e => getWeekStartKey(e.date) === noteWeekKey);
      if (sameWeek) return sameWeek;
    }

    const noteDateObj = toDateObj(noteDate);
    if (!noteDateObj) return mains[0];

    const nearest = mains.slice().sort((a, b) => {
      const aObj = toDateObj(a.date);
      const bObj = toDateObj(b.date);
      const aDiff = aObj ? Math.abs(aObj.getTime() - noteDateObj.getTime()) : Number.POSITIVE_INFINITY;
      const bDiff = bObj ? Math.abs(bObj.getTime() - noteDateObj.getTime()) : Number.POSITIVE_INFINITY;
      if (aDiff !== bDiff) return aDiff - bDiff;
      return (a.startTime || '').localeCompare(b.startTime || '');
    })[0];

    return nearest || mains[0];
  };

  events.forEach(ev => {
    if (!ev) return;
    if (!ev.recurrenceId) {
      selected.push(ev);
      return;
    }
    if (!byRecurrence.has(ev.recurrenceId)) byRecurrence.set(ev.recurrenceId, []);
    byRecurrence.get(ev.recurrenceId)!.push(ev);
  });

  byRecurrence.forEach(group => {
    const primary = pickPrimaryRecurringEvent(group);
    if (!primary) return;
    selected.push(primary);

    const prepEvents = group.filter(e => e && e.type === 'prep' && e.prepForEventId === primary.id);
    selected.push(...prepEvents);
  });

  const deduped: PlannerEventItem[] = [];
  const seen = new Set<string>();
  selected.forEach(ev => {
    if (!ev || seen.has(ev.id)) return;
    seen.add(ev.id);
    deduped.push(ev);
  });

  // Filter out prep events whose parent event is also linked to the same note
  const eventIds = new Set(deduped.map(e => e.id));
  return deduped.filter(e => {
    if (e.type === 'prep' && e.prepForEventId && eventIds.has(e.prepForEventId)) {
      return false;
    }
    return true;
  });
}

function _plannerInspectorAssocRowHtml({ title, subtitle = '', onClick = '', onDblClick = '', onRemove = '', removeTitle = '', dummy = false, selected = false, rowTitle = '' }: {
  title: string;
  subtitle?: string;
  onClick?: string;
  onDblClick?: string;
  onRemove?: string;
  removeTitle?: string;
  dummy?: boolean;
  selected?: boolean;
  rowTitle?: string;
}): string {
  const classes = ['planner-assoc-row'];
  if (dummy) classes.push('dummy');
  if (selected) classes.push('selected');
  const subtitleHtml = subtitle ? `<div class="planner-assoc-row-subtitle">${escH(subtitle)}</div>` : '';
  const removeHtml = onRemove ? `<button type="button" class="planner-assoc-row-remove" title="${escA(removeTitle || (t('editor.cancel') || 'Remove'))}" onclick="event.stopPropagation(); ${onRemove}">×</button>` : '';
  const clickAttr = onClick ? `onclick="${onClick}"` : '';
  const dblClickAction = onDblClick || onClick;
  const dblClickAttr = dblClickAction ? `ondblclick="event.stopPropagation(); ${dblClickAction}"` : '';
  const titleAttr = rowTitle ? `title="${escA(rowTitle)}"` : '';
  return `
    <div class="${classes.join(' ')}" ${clickAttr} ${dblClickAttr} ${titleAttr}>
      <div class="planner-assoc-row-main">
        <div class="planner-assoc-row-title">${escH(title)}</div>
        ${subtitleHtml}
      </div>
      ${removeHtml}
    </div>
  `;
}

function _plannerNoteSubtitle(note: PlannerNoteItem | null | undefined, currentEvent: PlannerEventItem | null = null): string {
  const parts: string[] = [];
  if (note?.date) parts.push(note.date);
  const linkedEvents = getPlannerEventsForNote(note?.id || '');
  const eventLabel = linkedEvents.find(ev => !currentEvent || ev.id !== currentEvent.id) || linkedEvents[0];
  if (eventLabel) {
    parts.push(`${t('planner.blockLabel') || 'Bloc'}: ${eventLabel.title || eventLabel.id || ''}`.trim());
  }
  return parts.filter(Boolean).join(' · ');
}

function _plannerTodoSubtitle(todo: PlannerTodoItem | null | undefined): string {
  const parts: string[] = [];
  if (todo?.priority) parts.push(todo.priority);
  if (todo?.status) parts.push(todo.status);
  return parts.filter(Boolean).join(' · ');
}

async function removePlannerInspectorNoteAssociation(eventId: string, noteId: string): Promise<void> {
  const event = plannerEvents.find(e => e.id === eventId);
  const targetNoteId = String(noteId || '').trim();
  if (!event || !targetNoteId) return;

  if (String(event.noteId || '').trim() === targetNoteId) {
    event.noteId = '';
  }
  event.linkedNoteIds = normalizePlannerLinkedNoteIds((event.linkedNoteIds || []).filter(id => String(id || '').trim() !== targetNoteId), event.noteId || '');

  if (event.type === 'call' || event.type === 'sync') {
    (plannerEvents || []).forEach(pe => {
      if (pe.type === 'prep' && pe.prepForEventId === event.id) {
        pe.linkedNoteIds = normalizePlannerLinkedNoteIds((pe.linkedNoteIds || []).filter(id => String(id || '').trim() !== targetNoteId), pe.noteId || '');
      }
    });
  }

  await savePlanner();
  renderPlanner();
  renderPlannerInspector();
}

async function removePlannerInspectorTodoAssociation(eventId: string, todoId: string): Promise<void> {
  const event = plannerEvents.find(e => e.id === eventId);
  const targetTodoId = String(todoId || '').trim();
  if (!event || !targetTodoId) return;

  if (String(event.todoId || '').trim() === targetTodoId) {
    event.todoId = '';
  }
  event.linkedTodoIds = normalizePlannerLinkedTodoIds((event.linkedTodoIds || []).filter(id => String(id || '').trim() !== targetTodoId), event.todoId || '');

  await savePlanner();
  renderPlanner();
  renderPlannerInspector();
}

async function removePlannerInspectorPrepAssociation(eventId: string, prepId: string): Promise<void> {
  const event = plannerEvents.find(e => e.id === eventId);
  const targetPrepId = String(prepId || '').trim();
  if (!event || !targetPrepId) return;
  const prep = plannerEvents.find(e => e.id === targetPrepId && e.type === 'prep' && e.prepForEventId === event.id);
  if (!prep) return;
  await deletePlannerEvent(targetPrepId);
  renderPlannerInspector();
}

function _plannerInspectorEventSortDate(a: { date?: string; startTime?: string; title?: string } | null | undefined, b: { date?: string; startTime?: string; title?: string } | null | undefined): number {
  const aDate = String(a?.date || '').trim();
  const bDate = String(b?.date || '').trim();
  const dateCmp = bDate.localeCompare(aDate);
  if (dateCmp !== 0) return dateCmp;
  const aTime = String(a?.startTime || '').trim();
  const bTime = String(b?.startTime || '').trim();
  const timeCmp = aTime.localeCompare(bTime);
  if (timeCmp !== 0) return timeCmp;
  return String(a?.title || '').localeCompare(String(b?.title || ''));
}

function _plannerInspectorTodoSort(a: PlannerTodoItem | null | undefined, b: PlannerTodoItem | null | undefined): number {
  const priorityOrder: Record<string, number> = { High: 0, WIP: 1, Medium: 2, Low: 3 };
  const aPrio = priorityOrder[String(a?.priority || 'Medium')] ?? 9;
  const bPrio = priorityOrder[String(b?.priority || 'Medium')] ?? 9;
  if (aPrio !== bPrio) return aPrio - bPrio;
  return String(a?.title || a?.id || '').localeCompare(String(b?.title || b?.id || ''));
}

// ── Context Menus and Right-Clicks ──

function closePlannerContextMenu(): void {
  if (typeof window !== 'undefined' && _plannerContextMenuBridge?.close) {
    _plannerContextMenuBridge.close();
  }
}

type PlannerMenuPointerLike = {
  clientX?: number;
  clientY?: number;
  pageX?: number;
  pageY?: number;
};

function _getPlannerContextMenuAnchor(e: PlannerMenuPointerLike | null | undefined): { anchorX: number; anchorY: number } {
  const anchorX = typeof e?.clientX === 'number'
    ? e.clientX
    : (typeof e?.pageX === 'number' ? e.pageX - window.scrollX : 8);
  const anchorY = typeof e?.clientY === 'number'
    ? e.clientY
    : (typeof e?.pageY === 'number' ? e.pageY - window.scrollY : 8);
  return { anchorX, anchorY };
}

function _getPlannerCtxLabel(key: string, fallback: string): string {
  const raw = (key ? (t(key) || fallback) : fallback) || '';
  return raw.toString().replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, '').trim() || fallback;
}

function _placePlannerContextMenu(menu: HTMLElement, e: PlannerMenuPointerLike | null | undefined): void {
  const viewport = window.visualViewport;
  const viewportLeft = viewport?.offsetLeft || 0;
  const viewportTop = viewport?.offsetTop || 0;
  const viewportWidth = Math.max(0, viewport?.width || window.innerWidth || document.documentElement.clientWidth || 0);
  const viewportHeight = Math.max(0, viewport?.height || window.innerHeight || document.documentElement.clientHeight || 0);
  const margin = 8;
  const { anchorX, anchorY } = _getPlannerContextMenuAnchor(e);

  menu.style.position = 'fixed';
  menu.style.left = '0px';
  menu.style.top = '0px';
  menu.style.visibility = 'hidden';
  menu.style.maxWidth = `calc(100vw - ${margin * 2}px)`;
  menu.style.maxHeight = `calc(100vh - ${margin * 2}px)`;
  menu.style.overflowY = 'auto';
  document.body.appendChild(menu);

  const rect = menu.getBoundingClientRect();
  const availableRight = viewportLeft + viewportWidth - margin;
  const availableBottom = viewportTop + viewportHeight - margin;

  let left = anchorX + viewportLeft;
  let top = anchorY + viewportTop;

  if (left + rect.width > availableRight) {
    left = Math.max(viewportLeft + margin, availableRight - rect.width);
  }
  if (top + rect.height > availableBottom) {
    top = Math.max(viewportTop + margin, anchorY + viewportTop - rect.height);
  }

  left = Math.min(Math.max(left, viewportLeft + margin), Math.max(viewportLeft + margin, availableRight - rect.width));
  top = Math.min(Math.max(top, viewportTop + margin), Math.max(viewportTop + margin, availableBottom - rect.height));

  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
  menu.style.visibility = 'visible';
  menu.style.transformOrigin = top > anchorY + viewportTop ? 'bottom left' : 'top left';
}

// Right click on a planned event card
function showPlannerEventContextMenu(e: MouseEvent, eventId: string): boolean {
  e.preventDefault();
  e.stopPropagation();
  const event = plannerEvents.find(evt => evt.id === eventId);
  if (!event) return false;

  closePlannerContextMenu();

  // Auto-heal recurrence linkage before rendering either React or fallback menu
  let seriesRecId = event?.recurrenceId;
  if (!seriesRecId && event?.recurrenceRule) {
    event.recurrenceId = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    seriesRecId = event.recurrenceId;
    if (typeof savePlanner === 'function') savePlanner();
  }
  if (!seriesRecId) {
    const candidateParent = (plannerEvents || []).find(p => p && p.id !== event.id && p.recurrenceRule && (
      (p.type === event.type && p.title === event.title && typeof shouldEventOccurOnDate === 'function' && shouldEventOccurOnDate(p, event.date)) ||
      (event.type === 'prep' && event.prepForEventId === p.id) ||
      (p.recurrenceId && event.type === 'prep' && (plannerEvents || []).some(occ => occ.recurrenceId === p.recurrenceId && occ.id === event.prepForEventId))
    ));
    if (candidateParent) {
      if (!candidateParent.recurrenceId) {
        candidateParent.recurrenceId = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      }
      event.recurrenceId = candidateParent.recurrenceId;
      seriesRecId = event.recurrenceId;
      if (typeof savePlanner === 'function') savePlanner();
    }
  }

  const ctxBridge = typeof window !== 'undefined' ? _plannerContextMenuBridge : null;
  if (ctxBridge && typeof ctxBridge.open === 'function') {
    const { anchorX, anchorY } = _getPlannerContextMenuAnchor(e);
    const items: PlannerContextMenuItem[] = [];

    const videoUrl = detectVideoCallUrl(event);
    if (videoUrl) {
      items.push({
        kind: 'action',
        id: 'video-call',
        label: t('planner.joinVideoCall') || 'Join Video Call',
        tooltip: t('planner.openVideoConferenceTooltip') || 'Open video conference link in a new window',
        icon: 'video',
        variant: 'video',
        onSelect: () => {
          window.open(videoUrl, '_blank');
        }
      });
    }

    if (plannerEventSupportsNoteAction(event)) {
      const noteActionLabel = getPlannerEventNoteActionLabel(event);
      const effectiveNoteId = getPlannerEventEffectiveNoteId(event);
      items.push({
        kind: 'action',
        id: 'note-action',
        label: noteActionLabel,
        tooltip: t('planner.openNoteActionTooltip') || 'Open or create the linked note for this block',
        icon: effectiveNoteId ? 'note' : 'sparkle',
        onSelect: () => openNoteForEvent(event)
      });
    }

    if (event.type === 'todo' && event.todoId) {
      const linkedTodoId = event.todoId;
      items.push({
        kind: 'action',
        id: 'open-todo',
        label: _getPlannerCtxLabel('planner.openTodo', 'Open Todo'),
        tooltip: t('planner.openTodoTooltip') || 'Open the linked todo details overlay',
        icon: 'todo',
        onSelect: () => openTodoOverlay(linkedTodoId)
      });
    }

    items.push({
      kind: 'duration-row',
      id: 'duration-row',
      title: t('planner.setDuration') || 'Set Duration',
      durations: [15, 30, 45, 60, 120],
      tooltipTemplate: t('planner.setDurationMinutesTooltip') || 'Set block duration to {minutes} minutes',
      onSelectDuration: (mins: number) => {
        setPlannerEventDuration(eventId, mins);
      }
    });

    if (event.type === 'call' || event.type === 'sync') {
      const startMins = timeToMinutes(event.startTime);
      const prepStart = minutesToTime(Math.max(0, startMins - 30));
      const hasPrepBefore = plannerEvents.some(ev => ev.type === 'prep' && ev.prepForEventId === event.id && timeToMinutes(ev.startTime) < timeToMinutes(event.startTime));
      if (!hasPrepBefore) {
        const prepBeforeLabel = (t('planner.planPrepRange') || 'Plan Prep ({start} - {end})')
          .replace('{start}', prepStart)
          .replace('{end}', event.startTime || '');
        items.push({
          kind: 'action',
          id: 'prep-before',
          label: prepBeforeLabel,
          tooltip: t('planner.schedulePrepBeforeTooltip') || 'Schedule a 30-minute preparation session right before the call',
          icon: 'clock',
          onSelect: () => schedulePrepBeforeCall(eventId)
        });
      }
      const hasPrepAfter = plannerEvents.some(ev => ev.type === 'prep' && ev.prepForEventId === event.id && timeToMinutes(ev.startTime) >= timeToMinutes(event.endTime));
      if (!hasPrepAfter) {
        items.push({
          kind: 'action',
          id: 'prep-after',
          label: _getPlannerCtxLabel('planner.schedulePrepAfter', 'Plan Prep After'),
          tooltip: t('planner.schedulePrepAfterTooltip') || 'Schedule a 30-minute preparation session right after the call',
          icon: 'clock',
          onSelect: () => schedulePrepAfterCall(eventId)
        });
      }
      if (hasPrepBefore || hasPrepAfter) {
        items.push({
          kind: 'action',
          id: 'remove-prep',
          label: _getPlannerCtxLabel('planner.removePreparationSession', 'Remove Prep Session'),
          tooltip: t('planner.removePrepTooltip') || 'Remove the linked prep session',
          icon: 'trash',
          variant: 'danger',
          onSelect: () => deleteLinkedPrepSession(eventId)
        });
      }
    }

    if (event.type !== 'ooo') {
      items.push({
        kind: 'action',
        id: 'continue-work',
        label: _getPlannerCtxLabel('planner.continueWork', 'Continue work'),
        tooltip: t('planner.continueWorkTooltip') || 'Schedule a follow-up planned block for this event',
        icon: 'plus',
        onSelect: () => openContinueWorkModal(eventId)
      });
    }

    items.push({ kind: 'separator', id: 'sep-copy' });

    items.push({
      kind: 'action',
      id: 'copy-event',
      label: _getPlannerCtxLabel('planner.copyEvent', 'Copy Event'),
      tooltip: t('planner.copyEventTooltip') || 'Copy this event to clipboard',
      icon: 'copy',
      shortcut: '⌘C',
      onSelect: () => {
        _plannerClipboard = JSON.parse(JSON.stringify(event)) as PlannerEventItem;
        toast(t('planner.eventCopied'));
      }
    });

    items.push({
      kind: 'action',
      id: 'clone-event',
      label: _getPlannerCtxLabel('planner.cloneEvent', 'Clone Event'),
      tooltip: t('planner.cloneEventTooltip') || 'Start drag-and-clone for this event',
      icon: 'repeat',
      onSelect: () => _startPlannerClone(event)
    });

    if (_plannerClipboard) {
      items.push({
        kind: 'action',
        id: 'paste-event',
        label: (t('planner.pasteEventHere') || 'Paste "{title}" here').replace('{title}', _plannerClipboard.title || 'Event'),
        tooltip: t('planner.pasteEventTooltip') || 'Paste the copied calendar block at this time slot',
        icon: 'copy',
        shortcut: '⌘V',
        onSelect: () => _pastePlannerEvent(event.date, event.endTime || '10:00')
      });
    }

    items.push({ kind: 'separator', id: 'sep-mgmt' });

    items.push({
      kind: 'action',
      id: 'modify-block',
      label: _getPlannerCtxLabel('planner.modifyBlock', 'Modify Block'),
      tooltip: t('planner.editBlockTooltip') || 'Edit only this scheduled session',
      icon: 'edit',
      shortcut: '↵',
      onSelect: () => editPlannerEvent(eventId)
    });

    if (seriesRecId) {
      const targetRecId = seriesRecId;
      items.push({
        kind: 'action',
        id: 'edit-series',
        label: _getPlannerCtxLabel('planner.editSeries', 'Edit Series...'),
        tooltip: t('planner.editSeriesTooltip') || 'Edit this recurring series across sessions',
        icon: 'repeat',
        onSelect: () => openPlannerSeriesModal(targetRecId, eventId)
      });
    } else if (event.type !== 'ooo') {
      items.push({
        kind: 'action',
        id: 'repeat-event',
        label: _getPlannerCtxLabel('planner.repeatEvent', 'Repeat Event...'),
        tooltip: t('planner.recurrenceTooltip') || 'Toggle the repeat settings for this calendar event',
        icon: 'repeat',
        onSelect: () => {
          openPlanEventModal(event);
          setTimeout(() => {
            openPlannerRecurrenceOverlay();
          }, 50);
        }
      });
    }

    items.push({
      kind: 'action',
      id: 'delete-block',
      label: _getPlannerCtxLabel('planner.deleteBlock', 'Delete Block'),
      tooltip: t('planner.deleteEventTooltip') || 'Permanently delete this planned event block',
      icon: 'trash',
      variant: 'danger',
      shortcut: '⌫',
      onSelect: () => {
        pushPlannerUndoState('Delete event');
        deletePlannerEvent(eventId);
      }
    });

    ctxBridge.open({
      anchorX,
      anchorY,
      enableArrowNav: true,
      items
    });
  }
  return false;
}

// Right click on an empty slot in the grid
function showPlannerEmptyContextMenu(e: MouseEvent, dateStr: string, startTime: string, endTime: string): boolean {
  e.preventDefault();
  e.stopPropagation();

  closePlannerContextMenu();

  const ctxBridge = typeof window !== 'undefined' ? _plannerContextMenuBridge : null;
  if (ctxBridge && typeof ctxBridge.open === 'function') {
    const { anchorX, anchorY } = _getPlannerContextMenuAnchor(e);
    const makeEmptySlotAction = (
      id: string,
      key: string,
      fallback: string,
      tooltipKey: string,
      tooltipFallback: string,
      icon: PlannerContextMenuIcon,
      type: string,
      withRecurrence = false
    ): PlannerContextMenuItem => ({
      kind: 'action',
      id,
      label: _getPlannerCtxLabel(key, fallback),
      tooltip: t(tooltipKey) || tooltipFallback,
      icon,
      onSelect: () => {
        openPlanEventModal({
          type,
          title: '',
          date: dateStr,
          startTime,
          endTime
        });
        if (withRecurrence) {
          setTimeout(() => {
            openPlannerRecurrenceOverlay();
          }, 50);
        }
      }
    });

    const items: PlannerContextMenuItem[] = [
      makeEmptySlotAction('empty-call', 'planner.planCall', 'Plan Call', 'planner.planCallTooltip', 'Schedule a call or meeting in this time slot', 'call', 'call'),
      makeEmptySlotAction('empty-prep', 'planner.planPrep', 'Plan Prep', 'planner.planPrepTooltip', 'Schedule a preparation session in this time slot', 'edit', 'prep'),
      makeEmptySlotAction('empty-todo', 'planner.planTodo', 'Plan Todo', 'planner.planTodoTooltip', 'Schedule a task work session in this time slot', 'todo', 'todo'),
      makeEmptySlotAction('empty-work', 'planner.planWork', 'Plan Work', 'planner.planWorkTooltip', 'Schedule a focused work session in this time slot', 'work', 'work'),
      makeEmptySlotAction('empty-ooo', 'planner.markOoo', 'Mark OOO', 'planner.markOooTooltip', 'Schedule an out of office or time off block', 'ooo', 'ooo'),
      makeEmptySlotAction('empty-custom', 'planner.planCustom', 'Custom', 'planner.planCustomTooltip', 'Schedule a custom block in this time slot', 'custom', 'custom'),
      makeEmptySlotAction('empty-recurrence', 'planner.recurrence', 'Recurrence', 'planner.recurrenceTooltip', 'Toggle the repeat settings for this calendar event', 'repeat', 'call', true),
    ];

    if (_plannerClipboard) {
      items.push({ kind: 'separator', id: 'empty-sep-paste' });
      items.push({
        kind: 'action',
        id: 'empty-paste',
        label: (t('planner.pasteEventHere') || 'Paste "{title}" here').replace('{title}', _plannerClipboard.title || 'Event'),
        tooltip: t('planner.pasteEventTooltip') || 'Paste the copied calendar block at this time slot',
        icon: 'copy',
        onSelect: () => _pastePlannerEvent(dateStr, startTime)
      });
    }

    items.push({ kind: 'separator', id: 'empty-sep-cancel' });
    items.push({
      kind: 'action',
      id: 'empty-cancel',
      label: t('editor.cancel') || 'Cancel',
      tooltip: t('editor.cancelTooltip') || 'Close menu',
      icon: 'none',
      onSelect: () => {}
    });

    ctxBridge.open({
      anchorX,
      anchorY,
      enableArrowNav: false,
      items
    });
  }
  return false;
}

// ── Paste a copied event at given date/startTime ──
async function _pastePlannerEvent(dateStr: string, startTime: string): Promise<void> {
  if (!_plannerClipboard) return;
  const src = _plannerClipboard;
  const srcDuration = timeToMinutes(src.endTime) - timeToMinutes(src.startTime);
  const startMin = timeToMinutes(startTime);
  const endMin = startMin + Math.max(15, srcDuration);
  const endTime = minutesToTime(endMin);

  const newEvent: PlannerEventItem = {
    ...(JSON.parse(JSON.stringify(src)) as PlannerEventItem),
    id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    date: dateStr,
    startTime,
    endTime,
    noteId: ''
  };
  detachPlannerEventCopy(newEvent);

  // For todo events, attach an additional scheduled time reference on the todo
  if (newEvent.type === 'todo' && newEvent.todoId) {
    // Keep the todoId link — the todo is now scheduled at a second time slot
    // (both original and paste will reference the same todo)
  }

  plannerEvents = [...plannerEvents, newEvent];
  savePlanner();
  renderPlanner();
  toast(t('planner.eventPasted'));
}

// ── Clone: attach ghost to mouse, place on left-click ──
function _startPlannerClone(sourceEvent: PlannerEventItem): void {
  if (_plannerCloneState) _cancelPlannerClone();

  const durationMins = timeToMinutes(sourceEvent.endTime) - timeToMinutes(sourceEvent.startTime);
  const heightPx = durationMins * (80 / 60);

  const isGhostShort = durationMins <= 15;
  // Build ghost element
  const ghost = document.createElement('div');
  ghost.className = `planner-event-card event-${sourceEvent.type} planner-clone-ghost${isGhostShort ? ' short-event' : ''}`;
  ghost.style.cssText = `
    position: fixed;
    width: 140px;
    height: ${heightPx}px;
    opacity: 0.85;
    pointer-events: none;
    z-index: 9999;
    border: 2px dashed currentColor;
    transform: rotate(-2deg);
    transition: none;
  `;
  ghost.innerHTML = `
    <div class="planner-event-main-col">
      <div class="planner-event-title">${escH(sourceEvent.title || '')}</div>
    </div>
    <div class="planner-event-time-col">
      <span class="planner-event-time-start">${escH(sourceEvent.startTime || '')}</span>
      <span class="planner-event-time-end">${escH(sourceEvent.endTime || '')}</span>
    </div>
  `;
  document.body.appendChild(ghost);

  _plannerCloneState = { sourceEvent, ghostEl: ghost, durationMins };

  document.addEventListener('mousemove', _plannerCloneMouseMove);
  document.addEventListener('keydown', _plannerCloneKeyDown);
  document.body.classList.add('planner-cloning');

  // Delay attaching the click listener by two frames so the current context-menu
  // click event doesn't immediately fire the clone placement handler.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (_plannerCloneState) {
      document.addEventListener('click', _plannerCloneMouseClick);
    }
  }));

  toast(t('planner.cloneHint'), false);
}

function _plannerCloneMouseMove(e: MouseEvent): void {
  if (!_plannerCloneState) return;
  const g = _plannerCloneState.ghostEl;
  g.style.left = (e.clientX + 8) + 'px';
  g.style.top = (e.clientY - 20) + 'px';
}

async function _plannerCloneMouseClick(e: MouseEvent): Promise<void> {
  if (!_plannerCloneState) return;

  // Find if we clicked inside a day column
  const target = e.target as HTMLElement | null;
  const col = target?.closest<HTMLElement>('.planner-day-col') || null;
  if (!col) {
    // Clicking outside the grid cancels
    _cancelPlannerClone();
    return;
  }

  e.preventDefault();
  e.stopPropagation();

  const { sourceEvent, durationMins, offsetY = 0 } = _plannerCloneState;
  _cancelPlannerClone();

  const dateStr = col.dataset.date || '';
  const rect = col.getBoundingClientRect();
  const y = e.clientY - rect.top;
  const pxPerMin = 80 / 60;
  const rawMin = (y - offsetY) / pxPerMin;
  const snapped = Math.round(rawMin / 15) * 15; // 15-min snap
  const startMin = Math.max(0, Math.min(1440 - durationMins, snapped));
  const startTime = minutesToTime(startMin);
  const endTime = minutesToTime(startMin + durationMins);

  const newEvent: PlannerEventItem = {
    ...(JSON.parse(JSON.stringify(sourceEvent)) as PlannerEventItem),
    id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    date: dateStr,
    startTime,
    endTime,
    noteId: ''
  };
  delete newEvent.recurrenceRule;
  delete newEvent.recurrenceId;
  delete newEvent.recurrenceExceptions;

  plannerEvents = [...plannerEvents, newEvent];
  savePlanner();
  renderPlanner();
  toast(t('planner.eventCloned'));
}

function _plannerCloneKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape') _cancelPlannerClone();
}

function _cancelPlannerClone(): void {
  if (!_plannerCloneState) return;
  _plannerCloneState.ghostEl?.remove();
  _plannerCloneState = null;
  document.body.classList.remove('planner-cloning');
  document.removeEventListener('mousemove', _plannerCloneMouseMove);
  document.removeEventListener('click', _plannerCloneMouseClick);
  document.removeEventListener('keydown', _plannerCloneKeyDown);
}

// ── HTML5 Drag and Drop Handlers ──

function handlePlannerTodoDragStart(event: DragEvent, todoId: string, todoTitle: string): void {
  const cleanTitle = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(todoTitle) : todoTitle;
  const duration = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
  plWin()._draggedEventState = {
    type: 'todo-item',
    todoId: todoId,
    todoTitle: cleanTitle,
    duration: duration,
    offsetY: 0
  };

  event.dataTransfer?.setData('text/plain', JSON.stringify({
    type: 'todo-item',
    todoId: todoId,
    todoTitle: cleanTitle
  }));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copyMove';
}

function handlePlannerEventDragStart(event: DragEvent, eventId: string): void {
  // Record where inside the card the user grabbed so the drop position is accurate
  const target = event.target as HTMLElement | null;
  const card = target?.closest<HTMLElement>('.planner-event-card') || target;
  const cardRect = card?.getBoundingClientRect();
  const offsetY = cardRect ? (event.clientY - cardRect.top) : 0; // px from top of card

  const evt = plannerEvents.find(e => e.id === eventId);
  const start = evt ? timeToMinutes(evt.startTime) : NaN;
  const end = evt ? timeToMinutes(evt.endTime) : NaN;
  const duration = (!isNaN(start) && !isNaN(end) && end > start) ? (end - start) : (parseInt(String(evt?.duration || ''), 10) || 30);

  plWin()._draggedEventState = {
    type: 'event-item',
    eventId: eventId,
    offsetY: offsetY,
    duration: duration
  };

  event.dataTransfer?.setData('text/plain', JSON.stringify({
    type: 'event-item',
    eventId: eventId,
    offsetY: offsetY
  }));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function handlePlannerDayColDragOver(event: DragEvent, dateStr: string | null = null): void {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  const draggedState = plWin()._draggedEventState;
  if (!draggedState) return;

  // Show a visual preview of where the dragged item would land, but do
  // not create an event on every dragover (that caused many duplicates).
  const col = event.currentTarget as HTMLElement;
  const rect = col.getBoundingClientRect();
  const y = event.clientY - rect.top;

  const pxPerMin = 80 / 60;
  const grabOffsetY = draggedState.offsetY || 0;
  const rawMin = (y - grabOffsetY) / pxPerMin;
  const snapped = Math.round(rawMin / 15) * 15; // 15-min snap
  const duration = draggedState.duration || (typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30);
  const startMin = Math.max(0, Math.min(1440 - duration, snapped));

  const topPx = startMin * pxPerMin;
  const heightPx = Math.max(1, duration * pxPerMin);
  const colDate = dateStr || col.getAttribute?.('data-date') || '';
  if (colDate) {
    _plannerBridge?.setDropPreview?.({ dateStr: colDate, topPx, heightPx });
  }
}

/** Moves a prep block by as many days as its meeting, so one planned for the day before stays before it. */
function shiftPlannerPrepDate(prepDate: string, fromDate: string, toDate: string): string {
  const from = parseLocalDateValue(fromDate);
  const to = parseLocalDateValue(toDate);
  const prep = parseLocalDateValue(prepDate);
  if (!from || !to || !prep) return toDate;
  prep.setDate(prep.getDate() + Math.round((to.getTime() - from.getTime()) / 86400000));
  return formatLocalDateValue(prep);
}

async function handlePlannerDayColDrop(e: DragEvent, dateStr: string): Promise<void> {
  // Guard: avoid processing duplicate drop events for same drag operation
  const lastDrop = plWin()._lastPlannerDropTs;
  if (lastDrop && (Date.now() - lastDrop) < 300) return;
  plWin()._lastPlannerDropTs = Date.now();
  e.preventDefault();
  try {
    const dataStr = e.dataTransfer?.getData('text/plain');
    if (!dataStr) return;
    const dragData = JSON.parse(dataStr) as { type?: string; todoId?: string; todoTitle?: string; eventId?: string; offsetY?: number };

    // Calculate start time based on drop position relative to the day column
    const dayCol = e.currentTarget as HTMLElement;
    const rect = dayCol.getBoundingClientRect();
    const y = e.clientY - rect.top;

    // Snap to 15-min slots (each slot = 20px at 80px/hr)
    const pxPerMin = 80 / 60;
    // Subtract the grab-offset so the card top aligns to where the user grabbed it
    const grabOffsetY = (dragData.type === 'event-item' && dragData.offsetY) ? dragData.offsetY : 0;
    const rawMin = (y - grabOffsetY) / pxPerMin;
    const snapped = Math.round(rawMin / 15) * 15; // 15-min snap
    const duration = plWin()._draggedEventState?.duration || 30;
    const startMin = Math.max(0, Math.min(1440 - duration, snapped));
    const startTimeStr = minutesToTime(startMin);

    if (dragData.type === 'todo-item') {
      // Create a todo event at this time
      const dur = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
      const endMin = startMin + dur;
      const endTimeStr = minutesToTime(endMin);
      const matchingTodo = (Array.isArray(todosManifest) ? todosManifest : []).find(t => String(t.id) === String(dragData.todoId));
      const rawTitle = dragData.todoTitle || matchingTodo?.title || 'Todo';
      const cleanTitle = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(rawTitle) : rawTitle;

      const todoNoteId = matchingTodo?.noteId || '';
      const todoLinkedNoteIds = matchingTodo?.noteId
        ? [matchingTodo.noteId]
        : (Array.isArray(matchingTodo?.linkedNoteIds) ? [...matchingTodo.linkedNoteIds] : []);
      const todoCollabIds = Array.isArray(matchingTodo?.collaboratorIds) ? [...matchingTodo.collaboratorIds] : [];
      const todoCollabs = Array.isArray(matchingTodo?.collaborators) ? [...matchingTodo.collaborators] : [];
      const todoGroupTags = Array.isArray(matchingTodo?.group_tags) ? [...matchingTodo.group_tags] : [];
      const todoMajorTags = matchingTodo?.major_topic
        ? [matchingTodo.major_topic]
        : (Array.isArray(matchingTodo?.major_topic_tags) ? [...matchingTodo.major_topic_tags] : []);
      const todoTopicTags = Array.isArray(matchingTodo?.topic_tags) ? [...matchingTodo.topic_tags] : [];
      const todoTags = Array.isArray(matchingTodo?.tags) ? [...(matchingTodo.tags as string[])] : [];
      const todoContext = matchingTodo?.description || matchingTodo?.context || (typeof matchingTodo?.details === 'string' ? matchingTodo.details : '') || '';

      const newEvent: PlannerEventItem = {
        id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        type: 'todo',
        title: cleanTitle,
        date: dateStr,
        startTime: startTimeStr,
        endTime: endTimeStr,
        todoId: dragData.todoId || '',
        noteId: todoNoteId,
        linkedNoteIds: todoLinkedNoteIds,
        collaboratorIds: todoCollabIds,
        collaborators: todoCollabs,
        group_tags: todoGroupTags,
        major_topic_tags: todoMajorTags,
        topic_tags: todoTopicTags,
        tags: [...new Set([...todoTags, ...todoGroupTags, ...todoMajorTags, ...todoTopicTags])],
        context: String(todoContext)
      };
      plannerEvents = [...plannerEvents, newEvent];
      savePlanner();
      renderPlanner();
      toast(t('planner.todoScheduled'));
      // Clear drag state to avoid duplicate drops
      plWin()._draggedEventState = null;
      return;
    } else if (dragData.type === 'event-item') {
      // Reschedule existing event
      const eventId = dragData.eventId;
      const eventIdx = plannerEvents.findIndex(evt => evt.id === eventId);
      if (eventIdx >= 0) {
        const evt = plannerEvents[eventIdx];
        const start = timeToMinutes(evt.startTime);
        const end = timeToMinutes(evt.endTime);
        const oldDuration = (!isNaN(start) && !isNaN(end) && end > start) ? (end - start) : (parseInt(String(evt.duration || ''), 10) || 30);
        const newEndMin = startMin + oldDuration;
        const newEndTimeStr = minutesToTime(newEndMin);

        // Save previous date and start time for shifting preps
        const prevDate = evt.date;
        const prevStartMin = timeToMinutes(evt.startTime);

        pushPlannerUndoState('Reschedule event');

        evt.date = dateStr;
        evt.startTime = startTimeStr;
        evt.endTime = newEndTimeStr;

        if (prevDate !== dateStr) {
          recordPlannerSeriesMoveException(evt, prevDate, dateStr);
        }

        // Shift prep block linked by prepForEventId
        const prepEvents = (plannerEvents || []).filter(pe => pe && pe.prepForEventId === evt.id);
        prepEvents.forEach(pe => {
          const callDiffMin = startMin - prevStartMin;
          const peStartMin = timeToMinutes(pe.startTime) + callDiffMin;
          const peEndMin = timeToMinutes(pe.endTime) + callDiffMin;
          const prevPrepDate = pe.date;
          pe.date = shiftPlannerPrepDate(pe.date, prevDate, dateStr);
          pe.startTime = minutesToTime(peStartMin);
          pe.endTime = minutesToTime(peEndMin);
          if (prevPrepDate !== pe.date) {
            recordPlannerSeriesMoveException(pe, prevPrepDate, pe.date);
          }
        });

        savePlanner();
        renderPlanner();
        toast(t('planner.eventRescheduled'));
        // Clear drag state to avoid duplicate drops
        plWin()._draggedEventState = null;
      }
    }
  } catch (err) {
    console.error('Error handling planner drop:', err);
  } finally {
    _plannerBridge?.setDropPreview?.(null);
  }
}

// Helper to convert minutes back to HH:MM format
function minutesToTime(mins: number): string {
  const clamped = Math.max(0, Math.min(1439, mins));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ── Day Capacity Score ──
// Returns { plannedMins, availableMins } for a given date string.
// availableMins = workday minutes (workStartTime to workEndTime).
// plannedMins   = total event minutes that fall within that window.
function _getDayCapacity(dateStr: string): { plannedMins: number; availableMins: number } {
  const workStartMin = timeToMinutes((typeof workStartTime !== 'undefined' && workStartTime) ? workStartTime : '09:00');
  const workEndMin = timeToMinutes((typeof workEndTime !== 'undefined' && workEndTime) ? workEndTime : '18:30');
  const availableMins = Math.max(0, workEndMin - workStartMin);

  const eventsList = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const dayEvents = eventsList.filter(ev => ev && ev.date === dateStr);
  let plannedMins = 0;
  dayEvents.forEach(ev => {
    const s = Math.max(workStartMin, timeToMinutes(ev.startTime));
    const e = Math.min(workEndMin, timeToMinutes(ev.endTime));
    if (e > s) plannedMins += (e - s);
  });

  return { plannedMins, availableMins };
}

function _renderPlannerSvgIcon(name: string, size = 16, className = ''): string {
  const s = size;
  if (name === 'repeat') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`;
  }
  if (name === 'calendar') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
  }
  if (name === 'clock') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
  }
  if (name === 'timer') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><line x1="10" y1="2" x2="14" y2="2"/><line x1="12" y1="14" x2="15" y2="11"/><circle cx="12" cy="14" r="8"/></svg>`;
  }
  if (name === 'settings') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
  }
  if (name === 'tag' || name === 'tags') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>`;
  }
  if (name === 'users') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
  }
  if (name === 'globe') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`;
  }
  if (name === 'check') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polyline points="20 6 9 17 4 12"/></svg>`;
  }
  if (name === 'alertTriangle') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
  }
  if (name === 'fileText') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>`;
  }
  if (name === 'plus') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
  }
  if (name === 'save') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`;
  }
  if (name === 'trash') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`;
  }
  if (name === 'close' || name === 'x') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="${className}"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
  }
  if (name === 'pencil' || name === 'edit') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>`;
  }
  if (name === 'copy' || name === 'clipboard') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
  }
  if (name === 'phone' || name === 'call') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`;
  }
  if (name === 'coffee') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>`;
  }
  if (name === 'link') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
  }
  if (name === 'checkSquare') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`;
  }
  if (name === 'plane') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>`;
  }
  if (name === 'sliders') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`;
  }
  return '';
}
plWin()._renderPlannerSvgIcon = _renderPlannerSvgIcon;

function _getPlannerEventTypeSvg(type: string, size = 13): string {
  const s = size;
  switch (type) {
    case 'call':
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`;
    case 'sync':
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
    case 'prep':
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="m9 14 2 2 4-4"/></svg>`;
    case 'work':
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`;
    case 'todo':
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`;
    case 'personal':
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>`;
    case 'ooo':
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h11z"/><path d="M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-11"/><path d="M5.8 15.5c1.5 1.5 3.7 2.5 6.2 2.5s4.7-1 6.2-2.5"/><path d="M12 10v12"/></svg>`;
    case 'custom':
    default:
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg>`;
  }
}
plWin()._getPlannerEventTypeSvg = _getPlannerEventTypeSvg;

function _renderPlannerTypeSegmentedControl(currentType: string): string {
  const types = ['call', 'sync', 'prep', 'work', 'todo', 'personal', 'ooo', 'custom'];
  return types.map(t_val => {
    const isSel = t_val === currentType;
    const label = t('planner.' + t_val) || t_val;
    const iconSvg = _getPlannerEventTypeSvg(t_val, 13);
    return `
      <button type="button" 
        class="pe-type-segment-btn pe-segment-${t_val}${isSel ? ' active' : ''}" 
        data-type="${t_val}" 
        role="radio" 
        aria-checked="${isSel ? 'true' : 'false'}"
        title="${escA(label)}" 
        onclick="_selectPlannerSegmentType('${t_val}')">
        <span class="pe-segment-icon">${iconSvg}</span>
        <span class="pe-segment-label">${escH(label)}</span>
      </button>
    `;
  }).join('');
}
plWin()._renderPlannerTypeSegmentedControl = _renderPlannerTypeSegmentedControl;

const _PLANNER_WEEKDAY_DEFS = [
  { day: 1, key: 'setupWizard.dayMon', fullKey: 'setupWizard.dayMonFull', fallback: 'Mon', fallbackFull: 'Monday' },
  { day: 2, key: 'setupWizard.dayTue', fullKey: 'setupWizard.dayTueFull', fallback: 'Tue', fallbackFull: 'Tuesday' },
  { day: 3, key: 'setupWizard.dayWed', fullKey: 'setupWizard.dayWedFull', fallback: 'Wed', fallbackFull: 'Wednesday' },
  { day: 4, key: 'setupWizard.dayThu', fullKey: 'setupWizard.dayThuFull', fallback: 'Thu', fallbackFull: 'Thursday' },
  { day: 5, key: 'setupWizard.dayFri', fullKey: 'setupWizard.dayFriFull', fallback: 'Fri', fallbackFull: 'Friday' },
  { day: 6, key: 'setupWizard.daySat', fullKey: 'setupWizard.daySatFull', fallback: 'Sat', fallbackFull: 'Saturday' },
  { day: 0, key: 'setupWizard.daySun', fullKey: 'setupWizard.daySunFull', fallback: 'Sun', fallbackFull: 'Sunday' }
];

function _isPlannerWorkday(date: Date | null | undefined): boolean {
  if (!date) return false;
  const day = date.getDay();
  return day >= 1 && day <= 5;
}

function _getNthWeekdayOfMonth(year: number, month: number, nth: number | string, weekday: number): number | null {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const matches: number[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    if (date.getDay() === weekday) {
      matches.push(d);
    }
  }
  if (!matches.length) return null;
  if (nth === -1 || nth === 'last' || String(nth) === '-1') return matches[matches.length - 1];
  const idx = parseInt(String(nth), 10) - 1;
  return (idx >= 0 && idx < matches.length) ? matches[idx] : null;
}

function _getNthWorkdayOfMonth(year: number, month: number, nth: number | string): number | null {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const workdays: number[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dayOfWeek = new Date(year, month, d).getDay();
    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
      workdays.push(d);
    }
  }
  if (!workdays.length) return null;
  if (nth === -1 || nth === 'last' || String(nth) === '-1') return workdays[workdays.length - 1];
  const idx = parseInt(String(nth), 10) - 1;
  return (idx >= 0 && idx < workdays.length) ? workdays[idx] : null;
}

function formatPlannerRecurrenceRuleSummary(
  recRule: PlannerRecurrenceRule | PlannerSeriesRuleDraft | null | undefined,
  startDate?: string | null
): string {
  if (!recRule) return t('planner.recurrence') || 'Recurrence';
  const rule = recRule as PlannerRecurrenceRule;
  const unit = rule.unit || 'week';
  const interval = parseInt(String(rule.interval || 1), 10) || 1;
  const pDate = startDate ? parseLocalDateValue(startDate) : null;

  function getNthLabel(n: number | string): string {
    const num = parseInt(String(n), 10);
    if (num === -1 || n === 'last' || String(n) === '-1') return t('planner.nthLast') || 'Last';
    if (num === 1) return t('planner.nthFirst') || '1st';
    if (num === 2) return t('planner.nthSecond') || '2nd';
    if (num === 3) return t('planner.nthThird') || '3rd';
    if (num === 4) return t('planner.nthFourth') || '4th';
    return `${num}.`;
  }

  function getWeekdayName(d: number): string {
    const item = _PLANNER_WEEKDAY_DEFS.find(w => w.day === d);
    if (!item) return '';
    return t(item.fullKey) || item.fallbackFull;
  }

  if (unit === 'day') {
    if (rule.workdaysOnly) {
      return t('planner.everyWorkday') || 'Every workday (Mon-Fri)';
    }
    const dayLabel = t('planner.dayLabel') || 'day(s)';
    return `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${dayLabel}`;
  }

  if (unit === 'week') {
    const weekLabel = t('planner.weekLabel') || 'week(s)';
    const prefix = `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${weekLabel}`;
    const days = (Array.isArray(rule.weekdays) && rule.weekdays.length > 0)
      ? rule.weekdays
      : (pDate ? [pDate.getDay()] : []);
    if (days.length > 0) {
      const dayNames = days.map(getWeekdayName).filter(Boolean).join(', ');
      return `${prefix} ${t('planner.onTheLabel') || 'on'} ${dayNames}`;
    }
    return prefix;
  }

  if (unit === 'month') {
    const monthLabel = t('planner.monthLabel') || 'month(s)';
    const prefix = `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${monthLabel}`;
    const mType = rule.monthlyType || 'day_of_month';
    if (mType === 'nth_workday') {
      const nthText = getNthLabel(rule.monthlyNth !== undefined ? rule.monthlyNth : 1);
      const wdText = t('planner.workdayLabel') || 'work day';
      return `${prefix} ${t('planner.onTheLabel') || 'on the'} ${nthText} ${wdText}`;
    }
    if (mType === 'nth_weekday') {
      const nthText = getNthLabel(rule.monthlyNth !== undefined ? rule.monthlyNth : 1);
      const dayNum = rule.monthlyWeekday !== undefined ? parseInt(String(rule.monthlyWeekday), 10) : (pDate ? pDate.getDay() : 2);
      const dayText = getWeekdayName(dayNum);
      return `${prefix} ${t('planner.onTheLabel') || 'on the'} ${nthText} ${dayText}`;
    }
    const dayNum = rule.monthlyDay !== undefined ? rule.monthlyDay : (pDate ? pDate.getDate() : 1);
    return `${prefix} ${t('planner.onDayLabel') || 'on day'} ${dayNum}`;
  }

  if (unit === 'year') {
    const yearLabel = t('planner.yearLabel') || 'year(s)';
    return `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${yearLabel}`;
  }

  return `${t('planner.repeatLabel') || 'Every'} ${interval} ${unit}`;
}
if (typeof window !== 'undefined') {
  plWin().formatPlannerRecurrenceRuleSummary = formatPlannerRecurrenceRuleSummary;
}

function openPlannerRecurrenceOverlay(e?: Event): void {
  if (e) e.preventDefault();
  if (typeof window !== 'undefined' && _plannerDialogsBridge?.openRecurrencePopover) {
    _plannerDialogsBridge.openRecurrencePopover();
  }
}

/**
 * The event whose recurrence rule governs a series on a date (or its latest rule without a date).
 * Changing only the coming sessions leaves the expired rule on the past ones, so a series can have several.
 */
function findPlannerSeriesRuleEvent(recurrenceId: string | undefined, dateStr = '', events: PlannerEventItem[] = plannerEvents): PlannerEventItem | undefined {
  if (!recurrenceId) return undefined;
  const startOf = (e: PlannerEventItem): string => e.recurrenceRule?.startDate || e.date || '';
  const holders = (events || [])
    .filter(e => e && e.recurrenceId === recurrenceId && e.recurrenceRule)
    .sort((a, b) => startOf(a).localeCompare(startOf(b)));
  if (!dateStr) return holders[holders.length - 1];
  return holders.filter(e => startOf(e) <= dateStr).pop() || holders[0];
}

/** Hands the rule of an event that is about to be deleted to another session, with its deleted dates. */
function passOnPlannerSeriesRule(event: PlannerEventItem): void {
  if (!event.recurrenceRule) return;
  const others = (plannerEvents || [])
    .filter(e => e && e.id !== event.id && e.recurrenceId === event.recurrenceId && (e.type === 'prep') === (event.type === 'prep') && !e.recurrenceRule)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const next = others.find(e => (e.date || '') >= (event.date || '')) || others[others.length - 1];
  if (!next) return;
  const rule = JSON.parse(JSON.stringify(event.recurrenceRule)) as PlannerRecurrenceRule;
  if (!rule.startDate) rule.startDate = event.date;
  if (rule.unit === 'week' && !rule.weekdays?.length) {
    const start = parseLocalDateValue(rule.startDate);
    if (start) rule.weekdays = [start.getDay()];
  }
  next.recurrenceRule = rule;
  next.recurrenceExceptions = Array.from(new Set([...(event.recurrenceExceptions || []), event.date || ''])).filter(Boolean);
}

function shouldEventOccurOnDate(parent: PlannerEventItem, dateStr: string): boolean {
  if (!parent.recurrenceRule) return false;
  const { interval, unit, until, weekdays, monthlyType, monthlyDay, monthlyNth, monthlyWeekday, workdaysOnly } = parent.recurrenceRule;
  const winParseFn = typeof window !== 'undefined' ? plWin().parseLocalDateValue : undefined;
  const parseFn = typeof parseLocalDateValue === 'function'
    ? parseLocalDateValue
    : (typeof winParseFn === 'function' ? winParseFn : ((s: string) => new Date(s)));
  const pDate = parseFn(parent.recurrenceRule?.startDate || parent.date);
  const tDate = parseFn(dateStr);
  if (!pDate || !tDate) return false;

  if (tDate < pDate) return false;

  if (until) {
    const untilDate = parseFn(until);
    if (untilDate && tDate > untilDate) return false;
  }

  const intVal = parseInt(String(interval || 1), 10) || 1;

  if (unit === 'day') {
    if (workdaysOnly) {
      if (!_isPlannerWorkday(tDate)) return false;
      if (intVal === 1) return true;
      let workdaysCount = 0;
      const cur = new Date(pDate);
      while (cur < tDate) {
        if (_isPlannerWorkday(cur)) workdaysCount++;
        cur.setDate(cur.getDate() + 1);
      }
      return workdaysCount % intVal === 0;
    }
    const diffTime = tDate.getTime() - pDate.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays % intVal === 0;
  }

  if (unit === 'week') {
    const targetDay = tDate.getDay();
    const allowedDays = Array.isArray(weekdays) && weekdays.length > 0
      ? weekdays
      : [pDate.getDay()];

    if (!allowedDays.includes(targetDay)) return false;

    const pMonday = new Date(pDate);
    const pDay = pMonday.getDay();
    pMonday.setDate(pMonday.getDate() + (pDay === 0 ? -6 : 1 - pDay));
    pMonday.setHours(0, 0, 0, 0);

    const tMonday = new Date(tDate);
    const tDay = tMonday.getDay();
    tMonday.setDate(tMonday.getDate() + (tDay === 0 ? -6 : 1 - tDay));
    tMonday.setHours(0, 0, 0, 0);

    const weeksDiff = Math.round((tMonday.getTime() - pMonday.getTime()) / (7 * 24 * 60 * 60 * 1000));
    return weeksDiff >= 0 && weeksDiff % intVal === 0;
  }

  if (unit === 'month') {
    const monthsDiff = (tDate.getFullYear() - pDate.getFullYear()) * 12 + (tDate.getMonth() - pDate.getMonth());
    if (monthsDiff < 0 || monthsDiff % intVal !== 0) return false;

    const mType = monthlyType || 'day_of_month';
    if (mType === 'nth_workday') {
      const nth = monthlyNth !== undefined ? parseInt(String(monthlyNth), 10) : 1;
      const targetWorkday = _getNthWorkdayOfMonth(tDate.getFullYear(), tDate.getMonth(), nth);
      return targetWorkday !== null && tDate.getDate() === targetWorkday;
    }

    if (mType === 'nth_weekday') {
      const nth = monthlyNth !== undefined ? parseInt(String(monthlyNth), 10) : 1;
      const wday = monthlyWeekday !== undefined ? parseInt(String(monthlyWeekday), 10) : pDate.getDay();
      const targetDay = _getNthWeekdayOfMonth(tDate.getFullYear(), tDate.getMonth(), nth, wday);
      return targetDay !== null && tDate.getDate() === targetDay;
    }

    // Default: day_of_month
    const targetDay = monthlyDay !== undefined ? parseInt(String(monthlyDay), 10) : pDate.getDate();
    const daysInMonth = new Date(tDate.getFullYear(), tDate.getMonth() + 1, 0).getDate();
    const effectiveDay = Math.min(targetDay, daysInMonth);
    return tDate.getDate() === effectiveDay;
  }

  if (unit === 'year') {
    if (pDate.getDate() !== tDate.getDate() || pDate.getMonth() !== tDate.getMonth()) return false;
    const yearsDiff = tDate.getFullYear() - pDate.getFullYear();
    return yearsDiff >= 0 && yearsDiff % intVal === 0;
  }

  return false;
}

function precreateRecurringEventsForWeek(days: string[], options: { skipSave?: boolean } = {}): Promise<boolean | void> {
  let changed = false;
  const events: PlannerEventItem[] = [...plannerEvents];
  const parents = events.filter(e => e.recurrenceRule);

  for (const parent of parents) {
    if (!parent.recurrenceId) {
      parent.recurrenceId = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      changed = true;
    }
    const exceptions = new Set(Array.isArray(parent.recurrenceExceptions) ? parent.recurrenceExceptions : []);
    for (const dayStr of days) {
      if (dayStr === parent.date) continue;
      if (exceptions.has(dayStr)) continue; // skip explicitly deleted occurrences

      if (shouldEventOccurOnDate(parent, dayStr)) {
        // A session whose own type was changed still fills its day; only its prep block does not count
        const exists = events.some(e => e.recurrenceId === parent.recurrenceId && e.date === dayStr && (e.type === 'prep') === (parent.type === 'prep'));
        if (!exists) {
          const occEvent: PlannerEventItem = {
            id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + '-occ',
            type: parent.type,
            title: parent.title,
            date: dayStr,
            startTime: parent.startTime,
            endTime: parent.endTime,
            todoId: parent.todoId || '',
            prepForEventId: '',
            noteId: '',
            recurrenceId: parent.recurrenceId,
            collaborators: [...(parent.collaborators || [])],
            group_tags: [...(parent.group_tags || [])],
            major_topic_tags: [...(parent.major_topic_tags || [])],
            topic_tags: [...(parent.topic_tags || [])]
          };
          events.push(occEvent);
          changed = true;

          const parentPrep = events.find(pe => pe.type === 'prep' && pe.prepForEventId === parent.id);
          if (parentPrep) {
            const prepSlot = _findSmartPrepSlot(dayStr, parent.startTime || '09:00', 30, events);
            const prepEvent: PlannerEventItem = {
              id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
              type: 'prep',
              title: t('planner.prepTitle', { title: parent.title }),
              date: prepSlot.date,
              startTime: prepSlot.startTime,
              endTime: prepSlot.endTime,
              prepForEventId: occEvent.id,
              recurrenceId: parent.recurrenceId,
              noteId: '',
              autoPlaced: true
            };
            events.push(prepEvent);
          }
        }
      }
    }
  }

  // Also runs on every planner render, so announce a new list only when occurrences were added.
  if (events.length > plannerEvents.length) plannerEvents = events;
  if (changed && !options?.skipSave) {
    return savePlanner();
  }
  return Promise.resolve(changed);
}

// ── Edit/Delete Series Scope Selection Dialog ──
function showScopePromptDialog(title: string, message: string, isDelete = false): Promise<PlannerScopeChoice | null> {
  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openScopePrompt === 'function') {
    return dialogsBridge.openScopePrompt({ title, message, isDelete });
  }
  return Promise.resolve(null);
}

// ── Continue Work Feature ──
async function _saveContinueWorkFollowUp(
  sourceEvent: PlannerEventItem,
  { title, date, startTime, endTime, linkNote }: { title: string; date: string; startTime: string; endTime: string; linkNote: boolean }
): Promise<boolean> {
  if (!date || !startTime || !endTime) {
    throw new Error(t('planner.fillDateTimeError') || 'Please fill in Date, Start Time and End Time.');
  }
  if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    throw new Error(t('planner.endAfterStartError') || 'End Time must be after Start Time.');
  }

  let recurrenceId = sourceEvent.recurrenceId;
  if (!recurrenceId) {
    recurrenceId = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    sourceEvent.recurrenceId = recurrenceId;
  }

  const noteId = linkNote ? (sourceEvent.noteId || '') : '';
  const extraTags = Array.isArray(sourceEvent.extra_tags) ? [...(sourceEvent.extra_tags as string[])] : [];
  const newEvent: PlannerEventItem = {
    id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + '-cont',
    type: sourceEvent.type,
    title: title || sourceEvent.title,
    date,
    startTime,
    endTime,
    noteId,
    todoId: sourceEvent.todoId || '',
    prepForEventId: sourceEvent.prepForEventId || '',
    group_tags: [...(sourceEvent.group_tags || [])],
    major_topic_tags: [...(sourceEvent.major_topic_tags || [])],
    topic_tags: [...(sourceEvent.topic_tags || [])],
    extra_tags: extraTags,
    recurrenceId
  };

  plannerEvents = [...plannerEvents, newEvent];
  await savePlanner();
  selectPlannerEventAndFocus(newEvent.id);
  toast(t('planner.followUpPlanned') || 'Follow-up session planned');
  return true;
}

function openContinueWorkModal(sourceEventId: string): void {
  const sourceEvent = plannerEvents.find(e => e.id === sourceEventId);
  if (!sourceEvent) return;

  const srcDate = parseLocalDateValue(sourceEvent.date) || new Date();
  const nextDay = new Date(srcDate);
  nextDay.setDate(srcDate.getDate() + 1);
  const dateStr = formatLocalDateValue(nextDay);

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openContinueWork === 'function') {
    const todoOverlayOpen = Boolean(overlaysRepository.get('todoEdit'));
    const drOverlayOpen = Boolean(overlaysRepository.get('dailyReview'));
    let zIndex = 2100;
    if (todoOverlayOpen) zIndex = 3000;
    else if (drOverlayOpen) zIndex = 10000;

    dialogsBridge.openContinueWork({
      initialTitle: sourceEvent.title || '',
      initialDate: dateStr,
      initialStartTime: sourceEvent.startTime || '',
      initialEndTime: sourceEvent.endTime || '',
      hasSourceNote: Boolean(sourceEvent.noteId),
      zIndex,
      onSave: ({ title, date, startTime, endTime, linkSameNote }) =>
        _saveContinueWorkFollowUp(sourceEvent, { title, date, startTime, endTime, linkNote: linkSameNote })
    });
  }
}

function selectPlannerEventAndFocus(eventId: string): void {
  const event = plannerEvents.find(e => e.id === eventId);
  if (!event) return;

  selectedPlannerEventId = eventId;

  const displayedDays = getPlannerDaysToDisplay().map(d => formatLocalDateValue(d));
  if (!displayedDays.includes(event.date)) {
    const eventDate = parseLocalDateValue(event.date);
    if (eventDate) initPlannerWeek(eventDate);
  }

  renderPlanner();
  _plannerBridge?.requestFocusEvent?.(eventId);
}

async function openNoteForEvent(event: PlannerEventItem | null | undefined): Promise<void> {
  if (!event) return;

  if (event.type === 'custom' || event.type === 'personal') {
    if (event.noteId || (Array.isArray(event.linkedNoteIds) && event.linkedNoteIds.length > 0)) {
      event.noteId = '';
      event.linkedNoteIds = [];
      savePlanner();
      renderPlanner();
    }
    toast(t('planner.customNoNotes'));
    return;
  }

  if (event.type === 'prep') {
    const mainEv = event.prepForEventId ? plannerEvents.find(e => e.id === event.prepForEventId) : null;
    if (mainEv) {
      const prepNoteId = String(event.noteId || '').trim();
      const mainNoteId = String(mainEv.noteId || '').trim();
      const sharedNoteId = prepNoteId || mainNoteId;

      if (sharedNoteId && prepNoteId !== sharedNoteId) {
        event.noteId = sharedNoteId;
        event.linkedNoteIds = normalizePlannerLinkedNoteIds([sharedNoteId, ...(event.linkedNoteIds || [])], sharedNoteId);
      }
      if (sharedNoteId && mainNoteId !== sharedNoteId) {
        mainEv.noteId = sharedNoteId;
        mainEv.linkedNoteIds = normalizePlannerLinkedNoteIds([sharedNoteId, ...(mainEv.linkedNoteIds || [])], sharedNoteId);
      }

      if (sharedNoteId) {
        const note = getNoteById(sharedNoteId);
        if (note) {
          if (typeof syncTagsBetweenBlocAndNote === 'function') {
            Promise.resolve(syncTagsBetweenBlocAndNote(mainEv || event, note)).catch((err: unknown) => console.warn('Tag sync failed:', err));
          }
          openNoteOverlay(note.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: mainEv || event });
          savePlanner();
          renderPlanner();
          return;
        }
        savePlanner();
        renderPlanner();
      } else {
        await openNoteForEvent(mainEv);
        return;
      }
    }
  }

  if (event.type === 'todo' && event.todoId) {
    const todo = getTodoById(event.todoId);
    if (todo) {
      // If this bloc already has its own primary note, just open it.
      if (event.noteId) {
        const note = getNoteById(event.noteId);
        if (note) {
          if (typeof syncTagsBetweenBlocAndNote === 'function') {
            Promise.resolve(syncTagsBetweenBlocAndNote(event, note)).catch((err: unknown) => console.warn('Tag sync failed:', err));
          }
          openNoteOverlay(note.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
          return;
        }
      }

      // Otherwise generate a NEW note in memory, open immediately, and persist in the background.
      try {
        const noteId = generateNoteId();
        const notePath = getCanonicalNotePath(noteId);
        const noteTitle = todo.title || 'Todo Note';
        const markdown = `# Todo Details\n\n- Todo ID: ${todo.id}\n- Priority: ${todo.priority}\n- Status: ${todo.status}\n\n# Tasks / Checklist\n\n- `;
        const mainHTML = mdToPreviewHTML(markdown);
        const note: PlannerNoteItem = {
          id: noteId,
          path: notePath,
          title: noteTitle,
          date: event.date || formatLocalDateValue(new Date()),
          group_tags: event.group_tags && event.group_tags.length ? [...event.group_tags] : ['Todos'],
          major_topic_tags: event.major_topic_tags ? [...event.major_topic_tags] : [],
          topic_tags: event.topic_tags ? [...event.topic_tags] : [],
          extra_tags: [],
          mainHTML
        };
        const fullHTML = buildNewNoteHTML(note);

        if (StorageAPI?._noteCache) StorageAPI._noteCache.set(notePath, fullHTML);
        if (plWin().AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
          await StorageAPI._persistNoteTier1(noteId, notePath, fullHTML, note);
        }

        const writeContentPromise = StorageAPI.writeNoteContent(notePath, fullHTML);

        upsertManifest(note);

        // Bloc: new note becomes primary; the origin note (if any) is kept as an associated note.
        const originNoteId = String(todo.noteId || '').trim();
        event.noteId = noteId;
        event.linkedNoteIds = normalizePlannerLinkedNoteIds(
          [noteId, ...(originNoteId ? [originNoteId] : []), ...(event.linkedNoteIds || [])],
          noteId
        );
        const liveTodoEv = Array.isArray(plannerEvents) ? plannerEvents.find(e => e && e.id === event.id) : null;
        if (liveTodoEv && liveTodoEv !== event) {
          liveTodoEv.noteId = event.noteId;
          liveTodoEv.linkedNoteIds = [...event.linkedNoteIds];
        }

        // Task: keep the origin note as its primary; add the new note as an associated note.
        // (If the task had no origin note, the new note becomes its primary — prior behaviour.)
        if (!originNoteId) {
          todo.noteId = noteId;
        } else {
          if (!Array.isArray(todo.linkedNoteIds)) todo.linkedNoteIds = [];
          if (!todo.linkedNoteIds.includes(noteId)) todo.linkedNoteIds.push(noteId);
        }

        (plWin().renderPlanner || renderPlanner)();
        renderFilterChips();
        if (typeof renderPlannerInspector === 'function') renderPlannerInspector();

        const persistPromise = Promise.all([
          writeContentPromise,
          saveTodosManifest(),
          saveManifest({ force: true }),
          rebuildIndexHTML(),
          savePlanner()
        ]).then(() => {
          renderPlanner();
          renderFilterChips();
          if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
          if (typeof broadcastSync === 'function') {
            broadcastSync({ type: 'NOTE_SAVED', noteId, path: notePath, modified: new Date().toISOString(), isInitialCreate: true });
          }
        }).catch((e: unknown) => {
          console.error('Failed to persist new note for todo bloc:', e);
          const msg = e instanceof Error ? e.message : String(e);
          toast(t('planner.createNoteFailed', { message: msg }) || ('Failed to create note: ' + msg), true);
        });
        void persistPromise;

        if (typeof openNoteOverlay === 'function') {
          openNoteOverlay(notePath, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
        }
      } catch (e: unknown) {
        console.error('Failed to create new note for todo bloc:', e);
        const msg = e instanceof Error ? e.message : String(e);
        toast(t('planner.createNoteFailed', { message: msg }) || ('Failed to create note: ' + msg), true);
      }
      return;
    }
  }

  const targetNoteId = getPlannerEventEffectiveNoteId(event);
  if (targetNoteId) {
    const note = getNoteById(targetNoteId);
    if (note) {
      if (!event.noteId && note.id) event.noteId = note.id;
      if (typeof syncTagsBetweenBlocAndNote === 'function') {
        Promise.resolve(syncTagsBetweenBlocAndNote(event, note)).catch((err: unknown) => console.warn('Tag sync failed:', err));
      }
      openNoteOverlay(note.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
      return;
    } else {
      // Stale note reference pointing to deleted note: clean up immediately
      if (event.noteId === targetNoteId) event.noteId = '';
      if (Array.isArray(event.linkedNoteIds)) {
        event.linkedNoteIds = event.linkedNoteIds.filter(id => id !== targetNoteId);
      }
    }
  }

  if (event.type === 'ooo') {
    toast(t('planner.oooNoNotes'));
    return;
  }

  // Create Call/Sync/Work/Custom note on demand in memory and persist in the background!
  const noteId = generateNoteId();
  const notePath = getCanonicalNotePath(noteId);
  const noteTitle = event.title || 'Untitled Session';

  const workingLang = typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en');
  const effectiveTemplateId = event.noteTemplateId || (event.recurrenceId && (() => {
    const parent = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).find(e => e.recurrenceId === event.recurrenceId && e.noteTemplateId);
    return parent ? parent.noteTemplateId : null;
  })()) || (event.type === 'sync' ? 'meeting_1on1' : null);

  const blockContext = (event.context || event.description || '').trim();

  let mainHTML = '';
  if (effectiveTemplateId && typeof NoteTemplateManager !== 'undefined' && typeof NoteTemplateManager.getTemplateHTML === 'function') {
    const templateContent = NoteTemplateManager.getTemplateHTML(effectiveTemplateId, workingLang, { context: blockContext });
    if (templateContent) {
      mainHTML = templateContent;
    } else {
      const markdown = await generateEventNoteMarkdown(event, event.type, { lang: workingLang, context: blockContext });
      mainHTML = mdToPreviewHTML(markdown);
    }
  } else {
    const markdown = await generateEventNoteMarkdown(event, event.type, { lang: workingLang, context: blockContext });
    mainHTML = mdToPreviewHTML(markdown);
  }
  const note: PlannerNoteItem = {
    id: noteId,
    path: notePath,
    title: noteTitle,
    date: event.date,
    group_tags: event.group_tags || [],
    major_topic_tags: event.major_topic_tags || [],
    topic_tags: event.topic_tags || [],
    extra_tags: [],
    mainHTML
  };
  const fullHTML = buildNewNoteHTML(note);

  try {
    if (StorageAPI?._noteCache) StorageAPI._noteCache.set(notePath, fullHTML);
    if (plWin().AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
      await StorageAPI._persistNoteTier1(noteId, notePath, fullHTML, note);
    }

    const writeContentPromise = StorageAPI.writeNoteContent(notePath, fullHTML);

    upsertManifest(note);

    event.noteId = noteId;
    const isNoteValid = (id: string): boolean => Boolean(id && (typeof getNoteById === 'function' ? !!getNoteById(id) : ((typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest.some(m => m && m.id === id) : false)));
    const validExistingLinked = (event.linkedNoteIds || []).filter(isNoteValid);
    event.linkedNoteIds = normalizePlannerLinkedNoteIds([noteId, ...validExistingLinked], noteId);
    const liveEv = Array.isArray(plannerEvents) ? plannerEvents.find(e => e && e.id === event.id) : null;
    if (liveEv && liveEv !== event) {
      liveEv.noteId = event.noteId;
      liveEv.linkedNoteIds = [...event.linkedNoteIds];
    }

    // Propagate noteId and linkedNoteIds to linked prep events
    if (event.type === 'call' || event.type === 'sync') {
      plannerEvents.forEach(pe => {
        if (pe.type === 'prep' && pe.prepForEventId === event.id) {
          pe.noteId = noteId;
          const peValidLinked = (pe.linkedNoteIds || []).filter(isNoteValid);
          pe.linkedNoteIds = normalizePlannerLinkedNoteIds([noteId, ...peValidLinked], noteId);
        }
      });
    }

    (plWin().renderPlanner || renderPlanner)();
    renderFilterChips();
    const inspectorFn = (typeof window !== 'undefined' && plWin().renderPlannerInspector) || renderPlannerInspector;
    if (typeof inspectorFn === 'function') inspectorFn();

    const persistPromise = Promise.all([
      writeContentPromise,
      (plWin().savePlanner || savePlanner)(),
      saveManifest({ force: true }),
      rebuildIndexHTML()
    ]).then(() => {
      (plWin().renderPlanner || renderPlanner)();
      renderFilterChips();
      const postInspectorFn = (typeof window !== 'undefined' && plWin().renderPlannerInspector) || renderPlannerInspector;
      if (typeof postInspectorFn === 'function') postInspectorFn();
    }).catch((err: unknown) => {
      console.error('Failed to persist note on demand:', err);
      toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true);
    });
    void persistPromise;

    const openNoteFn = (typeof window !== 'undefined' && plWin().openNoteOverlay) || openNoteOverlay;
    if (typeof openNoteFn === 'function') {
      openNoteFn(notePath, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
    }
  } catch (err: unknown) {
    console.error('Failed to create note on demand:', err);
    toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true);
  }
}

// Clean up drag-drop highlights on dragend or drop
document.addEventListener('dragend', () => {
  _plannerBridge?.setDropPreview?.(null);
  plWin()._draggedEventState = null;
});

document.addEventListener('drop', () => {
  _plannerBridge?.setDropPreview?.(null);
  plWin()._draggedEventState = null;
});

// ── Series detection and past history extraction helper functions ──
async function getPreviousSessionInfo(currentEvent: PlannerEventItem | null | undefined): Promise<{ lastEvent: PlannerEventItem; prevNote: PlannerNoteItem | null } | null> {
  if (!currentEvent || !currentEvent.recurrenceId) return null;

  // Sort all events in the same series chronologically
  const sameSeries = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).filter(e => e.recurrenceId === currentEvent.recurrenceId && e.id !== currentEvent.id);

  const getEventDateTime = (e: PlannerEventItem): string => {
    const d = e.date || '1970-01-01';
    const t = e.startTime || '00:00';
    return `${d}T${t}`;
  };

  const currentKey = getEventDateTime(currentEvent);
  const pastEvents = sameSeries.filter(e => getEventDateTime(e) < currentKey);
  if (pastEvents.length === 0) return null;

  // Sort descending (most recent first)
  pastEvents.sort((a, b) => getEventDateTime(b).localeCompare(getEventDateTime(a)));

  const lastEvent = pastEvents[0];

  // Find the most recent past event that has a note
  let prevNote: PlannerNoteItem | null = null;
  for (const pe of pastEvents) {
    const noteIds = (typeof getPlannerEventLinkedNoteIds === 'function')
      ? getPlannerEventLinkedNoteIds(pe)
      : (pe.noteId ? [pe.noteId] : []);
    for (const nid of noteIds) {
      if (nid) {
        const found = (typeof getNoteById === 'function') ? getNoteById(nid) : (typeof manifest !== 'undefined' ? manifest : []).find(n => n && n.id === nid);
        if (found) {
          prevNote = found;
          break;
        }
      }
    }
    if (prevNote) break;
  }

  return {
    lastEvent,
    prevNote
  };
}

function extractTodosFromMarkdown(md: string): Array<{ text: string; priority: string; id?: string; status?: string; type: 'token' | 'markdown' }> {
  const todos: Array<{ text: string; priority: string; id?: string; status?: string; type: 'token' | 'markdown' }> = [];
  const lines = String(md || '').split('\n');
  for (let line of lines) {
    line = line.trim();
    if (!line) continue;
    // Check for tokenized todo first: {todo:Priority:ID:Status|Text}
    const todoTokenMatch = line.match(/\{todo:([^:]+):([^:]+)(?::([^|]+))?\|([^}]+)\}/i);
    if (todoTokenMatch) {
      const priority = todoTokenMatch[1];
      const id = todoTokenMatch[2];
      const status = todoTokenMatch[3] || '';
      const text = todoTokenMatch[4];
      todos.push({ text, priority, id, status, type: 'token' });
      continue;
    }
    // Check for standard markdown checkbox: - [ ] or - [x]
    const checkboxMatch = line.match(/^[\s*\-\+]*\[([ xX])\]\s*(.*)$/);
    if (checkboxMatch) {
      const isDone = checkboxMatch[1].toLowerCase() === 'x';
      const text = checkboxMatch[2].trim();
      todos.push({ text, priority: isDone ? 'Done' : 'Pending', type: 'markdown' });
    }
  }
  return todos;
}

async function generateEventNoteMarkdown(event: PlannerEventItem | null | undefined, type?: string | null, options: { lang?: string; context?: string; ignoreModal?: boolean } = {}): Promise<string> {
  type = type || event?.type || '';
  const lang = options?.lang || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en'));
  const strings = (typeof NOTE_TRANSLATIONS !== 'undefined' && NOTE_TRANSLATIONS[lang]) ? NOTE_TRANSLATIONS[lang] : (typeof NOTE_TRANSLATIONS !== 'undefined' ? NOTE_TRANSLATIONS.en : {
    goal: "Goal",
    syncGoal: "Sync Up Goal",
    callGoal: "Call Goal",
    meetingGoal: "Meeting Goal",
    notes: "Notes",
    meetingNotes: "Meeting Notes"
  });

  const sections: string[] = [];

  const goalTitle = type === 'sync'
    ? (strings.syncGoal || strings.goal || 'Goal')
    : (type === 'call' ? (strings.callGoal || strings.goal || 'Goal') : (type === 'meeting' ? (strings.meetingGoal || strings.goal || 'Goal') : (strings.goal || 'Goal')));

  const meetingContextText = (event?.context || options?.context || event?.description || '').trim();

  if (meetingContextText) {
    sections.push(`# ${goalTitle}\n\n${meetingContextText}`);
  } else {
    sections.push(`# ${goalTitle}\n`);
  }

  sections.push(`# ${strings.notes || strings.meetingNotes || 'Notes'}\n`);

  return sections.join('\n\n');
}

async function quickCreateCallAndOpenNote(customTitle = ''): Promise<void> {
  try {
    const now = new Date();
    const dateStr = formatLocalDateValue(now);
    
    // Get current time formatted as HH:MM
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const startTime = `${hours}:${minutes}`;
    
    // Duration is 30 mins
    const startMin = now.getHours() * 60 + now.getMinutes();
    const endMin = startMin + 30;
    const endH = Math.floor(endMin / 60) % 24;
    const endM = endMin % 60;
    const endTime = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
    
    const eventId = 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const eventTitle = typeof customTitle === 'string' && customTitle.trim() ? customTitle.trim() : ('Call ' + startTime);
    const newEvent: PlannerEventItem = {
      id: eventId,
      type: 'call',
      title: eventTitle,
      date: dateStr,
      startTime: startTime,
      endTime: endTime,
      noteId: ''
    };
    
    // Create the note
    const noteId = generateNoteId();
    const notePath = getCanonicalNotePath(noteId);
    
    // Generate templates or markdown
    const markdown = await generateEventNoteMarkdown(newEvent, 'call', { ignoreModal: true });
    const mainHTML = mdToPreviewHTML(markdown);
    
    const note: PlannerNoteItem = {
      id: noteId,
      path: notePath,
      title: eventTitle,
      date: dateStr,
      group_tags: [],
      major_topic_tags: [],
      topic_tags: [],
      extra_tags: [],
      mainHTML
    };
    
    await StorageAPI.writeNoteContent(notePath, buildNewNoteHTML(note));
    upsertManifest(note);
    await saveManifest({ force: true });
    await rebuildIndexHTML();
    
    newEvent.noteId = noteId;
    
    // Add to plannerEvents and save
    plannerEvents = [...plannerEvents, newEvent];
    await savePlanner();
    
    if (typeof renderPlanner === 'function') renderPlanner();
    if (typeof renderFilterChips === 'function') renderFilterChips();
    
    openNoteOverlay(notePath);
  } catch (err: unknown) {
    console.error('Failed to quick-create call note:', err);
    toast(t('common.error') + ': ' + (err instanceof Error ? err.message : String(err)), true);
  }
}

plWin().quickCreateCallAndOpenNote = quickCreateCallAndOpenNote;

let _lastProposalsToastAt = 0;
let _plannerRenderDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function _debouncedRenderPlanner(): void {
  if (_plannerRenderDebounceTimer) clearTimeout(_plannerRenderDebounceTimer);
  _plannerRenderDebounceTimer = setTimeout(() => {
    _plannerRenderDebounceTimer = null;
    if (typeof renderPlanner === 'function' && typeof activeTab !== 'undefined' && activeTab === 'planner') {
      renderPlanner();
    }
  }, 100);
}

async function checkPlannerRefresh(): Promise<void> {
  const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!isStorageReady) return;

  const isPlannerActive = typeof activeTab !== 'undefined' && activeTab === 'planner';
  const now = Date.now();
  const minInterval = isPlannerActive ? 3000 : 15000;
  if (now - _lastPlannerFileCheckedAt < minInterval) return;
  if (_isPlannerRefreshing) return;
  _lastPlannerFileCheckedAt = now;
  _isPlannerRefreshing = true;

  try {
    const isPlannerSyncInFlight = typeof StorageAPI !== 'undefined' && (
      StorageAPI._syncQueue?.has('doc:planner:events') || StorageAPI._isProcessingSyncQueue
    );
    if (isPlannerActive && !isPlannerSyncInFlight && (now - _lastPlannerSelfSavedAt >= 5000) && typeof StorageAPI !== 'undefined' && typeof StorageAPI.hasPlanner === 'function' && await StorageAPI.hasPlanner()) {
      const data = await StorageAPI.readPlanner?.();
      const rawEvents = (data && Array.isArray(data.events)) ? data.events : [];
      const newEvents = (typeof normalizePlannerEventsStrict === 'function')
        ? normalizePlannerEventsStrict(rawEvents).events
        : rawEvents;
      
      const currentEvents = plannerEvents || [];
      if (data && (currentEvents.length !== newEvents.length || JSON.stringify(currentEvents) !== JSON.stringify(newEvents))) {
        console.log('Planner file change detected on disk. Reloading...');
        await (plWin().loadPlanner || loadPlanner)();
        _debouncedRenderPlanner();
      }
    }

    if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.hasPlannerProposals === 'function' && await StorageAPI.hasPlannerProposals()) {
      const propData = await StorageAPI.readPlannerProposals?.();
      const propJSON = JSON.stringify(propData || {});
      if (propJSON !== _lastProposalsJSON) {
        const prevPendingCount = (Array.isArray(plannerProposals) ? plannerProposals : []).filter(p => p && p.status === 'pending' && (typeof isPlannerProposalInPast !== 'function' || !isPlannerProposalInPast(p)) && !(plannerEvents || []).some(e => e && e.proposalId === p.id)).length;
        _lastProposalsJSON = propJSON;
        await loadPlannerProposals();
        const nextPendingCount = (Array.isArray(plannerProposals) ? plannerProposals : []).filter(p => p && p.status === 'pending' && (typeof isPlannerProposalInPast !== 'function' || !isPlannerProposalInPast(p)) && !(plannerEvents || []).some(e => e && e.proposalId === p.id)).length;
        
        // Anti-spam toast rate limiter (at most once every 5 seconds)
        if (nextPendingCount > prevPendingCount && (now - _lastProposalsToastAt >= 5000) && typeof toast === 'function') {
          _lastProposalsToastAt = now;
          toast(t('planner.proposalsDetected'));
        }
        if (isPlannerActive) {
          _debouncedRenderPlanner();
        }
      }
    }
  } catch (err) {
    console.warn('Failed to check planner updates from disk', err);
  } finally {
    _isPlannerRefreshing = false;
  }
}

window.addEventListener('focus', () => {
  if (typeof activeTab !== 'undefined' && activeTab === 'planner') {
    checkPlannerRefresh();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && typeof activeTab !== 'undefined' && activeTab === 'planner') {
    checkPlannerRefresh();
  }
});

setInterval(() => {
  if (typeof activeTab !== 'undefined' && activeTab === 'planner') {
    checkPlannerRefresh();
  }
}, 5000);

// Global Keyboard Shortcuts for Planner
document.addEventListener('keydown', (e: KeyboardEvent) => {
  if (typeof activeTab === 'undefined' || activeTab !== 'planner') return;
  
  // Ignore if user is typing inside an input field
  const target = e.target as HTMLElement | null;
  const tag = (target?.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
  
  const isMeta = e.metaKey || e.ctrlKey;

  // Duplicate (Cmd+D)
  if (isMeta && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    duplicatePlannerSelectedEvent();
    return;
  }

  // Time Nudge (Cmd+Up / Cmd+Down)
  if (isMeta && e.key === 'ArrowUp') {
    e.preventDefault();
    nudgePlannerSelectedEventTime(-15);
    return;
  }
  if (isMeta && e.key === 'ArrowDown') {
    e.preventDefault();
    nudgePlannerSelectedEventTime(15);
    return;
  }

  // Day Shift (Cmd+Left / Cmd+Right)
  if (isMeta && e.key === 'ArrowLeft') {
    e.preventDefault();
    shiftPlannerSelectedEventDay(-1);
    return;
  }
  if (isMeta && e.key === 'ArrowRight') {
    e.preventDefault();
    shiftPlannerSelectedEventDay(1);
    return;
  }

  // Delete event (Delete / Backspace)
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (selectedPlannerEventId) {
      e.preventDefault();
      deletePlannerEventWithDissolve(selectedPlannerEventId);
      return;
    }
  }

  // Toggle Keyboard HUD Bar (?)
  if (e.key === '?' || e.key.toLowerCase() === 'h') {
    e.preventDefault();
    togglePlannerHudOverlay();
    return;
  }

  // Undo / Redo
  if (isMeta && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) {
      redoPlannerAction();
    } else {
      undoPlannerAction();
    }
    return;
  }
  
  if (isMeta && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redoPlannerAction();
    return;
  }
  
  // Navigation & View switches
  if (e.key.toLowerCase() === 't') {
    e.preventDefault();
    navigatePlannerWeek(0);
  } else if (e.key.toLowerCase() === 'w') {
    e.preventDefault();
    setPlannerViewMode('week');
  } else if (e.key === '3') {
    e.preventDefault();
    setPlannerViewMode('3days');
  } else if (e.key === '5') {
    e.preventDefault();
    setPlannerViewMode('5days');
  } else if (e.key.toLowerCase() === 'n') {
    e.preventDefault();
    openPlanEventModal();
  }
});

plWin().removePlannerCreatePreview = removePlannerCreatePreview;
plWin().syncPlannerModalCreationPreview = syncPlannerModalCreationPreview;
plWin().updateOrCreatePlannerCreationPreview = updateOrCreatePlannerCreationPreview;
plWin().renderPlannerEventsForDayHTML = renderPlannerEventsForDayHTML;
plWin().openPlanEventModal = openPlanEventModal;
plWin().openPlanEventModalById = openPlanEventModalById;
plWin()._startPlannerEventResize = _startPlannerEventResize;
plWin().handlePlannerEmptyMouseDown = handlePlannerEmptyMouseDown;
plWin().handlePlannerDayColDragOver = handlePlannerDayColDragOver;
plWin().handlePlannerDayColDrop = handlePlannerDayColDrop;
plWin().handlePlannerEventDragStart = handlePlannerEventDragStart;
plWin().showPlannerEmptyContextMenu = showPlannerEmptyContextMenu;
plWin().showPlannerEventContextMenu = showPlannerEventContextMenu;
plWin().selectPlannerEvent = selectPlannerEvent;

// Proposals window exports
plWin().renderPlanner = renderPlanner;
plWin().setPlannerViewMode = setPlannerViewMode;
plWin().navigatePlannerWeek = navigatePlannerWeek;
plWin().togglePlannerRightSidebar = togglePlannerRightSidebar;
plWin().setPlannerPaneTab = setPlannerPaneTab;
plWin().getPreviousWorkingDay = getPreviousWorkingDay;
plWin().getNextWorkingDay = getNextWorkingDay;

// ═══ Upcoming Event Desktop Reminders ═══
const PlannerReminderEngine: {
  notifiedEventIds: Set<string>;
  checkInterval: ReturnType<typeof setInterval> | null;
  start: () => void;
  checkUpcomingEvents: () => void;
} = {
  notifiedEventIds: new Set<string>(),
  checkInterval: null,

  start() {
    if (this.checkInterval) return;
    this.checkUpcomingEvents();
    this.checkInterval = setInterval(() => this.checkUpcomingEvents(), 60000);
  },

  checkUpcomingEvents() {
    if (typeof plannerEvents === 'undefined' || !Array.isArray(plannerEvents)) return;
    const now = new Date();
    const y = now.getFullYear();
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayStr = `${y}-${mo}-${d}`;
    const currentMins = now.getHours() * 60 + now.getMinutes();

    plannerEvents.forEach(evt => {
      if (!evt || evt.date !== todayStr || !evt.startTime || evt.allDay) return;
      if (this.notifiedEventIds.has(evt.id)) return;

      const [h, m] = evt.startTime.split(':').map(Number);
      if (isNaN(h) || isNaN(m)) return;
      const startMins = h * 60 + m;
      const diffMins = startMins - currentMins;

      if (diffMins > 0 && diffMins <= 10) {
        this.notifiedEventIds.add(evt.id);
        const appBridge = plWin().AppBridge;
        if (appBridge?.notifications?.show) {
          const bodyText = `${evt.title || 'Event'} starts at ${evt.startTime} (${diffMins}m)`;
          appBridge.notifications.show(typeof t === 'function' ? (t('planner.upcomingMeetingNotification') || 'Upcoming Event') : 'Upcoming Event', {
            body: bodyText
          });
        }
      }
    });
  }
};
plWin().PlannerReminderEngine = PlannerReminderEngine;

export function installPlannerModule(): void {
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  const defaults: Record<string, unknown> = {
    currentPlannerWeekStart: null,
    plannerViewMode: '3days',
    plannerRightSidebarCollapsed: false,
    plannerRightPaneWidth: 320,
    plannerActivePaneTab: 'unassigned',
    _customRecurrenceDates: [],
    _plannerSideSearchQuery: '',
    _plannerSidePriorityFilter: 'All',
    _plannerUndoStack: [],
    _plannerRedoStack: [],
    _plannerCategoryFilters: new Set(),
    _plannerQuietHoursCollapsed: true,
    _plannerSelectedEventIds: new Set(),
    plannerProposals: [],
    showPlannerProposals: false,
    _lastProposalsJSON: '',
    _lastPlannerFileCheckedAt: 0,
    _isPlannerRefreshing: false,
    _plannerTypeFilter: null,
    selectedPlannerEventId: null,
  };
  for (const [k, v] of Object.entries(defaults)) {
    if (k === 'showPlannerProposals' || typeof g[k] === 'undefined') g[k] = v;
    if (typeof globalThis !== 'undefined' && (k === 'showPlannerProposals' || typeof (globalThis as unknown as Record<string, unknown>)[k] === 'undefined')) {
      (globalThis as unknown as Record<string, unknown>)[k] = g[k];
    }
  }
  const exportsObj: Record<string, unknown> = {
    togglePlannerHudOverlay,
    initPlannerWeek,
    getPlannerDaysToDisplay,
    hasPlannerDayGap,
    getPreviousWorkingDay,
    getNextWorkingDay,
    setPlannerViewMode,
    togglePlannerLeftSidebar,
    togglePlannerRightSidebar,
    setPlannerPaneTab,
    _filterTodosBySideQueryAndPriority,
    openPlanSyncModalForTodo,
    _plannerTodoCardHTML,
    getPlannerNotDoneTodos,
    getPlannerActiveScheduledTodoIds,
    getPlannerUnassignedTodos,
    _plannerOnSideSearchInput,
    _plannerSetSidePriority,
    _plannerText,
    _plannerTabLabel,
    _plannerSetRightPaneWidth,
    renderPlannerSidePaneContent,
    togglePlannerTypeFilter,
    duplicatePlannerEventById,
    openPlannerLinkedNote,
    _getPlannerIsoWeekNumber,
    renderPlanner,
    computePlannerWheelSwipe,
    _onPlannerWheelSwipe,
    navigatePlannerWeek,
    _buildPlannerSideTodoItem,
    renderUnscheduledTodos,
    renderNotDoneTodos,
    quickScheduleTodo,
    _buildPlannerGridState,
    openPlanEventModalById,
    renderCalendarGrid,
    removePlannerCreatePreview,
    updateOrCreatePlannerCreationPreview,
    syncPlannerModalCreationPreview,
    handlePlannerEmptyMouseDown,
    _plannerEmptyMouseMove,
    _plannerEmptyMouseUp,
    isPlannerEventLinked,
    _computePlannerDayEventLayoutItems,
    _buildPlannerDayGridEvents,
    renderPlannerEventsForDayHTML,
    timeToMinutes,
    plannerEventSupportsNoteAction,
    getPlannerEventEffectiveNoteId,
    getPlannerEventNoteActionLabel,
    getPlannerNoteSavingStageText,
    _createPlannerProgressDialog,
    showPlannerNoteGenerationProgress,
    showPlannerBlocCreationProgress,
    findNextAvailablePlannerSlot,
    _findSmartPrepSlot,
    drawCurrentTimeLine,
    clearPlannerCurrentTimeLineRefresh,
    schedulePlannerCurrentTimeLineRefresh,
    _computePlannerDayZonesData,
    _startPlannerEventResize,
    selectPlannerEvent,
    clickEmptySlot,
    renderPlannerInspector,
    getRelatedNotesForTags,
    normalizePlannerLinkedNoteIds,
    getPlannerEventLinkedNoteIds,
    normalizePlannerLinkedTodoIds,
    getPlannerEventLinkedTodoIds,
    setPlannerEventAssociatedNote,
    syncPlannerAssociationsFromNote,
    getIntrinsicAssociatedNotesForPlannerEvent,
    closePlannerDynamicModal,
    getHeaderPrefixAndSuffix,
    getHeaderOptionsHtml,
    getAllDatesInRange,
    promptCancelOverlappingBlocs,
    removeWorkstreamFromPlannerEvent,
    assignPlannerEventToWorkstream,
    sanitizePlannerInputText,
    openPlanEventModal,
    _calcDurationMins,
    editPlannerEvent,
    syncPlannerEventTagsToLinkedNote,
    closePlannerSeriesModal,
    deletePlannerSeries,
    openPlannerSeriesModal,
    savePlannerSeriesFromModal,
    _getPlannerReferencedNoteIds,
    _deletePlannerNotesById,
    showPlannerDeleteConfirmDialog,
    deletePlannerEvent,
    deleteLinkedPrepSession,
    schedulePrepBeforeCall,
    schedulePrepForCall,
    schedulePrepAfterCall,
    createNoteForPlannerTodo,
    associateNoteWithPlannerTodo,
    getPlannerEventsForNote,
    _plannerInspectorAssocRowHtml,
    _plannerNoteSubtitle,
    _plannerTodoSubtitle,
    removePlannerInspectorNoteAssociation,
    removePlannerInspectorTodoAssociation,
    removePlannerInspectorPrepAssociation,
    _plannerInspectorEventSortDate,
    _plannerInspectorTodoSort,
    closePlannerContextMenu,
    _getPlannerContextMenuAnchor,
    _getPlannerCtxLabel,
    _placePlannerContextMenu,
    showPlannerEventContextMenu,
    showPlannerEmptyContextMenu,
    _pastePlannerEvent,
    _startPlannerClone,
    _plannerCloneMouseMove,
    _plannerCloneMouseClick,
    _plannerCloneKeyDown,
    _cancelPlannerClone,
    handlePlannerTodoDragStart,
    handlePlannerEventDragStart,
    handlePlannerDayColDragOver,
    handlePlannerDayColDrop,
    minutesToTime,
    _getDayCapacity,
    _renderPlannerSvgIcon,
    _getPlannerEventTypeSvg,
    _renderPlannerTypeSegmentedControl,
    _isPlannerWorkday,
    _getNthWeekdayOfMonth,
    _getNthWorkdayOfMonth,
    formatPlannerRecurrenceRuleSummary,
    openPlannerRecurrenceOverlay,
    shouldEventOccurOnDate,
    findPlannerSeriesRuleEvent,
    passOnPlannerSeriesRule,
    shiftPlannerPrepDate,
    precreateRecurringEventsForWeek,
    showScopePromptDialog,
    _saveContinueWorkFollowUp,
    openContinueWorkModal,
    selectPlannerEventAndFocus,
    openNoteForEvent,
    getPreviousSessionInfo,
    extractTodosFromMarkdown,
    generateEventNoteMarkdown,
    quickCreateCallAndOpenNote,
    _debouncedRenderPlanner,
    checkPlannerRefresh,
    PlannerReminderEngine,
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== 'undefined') {
      g[k] = v;
      if (typeof globalThis !== 'undefined') {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
  setTimeout(() => {
    try { PlannerReminderEngine.start(); } catch (e) {}
  }, 3000);
}


