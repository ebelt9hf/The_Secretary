// Draws the planner, and turns the page when someone swipes on the trackpad.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { getPlannerPanelWidthStore } from '../../store/plannerStore';
import type { PlannerShellState } from '../../types/secretary';
import { renderCalendarGrid } from './calendarGrid';
import { closePlannerContextMenu } from './contextMenu';
import {
  getNextWorkingDay, getPlannerDaysToDisplay, getPreviousWorkingDay, initPlannerWeek, navigatePlannerWeek,
} from './days';
import { precreateRecurringEventsForWeek } from './recurrence';
import { _plannerBridge, plWin } from './shared';
import {
  _plannerTabLabel, _plannerText, getPlannerNotDoneTodos, getPlannerUnassignedTodos, renderPlannerSidePaneContent,
} from './todoPane';
import type { PlannerEventItem, PlannerProposalItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare let selectedPlannerEventId: string | null;
declare let currentPlannerWeekStart: Date | null;
declare let plannerViewMode: PlannerShellState['viewMode'];
declare let plannerRightSidebarCollapsed: boolean;
declare let plannerRightPaneWidth: number;
declare let plannerActivePaneTab: string;
declare let plannerDisplayDateOverride: string[] | null | undefined;
declare let plannerInitialFocusDate: string | null | undefined;
declare let plannerProposals: PlannerProposalItem[];
declare let showPlannerProposals: boolean;
declare let _plannerSideSearchQuery: string;
declare let _plannerSidePriorityFilter: string;
declare let _plannerTypeFilter: string | null;
declare const workStartTime: string;
declare const plannerWorkingDays: number[];
declare function t(key: string, params?: Record<string, unknown>): string;
declare function formatLocalDateValue(date: Date): string;
declare function getAppLocale(): string;
declare function getPlannerProposals(): PlannerProposalItem[];
declare function isPlannerProposalInPast(proposal: PlannerProposalItem | null | undefined, now?: Date): boolean;
declare function getPlannerWeeklyStats(): { totalHours: string; callHours: string; workHours: string; prepHours: string };

let _plannerHudVisible = false;

let _plannerHudTimer: ReturnType<typeof setTimeout> | null = null;

export function togglePlannerHudOverlay() {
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

export function togglePlannerTypeFilter(type: string) {
  if (_plannerTypeFilter === type) {
    _plannerTypeFilter = null;
  } else {
    _plannerTypeFilter = type;
  }
  renderPlanner();
}
plWin().togglePlannerTypeFilter = togglePlannerTypeFilter;

// Main render entry point
export function renderPlanner() {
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
plWin().renderPlanner = renderPlanner;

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
export function computePlannerWheelSwipe(state: PlannerSwipeState, input: PlannerSwipeInput) {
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

if (typeof window !== 'undefined') {
  plWin().computePlannerWheelSwipe = computePlannerWheelSwipe;
  plWin()._onPlannerWheelSwipe = _onPlannerWheelSwipe;
}

/** Shows the next (1) or previous (-1) days: a week, or one working day further. */
export function turnPlannerPage(direction: number): void {
  let step = direction;
  if (plannerViewMode === 'week') {
    step = direction * 7;
  } else if (plannerViewMode === '3days' || plannerViewMode === '5days') {
    const activeWorkingDays = (typeof plannerWorkingDays !== 'undefined' && Array.isArray(plannerWorkingDays) && plannerWorkingDays.length > 0) ? plannerWorkingDays : [1, 2, 3, 4, 5];
    const activeStart = (typeof currentPlannerWeekStart !== 'undefined' && currentPlannerWeekStart) ? currentPlannerWeekStart : new Date();
    if (direction < 0) {
      const prevWork = getPreviousWorkingDay(activeStart, activeWorkingDays);
      step = Math.round((prevWork.getTime() - activeStart.getTime()) / (1000 * 60 * 60 * 24));
    } else {
      const nextWork = getNextWorkingDay(activeStart, activeWorkingDays);
      step = Math.round((nextWork.getTime() - activeStart.getTime()) / (1000 * 60 * 60 * 24));
    }
  }
  _plannerPendingSwipeAnim = direction;
  navigatePlannerWeek(step);
}

export function _onPlannerWheelSwipe(e: WheelEvent, scrollMetrics: { scrollLeft?: number; scrollWidth?: number; clientWidth?: number } | null = null) {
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
    turnPlannerPage(res.direction);
  }
}
