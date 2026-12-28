// Extracted companion module from js/app-planner.js (lines 49-1793)
// Replaces legacy `js/app-planner-autobalance.js`.
import { plannerDialogsStoreBridge } from '../store/plannerDialogsStore';
import { WINDOWS_TIMEZONES } from './utils';
import {
  addDissolvingPlannerEventId,
  getPlannerEventCardElement,
  getPlannerMoreButtonElement,
  removeDissolvingPlannerEventId,
} from '../store/plannerStore';
import {
  getInspectorPanelElement,
  isNoteEditOverlayOpen,
} from '../store/noteEditorHostStore';
import type {
  PlannerAutoBalanceLimit,
  PlannerAutoBalanceScope,
} from '../types/secretary';
import { addPlannerEvents, setPlannerEvents } from '../store/domain/plannerDataStore';

const _plannerDialogsBridge = plannerDialogsStoreBridge;

interface PlannerRecurrenceRule {
  startDate?: string;
  unit?: string;
  weekdays?: number[];
  [key: string]: unknown;
}

interface PlannerEventItem {
  id: string;
  title?: string;
  date: string;
  startTime?: string;
  endTime?: string;
  type?: string;
  description?: string;
  context?: string;
  location?: string;
  allDay?: boolean;
  todoId?: string;
  linkedTodoIds?: string[];
  noteId?: string;
  linkedNoteIds?: string[];
  prepForEventId?: string;
  recurrenceId?: string;
  recurrenceRule?: PlannerRecurrenceRule;
  recurrenceExceptions?: string[];
  color?: string;
  icsUid?: string;
  timezone?: string;
  [key: string]: unknown;
}

interface PlannerTodoItem {
  id: string;
  title?: string;
  priority?: string;
  durationMins?: number;
  eisenhowerQuadrant?: string;
  context?: string;
  [key: string]: unknown;
}

interface PlannerGapItem {
  date: string;
  startMins: number;
  endMins: number;
  duration: number;
  startTime: string;
  endTime: string;
}

interface PlannerSimulatedAssignment {
  todo: PlannerTodoItem;
  date: string;
  startTime: string;
  endTime: string;
  startMins: number;
  endMins: number;
  durationMins: number;
}

interface PlannerAutobalanceWindow {
  PlannerScheduler?: typeof PlannerScheduler;
  openPlannerAutoBalanceModal?: typeof openPlannerAutoBalanceModal;
  triggerPlannerAutoBalance?: typeof triggerPlannerAutoBalance;
  getPlannerDaysToDisplay?: () => Date[];
  parseLocalDateValue?: (s: string) => Date | null;
  parseDateTimeInTimezone?: typeof parseDateTimeInTimezone;
  convertEventToLocalTime?: typeof convertEventToLocalTime;
  plannerLoadState?: string;
  recordPlannerSeriesMoveException?: typeof recordPlannerSeriesMoveException;
  togglePlannerMoreDropdown?: typeof togglePlannerMoreDropdown;
  deletePlannerEventWithDissolve?: typeof deletePlannerEventWithDissolve;
}

interface PlannerAutobalanceGlobalScope {
  parseDateTimeInTimezone?: typeof parseDateTimeInTimezone;
  convertEventToLocalTime?: typeof convertEventToLocalTime;
}

const paWin = (): PlannerAutobalanceWindow => window as unknown as PlannerAutobalanceWindow;
const paGlobal = (): PlannerAutobalanceGlobalScope => globalThis as unknown as PlannerAutobalanceGlobalScope;

declare const plannerEvents: PlannerEventItem[];
declare let selectedPlannerEventId: string | null;
declare let plannerLoadState: string;
declare let _lastPlannerSelfSavedAt: number;
declare let _plannerQuietHoursCollapsed: boolean;

declare const workStartTime: string;
declare const workEndTime: string;
declare const defaultPlannerDuration: number;
declare const plannerWorkingDays: number[];
declare const todosManifest: PlannerTodoItem[];
declare const manifest: Array<{ id?: string; date?: string }>;
declare const currentNote: { id?: string } | null | undefined;
declare const _plannerSidePriorityFilter: string;
declare const _plannerSideSearchQuery: string;
declare const _plannerUndoStack: Array<{ description: string; events: PlannerEventItem[] }>;
declare const _plannerRedoStack: Array<{ events: PlannerEventItem[] }>;
declare const _plannerCategoryFilters: Set<string>;
declare const StateBus: { emit: (topic: string, payload?: unknown) => void };
declare const TaskGraphEngine: { isBlocked: (todoId: string) => boolean };
declare const StorageAPI: {
  startLoad?: () => unknown;
  hasPlanner: () => Promise<boolean>;
  readPlanner: () => Promise<{ events?: PlannerEventItem[] } | null>;
  writePlanner: (data: { events: PlannerEventItem[] }) => Promise<void>;
  isLoadOutdated?: (load: unknown) => boolean;
  allowListSaves?: (listName: string, load?: unknown, data?: unknown) => void;
};

declare function timeToMinutes(timeStr?: string | null): number;
declare function minutesToTime(mins: number): string;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function isUserTask(todo: PlannerTodoItem): boolean;
declare function getTodoQuadrant(todo: PlannerTodoItem): string;
declare function getCleanTaskTitle(todo: PlannerTodoItem): string;
declare function getQuadrantMeta(quad: string): { color?: string } | null | undefined;
declare function _filterTodosBySideQueryAndPriority(todos: PlannerTodoItem[]): PlannerTodoItem[];
declare function getPlannerDaysToDisplay(): Date[];
declare function getTodoById(id: string): PlannerTodoItem | null | undefined;
declare function shouldEventOccurOnDate(event: PlannerEventItem, dateStr: string): boolean;
declare function findPlannerSeriesRuleEvent(recurrenceId: string | undefined, dateStr?: string): PlannerEventItem | undefined;
declare function parsePlannerDuration(raw: unknown, fallback?: number | null): number | null;
declare function passOnPlannerSeriesRule(event: PlannerEventItem): void;
declare function shiftPlannerPrepDate(prepDate: string, fromDate: string, toDate: string): string;
declare function renderPlanner(): void;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function _renderPlannerBlocksForNote(noteId: string): void;
declare function renderInspectorPanel(): Promise<void> | void;
declare function normalizePlannerLinkedNoteIds(ids: unknown[], primaryId?: string): string[];
declare function normalizePlannerLinkedTodoIds(ids: unknown[]): string[];
declare function loadPlannerProposals(): Promise<void>;
declare function broadcastSync(msg: { type: string }): void;

// ═══ Smart Planner Timeline Collision Detector & Auto-Balancing Engine ═══
const PlannerScheduler = {
  detectCollisions(dateStr: string, eventsList: PlannerEventItem[] = plannerEvents): Map<string, PlannerEventItem[]> {
    if (!dateStr || !Array.isArray(eventsList)) return new Map();
    const dayEvents = eventsList.filter(e => e && e.date === dateStr && !e.allDay && e.startTime && e.endTime);
    const intervals = dayEvents.map(e => ({
      event: e,
      start: timeToMinutes(e.startTime),
      end: timeToMinutes(e.endTime)
    })).filter(it => it.start !== null && it.end !== null && it.end > it.start);

    const collisionMap = new Map<string, PlannerEventItem[]>();

    for (let i = 0; i < intervals.length; i++) {
      for (let j = i + 1; j < intervals.length; j++) {
        const a = intervals[i];
        const b = intervals[j];
        if (Math.max(a.start, b.start) < Math.min(a.end, b.end)) {
          if (!collisionMap.has(a.event.id)) collisionMap.set(a.event.id, []);
          if (!collisionMap.has(b.event.id)) collisionMap.set(b.event.id, []);
          collisionMap.get(a.event.id)!.push(b.event);
          collisionMap.get(b.event.id)!.push(a.event);
        }
      }
    }
    return collisionMap;
  },

  findAvailableGaps(
    dateStr: string,
    workStart: string = (typeof workStartTime !== 'undefined' ? workStartTime : '09:00'),
    workEnd: string = (typeof workEndTime !== 'undefined' ? workEndTime : '18:30'),
    eventsList: PlannerEventItem[] = plannerEvents,
    options: { futureOnly?: boolean; now?: Date } = {},
  ): PlannerGapItem[] {
    if (!dateStr) return [];
    const futureOnly = options?.futureOnly !== false;
    const now = options?.now || new Date();
    const todayStr = typeof formatLocalDateValue === 'function'
      ? formatLocalDateValue(now)
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    if (futureOnly && dateStr < todayStr) {
      return [];
    }

    const startMins = timeToMinutes(workStart) || 540;
    const endMins = timeToMinutes(workEnd) || 1110;
    if (endMins <= startMins) return [];
    if ((eventsList || []).some(e => e && e.type === 'ooo' && e.allDay && dateStr >= e.date && dateStr <= String(e.endDate || e.date))) return [];

    let effectiveStartMins = startMins;
    if (futureOnly && dateStr === todayStr) {
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const nextSlotMins = Math.ceil(nowMins / 15) * 15;
      effectiveStartMins = Math.max(startMins, nextSlotMins);
    }

    if (effectiveStartMins >= endMins) return [];

    const dayEvents = (eventsList || []).filter(e => e && e.date === dateStr && !e.allDay && e.startTime && e.endTime);
    const busyIntervals = dayEvents.map(e => ({
      start: Math.max(effectiveStartMins, timeToMinutes(e.startTime) || effectiveStartMins),
      end: Math.min(endMins, timeToMinutes(e.endTime) || endMins)
    })).filter(it => it.end > it.start)
      .sort((a, b) => a.start - b.start);

    const mergedBusy: Array<{ start: number; end: number }> = [];
    busyIntervals.forEach(curr => {
      if (mergedBusy.length === 0) {
        mergedBusy.push({ ...curr });
      } else {
        const last = mergedBusy[mergedBusy.length - 1];
        if (curr.start <= last.end) {
          last.end = Math.max(last.end, curr.end);
        } else {
          mergedBusy.push({ ...curr });
        }
      }
    });

    const gaps: PlannerGapItem[] = [];
    let currentPointer = effectiveStartMins;

    mergedBusy.forEach(busy => {
      if (busy.start > currentPointer) {
        const gapDuration = busy.start - currentPointer;
        if (gapDuration >= 15) {
          gaps.push({
            date: dateStr,
            startMins: currentPointer,
            endMins: busy.start,
            duration: gapDuration,
            startTime: minutesToTime(currentPointer),
            endTime: minutesToTime(busy.start)
          });
        }
      }
      currentPointer = Math.max(currentPointer, busy.end);
    });

    if (currentPointer < endMins) {
      const gapDuration = endMins - currentPointer;
      if (gapDuration >= 15) {
        gaps.push({
          date: dateStr,
          startMins: currentPointer,
          endMins: endMins,
          duration: gapDuration,
          startTime: minutesToTime(currentPointer),
          endTime: minutesToTime(endMins)
        });
      }
    }

    return gaps;
  },

  simulateSchedule({
    candidateTodos = [],
    targetDays = [],
    workStart = (typeof workStartTime !== 'undefined' ? workStartTime : '09:00'),
    workEnd = (typeof workEndTime !== 'undefined' ? workEndTime : '18:30'),
    eventsList = plannerEvents,
    bufferRatio = 0,
    options = {}
  }: {
    candidateTodos?: PlannerTodoItem[];
    targetDays?: string[] | string;
    workStart?: string;
    workEnd?: string;
    eventsList?: PlannerEventItem[];
    bufferRatio?: number;
    options?: { futureOnly?: boolean; now?: Date };
  } = {}): PlannerSimulatedAssignment[] {
    const dates = Array.isArray(targetDays) ? targetDays : (targetDays ? [targetDays] : []);
    if (!dates.length || !candidateTodos.length) return [];

    const allGaps: Array<PlannerGapItem & { usableDuration: number; currentOffset: number }> = [];
    for (const d of dates) {
      if (!d) continue;
      const dayGaps = this.findAvailableGaps(d, workStart, workEnd, eventsList, options);
      for (const g of dayGaps) {
        const usableDuration = bufferRatio > 0
          ? Math.max(15, Math.floor(g.duration * (1 - bufferRatio) / 15) * 15)
          : g.duration;
        allGaps.push({
          ...g,
          usableDuration,
          currentOffset: 0
        });
      }
    }

    if (!allGaps.length) return [];

    const assignments: PlannerSimulatedAssignment[] = [];

    for (const todo of candidateTodos) {
      const taskDuration = Math.max(15, todo.durationMins || (typeof defaultPlannerDuration !== 'undefined' ? defaultPlannerDuration : 30));
      // The first gap with enough room: a task that fits nowhere must not keep the others from being planned
      const gap = allGaps.find(g => g.usableDuration - g.currentOffset >= taskDuration);
      if (!gap) continue;

      const startMins = gap.startMins + gap.currentOffset;
      const endMins = startMins + taskDuration;
      assignments.push({
        todo,
        date: gap.date,
        startTime: minutesToTime(startMins),
        endTime: minutesToTime(endMins),
        startMins,
        endMins,
        durationMins: taskDuration
      });
      gap.currentOffset += taskDuration;
    }

    return assignments;
  },

  async autoBalanceSchedule(
    targetDays: string[] | string,
    options: { bufferRatio?: number; futureOnly?: boolean; now?: Date } = {},
  ): Promise<number> {
    const dates = Array.isArray(targetDays) ? targetDays : (targetDays ? [targetDays] : []);
    if (!dates.length) {
      toast(t('planner.noFutureSlotsInView') || 'Cannot schedule in the past. Please navigate to today or a future date.', true);
      return 0;
    }

    const scheduledTodoIds = new Set(
      (plannerEvents || []).filter(e => e && e.todoId).map(e => String(e.todoId))
    );

    const quadRank: Record<string, number> = { Q1: 4, Q2: 3, Q3: 2, Q4: 1 };
    const candidateTodos = (typeof todosManifest !== 'undefined' ? todosManifest : []).filter(td => {
      if (!td || td.priority === 'Done' || (typeof isUserTask === 'function' && !isUserTask(td))) return false;
      if (scheduledTodoIds.has(String(td.id))) return false;
      if (typeof TaskGraphEngine !== 'undefined' && TaskGraphEngine.isBlocked(td.id)) return false;
      return true;
    }).sort((a, b) => {
      const qA = quadRank[typeof getTodoQuadrant === 'function' ? getTodoQuadrant(a) : (a.eisenhowerQuadrant || 'Q2')] || 2;
      const qB = quadRank[typeof getTodoQuadrant === 'function' ? getTodoQuadrant(b) : (b.eisenhowerQuadrant || 'Q2')] || 2;
      return qB - qA;
    });

    if (!candidateTodos.length) {
      toast(t('planner.noTasksToAutoSchedule') || 'All actionable tasks are already scheduled or completed!');
      return 0;
    }

    const assignments = this.simulateSchedule({
      candidateTodos,
      targetDays: dates,
      bufferRatio: options.bufferRatio || 0,
      options
    });

    if (!assignments.length) {
      toast(t('planner.noFreeGapsFound') || 'No free time slots available during working hours for this day.', true);
      return 0;
    }

    return this.applyAssignments(assignments, dates);
  },

  async applyAssignments(assignments: PlannerSimulatedAssignment[], targetDates: string[] = []): Promise<number> {
    if (!assignments || !assignments.length) return 0;
    pushPlannerUndoState('Auto-balance schedule');

    const newEvents: PlannerEventItem[] = assignments.map(item => {
      const todo = item.todo;
      return {
        id: 'evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        type: 'todo', // only a block of this type keeps its link to the task
        title: typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || 'Task'),
        date: item.date,
        startTime: item.startTime,
        endTime: item.endTime,
        todoId: todo.id,
        allDay: false,
        color: (typeof getQuadrantMeta === 'function' && typeof getTodoQuadrant === 'function' ? getQuadrantMeta(getTodoQuadrant(todo))?.color : '#3b82f6') || '#3b82f6'
      };
    });
    addPlannerEvents(...newEvents);

    await savePlanner();
    renderPlanner();
    if (typeof StateBus !== 'undefined') {
      StateBus.emit('planner:autobalanced', {
        date: assignments[0]?.date,
        dates: targetDates,
        count: assignments.length
      });
    }
    toast(t('planner.autoBalanceSuccess', { count: assignments.length }) || `Scheduled ${assignments.length} tasks into open calendar slots!`);
    return assignments.length;
  },

  async autoBalanceDaySchedule(dateStr: string, options: { bufferRatio?: number; futureOnly?: boolean; now?: Date } = {}): Promise<number> {
    return this.autoBalanceSchedule([dateStr], options);
  }
};

paWin().PlannerScheduler = PlannerScheduler;

function openPlannerAutoBalanceModal(): void {
  const now = new Date();
  const todayStr = typeof formatLocalDateValue === 'function' ? formatLocalDateValue(now) : now.toISOString().slice(0, 10);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const workEndMins = timeToMinutes(typeof workEndTime !== 'undefined' ? workEndTime : '18:30') || 1110;
  const todayHasRemainingHours = nowMins + 15 < workEndMins;

  const activeWorkingDays = (typeof plannerWorkingDays !== 'undefined' && plannerWorkingDays.length > 0) ? plannerWorkingDays : [1, 2, 3, 4, 5];

  // Compute scopes
  function getNextWorkingDays(count: number, startFromDate: Date): string[] {
    const days: string[] = [];
    const curr = new Date(startFromDate);
    let guard = 0;
    while (days.length < count && guard < 30) {
      guard++;
      if (activeWorkingDays.includes(curr.getDay())) {
        days.push(formatLocalDateValue(curr));
      }
      curr.setDate(curr.getDate() + 1);
    }
    return days;
  }

  const startDateForScope = todayHasRemainingHours ? new Date(now) : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

  const scopeTodayDays = todayHasRemainingHours ? [todayStr] : getNextWorkingDays(1, startDateForScope);
  const scopeNext3Days = getNextWorkingDays(3, startDateForScope);

  const getDaysFn = (typeof window !== 'undefined' && typeof paWin().getPlannerDaysToDisplay === 'function')
    ? paWin().getPlannerDaysToDisplay
    : (typeof getPlannerDaysToDisplay === 'function' ? getPlannerDaysToDisplay : null);
  const displayedDays = getDaysFn ? getDaysFn().map(d => formatLocalDateValue(d)) : [];
  const weekDays = displayedDays.filter(d => d >= todayStr);
  const scopeWeekDays = weekDays.length > 0 ? weekDays : scopeNext3Days;

  const currentScope: PlannerAutoBalanceScope = 'today';
  let currentLimit: PlannerAutoBalanceLimit = 'top3';
  const meetingBufferEnabled = true;

  const scheduledTodoIds = new Set(
    (plannerEvents || []).filter(e => e && e.todoId).map(e => String(e.todoId))
  );

  const baseCandidateTodos = (typeof todosManifest !== 'undefined' ? todosManifest : []).filter(td => {
    if (!td || td.priority === 'Done' || (typeof isUserTask === 'function' && !isUserTask(td))) return false;
    if (scheduledTodoIds.has(String(td.id))) return false;
    if (typeof TaskGraphEngine !== 'undefined' && TaskGraphEngine.isBlocked(td.id)) return false;
    return true;
  });
  const filteredCandidateTodos = (typeof _filterTodosBySideQueryAndPriority === 'function')
    ? _filterTodosBySideQueryAndPriority(baseCandidateTodos)
    : baseCandidateTodos;

  const quadRank: Record<string, number> = { Q1: 4, Q2: 3, Q3: 2, Q4: 1 };
  const allCandidateTodos = filteredCandidateTodos.sort((a, b) => {
    const qA = quadRank[typeof getTodoQuadrant === 'function' ? getTodoQuadrant(a) : (a.eisenhowerQuadrant || 'Q2')] || 2;
    const qB = quadRank[typeof getTodoQuadrant === 'function' ? getTodoQuadrant(b) : (b.eisenhowerQuadrant || 'Q2')] || 2;
    return qB - qA;
  });

  const hasActiveSideFilter = (typeof _plannerSidePriorityFilter !== 'undefined' && _plannerSidePriorityFilter && _plannerSidePriorityFilter !== 'All') ||
    (typeof _plannerSideSearchQuery !== 'undefined' && Boolean(String(_plannerSideSearchQuery || '').trim()));
  if (hasActiveSideFilter) {
    currentLimit = 'all';
  }

  const selectedTodoIds = new Set<string>();
  function syncSelectedIdsToLimit(): void {
    selectedTodoIds.clear();
    let candidatesToSelect: PlannerTodoItem[] = [];
    if (currentLimit === 'top3') {
      candidatesToSelect = allCandidateTodos.slice(0, 3);
    } else if (currentLimit === 'top5') {
      candidatesToSelect = allCandidateTodos.slice(0, 5);
    } else if (currentLimit === 'q1q2') {
      candidatesToSelect = allCandidateTodos.filter(td => {
        const q = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(td) : (td.eisenhowerQuadrant || 'Q2');
        return q === 'Q1' || q === 'Q2';
      });
    } else {
      candidatesToSelect = allCandidateTodos;
    }
    candidatesToSelect.forEach(td => selectedTodoIds.add(td.id));
  }
  syncSelectedIdsToLimit();

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openAutoBalance === 'function') {
    const resolveScopeDays = (scopeName: PlannerAutoBalanceScope): string[] => {
      if (scopeName === 'today') return scopeTodayDays;
      if (scopeName === 'next3days') return scopeNext3Days;
      return scopeWeekDays;
    };

    const runSimulation = ({
      scope: nextScope,
      selectedIds: nextSelectedIds,
      meetingBufferEnabled: nextBuffer,
    }: {
      scope: PlannerAutoBalanceScope;
      selectedIds: string[];
      meetingBufferEnabled: boolean;
    }) => {
      const selectedSet = new Set(nextSelectedIds || []);
      const checkedTodos = allCandidateTodos.filter(td => selectedSet.has(td.id));
      const assignments = PlannerScheduler.simulateSchedule({
        candidateTodos: checkedTodos,
        targetDays: resolveScopeDays(nextScope),
        bufferRatio: nextBuffer ? 0.3 : 0,
        options: { futureOnly: true, now }
      });
      return assignments.map(a => ({
        todoId: a.todo.id,
        date: a.date,
        startTime: a.startTime,
        endTime: a.endTime
      }));
    };

    dialogsBridge.openAutoBalance({
      todayStr,
      todayHasRemainingHours,
      initialScope: currentScope,
      initialLimit: currentLimit,
      initialBufferEnabled: meetingBufferEnabled,
      initialSelectedIds: Array.from(selectedTodoIds),
      candidates: allCandidateTodos.map(todo => {
        const quad = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(todo) : (todo.eisenhowerQuadrant || 'Q2');
        const quadColor = (typeof getQuadrantMeta === 'function' ? getQuadrantMeta(quad)?.color : '#3b82f6') || '#3b82f6';
        const taskTitle = typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || 'Task');
        const durationMins = Math.max(15, todo.durationMins || (typeof defaultPlannerDuration !== 'undefined' ? defaultPlannerDuration : 30));
        return {
          id: todo.id,
          title: taskTitle,
          quadrant: quad,
          quadColor,
          durationMins
        };
      }),
      simulate: runSimulation,
      onApply: async ({ scope: nextScope, selectedIds: nextSelectedIds, meetingBufferEnabled: nextBuffer }) => {
        const selectedSet = new Set(nextSelectedIds || []);
        const checkedTodos = allCandidateTodos.filter(td => selectedSet.has(td.id));
        const activeDays = resolveScopeDays(nextScope);
        const simulatedAssignments = PlannerScheduler.simulateSchedule({
          candidateTodos: checkedTodos,
          targetDays: activeDays,
          bufferRatio: nextBuffer ? 0.3 : 0,
          options: { futureOnly: true, now }
        });
        await PlannerScheduler.applyAssignments(simulatedAssignments, activeDays);
      }
    });
  }
}

paWin().openPlannerAutoBalanceModal = openPlannerAutoBalanceModal;

async function triggerPlannerAutoBalance(): Promise<void> {
  const getDaysFn = (typeof window !== 'undefined' && typeof paWin().getPlannerDaysToDisplay === 'function')
    ? paWin().getPlannerDaysToDisplay
    : (typeof getPlannerDaysToDisplay === 'function' ? getPlannerDaysToDisplay : null);
  const activeDays = getDaysFn ? getDaysFn().map(d => formatLocalDateValue(d)) : [];
  const todayStr = typeof formatLocalDateValue === 'function' ? formatLocalDateValue(new Date()) : new Date().toISOString().slice(0, 10);
  const futureActiveDays = activeDays.filter(d => d >= todayStr);

  if (activeDays.length > 0 && futureActiveDays.length === 0) {
    toast(t('planner.noFutureSlotsInView') || 'Cannot schedule in the past. Please navigate to today or a future date.', true);
    return;
  }

  openPlannerAutoBalanceModal();
}
paWin().triggerPlannerAutoBalance = triggerPlannerAutoBalance;

function duplicatePlannerSelectedEvent(): void {
  if (!selectedPlannerEventId) return;
  const evt = plannerEvents.find(e => e.id === selectedPlannerEventId);
  if (!evt) return;
  pushPlannerUndoState('Duplicate event');
  const clone = JSON.parse(JSON.stringify(evt)) as PlannerEventItem;
  clone.id = 'evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  clone.title = t('planner.copyTitle', { title: clone.title || t('planner.event') });
  delete clone.recurrenceRule;
  delete clone.recurrenceId;
  delete clone.recurrenceExceptions;

  const rawStart = timeToMinutes(clone.startTime);
  const startMin = isNaN(rawStart) ? 540 : rawStart; // 0 is midnight, not a missing time
  const endMin = timeToMinutes(clone.endTime) || startMin + 30;
  const dur = Math.max(15, endMin - startMin);
  const newStart = Math.min(1440 - dur, endMin);
  clone.startTime = minutesToTime(newStart);
  clone.endTime = minutesToTime(newStart + dur);

  addPlannerEvents(clone);
  selectedPlannerEventId = clone.id;
  void savePlanner();
  renderPlanner();
  toast(t('planner.eventDuplicated') || 'Event duplicated (Cmd+D)');
}

function nudgePlannerSelectedEventTime(deltaMins: number): void {
  if (!selectedPlannerEventId) return;
  const evt = plannerEvents.find(e => e.id === selectedPlannerEventId);
  if (!evt) return;
  pushPlannerUndoState('Nudge time');
  const rawStart = timeToMinutes(evt.startTime);
  const startMins = isNaN(rawStart) ? 540 : rawStart; // 0 is midnight, not a missing time
  const rawEnd = timeToMinutes(evt.endTime) || 1440;
  const isOvernight = rawEnd < startMins;
  const dur = isOvernight ? rawEnd + 1440 - startMins : (rawEnd - startMins || 30);

  const newStart = Math.max(0, Math.min(isOvernight ? 1439 : 1440 - dur, startMins + deltaMins));
  const newEnd = newStart + dur;
  evt.startTime = minutesToTime(newStart);
  evt.endTime = minutesToTime(newEnd > 1440 ? newEnd - 1440 : newEnd);

  void savePlanner();
  renderPlanner();
}

function recordPlannerSeriesMoveException(evt: PlannerEventItem | null | undefined, prevDate: string, newDate: string): void {
  if (!evt || !prevDate || !newDate || prevDate === newDate) return;
  const seriesRecId = evt.recurrenceId || '';
  if (!seriesRecId && !evt.recurrenceRule) return;

  const parseFn: (s: string) => Date | null = typeof parseLocalDateValue === 'function'
    ? parseLocalDateValue
    : (typeof window !== 'undefined' && typeof paWin().parseLocalDateValue === 'function' ? paWin().parseLocalDateValue! : ((s: string) => new Date(s)));

  // If this event itself is the master parent holding recurrenceRule
  if (evt.recurrenceRule) {
    if (!evt.recurrenceRule.startDate) {
      evt.recurrenceRule.startDate = prevDate;
    }
    if (evt.recurrenceRule.unit === 'week' && (!Array.isArray(evt.recurrenceRule.weekdays) || evt.recurrenceRule.weekdays.length === 0)) {
      const prevD = parseFn(prevDate);
      if (prevD) {
        evt.recurrenceRule.weekdays = [prevD.getDay()];
      }
    }
    if (!Array.isArray(evt.recurrenceExceptions)) {
      evt.recurrenceExceptions = [];
    }
    if (typeof shouldEventOccurOnDate === 'function' && shouldEventOccurOnDate(evt, prevDate)) {
      if (!evt.recurrenceExceptions.includes(prevDate)) {
        evt.recurrenceExceptions.push(prevDate);
      }
    }
    if (evt.recurrenceExceptions.includes(newDate)) {
      evt.recurrenceExceptions = evt.recurrenceExceptions.filter(d => d !== newDate);
    }
    return;
  }

  // Otherwise, find parent event in plannerEvents
  const parent = findPlannerSeriesRuleEvent(seriesRecId, prevDate);
  // A prep block shares the id of its call's series, but moving it does not change the dates of the calls
  if (parent && parent.recurrenceRule && (evt.type === 'prep') === (parent.type === 'prep')) {
    if (!parent.recurrenceRule.startDate) {
      parent.recurrenceRule.startDate = parent.date;
    }
    if (parent.recurrenceRule.unit === 'week' && (!Array.isArray(parent.recurrenceRule.weekdays) || parent.recurrenceRule.weekdays.length === 0)) {
      const parentD = parseFn(parent.date);
      if (parentD) {
        parent.recurrenceRule.weekdays = [parentD.getDay()];
      }
    }
    if (!Array.isArray(parent.recurrenceExceptions)) {
      parent.recurrenceExceptions = [];
    }
    if (typeof shouldEventOccurOnDate === 'function' && shouldEventOccurOnDate(parent, prevDate)) {
      if (!parent.recurrenceExceptions.includes(prevDate)) {
        parent.recurrenceExceptions.push(prevDate);
      }
    }
    if (parent.recurrenceExceptions.includes(newDate)) {
      parent.recurrenceExceptions = parent.recurrenceExceptions.filter(d => d !== newDate);
    }
  }
}

function shiftPlannerSelectedEventDay(daysOffset: number): void {
  if (!selectedPlannerEventId) return;
  const evt = plannerEvents.find(e => e.id === selectedPlannerEventId);
  if (!evt) return;
  pushPlannerUndoState('Shift day');
  const prevDate = evt.date;
  const d = parseLocalDateValue(evt.date);
  if (!d) return;
  d.setDate(d.getDate() + daysOffset);
  const newDate = formatLocalDateValue(d);
  evt.date = newDate;

  if (prevDate !== newDate) {
    recordPlannerSeriesMoveException(evt, prevDate, newDate);
  }

  // Shift linked prep blocks
  const prepEvents = (plannerEvents || []).filter(pe => pe && pe.prepForEventId === evt.id);
  prepEvents.forEach(pe => {
    const prevPrepDate = pe.date;
    pe.date = shiftPlannerPrepDate(prevPrepDate, prevDate, newDate);
    if (prevPrepDate !== pe.date) {
      recordPlannerSeriesMoveException(pe, prevPrepDate, pe.date);
    }
  });

  void savePlanner();
  renderPlanner();
}

function deletePlannerEventWithDissolve(eventId: string): void {
  const card = getPlannerEventCardElement(eventId);
  const isPrepOfDeleted = (e: PlannerEventItem): boolean => e.type === 'prep' && e.prepForEventId === eventId;
  const recordRecurrenceException = () => {
    const target = (plannerEvents || []).find(e => e && e.id === eventId);
    if (!target) return;
    if (target.recurrenceRule) {
      passOnPlannerSeriesRule(target);
    } else if (target.recurrenceId) {
      const parent = findPlannerSeriesRuleEvent(target.recurrenceId, target.date);
      if (parent && target.date && (target.type === 'prep') === (parent.type === 'prep')) {
        if (!Array.isArray(parent.recurrenceExceptions)) {
          parent.recurrenceExceptions = [];
        }
        if (!parent.recurrenceExceptions.includes(target.date)) {
          parent.recurrenceExceptions.push(target.date);
        }
      }
    }
  };

  if (card) {
    addDissolvingPlannerEventId(eventId);
    setTimeout(() => {
      removeDissolvingPlannerEventId(eventId);
      pushPlannerUndoState('Delete event');
      recordRecurrenceException();
      setPlannerEvents(plannerEvents.filter(e => e.id !== eventId && !isPrepOfDeleted(e)));
      if (typeof selectedPlannerEventId !== 'undefined' && selectedPlannerEventId === eventId) selectedPlannerEventId = null;
      void savePlanner();
      renderPlanner();
      toast(t('planner.eventDeleted') || 'Event deleted');
    }, 220);
  } else {
    pushPlannerUndoState('Delete event');
    recordRecurrenceException();
    setPlannerEvents(plannerEvents.filter(e => e.id !== eventId && !isPrepOfDeleted(e)));
    if (typeof selectedPlannerEventId !== 'undefined' && selectedPlannerEventId === eventId) selectedPlannerEventId = null;
    void savePlanner();
    renderPlanner();
  }
}

function pushPlannerUndoState(actionDescription = 'Planner change'): void {
  if (_plannerUndoStack.length >= 30) _plannerUndoStack.shift();
  _plannerUndoStack.push({
    description: actionDescription,
    events: JSON.parse(JSON.stringify(plannerEvents || [])) as PlannerEventItem[]
  });
  _plannerRedoStack.length = 0;
}

function undoPlannerAction(): void {
  if (!_plannerUndoStack.length) {
    toast(t('planner.nothingToUndo') || 'Nothing to undo');
    return;
  }
  _plannerRedoStack.push({
    events: JSON.parse(JSON.stringify(plannerEvents || [])) as PlannerEventItem[]
  });
  const prev = _plannerUndoStack.pop()!;
  setPlannerEvents(prev.events);
  void savePlanner();
  renderPlanner();
  toast((t('planner.undoneAction') || 'Undone: {action}').replace('{action}', prev.description));
}

function redoPlannerAction(): void {
  if (!_plannerRedoStack.length) {
    toast(t('planner.nothingToRedo') || 'Nothing to redo');
    return;
  }
  _plannerUndoStack.push({
    description: t('planner.shortcutRedo'),
    events: JSON.parse(JSON.stringify(plannerEvents || [])) as PlannerEventItem[]
  });
  const next = _plannerRedoStack.pop()!;
  setPlannerEvents(next.events);
  void savePlanner();
  renderPlanner();
  toast(t('planner.redoneAction') || 'Action redone');
}

function detectVideoCallUrl(event: PlannerEventItem | null | undefined): string | null {
  if (!event) return null;
  const text = `${event.title || ''} ${event.description || ''}`;
  const match = text.match(/(https?:\/\/[^\s<"']*(?:zoom\.us|teams\.microsoft\.com|meet\.google\.com|webex\.com|jitsi\.org)[^\s<"']*)/i);
  return match ? match[1] : null;
}

function setPlannerEventDuration(eventId: string, durationMins: number): void {
  const evt = plannerEvents.find(e => e.id === eventId);
  if (!evt) return;
  pushPlannerUndoState('Change duration');
  const startMin = timeToMinutes(evt.startTime);
  const endMin = Math.min(1440, startMin + durationMins);
  evt.endTime = minutesToTime(endMin);
  void savePlanner();
  renderPlanner();
  toast((t('planner.durationUpdated') || 'Duration set to {mins}m').replace('{mins}', String(durationMins)));
}

function setPlannerEventType(eventId: string, newType: string): void {
  const evt = plannerEvents.find(e => e.id === eventId);
  if (!evt) return;
  pushPlannerUndoState('Change event type');
  evt.type = newType;
  void savePlanner();
  renderPlanner();
  toast(t('planner.typeUpdated') || 'Event category updated');
}

function togglePlannerCategoryFilter(type: string): void {
  if (_plannerCategoryFilters.has(type)) {
    _plannerCategoryFilters.delete(type);
  } else {
    _plannerCategoryFilters.add(type);
  }
  renderPlanner();
}

function togglePlannerQuietHours(): void {
  _plannerQuietHoursCollapsed = !_plannerQuietHoursCollapsed;
  renderPlanner();
}

function openPlannerShortcutsModal(): void {
  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openShortcuts === 'function') {
    dialogsBridge.openShortcuts();
  }
}

function unescapeICSValue(val: string): string {
  if (!val) return '';
  return val.replace(/\\([,;\\nN])/g, (_, ch: string) => (ch.toLowerCase() === 'n' ? '\n' : ch)).trim();
}

function parseDateTimeInTimezone(dateStr: string, timeStr: string, timeZone: string | null | undefined): Date | null {
  const gFn = typeof globalThis !== 'undefined' ? paGlobal().parseDateTimeInTimezone : undefined;
  if (typeof gFn === 'function' && gFn !== parseDateTimeInTimezone) {
    const res = gFn(dateStr, timeStr, timeZone);
    if (res) return res;
  }
  if (!timeZone || typeof timeZone !== 'string') return null;
  const cleanTz = WINDOWS_TIMEZONES[timeZone.trim()] || timeZone.trim();
  if (!cleanTz || !dateStr || !timeStr) return null;

  if (/^(UTC|GMT|Z)$/i.test(cleanTz)) {
    const d = new Date(dateStr + 'T' + timeStr + (timeStr.length === 5 ? ':00' : '') + 'Z');
    return isNaN(d.getTime()) ? null : d;
  }

  const offsetMatch = cleanTz.match(/^([+-])(\d{1,2})(?::?(\d{2}))?$/) || cleanTz.match(/^UTC([+-]\d{1,2}(?::?\d{2})?)$/i);
  if (offsetMatch) {
    let sign: string | undefined;
    let hours: string | undefined;
    let mins: string | undefined;
    if (offsetMatch[1] && offsetMatch[2]) {
      sign = offsetMatch[1];
      hours = offsetMatch[2].padStart(2, '0');
      mins = (offsetMatch[3] || '00').padStart(2, '0');
    } else {
      const rest = offsetMatch[1] || offsetMatch[0];
      const m = rest.match(/([+-])(\d{1,2})(?::?(\d{2}))?/);
      if (m) {
        sign = m[1];
        hours = m[2].padStart(2, '0');
        mins = (m[3] || '00').padStart(2, '0');
      }
    }
    if (sign && hours && mins) {
      const d = new Date(dateStr + 'T' + timeStr + (timeStr.length === 5 ? ':00' : '') + sign + hours + ':' + mins);
      return isNaN(d.getTime()) ? null : d;
    }
  }

  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [h, min] = timeStr.split(':').map(Number);
    let guessMs = Date.UTC(y, m - 1, d, h, min, 0);
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: cleanTz,
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
      hour12: false
    });
    for (let i = 0; i < 3; i++) {
      const parts = dtf.formatToParts(new Date(guessMs));
      const p: Record<string, string> = {};
      parts.forEach(pt => { p[pt.type] = pt.value; });
      const tzH = p.hour === '24' ? 0 : Number(p.hour);
      const tzDateInMs = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), tzH, Number(p.minute), Number(p.second));
      const diff = Date.UTC(y, m - 1, d, h, min, 0) - tzDateInMs;
      if (diff === 0) break;
      guessMs += diff;
    }
    const finalDate = new Date(guessMs);
    return isNaN(finalDate.getTime()) ? null : finalDate;
  } catch {
    return null;
  }
}

interface ConvertedEventTime {
  date: string;
  startTime: string;
  endTime: string | null;
  duration: number | null;
  converted: boolean;
  timestamp?: number;
}

function convertEventToLocalTime(
  dateStr: string,
  startTimeStr: string,
  endTimeStr: string | null,
  timezoneStr: string | null | undefined,
  durationMins: number | null = null,
): ConvertedEventTime {
  const gFn = typeof globalThis !== 'undefined' ? paGlobal().convertEventToLocalTime : undefined;
  if (typeof gFn === 'function' && gFn !== convertEventToLocalTime) {
    const res = gFn(dateStr, startTimeStr, endTimeStr, timezoneStr, durationMins);
    if (res) return res;
  }
  if (!timezoneStr || !dateStr || !startTimeStr) {
    return { date: dateStr, startTime: startTimeStr, endTime: endTimeStr, duration: durationMins, converted: false };
  }

  const startDate = parseDateTimeInTimezone(dateStr, startTimeStr, timezoneStr);
  if (!startDate) {
    return { date: dateStr, startTime: startTimeStr, endTime: endTimeStr, duration: durationMins, converted: false };
  }

  const pad = (n: number) => String(n).padStart(2, '0');
  const localDate = `${startDate.getFullYear()}-${pad(startDate.getMonth() + 1)}-${pad(startDate.getDate())}`;
  const localStartTime = `${pad(startDate.getHours())}:${pad(startDate.getMinutes())}`;

  let localEndTime = endTimeStr;
  let dur = durationMins;

  if (endTimeStr) {
    let endSourceDate = dateStr;
    const [sh, sm] = startTimeStr.split(':').map(Number);
    const [eh, em] = endTimeStr.split(':').map(Number);
    if (eh < sh || (eh === sh && em < sm)) {
      const [sy, sM, sd] = dateStr.split('-').map(Number);
      const nextDay = new Date(Date.UTC(sy, sM - 1, sd + 1));
      endSourceDate = nextDay.toISOString().slice(0, 10);
    }
    const endDate = parseDateTimeInTimezone(endSourceDate, endTimeStr, timezoneStr);
    if (endDate) {
      localEndTime = `${pad(endDate.getHours())}:${pad(endDate.getMinutes())}`;
      dur = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 60000));
    }
  } else if (dur) {
    const endDate = new Date(startDate.getTime() + dur * 60000);
    localEndTime = `${pad(endDate.getHours())}:${pad(endDate.getMinutes())}`;
  }

  return {
    date: localDate,
    startTime: localStartTime,
    endTime: localEndTime,
    duration: dur,
    converted: (localDate !== dateStr || localStartTime !== startTimeStr),
    timestamp: startDate.getTime()
  };
}

function parseICSDateTime(
  dtStr: string | undefined,
  tzid: string | null = null,
): { date: string; time: string; allDay: boolean; timezone?: string } | null {
  if (!dtStr) return null;
  const str = String(dtStr).trim();

  // 1. UTC ISO basic: 20260802T143000Z
  const utcMatch = str.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/i);
  if (utcMatch) {
    const year = parseInt(utcMatch[1], 10);
    const month = parseInt(utcMatch[2], 10) - 1;
    const day = parseInt(utcMatch[3], 10);
    const hour = parseInt(utcMatch[4], 10);
    const min = parseInt(utcMatch[5], 10);
    const sec = parseInt(utcMatch[6], 10);
    const dt = new Date(Date.UTC(year, month, day, hour, min, sec));
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return {
      date: `${y}-${m}-${d}`,
      time: `${hh}:${mm}`,
      allDay: false,
      timezone: 'UTC'
    };
  }

  // 2. Local floating date-time or timezone-qualified: 20260802T143000 or 20260802T1430
  const localMatch = str.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(?:(\d{2}))?$/i);
  if (localMatch) {
    const rawDate = `${localMatch[1]}-${localMatch[2]}-${localMatch[3]}`;
    const rawTime = `${localMatch[4]}:${localMatch[5]}`;
    if (tzid) {
      const conv = convertEventToLocalTime(rawDate, rawTime, null, tzid);
      if (conv && conv.date && conv.startTime) {
        return {
          date: conv.date,
          time: conv.startTime,
          allDay: false,
          timezone: tzid
        };
      }
    }
    return {
      date: rawDate,
      time: rawTime,
      allDay: false
    };
  }

  // 3. Date only (all-day event): 20260802
  const dateMatch = str.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateMatch) {
    return {
      date: `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`,
      time: '09:00',
      allDay: true
    };
  }

  return null;
}

if (typeof globalThis !== 'undefined') {
  paGlobal().parseDateTimeInTimezone = parseDateTimeInTimezone;
  paGlobal().convertEventToLocalTime = convertEventToLocalTime;
}
if (typeof window !== 'undefined') {
  paWin().parseDateTimeInTimezone = parseDateTimeInTimezone;
  paWin().convertEventToLocalTime = convertEventToLocalTime;
}

function inferPlannerEventType(summary: string | undefined, description: string | undefined): string {
  const text = `${summary || ''} ${description || ''}`.toLowerCase();
  if (/\b(ooo|out of office|vacation|holiday|leave|pto)\b/.test(text)) return 'ooo';
  if (/\b(prep|briefing|preparation)\b/.test(text)) return 'prep';
  if (/\b(call|sync|meeting|zoom|teams|meet|webex|conference|huddle|standup|1:1|demo)\b/.test(text)) return 'call';
  if (/\b(todo|task|action)\b/.test(text)) return 'todo';
  if (/\b(personal|lunch|gym|doctor|dentist|break|family|coffee)\b/.test(text)) return 'personal';
  return 'work';
}

/** The end of an all-day event is the day after its last one. */
function lastIcsDay(endDate: string): string {
  const day = parseLocalDateValue(endDate);
  if (!day) return endDate;
  day.setDate(day.getDate() - 1);
  return formatLocalDateValue(day);
}

function parseICSContent(icsText: string): PlannerEventItem[] {
  if (!icsText || typeof icsText !== 'string') return [];
  // RFC 5545 line unfolding: replace CRLF or LF followed by space or tab
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events: PlannerEventItem[] = [];
  let inEvent = false;
  let nestedDepth = 0; // inside an alarm, which has a description of its own
  let currentProps: Record<string, string> = {};

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (inEvent && /^BEGIN:/i.test(line)) {
      nestedDepth++;
      continue;
    }
    if (nestedDepth > 0) {
      if (/^END:/i.test(line)) nestedDepth--;
      continue;
    }

    if (line.toUpperCase() === 'BEGIN:VEVENT') {
      inEvent = true;
      currentProps = {};
      continue;
    }

    if (line.toUpperCase() === 'END:VEVENT') {
      if (inEvent) {
        inEvent = false;
        const summary = currentProps['SUMMARY'] || (t('planner.importedEvent') || 'Imported Event');
        const dtStartRaw = currentProps['DTSTART'];
        const dtEndRaw = currentProps['DTEND'];
        const dtStartTzid = currentProps['DTSTART_TZID'] || currentProps['TZID'];
        const dtEndTzid = currentProps['DTEND_TZID'] || currentProps['TZID'] || dtStartTzid;
        const description = currentProps['DESCRIPTION'] || '';
        const location = currentProps['LOCATION'] || '';
        const uid = currentProps['UID'] || '';

        const startParsed = parseICSDateTime(dtStartRaw, dtStartTzid);
        if (startParsed) {
          const endParsed = parseICSDateTime(dtEndRaw, dtEndTzid);
          const startTime = startParsed.allDay ? '09:00' : startParsed.time;
          let endTime = '17:00';

          if (startParsed.allDay) {
            endTime = '17:00';
          } else if (endParsed && endParsed.date > startParsed.date) {
            endTime = '23:59'; // a block belongs to one day
          } else if (endParsed && endParsed.time && endParsed.time !== startTime) {
            endTime = endParsed.time;
          } else {
            const startMins = typeof timeToMinutes === 'function' ? timeToMinutes(startTime) : 540;
            const endMins = Math.min(1439, startMins + (parsePlannerDuration(currentProps['DURATION'], 60) || 60));
            const h = String(Math.floor(endMins / 60)).padStart(2, '0');
            const m = String(endMins % 60).padStart(2, '0');
            endTime = `${h}:${m}`;
          }

          const evtType = inferPlannerEventType(summary, description);
          const newEvt: PlannerEventItem = {
            id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
            title: summary,
            date: startParsed.date,
            startTime: startTime,
            endTime: endTime,
            type: evtType,
            description: description,
            location: location,
            allDay: startParsed.allDay || false,
            ...(startParsed.allDay && endParsed && lastIcsDay(endParsed.date) > startParsed.date ? { endDate: lastIcsDay(endParsed.date) } : {}),
            icsUid: uid,
            ...(startParsed.timezone ? { timezone: startParsed.timezone } : {})
          };
          events.push(newEvt);
        }
      }
      continue;
    }

    if (inEvent) {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const keyPart = line.substring(0, colonIdx);
        const valPart = line.substring(colonIdx + 1);
        const keyName = keyPart.split(';')[0].trim().toUpperCase();
        currentProps[keyName] = unescapeICSValue(valPart);
        const tzidMatch = keyPart.match(/TZID=([^;:]+)/i);
        if (tzidMatch) {
          currentProps[keyName + '_TZID'] = tzidMatch[1].replace(/["']/g, '').trim();
        }
      }
    }
  }

  return events;
}

function importPlannerICS(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.ics,text/calendar';
  input.onchange = (evt: Event) => {
    const target = evt.target as HTMLInputElement | null;
    const file = target?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e: ProgressEvent<FileReader>) => {
      try {
        const text = e.target?.result;
        if (typeof text !== 'string' || !text) return;
        const parsedEvents = parseICSContent(text);
        if (!parsedEvents.length) {
          toast(t('planner.icsNoEventsFound') || 'No valid events found in the ICS file', true);
          return;
        }

        const events = [...plannerEvents];
        let importedCount = 0;
        let skippedCount = 0;

        pushPlannerUndoState('Import ICS');

        parsedEvents.forEach(newEvent => {
          const isDuplicate = events.some(existing =>
            existing.date === newEvent.date &&
            existing.startTime === newEvent.startTime &&
            existing.endTime === newEvent.endTime &&
            String(existing.title || '').trim().toLowerCase() === String(newEvent.title || '').trim().toLowerCase()
          );

          if (isDuplicate) {
            skippedCount++;
          } else {
            events.push(newEvent);
            importedCount++;
          }
        });

        if (importedCount > 0) {
          setPlannerEvents(events);
          void savePlanner();
          renderPlanner();
        }

        const msgTemplate = t('planner.icsImportedCount') || 'Imported {count} event(s) into Planner ({skipped} duplicates skipped)';
        const msg = msgTemplate
          .replace('{count}', String(importedCount))
          .replace('{skipped}', String(skippedCount));
        toast(msg);
      } catch (err: unknown) {
        console.error('Failed to import ICS:', err);
        const errTemplate = t('planner.icsImportFailed') || 'Failed to import ICS file: {error}';
        const msg = err instanceof Error ? err.message : String(err ?? '');
        toast(errTemplate.replace('{error}', msg), true);
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

function exportPlannerWeekToICS(): void {
  try {
    const daysToDisplay = getPlannerDaysToDisplay().map(d => formatLocalDateValue(d));
    const eventsToExport = plannerEvents.filter(e => daysToDisplay.includes(e.date));

    let icsContent = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Secretary App//Planner//EN\r\nCALSCALE:GREGORIAN\r\n";
    eventsToExport.forEach(evt => {
      const linkedTodo = (evt.todoId && typeof getTodoById === 'function') ? getTodoById(evt.todoId) : null;
      const qPrefix = (linkedTodo && typeof getTodoQuadrant === 'function') ? `[${getTodoQuadrant(linkedTodo)}] ` : '';
      const escapeIcs = (text: string): string => text.replace(/[\\;,]/g, '\\$&');
      const summaryStr = escapeIcs((qPrefix + (evt.title || 'Event')).replace(/\r|\n/g, ' '));
      const descStr = escapeIcs(String(evt.description || linkedTodo?.context || '')).replace(/\r\n|\r|\n/g, '\\n');

      icsContent += `BEGIN:VEVENT\r\nUID:${evt.id}@secretary\r\nSUMMARY:${summaryStr}\r\n`;
      if (descStr) icsContent += `DESCRIPTION:${descStr}\r\n`;

      if (evt.allDay || !evt.startTime) {
        const dtDate = (evt.date || '').replace(/-/g, '');
        const dayAfter = parseLocalDateValue(String(evt.endDate || '') > evt.date ? String(evt.endDate) : evt.date);
        if (dayAfter) dayAfter.setDate(dayAfter.getDate() + 1);
        const dtEndDate = dayAfter ? formatLocalDateValue(dayAfter).replace(/-/g, '') : dtDate;
        icsContent += `DTSTART;VALUE=DATE:${dtDate}\r\nDTEND;VALUE=DATE:${dtEndDate}\r\n`;
      } else {
        const dtStart = (evt.date || '').replace(/-/g, '') + 'T' + (evt.startTime || '09:00').replace(':', '') + '00';
        const dtEnd = (evt.date || '').replace(/-/g, '') + 'T' + (evt.endTime || '09:30').replace(':', '') + '00';
        icsContent += `DTSTART:${dtStart}\r\nDTEND:${dtEnd}\r\n`;
      }
      icsContent += "END:VEVENT\r\n";
    });
    icsContent += "END:VCALENDAR\r\n";

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `planner-export-${daysToDisplay[0]}-to-${daysToDisplay[daysToDisplay.length - 1]}.ics`;
    link.click();
    toast(t('planner.icsExported') || 'Calendar exported to ICS');
  } catch (err: unknown) {
    console.error('Failed to export ICS:', err);
    const msg = err instanceof Error ? err.message : String(err ?? '');
    toast(t('sync.exportFailed') + ': ' + msg, true);
  }
}

function closePlannerMoreDropdown(): void {
  if (typeof window !== 'undefined' && typeof _plannerDialogsBridge?.closeMoreDropdown === 'function') {
    _plannerDialogsBridge.closeMoreDropdown();
  }
}

function closePlannerICSDropdown(): void {
  closePlannerMoreDropdown();
}

function togglePlannerMoreDropdown(event?: Event | null): void {
  if (event) event.stopPropagation();
  const btn = (event?.currentTarget as HTMLElement | null | undefined) || getPlannerMoreButtonElement();
  if (!btn) return;
  const rect = btn.getBoundingClientRect();

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.toggleMoreDropdown === 'function') {
    dialogsBridge.toggleMoreDropdown({
      top: rect.bottom + 4,
      left: Math.max(8, Math.min(window.innerWidth - 230, rect.left)),
      anchorId: btn.id || 'planner-more-menu-btn'
    });
  }
}

function togglePlannerICSDropdown(event?: Event | null): void {
  togglePlannerMoreDropdown(event);
}

function getPlannerWeeklyStats(): { totalHours: string; callHours: string; workHours: string; prepHours: string } {
  const daysToDisplay = getPlannerDaysToDisplay().map(d => formatLocalDateValue(d));
  const weekEvents = (plannerEvents || []).filter(e => daysToDisplay.includes(e.date));
  let totalMins = 0;
  let callMins = 0;
  let workMins = 0;
  let prepMins = 0;

  weekEvents.forEach(e => {
    const dur = Math.max(0, timeToMinutes(e.endTime) - timeToMinutes(e.startTime));
    totalMins += dur;
    if (e.type === 'call' || e.type === 'sync') callMins += dur;
    else if (e.type === 'work' || e.type === 'todo') workMins += dur;
    else if (e.type === 'prep') prepMins += dur;
  });

  return {
    totalHours: (totalMins / 60).toFixed(1),
    callHours: (callMins / 60).toFixed(1),
    workHours: (workMins / 60).toFixed(1),
    prepHours: (prepMins / 60).toFixed(1)
  };
}


function refreshOverlayPlannerBlocksIfOpen(): void {
  if (typeof _renderPlannerBlocksForNote !== 'function') return;
  if (typeof currentNote === 'undefined' || !currentNote) return;
  if (!isNoteEditOverlayOpen()) return;
  _renderPlannerBlocksForNote(currentNote.id || '');
  if (typeof renderInspectorPanel === 'function') {
    const inspector = getInspectorPanelElement();
    if (inspector && inspector.style.display !== 'none') {
      Promise.resolve(renderInspectorPanel()).catch(() => {});
    }
  }
}

function normalizePlannerEventsStrict(events: PlannerEventItem[]): { events: PlannerEventItem[]; mutated: boolean } {
  const source = Array.isArray(events) ? events : [];
  const normalized: PlannerEventItem[] = source.map(e => ({ ...(e || {}) }));
  let mutated = false;

  const validTypes = new Set(['call', 'sync', 'prep', 'todo', 'work', 'ooo', 'custom', 'personal']);
  normalized.forEach(event => {
    const rawType = String(event.type || '').trim().toLowerCase();
    if (!validTypes.has(rawType)) {
      event.type = (typeof inferPlannerEventType === 'function')
        ? inferPlannerEventType(event.title, event.context || event.description || '')
        : (rawType === 'event' ? 'call' : 'work');
      mutated = true;
    } else if (event.type !== rawType) {
      event.type = rawType;
      mutated = true;
    }
  });

  const getPrepAnchorId = (event: PlannerEventItem | null | undefined): string => {
    if (!event) return '';
    const type = String(event.type || '').toLowerCase();
    if (type === 'prep') return String(event.prepForEventId || '').trim();
    if (type === 'call' || type === 'sync') return String(event.id || '').trim();
    return '';
  };

  const sharesPrepFamily = (a: PlannerEventItem, b: PlannerEventItem): boolean => {
    const aAnchor = getPrepAnchorId(a);
    const bAnchor = getPrepAnchorId(b);
    return !!aAnchor && !!bAnchor && aAnchor === bAnchor;
  };

  const noteDateById = new Map<string, string>(
    (Array.isArray(manifest) ? manifest : [])
      .filter((n): n is { id: string; date?: string } => Boolean(n && n.id))
      .map(n => [n.id, String(n.date || '').trim()])
  );

  const dayDistance = (eventDate: string, noteDate: string): number => {
    const a = parseLocalDateValue(eventDate || '');
    const b = parseLocalDateValue(noteDate || '');
    if (!a || !b || Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return Number.POSITIVE_INFINITY;
    const ms = Math.abs(a.getTime() - b.getTime());
    return Math.round(ms / 86400000); // the day the clocks go forward has 23 hours
  };

  const sortCandidateNoteIds = (ids: string[], eventDate: string, preferredId = ''): string[] => {
    return ids.slice().sort((a, b) => {
      const aDist = dayDistance(eventDate, noteDateById.get(a) || '');
      const bDist = dayDistance(eventDate, noteDateById.get(b) || '');
      if (aDist !== bDist) return aDist - bDist;
      if (preferredId) {
        if (a === preferredId && b !== preferredId) return -1;
        if (b === preferredId && a !== preferredId) return 1;
      }
      const aDate = noteDateById.get(a) || '';
      const bDate = noteDateById.get(b) || '';
      const dateCmp = bDate.localeCompare(aDate);
      if (dateCmp !== 0) return dateCmp;
      return a.localeCompare(b);
    });
  };

  const clearPrimaryForEvent = (event: PlannerEventItem, noteIdToClear: string): void => {
    if (!event) return;
    const beforePrimary = String(event.noteId || '');
    const nextLinked = normalizePlannerLinkedNoteIds(event.linkedNoteIds || []).filter(id => id !== noteIdToClear);
    if (beforePrimary) {
      event.noteId = '';
      mutated = true;
    }
    if (JSON.stringify(nextLinked) !== JSON.stringify(event.linkedNoteIds || [])) {
      event.linkedNoteIds = nextLinked;
      mutated = true;
    }
  };

  // Pass 1: normalize shape + pick a single primary note candidate per bloc by date.
  normalized.forEach(event => {
    const rawPrimary = String(event.noteId || '').trim();
    const rawLinked = normalizePlannerLinkedNoteIds(event.linkedNoteIds || []);

    if (!rawPrimary) {
      if (rawLinked.length === 0) {
        if (event.noteId || (Array.isArray(event.linkedNoteIds) && event.linkedNoteIds.length > 0)) mutated = true;
        event.noteId = '';
        event.linkedNoteIds = [];
      } else if (JSON.stringify(rawLinked) !== JSON.stringify(event.linkedNoteIds || [])) {
        event.noteId = '';
        event.linkedNoteIds = rawLinked;
        mutated = true;
      } else {
        event.noteId = '';
      }
      return;
    }

    const candidates = normalizePlannerLinkedNoteIds([rawPrimary, ...rawLinked]);

    if (candidates.length === 0) {
      if (rawPrimary || (Array.isArray(event.linkedNoteIds) && event.linkedNoteIds.length > 0)) mutated = true;
      event.noteId = '';
      event.linkedNoteIds = [];
      return;
    }

    const sorted = sortCandidateNoteIds(candidates, event.date || '', rawPrimary);
    const chosenPrimary = sorted[0] || '';
    const nextLinked = chosenPrimary
      ? normalizePlannerLinkedNoteIds([chosenPrimary, ...sorted.filter(id => id !== chosenPrimary)], chosenPrimary)
      : normalizePlannerLinkedNoteIds(sorted);

    if (event.noteId !== chosenPrimary) {
      event.noteId = chosenPrimary;
      mutated = true;
    }
    if (JSON.stringify(nextLinked) !== JSON.stringify(event.linkedNoteIds || [])) {
      event.linkedNoteIds = nextLinked;
      mutated = true;
    }
  });

  // Pass 1.5: keep prep and its parent call/sync on the same primary note when one side has it.
  normalized.forEach(event => {
    if (String(event?.type || '').toLowerCase() !== 'prep') return;
    const parentId = String(event.prepForEventId || '').trim();
    if (!parentId) return;
    const mainEv = normalized.find(e => String(e?.id || '').trim() === parentId);
    if (!mainEv) return;

    const prepNoteId = String(event.noteId || '').trim();
    const mainNoteId = String(mainEv.noteId || '').trim();
    const chosen = prepNoteId || mainNoteId;
    if (!chosen) return;

    if (prepNoteId !== chosen) {
      event.noteId = chosen;
      mutated = true;
    }
    if (mainNoteId !== chosen) {
      mainEv.noteId = chosen;
      mutated = true;
    }

    const nextPrepLinked = normalizePlannerLinkedNoteIds([chosen, ...(event.linkedNoteIds || [])], chosen);
    if (JSON.stringify(nextPrepLinked) !== JSON.stringify(event.linkedNoteIds || [])) {
      event.linkedNoteIds = nextPrepLinked;
      mutated = true;
    }

    const nextMainLinked = normalizePlannerLinkedNoteIds([chosen, ...(mainEv.linkedNoteIds || [])], chosen);
    if (JSON.stringify(nextMainLinked) !== JSON.stringify(mainEv.linkedNoteIds || [])) {
      mainEv.linkedNoteIds = nextMainLinked;
      mutated = true;
    }
  });

  // Pass 2: enforce strict uniqueness: a note can be primary for only one bloc.
  interface OwnerEntry {
    idx: number;
    event: PlannerEventItem;
    distance: number;
  }
  const ownerByNoteId = new Map<string, OwnerEntry>();
  const compareOwners = (curr: OwnerEntry, next: OwnerEntry): boolean => {
    if (next.distance !== curr.distance) return next.distance < curr.distance;
    const nextDate = next.event.date || '';
    const currDate = curr.event.date || '';
    if (nextDate !== currDate) return nextDate > currDate;
    const nextStart = next.event.startTime || '';
    const currStart = curr.event.startTime || '';
    if (nextStart !== currStart) return nextStart < currStart;
    return String(next.event.id || '').localeCompare(String(curr.event.id || '')) < 0;
  };

  normalized.forEach((event, idx) => {
    const noteId = String(event.noteId || '').trim();
    if (!noteId) return;
    const candidate: OwnerEntry = {
      idx,
      event,
      distance: dayDistance(event.date || '', noteDateById.get(noteId) || '')
    };

    const currentOwner = ownerByNoteId.get(noteId);
    if (!currentOwner) {
      ownerByNoteId.set(noteId, candidate);
      return;
    }

    if (sharesPrepFamily(currentOwner.event, candidate.event)) {
      return;
    }

    if (compareOwners(currentOwner, candidate)) {
      clearPrimaryForEvent(currentOwner.event, noteId);
      ownerByNoteId.set(noteId, candidate);
    } else {
      clearPrimaryForEvent(candidate.event, noteId);
    }
  });

  // Pass 3: final shape cleanup
  normalized.forEach(event => {
    const isCustom = String(event.type || '') === 'custom';
    const type = String(event.type || '').toLowerCase();
    const primary = isCustom ? '' : String(event.noteId || '').trim();
    const nextLinked = isCustom
      ? []
      : (primary
        ? normalizePlannerLinkedNoteIds(event.linkedNoteIds || [], primary)
        : normalizePlannerLinkedNoteIds(event.linkedNoteIds || []));

    const rawPrimaryTodo = String(event.todoId || '').trim();
    const rawLinkedTodos = normalizePlannerLinkedTodoIds(event.linkedTodoIds || []);
    let nextPrimaryTodo = rawPrimaryTodo;
    let nextLinkedTodos = rawLinkedTodos;

    if (type === 'todo') {
      nextLinkedTodos = normalizePlannerLinkedTodoIds(nextLinkedTodos.filter(id => id !== nextPrimaryTodo));
    } else if (type === 'call' || type === 'sync' || type === 'prep') {
      nextPrimaryTodo = '';
      nextLinkedTodos = normalizePlannerLinkedTodoIds(rawLinkedTodos.filter(id => id !== rawPrimaryTodo));
    } else {
      nextPrimaryTodo = '';
      nextLinkedTodos = [];
    }

    if (event.noteId !== primary) {
      event.noteId = primary;
      mutated = true;
    }
    if (JSON.stringify(nextLinked) !== JSON.stringify(event.linkedNoteIds || [])) {
      event.linkedNoteIds = nextLinked;
      mutated = true;
    }
    if ((event.todoId || '') !== nextPrimaryTodo) {
      event.todoId = nextPrimaryTodo;
      mutated = true;
    }
    if (JSON.stringify(nextLinkedTodos) !== JSON.stringify(event.linkedTodoIds || [])) {
      event.linkedTodoIds = nextLinkedTodos;
      mutated = true;
    }
  });

  // Recurrence normalization and healing pass
  const recurringParents = normalized.filter(e => e && e.recurrenceRule);
  for (const parent of recurringParents) {
    if (!parent.recurrenceId) {
      parent.recurrenceId = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      mutated = true;
    }
    for (const other of normalized) {
      if (!other || other.id === parent.id) continue;
      if (!other.recurrenceId && other.type === parent.type && other.title === parent.title && typeof shouldEventOccurOnDate === 'function' && shouldEventOccurOnDate(parent, other.date)) {
        other.recurrenceId = parent.recurrenceId;
        mutated = true;
      }
      if (other.type === 'prep' && !other.recurrenceId) {
        if (other.prepForEventId === parent.id || (parent.recurrenceId && normalized.some(occ => occ.recurrenceId === parent.recurrenceId && occ.id === other.prepForEventId))) {
          other.recurrenceId = parent.recurrenceId;
          mutated = true;
        }
      }
    }
  }

  return { events: normalized, mutated };
}


// Load planner data from disk
async function loadPlanner(): Promise<void> {
  const load = StorageAPI.startLoad?.();
  if (typeof plannerLoadState !== 'undefined') {
    plannerLoadState = 'loading';
  } else if (typeof window !== 'undefined') {
    paWin().plannerLoadState = 'loading';
  }
  refreshOverlayPlannerBlocksIfOpen();
  try {
    if (await StorageAPI.hasPlanner()) {
      const data = await StorageAPI.readPlanner();
      if (StorageAPI.isLoadOutdated?.(load)) return;
      const result = normalizePlannerEventsStrict(data?.events || []);
      setPlannerEvents(result.events);
      StorageAPI.allowListSaves?.('planner', load, { events: plannerEvents });
      if (result.mutated && typeof StorageAPI.writePlanner === 'function') {
        await StorageAPI.writePlanner({ events: plannerEvents });
      }
    } else if (!StorageAPI.isLoadOutdated?.(load)) {
      setPlannerEvents([]);
    }
    if (StorageAPI.isLoadOutdated?.(load)) return;
    try {
      await loadPlannerProposals();
    } catch (propErr) {
      console.warn('Could not load planner proposals during planner load:', propErr);
    }
    if (StorageAPI.isLoadOutdated?.(load)) return;
    if (typeof plannerLoadState !== 'undefined') {
      plannerLoadState = 'ready';
    } else if (typeof window !== 'undefined') {
      paWin().plannerLoadState = 'ready';
    }
  } catch (e) {
    if (StorageAPI.isLoadOutdated?.(load)) return;
    console.warn('Could not load planner.json, initializing empty:', e);
    setPlannerEvents([]);
    if (typeof plannerLoadState !== 'undefined') {
      plannerLoadState = 'error';
    } else if (typeof window !== 'undefined') {
      paWin().plannerLoadState = 'error';
    }
  } finally {
    StorageAPI.allowListSaves?.('planner', load);
    refreshOverlayPlannerBlocksIfOpen();
  }
}

// Save planner data to disk
async function savePlanner(): Promise<void> {
  try {
    _lastPlannerSelfSavedAt = Date.now();
    const result = normalizePlannerEventsStrict(plannerEvents);
    setPlannerEvents(result.events);
    const data = { events: plannerEvents };
    await Promise.race([
      StorageAPI.writePlanner(data),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout writing planner data')), 10000))
    ]);
    broadcastSync({ type: 'PLANNER_UPDATED' });
    if (typeof _renderPlannerBlocksForNote === 'function' && typeof currentNote !== 'undefined' && currentNote && currentNote.id) {
      if (isNoteEditOverlayOpen()) {
        _renderPlannerBlocksForNote(currentNote.id);
      }
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e ?? '');
    toast(t('common.saveFailed', { message: msg }), true);
  }
}
paWin().recordPlannerSeriesMoveException = recordPlannerSeriesMoveException;
paWin().togglePlannerMoreDropdown = togglePlannerMoreDropdown;
paWin().deletePlannerEventWithDissolve = deletePlannerEventWithDissolve;

export function installPlannerAutobalanceModule(): void {
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  if (typeof g._lastPlannerSelfSavedAt === 'undefined') g._lastPlannerSelfSavedAt = 0;
  if (typeof globalThis !== 'undefined' && typeof (globalThis as unknown as Record<string, unknown>)._lastPlannerSelfSavedAt === 'undefined') {
    (globalThis as unknown as Record<string, unknown>)._lastPlannerSelfSavedAt = g._lastPlannerSelfSavedAt;
  }
  const exportsObj: Record<string, unknown> = {
    PlannerScheduler,
    openPlannerAutoBalanceModal,
    triggerPlannerAutoBalance,
    duplicatePlannerSelectedEvent,
    nudgePlannerSelectedEventTime,
    recordPlannerSeriesMoveException,
    shiftPlannerSelectedEventDay,
    deletePlannerEventWithDissolve,
    pushPlannerUndoState,
    undoPlannerAction,
    redoPlannerAction,
    detectVideoCallUrl,
    setPlannerEventDuration,
    setPlannerEventType,
    togglePlannerCategoryFilter,
    togglePlannerQuietHours,
    openPlannerShortcutsModal,
    unescapeICSValue,
    parseDateTimeInTimezone,
    convertEventToLocalTime,
    parseICSDateTime,
    inferPlannerEventType,
    parseICSContent,
    importPlannerICS,
    exportPlannerWeekToICS,
    closePlannerMoreDropdown,
    closePlannerICSDropdown,
    togglePlannerMoreDropdown,
    togglePlannerICSDropdown,
    getPlannerWeeklyStats,
    refreshOverlayPlannerBlocksIfOpen,
    normalizePlannerEventsStrict,
    loadPlanner,
    savePlanner,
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
