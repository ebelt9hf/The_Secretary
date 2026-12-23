// @ts-nocheck
// Extracted companion module from js/app-planner.js (lines 49-1793)
// Replaces legacy `js/app-planner-autobalance.js`.
import { plannerDialogsStoreBridge } from '../store/plannerDialogsStore';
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
const _plannerDialogsBridge = plannerDialogsStoreBridge;
// ═══ Smart Planner Timeline Collision Detector & Auto-Balancing Engine ═══
const PlannerScheduler = {
  detectCollisions(dateStr, eventsList = plannerEvents) {
    if (!dateStr || !Array.isArray(eventsList)) return new Map();
    const dayEvents = eventsList.filter(e => e && e.date === dateStr && !e.allDay && e.startTime && e.endTime);
    const intervals = dayEvents.map(e => ({
      event: e,
      start: timeToMinutes(e.startTime),
      end: timeToMinutes(e.endTime)
    })).filter(it => it.start !== null && it.end !== null && it.end > it.start);

    const collisionMap = new Map();

    for (let i = 0; i < intervals.length; i++) {
      for (let j = i + 1; j < intervals.length; j++) {
        const a = intervals[i];
        const b = intervals[j];
        if (Math.max(a.start, b.start) < Math.min(a.end, b.end)) {
          if (!collisionMap.has(a.event.id)) collisionMap.set(a.event.id, []);
          if (!collisionMap.has(b.event.id)) collisionMap.set(b.event.id, []);
          collisionMap.get(a.event.id).push(b.event);
          collisionMap.get(b.event.id).push(a.event);
        }
      }
    }
    return collisionMap;
  },

  findAvailableGaps(dateStr, workStart = (typeof workStartTime !== 'undefined' ? workStartTime : '09:00'), workEnd = (typeof workEndTime !== 'undefined' ? workEndTime : '18:30'), eventsList = plannerEvents, options = {}) {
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

    const mergedBusy = [];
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

    const gaps = [];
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
  } = {}) {
    const dates = Array.isArray(targetDays) ? targetDays : (targetDays ? [targetDays] : []);
    if (!dates.length || !candidateTodos.length) return [];

    const allGaps = [];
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

    const assignments = [];
    let gapIdx = 0;

    for (const todo of candidateTodos) {
      const taskDuration = Math.max(15, todo.durationMins || (typeof defaultPlannerDuration !== 'undefined' ? defaultPlannerDuration : 30));

      while (gapIdx < allGaps.length) {
        const gap = allGaps[gapIdx];
        const remainingInGap = gap.usableDuration - gap.currentOffset;

        if (remainingInGap >= taskDuration) {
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
          if (gap.currentOffset + 15 > gap.usableDuration) {
            gapIdx++;
          }
          break;
        } else {
          gapIdx++;
        }
      }

      if (gapIdx >= allGaps.length) break;
    }

    return assignments;
  },

  async autoBalanceSchedule(targetDays, options = {}) {
    const dates = Array.isArray(targetDays) ? targetDays : (targetDays ? [targetDays] : []);
    if (!dates.length) {
      toast(t('planner.noFutureSlotsInView') || 'Cannot schedule in the past. Please navigate to today or a future date.', true);
      return 0;
    }

    const scheduledTodoIds = new Set(
      (plannerEvents || []).filter(e => e && e.todoId).map(e => String(e.todoId))
    );

    const candidateTodos = (typeof todosManifest !== 'undefined' ? todosManifest : []).filter(t => {
      if (!t || t.priority === 'Done' || (typeof isUserTask === 'function' && !isUserTask(t))) return false;
      if (scheduledTodoIds.has(String(t.id))) return false;
      if (typeof TaskGraphEngine !== 'undefined' && TaskGraphEngine.isBlocked(t.id)) return false;
      return true;
    }).sort((a, b) => {
      const quadRank = { Q1: 4, Q2: 3, Q3: 2, Q4: 1 };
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

  async applyAssignments(assignments, targetDates = []) {
    if (!assignments || !assignments.length) return 0;
    pushPlannerUndoState('Auto-balance schedule');

    const newEvents = assignments.map(item => {
      const todo = item.todo;
      return {
        id: 'evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        title: typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || 'Task'),
        date: item.date,
        startTime: item.startTime,
        endTime: item.endTime,
        todoId: todo.id,
        allDay: false,
        color: (typeof getQuadrantMeta === 'function' && typeof getTodoQuadrant === 'function' ? getQuadrantMeta(getTodoQuadrant(todo))?.color : '#3b82f6') || '#3b82f6'
      };
    });
    plannerEvents = [...plannerEvents, ...newEvents];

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

  async autoBalanceDaySchedule(dateStr, options = {}) {
    return this.autoBalanceSchedule([dateStr], options);
  }
};

window.PlannerScheduler = PlannerScheduler;

function openPlannerAutoBalanceModal() {
  const now = new Date();
  const todayStr = typeof formatLocalDateValue === 'function' ? formatLocalDateValue(now) : now.toISOString().slice(0, 10);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const workEndMins = timeToMinutes(typeof workEndTime !== 'undefined' ? workEndTime : '18:30') || 1110;
  const todayHasRemainingHours = nowMins + 15 < workEndMins;

  const activeWorkingDays = (typeof plannerWorkingDays !== 'undefined' && plannerWorkingDays.length > 0) ? plannerWorkingDays : [1, 2, 3, 4, 5];

  // Compute scopes
  function getNextWorkingDays(count, startFromDate) {
    const days = [];
    let curr = new Date(startFromDate);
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

  const getDaysFn = (typeof window !== 'undefined' && typeof window.getPlannerDaysToDisplay === 'function')
    ? window.getPlannerDaysToDisplay
    : (typeof getPlannerDaysToDisplay === 'function' ? getPlannerDaysToDisplay : null);
  const displayedDays = getDaysFn ? getDaysFn().map(d => formatLocalDateValue(d)) : [];
  const weekDays = displayedDays.filter(d => d >= todayStr);
  const scopeWeekDays = weekDays.length > 0 ? weekDays : scopeNext3Days;

  let currentScope = 'today';
  let currentLimit = 'top3';
  let meetingBufferEnabled = true;

  const scheduledTodoIds = new Set(
    (plannerEvents || []).filter(e => e && e.todoId).map(e => String(e.todoId))
  );

  const baseCandidateTodos = (typeof todosManifest !== 'undefined' ? todosManifest : []).filter(t => {
    if (!t || t.priority === 'Done' || (typeof isUserTask === 'function' && !isUserTask(t))) return false;
    if (scheduledTodoIds.has(String(t.id))) return false;
    if (typeof TaskGraphEngine !== 'undefined' && TaskGraphEngine.isBlocked(t.id)) return false;
    return true;
  });
  const filteredCandidateTodos = (typeof _filterTodosBySideQueryAndPriority === 'function')
    ? _filterTodosBySideQueryAndPriority(baseCandidateTodos)
    : baseCandidateTodos;

  const allCandidateTodos = filteredCandidateTodos.sort((a, b) => {
    const quadRank = { Q1: 4, Q2: 3, Q3: 2, Q4: 1 };
    const qA = quadRank[typeof getTodoQuadrant === 'function' ? getTodoQuadrant(a) : (a.eisenhowerQuadrant || 'Q2')] || 2;
    const qB = quadRank[typeof getTodoQuadrant === 'function' ? getTodoQuadrant(b) : (b.eisenhowerQuadrant || 'Q2')] || 2;
    return qB - qA;
  });

  const hasActiveSideFilter = (typeof _plannerSidePriorityFilter !== 'undefined' && _plannerSidePriorityFilter && _plannerSidePriorityFilter !== 'All') ||
    (typeof _plannerSideSearchQuery !== 'undefined' && Boolean(String(_plannerSideSearchQuery || '').trim()));
  if (hasActiveSideFilter) {
    currentLimit = 'all';
  }

  const selectedTodoIds = new Set();
  function syncSelectedIdsToLimit() {
    selectedTodoIds.clear();
    let candidatesToSelect = [];
    if (currentLimit === 'top3') {
      candidatesToSelect = allCandidateTodos.slice(0, 3);
    } else if (currentLimit === 'top5') {
      candidatesToSelect = allCandidateTodos.slice(0, 5);
    } else if (currentLimit === 'q1q2') {
      candidatesToSelect = allCandidateTodos.filter(t => {
        const q = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(t) : (t.eisenhowerQuadrant || 'Q2');
        return q === 'Q1' || q === 'Q2';
      });
    } else {
      candidatesToSelect = allCandidateTodos;
    }
    candidatesToSelect.forEach(t => selectedTodoIds.add(t.id));
  }
  syncSelectedIdsToLimit();

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openAutoBalance === 'function') {
    const resolveScopeDays = (scopeName) => {
      if (scopeName === 'today') return scopeTodayDays;
      if (scopeName === 'next3days') return scopeNext3Days;
      return scopeWeekDays;
    };

    const runSimulation = ({ scope: nextScope, selectedIds: nextSelectedIds, meetingBufferEnabled: nextBuffer }) => {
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

window.openPlannerAutoBalanceModal = openPlannerAutoBalanceModal;

async function triggerPlannerAutoBalance() {
  const getDaysFn = (typeof window !== 'undefined' && typeof window.getPlannerDaysToDisplay === 'function')
    ? window.getPlannerDaysToDisplay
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
window.triggerPlannerAutoBalance = triggerPlannerAutoBalance;

function duplicatePlannerSelectedEvent() {
  if (!selectedPlannerEventId) return;
  const evt = plannerEvents.find(e => e.id === selectedPlannerEventId);
  if (!evt) return;
  pushPlannerUndoState('Duplicate event');
  const clone = JSON.parse(JSON.stringify(evt));
  clone.id = 'evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  clone.title = (clone.title || 'Event') + ' (Copy)';
  delete clone.recurrenceRule;
  delete clone.recurrenceId;
  delete clone.recurrenceExceptions;
  
  const startMin = timeToMinutes(clone.startTime) || 540;
  const endMin = timeToMinutes(clone.endTime) || 570;
  const dur = Math.max(15, endMin - startMin);
  const newStart = Math.min(1440 - dur, endMin);
  clone.startTime = minutesToTime(newStart);
  clone.endTime = minutesToTime(newStart + dur);
  
  plannerEvents = [...plannerEvents, clone];
  selectedPlannerEventId = clone.id;
  savePlanner();
  renderPlanner();
  toast(t('planner.eventDuplicated') || 'Event duplicated (Cmd+D)');
}

function nudgePlannerSelectedEventTime(deltaMins) {
  if (!selectedPlannerEventId) return;
  const evt = plannerEvents.find(e => e.id === selectedPlannerEventId);
  if (!evt) return;
  pushPlannerUndoState('Nudge time');
  const startMins = timeToMinutes(evt.startTime) || 540;
  const endMins = timeToMinutes(evt.endTime) || 570;
  const dur = endMins - startMins;
  
  const newStart = Math.max(0, Math.min(1440 - dur, startMins + deltaMins));
  evt.startTime = minutesToTime(newStart);
  evt.endTime = minutesToTime(newStart + dur);
  
  savePlanner();
  renderPlanner();
}

function recordPlannerSeriesMoveException(evt, prevDate, newDate) {
  if (!evt || !prevDate || !newDate || prevDate === newDate) return;
  const seriesRecId = evt.recurrenceId || '';
  if (!seriesRecId && !evt.recurrenceRule) return;

  const parseFn = typeof parseLocalDateValue === 'function'
    ? parseLocalDateValue
    : (typeof window !== 'undefined' && typeof window.parseLocalDateValue === 'function' ? window.parseLocalDateValue : (s => new Date(s)));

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
  const parent = (plannerEvents || []).find(e => e && e.recurrenceId === seriesRecId && e.recurrenceRule);
  if (parent) {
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

function shiftPlannerSelectedEventDay(daysOffset) {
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
    pe.date = newDate;
    if (prevPrepDate !== newDate) {
      recordPlannerSeriesMoveException(pe, prevPrepDate, newDate);
    }
  });

  savePlanner();
  renderPlanner();
}

function deletePlannerEventWithDissolve(eventId) {
  const card = getPlannerEventCardElement(eventId);
  const recordRecurrenceException = () => {
    const target = (plannerEvents || []).find(e => e && e.id === eventId);
    if (!target) return;
    if (target.recurrenceRule) {
      const otherOcc = (plannerEvents || []).find(e => e && e.id !== target.id && e.recurrenceId === target.recurrenceId && e.type === target.type);
      if (otherOcc) {
        otherOcc.recurrenceRule = JSON.parse(JSON.stringify(target.recurrenceRule));
        if (!otherOcc.recurrenceRule.startDate) otherOcc.recurrenceRule.startDate = target.date;
        if (otherOcc.recurrenceRule.unit === 'week' && (!Array.isArray(otherOcc.recurrenceRule.weekdays) || otherOcc.recurrenceRule.weekdays.length === 0)) {
          const td = parseLocalDateValue(target.date);
          if (td) otherOcc.recurrenceRule.weekdays = [td.getDay()];
        }
        otherOcc.recurrenceExceptions = Array.from(new Set([...(target.recurrenceExceptions || []), target.date]));
      }
    } else if (target.recurrenceId) {
      const parent = (plannerEvents || []).find(e => e && e.recurrenceId === target.recurrenceId && e.recurrenceRule);
      if (parent && target.date) {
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
      plannerEvents = plannerEvents.filter(e => e.id !== eventId);
      if (typeof selectedPlannerEventId !== 'undefined' && selectedPlannerEventId === eventId) selectedPlannerEventId = null;
      savePlanner();
      renderPlanner();
      toast(t('planner.eventDeleted') || 'Event deleted');
    }, 220);
  } else {
    pushPlannerUndoState('Delete event');
    recordRecurrenceException();
    plannerEvents = plannerEvents.filter(e => e.id !== eventId);
    if (typeof selectedPlannerEventId !== 'undefined' && selectedPlannerEventId === eventId) selectedPlannerEventId = null;
    savePlanner();
    renderPlanner();
  }
}

function pushPlannerUndoState(actionDescription = 'Planner change') {
  if (_plannerUndoStack.length >= 30) _plannerUndoStack.shift();
  _plannerUndoStack.push({
    description: actionDescription,
    events: JSON.parse(JSON.stringify(plannerEvents || []))
  });
  _plannerRedoStack.length = 0;
}

function undoPlannerAction() {
  if (!_plannerUndoStack.length) {
    toast(t('planner.nothingToUndo') || 'Nothing to undo');
    return;
  }
  _plannerRedoStack.push({
    events: JSON.parse(JSON.stringify(plannerEvents || []))
  });
  const prev = _plannerUndoStack.pop();
  plannerEvents = prev.events;
  savePlanner();
  renderPlanner();
  toast((t('planner.undoneAction') || 'Undone: {action}').replace('{action}', prev.description));
}

function redoPlannerAction() {
  if (!_plannerRedoStack.length) {
    toast(t('planner.nothingToRedo') || 'Nothing to redo');
    return;
  }
  _plannerUndoStack.push({
    description: 'Redo',
    events: JSON.parse(JSON.stringify(plannerEvents || []))
  });
  const next = _plannerRedoStack.pop();
  plannerEvents = next.events;
  savePlanner();
  renderPlanner();
  toast(t('planner.redoneAction') || 'Action redone');
}

function detectVideoCallUrl(event) {
  if (!event) return null;
  const text = `${event.title || ''} ${event.description || ''}`;
  const match = text.match(/(https?:\/\/[^\s<"']*(?:zoom\.us|teams\.microsoft\.com|meet\.google\.com|webex\.com|jitsi\.org)[^\s<"']*)/i);
  return match ? match[1] : null;
}

function setPlannerEventDuration(eventId, durationMins) {
  const evt = plannerEvents.find(e => e.id === eventId);
  if (!evt) return;
  pushPlannerUndoState('Change duration');
  const startMin = timeToMinutes(evt.startTime);
  const endMin = Math.min(1440, startMin + durationMins);
  evt.endTime = minutesToTime(endMin);
  savePlanner();
  renderPlanner();
  toast((t('planner.durationUpdated') || 'Duration set to {mins}m').replace('{mins}', durationMins));
}

function setPlannerEventType(eventId, newType) {
  const evt = plannerEvents.find(e => e.id === eventId);
  if (!evt) return;
  pushPlannerUndoState('Change event type');
  evt.type = newType;
  savePlanner();
  renderPlanner();
  toast(t('planner.typeUpdated') || 'Event category updated');
}

function togglePlannerCategoryFilter(type) {
  if (_plannerCategoryFilters.has(type)) {
    _plannerCategoryFilters.delete(type);
  } else {
    _plannerCategoryFilters.add(type);
  }
  renderPlanner();
}

function togglePlannerQuietHours() {
  _plannerQuietHoursCollapsed = !_plannerQuietHoursCollapsed;
  renderPlanner();
}

function openPlannerShortcutsModal() {
  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openShortcuts === 'function') {
    dialogsBridge.openShortcuts();
  }
}

function unescapeICSValue(val) {
  if (!val) return '';
  return val.replace(/\\([,;\\nN])/g, (_, ch) => (ch.toLowerCase() === 'n' ? '\n' : ch)).trim();
}

function parseDateTimeInTimezone(dateStr, timeStr, timeZone) {
  if (typeof globalThis !== 'undefined' && typeof globalThis.parseDateTimeInTimezone === 'function' && globalThis.parseDateTimeInTimezone !== parseDateTimeInTimezone) {
    const res = globalThis.parseDateTimeInTimezone(dateStr, timeStr, timeZone);
    if (res) return res;
  }
  if (!timeZone || typeof timeZone !== 'string') return null;
  const cleanTz = timeZone.trim();
  if (!cleanTz || !dateStr || !timeStr) return null;

  if (/^(UTC|GMT|Z)$/i.test(cleanTz)) {
    const d = new Date(dateStr + 'T' + timeStr + (timeStr.length === 5 ? ':00' : '') + 'Z');
    return isNaN(d.getTime()) ? null : d;
  }

  const offsetMatch = cleanTz.match(/^([+-])(\d{1,2})(?::?(\d{2}))?$/) || cleanTz.match(/^UTC([+-]\d{1,2}(?::?\d{2})?)$/i);
  if (offsetMatch) {
    let sign, hours, mins;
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
    if (sign && hours) {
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
      const p = {};
      parts.forEach(pt => { p[pt.type] = pt.value; });
      const tzH = p.hour === '24' ? 0 : Number(p.hour);
      const tzDateInMs = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), tzH, Number(p.minute), Number(p.second));
      const diff = Date.UTC(y, m - 1, d, h, min, 0) - tzDateInMs;
      if (diff === 0) break;
      guessMs += diff;
    }
    const finalDate = new Date(guessMs);
    return isNaN(finalDate.getTime()) ? null : finalDate;
  } catch (e) {
    return null;
  }
}

function convertEventToLocalTime(dateStr, startTimeStr, endTimeStr, timezoneStr, durationMins = null) {
  if (typeof globalThis !== 'undefined' && typeof globalThis.convertEventToLocalTime === 'function' && globalThis.convertEventToLocalTime !== convertEventToLocalTime) {
    const res = globalThis.convertEventToLocalTime(dateStr, startTimeStr, endTimeStr, timezoneStr, durationMins);
    if (res) return res;
  }
  if (!timezoneStr || !dateStr || !startTimeStr) {
    return { date: dateStr, startTime: startTimeStr, endTime: endTimeStr, duration: durationMins, converted: false };
  }

  const startDate = parseDateTimeInTimezone(dateStr, startTimeStr, timezoneStr);
  if (!startDate) {
    return { date: dateStr, startTime: startTimeStr, endTime: endTimeStr, duration: durationMins, converted: false };
  }

  const pad = n => String(n).padStart(2, '0');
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

function parseICSDateTime(dtStr, tzid = null) {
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
  globalThis.parseDateTimeInTimezone = parseDateTimeInTimezone;
  globalThis.convertEventToLocalTime = convertEventToLocalTime;
}
if (typeof window !== 'undefined') {
  window.parseDateTimeInTimezone = parseDateTimeInTimezone;
  window.convertEventToLocalTime = convertEventToLocalTime;
}

function inferPlannerEventType(summary, description) {
  const text = `${summary || ''} ${description || ''}`.toLowerCase();
  if (/\b(ooo|out of office|vacation|holiday|leave|pto)\b/.test(text)) return 'ooo';
  if (/\b(prep|briefing|preparation)\b/.test(text)) return 'prep';
  if (/\b(call|sync|meeting|zoom|teams|meet|webex|conference|huddle|standup|1:1|demo)\b/.test(text)) return 'call';
  if (/\b(todo|task|action)\b/.test(text)) return 'todo';
  if (/\b(personal|lunch|gym|doctor|dentist|break|family|coffee)\b/.test(text)) return 'personal';
  return 'work';
}

function parseICSContent(icsText) {
  if (!icsText || typeof icsText !== 'string') return [];
  // RFC 5545 line unfolding: replace CRLF or LF followed by space or tab
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events = [];
  let inEvent = false;
  let currentProps = {};

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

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
          let endParsed = parseICSDateTime(dtEndRaw, dtEndTzid);
          let startTime = startParsed.time;
          let endTime = '17:00';

          if (startParsed.allDay) {
            startTime = '09:00';
            endTime = '17:00';
          } else if (endParsed && endParsed.time && endParsed.time !== startTime) {
            endTime = endParsed.time;
          } else {
            const startMins = typeof timeToMinutes === 'function' ? timeToMinutes(startTime) : 540;
            const endMins = Math.min(1439, startMins + 60);
            const h = String(Math.floor(endMins / 60)).padStart(2, '0');
            const m = String(endMins % 60).padStart(2, '0');
            endTime = `${h}:${m}`;
          }

          const evtType = inferPlannerEventType(summary, description);
          const newEvt = {
            id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
            title: summary,
            date: startParsed.date,
            startTime: startTime,
            endTime: endTime,
            type: evtType,
            description: description,
            location: location,
            allDay: startParsed.allDay || false,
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

function importPlannerICS() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.ics,text/calendar';
  input.onchange = (evt) => {
    const file = evt.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result;
        if (!text) return;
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
          plannerEvents = events;
          savePlanner();
          renderPlanner();
        }

        const msgTemplate = t('planner.icsImportedCount') || 'Imported {count} event(s) into Planner ({skipped} duplicates skipped)';
        const msg = msgTemplate
          .replace('{count}', importedCount)
          .replace('{skipped}', skippedCount);
        toast(msg);
      } catch (err) {
        console.error('Failed to import ICS:', err);
        const errTemplate = t('planner.icsImportFailed') || 'Failed to import ICS file: {error}';
        toast(errTemplate.replace('{error}', err.message), true);
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

function exportPlannerWeekToICS() {
  try {
    const daysToDisplay = getPlannerDaysToDisplay().map(d => formatLocalDateValue(d));
    const eventsToExport = plannerEvents.filter(e => daysToDisplay.includes(e.date));
    
    let icsContent = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Secretary App//Planner//EN\r\nCALSCALE:GREGORIAN\r\n";
    eventsToExport.forEach(evt => {
      const linkedTodo = (evt.todoId && typeof getTodoById === 'function') ? getTodoById(evt.todoId) : null;
      const qPrefix = (linkedTodo && typeof getTodoQuadrant === 'function') ? `[${getTodoQuadrant(linkedTodo)}] ` : '';
      const summaryStr = (qPrefix + (evt.title || 'Event')).replace(/\r|\n/g, ' ');
      const descStr = (evt.description || linkedTodo?.context || '').replace(/\r|\n/g, '\\n');

      icsContent += `BEGIN:VEVENT\r\nUID:${evt.id}@secretary\r\nSUMMARY:${summaryStr}\r\n`;
      if (descStr) icsContent += `DESCRIPTION:${descStr}\r\n`;

      if (evt.allDay || evt.type === 'ooo') {
        const dtDate = (evt.date || '').replace(/-/g, '');
        icsContent += `DTSTART;VALUE=DATE:${dtDate}\r\nDTEND;VALUE=DATE:${dtDate}\r\n`;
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
  } catch (err) {
    console.error('Failed to export ICS:', err);
    toast('Export failed: ' + err.message, true);
  }
}

function closePlannerMoreDropdown() {
  if (typeof window !== 'undefined' && typeof _plannerDialogsBridge?.closeMoreDropdown === 'function') {
    _plannerDialogsBridge.closeMoreDropdown();
  }
}

function closePlannerICSDropdown() {
  closePlannerMoreDropdown();
}

function togglePlannerMoreDropdown(event) {
  if (event) event.stopPropagation();
  const btn = event?.currentTarget || getPlannerMoreButtonElement();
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

function togglePlannerICSDropdown(event) {
  togglePlannerMoreDropdown(event);
}

function getPlannerWeeklyStats() {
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


function refreshOverlayPlannerBlocksIfOpen() {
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

function normalizePlannerEventsStrict(events) {
  const source = Array.isArray(events) ? events : [];
  const normalized = source.map(e => ({ ...(e || {}) }));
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

  const getPrepAnchorId = (event) => {
    if (!event) return '';
    const type = String(event.type || '').toLowerCase();
    if (type === 'prep') return String(event.prepForEventId || '').trim();
    if (type === 'call' || type === 'sync') return String(event.id || '').trim();
    return '';
  };

  const sharesPrepFamily = (a, b) => {
    const aAnchor = getPrepAnchorId(a);
    const bAnchor = getPrepAnchorId(b);
    return !!aAnchor && !!bAnchor && aAnchor === bAnchor;
  };

  const noteDateById = new Map(
    (Array.isArray(manifest) ? manifest : [])
      .filter(n => n && n.id)
      .map(n => [n.id, String(n.date || '').trim()])
  );

  const dayDistance = (eventDate, noteDate) => {
    const a = parseLocalDateValue(eventDate || '');
    const b = parseLocalDateValue(noteDate || '');
    if (!a || !b || Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return Number.POSITIVE_INFINITY;
    const ms = Math.abs(a.getTime() - b.getTime());
    return Math.floor(ms / 86400000);
  };

  const sortCandidateNoteIds = (ids, eventDate, preferredId = '') => {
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

  const clearPrimaryForEvent = (event, noteIdToClear) => {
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
  const ownerByNoteId = new Map();
  const compareOwners = (curr, next) => {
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
    const candidate = {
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
async function loadPlanner() {
  const load = StorageAPI.startLoad?.();
  if (typeof plannerLoadState !== 'undefined') {
    plannerLoadState = 'loading';
  } else if (typeof window !== 'undefined') {
    window.plannerLoadState = 'loading';
  }
  refreshOverlayPlannerBlocksIfOpen();
  try {
    if (await StorageAPI.hasPlanner()) {
      const data = await StorageAPI.readPlanner();
      if (StorageAPI.isLoadOutdated?.(load)) return;
      const result = normalizePlannerEventsStrict(data?.events || []);
      plannerEvents = result.events;
      StorageAPI.allowListSaves?.('planner', load, { events: plannerEvents });
      if (result.mutated && typeof StorageAPI.writePlanner === 'function') {
        await StorageAPI.writePlanner({ events: plannerEvents });
      }
    } else if (!StorageAPI.isLoadOutdated?.(load)) {
      plannerEvents = [];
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
      window.plannerLoadState = 'ready';
    }
  } catch (e) {
    if (StorageAPI.isLoadOutdated?.(load)) return;
    console.warn('Could not load planner.json, initializing empty:', e);
    plannerEvents = [];
    if (typeof plannerLoadState !== 'undefined') {
      plannerLoadState = 'error';
    } else if (typeof window !== 'undefined') {
      window.plannerLoadState = 'error';
    }
  } finally {
    StorageAPI.allowListSaves?.('planner', load);
    refreshOverlayPlannerBlocksIfOpen();
  }
}

// Save planner data to disk
async function savePlanner() {
  try {
    _lastPlannerSelfSavedAt = Date.now();
    const result = normalizePlannerEventsStrict(plannerEvents);
    plannerEvents = result.events;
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
  } catch (e) {
    toast('Failed to save planner data: ' + e.message, true);
  }
}
window.recordPlannerSeriesMoveException = recordPlannerSeriesMoveException;
window.togglePlannerMoreDropdown = togglePlannerMoreDropdown;
window.deletePlannerEventWithDissolve = deletePlannerEventWithDissolve;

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
