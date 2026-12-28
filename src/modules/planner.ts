import { parseTimeToMinutes as timeToMinutes } from '../services/dateTime';
import {
  _buildPlannerDayGridEvents, _buildPlannerGridState, _computePlannerDayEventLayoutItems, _computePlannerDayZonesData,
  _getDayCapacity, clickEmptySlot, isPlannerEventLinked, renderCalendarGrid, renderPlannerEventsForDayHTML,
} from './planner/calendarGrid';
import {
  _getPlannerContextMenuAnchor, _getPlannerCtxLabel, _placePlannerContextMenu, closePlannerContextMenu,
  showPlannerEmptyContextMenu, showPlannerEventContextMenu,
} from './planner/contextMenu';
import {
  _cancelPlannerClone, _pastePlannerEvent, _plannerCloneKeyDown, _plannerCloneMouseClick, _plannerCloneMouseMove,
  _startPlannerClone, duplicatePlannerEventById,
} from './planner/copies';
import {
  clearPlannerCurrentTimeLineRefresh, drawCurrentTimeLine, schedulePlannerCurrentTimeLineRefresh,
} from './planner/currentTime';
import {
  _getPlannerIsoWeekNumber, getNextWorkingDay, getPlannerDaysToDisplay, getPreviousWorkingDay, hasPlannerDayGap,
  initPlannerWeek, navigatePlannerWeek, setPlannerViewMode,
} from './planner/days';
import {
  _deletePlannerNotesById, _getPlannerReferencedNoteIds, deleteLinkedPrepSession, deletePlannerEvent,
  deletePlannerSeries, showPlannerDeleteConfirmDialog, showScopePromptDialog,
} from './planner/deletion';
import {
  _plannerEmptyMouseMove, _plannerEmptyMouseUp, handlePlannerEmptyMouseDown, removePlannerCreatePreview,
  syncPlannerModalCreationPreview, updateOrCreatePlannerCreationPreview,
} from './planner/dragCreate';
import {
  _startPlannerEventResize, handlePlannerDayColDragOver, handlePlannerDayColDrop, handlePlannerEventDragStart,
  handlePlannerTodoDragStart, shiftPlannerPrepDate,
} from './planner/dragDrop';
import {
  closePlannerDynamicModal, editPlannerEvent, getHeaderOptionsHtml, getHeaderPrefixAndSuffix, openPlanEventModal,
  openPlanEventModalById, sanitizePlannerInputText,
} from './planner/eventModal';
import {
  associateNoteWithPlannerTodo, createNoteForPlannerTodo, openNoteForEvent, openNoteForEventById,
  openNoteForPlannedEvent, quickCreateCallAndOpenNote,
} from './planner/eventNotes';
import { _saveContinueWorkFollowUp, openContinueWorkModal } from './planner/followUp';
import { _getPlannerEventTypeSvg, _renderPlannerSvgIcon } from './planner/icons';
import {
  _plannerInspectorEventSortDate, _plannerInspectorTodoSort, _plannerNoteSubtitle, _plannerTodoSubtitle,
  removePlannerInspectorNoteAssociation, removePlannerInspectorPrepAssociation, removePlannerInspectorTodoAssociation,
  renderPlannerInspector, selectPlannerEvent, selectPlannerEventAndFocus,
} from './planner/inspector';
import {
  getIntrinsicAssociatedNotesForPlannerEvent, getPlannerEventEffectiveNoteId, getPlannerEventLinkedNoteIds,
  getPlannerEventLinkedTodoIds, getPlannerEventNoteActionLabel, getPlannerEventsForNote, getRelatedNotesForTags,
  normalizePlannerLinkedNoteIds, normalizePlannerLinkedTodoIds, openPlannerLinkedNote, plannerEventSupportsNoteAction,
  setPlannerEventAssociatedNote, syncPlannerAssociationsFromNote, syncPlannerEventTagsToLinkedNote,
} from './planner/links';
import { extractTodosFromMarkdown, generateEventNoteMarkdown, getPreviousSessionInfo } from './planner/noteContent';
import { getAllDatesInRange, promptCancelOverlappingBlocs } from './planner/outOfOffice';
import { schedulePrepAfterCall, schedulePrepBeforeCall, schedulePrepForCall } from './planner/prep';
import {
  _createPlannerProgressDialog, getPlannerNoteSavingStageText, showPlannerBlocCreationProgress,
  showPlannerNoteGenerationProgress,
} from './planner/progress';
import {
  _getNthWeekdayOfMonth, _getNthWorkdayOfMonth, _isPlannerWorkday, findPlannerSeriesRuleEvent,
  formatPlannerRecurrenceRuleSummary, passOnPlannerSeriesRule, precreateRecurringEventsForWeek,
  shouldEventOccurOnDate,
} from './planner/recurrence';
import { _debouncedRenderPlanner, checkPlannerRefresh } from './planner/refresh';
import { PlannerReminderEngine } from './planner/reminders';
import {
  _onPlannerWheelSwipe, computePlannerWheelSwipe, renderPlanner, togglePlannerHudOverlay, togglePlannerTypeFilter,
} from './planner/render';
import {
  closePlannerSeriesModal, openPlannerRecurrenceOverlay, openPlannerSeriesModal, savePlannerSeriesFromModal,
} from './planner/seriesModal';
import { _calcDurationMins, _findSmartPrepSlot, findNextAvailablePlannerSlot, minutesToTime } from './planner/slots';
import {
  _buildPlannerSideTodoItem, _filterTodosBySideQueryAndPriority, _plannerOnSideSearchInput, _plannerSetRightPaneWidth,
  _plannerSetSidePriority, _plannerTabLabel, _plannerText, _plannerTodoCardHTML, getPlannerActiveScheduledTodoIds,
  getPlannerNotDoneTodos, getPlannerUnassignedTodos, openPlanSyncModalForTodo, quickScheduleTodo, renderNotDoneTodos,
  renderPlannerSidePaneContent, renderUnscheduledTodos, setPlannerPaneTab, togglePlannerLeftSidebar,
  togglePlannerRightSidebar,
} from './planner/todoPane';
import { assignPlannerEventToWorkstream, removeWorkstreamFromPlannerEvent } from './planner/workstreams';
import './planner/keyboard';

/**
 * The planner: a calendar with events, tasks and the notes that belong to them.
 *
 * The code is in `planner/`, one file per subject. The rest of the app calls it through the window.
 */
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
    openNoteForEventById,
    openNoteForPlannedEvent,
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
