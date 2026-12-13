// Extracted companion module from js/app-planner.js (lines 49-1793)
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

    for (const item of assignments) {
      const todo = item.todo;
      const newEvent = {
        id: 'evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        title: typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || 'Task'),
        date: item.date,
        startTime: item.startTime,
        endTime: item.endTime,
        todoId: todo.id,
        allDay: false,
        color: (typeof getQuadrantMeta === 'function' && typeof getTodoQuadrant === 'function' ? getQuadrantMeta(getTodoQuadrant(todo))?.color : '#3b82f6') || '#3b82f6'
      };
      plannerEvents.push(newEvent);
    }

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
  const existingModal = document.getElementById('planner-autobalance-modal');
  if (existingModal) existingModal.remove();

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

  const dialogsBridge = typeof window !== 'undefined' ? window.__secretaryPlannerDialogsBridge : null;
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
    return;
  }

  const overlay = document.createElement('div');
  overlay.id = 'planner-autobalance-modal';
  overlay.className = 'planner-modal-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', t('planner.autoBalanceTitle') || 'Auto-Balance Schedule');

  function getActiveScopeDays() {
    if (currentScope === 'today') return scopeTodayDays;
    if (currentScope === 'next3days') return scopeNext3Days;
    return scopeWeekDays;
  }

  function renderModalInner() {
    const activeDays = getActiveScopeDays();
    const checkedTodos = allCandidateTodos.filter(t => selectedTodoIds.has(t.id));
    const bufferRatio = meetingBufferEnabled ? 0.3 : 0;

    const simulatedAssignments = PlannerScheduler.simulateSchedule({
      candidateTodos: checkedTodos,
      targetDays: activeDays,
      bufferRatio,
      options: { futureOnly: true, now }
    });

    const assignmentMap = new Map();
    simulatedAssignments.forEach(a => assignmentMap.set(a.todo.id, a));

    const fitCount = simulatedAssignments.length;

    overlay.innerHTML = `
      <div class="planner-autobalance-card" onclick="event.stopPropagation()">
        <div class="planner-autobalance-header">
          <div class="planner-autobalance-title-wrap">
            <span class="planner-autobalance-header-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/></svg>
            </span>
            <h3 class="planner-autobalance-title">${escH(t('planner.autoBalanceTitle') || 'Auto-Balance Schedule')}</h3>
          </div>
          <button type="button" class="planner-modal-close" id="autobalance-modal-close" title="${escA(t('common.close') || 'Close')}">✕</button>
        </div>

        <div class="planner-autobalance-body">
          <!-- Control Row 1: Scope -->
          <div class="planner-autobalance-section">
            <div class="planner-autobalance-section-label">${escH(t('planner.autoBalanceScope') || 'Schedule Scope')}</div>
            <div class="planner-autobalance-pill-group" role="group" aria-label="${escA(t('planner.autoBalanceScope') || 'Schedule Scope')}">
              <button type="button" class="planner-autobalance-pill${currentScope === 'today' ? ' active' : ''}" data-scope="today" title="${escA(todayHasRemainingHours ? (t('planner.autoBalanceScopeToday') || 'Today') : (t('planner.nextWorkingDay') || 'Next Working Day'))}">
                ${escH(todayHasRemainingHours ? (t('planner.autoBalanceScopeToday') || 'Today') : (t('planner.nextWorkingDay') || 'Next Day'))}
              </button>
              <button type="button" class="planner-autobalance-pill${currentScope === 'next3days' ? ' active' : ''}" data-scope="next3days" title="${escA(t('planner.autoBalanceScopeNext3Days') || 'Next 3 Days')}">
                ${escH(t('planner.autoBalanceScopeNext3Days') || 'Next 3 Days')}
              </button>
              <button type="button" class="planner-autobalance-pill${currentScope === 'week' ? ' active' : ''}" data-scope="week" title="${escA(t('planner.autoBalanceScopeWeek') || 'Rest of Week')}">
                ${escH(t('planner.autoBalanceScopeWeek') || 'Rest of Week')}
              </button>
            </div>
          </div>

          <!-- Control Row 2: Limit & Meeting Buffer -->
          <div class="planner-autobalance-controls-row">
            <div class="planner-autobalance-section" style="margin-bottom:0;">
              <div class="planner-autobalance-section-label">${escH(t('planner.autoBalanceLimit') || 'Tasks to Plan')}</div>
              <div class="planner-autobalance-pill-group" role="group" aria-label="${escA(t('planner.autoBalanceLimit') || 'Tasks to Plan')}">
                <button type="button" class="planner-autobalance-pill${currentLimit === 'top3' ? ' active' : ''}" data-limit="top3" title="${escA(t('planner.autoBalanceTop3') || 'Top 3')}">
                  ${escH(t('planner.autoBalanceTop3') || 'Top 3')}
                </button>
                <button type="button" class="planner-autobalance-pill${currentLimit === 'top5' ? ' active' : ''}" data-limit="top5" title="${escA(t('planner.autoBalanceTop5') || 'Top 5')}">
                  ${escH(t('planner.autoBalanceTop5') || 'Top 5')}
                </button>
                <button type="button" class="planner-autobalance-pill${currentLimit === 'q1q2' ? ' active' : ''}" data-limit="q1q2" title="${escA(t('planner.autoBalanceQ1Q2') || 'Urgent (Q1/Q2)')}">
                  ${escH(t('planner.autoBalanceQ1Q2') || 'Urgent (Q1/Q2)')}
                </button>
                <button type="button" class="planner-autobalance-pill${currentLimit === 'all' ? ' active' : ''}" data-limit="all" title="${escA(t('planner.autoBalanceAll') || 'All')}">
                  ${escH(t('planner.autoBalanceAll') || 'All')}
                </button>
              </div>
            </div>

            <label class="planner-autobalance-buffer-toggle" title="${escA(t('planner.autoBalanceMeetingBufferTooltip') || 'Reserve 30% buffer in free time for unexpected meetings and calls')}">
              <input type="checkbox" id="autobalance-buffer-cb"${meetingBufferEnabled ? ' checked' : ''} />
              <span class="planner-autobalance-buffer-text">${escH(t('planner.autoBalanceMeetingBuffer') || 'Leave room for meetings')}</span>
            </label>
          </div>

          <!-- Section: Live Proposed Schedule Preview -->
          <div class="planner-autobalance-preview-section">
            <div class="planner-autobalance-preview-header">
              <span class="planner-autobalance-preview-title">${escH(t('planner.autoBalancePreviewHeading') || 'Proposed Schedule')}</span>
              <span class="planner-autobalance-count-badge">${fitCount} / ${allCandidateTodos.length}</span>
            </div>

            <div class="planner-autobalance-list" id="autobalance-items-list">
              ${allCandidateTodos.length === 0 ? `
                <div class="planner-autobalance-empty">${escH(t('planner.autoBalanceNoTasks') || 'No actionable backlog tasks available to schedule.')}</div>
              ` : `
                ${allCandidateTodos.map(todo => {
                  const isChecked = selectedTodoIds.has(todo.id);
                  const assignment = assignmentMap.get(todo.id);
                  const quad = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(todo) : (todo.eisenhowerQuadrant || 'Q2');
                  const quadColor = (typeof getQuadrantMeta === 'function' ? getQuadrantMeta(quad)?.color : '#3b82f6') || '#3b82f6';
                  const taskTitle = typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || 'Task');
                  const dur = Math.max(15, todo.durationMins || (typeof defaultPlannerDuration !== 'undefined' ? defaultPlannerDuration : 30));

                  return `
                    <div class="planner-autobalance-item${isChecked ? ' is-selected' : ''}${assignment ? ' has-slot' : ' no-slot'}">
                      <label class="planner-autobalance-item-left" title="${escA(isChecked ? (t('planner.uncheckTaskTooltip') || 'Deselect this task from scheduling') : (t('planner.checkTaskTooltip') || 'Select this task for scheduling'))}">
                        <input type="checkbox" id="autobalance-task-${escA(todo.id)}" name="autobalance-task-${escA(todo.id)}" class="autobalance-task-cb" data-todoid="${escA(todo.id)}"${isChecked ? ' checked' : ''} />
                        <span class="planner-autobalance-quad-tag" style="background-color: ${quadColor}22; color: ${quadColor}; border-color: ${quadColor}55;">${escH(quad)}</span>
                        <div class="planner-autobalance-item-info">
                          <span class="planner-autobalance-item-title">${escH(taskTitle)}</span>
                          <span class="planner-autobalance-item-dur">${dur}m</span>
                        </div>
                      </label>

                      <div class="planner-autobalance-slot-badge">
                        ${assignment ? `
                          <span class="planner-autobalance-slot-time" title="${escA(assignment.date)} ${escA(assignment.startTime)} – ${escA(assignment.endTime)}">
                            📅 ${escH(assignment.date === todayStr ? (t('planner.autoBalanceScopeToday') || 'Today') : assignment.date)} ${escH(assignment.startTime)} – ${escH(assignment.endTime)}
                          </span>
                        ` : `
                          <span class="planner-autobalance-slot-none" title="${escA(t('planner.autoBalanceNoSlots') || 'No free time slots available')}">
                            ${escH(t('planner.autoBalanceNoSlots') || 'No free slot')}
                          </span>
                        `}
                      </div>
                    </div>
                  `;
                }).join('')}
              `}
            </div>
          </div>
        </div>

        <div class="planner-autobalance-footer">
          <button type="button" class="btn btn-secondary" id="autobalance-cancel-btn" title="${escA(t('common.cancel') || 'Cancel')}">
            ${escH(t('common.cancel') || 'Cancel')}
          </button>
          <button type="button" class="btn btn-primary" id="autobalance-apply-btn"${fitCount === 0 ? ' disabled' : ''} title="${escA(t('planner.autoBalanceApply', { count: fitCount }) || `Plan ${fitCount} Tasks`)}">
            ${escH(t('planner.autoBalanceApply', { count: fitCount }) || `Plan ${fitCount} Tasks`)}
          </button>
        </div>
      </div>
    `;

    // Bind event handlers
    const closeBtn = overlay.querySelector('#autobalance-modal-close');
    const cancelBtn = overlay.querySelector('#autobalance-cancel-btn');
    const applyBtn = overlay.querySelector('#autobalance-apply-btn');

    const closeModal = () => {
      document.removeEventListener('keydown', handleKeydown);
      overlay.remove();
    };

    if (closeBtn) closeBtn.onclick = closeModal;
    if (cancelBtn) cancelBtn.onclick = closeModal;

    overlay.onclick = (e) => {
      if (e.target === overlay) closeModal();
    };

    // Scope pills
    overlay.querySelectorAll('.planner-autobalance-pill[data-scope]').forEach(btn => {
      btn.onclick = () => {
        currentScope = btn.getAttribute('data-scope');
        renderModalInner();
      };
    });

    // Limit pills
    overlay.querySelectorAll('.planner-autobalance-pill[data-limit]').forEach(btn => {
      btn.onclick = () => {
        currentLimit = btn.getAttribute('data-limit');
        syncSelectedIdsToLimit();
        renderModalInner();
      };
    });

    // Buffer checkbox
    const bufferCb = overlay.querySelector('#autobalance-buffer-cb');
    if (bufferCb) {
      bufferCb.onchange = () => {
        meetingBufferEnabled = bufferCb.checked;
        renderModalInner();
      };
    }

    // Task checkboxes
    overlay.querySelectorAll('.autobalance-task-cb').forEach(cb => {
      cb.onchange = () => {
        const tid = cb.getAttribute('data-todoid');
        if (cb.checked) {
          selectedTodoIds.add(tid);
        } else {
          selectedTodoIds.delete(tid);
        }
        currentLimit = 'custom';
        renderModalInner();
      };
    });

    // Apply button
    if (applyBtn && fitCount > 0) {
      applyBtn.onclick = async () => {
        applyBtn.disabled = true;
        closeModal();
        await PlannerScheduler.applyAssignments(simulatedAssignments, activeDays);
      };
    }
  }

  const handleKeydown = (e) => {
    if (e.key === 'Escape') {
      document.removeEventListener('keydown', handleKeydown);
      overlay.remove();
    }
  };
  document.addEventListener('keydown', handleKeydown);

  renderModalInner();
  document.body.appendChild(overlay);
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
  
  plannerEvents.push(clone);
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
  const card = document.querySelector(`.planner-event-card[data-event-id="${eventId}"]`);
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
    card.classList.add('dissolving');
    setTimeout(() => {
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
  const dialogsBridge = typeof window !== 'undefined' ? window.__secretaryPlannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openShortcuts === 'function') {
    dialogsBridge.openShortcuts();
    return;
  }

  const shortcutsHtml = `
    <div class="planner-shortcuts-grid">
      <div class="planner-shortcut-item"><span>Navigation Today</span><span class="planner-shortcut-key">T</span></div>
      <div class="planner-shortcut-item"><span>Week View</span><span class="planner-shortcut-key">W</span></div>
      <div class="planner-shortcut-item"><span>3-Day View</span><span class="planner-shortcut-key">3</span></div>
      <div class="planner-shortcut-item"><span>5-Day View</span><span class="planner-shortcut-key">5</span></div>
      <div class="planner-shortcut-item"><span>New Event</span><span class="planner-shortcut-key">N</span></div>
      <div class="planner-shortcut-item"><span>Undo</span><span class="planner-shortcut-key">Cmd + Z</span></div>
      <div class="planner-shortcut-item"><span>Redo</span><span class="planner-shortcut-key">Cmd + Shift + Z</span></div>
      <div class="planner-shortcut-item"><span>Copy / Paste</span><span class="planner-shortcut-key">Cmd+C / Cmd+V</span></div>
      <div class="planner-shortcut-item"><span>Delete Event</span><span class="planner-shortcut-key">Delete / Backspace</span></div>
      <div class="planner-shortcut-item"><span>Jump to Now</span><span class="planner-shortcut-key">J</span></div>
    </div>
  `;
  openPlannerModal(t('planner.shortcutsTitle') || '⌨️ Keyboard Shortcuts', shortcutsHtml, () => {});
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

        let importedCount = 0;
        let skippedCount = 0;

        pushPlannerUndoState('Import ICS');

        parsedEvents.forEach(newEvent => {
          const isDuplicate = (plannerEvents || []).some(existing => 
            existing.date === newEvent.date &&
            existing.startTime === newEvent.startTime &&
            existing.endTime === newEvent.endTime &&
            String(existing.title || '').trim().toLowerCase() === String(newEvent.title || '').trim().toLowerCase()
          );

          if (isDuplicate) {
            skippedCount++;
          } else {
            plannerEvents.push(newEvent);
            importedCount++;
          }
        });

        if (importedCount > 0) {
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
  if (typeof window !== 'undefined' && window.__secretaryPlannerDialogsBridge?.closeMoreDropdown) {
    window.__secretaryPlannerDialogsBridge.closeMoreDropdown();
  }
  const existing = document.getElementById('planner-more-dropdown-menu') || document.getElementById('planner-ics-dropdown-menu');
  if (existing && existing.getAttribute('data-react-planner-more-dropdown') !== 'true') {
    existing.remove();
  }
}

function closePlannerICSDropdown() {
  closePlannerMoreDropdown();
}

function togglePlannerMoreDropdown(event) {
  if (event) event.stopPropagation();
  const btn = event?.currentTarget || document.getElementById('planner-more-menu-btn') || document.getElementById('planner-ics-menu-btn');
  if (!btn) return;
  const rect = btn.getBoundingClientRect();

  const dialogsBridge = typeof window !== 'undefined' ? window.__secretaryPlannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.toggleMoreDropdown === 'function') {
    dialogsBridge.toggleMoreDropdown({
      top: rect.bottom + 4,
      left: Math.max(8, Math.min(window.innerWidth - 230, rect.left)),
      anchorId: btn.id || 'planner-more-menu-btn'
    });
    return;
  }

  const existing = document.getElementById('planner-more-dropdown-menu') || document.getElementById('planner-ics-dropdown-menu');
  if (existing) {
    closePlannerMoreDropdown();
    return;
  }

  const dropdown = document.createElement('div');
  dropdown.id = 'planner-more-dropdown-menu';
  dropdown.className = 'planner-more-dropdown-menu';
  dropdown.style.cssText = `
    position: fixed;
    top: ${rect.bottom + 4}px;
    left: ${Math.max(8, Math.min(window.innerWidth - 230, rect.left))}px;
    z-index: 10000;
  `;

  // 1. Import ICS
  const importBtn = document.createElement('button');
  importBtn.className = 'planner-more-menu-item';
  importBtn.title = escA(t('planner.importIcsTooltip') || t('planner.importIcs') || 'Import ICS file');
  importBtn.innerHTML = `
    <span class="planner-more-menu-icon">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M12 19v-5"/><polyline points="9 16 12 13 15 16"/></svg>
    </span>
    <span>${escH(t('planner.importIcs') || 'Import ICS...')}</span>
  `;
  importBtn.onclick = (e) => {
    e.stopPropagation();
    closePlannerMoreDropdown();
    importPlannerICS();
  };

  // 2. Export ICS
  const exportBtn = document.createElement('button');
  exportBtn.className = 'planner-more-menu-item';
  exportBtn.title = escA(t('planner.exportIcsTooltip') || t('planner.exportIcs') || 'Export calendar to ICS file');
  exportBtn.innerHTML = `
    <span class="planner-more-menu-icon">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M12 13v5"/><polyline points="9 16 12 19 15 16"/></svg>
    </span>
    <span>${escH(t('planner.exportIcs') || 'Export Week to ICS')}</span>
  `;
  exportBtn.onclick = (e) => {
    e.stopPropagation();
    closePlannerMoreDropdown();
    exportPlannerWeekToICS();
  };

  // 3. Keyboard Shortcuts
  const shortcutsBtn = document.createElement('button');
  shortcutsBtn.className = 'planner-more-menu-item';
  shortcutsBtn.title = escA(t('planner.shortcutsTitle') || t('shortcuts.title') || 'Keyboard Shortcuts');
  shortcutsBtn.innerHTML = `
    <span class="planner-more-menu-icon">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" ry="2"/><line x1="6" y1="8" x2="6.01" y2="8"/><line x1="10" y1="8" x2="10.01" y2="8"/><line x1="14" y1="8" x2="14.01" y2="8"/><line x1="18" y1="8" x2="18.01" y2="8"/><line x1="6" y1="12" x2="6.01" y2="12"/><line x1="18" y1="12" x2="18.01" y2="12"/><line x1="7" y1="16" x2="17" y2="16"/></svg>
    </span>
    <span>${escH(t('shortcuts.title') || 'Shortcuts')}</span>
  `;
  shortcutsBtn.onclick = (e) => {
    e.stopPropagation();
    closePlannerMoreDropdown();
    openPlannerShortcutsModal();
  };

  dropdown.appendChild(importBtn);
  dropdown.appendChild(exportBtn);
  dropdown.appendChild(shortcutsBtn);
  document.body.appendChild(dropdown);

  const outsideClickHandler = (e) => {
    if (!dropdown.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
      closePlannerMoreDropdown();
      document.removeEventListener('click', outsideClickHandler, true);
    }
  };
  setTimeout(() => {
    document.addEventListener('click', outsideClickHandler, true);
  }, 10);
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
  const overlay = document.getElementById('note-edit-overlay');
  if (!overlay || overlay.style.display === 'none') return;
  _renderPlannerBlocksForNote(currentNote.id || '');
  if (typeof renderInspectorPanel === 'function') {
    const inspector = document.getElementById('overlay-right-panel');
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
  if (typeof plannerLoadState !== 'undefined') {
    plannerLoadState = 'loading';
  } else if (typeof window !== 'undefined') {
    window.plannerLoadState = 'loading';
  }
  refreshOverlayPlannerBlocksIfOpen();
  try {
    if (await StorageAPI.hasPlanner()) {
      const data = await StorageAPI.readPlanner();
      const result = normalizePlannerEventsStrict(data.events || []);
      plannerEvents = result.events;
      if (result.mutated && typeof StorageAPI.writePlanner === 'function') {
        await StorageAPI.writePlanner({ events: plannerEvents });
      }
    } else {
      plannerEvents = [];
    }
    try {
      await loadPlannerProposals();
    } catch (propErr) {
      console.warn('Could not load planner proposals during planner load:', propErr);
    }
    if (typeof plannerLoadState !== 'undefined') {
      plannerLoadState = 'ready';
    } else if (typeof window !== 'undefined') {
      window.plannerLoadState = 'ready';
    }
  } catch (e) {
    console.warn('Could not load planner.json, initializing empty:', e);
    plannerEvents = [];
    if (typeof plannerLoadState !== 'undefined') {
      plannerLoadState = 'error';
    } else if (typeof window !== 'undefined') {
      window.plannerLoadState = 'error';
    }
  } finally {
    refreshOverlayPlannerBlocksIfOpen();
  }
}

// Save planner data to disk
let _lastPlannerSelfSavedAt = 0;
async function savePlanner() {
  try {
    _lastPlannerSelfSavedAt = Date.now();
    const result = normalizePlannerEventsStrict(plannerEvents);
    plannerEvents = result.events;
    if (typeof window !== 'undefined') {
      window.plannerEvents = plannerEvents;
    }
    const data = { events: plannerEvents };
    await Promise.race([
      StorageAPI.writePlanner(data),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout writing planner data')), 10000))
    ]);
    broadcastSync({ type: 'PLANNER_UPDATED' });
    if (typeof _renderPlannerBlocksForNote === 'function' && typeof currentNote !== 'undefined' && currentNote && currentNote.id) {
      const overlay = document.getElementById('note-edit-overlay');
      if (overlay && overlay.style.display !== 'none') {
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
