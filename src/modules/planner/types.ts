// The types of the planner, and what it finds on the window.
import type { renderPlannerEventsForDayHTML } from './calendarGrid';
import type { showPlannerEmptyContextMenu, showPlannerEventContextMenu } from './contextMenu';
import type { duplicatePlannerEventById } from './copies';
import type {
  clearPlannerCurrentTimeLineRefresh, drawCurrentTimeLine, schedulePlannerCurrentTimeLineRefresh,
} from './currentTime';
import type {
  getNextWorkingDay, getPlannerDaysToDisplay, getPreviousWorkingDay, hasPlannerDayGap, navigatePlannerWeek,
  setPlannerViewMode,
} from './days';
import type { deletePlannerSeries } from './deletion';
import type {
  handlePlannerEmptyMouseDown, removePlannerCreatePreview, syncPlannerModalCreationPreview,
  updateOrCreatePlannerCreationPreview,
} from './dragCreate';
import type {
  _startPlannerEventResize, handlePlannerDayColDragOver, handlePlannerDayColDrop, handlePlannerEventDragStart,
} from './dragDrop';
import type { closePlannerDynamicModal, openPlanEventModal, openPlanEventModalById } from './eventModal';
import type { quickCreateCallAndOpenNote } from './eventNotes';
import type { _renderPlannerSvgIcon } from './icons';
import type { renderPlannerInspector, selectPlannerEvent } from './inspector';
import type { openPlannerLinkedNote, syncPlannerEventTagsToLinkedNote } from './links';
import type { getPlannerNoteSavingStageText, showPlannerBlocCreationProgress } from './progress';
import type {
  _getNthWeekdayOfMonth, _getNthWorkdayOfMonth, formatPlannerRecurrenceRuleSummary, precreateRecurringEventsForWeek,
  shouldEventOccurOnDate,
} from './recurrence';
import type { PlannerReminderEngine } from './reminders';
import type { computePlannerWheelSwipe, renderPlanner, togglePlannerTypeFilter } from './render';
import type { closePlannerSeriesModal, openPlannerSeriesModal, savePlannerSeriesFromModal } from './seriesModal';
import type { setPlannerPaneTab, togglePlannerRightSidebar } from './todoPane';
import type { assignPlannerEventToWorkstream, removeWorkstreamFromPlannerEvent } from './workstreams';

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
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function openNoteOverlay(path: string, ...args: unknown[]): Promise<void> | void;
declare function loadPlanner(): Promise<void>;
declare function savePlanner(): Promise<void>;

export interface PlannerRecurrenceRule {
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

export interface PlannerEventItem {
  readonly id: string;
  readonly title?: string;
  readonly date: string;
  readonly originalDate?: string;
  readonly isRescheduled?: boolean;
  readonly endDate?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly duration?: number;
  readonly type?: string;
  readonly description?: string;
  readonly notes?: string;
  readonly context?: string;
  readonly location?: string;
  readonly allDay?: boolean;
  readonly autoPlaced?: boolean;
  readonly withWhom?: string;
  readonly todoId?: string;
  readonly linkedTodoIds?: readonly string[];
  readonly noteId?: string;
  readonly noteTemplateId?: string;
  readonly notePath?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly prepNoteId?: string;
  readonly prepForEventId?: string;
  readonly linkedPrepEventId?: string;
  readonly recurrenceId?: string;
  readonly recurrenceRule?: Readonly<PlannerRecurrenceRule>;
  readonly recurrenceExceptions?: readonly string[];
  readonly recurrenceOverrides?: Record<string, Partial<PlannerEventItem>>;
  readonly collaborators?: readonly string[];
  readonly collaboratorIds?: readonly unknown[];
  readonly collaboratorName?: string;
  readonly workstream?: string;
  readonly workstreams?: readonly string[];
  readonly excluded_workstreams?: readonly string[];
  readonly tags?: readonly string[];
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly isDraft?: boolean;
  readonly isProposal?: boolean;
  readonly proposalId?: string;
  readonly _proposalId?: string;
  readonly _isDraft?: boolean;
  readonly _proposalSource?: string;
  readonly _stashId?: string;
  readonly status?: string;
  readonly source?: string;
  readonly originalTimezone?: string;
  readonly timezone?: string;
  readonly completed?: boolean;
  readonly color?: string;
  readonly icsUid?: string;
  readonly [key: string]: unknown;
}

export interface PlannerTodoItem {
  readonly id: string;
  readonly title?: string;
  readonly priority?: string;
  readonly originalPriority?: string;
  readonly status?: string;
  readonly dueDate?: string;
  readonly durationMins?: number;
  readonly eisenhowerQuadrant?: string;
  readonly isHighPriority?: boolean;
  readonly owner?: string;
  readonly ownerId?: string;
  readonly askedBy?: string;
  readonly askedById?: string;
  readonly noteId?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly plannerEventId?: string;
  readonly workstream?: string;
  readonly major_topic?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly context?: string;
  readonly collaborators?: readonly string[];
  readonly [key: string]: unknown;
}

export interface PlannerNoteItem {
  readonly id?: string;
  readonly path: string;
  readonly title?: string;
  readonly date?: string;
  readonly modified?: string;
  readonly summary?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly collaborators?: readonly string[];
  readonly collaboratorIds?: readonly string[];
  readonly plannerEventId?: string;
  readonly workstream?: string;
  readonly workstreams?: readonly string[];
  readonly [key: string]: unknown;
}

export interface PlannerProposalItem {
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

export interface PlannerWindow {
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

export interface PlannerGlobalScope {
  currentPlannerWeekStart?: Date | null;
  getPlannerNoteSavingStageText?: typeof getPlannerNoteSavingStageText;
  _customRecurrenceDates?: string[];
  [key: string]: unknown;
}
