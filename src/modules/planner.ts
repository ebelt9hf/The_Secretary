// @ts-nocheck
// ── Secretary: Planner Mode ──
// Replaces legacy `js/app-planner.js`.
import { plannerStoreBridge } from '../store/plannerStore';
import { plannerDialogsStoreBridge } from '../store/plannerDialogsStore';
import {
  closePlannerContextMenuStore,
  openPlannerContextMenuStore,
} from '../store/plannerContextMenuStore';

const _plannerBridge = plannerStoreBridge;
const _plannerDialogsBridge = plannerDialogsStoreBridge;
const _plannerContextMenuBridge = {
  open: openPlannerContextMenuStore,
  close: closePlannerContextMenuStore,
};

// ── Clipboard & Clone State ──
let _plannerClipboard = null;   // copied event object
let _plannerCloneState = null;  // { event, ghostEl } for clone-drag
let _plannerCurrentTimeRefreshTimer = null;
let _plannerCurrentTimeRefreshKickoff = null;

// ── 150 Points Usability & Search State ──
let _plannerHudVisible = false;

function togglePlannerHudOverlay() {
  _plannerHudVisible = !_plannerHudVisible;
  let hud = document.getElementById('planner-hud-bar');
  if (hud) hud.remove();
  if (_plannerHudVisible) {
    hud = document.createElement('div');
    hud.id = 'planner-hud-bar';
    hud.className = 'planner-hud-overlay';
    hud.innerHTML = `
      <div class="planner-hud-item"><span class="planner-hud-key">Cmd+D</span> Duplicate</div>
      <div class="planner-hud-item"><span class="planner-hud-key">Cmd+↑/↓</span> Nudge 15m</div>
      <div class="planner-hud-item"><span class="planner-hud-key">Cmd+←/→</span> Shift Day</div>
      <div class="planner-hud-item"><span class="planner-hud-key">Cmd+Z</span> Undo</div>
      <div class="planner-hud-item"><span class="planner-hud-key">Del</span> Delete</div>
      <div class="planner-hud-item"><span class="planner-hud-key">T</span> Today</div>
    `;
    document.body.appendChild(hud);
    setTimeout(() => { if (hud) { hud.remove(); _plannerHudVisible = false; } }, 4500);
  }
}



// Set active start date based on view mode and given date
function initPlannerWeek(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  if (plannerViewMode === 'week') {
    const day = d.getDay();
    // Monday is 1, Sunday is 0. If Sunday, go back 6 days, otherwise go back day-1 days.
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    currentPlannerWeekStart = new Date(d.setDate(diff));
  } else {
    currentPlannerWeekStart = d;
  }
}

function getPlannerDaysToDisplay() {
  if (typeof plannerDisplayDateOverride !== 'undefined' && Array.isArray(plannerDisplayDateOverride) && plannerDisplayDateOverride.length > 0) {
    return plannerDisplayDateOverride
      .map(dateStr => parseLocalDateValue(dateStr))
      .filter(Boolean);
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
    const weekDays = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() + i);
      if (!activeWorkingDays.includes(d.getDay())) continue;
      weekDays.push(d);
    }
    return weekDays;
  }

  const days = [];
  let curr = new Date(startDate);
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
function hasPlannerDayGap(prevDate, currDate) {
  if (!prevDate || !currDate) return false;
  const p = (prevDate instanceof Date)
    ? prevDate
    : ((typeof parseLocalDateValue === 'function') ? parseLocalDateValue(prevDate) : new Date(prevDate));
  const c = (currDate instanceof Date)
    ? currDate
    : ((typeof parseLocalDateValue === 'function') ? parseLocalDateValue(currDate) : new Date(currDate));
  if (!p || !c || isNaN(p.getTime()) || isNaN(c.getTime())) return false;
  const utc1 = Date.UTC(p.getFullYear(), p.getMonth(), p.getDate());
  const utc2 = Date.UTC(c.getFullYear(), c.getMonth(), c.getDate());
  const diffDays = Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
  return diffDays > 1;
}
if (typeof window !== 'undefined') {
  window.hasPlannerDayGap = hasPlannerDayGap;
}

/**
 * Calculates the previous working day before a given date based on activeWorkingDays.
 * @param {Date|string} date - Base date
 * @param {number[]} activeWorkingDays - Array of active day numbers (0=Sun, 1=Mon, ..., 6=Sat)
 * @returns {Date}
 */
function getPreviousWorkingDay(date, activeWorkingDays = [1, 2, 3, 4, 5]) {
  const d = (date instanceof Date) ? new Date(date) : ((typeof parseLocalDateValue === 'function') ? parseLocalDateValue(date) : new Date(date));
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
function getNextWorkingDay(date, activeWorkingDays = [1, 2, 3, 4, 5]) {
  const d = (date instanceof Date) ? new Date(date) : ((typeof parseLocalDateValue === 'function') ? parseLocalDateValue(date) : new Date(date));
  d.setHours(0, 0, 0, 0);
  const validDays = (Array.isArray(activeWorkingDays) && activeWorkingDays.length > 0) ? activeWorkingDays : [1, 2, 3, 4, 5];
  let iterations = 0;
  do {
    d.setDate(d.getDate() + 1);
    iterations++;
  } while (!validDays.includes(d.getDay()) && iterations < 14);
  return d;
}

function setPlannerViewMode(mode) {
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

function setPlannerPaneTab(tab) {
  const allowed = new Set(['unassigned', 'notdone', 'details']);
  plannerActivePaneTab = allowed.has(tab) ? tab : 'unassigned';
  try { sessionStorage.setItem('secretaryPlannerActivePaneTab', plannerActivePaneTab); } catch (e) { }
  renderPlanner();
}

function _filterTodosBySideQueryAndPriority(todos) {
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

function openPlanSyncModalForTodo(todoId) {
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

function _plannerTodoCardHTML(todo, { scheduledTodoIds = null, hideWhenScheduled = false, draggable = false } = {}) {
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

  const qIcons = {
    Q1: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    Q2: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>`,
    Q3: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
    Q4: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>`
  };
  const qLabels = {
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
      <button class="planner-todo-card-btn btn-plan-work" onclick="event.stopPropagation(); quickScheduleTodo(${jq(todo.id)}, ${jq(displayTitle)})" title="${escA(t('todo.scheduleWorkSession'))}">+ Work</button>
      <button class="planner-todo-card-btn btn-plan-sync" onclick="event.stopPropagation(); openPlanSyncModalForTodo(${jq(todo.id)})" title="${escA(t('todo.scheduleSyncCall'))}">+ Sync</button>
    `;

  return `
    <div class="planner-todo-card${isHighStar ? ' todo-high-priority' : ''}${hasWorkSession || hasMeeting ? ' todo-commitment-ring' : ''}${dueInfo ? ` ${dueInfo.urgencyClass}` : ''}" ${dragAttrs}
      onclick="openTodoOverlay(${jq(todo.id)})"
      oncontextmenu="return showTodoCardContextMenu(event, ${jq(todo.id)})"
      title="${escA(t('todo.clickToOpen'))}">
      <div class="planner-todo-card-title">${isHighStar ? '<span class="planner-star-icon" title="Priority"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span> ' : ''}${escH(displayTitle)}</div>
      ${isManagerTask ? `<div style="font-size:0.62rem; color:#92400e; font-weight:700; margin-top:2px;">${escH(t('todo.fromManager') || 'Manager Requested')}</div>` : ''}
      ${dueInfo ? `<div class="planner-todo-card-due ${escA(dueInfo.urgencyClass)}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg> ${escH(dueInfo.date)} ${escH(dueInfo.bracket)}</div>` : ''}
      <div class="planner-todo-card-footer" style="margin-top:4px;">
        <span class="planner-todo-card-badge ${badgeCls}" style="font-weight:700;">${qIcon ? `<span class="planner-side-pill-icon">${qIcon}</span> ` : ''}${escH(qLabel)}</span>
        <div style="display:flex; gap:3px;">${actionHtml}</div>
      </div>
    </div>
  `;
}

function getPlannerNotDoneTodos() {
  const base = todosManifest.filter(t => t.priority !== 'Done' && isUserTask(t));
  return _filterTodosBySideQueryAndPriority(base);
}

function getPlannerActiveScheduledTodoIds() {
  const todayStr = formatLocalDateValue(new Date());
  const ids = new Set();
  plannerEvents
    .filter(e => e && e.date && e.date >= todayStr)
    .forEach(e => {
      if (e.type === 'todo' && e.todoId) ids.add(String(e.todoId));
      getPlannerEventLinkedTodoIds(e, { includePrimary: false }).forEach(id => ids.add(String(id)));
    });
  return ids;
}

function getPlannerUnassignedTodos() {
  const scheduledTodoIds = getPlannerActiveScheduledTodoIds();
  const base = todosManifest.filter(t => t.priority !== 'Done' && isUserTask(t) && !scheduledTodoIds.has(t.id));
  return _filterTodosBySideQueryAndPriority(base);
}

function _plannerOnSideSearchInput(val) {
  _plannerSideSearchQuery = String(val || '').trim();
  renderPlannerSidePaneContent();
}

function _plannerSetSidePriority(prio) {
  _plannerSidePriorityFilter = prio;
  renderPlanner();
}

window._plannerOnSideSearchInput = _plannerOnSideSearchInput;
window._plannerSetSidePriority = _plannerSetSidePriority;

function _plannerText(key, fallback) {
  const v = t(key);
  return (!v || v === key) ? fallback : v;
}

function _plannerTabLabel(base, count) {
  return `${base} (${count})`;
}

function _initPlannerPaneResizeHandle() {
  const handle = document.getElementById('planner-pane-resize-handle');
  const panel = document.getElementById('planner-panel');
  const sidePane = document.querySelector('.planner-sidebar-right');
  if (!handle || !panel || !sidePane) return;

  if (plannerRightSidebarCollapsed) {
    handle.classList.add('collapsed-toggle');
    handle.onmousedown = null;
    handle.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (plannerRightSidebarCollapsed) {
        togglePlannerRightSidebar();
      }
    };
    return;
  }

  const st = window._plannerPaneResizeState || {
    dragging: false,
    panelRect: null,
    handle: null,
    panel: null,
    sidePane: null,
    bound: false
  };

  handle.classList.remove('collapsed-toggle');
  handle.onclick = null;
  st.handle = handle;
  st.panel = panel;
  st.sidePane = sidePane;
  window._plannerPaneResizeState = st;

  handle.onmousedown = e => {
    st.dragging = true;
    st.panelRect = st.panel.getBoundingClientRect();
    st.handle.classList.add('dragging');
    document.body.classList.add('planner-pane-resizing');
    e.preventDefault();
  };

  if (st.bound) return;
  st.bound = true;

  document.addEventListener('mousemove', e => {
    if (!st.dragging || !st.panelRect || !st.sidePane) return;
    const minW = 240;
    const maxW = Math.max(300, Math.floor(st.panelRect.width * 0.45));
    const next = st.panelRect.right - e.clientX;
    const width = Math.max(minW, Math.min(maxW, next));
    plannerRightPaneWidth = Math.round(width);
    st.sidePane.style.width = `${plannerRightPaneWidth}px`;
  });

  document.addEventListener('mouseup', () => {
    if (!st.dragging) return;
    st.dragging = false;
    if (st.handle) st.handle.classList.remove('dragging');
    document.body.classList.remove('planner-pane-resizing');
    try { sessionStorage.setItem('secretaryPlannerRightPaneWidth', String(plannerRightPaneWidth)); } catch (e) { }
  });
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

function togglePlannerTypeFilter(type) {
  if (_plannerTypeFilter === type) {
    _plannerTypeFilter = null;
  } else {
    _plannerTypeFilter = type;
  }
  renderPlanner();
}
window.togglePlannerTypeFilter = togglePlannerTypeFilter;

function duplicatePlannerEventById(id) {
  const evt = plannerEvents.find(e => e.id === id);
  if (!evt) return;
  pushPlannerUndoState('Duplicate event');
  const clone = JSON.parse(JSON.stringify(evt));
  clone.id = 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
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
window.duplicatePlannerEventById = duplicatePlannerEventById;

async function openPlannerLinkedNote(noteId) {
  const note = manifest.find(n => n.id === noteId);
  if (note && typeof openNoteOverlay === 'function') {
    const linkedEvent = (Array.isArray(plannerEvents) ? plannerEvents : []).find(e => e && (String(e.noteId || '').trim() === String(noteId).trim() || (Array.isArray(e.linkedNoteIds) && e.linkedNoteIds.includes(noteId))));
    if (linkedEvent && typeof syncTagsBetweenBlocAndNote === 'function') {
      await syncTagsBetweenBlocAndNote(linkedEvent, note);
    }
    openNoteOverlay(note.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: linkedEvent || null });
  }
}
window.openPlannerLinkedNote = openPlannerLinkedNote;

function _getPlannerIsoWeekNumber(d) {
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setUTCMonth(0, 1);
  if (target.getUTCDay() !== 4) {
    target.setUTCMonth(0, 1 + ((4 - target.getUTCDay()) + 7) % 7);
  }
  return 1 + Math.ceil((firstThursday - target) / 604800000);
}

// Main render entry point
function renderPlanner() {
  const panel = document.getElementById('planner-panel');
  if (!panel) return;

  if (window.syncFloatingChatContext) window.syncFloatingChatContext();

  const scrollEl = document.querySelector('.planner-calendar-scroll');
  let oldScrollTop = scrollEl ? scrollEl.scrollTop : null;
  let oldScrollLeft = scrollEl ? scrollEl.scrollLeft : null;

  if (oldScrollTop === null || oldScrollTop === 0) {
    const savedTop = sessionStorage.getItem('secretaryPlannerScrollTop');
    if (savedTop) oldScrollTop = parseInt(savedTop, 10);
  }
  if (oldScrollLeft === null || oldScrollLeft === 0) {
    const savedLeft = sessionStorage.getItem('secretaryPlannerScrollLeft');
    if (savedLeft) oldScrollLeft = parseInt(savedLeft, 10);
  }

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

  const locale = getAppLocale();

  let prevLabel = '';
  let nextLabel = '';
  let prevOffset = -7;
  let nextOffset = 7;
  let prevTitle = t('planner.prevWeekTooltip');
  let nextTitle = t('planner.nextWeekTooltip');

  const activeWorkingDays = (typeof plannerWorkingDays !== 'undefined' && Array.isArray(plannerWorkingDays) && plannerWorkingDays.length > 0) ? plannerWorkingDays : [1, 2, 3, 4, 5];

  if (plannerViewMode === 'week') {
    prevLabel = t('planner.prevWeek');
    nextLabel = t('planner.nextWeek');
  } else if (plannerViewMode === '3days' || plannerViewMode === '5days') {
    const prevWorkingDay = getPreviousWorkingDay(activeWeekStart, activeWorkingDays);
    const nextWorkingDay = getNextWorkingDay(activeWeekStart, activeWorkingDays);

    prevOffset = Math.round((prevWorkingDay.getTime() - activeWeekStart.getTime()) / (1000 * 60 * 60 * 24));
    nextOffset = Math.round((nextWorkingDay.getTime() - activeWeekStart.getTime()) / (1000 * 60 * 60 * 24));

    const yesterdayWorkingDay = getPreviousWorkingDay(today, activeWorkingDays);
    const tomorrowWorkingDay = getNextWorkingDay(today, activeWorkingDays);

    if (prevWorkingDay.getTime() === today.getTime()) {
      prevLabel = `‹ ${t('planner.today')}`;
    } else if (prevWorkingDay.getTime() === yesterdayWorkingDay.getTime()) {
      prevLabel = `‹ ${t('planner.yesterday')}`;
    } else {
      prevLabel = `‹ ${new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(prevWorkingDay)}`;
    }
    prevTitle = t('planner.prevDayTooltip');

    if (nextWorkingDay.getTime() === today.getTime()) {
      nextLabel = `${t('planner.today')} ›`;
    } else if (nextWorkingDay.getTime() === tomorrowWorkingDay.getTime()) {
      nextLabel = `${t('planner.tomorrow')} ›`;
    } else {
      nextLabel = `${new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(nextWorkingDay)} ›`;
    }
    nextTitle = t('planner.nextDayTooltip');
  } else {
    prevOffset = -1;
    nextOffset = 1;

    if (prevDate.getTime() === today.getTime()) {
      prevLabel = `‹ ${t('planner.today')}`;
    } else if (prevDate.getTime() === yesterday.getTime()) {
      prevLabel = `‹ ${t('planner.yesterday')}`;
    } else {
      prevLabel = `‹ ${new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(prevDate)}`;
    }
    prevTitle = t('planner.prevDayTooltip');

    if (nextDate.getTime() === today.getTime()) {
      nextLabel = `${t('planner.today')} ›`;
    } else if (nextDate.getTime() === tomorrow.getTime()) {
      nextLabel = `${t('planner.tomorrow')} ›`;
    } else {
      nextLabel = `${new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(nextDate)} ›`;
    }
    nextTitle = t('planner.nextDayTooltip');
  }

  // Clear context menus
  closePlannerContextMenu();

  // Deselect block if it is not in one of the visible days
  if (selectedPlannerEventId) {
    const selectedEvt = (Array.isArray(plannerEvents) ? plannerEvents : []).find(e => e && e.id === selectedPlannerEventId);
    const isVisibleInDays = selectedEvt && (
      daysToDisplay.includes(selectedEvt.date) ||
      (selectedEvt.endDate && daysToDisplay.some(d => d >= selectedEvt.date && d <= selectedEvt.endDate))
    );
    if (!isVisibleInDays) {
      selectedPlannerEventId = null;
    }
  }

  const rightToggleText = plannerRightSidebarCollapsed ? '‹' : '›';
  const unassigned = getPlannerUnassignedTodos();
  const notDone = getPlannerNotDoneTodos();
  const tabUnassigned = _plannerTabLabel(_plannerText('planner.plannedTasksTab', 'Planned Tasks'), unassigned.length);
  const tabNotDone = _plannerTabLabel(_plannerText('planner.tasksTab', 'Tasks'), notDone.length);
  const tabDetails = _plannerText('planner.eventDetails', 'Block Details');
  const hasSelectedBlock = !!selectedPlannerEventId && !!plannerEvents.find(e => e.id === selectedPlannerEventId);
  if (hasSelectedBlock) {
    plannerActivePaneTab = 'details';
  } else if (plannerActivePaneTab === 'details') {
    plannerActivePaneTab = 'unassigned';
  }
  const panelWidth = Math.max(0, panel.clientWidth || window.visualViewport?.width || window.innerWidth || 0);
  const paneMaxWidth = Math.max(220, Math.floor(panelWidth * 0.45));
  const paneWidth = Math.max(180, Math.min(paneMaxWidth, plannerRightPaneWidth || 320));

  const stats = getPlannerWeeklyStats();

  const allProposals = (typeof getPlannerProposals === 'function') ? getPlannerProposals() : plannerProposals;
  const pendingProposalsCount = (Array.isArray(allProposals) ? allProposals : []).filter(p => {
    if (!p || p.status !== 'pending') return false;
    if ((plannerEvents || []).some(e => e && e.proposalId === p.id)) return false;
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
  const rawSearchVal = document.getElementById('planner-side-search-input')?.value;
  if (typeof window !== 'undefined' && _plannerBridge && typeof _plannerBridge.syncShell === 'function') {
    const rawSearchVal = document.getElementById('planner-side-search-input')?.value;
    _plannerBridge.syncShell({
      viewMode: plannerViewMode,
      pendingProposalsCount,
      showPlannerProposals: Boolean(showPlannerProposals),
      prevOffset,
      nextOffset,
      prevTextOnly,
      nextTextOnly,
      prevTitle,
      nextTitle,
      rightSidebarCollapsed: Boolean(plannerRightSidebarCollapsed),
      paneWidth,
      sidebarTitleText,
      hasSelectedBlock,
      activePaneTab: plannerActivePaneTab,
      tabUnassigned,
      tabNotDone,
      tabDetails,
      sideSearchQuery: typeof rawSearchVal === 'string' ? rawSearchVal : (_plannerSideSearchQuery || ''),
      sidePriorityFilter: _plannerSidePriorityFilter || 'All',
    });
  }

  renderCalendarGrid();
  _initPlannerPaneResizeHandle();
  if (!plannerRightSidebarCollapsed) {
    renderPlannerSidePaneContent();
  }

  // Scroll to current time / today on initial render only
  if (!window._plannerInitialScrollDone) {
    requestAnimationFrame(() => {
      const focusDateStr = (typeof plannerInitialFocusDate !== 'undefined' ? plannerInitialFocusDate : null) || formatLocalDateValue(new Date());
      const focusCol = document.querySelector(`.planner-day-col[data-date="${focusDateStr}"]`);
      const scroll = document.querySelector('.planner-calendar-scroll');
      if (scroll) {
        const workStartMin = timeToMinutes(workStartTime || '09:00');
        const scrollTarget = Math.max(0, workStartMin * (80 / 60) - 20);
        scroll.scrollTop = scrollTarget;
      }
      if (focusCol) {
        focusCol.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
      window._plannerInitialScrollDone = true;
    });
  } else {
    const scroll = document.querySelector('.planner-calendar-scroll');
    if (scroll) {
      if (oldScrollTop !== null) scroll.scrollTop = oldScrollTop;
      if (oldScrollLeft !== null) scroll.scrollLeft = oldScrollLeft;
    }
  }

  // Register scroll listener to save scroll positions
  requestAnimationFrame(() => {
    const scroll = document.querySelector('.planner-calendar-scroll');
    if (scroll) {
      scroll.addEventListener('scroll', () => {
        if (scroll.scrollTop > 0) {
          sessionStorage.setItem('secretaryPlannerScrollTop', scroll.scrollTop);
        }
        if (scroll.scrollLeft > 0) {
          sessionStorage.setItem('secretaryPlannerScrollLeft', scroll.scrollLeft);
        }
      });
    }
  });

  // Two-finger trackpad swipe (or Shift + mouse wheel) to move through days/weeks.
  // Panel innerHTML is rebuilt on every render, so the listener is bound to the fresh node.
  const mainContent = panel.querySelector('.planner-main-content');
  if (mainContent) {
    mainContent.addEventListener('wheel', _onPlannerWheelSwipe, { passive: false });
  }

  // Play a short slide-in animation after a swipe-driven navigation
  if (_plannerPendingSwipeAnim) {
    const grid = document.getElementById('planner-grid-body');
    const cls = _plannerPendingSwipeAnim > 0 ? 'planner-swipe-in-next' : 'planner-swipe-in-prev';
    _plannerPendingSwipeAnim = 0;
    if (grid) {
      grid.classList.add(cls);
      grid.addEventListener('animationend', () => grid.classList.remove(cls), { once: true });
    }
  }
}

// ── Horizontal swipe navigation (macOS trackpad two-finger swipe) ──
const PLANNER_SWIPE_THRESHOLD_PX = 80;   // accumulated horizontal delta before navigating
const PLANNER_SWIPE_GESTURE_GAP_MS = 220; // pause that marks the end of one gesture (incl. inertia)
let _plannerPendingSwipeAnim = 0;
const _plannerSwipeState = { accum: 0, lastEventAt: 0, locked: false };

/**
 * Pure gesture interpreter for wheel events on the planner.
 * Returns { direction, handled }:
 *  - direction: -1 (previous), 1 (next) or 0 (no navigation yet)
 *  - handled: true when the event is a horizontal gesture the planner owns
 *    (caller should preventDefault to block the browser back/forward swipe).
 * One physical swipe (including macOS momentum events) triggers at most one navigation.
 */
function computePlannerWheelSwipe(state, input) {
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

function _onPlannerWheelSwipe(e) {
  if (typeof plannerDisplayDateOverride !== 'undefined' && Array.isArray(plannerDisplayDateOverride) && plannerDisplayDateOverride.length > 0) return;
  const scroll = document.querySelector('.planner-calendar-scroll');
  const res = computePlannerWheelSwipe(_plannerSwipeState, {
    deltaX: e.deltaX,
    deltaY: e.deltaY,
    shiftKey: e.shiftKey,
    ctrlKey: e.ctrlKey,
    now: (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(),
    scrollLeft: scroll ? scroll.scrollLeft : 0,
    scrollWidth: scroll ? scroll.scrollWidth : 0,
    clientWidth: scroll ? scroll.clientWidth : 0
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
  window.computePlannerWheelSwipe = computePlannerWheelSwipe;
}


// Navigate week
function navigatePlannerWeek(daysOffset) {
  if (daysOffset === 0) {
    initPlannerWeek(new Date());
  } else {
    const nextStart = new Date(currentPlannerWeekStart);
    nextStart.setDate(currentPlannerWeekStart.getDate() + daysOffset);
    currentPlannerWeekStart = nextStart;
  }
  renderPlanner();
}


function _buildPlannerSideTodoItem(todo, scheduledTodoIds = null) {
  const dueInfo = typeof getTodoDueDateInfo === 'function' ? getTodoDueDateInfo(todo) : { label: '', cls: '', isOverdue: false };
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
function renderUnscheduledTodos(container = null) {
  const bridge = typeof window !== 'undefined' ? _plannerBridge : null;
  if ((!container || container.id === 'planner-pane-tab-unassigned') && bridge && typeof bridge.syncUnassignedTodos === 'function') {
    const uncompletedTodos = getPlannerUnassignedTodos();
    const sortedTodos = typeof compareTodosByDueDate === 'function' ? [...uncompletedTodos].sort(compareTodosByDueDate) : [...uncompletedTodos];
    bridge.syncUnassignedTodos(sortedTodos.map(todo => _buildPlannerSideTodoItem(todo)));
  }
}

function renderNotDoneTodos(container = null) {
  const bridge = typeof window !== 'undefined' ? _plannerBridge : null;
  if ((!container || container.id === 'planner-pane-tab-notdone') && bridge && typeof bridge.syncNotDoneTodos === 'function') {
    const allNotDone = getPlannerNotDoneTodos();
    const scheduledTodoIds = getPlannerActiveScheduledTodoIds();
    const sortedTodos = typeof compareTodosByDueDate === 'function' ? [...allNotDone].sort(compareTodosByDueDate) : [...allNotDone];
    bridge.syncNotDoneTodos(sortedTodos.map(todo => _buildPlannerSideTodoItem(todo, scheduledTodoIds)));
  }
}

// Quick schedule action from the sidebar list
function quickScheduleTodo(todoId, todoTitle) {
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

function _buildPlannerGridState() {
  const days = getPlannerDaysToDisplay();
  const locale = getAppLocale();

  let weekTitle;
  if (days.length === 0) {
    weekTitle = { mode: 'empty', text: '' };
  } else if (days.length === 1) {
    const d = days[0];
    const options = { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' };
    weekTitle = { mode: 'single', text: new Intl.DateTimeFormat(locale, options).format(d) };
  } else {
    const startStr = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(days[0]);
    const endStr = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(days[days.length - 1]);
    const year = days[0].getFullYear();
    const weekNum = _getPlannerIsoWeekNumber(days[0]);
    weekTitle = { mode: 'range', text: `${startStr} – ${endStr}, ${year}`, weekNum };
  }

  const todayStr = formatLocalDateValue(new Date());
  const dayNames = t('week.dayNames') || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const gridDays = days.map((colDate, idx) => {
    const colDateStr = formatLocalDateValue(colDate);
    const isToday = colDateStr === todayStr;
    const isReviewed = isDailyReviewDateReviewed(colDateStr);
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
      title: ev.title || 'Out of Office',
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

function openPlanEventModalById(eventId) {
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
    const creationModal = document.getElementById('planner-dynamic-modal');
    if (creationModal && creationModal.getAttribute('data-is-creation') === 'true') {
      syncPlannerModalCreationPreview();
    } else {
      removePlannerCreatePreview();
    }
  }
}

// ── Drag-to-Create & Preview Event State ──
let _dragCreateState = null;
let _activePlannerCreationPreviewEl = null;

function removePlannerCreatePreview() {
  if (_activePlannerCreationPreviewEl) {
    _activePlannerCreationPreviewEl.remove();
    _activePlannerCreationPreviewEl = null;
  }
  document.querySelectorAll('.planner-create-preview').forEach(el => el.remove());
}

function updateOrCreatePlannerCreationPreview({ dateStr, startMins, endMins, type = 'call', title = '' }) {
  if (!dateStr || isNaN(startMins) || isNaN(endMins) || endMins <= startMins) {
    removePlannerCreatePreview();
    return null;
  }

  const colEl = document.querySelector(`.planner-day-col[data-date="${dateStr}"]`);
  if (!colEl) {
    removePlannerCreatePreview();
    return null;
  }

  let preview = _activePlannerCreationPreviewEl;
  if (!preview || !preview.parentElement || preview.parentElement !== colEl) {
    removePlannerCreatePreview();
    preview = document.createElement('div');
    colEl.appendChild(preview);
    _activePlannerCreationPreviewEl = preview;
  }

  const startTime = minutesToTime(startMins);
  const endTime = minutesToTime(endMins);
  const top = startMins * (80 / 60);
  const height = Math.max(15, endMins - startMins) * (80 / 60);
  const isShort = (endMins - startMins) <= 15;

  preview.className = `planner-event-card planner-create-preview event-${type}${isShort ? ' short-event' : ''}`;
  preview.style.top = `${top}px`;
  preview.style.height = `${height}px`;
  preview.style.left = '4px';
  preview.style.width = 'calc(100% - 28px)';
  preview.style.pointerEvents = 'none';
  preview.style.zIndex = '100';
  preview.style.boxSizing = 'border-box';

  const defaultNewEventText = t('planner.newEvent') || 'New Event';
  const displayTitle = title ? title : `+ ${defaultNewEventText}`;

  preview.innerHTML = `
    <div class="planner-event-main-col">
      <div class="planner-event-title">${escH(displayTitle)}</div>
    </div>
    <div class="planner-event-time-col">
      <span class="planner-event-time-pill">${startTime}–${endTime}</span>
    </div>
  `;

  return preview;
}

function syncPlannerModalCreationPreview() {
  const modalEl = document.getElementById('planner-dynamic-modal');
  if (!modalEl || modalEl.getAttribute('data-is-creation') !== 'true') {
    removePlannerCreatePreview();
    return;
  }

  const type = document.getElementById('pe-type')?.value || 'call';
  const title = document.getElementById('pe-title')?.value?.trim() || '';
  const dateStr = document.getElementById('pe-date')?.value || '';
  const startTime = document.getElementById('pe-start-time')?.value || '';
  const endTime = document.getElementById('pe-end-time')?.value || '';
  const alldayCheckbox = document.getElementById('pe-ooo-allday');
  const isAllDay = type === 'ooo' && alldayCheckbox && alldayCheckbox.checked;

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

function handlePlannerEmptyMouseDown(e, dateStr, slotStartMins) {
  if (e.button !== 0) return; // Only left click
  if (_plannerCloneState) return; // Clone mode: let the clone placement handler deal with this click

  const duration = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
  const maxMins = 1440; // 24:00 cap, allowing overlapping blocks anywhere

  const actualDuration = Math.min(duration, maxMins - slotStartMins);

  _dragCreateState = {
    dateStr,
    originMins: slotStartMins,
    startMins: slotStartMins,
    endMins: slotStartMins + actualDuration,
    defaultEndMins: slotStartMins + actualDuration, // used on quick click
    maxMins: maxMins,
    startY: e.clientY,
    hasDragged: false,
    colEl: e.currentTarget.closest('.planner-day-col')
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

function _plannerEmptyMouseMove(e) {
  if (!_dragCreateState) return;

  const dist = Math.abs(e.clientY - _dragCreateState.startY);
  if (dist > 8) {
    _dragCreateState.hasDragged = true;
  }

  if (_dragCreateState.hasDragged) {
    const colRect = _dragCreateState.colEl.getBoundingClientRect();
    const y = e.clientY - colRect.top;

    const minMins = 0; // 00:00
    let currentMins = minMins + (y / (80 / 60));

    // snap to 15 mins
    currentMins = Math.round(currentMins / 15) * 15;

    const origin = _dragCreateState.originMins != null ? _dragCreateState.originMins : _dragCreateState.startMins;
    let start, end;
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

function _plannerEmptyMouseUp(e) {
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
function isPlannerEventLinked(evtA, evtB) {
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

function _computePlannerDayEventLayoutItems(dateStr) {
  // 1. Find events that start today (excluding full-day OOO — those are shown as banners in the header)
  const startsToday = plannerEvents.filter(e => e.date === dateStr && !(e.type === 'ooo' && e.allDay));

  // 2. Find events that started yesterday but cross midnight (end on dateStr)
  let startsYesterday = [];
  try {
    const prevDate = new Date(parseLocalDateValue(dateStr));
    prevDate.setDate(prevDate.getDate() - 1);
    const prevDateStr = formatLocalDateValue(prevDate);
    startsYesterday = plannerEvents.filter(e => e.date === prevDateStr && timeToMinutes(e.endTime) < timeToMinutes(e.startTime));
  } catch (err) {
    console.error('Failed to get yesterday date:', err);
  }

  // 3. Find covering all-day OOO events
  const coveringOooEvents = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
    ? plannerEvents.filter(e => e.type === 'ooo' && e.allDay && dateStr >= e.date && dateStr <= (e.endDate || e.date))
    : [];

  // 4. Map to rendering item format: { event, start, end }
  const defaultWorkStartMins = timeToMinutes(workStartTime || '09:00');
  const defaultWorkEndMins = timeToMinutes(workEndTime || '18:30');
  const fallbackStart = !isNaN(defaultWorkStartMins) ? defaultWorkStartMins : 540;
  const fallbackEnd = (!isNaN(defaultWorkEndMins) && defaultWorkEndMins > fallbackStart) ? defaultWorkEndMins : Math.min(1440, fallbackStart + 570);

  const todayItems = startsToday.map(e => {
    let start = timeToMinutes(e.startTime, false);
    let end = timeToMinutes(e.endTime, true);
    const isTimeInvalid = isNaN(start) || isNaN(end) || (end <= start && !(end === 1440 && start < 1440));

    if (isTimeInvalid) {
      start = fallbackStart;
      const dur = parseInt(e.duration, 10) || 30;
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

  const yesterdayItems = startsYesterday.map(e => {
    const end = timeToMinutes(e.endTime);
    return {
      event: e,
      start: 0,
      end: isNaN(end) ? 0 : end,
      isContinuationFromYesterday: true
    };
  });

  const oooItems = coveringOooEvents.map(e => ({
    event: e,
    start: fallbackStart,
    end: fallbackEnd,
    isAllDayOoo: true
  }));

  let proposalItems = [];
  const MAX_DAY_PROPOSALS_RENDERED = 50;
  const isProposalsActive = (typeof showPlannerProposals !== 'undefined' && showPlannerProposals) || (typeof window !== 'undefined' && window.showPlannerProposals);
  const currentProposals = (typeof getPlannerProposals === 'function') ? getPlannerProposals() : plannerProposals;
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
        const dur = (typeof parsePlannerDuration === 'function' ? parsePlannerDuration(p.duration, 30) : (parseInt(p.duration, 10) || 30));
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

  const selectedEvent = selectedPlannerEventId ? plannerEvents.find(e => e.id === selectedPlannerEventId) : null;

  const sortedEvents = allItems.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - a.end; // longer events first
  });

  // Group into contiguous overlapping clusters
  const clusters = [];
  let currentCluster = [];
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
    const columns = [];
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

  const matchesTypeFilter = (evType, filter) => {
    if (!filter) return true;
    if (filter === 'call') return evType === 'call' || evType === 'sync';
    if (filter === 'work') return evType === 'work' || evType === 'todo';
    if (filter === 'prep') return evType === 'prep';
    return evType === filter;
  };

  return sortedEvents.map((item, idx) => {
    const event = item.event;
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
    const safeType = /^[a-z]+$/.test(event.type) ? event.type : 'work';

    if (item.isProposed) {
      const isDraft = !!(event.isDraft || event.source === 'Draft');
      const timeLabel = item.isTimeInvalid ? '??:??' : `${event.startTime} - ${event.endTime}`;
      const ariaLabel = isDraft
        ? `${event.title || 'Draft Event'}, ${t('planner.draftBadge') || 'Draft'}`
        : `${event.title || 'Proposed Event'}, ${t('planner.proposedByAgent')}`;
      return {
        key: `${dateStr}:prop:${event.id || idx}:${item.start}`,
        id: event.id,
        title: event.title || t('planner.blockLabel') || 'Event',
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

    const isSelected = selectedPlannerEventId === event.id;
    let isHighlighted = false;
    let isDimmed = false;
    if (selectedEvent) {
      if (event.id === selectedPlannerEventId || isPlannerEventLinked(selectedEvent, event)) {
        isHighlighted = true;
      } else {
        isDimmed = true;
      }
    }
    const isFilteredOut = !!(_plannerTypeFilter && !matchesTypeFilter(event.type, _plannerTypeFilter));
    const timeLabel = item.isAllDayOoo
      ? (t('planner.allDayBadge') || 'All day')
      : (item.isTimeInvalid ? '??:??' : (event.startTime || '??:??'));
    const ariaLabel = `${event.title || 'Event'}${item.isAllDayOoo ? `, ${t('planner.allDayBadge') || 'All day'}` : (event.startTime && event.endTime ? `, ${event.startTime} to ${event.endTime}` : '')}`;

    return {
      key: `${dateStr}:${item.isContinuationFromYesterday ? 'cont' : 'ev'}:${event.id || idx}:${item.start}`,
      id: event.id,
      title: event.title || t('planner.oooFullDayBanner') || 'Out of Office',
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

function _buildPlannerDayGridEvents(dateStr) {
  return _computePlannerDayEventLayoutItems(dateStr).map(({ _rawEvent, ...rest }) => rest);
}

function renderPlannerEventsForDayHTML(dateStr) {
  const layoutItems = _computePlannerDayEventLayoutItems(dateStr);
  if (layoutItems.length === 0) return '';

  let html = '';

  for (const item of layoutItems) {
    const event = item._rawEvent;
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
      ? `<span style="font-size:0.72rem;opacity:0.85;display:block;margin-top:2px;">👥 ${escH(item.collaborators.join(', '))}</span>`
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

// Convert "HH:MM" to absolute minutes in day
function timeToMinutes(timeStr, isEndTime = false) {
  if (!timeStr) return NaN;
  const parts = String(timeStr).split(':');
  if (parts.length < 2) return NaN;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return NaN;
  if (isEndTime && h === 0 && m === 0) return 1440;
  if (h === 24 && m === 0) return 1440;
  return h * 60 + m;
}

function plannerEventSupportsNoteAction(event) {
  return !!event && event.type !== 'custom' && event.type !== 'ooo';
}

function getPlannerEventEffectiveNoteId(event) {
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

function getPlannerEventNoteActionLabel(event) {
  if (!event) return t('planner.openNote');
  const effectiveNoteId = getPlannerEventEffectiveNoteId(event);
  if (effectiveNoteId && (typeof getNoteById !== 'function' || getNoteById(effectiveNoteId))) {
    return t('planner.openNote');
  }
  return t('planner.generateNewNote') || 'Generate new note';
}

function getPlannerNoteSavingStageText() {
  const isCloud = typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase';
  return isCloud
    ? (t('planner.writingNoteContent') || 'Encrypting and saving note content...')
    : (t('planner.savingNoteContentLocal') || 'Saving note content...');
}
if (typeof window !== 'undefined') window.getPlannerNoteSavingStageText = getPlannerNoteSavingStageText;
if (typeof globalThis !== 'undefined') globalThis.getPlannerNoteSavingStageText = getPlannerNoteSavingStageText;

function _createPlannerProgressDialog(logName, resolvedTitle, resolvedMessage) {
  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.showProgress === 'function') {
    dialogsBridge.showProgress({ title: resolvedTitle, message: resolvedMessage });
    let isClosed = false;
    const watchdogTimer = setTimeout(() => {
      if (!isClosed) {
        console.warn(`[${logName}] Watchdog timer fired: auto-dismissing progress dialog`);
        closeFn();
      }
    }, 10000);

    const closeFn = () => {
      if (isClosed) return;
      isClosed = true;
      clearTimeout(watchdogTimer);
      if (typeof window !== 'undefined' && window.AppBridge?.setProgressBar) {
        try { window.AppBridge.setProgressBar(-1); } catch (_e) {}
      }
      dialogsBridge.hideProgress?.();
    };

    closeFn.updateStage = (stageText, detailText, percentage) => {
      dialogsBridge.updateProgress?.({
        message: stageText || undefined,
        detail: detailText || '',
        percentage,
      });
      if (percentage !== undefined && typeof window !== 'undefined' && window.AppBridge?.setProgressBar) {
        const pct = Math.max(0, Math.min(100, typeof percentage === 'number' ? percentage : 0));
        window.AppBridge.setProgressBar(pct / 100);
      }
    };

    closeFn.update = (nextMessage, percentage) => {
      closeFn.updateStage(nextMessage, null, percentage);
    };

    closeFn.close = closeFn;
    return closeFn;
  }
  const noopClose = () => {};
  noopClose.updateStage = () => {};
  noopClose.update = () => {};
  noopClose.close = noopClose;
  return noopClose;
}

function showPlannerNoteGenerationProgress(message, customTitle) {
  return _createPlannerProgressDialog(
    'showPlannerNoteGenerationProgress',
    customTitle || t('planner.generatingNoteTitle') || 'Generating note',
    message || t('planner.generatingNoteMessage') || 'Please wait while the note is being generated...'
  );
}

function showPlannerBlocCreationProgress(message, customTitle) {
  return _createPlannerProgressDialog(
    'showPlannerBlocCreationProgress',
    customTitle || t('planner.creatingBlocTitle') || 'Creating bloc',
    message || t('planner.creatingBlocMessage') || 'Please wait while the bloc is being scheduled...'
  );
}

function findNextAvailablePlannerSlot(durationMins) {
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
function _findSmartPrepSlot(callDate, callStartTime, prepDurationMins, events = plannerEvents) {
  const workStartMin = timeToMinutes(workStartTime || '09:00');
  const workEndMin = timeToMinutes(workEndTime || '18:30');
  const callStartMin = timeToMinutes(callStartTime);

  const now = new Date();
  const nowDateStr = formatLocalDateValue(now);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  function eventsOnDate(dateStr) {
    return events.filter(e => e.date === dateStr);
  }

  function isSlotFree(dateStr, slotStart, slotEnd) {
    return !eventsOnDate(dateStr).some(ev => {
      const evStart = timeToMinutes(ev.startTime);
      const evEnd = timeToMinutes(ev.endTime);
      return slotStart < evEnd && slotEnd > evStart;
    });
  }

  function isInFuture(dateStr, slotStart) {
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
  const prevDate = new Date(callDate);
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

function _plannerUpdateSuggestions() {
  const dateEl = document.getElementById('pe-date');
  const startEl = document.getElementById('pe-start-time');
  const durEl = document.getElementById('pe-duration');
  const endEl = document.getElementById('pe-end-time');
  const container = document.getElementById('pe-time-suggestions');
  if (!dateEl || !startEl || !durEl || !container) return;

  const dateVal = dateEl.value;
  const startVal = startEl.value;
  if (!dateVal || !startVal) {
    container.innerHTML = '';
    return;
  }

  let durationMins = 30;
  if (durEl.value === 'custom') {
    if (endEl) {
      const s = timeToMinutes(startVal);
      const e = timeToMinutes(endEl.value);
      if (!isNaN(s) && !isNaN(e) && e > s) {
        durationMins = e - s;
      }
    }
  } else {
    durationMins = parseInt(durEl.value, 10) || 30;
  }

  const startMins = timeToMinutes(startVal);
  const workEndMins = timeToMinutes(workEndTime || '18:30');

  const modalEl = document.getElementById('planner-dynamic-modal');
  const currentEventId = modalEl ? modalEl.getAttribute('data-event-id') : '';

  const dayEvents = plannerEvents.filter(e => e.date === dateVal && e.id !== currentEventId);

  const slots = [];
  // Generate the next 8 slots in 15-minute increments that fit within the work day
  for (let currentMins = startMins + 15; currentMins + durationMins <= workEndMins && slots.length < 8; currentMins += 15) {
    const slotStart = currentMins;
    const slotEnd = currentMins + durationMins;

    const hasOverlap = dayEvents.some(ev => {
      const evStart = timeToMinutes(ev.startTime);
      const evEnd = timeToMinutes(ev.endTime);
      return (slotStart < evEnd && slotEnd > evStart);
    });

    slots.push({
      time: minutesToTime(slotStart),
      booked: hasOverlap
    });
  }

  if (slots.length > 0) {
    container.innerHTML = `
      <span style="color:var(--text-muted);font-weight:600;margin-right:4px;">Suggested:</span>
      ${slots.map(slot => {
      if (slot.booked) {
        return `
            <span class="planner-suggestion-btn booked" title="${escA(t('planner.alreadyBookedTooltip'))}">
              ${slot.time}
            </span>
          `;
      } else {
        return `
            <button type="button" class="planner-suggestion-btn" onclick="_plannerSelectSuggestion('${slot.time}')" title="${escA(t('planner.suggestionTimeTooltip') || 'Select this suggested start time')}">
              ${slot.time}
            </button>
          `;
      }
    }).join('')}
    `;
  } else {
    container.innerHTML = `<span style="color:var(--text-muted);font-style:italic;">No suggested times available after ${escH(startVal)}</span>`;
  }
}

function _plannerSelectSuggestion(time) {
  const startEl = document.getElementById('pe-start-time');
  if (startEl) {
    startEl.value = time;
    _plannerSyncEndFromDuration();
    _plannerUpdateSuggestions();
  }
}

window._plannerSelectSuggestion = _plannerSelectSuggestion;

// Draw red visual line for the current hour/minute
function drawCurrentTimeLine() {
  // Remove existing indicators and gutter badges
  document.querySelectorAll('.planner-current-time-indicator, .planner-current-time-gutter-badge').forEach(el => el.remove());

  const todayStr = (typeof formatLocalDateValue === 'function')
    ? formatLocalDateValue(new Date())
    : new Date().toISOString().slice(0, 10);
  const todayCol = document.querySelector(`.planner-day-col[data-date="${todayStr}"]`)
    || document.querySelector('.planner-day-col.today');
  if (!todayCol) return;

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  // Grid covers 24h
  if (currentMinutes >= 0 && currentMinutes <= 1440) {
    const top = currentMinutes * (80 / 60);
    const indicator = document.createElement('div');
    indicator.className = 'planner-current-time-indicator';
    indicator.style.top = `${top}px`;
    
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const badge = document.createElement('span');
    badge.className = 'planner-current-time-badge';
    badge.textContent = timeStr;
    indicator.appendChild(badge);

    todayCol.appendChild(indicator);

    // Also draw badge on the left time gutter column
    const timeCol = document.querySelector('.planner-time-col');
    if (timeCol) {
      const gutterBadge = document.createElement('div');
      gutterBadge.className = 'planner-current-time-gutter-badge';
      gutterBadge.style.top = `${top}px`;
      gutterBadge.textContent = timeStr;
      timeCol.appendChild(gutterBadge);
    }
  }
}
window.drawCurrentTimeLine = drawCurrentTimeLine;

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
window.clearPlannerCurrentTimeLineRefresh = clearPlannerCurrentTimeLineRefresh;

function schedulePlannerCurrentTimeLineRefresh() {
  clearPlannerCurrentTimeLineRefresh();

  const tick = () => {
    const visiblePanel = document.getElementById('planner-panel');
    if (visiblePanel && visiblePanel.style.display !== 'none' && (typeof activeTab === 'undefined' || activeTab === 'planner')) {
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
window.schedulePlannerCurrentTimeLineRefresh = schedulePlannerCurrentTimeLineRefresh;

function _computePlannerDayZonesData(dateStr) {
  const workStartMin = timeToMinutes(workStartTime || '09:00');
  const workEndMin = timeToMinutes(workEndTime || '18:30');
  const gridStart = 0; // 00:00
  const gridEnd = 1440; // 24:00
  const pxPerMin = 80 / 60;

  const offHoursZones = [];
  const preWorkH = Math.max(0, workStartMin - gridStart);
  if (preWorkH > 0) {
    offHoursZones.push({ topPx: 0, heightPx: preWorkH * pxPerMin });
  }
  const postWorkStart = Math.min(gridEnd, workEndMin);
  const postWorkH = gridEnd - postWorkStart;
  if (postWorkH > 0) {
    offHoursZones.push({ topPx: (postWorkStart - gridStart) * pxPerMin, heightPx: postWorkH * pxPerMin });
  }

  const dayEvents = plannerEvents
    .filter(e => e.date === dateStr)
    .map(e => ({ s: timeToMinutes(e.startTime), en: timeToMinutes(e.endTime) }))
    .filter(e => !isNaN(e.s) && !isNaN(e.en) && e.en > e.s)
    .sort((a, b) => a.s - b.s);

  const unplannedSlots = [];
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

function _startPlannerEventResize(e, eventId, edge) {
  e.stopPropagation();
  e.preventDefault();
  const evObj = plannerEvents.find(ev => ev.id === eventId);
  if (!evObj) return;

  const targetEl = e.currentTarget;
  const card = targetEl?.closest?.('.planner-event-card');
  const col = card?.closest?.('.planner-day-col');
  if (!card || !col) return;

  const colRect = col.getBoundingClientRect();
  const pxPerMin = 80 / 60;
  const gridStart = 0;

  const startMinRaw = timeToMinutes(evObj.startTime);
  const endMinRaw = timeToMinutes(evObj.endTime);
  const isTimeInvalid = isNaN(startMinRaw) || isNaN(endMinRaw) || endMinRaw <= startMinRaw;
  const defaultWorkStartMins = timeToMinutes(workStartTime || '09:00');
  const isBottom = edge === 'bottom';
  const anchorStartMin = isTimeInvalid ? defaultWorkStartMins : startMinRaw;
  const anchorEndMin = isTimeInvalid ? (defaultWorkStartMins + (parseInt(evObj.duration, 10) || 30)) : endMinRaw;

  const tooltip = document.createElement('div');
  tooltip.className = 'planner-resize-tooltip';
  document.body.appendChild(tooltip);

  function onMove(mv) {
    const y = mv.clientY - colRect.top;
    const rawMin = gridStart + y / pxPerMin;
    const snapped = Math.round(rawMin / 15) * 15;
    if (isBottom) {
      const newEndMin = Math.max(anchorStartMin + 15, Math.min(1440, snapped));
      const newEndTime = minutesToTime(newEndMin);
      card.style.height = `${(newEndMin - anchorStartMin) * pxPerMin}px`;
      const elStart = card.querySelector('.planner-event-time-start');
      const elEnd = card.querySelector('.planner-event-time-end');
      if (elStart) elStart.textContent = evObj.startTime;
      if (elEnd) elEnd.textContent = newEndTime;
      card.classList.toggle('short-event', (newEndMin - anchorStartMin) <= 15);
      card._pendingEndTime = newEndTime;
      tooltip.textContent = `${evObj.startTime} – ${newEndTime}`;
    } else {
      const newStartMin = Math.min(anchorEndMin - 15, Math.max(0, snapped));
      const newStartTime = minutesToTime(newStartMin);
      card.style.top = `${(newStartMin - gridStart) * pxPerMin}px`;
      card.style.height = `${(anchorEndMin - newStartMin) * pxPerMin}px`;
      const elStart = card.querySelector('.planner-event-time-start');
      const elEnd = card.querySelector('.planner-event-time-end');
      if (elStart) elStart.textContent = newStartTime;
      if (elEnd) elEnd.textContent = evObj.endTime;
      card.classList.toggle('short-event', (anchorEndMin - newStartMin) <= 15);
      card._pendingStartTime = newStartTime;
      tooltip.textContent = `${newStartTime} – ${evObj.endTime}`;
    }
    tooltip.style.left = `${mv.clientX + 14}px`;
    tooltip.style.top = `${mv.clientY - 18}px`;
  }

  function onUp() {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    tooltip.remove();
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
function selectPlannerEvent(eventId) {
  selectedPlannerEventId = selectedPlannerEventId === eventId ? null : eventId;
  if (selectedPlannerEventId) {
    plannerActivePaneTab = 'details';
    try { sessionStorage.setItem('secretaryPlannerActivePaneTab', plannerActivePaneTab); } catch (e) { }
  }
  renderPlanner();
}

// Click empty space cell to schedule
function clickEmptySlot(dateStr, startTime, endTime) {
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

  if (!selectedPlannerEventId) {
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
  let eventGroupTags = [];
  let eventMajorTags = [];
  let eventTopicTags = [];
  let tags = [];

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
        tags = [...new Set([todo.priority, todo.status].filter(Boolean))];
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
  const relatedNotes = [];
  const seenRelated = new Set();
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

  const eventTypeLabel = t(`planner.${event.type}`) || event.type;

  let btnContainer = '';
  if (plannerEventSupportsNoteAction(event)) {
    const noteActionLabel = getPlannerEventNoteActionLabel(event);
    btnContainer += `
      <button class="planner-inspector-action-btn primary" onclick="openNoteForEvent(plannerEvents.find(e => e.id === ${jq(event.id)}))" title="${escA(noteActionLabel)}">
        ${escH(noteActionLabel)}
      </button>
    `;
  }

  const noteAssociationEntries = [];
  const noteSeenIds = new Set();
  const pushNoteEntry = (note, selected = false) => {
    if (!note || !note.id || noteSeenIds.has(note.id)) return;
    noteSeenIds.add(note.id);
    noteAssociationEntries.push({ note, selected });
  };
  if (effectiveNoteId) pushNoteEntry(getNoteById(effectiveNoteId), true);
  relatedNotes.forEach(note => pushNoteEntry(note, false));
  noteAssociationEntries.sort((a, b) => _plannerInspectorEventSortDate(a.note, b.note));

  const linkedTodoIds = getPlannerEventLinkedTodoIds(event, { includePrimary: false });
  const todoAssociationEntries = [];
  const todoSeenIds = new Set();
  const pushTodoEntry = (todo, selected = false) => {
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
      title: prep.title || 'Prep',
      subtitle: `${prep.date || ''} · ${prep.startTime || ''}-${prep.endTime || ''}`.trim(),
      rowTitle: t('planner.focusPrepSessionTooltip') || 'Click or double-click to focus preparation session',
      removeTitle: t('planner.removePreparationSession') || 'Remove preparation session',
      onClick: () => selectPlannerEventAndFocus(prep.id),
      onDblClick: () => selectPlannerEventAndFocus(prep.id),
      onRemove: () => removePlannerInspectorPrepAssociation(event.id, prep.id)
    }));

    const noteRows = [];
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
      noteRows.push({
        id: `note-${note.id}`,
        title: note.title || 'Untitled',
        subtitle: _plannerNoteSubtitle(note, event),
        selected: !!entry.selected,
        rowTitle: t('planner.openLinkedNoteTooltip') || 'Click or double-click to open note',
        removeTitle: t('planner.removeToChange') || 'Remove to change',
        onClick: () => openPlannerLinkedNote(note.id),
        onDblClick: () => openPlannerLinkedNote(note.id),
        onRemove: () => removePlannerInspectorNoteAssociation(event.id, note.id)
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
      eventType: event.type,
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
function getRelatedNotesForTags(tags, excludeNoteId, limit = 6) {
  if (!tags || !tags.length) return [];

  // Find source note if possible to extract exact tag fields
  const sourceNote = manifest.find(n => n.id === excludeNoteId || n.path === excludeNoteId);

  let sourceGroups = [];
  let sourceMajors = [];
  let sourceTopics = [];

  if (sourceNote) {
    sourceGroups = (sourceNote.group_tags || []).map(t => String(t).toLowerCase());
    sourceMajors = (sourceNote.major_topic_tags || []).map(t => String(t).toLowerCase());
    sourceTopics = (sourceNote.topic_tags || []).map(t => String(t).toLowerCase());
  } else {
    // Fallback classification
    const knownGroups = new Set(knownTagsForType('group').map(t => String(t).toLowerCase()));
    const knownMajors = new Set(knownTagsForType('major').map(t => String(t).toLowerCase()));
    const knownTopics = new Set(knownTagsForType('topic').map(t => String(t).toLowerCase()));

    tags.forEach(t => {
      const lower = String(t).toLowerCase();
      if (knownGroups.has(lower)) sourceGroups.push(lower);
      if (knownMajors.has(lower)) sourceMajors.push(lower);
      if (knownTopics.has(lower)) sourceTopics.push(lower);
    });
  }

  function noteHasTag(noteList, sourceList) {
    if (typeof window.tagArrayContains === 'function') {
      return (sourceList || []).some(srcTag => window.tagArrayContains(noteList, srcTag));
    }
    return (noteList || []).some(t => (sourceList || []).includes(String(t).toLowerCase()));
  }

  const scoredNotes = [];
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

function normalizePlannerLinkedNoteIds(noteIds, primaryNoteId = '') {
  const primary = String(primaryNoteId || '').trim();
  const cleaned = Array.from(new Set((Array.isArray(noteIds) ? noteIds : [])
    .map(v => String(v || '').trim())
    .filter(Boolean)));
  if (primary && !cleaned.includes(primary)) cleaned.unshift(primary);
  return cleaned;
}

function getPlannerEventLinkedNoteIds(event, options = {}) {
  const includePrimary = options.includePrimary !== false;
  if (!event) return [];
  const primary = String(event.noteId || '').trim();
  const linked = Array.isArray(event.linkedNoteIds) ? event.linkedNoteIds : [];
  if (includePrimary) return normalizePlannerLinkedNoteIds([primary, ...linked], primary);
  return normalizePlannerLinkedNoteIds(linked).filter(id => id !== primary);
}

function normalizePlannerLinkedTodoIds(todoIds, primaryTodoId = '') {
  const primary = String(primaryTodoId || '').trim();
  const cleaned = Array.from(new Set((Array.isArray(todoIds) ? todoIds : [])
    .map(v => String(v || '').trim())
    .filter(Boolean)));
  if (primary && !cleaned.includes(primary)) cleaned.unshift(primary);
  return cleaned;
}

function getPlannerEventLinkedTodoIds(event, options = {}) {
  const includePrimary = options.includePrimary !== false;
  if (!event) return [];
  const primary = String(event.todoId || '').trim();
  const linked = Array.isArray(event.linkedTodoIds) ? event.linkedTodoIds : [];
  if (includePrimary) return normalizePlannerLinkedTodoIds([primary, ...linked], primary);
  return normalizePlannerLinkedTodoIds(linked).filter(id => id !== primary);
}

async function setPlannerEventAssociatedNote(eventId, noteId, shouldLink = true) {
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

async function syncPlannerAssociationsFromNote(noteId, { addedNoteId = '', addedTodoId = '' } = {}) {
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

function getIntrinsicAssociatedNotesForPlannerEvent(event, limit = 6) {
  if (!event || !Array.isArray(plannerEvents)) return [];

  const sourceNoteId = event.noteId || '';
  const sourceDate = event.date || '';
  const byNoteId = new Map();

  const explicitLinked = getPlannerEventLinkedNoteIds(event, { includePrimary: false });
  explicitLinked.forEach(id => {
    if (id === sourceNoteId) return;
    const pseudoEvent = {
      id: `linked-${id}`,
      noteId: id,
      date: sourceDate,
      startTime: event.startTime || ''
    };
    byNoteId.set(id, pseudoEvent);
  });

  if (!event.recurrenceId) {
    return Array.from(byNoteId.values())
      .map(e => getNoteById(e.noteId))
      .filter(Boolean)
      .slice(0, Math.max(0, limit));
  }

  plannerEvents
    .filter(e => e && e.recurrenceId === event.recurrenceId && e.type !== 'prep' && e.noteId && e.noteId !== sourceNoteId)
    .forEach(e => {
      const existing = byNoteId.get(e.noteId);
      if (!existing) {
        byNoteId.set(e.noteId, e);
        return;
      }
      const existingDelta = Math.abs(new Date(existing.date || 0).getTime() - new Date(sourceDate || 0).getTime());
      const nextDelta = Math.abs(new Date(e.date || 0).getTime() - new Date(sourceDate || 0).getTime());
      if (nextDelta < existingDelta || (nextDelta === existingDelta && (e.startTime || '') < (existing.startTime || ''))) {
        byNoteId.set(e.noteId, e);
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
    .map(e => ({ event: e, note: getNoteById(e.noteId) }))
    .filter(entry => !!entry.note)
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
if (typeof window !== 'undefined') window.closePlannerDynamicModal = closePlannerDynamicModal;

function getHeaderPrefixAndSuffix(type, lang, isEdit = false) {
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

function getHeaderOptionsHtml(lang, currentType) {
  const isSelected = (t_val) => t_val === currentType ? 'selected' : '';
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
function getAllDatesInRange(startStr, endStr) {
  const dates = [];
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

function _setPlannerModalFieldVisible(el, visible, animate = true) {
  if (!el) return;
  if (visible) {
    const isCurrentlyHidden = el.style.display === 'none';
    el.style.display = '';
    if (animate && isCurrentlyHidden) {
      el.classList.remove('planner-field-animate-in');
      void el.offsetWidth;
      el.classList.add('planner-field-animate-in');
    }
  } else {
    el.style.display = 'none';
    el.classList.remove('planner-field-animate-in');
  }
}

/**
 * Toggle the time-fields row and end-date row visibility for OOO full-day mode.
 * Called from the allday checkbox onchange and from togglePlannerModalFields.
 */
function _plannerToggleOooAllDay(checked, animate = true) {
  // Hide/show start-time, duration, end-time wrappers (keep date wrapper visible)
  const startTimeWrapper = document.getElementById('pe-start-time')?.closest('.pe-time-field-wrapper');
  const durationWrapper = document.getElementById('pe-duration')?.closest('.pe-time-field-wrapper');
  const endTimeWrapper = document.getElementById('pe-end-time-field') || document.getElementById('pe-end-time')?.closest('.pe-time-field-wrapper');
  if (startTimeWrapper) _setPlannerModalFieldVisible(startTimeWrapper, !checked, animate);
  if (durationWrapper)  _setPlannerModalFieldVisible(durationWrapper, !checked, animate);
  if (endTimeWrapper) {
    const durEl = document.getElementById('pe-duration');
    const isCustom = durEl?.value === 'custom';
    _setPlannerModalFieldVisible(endTimeWrapper, !checked && isCustom, animate);
  }

  // Hide suggestions container as well
  const suggestionsContainer = document.getElementById('pe-time-suggestions');
  if (suggestionsContainer) _setPlannerModalFieldVisible(suggestionsContainer, !checked, animate);

  const endDateRow = document.getElementById('pe-ooo-enddate-row');
  if (endDateRow) _setPlannerModalFieldVisible(endDateRow, checked, animate);

  // Hide recurrence when full-day (recurrence doesn't make sense for multi-day OOO)
  const recurrenceBtn = document.getElementById('pe-recurrence-btn');
  if (recurrenceBtn) _setPlannerModalFieldVisible(recurrenceBtn, !checked, animate);
}

/**
 * After saving a full-day OOO event, prompt the user to remove overlapping non-OOO events.
 */
async function promptCancelOverlappingBlocs(oooEvent) {
  const dates = getAllDatesInRange(oooEvent.date, oooEvent.endDate || oooEvent.date);
  if (!dates.length) return;
  const overlapping = plannerEvents.filter(e =>
    e.id !== oooEvent.id &&
    e.type !== 'ooo' &&
    dates.includes(e.date)
  );
  if (!overlapping.length) return;

  const msgTemplate = t('planner.oooRemoveOverlappingConfirm') ||
    'This OOO period covers {count} event(s) across {days} day(s). Would you like to remove them all?';
  const msg = msgTemplate
    .replace('{count}', overlapping.length)
    .replace('{days}', dates.length);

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
  toast(toastTemplate.replace('{count}', overlapping.length));
}

// ─── End OOO full-day helpers ────────────────────────────────────────────────

// Remove workstream from planner event
async function removeWorkstreamFromPlannerEvent(event, wsName) {
  if (!event) return;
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

  const domMajors = (typeof readTagEditor === 'function' && document.getElementById('pe-major-tags'))
    ? readTagEditor('pe-major-tags')
    : (event.major_topic_tags || []);
  const newMajors = domMajors.filter(m => m.toLowerCase() !== cleanTarget);
  event.major_topic_tags = newMajors;
  if (typeof populateTagEditor === 'function' && document.getElementById('pe-major-tags')) {
    populateTagEditor('pe-major-tags', newMajors, 'major');
  }

  if (event.noteId && typeof syncPlannerEventTagsToLinkedNote === 'function') {
    syncPlannerEventTagsToLinkedNote(event);
  }

  populatePlannerEventWorkstreamEditor(event);
}
window.removeWorkstreamFromPlannerEvent = removeWorkstreamFromPlannerEvent;

// Assign planner event to workstream and fill tags from favored selection group
async function assignPlannerEventToWorkstream(event, wsName) {
  if (!event) return;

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

    let memory = null;
    if (typeof WorkstreamMemoryEngine !== 'undefined' && typeof WorkstreamMemoryEngine.getMajorTopicMemory === 'function') {
      try {
        memory = await WorkstreamMemoryEngine.getMajorTopicMemory(wsName);
      } catch (e) {
        console.warn('Failed to load workstream memory for planner event assignment', e);
      }
    }

    const favGroup = (typeof getMostUsedSelectionGroup === 'function')
      ? getMostUsedSelectionGroup(wsName, memory)
      : (memory?.mappedTags?.tagGroups?.[0] || {});

    let tgGroup = (favGroup.group && favGroup.group !== '*') ? favGroup.group : '';
    let tgMajor = (favGroup.major && favGroup.major !== '*') ? favGroup.major : '';
    let tgTopic = (favGroup.topic && favGroup.topic !== '*') ? favGroup.topic : '';

    if (!tgMajor) {
      tgMajor = wsName;
    }

    if (tgGroup && typeof populateTagEditor === 'function' && document.getElementById('pe-group-tags')) {
      populateTagEditor('pe-group-tags', [tgGroup], 'group');
      event.group_tags = [tgGroup];
    }
    if (tgMajor && typeof populateTagEditor === 'function' && document.getElementById('pe-major-tags')) {
      populateTagEditor('pe-major-tags', [tgMajor], 'major');
      event.major_topic_tags = [tgMajor];
    }
    if (tgTopic && typeof populateTagEditor === 'function' && document.getElementById('pe-topic-tags')) {
      populateTagEditor('pe-topic-tags', [tgTopic], 'topic');
      event.topic_tags = [tgTopic];
    }

    if (event.noteId && typeof syncPlannerEventTagsToLinkedNote === 'function') {
      syncPlannerEventTagsToLinkedNote(event);
    }
  }

  populatePlannerEventWorkstreamEditor(event);
}
window.assignPlannerEventToWorkstream = assignPlannerEventToWorkstream;

// Populate workstream chips in planner event modal
function populatePlannerEventWorkstreamEditor(event) {
  const container = document.getElementById('pe-workstream-chip-selector');
  if (!container) return;

  const liveGroups = (typeof readTagEditor === 'function' && document.getElementById('pe-group-tags'))
    ? readTagEditor('pe-group-tags')
    : (event?.group_tags || []);
  const liveMajors = (typeof readTagEditor === 'function' && document.getElementById('pe-major-tags'))
    ? readTagEditor('pe-major-tags')
    : (event?.major_topic_tags || []);
  const liveTopics = (typeof readTagEditor === 'function' && document.getElementById('pe-topic-tags'))
    ? readTagEditor('pe-topic-tags')
    : (event?.topic_tags || []);

  const tempItem = {
    ...event,
    group_tags: liveGroups,
    major_topic_tags: liveMajors,
    topic_tags: liveTopics,
    workstream: event?.workstream || '',
    workstreams: Array.isArray(event?.workstreams) ? event.workstreams : (event?.workstream ? event.workstream.split(',').map(s => s.trim()).filter(Boolean) : [])
  };

  const workstreamDetails = (typeof detectWorkstreamDetailsForNote === 'function')
    ? detectWorkstreamDetailsForNote(tempItem, { group_tags: liveGroups, major_topic_tags: liveMajors, topic_tags: liveTopics })
    : [];

  const activeWorkstreamNames = workstreamDetails.map(d => d.name);
  if (event) {
    event.workstreams = activeWorkstreamNames;
    event.workstream = activeWorkstreamNames.join(', ');
  }

  container.innerHTML = '';

  const chipWrapper = document.createElement('div');
  chipWrapper.className = 'workstream-chip-wrap';
  chipWrapper.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;position:relative;';

  if (workstreamDetails.length > 0) {
    workstreamDetails.forEach(wsDetail => {
      const ws = wsDetail.name;
      const isAuto = !!wsDetail.isSelectionGroupMatch;
      const chip = document.createElement('span');
      chip.className = `workstream-chip active-workstream-chip ${isAuto ? 'workstream-chip-auto' : 'workstream-chip-manual'}`;

      let tooltipText = '';
      if (isAuto && wsDetail.matchedRule) {
        const ruleSummary = typeof formatSelectionGroupForTooltip === 'function'
          ? formatSelectionGroupForTooltip(wsDetail.matchedRule)
          : (typeof formatTagGroupSummary === 'function' ? formatTagGroupSummary(wsDetail.matchedRule) : '');
        const template = (typeof t === 'function' && t('editor.workstreamMatchedSelectionGroup'))
          || 'Matched by selection group: {group} (change tags to modify)';
        tooltipText = template.replace('{group}', ruleSummary || ws);
      } else if (isAuto) {
        tooltipText = (typeof t === 'function' && t('editor.workstreamDetectedTooltip'))
          || 'Workstream hit by tag selection';
      } else {
        tooltipText = (typeof t === 'function' && t('editor.workstreamManualTooltip'))
          || 'Manually assigned workstream (click ✕ to remove)';
      }

      chip.title = tooltipText;
      chip.innerHTML = `<span>${escH(ws)}</span>`;
      chip.onclick = (e) => {
        e.stopPropagation();
        togglePlannerWorkstreamDropdown(chipWrapper, activeWorkstreamNames, event);
      };

      if (!isAuto) {
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'workstream-chip-clear-btn';
        clearBtn.title = (typeof t === 'function' && t('editor.clearWorkstreamTooltip')) || `Remove ${ws} from block`;
        clearBtn.innerHTML = '✕';
        clearBtn.onclick = async (e) => {
          e.stopPropagation();
          await removeWorkstreamFromPlannerEvent(event, ws);
        };
        chip.appendChild(clearBtn);
      }

      chipWrapper.appendChild(chip);
    });

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'workstream-add-btn';
    addBtn.title = (typeof t === 'function' && t('editor.addWorkstreamTooltip')) || 'Add or select workstreams';
    addBtn.innerHTML = `<span style="font-size:0.85rem;font-weight:700;">+</span> <span style="font-size:0.65rem;opacity:0.6;">▾</span>`;
    addBtn.onclick = (e) => {
      e.stopPropagation();
      togglePlannerWorkstreamDropdown(chipWrapper, activeWorkstreamNames, event);
    };
    chipWrapper.appendChild(addBtn);
  } else {
    const emptyChip = document.createElement('span');
    emptyChip.className = 'workstream-chip workstream-chip-empty';
    emptyChip.title = (typeof t === 'function' && t('editor.addWorkstreamTooltip')) || 'Assign this block to a workstream';
    emptyChip.innerHTML = `<span>${escH((typeof t === 'function' && t('editor.noWorkstream')) || 'None')}</span> <span style="font-size:0.65rem;opacity:0.6;">▾</span>`;
    emptyChip.onclick = (e) => {
      e.stopPropagation();
      togglePlannerWorkstreamDropdown(chipWrapper, [], event);
    };
    chipWrapper.appendChild(emptyChip);
  }

  container.appendChild(chipWrapper);
}
window.populatePlannerEventWorkstreamEditor = populatePlannerEventWorkstreamEditor;

// Toggle dropdown for workstream selection in planner event modal
function togglePlannerWorkstreamDropdown(wrapper, activeWorkstreams = [], event = null) {
  const existing = wrapper.querySelector('.workstream-dropdown-menu');
  if (existing) {
    existing.remove();
    return;
  }
  document.querySelectorAll('.workstream-dropdown-menu').forEach(m => m.remove());

  const menu = document.createElement('div');
  menu.className = 'workstream-dropdown-menu';

  const activeList = Array.isArray(activeWorkstreams)
    ? activeWorkstreams
    : (activeWorkstreams ? [activeWorkstreams] : []);

  const workstreams = (typeof getKnownWorkstreamsList === 'function' ? getKnownWorkstreamsList() : []);

  // None option (clears all workstreams)
  const noneItem = document.createElement('button');
  noneItem.type = 'button';
  const isNone = activeList.length === 0;
  noneItem.className = 'workstream-dropdown-item' + (isNone ? ' active' : '');
  noneItem.title = t('editor.clearWorkstreamTooltip') || 'Remove all workstreams from block';
  noneItem.innerHTML = `<span>${escH(t('editor.noWorkstream') || 'None')}</span>${isNone ? '<span>✓</span>' : ''}`;
  noneItem.onclick = async (e) => {
    e.stopPropagation();
    menu.remove();
    if (event) {
      const details = (typeof detectWorkstreamDetailsForNote === 'function')
        ? detectWorkstreamDetailsForNote(event)
        : [];
      const autoMatched = details.filter(d => d.isSelectionGroupMatch);
      if (autoMatched.length > 0 && typeof toast === 'function') {
        toast(t('editor.workstreamAutoMatchedCannotRemoveToast') || 'This workstream is matched by tags. Change the tags to remove it.');
      }
      await assignPlannerEventToWorkstream(event, '');
    }
  };
  menu.appendChild(noneItem);

  if (workstreams.length > 0) {
    workstreams.forEach(ws => {
      const item = document.createElement('button');
      item.type = 'button';
      const isActive = activeList.some(w => w.toLowerCase() === ws.toLowerCase());
      item.className = 'workstream-dropdown-item' + (isActive ? ' active' : '');
      item.title = isActive
        ? (t('editor.clearWorkstreamTooltip') || `Remove ${ws}`)
        : (t('editor.addWorkstreamTooltip') || `Add ${ws}`);
      item.innerHTML = `<span>${escH(ws)}</span>${isActive ? '<span>✓</span>' : ''}`;
      item.onclick = async (e) => {
        e.stopPropagation();
        menu.remove();
        if (event) {
          if (isActive) {
            const details = (typeof detectWorkstreamDetailsForNote === 'function')
              ? detectWorkstreamDetailsForNote(event)
              : [];
            const currentDetail = details.find(d => d.name.toLowerCase() === ws.toLowerCase());
            if (currentDetail?.isSelectionGroupMatch) {
              if (typeof toast === 'function') {
                toast(t('editor.workstreamAutoMatchedCannotRemoveToast') || 'This workstream is matched by tags. Change the tags to remove it.');
              }
            } else {
              await removeWorkstreamFromPlannerEvent(event, ws);
            }
          } else {
            await assignPlannerEventToWorkstream(event, ws);
          }
        }
      };
      menu.appendChild(item);
    });
  } else {
    const emptyNotice = document.createElement('div');
    emptyNotice.className = 'workstream-dropdown-empty';
    emptyNotice.style.cssText = 'padding:6px 10px;font-size:0.8rem;color:var(--text-muted);font-style:italic;';
    emptyNotice.textContent = t('editor.noKnownWorkstreams') || 'No workstreams defined yet';
    menu.appendChild(emptyNotice);
  }

  const divider = document.createElement('div');
  divider.className = 'workstream-dropdown-divider';
  menu.appendChild(divider);

  const createItem = document.createElement('button');
  createItem.type = 'button';
  createItem.className = 'workstream-dropdown-item workstream-dropdown-create-btn';
  createItem.title = t('workstream.createTooltip') || 'Create new workstream memory dossier';
  createItem.innerHTML = `<span>+ ${escH(t('editor.createWorkstreamAction') || 'Create new workstream...')}</span>`;
  createItem.onclick = (e) => {
    e.stopPropagation();
    menu.remove();
    if (typeof openCreateWorkstreamModal === 'function') {
      openCreateWorkstreamModal();
    }
  };
  menu.appendChild(createItem);

  wrapper.appendChild(menu);

  const closeHandler = (e) => {
    if (!wrapper.contains(e.target)) {
      menu.remove();
      document.removeEventListener('click', closeHandler);
    }
  };
  setTimeout(() => document.addEventListener('click', closeHandler), 10);
}
window.togglePlannerWorkstreamDropdown = togglePlannerWorkstreamDropdown;

function sanitizePlannerInputText(val) {
  if (val === null || val === undefined) return '';
  const text = (typeof stripHtmlTags === 'function') ? stripHtmlTags(val) : String(val);
  return String(text).replace(/[&<>"']/g, '').trim();
}

function openPlanEventModal(prefill = {}) {
  globalThis._customRecurrenceDates = [];
  const isDraft = Boolean(prefill._isDraft || prefill._proposalSource === 'Draft' || (prefill._proposalId && getPlannerProposals().some(p => p.id === prefill._proposalId && (p.isDraft || p.source === 'Draft'))));
  const currentPlannerEvents = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
    ? plannerEvents
    : ((typeof window !== 'undefined' && Array.isArray(window.plannerEvents)) ? window.plannerEvents : []);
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
      ? inferPlannerEventType(prefill.title, prefill.context || prefill.description || '')
      : 'call';
  }

  const event = isEdit ? { ...prefill } : {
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
    ? getIntrinsicAssociatedNotesForPlannerEvent(event, 12).map(n => n.id).filter(Boolean)
    : [];
  const initialLinkedNoteIds = Array.from(new Set([
    ...(Array.isArray(event.linkedNoteIds) ? event.linkedNoteIds : []),
    ...inferredLinkedIds
  ].map(v => String(v || '').trim()).filter(Boolean))).filter(id => id !== event.noteId);
  const initialLinkedTodoIds = Array.from(new Set(
    getPlannerEventLinkedTodoIds(event, { includePrimary: false }).map(v => String(v || '').trim()).filter(Boolean)
  ));
  const pendingPrimaryNoteTransferByNoteId = new Map();

  let parentEvent = null;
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
    parentEvent = (plannerEvents || []).find(e => e && e.recurrenceId === event.recurrenceId && e.recurrenceRule);
  }
  const recRule = parentEvent ? parentEvent.recurrenceRule : (event.recurrenceRule || null);
  const evDate = parseLocalDateValue(event.date) || new Date();
  const defaultUntil = new Date(evDate);
  defaultUntil.setMonth(defaultUntil.getMonth() + 6);
  const defaultUntilStr = formatLocalDateValue(defaultUntil);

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

  const initialCollabIds = Array.from(new Set([
    ...(Array.isArray(event.collaboratorIds) ? event.collaboratorIds : []),
    ...(Array.isArray(event.collaborators)
      ? event.collaborators.map(name => (typeof resolveColleagueId === 'function')
        ? resolveColleagueId(name, { allowCreate: false, allowMe: false })
        : String(name || '').trim())
      : [])
  ].filter(Boolean)));

  const currentEventId = String(event.id || '').trim();
  const linkedNoteMap = new Map();
  (plannerEvents || []).forEach(pe => {
    if (pe && String(pe.id || '').trim() !== currentEventId && pe.noteId) {
      linkedNoteMap.set(String(pe.noteId).trim(), pe);
    }
  });

  const noteOptions = (manifest || []).filter(Boolean).map(n => {
    const owner = linkedNoteMap.get(String(n.id || '').trim());
    return {
      id: n.id,
      title: n.title || 'Untitled',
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

  const mapTodoOption = (todo) => {
    const isDone = todo.priority === 'Done';
    const isWip = typeof isTodoWip === 'function' ? isTodoWip(todo) : (todo.status === 'WIP' || todo.priority === 'WIP');
    return {
      id: String(todo.id),
      title: (typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : todo.title) || String(todo.id),
      priority: todo.priority || 'Medium',
      originalPriority: todo.originalPriority,
      quadrant: typeof getTodoQuadrant === 'function' ? getTodoQuadrant(todo) : 'Q2',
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

  const callOptions = (plannerEvents || [])
    .filter(e => e && e.type === 'call')
    .map(c => ({ id: c.id, title: c.title || 'Call', date: c.date || '', startTime: c.startTime || '', endTime: c.endTime || '' }));

  const buildPrepSessionsList = (evtId) => (plannerEvents || [])
    .filter(pe => pe && pe.type === 'prep' && pe.prepForEventId === evtId)
    .sort((a, b) => `${a.date || ''} ${a.startTime || ''}`.localeCompare(`${b.date || ''} ${b.startTime || ''}`))
    .map(p => ({ id: p.id, title: p.title || 'Prep', date: p.date || '', startTime: p.startTime || '', endTime: p.endTime || '' }));

  const todoOverlay = typeof document !== 'undefined' ? document.getElementById('todo-edit-overlay') : null;
  const drOverlay = typeof document !== 'undefined' ? document.getElementById('daily-review-overlay') : null;
  let modalZIndex = 2100;
  if (todoOverlay && todoOverlay.style.display !== 'none') modalZIndex = 3000;
  else if (drOverlay && drOverlay.style.display !== 'none') modalZIndex = 10000;

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (!dialogsBridge || typeof dialogsBridge.openEventModal !== 'function') return;

  // The people and tag widgets keep their values in the DOM, not in the form values.
  const readFormState = (values) => JSON.stringify([
    values,
    typeof readCollaboratorMultiPicker === 'function' ? readCollaboratorMultiPicker('pe-collaborators-list') : [],
    ...['pe-group-tags', 'pe-major-tags', 'pe-topic-tags'].map(id => (typeof readTagEditor === 'function' ? readTagEditor(id) : []))
  ]);
  let savedFormState = null;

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
    initialValues: {
      eventId: event.id,
      type: event.type,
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
        unit: recRule ? (recRule.unit || 'week') : 'week',
        workdaysOnly: recRule ? Boolean(recRule.workdaysOnly) : false,
        weekdays: (recRule && Array.isArray(recRule.weekdays) && recRule.weekdays.length) ? [...recRule.weekdays] : [evDate.getDay()],
        monthlyType: recRule ? (recRule.monthlyType || 'day_of_month') : 'day_of_month',
        monthlyDay: recRule ? (recRule.monthlyDay || evDate.getDate()) : evDate.getDate(),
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
    },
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
      const slots = [];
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
      if (typeof openPlannerSeriesModal === 'function') openPlannerSeriesModal(recurrenceId, evtId);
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
      if (typeof populatePlannerEventWorkstreamEditor === 'function') {
        populatePlannerEventWorkstreamEditor(event);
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
            syncTagsBetweenBlocAndNote(event, existing).catch(() => {});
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
        const note = { id: newNoteId, path: notePath, title: noteTitle, date: noteDate, group_tags: groupTags, major_topic_tags: majorTags, topic_tags: topicTags, extra_tags: [], mainHTML };
        const fullHTML = buildNewNoteHTML(note);
        if (StorageAPI?._noteCache) StorageAPI._noteCache.set(notePath, fullHTML);
        if (window.AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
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
        ]).catch(err => toast(t('planner.createNoteFailed', { message: err.message }), true));
        if (typeof openNoteOverlay === 'function') {
          openNoteOverlay(notePath, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
        }
        return { id: newNoteId, title: noteTitle, date: noteDate, path: notePath, groupTags, majorTags, topicTags };
      } catch (err) {
        toast(t('planner.createNoteFailed', { message: err.message }), true);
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
    onMountTagWidgets: (overlayEl, initVals) => {
      if (typeof populateCollaboratorMultiPicker === 'function') {
        populateCollaboratorMultiPicker('pe-collaborators-list', initVals.collaboratorIds || [], {
          includeMe: false,
          allowEmpty: true,
          createOnType: true,
          placeholder: t('planner.addNewNamePlaceholder') || 'Add new name...',
          title: t('planner.peopleInputTitle') || t('common.typeOrClickSuggestion') || 'Type or click a suggestion'
        });
      }
      if (typeof populateTagEditor === 'function') {
        populateTagEditor('pe-group-tags', initVals.groupTags || [], 'group');
        populateTagEditor('pe-major-tags', initVals.majorTags || [], 'major');
        populateTagEditor('pe-topic-tags', initVals.topicTags || [], 'topic');
      }
      if (typeof populatePlannerEventWorkstreamEditor === 'function') {
        populatePlannerEventWorkstreamEditor(event);
      }
      savedFormState = readFormState(initVals);
      const handlers = [];
      ['pe-group-tags', 'pe-major-tags', 'pe-topic-tags'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          const fn = () => {
            if (typeof populatePlannerEventWorkstreamEditor === 'function') populatePlannerEventWorkstreamEditor(event);
          };
          el.addEventListener('tagchange', fn);
          handlers.push([el, fn]);
        }
      });
      if (overlayEl && typeof rememberDialogFormState === 'function') {
        rememberDialogFormState(overlayEl);
      }
      return () => {
        handlers.forEach(([el, fn]) => el.removeEventListener('tagchange', fn));
      };
    },
    onChangePreview: () => {
      if (!isEdit && typeof syncPlannerModalCreationPreview === 'function') {
        syncPlannerModalCreationPreview();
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
        if (!date) throw new Error('Please fill in Date.');
      } else {
        if (!date || !startTime || !endTime) throw new Error('Please fill in Date, Start Time and End Time.');
        if (timeToMinutes(endTime) <= timeToMinutes(startTime)) throw new Error('End Time must be after Start Time.');
      }

      const closeCreateProgress = !isEdit ? (window.showPlannerBlocCreationProgress || showPlannerBlocCreationProgress)() : null;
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

        let recurrenceRule = null;
        let recurrenceId = event.recurrenceId || '';
        const rec = values.recurrence;
        if (rec?.enabled && (!parentEvent || event.id === parentEvent.id)) {
          const intervalVal = rec.interval || 1;
          const unitVal = rec.unit || 'week';
          const untilVal = rec.noEnd ? null : (rec.until || null);
          recurrenceRule = { interval: intervalVal, unit: unitVal, until: untilVal };
          if (unitVal === 'day' && rec.workdaysOnly) recurrenceRule.workdaysOnly = true;
          if (unitVal === 'week') {
            const evD = parseLocalDateValue(date);
            const defaultDay = evD ? evD.getDay() : 1;
            if ((rec.weekdays || []).length > 1 || ((rec.weekdays || []).length === 1 && rec.weekdays[0] !== defaultDay)) {
              recurrenceRule.weekdays = [...rec.weekdays];
            }
          }
          if (unitVal === 'month') {
            if (rec.monthlyType !== 'day_of_month') recurrenceRule.monthlyType = rec.monthlyType;
            if (rec.monthlyType === 'day_of_month') {
              const evD = parseLocalDateValue(date);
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
          event.title = rawTitle || (type === 'sync' ? (t('planner.sync') || 'Sync Up') : 'Call');
          event.todoId = '';
          event.prepForEventId = '';
        } else if (type === 'prep') {
          const callId = /^[a-zA-Z0-9_\-.]+$/.test(values.prepForEventId || '') ? values.prepForEventId : '';
          if (!callId) throw new Error('Please select a linked Call.');
          event.prepForEventId = callId;
          const linkedCall = plannerEvents.find(c => c.id === callId);
          event.title = `Prep: ${String(linkedCall?.title || 'Prep').replace(/^Prep:\s*/i, '')}`;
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
          if (window.AIChatController && AIChatController.activeSuggestionRoute) {
            const { msgIdx, actIdx } = AIChatController.activeSuggestionRoute;
            const msg = AIChatController.messages[msgIdx];
            if (msg?.parsed?.suggested_actions?.[actIdx]) {
              msg.parsed.suggested_actions[actIdx].accepted = true;
              msg.parsed.suggested_actions[actIdx].createdId = event.id;
              AIChatController.saveCurrentConversation();
              AIChatController.renderMessages();
            }
            AIChatController.activeSuggestionRoute = null;
          }
          if ((type === 'call' || type === 'sync') && values.createPrep) {
            const prepSlot = _findSmartPrepSlot(date, startTime, 30);
            plannerEvents = [...plannerEvents, {
              id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
              type: 'prep',
              title: `Prep: ${event.title}`,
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
          if (idx >= 0) plannerEvents = plannerEvents.with(idx, event);
          if (event.noteId) syncPlannerEventTagsToLinkedNote(event);
        }

        if (recurrenceRule && typeof precreateRecurringEventsForWeek === 'function') {
          const getDaysFn = typeof getPlannerDaysToDisplay === 'function' ? getPlannerDaysToDisplay : window.getPlannerDaysToDisplay;
          const formatFn = typeof formatLocalDateValue === 'function' ? formatLocalDateValue : (d => d.toISOString().slice(0, 10));
          const parseFn = typeof parseLocalDateValue === 'function' ? parseLocalDateValue : (s => new Date(s));
          const horizonDays = new Set((getDaysFn ? getDaysFn() : []).map(d => formatFn(d)));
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
        if (prefill._stashId && typeof window.DailyReviewController?.onRoutingSuccess === 'function') {
          await window.DailyReviewController.onRoutingSuccess(prefill._stashId);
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
        if (choice === 'save') document.querySelector('#planner-dynamic-modal .modal-actions .btn-save')?.click();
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
      const draftProposal = {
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
      if (typeof window !== 'undefined') window.showPlannerProposals = true;
      renderPlanner();
      toast(t('planner.savedAsDraft') || 'Saved as draft in planner');
      return true;
    },
    onDelete: (isEdit && !isProposal && event.id) ? async () => {
      const confirmMsg = t('planner.deleteEventNamed', { title: event.title || 'Event' }) || `Delete "${event.title || 'Event'}"?`;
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
      if (typeof removePlannerCreatePreview === 'function') removePlannerCreatePreview();
      if (typeof clearDialogFormState === 'function' && overlayEl) clearDialogFormState(overlayEl);
      if (window.AIChatController) window.AIChatController.activeSuggestionRoute = null;
    }
  });
}

// Duration helpers for the event modal
function _calcDurationMins(start, end) {
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  if (isNaN(s) || isNaN(e) || e <= s) return typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
  return e - s;
}
function _plannerSyncEndFromDuration() {
  const startEl = document.getElementById('pe-start-time');
  const durEl = document.getElementById('pe-duration');
  const endEl = document.getElementById('pe-end-time');
  const efEl = document.getElementById('pe-end-time-field');
  if (!startEl || !durEl || !endEl) return;
  if (durEl.value === 'custom') {
    if (efEl) _setPlannerModalFieldVisible(efEl, true, true);
    return;
  }
  if (efEl) _setPlannerModalFieldVisible(efEl, false, false);
  const startMin = timeToMinutes(startEl.value);
  if (isNaN(startMin)) return;
  const endMin = startMin + parseInt(durEl.value, 10);
  endEl.value = minutesToTime(endMin);
  if (typeof _plannerUpdateSuggestions === 'function') _plannerUpdateSuggestions();
}
function _plannerSyncDurationFromEnd() {
  const startEl = document.getElementById('pe-start-time');
  const durEl = document.getElementById('pe-duration');
  const endEl = document.getElementById('pe-end-time');
  const efEl = document.getElementById('pe-end-time-field');
  if (!startEl || !durEl || !endEl) return;
  const dur = _calcDurationMins(startEl.value, endEl.value);
  const opts = [15, 30, 45, 60, 90, 120, 180];
  const isCustom = !opts.includes(dur);
  durEl.value = isCustom ? 'custom' : String(dur);
  if (efEl) _setPlannerModalFieldVisible(efEl, isCustom, true);
  if (typeof _plannerUpdateSuggestions === 'function') _plannerUpdateSuggestions();
}
function _plannerSyncDuration() {
  const durEl = document.getElementById('pe-duration');
  if (durEl && durEl.value !== 'custom') {
    _plannerSyncEndFromDuration();
  } else {
    _plannerSyncDurationFromEnd();
  }
}

// Toggle fields in the schedule modal depending on type selection
function togglePlannerModalFields(type, isCreation = null, animate = true) {
  const allSegments = document.querySelectorAll('.pe-type-segment-btn');
  if (allSegments && allSegments.length > 0) {
    allSegments.forEach(btn => {
      const isMatch = btn.getAttribute('data-type') === type;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-checked', isMatch ? 'true' : 'false');
    });
  }
  const peTypeSelect = document.getElementById('pe-type');
  if (peTypeSelect && peTypeSelect.value !== type) {
    peTypeSelect.value = type;
  }

  const titleField = document.getElementById('pe-title-field');
  const callField = document.getElementById('pe-call-field');
  const todoField = document.getElementById('pe-todo-field');
  const callOpts = document.getElementById('pe-call-options-group');
  const noteField = document.getElementById('pe-note-field');
  const linkedNotesField = document.getElementById('pe-linked-notes-field');
  const linkedTodosField = document.getElementById('pe-linked-todos-field');
  const collabField = document.getElementById('pe-collaborators-field');

  // Tag fields
  const groupWorkstreamRow = document.getElementById('pe-group-workstream-row');
  const groupTagsField = document.getElementById('pe-group-tags-field');
  const majorTagsField = document.getElementById('pe-major-tags-field');
  const topicTagsField = document.getElementById('pe-topic-tags-field');

  if (isCreation === null) {
    const modalEl = document.getElementById('planner-dynamic-modal');
    isCreation = modalEl ? (modalEl.getAttribute('data-is-creation') === 'true') : false;
  }

  _setPlannerModalFieldVisible(titleField, true, animate);
  _setPlannerModalFieldVisible(callField, (type === 'prep'), animate);
  _setPlannerModalFieldVisible(todoField, (type === 'todo'), animate);
  _setPlannerModalFieldVisible(callOpts, ((type === 'call' || type === 'sync') && isCreation), animate);

  // OOO full-day controls
  const oooControls = document.getElementById('pe-ooo-controls');
  if (oooControls) {
    _setPlannerModalFieldVisible(oooControls, (type === 'ooo'), animate);
    if (type === 'ooo') {
      // Sync checkbox and end-date state from the current event when editing
      const alldayCheckbox = document.getElementById('pe-ooo-allday');
      const modalEl = document.getElementById('planner-dynamic-modal');
      const evId = modalEl ? modalEl.getAttribute('data-event-id') : null;
      const currentEv = evId ? (typeof plannerEvents !== 'undefined' ? plannerEvents.find(e => e.id === evId) : null) : null;
      const isAllDay = currentEv ? !!currentEv.allDay : (alldayCheckbox ? alldayCheckbox.checked : false);
      if (alldayCheckbox) alldayCheckbox.checked = isAllDay;
      _plannerToggleOooAllDay(isAllDay, animate);
    } else {
      // Reset visibility of time fields when switching away from OOO
      _plannerToggleOooAllDay(false, animate);
    }
  }

  const hideNotes = (type === 'ooo' || type === 'prep' || type === 'custom' || type === 'personal');
  _setPlannerModalFieldVisible(noteField, !hideNotes, animate);
  _setPlannerModalFieldVisible(linkedNotesField, !hideNotes, animate);

  const showLinkedTodos = (type === 'call' || type === 'sync' || type === 'prep');
  _setPlannerModalFieldVisible(linkedTodosField, showLinkedTodos, animate);

  _setPlannerModalFieldVisible(collabField, (type === 'call' || type === 'sync'), animate);

  const contextField = document.getElementById('pe-context-field');
  _setPlannerModalFieldVisible(contextField, (type !== 'ooo'), animate);

  // Hide tags for OOO, Custom Slot, Personal and Prep
  const hideTags = (type === 'ooo' || type === 'custom' || type === 'personal' || type === 'prep');
  _setPlannerModalFieldVisible(groupWorkstreamRow || groupTagsField, !hideTags, animate);
  _setPlannerModalFieldVisible(majorTagsField, !hideTags, animate);
  _setPlannerModalFieldVisible(topicTagsField, !hideTags, animate);

  // Update the dynamic explanation box
  const explanationEl = document.getElementById('pe-type-explanation');
  if (explanationEl) {
    const explainKey = 'planner.explain' + type.charAt(0).toUpperCase() + type.slice(1);
    const newText = t(explainKey) || (type === 'personal' ? t('planner.explainCustom') : (type === 'custom' ? t('planner.explainPersonal') : '')) || '';
    if (explanationEl.textContent !== newText) {
      explanationEl.textContent = newText;
      if (animate) {
        explanationEl.classList.remove('planner-field-animate-in');
        void explanationEl.offsetWidth;
        explanationEl.classList.add('planner-field-animate-in');
      }
    }
  }

  if (type === 'todo') {
    const todoId = document.getElementById('pe-todo-id')?.value || '';
    if (typeof window.populatePlannerTodoSelector === 'function') {
      window.populatePlannerTodoSelector(todoId);
    }
  }

  const noteLabelEl = document.querySelector('#pe-note-field .field-label');
  if (noteLabelEl) {
    const typeLabel = t(`planner.${type}`) || type;
    noteLabelEl.textContent = `${typeLabel} ${t('planner.noteLabel') || 'Note'}`;
  }

  // Populate todo selector initially/when toggled
  if (type === 'todo') {
    const selectedId = document.getElementById('pe-todo-id')?.value || '';
    const query = document.getElementById('pe-todo-search')?.value || '';
    if (typeof window.populatePlannerTodoSelector === 'function') {
      window.populatePlannerTodoSelector(selectedId, query);
    }
  }

  if (type === 'call' || type === 'sync' || type === 'prep') {
    const selectedIds = normalizePlannerLinkedTodoIds((document.getElementById('pe-linked-todo-ids')?.value || '').split(','));
    const query = document.getElementById('pe-linked-todos-search')?.value || '';
    if (typeof window.populatePlannerLinkedTodosSelector === 'function') {
      window.populatePlannerLinkedTodosSelector(selectedIds, query);
    }
    if (typeof window.updatePlannerLinkedTodosToggleLabel === 'function') {
      window.updatePlannerLinkedTodosToggleLabel(type);
    }
  }

  if (typeof window.refreshPlannerPrepSessionsSection === 'function') {
    window.refreshPlannerPrepSessionsSection();
  }

  // Update header prefix/suffix based on new type
  const lang = (typeof getAppLocale === 'function') ? getAppLocale() : 'en';
  const modalEl = document.getElementById('planner-dynamic-modal');
  const isEditMode = modalEl ? (modalEl.getAttribute('data-is-creation') !== 'true') : true;
  const { prefix, suffix } = getHeaderPrefixAndSuffix(type, lang, isEditMode);
  const prefixEl = document.getElementById('pe-header-prefix');
  const suffixEl = document.getElementById('pe-header-suffix');
  if (prefixEl) prefixEl.textContent = prefix;
  if (suffixEl) suffixEl.textContent = suffix;

  // Update modal accent color class
  if (modalEl) {
    modalEl.className = modalEl.className.replace(/pe-type-\w+/g, '').trim();
    modalEl.classList.add('pe-type-' + type);
  }
}

// Edit existing planned block
function editPlannerEvent(eventId) {
  const event = plannerEvents.find(e => e.id === eventId);
  if (event) {
    openPlanEventModal(event);
  }
}

// Synchronize event tags to linked note in manifest
function syncPlannerEventTagsToLinkedNote(event) {
  const mf = (typeof window !== 'undefined' && Array.isArray(window.manifest))
    ? window.manifest
    : ((typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : null);
  if (!event || !event.noteId || !mf) return;
  const linkedNote = mf.find(n => n && (n.id === event.noteId || n.path === event.noteId));
  if (linkedNote) {
    linkedNote.group_tags = Array.isArray(event.group_tags) ? [...event.group_tags] : [];
    linkedNote.major_topic_tags = Array.isArray(event.major_topic_tags) ? [...event.major_topic_tags] : [];
    linkedNote.topic_tags = Array.isArray(event.topic_tags) ? [...event.topic_tags] : [];
    const saveFn = (typeof saveManifest === 'function')
      ? saveManifest
      : ((typeof window !== 'undefined' && typeof window.saveManifest === 'function') ? window.saveManifest : null);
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
  window._plannerSeriesBaseline = null;
}

function _initPlannerSeriesModalWidgets(overlay, opts) {
  if (!overlay) return undefined;
  const {
    baseType,
    baseTemplateId,
    isCustomDur,
    baseDuration,
    baseUnit,
    baseGroupTags,
    baseMajorTags,
    baseTopicTags,
    masterEvent,
  } = opts;

  // Explicitly sync select values after DOM insertion
  const typeSelect = overlay.querySelector('#ps-type');
  if (typeSelect && baseType) typeSelect.value = baseType;
  const templateSelect = overlay.querySelector('#ps-note-template');
  if (templateSelect && baseTemplateId) templateSelect.value = baseTemplateId;
  const durationSelect = overlay.querySelector('#ps-duration');
  if (durationSelect) durationSelect.value = isCustomDur ? 'custom' : String(baseDuration);
  const unitSelect = overlay.querySelector('#ps-recurrence-unit');
  if (unitSelect && baseUnit) unitSelect.value = baseUnit;

  // Initialize Tag Editors
  if (typeof populateTagEditor === 'function') {
    populateTagEditor('ps-group-tags', baseGroupTags, 'group');
    populateTagEditor('ps-major-tags', baseMajorTags, 'major');
    populateTagEditor('ps-topic-tags', baseTopicTags, 'topic');
  }

  // Initialize Collaborator Picker
  if (typeof populateCollaboratorMultiPicker === 'function') {
    const rawIds = Array.isArray(masterEvent.collaboratorIds) ? masterEvent.collaboratorIds : [];
    populateCollaboratorMultiPicker('ps-collaborators-list', rawIds, {
      includeMe: false,
      allowEmpty: true,
      createOnType: true,
      placeholder: t('planner.addNewNamePlaceholder') || 'Add new name...',
      title: t('planner.peopleInputTitle') || t('common.typeOrClickSuggestion') || 'Type or click a suggestion'
    });
  }

  // Bind change listeners to update field dirty states and propagation scope enable/disable states
  const inputs = overlay.querySelectorAll('#ps-title, #ps-type, #ps-start-time, #ps-duration, #ps-end-time, #ps-note-template, #ps-recurrence-interval, #ps-recurrence-unit, #ps-recurrence-workdays-only, #ps-recurrence-monthly-type, #ps-recurrence-monthly-day, #ps-recurrence-monthly-workday-nth, #ps-recurrence-monthly-weekday-nth, #ps-recurrence-monthly-weekday, #ps-no-end-date, #ps-until-date');
  inputs.forEach(input => {
    input.addEventListener('input', _updatePlannerSeriesFieldChangeStates);
    input.addEventListener('change', _updatePlannerSeriesFieldChangeStates);
  });

  const observeTargets = overlay.querySelectorAll('#ps-group-tags, #ps-major-tags, #ps-topic-tags, #ps-collaborators-list');
  let observer = null;
  if (typeof MutationObserver !== 'undefined') {
    observer = new MutationObserver(() => {
      _updatePlannerSeriesFieldChangeStates();
    });
    observeTargets.forEach(target => {
      observer.observe(target, { childList: true, subtree: true });
    });
  }
  observeTargets.forEach(target => {
    target.addEventListener('click', () => setTimeout(_updatePlannerSeriesFieldChangeStates, 30));
    target.addEventListener('keydown', () => setTimeout(_updatePlannerSeriesFieldChangeStates, 30));
  });
  _updatePlannerSeriesFieldChangeStates();

  // Auto-scroll explorer pane so upcoming sessions start at the top, past sessions above
  const scrollTimer = setTimeout(() => {
    const divider = document.getElementById('ps-upcoming-divider');
    if (divider && typeof divider.scrollIntoView === 'function') {
      divider.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, 60);

  return () => {
    clearTimeout(scrollTimer);
    if (observer) observer.disconnect();
  };
}

// Delete an entire recurring series
async function deletePlannerSeries(recurrenceId) {
  if (!recurrenceId) return;
  const confirmMsg = t('planner.confirmDeleteSeries') || 'Are you sure you want to delete all sessions in this series?';
  const confirmed = (typeof showConfirmDialog === 'function')
    ? await showConfirmDialog(confirmMsg, { isDanger: true, confirmLabel: t('planner.deleteEvent') || 'Delete Series' })
    : confirm(confirmMsg);
  if (!confirmed) return;

  pushPlannerUndoState('Delete series');
  const removedMainIds = new Set(
    plannerEvents.filter(e => e.recurrenceId === recurrenceId && e.type !== 'prep').map(e => e.id)
  );
  plannerEvents = plannerEvents.filter(e => {
    if (e.recurrenceId !== recurrenceId) return true;
    if (e.type === 'prep') return !removedMainIds.has(e.prepForEventId);
    return !removedMainIds.has(e.id);
  });
  closePlannerSeriesModal();
  await savePlanner();
  renderPlanner();
  toast(t('planner.seriesDeletedSuccess') || 'Series deleted');
}

// Open Dedicated Series Edit Modal
function openPlannerSeriesModal(recurrenceId, initialEventId = null) {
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
  const masterEvent = seriesEvents.find(e => e.recurrenceRule) || seriesEvents[0];
  const recRule = masterEvent.recurrenceRule || { interval: 1, unit: 'week', until: null };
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
  const masterEventDate = parseLocalDateValue(masterEvent.date);
  const ruleSummaryText = formatPlannerRecurrenceRuleSummary(recRule, masterEvent.date);

  // Store baseline snapshot for field modification detection
  window._plannerSeriesBaseline = {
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

  const widgetInitOpts = {
    baseType,
    baseTemplateId,
    isCustomDur,
    baseDuration,
    baseUnit,
    baseGroupTags,
    baseMajorTags,
    baseTopicTags,
    masterEvent
  };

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
      monthlyWeekday: recRule.monthlyWeekday !== undefined ? parseInt(recRule.monthlyWeekday, 10) : (masterEventDate ? masterEventDate.getDay() : 2),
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
      onMount: overlayEl => _initPlannerSeriesModalWidgets(overlayEl, widgetInitOpts)
    });
  }
}

window._updatePlannerSeriesFieldChangeStates = function() {
  const modal = document.getElementById('planner-series-modal');
  if (!modal) return;
  const baseline = window._plannerSeriesBaseline || {};

  // 1. Title / Type
  const curTitle = (document.getElementById('ps-title')?.value || '').trim();
  const curType = document.getElementById('ps-type')?.value || 'work';
  const baseTitle = (baseline.title || '').trim();
  const baseType = baseline.type || 'work';
  const isTitleDirty = (curTitle !== baseTitle) || (curType !== baseType);

  // 2. Schedule & Duration
  const curStart = document.getElementById('ps-start-time')?.value || '09:00';
  const curEnd = document.getElementById('ps-end-time')?.value || '10:00';
  const baseStart = baseline.startTime || '09:00';
  const baseEnd = baseline.endTime || '10:00';
  const isScheduleDirty = (curStart !== baseStart) || (curEnd !== baseEnd);

  // 3. Tags
  const curGroupTags = (typeof readTagEditor === 'function' ? readTagEditor('ps-group-tags') : []) || [];
  const curMajorTags = (typeof readTagEditor === 'function' ? readTagEditor('ps-major-tags') : []) || [];
  const curTopicTags = (typeof readTagEditor === 'function' ? readTagEditor('ps-topic-tags') : []) || [];
  const baseGroupCanon = (baseline.groupTags || []).map(t => String(t).trim().toLowerCase()).sort();
  const curGroupCanon = curGroupTags.map(t => String(t).trim().toLowerCase()).sort();
  const baseMajorCanon = (baseline.majorTags || []).map(t => String(t).trim().toLowerCase()).sort();
  const curMajorCanon = curMajorTags.map(t => String(t).trim().toLowerCase()).sort();
  const baseTopicCanon = (baseline.topicTags || []).map(t => String(t).trim().toLowerCase()).sort();
  const curTopicCanon = curTopicTags.map(t => String(t).trim().toLowerCase()).sort();

  const isTagsDirty = (baseGroupCanon.length !== curGroupCanon.length || baseGroupCanon.some((t, i) => t !== curGroupCanon[i])) ||
    (baseMajorCanon.length !== curMajorCanon.length || baseMajorCanon.some((t, i) => t !== curMajorCanon[i])) ||
    (baseTopicCanon.length !== curTopicCanon.length || baseTopicCanon.some((t, i) => t !== curTopicCanon[i]));

  // 4. Collaborators
  const rawCollabIds = (typeof readCollaboratorMultiPicker === 'function')
    ? readCollaboratorMultiPicker('ps-collaborators-list')
    : [];
  const curCollabIds = (typeof normalizePlannerCollaboratorIds === 'function')
    ? normalizePlannerCollaboratorIds(rawCollabIds, { allowCreate: true })
    : Array.from(new Set(rawCollabIds.map(v => String(v || '').trim()).filter(Boolean)));
  const baseCollabCanon = (baseline.collabIds || []).map(c => String(c).trim().toLowerCase()).sort();
  const curCollabCanon = curCollabIds.map(c => String(c).trim().toLowerCase()).sort();
  const isCollabDirty = (baseCollabCanon.length !== curCollabCanon.length) || baseCollabCanon.some((c, i) => c !== curCollabCanon[i]);

  // 5. Template
  const curTemplate = document.getElementById('ps-note-template')?.value || 'standard';
  const isTemplateDirty = (curTemplate !== (baseline.templateId || 'standard'));

  const dims = [
    { key: 'title', dirty: isTitleDirty },
    { key: 'schedule', dirty: isScheduleDirty },
    { key: 'tags', dirty: isTagsDirty },
    { key: 'collab', dirty: isCollabDirty },
    { key: 'template', dirty: isTemplateDirty }
  ];

  const defaultScope = document.getElementById('ps-global-scope')?.value || 'coming';

  dims.forEach(dim => {
    const el = document.getElementById(`ps-scope-${dim.key}`);
    if (el) {
      if (dim.dirty) {
        if (el.disabled) {
          el.disabled = false;
          el.value = defaultScope;
        }
        el.style.opacity = '1';
        el.style.cursor = 'pointer';
        el.title = (typeof t === 'function' ? t('planner.dimensionScopeTooltip') : '') || 'Choose how changes to this field propagate across the series';
      } else {
        el.disabled = true;
        el.style.opacity = '0.55';
        el.style.cursor = 'not-allowed';
        el.title = (typeof t === 'function' ? t('planner.scopeDisabledNoChangesTooltip') : '') || 'No changes made to this field';
      }
    }
  });
};

window._handlePlannerSeriesCardDblClick = function(eventId) {
  closePlannerSeriesModal();
  const ev = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).find(e => e.id === eventId);
  if (ev && typeof openPlanEventModal === 'function') {
    openPlanEventModal(ev);
  }
};

window._handlePlannerSeriesNoteClick = function(event, eventId) {
  if (event) event.stopPropagation();
  closePlannerSeriesModal();
  const ev = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).find(e => e.id === eventId);
  if (ev && typeof openNoteForEvent === 'function') {
    openNoteForEvent(ev);
  }
};

window._togglePlannerSeriesSessionSelection = function(selectAll) {
  const checkboxes = document.querySelectorAll('#planner-series-modal .planner-series-session-checkbox');
  checkboxes.forEach(cb => { cb.checked = !!selectAll; });
};

window._applyPlannerSeriesGlobalScope = function(scopeValue) {
  const scopes = ['title', 'schedule', 'tags', 'collab', 'template'];
  scopes.forEach(dim => {
    const el = document.getElementById(`ps-scope-${dim}`);
    if (el) el.value = scopeValue;
  });
};

window._togglePlannerSeriesNoEndDate = function(checked) {
  const untilInput = document.getElementById('ps-until-date');
  if (!untilInput) return;
  if (checked) {
    untilInput.disabled = true;
    untilInput.value = '';
    untilInput.style.opacity = '0.5';
  } else {
    untilInput.disabled = false;
    untilInput.style.opacity = '1';
    if (!untilInput.value) {
      const d = new Date();
      d.setMonth(d.getMonth() + 6);
      untilInput.value = formatLocalDateValue(d);
    }
  }
  if (typeof _updatePlannerSeriesFieldChangeStates === 'function') {
    _updatePlannerSeriesFieldChangeStates();
  }
};

window._setPlannerSeriesEndDatePreset = function(preset) {
  const untilInput = document.getElementById('ps-until-date');
  const noEndCb = document.getElementById('ps-no-end-date');
  if (!untilInput) return;
  if (noEndCb) noEndCb.checked = false;
  untilInput.disabled = false;
  untilInput.style.opacity = '1';

  const d = new Date();
  if (preset === '3m') {
    d.setMonth(d.getMonth() + 3);
  } else if (preset === '6m') {
    d.setMonth(d.getMonth() + 6);
  } else if (preset === '1y') {
    d.setFullYear(d.getFullYear() + 1);
  } else if (preset === 'now') {
    // today
  }
  untilInput.value = formatLocalDateValue(d);
  if (typeof _updatePlannerSeriesFieldChangeStates === 'function') {
    _updatePlannerSeriesFieldChangeStates();
  }
};

window._plannerSeriesSyncEndFromDuration = function() {
  const startEl = document.getElementById('ps-start-time');
  const durEl = document.getElementById('ps-duration');
  const endEl = document.getElementById('ps-end-time');
  const efEl = document.getElementById('ps-end-time-field');
  if (!startEl || !durEl || !endEl) return;
  if (durEl.value === 'custom') {
    if (efEl) efEl.style.display = 'block';
    if (typeof _updatePlannerSeriesFieldChangeStates === 'function') _updatePlannerSeriesFieldChangeStates();
    return;
  }
  if (efEl) efEl.style.display = 'none';
  const startMin = timeToMinutes(startEl.value);
  if (isNaN(startMin)) return;
  const endMin = startMin + parseInt(durEl.value, 10);
  endEl.value = minutesToTime(endMin);
  if (typeof _updatePlannerSeriesFieldChangeStates === 'function') {
    _updatePlannerSeriesFieldChangeStates();
  }
};

window._plannerSeriesSyncDurationFromEnd = function() {
  const startEl = document.getElementById('ps-start-time');
  const durEl = document.getElementById('ps-duration');
  const endEl = document.getElementById('ps-end-time');
  const efEl = document.getElementById('ps-end-time-field');
  if (!startEl || !durEl || !endEl) return;
  const dur = _calcDurationMins(startEl.value, endEl.value);
  const opts = [15, 30, 45, 60, 90, 120, 180];
  const isCustom = !opts.includes(dur);
  durEl.value = isCustom ? 'custom' : String(dur);
  if (efEl) efEl.style.display = isCustom ? 'block' : 'none';
  if (typeof _updatePlannerSeriesFieldChangeStates === 'function') {
    _updatePlannerSeriesFieldChangeStates();
  }
};

window._plannerSeriesSyncDuration = function() {
  const durEl = document.getElementById('ps-duration');
  if (durEl && durEl.value !== 'custom') {
    window._plannerSeriesSyncEndFromDuration();
  } else {
    window._plannerSeriesSyncDurationFromEnd();
  }
  if (typeof _updatePlannerSeriesFieldChangeStates === 'function') {
    _updatePlannerSeriesFieldChangeStates();
  }
};

// Save series modifications from modal
async function savePlannerSeriesFromModal(recurrenceId) {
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

  const masterEvent = seriesEvents.find(e => e.recurrenceRule) || seriesEvents[0];
  const originalDuration = _calcDurationMins(masterEvent.startTime, masterEvent.endTime);
  const originalStartTime = masterEvent.startTime || '09:00';
  const originalEndTime = masterEvent.endTime || '10:00';
  const originalGroupTags = [...(masterEvent.group_tags || [])];
  const originalMajorTags = [...(masterEvent.major_topic_tags || [])];
  const originalTopicTags = [...(masterEvent.topic_tags || [])];
  const originalCollaboratorIds = [...(masterEvent.collaboratorIds || [])];

  // Read inputs from modal
  const newTitle = document.getElementById('ps-title')?.value?.trim() || masterEvent.title || 'Event';
  const newType = document.getElementById('ps-type')?.value || masterEvent.type || 'work';
  const newStartTime = document.getElementById('ps-start-time')?.value || masterEvent.startTime || '09:00';
  const newEndTime = document.getElementById('ps-end-time')?.value || masterEvent.endTime || '10:00';

  const noEndDate = document.getElementById('ps-no-end-date')?.checked;
  const newUntilDate = noEndDate ? null : (document.getElementById('ps-until-date')?.value || null);
  const newTemplateId = document.getElementById('ps-note-template')?.value || 'standard';

  const newGroupTags = (typeof readTagEditor === 'function' ? readTagEditor('ps-group-tags') : []) || [];
  const newMajorTags = (typeof readTagEditor === 'function' ? readTagEditor('ps-major-tags') : []) || [];
  const newTopicTags = (typeof readTagEditor === 'function' ? readTagEditor('ps-topic-tags') : []) || [];
  const newTags = [...new Set([...newGroupTags, ...newMajorTags, ...newTopicTags])];

  const rawCollabIds = (typeof readCollaboratorMultiPicker === 'function')
    ? readCollaboratorMultiPicker('ps-collaborators-list')
    : [];
  const normalizedCollabIds = (typeof normalizePlannerCollaboratorIds === 'function')
    ? normalizePlannerCollaboratorIds(rawCollabIds, { allowCreate: true })
    : Array.from(new Set(rawCollabIds.map(v => String(v || '').trim()).filter(Boolean)));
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
  const scopeTitle = document.getElementById('ps-scope-title')?.value || document.getElementById('ps-scope-schedule')?.value || 'all_history';
  const scopeSchedule = document.getElementById('ps-scope-schedule')?.value || 'all_history';
  const scopeTags = document.getElementById('ps-scope-tags')?.value || 'all_history';
  const scopeCollab = document.getElementById('ps-scope-collab')?.value || 'all_history';
  const scopeTemplate = document.getElementById('ps-scope-template')?.value || 'all_history';

  // Read checked sessions in explorer
  const checkedEventIds = new Set(
    Array.from(document.querySelectorAll('#planner-series-modal .planner-series-session-checkbox:checked'))
      .map(cb => cb.getAttribute('data-event-id'))
      .filter(Boolean)
  );

  const todayStr = formatLocalDateValue(new Date());

  // Helper to determine if a session should be updated for a given dimension
  function shouldUpdateSession(ev, scope, isDimensionDrifted) {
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

  // Read recurrence inputs from modal if present
  let ruleChanged = false;
  let updatedRule = masterEvent.recurrenceRule ? { ...masterEvent.recurrenceRule, until: newUntilDate } : null;
  const recIntervalEl = document.getElementById('ps-recurrence-interval');
  const recUnitEl = document.getElementById('ps-recurrence-unit');
  if (recIntervalEl && recUnitEl) {
    const newInterval = parseInt(recIntervalEl.value || '1', 10) || 1;
    const newUnit = recUnitEl.value || 'week';
    const newWorkdaysOnly = (newUnit === 'day') && !!document.getElementById('ps-recurrence-workdays-only')?.checked;

    let newWeekdays = [];
    if (newUnit === 'week') {
      const activePills = document.querySelectorAll('#ps-recurrence-weekdays button.planner-weekday-pill.active');
      newWeekdays = Array.from(activePills).map(btn => parseInt(btn.getAttribute('data-day'), 10)).filter(n => !isNaN(n));
      newWeekdays.sort((a, b) => a - b);
    }

    let newMonthlyType = 'day_of_month';
    let newMonthlyDay = 1;
    let newMonthlyNth = 1;
    let newMonthlyWeekday = 2;
    if (newUnit === 'month') {
      newMonthlyType = document.getElementById('ps-recurrence-monthly-type')?.value || 'day_of_month';
      newMonthlyDay = parseInt(document.getElementById('ps-recurrence-monthly-day')?.value || '1', 10) || 1;
      newMonthlyNth = parseInt(document.getElementById(newMonthlyType === 'nth_workday' ? 'ps-recurrence-monthly-workday-nth' : 'ps-recurrence-monthly-weekday-nth')?.value || '1', 10);
      newMonthlyWeekday = parseInt(document.getElementById('ps-recurrence-monthly-weekday')?.value || '2', 10);
    }

    const oldRule = masterEvent.recurrenceRule || {};
    const oldWeekdays = Array.isArray(oldRule.weekdays) ? [...oldRule.weekdays].sort((a, b) => a - b) : [];
    ruleChanged = (
      (oldRule.interval || 1) !== newInterval ||
      (oldRule.unit || 'week') !== newUnit ||
      Boolean(oldRule.workdaysOnly) !== Boolean(newWorkdaysOnly) ||
      JSON.stringify(oldWeekdays) !== JSON.stringify(newWeekdays) ||
      (oldRule.monthlyType || 'day_of_month') !== newMonthlyType ||
      (newUnit === 'month' && newMonthlyType === 'day_of_month' && (oldRule.monthlyDay || 1) !== newMonthlyDay) ||
      (newUnit === 'month' && newMonthlyType === 'nth_workday' && (oldRule.monthlyNth || 1) !== newMonthlyNth) ||
      (newUnit === 'month' && newMonthlyType === 'nth_weekday' && ((oldRule.monthlyNth || 1) !== newMonthlyNth || (oldRule.monthlyWeekday !== undefined ? oldRule.monthlyWeekday : -1) !== newMonthlyWeekday))
    );

    updatedRule = {
      interval: newInterval,
      unit: newUnit,
      until: newUntilDate
    };
    if (newUnit === 'day' && newWorkdaysOnly) {
      updatedRule.workdaysOnly = true;
    }
    if (newUnit === 'week' && newWeekdays.length) {
      const mDate = parseLocalDateValue(masterEvent.date);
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
        const mDate = parseLocalDateValue(masterEvent.date);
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
  }
  const isMasterPast = (masterEvent.date || '') < todayStr;
  let activeMasterForRecurrence = masterEvent;

  if (scopeSchedule === 'coming' && isScheduleDirty && isMasterPast) {
    // 1. Preserve masterEvent in the past. If it held the recurrence rule, cap its until date to yesterday
    if (masterEvent.recurrenceRule) {
      const yesterday = parseLocalDateValue(todayStr);
      yesterday.setDate(yesterday.getDate() - 1);
      masterEvent.recurrenceRule = {
        ...masterEvent.recurrenceRule,
        until: formatLocalDateValue(yesterday)
      };
    }
    // 2. Establish the upcoming occurrence that becomes the recurrence anchor for future sessions
    const firstUpcoming = seriesEvents.find(e => (e.date || '') >= todayStr);
    if (firstUpcoming) {
      firstUpcoming.recurrenceRule = {
        ...(updatedRule || masterEvent.recurrenceRule || { interval: 1, unit: 'week' }),
        until: newUntilDate,
        startDate: firstUpcoming.date
      };
      activeMasterForRecurrence = firstUpcoming;
    }
  } else if (masterEvent.recurrenceRule) {
    masterEvent.recurrenceRule = updatedRule;
  }

  // Keep track of modified events and notes to synchronize
  let updatedCount = 0;
  const notesToSync = new Set();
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
    const isScheduleDrifted = (ev.startTime !== originalStartTime) || ev.isRescheduled || (ev.originalDate && ev.originalDate !== ev.date);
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
    const removedOccIds = new Set();
    plannerEvents = plannerEvents.filter(e => {
      if (e.recurrenceId !== recurrenceId) return true;
      if (e.id === anchorId) return true;
      if ((e.date || '') < todayStr) return true; // preserve past sessions
      removedOccIds.add(e.id);
      return false;
    });
    if (removedOccIds.size > 0) {
      plannerEvents = plannerEvents.filter(e => !(e.type === 'prep' && removedOccIds.has(e.prepForEventId)));
    }

    if (typeof precreateRecurringEventsForWeek === 'function') {
      const getDaysFn = typeof getPlannerDaysToDisplay === 'function'
        ? getPlannerDaysToDisplay
        : (typeof window !== 'undefined' && typeof window.getPlannerDaysToDisplay === 'function' ? window.getPlannerDaysToDisplay : null);
      const formatFn = typeof formatLocalDateValue === 'function'
        ? formatLocalDateValue
        : (typeof window !== 'undefined' && typeof window.formatLocalDateValue === 'function' ? window.formatLocalDateValue : (d => d.toISOString().slice(0, 10)));
      const parseFn = typeof parseLocalDateValue === 'function'
        ? parseLocalDateValue
        : (typeof window !== 'undefined' && typeof window.parseLocalDateValue === 'function' ? window.parseLocalDateValue : (s => new Date(s)));

      const displayedDays = (getDaysFn ? getDaysFn() : []).map(d => formatFn(d));
      const horizonDays = new Set(displayedDays);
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
    .replace('{count}', updatedCount);
  toast(toastMsg);
}

window.openPlannerSeriesModal = openPlannerSeriesModal;
window.closePlannerSeriesModal = closePlannerSeriesModal;
window.deletePlannerSeries = deletePlannerSeries;
window.savePlannerSeriesFromModal = savePlannerSeriesFromModal;
window.syncPlannerEventTagsToLinkedNote = syncPlannerEventTagsToLinkedNote;
window.shouldEventOccurOnDate = shouldEventOccurOnDate;
window.formatPlannerRecurrenceRuleSummary = formatPlannerRecurrenceRuleSummary;
window._isPlannerWorkday = _isPlannerWorkday;
window._getNthWeekdayOfMonth = _getNthWeekdayOfMonth;
window._updatePlannerSeriesFieldChangeStates = _updatePlannerSeriesFieldChangeStates;
window._getNthWorkdayOfMonth = _getNthWorkdayOfMonth;
window._renderPlannerSvgIcon = _renderPlannerSvgIcon;
window.precreateRecurringEventsForWeek = precreateRecurringEventsForWeek;
window._togglePlannerWeekdayPill = _togglePlannerWeekdayPill;
window._togglePlannerRecurrenceUnit = _togglePlannerRecurrenceUnit;
window._togglePlannerMonthlyType = _togglePlannerMonthlyType;
window._updatePlannerSeriesRuleBadge = _updatePlannerSeriesRuleBadge;

function _getPlannerReferencedNoteIds(events = plannerEvents) {
  const ids = new Set();
  (events || []).forEach(ev => {
    const primary = String(ev?.noteId || '').trim();
    if (primary) ids.add(primary);
    const linked = normalizePlannerLinkedNoteIds(Array.isArray(ev?.linkedNoteIds) ? ev.linkedNoteIds : []);
    linked.forEach(id => ids.add(id));
  });
  return ids;
}

async function _deletePlannerNotesById(noteIds = []) {
  const uniqueIds = Array.from(new Set((noteIds || []).map(id => String(id || '').trim()).filter(Boolean)));
  if (!uniqueIds.length) return 0;

  let deletedCount = 0;
  for (const noteId of uniqueIds) {
    const noteMeta = manifest.find(n => String(n?.id || '').trim() === noteId);
    if (!noteMeta?.path) continue;
    try {
      await StorageAPI.deleteNoteContent(noteMeta.path);
      const idx = manifest.findIndex(n => String(n?.id || '').trim() === noteId);
      if (idx >= 0) manifest = manifest.toSpliced(idx, 1);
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

function showPlannerDeleteConfirmDialog(event, scope = 'only') {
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
  return Promise.resolve({ confirmed: false, deleteNote: false });
}

// Delete planned block — uses custom in-app confirm dialog (native confirm() conflicts with context menu listeners)
async function deletePlannerEvent(eventId) {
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
      plannerEvents = plannerEvents.filter(e => e.id !== eventId && !(shouldRemoveLinkedPrep && e.type === 'prep' && e.prepForEventId === event.id));
      // Mark deleted date as an exception on the parent so it won't be regenerated
      let parent = plannerEvents.find(e => e.recurrenceId === recurrenceId && e.recurrenceRule);
      if (!parent && event.recurrenceRule) {
        const nextOcc = plannerEvents.find(e => e.recurrenceId === recurrenceId && e.type === event.type);
        if (nextOcc) {
          nextOcc.recurrenceRule = JSON.parse(JSON.stringify(event.recurrenceRule));
          if (!nextOcc.recurrenceRule.startDate) nextOcc.recurrenceRule.startDate = event.date;
          if (nextOcc.recurrenceRule.unit === 'week' && (!Array.isArray(nextOcc.recurrenceRule.weekdays) || nextOcc.recurrenceRule.weekdays.length === 0)) {
            const td = parseLocalDateValue(event.date);
            if (td) nextOcc.recurrenceRule.weekdays = [td.getDay()];
          }
          parent = nextOcc;
        }
      }
      if (parent && event.date) {
        parent.recurrenceExceptions = Array.from(new Set([...(parent.recurrenceExceptions || []), event.date]));
      }
    } else if (scope === 'all') {
      const removedMainIds = new Set(
        plannerEvents
          .filter(e => e.recurrenceId === recurrenceId && e.type !== 'prep')
          .map(e => e.id)
      );
      plannerEvents = plannerEvents.filter(e => {
        if (e.recurrenceId !== recurrenceId) return true;
        if (e.type === 'prep') return !removedMainIds.has(e.prepForEventId);
        return !removedMainIds.has(e.id);
      });
    } else if (scope === 'following') {
      const targetDate = event.date;
      const removedIds = new Set(
        plannerEvents
          .filter(e => e.recurrenceId === recurrenceId && e.type !== 'prep' && e.date >= targetDate)
          .map(e => e.id)
      );
      plannerEvents = plannerEvents.filter(e => {
        if (e.recurrenceId === recurrenceId && e.type !== 'prep' && removedIds.has(e.id)) return false;
        if (e.type === 'prep' && removedIds.has(e.prepForEventId)) return false;
        return true;
      });
      // Limit the parent's recurrence rule to stop before targetDate so it won't regenerate removed occurrences
      const parent = plannerEvents.find(e => e.recurrenceId === recurrenceId && e.recurrenceRule);
      if (parent) {
        const limitDate = parseLocalDateValue(targetDate);
        limitDate.setDate(limitDate.getDate() - 1);
        parent.recurrenceRule = { ...parent.recurrenceRule, until: formatLocalDateValue(limitDate) };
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

async function deleteLinkedPrepSession(eventId) {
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
    { isDanger: true, confirmLabel: '🗑️ Delete' }
  );
  if (!confirmed) return;

  const linkedIds = new Set(linkedPreps.map(e => e.id));
  plannerEvents = plannerEvents.filter(e => !linkedIds.has(e.id));
  if (linkedIds.has(selectedPlannerEventId)) selectedPlannerEventId = null;
  await savePlanner();
  renderPlanner();
  toast(t('planner.prepDeleted') || 'Prep session deleted');
}

// ── Schedule prep session action ──
function schedulePrepBeforeCall(eventId) {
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

  const prepEv = {
    id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
    type: 'prep',
    title: `Prep: ${callEv.title}`,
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
function schedulePrepForCall(eventId) {
  schedulePrepBeforeCall(eventId);
}

function schedulePrepAfterCall(eventId) {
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

  const prepEv = {
    id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
    type: 'prep',
    title: `Prep: ${callEv.title}`,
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
async function createNoteForPlannerTodo(todoId) {
  const todo = getTodoById(todoId);
  if (!todo) return;

  const noteId = generateNoteId();
  const notePath = getCanonicalNotePath(noteId);
  const noteTitle = todo.title || 'Todo Note';

  const markdown = `# Todo Details\n\n- Todo ID: ${todo.id}\n- Priority: ${todo.priority}\n- Status: ${todo.status}\n\n# Tasks / Checklist\n\n- `;
  const mainHTML = mdToPreviewHTML(markdown);

  const note = {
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
    if (window.AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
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
    }).catch(e => {
      console.error('Failed to persist note for todo:', e);
      toast(t('planner.createNoteFailed', { message: e.message }) || ('Failed to create note: ' + e.message), true);
    });
  } catch (e) {
    console.error('Failed to create note for todo:', e);
    toast(t('planner.createNoteFailed', { message: e.message }) || ('Failed to create note: ' + e.message), true);
  }
}

async function associateNoteWithPlannerTodo(todoId, noteId) {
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
  } catch (e) {
    console.error('Failed to associate note with todo:', e);
    toast(t('planner.linkNoteFailed', { message: e.message }), true);
  }
}


// Find all planner events linked to a note by noteId
function getPlannerEventsForNote(noteId) {
  if (!noteId || !plannerEvents) return [];
  const events = plannerEvents.filter(e => {
    if (!e) return false;
    if (e.noteId === noteId) return true;
    return getPlannerEventLinkedNoteIds(e).includes(noteId);
  });
  if (events.length === 0) return [];

  const note = getNoteById(noteId);
  const noteDate = note?.date || '';
  const byRecurrence = new Map();
  const selected = [];

  const toDateObj = (dateStr) => {
    const d = parseLocalDateValue(dateStr || '');
    return Number.isNaN(d?.getTime?.()) ? null : d;
  };

  const getWeekStartKey = (dateStr) => {
    const d = toDateObj(dateStr);
    if (!d) return '';
    const day = d.getDay();
    const diff = day === 0 ? -6 : (1 - day);
    d.setDate(d.getDate() + diff);
    return formatLocalDateValue(d);
  };

  const pickPrimaryRecurringEvent = (groupEvents) => {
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
    byRecurrence.get(ev.recurrenceId).push(ev);
  });

  byRecurrence.forEach(group => {
    const primary = pickPrimaryRecurringEvent(group);
    if (!primary) return;
    selected.push(primary);

    const prepEvents = group.filter(e => e && e.type === 'prep' && e.prepForEventId === primary.id);
    selected.push(...prepEvents);
  });

  const deduped = [];
  const seen = new Set();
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

function _plannerInspectorAssocRowHtml({ title, subtitle = '', onClick = '', onDblClick = '', onRemove = '', removeTitle = '', dummy = false, selected = false, rowTitle = '' }) {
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

function _plannerNoteSubtitle(note, currentEvent = null) {
  const parts = [];
  if (note?.date) parts.push(note.date);
  const linkedEvents = getPlannerEventsForNote(note?.id || '');
  const eventLabel = linkedEvents.find(ev => !currentEvent || ev.id !== currentEvent.id) || linkedEvents[0];
  if (eventLabel) {
    parts.push(`${t('planner.blockLabel') || 'Bloc'}: ${eventLabel.title || eventLabel.id || ''}`.trim());
  }
  return parts.filter(Boolean).join(' · ');
}

function _plannerTodoSubtitle(todo) {
  const parts = [];
  if (todo?.priority) parts.push(todo.priority);
  if (todo?.status) parts.push(todo.status);
  return parts.filter(Boolean).join(' · ');
}

async function removePlannerInspectorNoteAssociation(eventId, noteId) {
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

async function removePlannerInspectorTodoAssociation(eventId, todoId) {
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

async function removePlannerInspectorPrepAssociation(eventId, prepId) {
  const event = plannerEvents.find(e => e.id === eventId);
  const targetPrepId = String(prepId || '').trim();
  if (!event || !targetPrepId) return;
  const prep = plannerEvents.find(e => e.id === targetPrepId && e.type === 'prep' && e.prepForEventId === event.id);
  if (!prep) return;
  await deletePlannerEvent(targetPrepId);
  renderPlannerInspector();
}

function _plannerInspectorEventSortDate(a, b) {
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

function _plannerInspectorTodoSort(a, b) {
  const priorityOrder = { High: 0, WIP: 1, Medium: 2, Low: 3 };
  const aPrio = priorityOrder[String(a?.priority || 'Medium')] ?? 9;
  const bPrio = priorityOrder[String(b?.priority || 'Medium')] ?? 9;
  if (aPrio !== bPrio) return aPrio - bPrio;
  return String(a?.title || a?.id || '').localeCompare(String(b?.title || b?.id || ''));
}

// ── Context Menus and Right-Clicks ──

function closePlannerContextMenu() {
  if (typeof window !== 'undefined' && _plannerContextMenuBridge?.close) {
    _plannerContextMenuBridge.close();
  }
}

function _getPlannerContextMenuAnchor(e) {
  const anchorX = typeof e?.clientX === 'number'
    ? e.clientX
    : (typeof e?.pageX === 'number' ? e.pageX - window.scrollX : 8);
  const anchorY = typeof e?.clientY === 'number'
    ? e.clientY
    : (typeof e?.pageY === 'number' ? e.pageY - window.scrollY : 8);
  return { anchorX, anchorY };
}

function _getPlannerCtxLabel(key, fallback) {
  const raw = (key ? (t(key) || fallback) : fallback) || '';
  return raw.toString().replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, '').trim() || fallback;
}

function _placePlannerContextMenu(menu, e) {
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
function showPlannerEventContextMenu(e, eventId) {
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
    const items = [];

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
      items.push({
        kind: 'action',
        id: 'open-todo',
        label: _getPlannerCtxLabel('planner.openTodo', 'Open Todo'),
        tooltip: t('planner.openTodoTooltip') || 'Open the linked todo details overlay',
        icon: 'todo',
        onSelect: () => openTodoOverlay(event.todoId)
      });
    }

    items.push({
      kind: 'duration-row',
      id: 'duration-row',
      title: t('planner.setDuration') || 'Set Duration',
      durations: [15, 30, 45, 60, 120],
      tooltipTemplate: t('planner.setDurationMinutesTooltip') || 'Set block duration to {minutes} minutes',
      onSelectDuration: mins => {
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
          .replace('{end}', event.startTime);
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
        _plannerClipboard = JSON.parse(JSON.stringify(event));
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
        onSelect: () => _pastePlannerEvent(event.date, event.endTime)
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
      items.push({
        kind: 'action',
        id: 'edit-series',
        label: _getPlannerCtxLabel('planner.editSeries', 'Edit Series...'),
        tooltip: t('planner.editSeriesTooltip') || 'Edit this recurring series across sessions',
        icon: 'repeat',
        onSelect: () => openPlannerSeriesModal(seriesRecId, eventId)
      });
    } else if (event.type !== 'ooo') {
      items.push({
        kind: 'action',
        id: 'repeat-event',
        label: _getPlannerCtxLabel('planner.repeatEvent', 'Repeat Event...'),
        tooltip: t('planner.recurrenceTooltip') || 'Toggle the repeat settings for this calendar event',
        icon: 'repeat',
        onSelect: () => {
          openPlanEventModal(event, true);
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
function showPlannerEmptyContextMenu(e, dateStr, startTime, endTime) {
  e.preventDefault();
  e.stopPropagation();

  closePlannerContextMenu();

  const ctxBridge = typeof window !== 'undefined' ? _plannerContextMenuBridge : null;
  if (ctxBridge && typeof ctxBridge.open === 'function') {
    const { anchorX, anchorY } = _getPlannerContextMenuAnchor(e);
    const makeEmptySlotAction = (id, key, fallback, tooltipKey, tooltipFallback, icon, type, withRecurrence = false) => ({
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

    const items = [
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
async function _pastePlannerEvent(dateStr, startTime) {
  if (!_plannerClipboard) return;
  const src = _plannerClipboard;
  const srcDuration = timeToMinutes(src.endTime) - timeToMinutes(src.startTime);
  const startMin = timeToMinutes(startTime);
  const endMin = startMin + Math.max(15, srcDuration);
  const endTime = minutesToTime(endMin);

  const newEvent = {
    ...JSON.parse(JSON.stringify(src)),
    id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    date: dateStr,
    startTime,
    endTime,
    noteId: ''
  };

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
function _startPlannerClone(sourceEvent) {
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
      <div class="planner-event-title">${escH(sourceEvent.title)}</div>
    </div>
    <div class="planner-event-time-col">
      <span class="planner-event-time-start">${escH(sourceEvent.startTime)}</span>
      <span class="planner-event-time-end">${escH(sourceEvent.endTime)}</span>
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

function _plannerCloneMouseMove(e) {
  if (!_plannerCloneState) return;
  const g = _plannerCloneState.ghostEl;
  g.style.left = (e.clientX + 8) + 'px';
  g.style.top = (e.clientY - 20) + 'px';
}

async function _plannerCloneMouseClick(e) {
  if (!_plannerCloneState) return;

  // Find if we clicked inside a day column
  const col = e.target.closest('.planner-day-col');
  if (!col) {
    // Clicking outside the grid cancels
    _cancelPlannerClone();
    return;
  }

  e.preventDefault();
  e.stopPropagation();

  const { sourceEvent, durationMins, offsetY = 0 } = _plannerCloneState;
  _cancelPlannerClone();

  const dateStr = col.dataset.date;
  const rect = col.getBoundingClientRect();
  const y = e.clientY - rect.top;
  const pxPerMin = 80 / 60;
  const rawMin = (y - offsetY) / pxPerMin;
  const snapped = Math.round(rawMin / 15) * 15; // 15-min snap
  const startMin = Math.max(0, Math.min(1440 - durationMins, snapped));
  const startTime = minutesToTime(startMin);
  const endTime = minutesToTime(startMin + durationMins);

  const newEvent = {
    ...JSON.parse(JSON.stringify(sourceEvent)),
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

function _plannerCloneKeyDown(e) {
  if (e.key === 'Escape') _cancelPlannerClone();
}

function _cancelPlannerClone() {
  if (!_plannerCloneState) return;
  _plannerCloneState.ghostEl?.remove();
  _plannerCloneState = null;
  document.body.classList.remove('planner-cloning');
  document.removeEventListener('mousemove', _plannerCloneMouseMove);
  document.removeEventListener('click', _plannerCloneMouseClick);
  document.removeEventListener('keydown', _plannerCloneKeyDown);
}

// ── HTML5 Drag and Drop Handlers ──

function handlePlannerTodoDragStart(event, todoId, todoTitle) {
  const cleanTitle = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(todoTitle) : todoTitle;
  const duration = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
  window._draggedEventState = {
    type: 'todo-item',
    todoId: todoId,
    todoTitle: cleanTitle,
    duration: duration,
    offsetY: 0
  };

  event.dataTransfer.setData('text/plain', JSON.stringify({
    type: 'todo-item',
    todoId: todoId,
    todoTitle: cleanTitle
  }));
  event.dataTransfer.effectAllowed = 'copyMove';
}

function handlePlannerEventDragStart(event, eventId) {
  // Record where inside the card the user grabbed so the drop position is accurate
  const card = event.target.closest('.planner-event-card') || event.target;
  const cardRect = card.getBoundingClientRect();
  const offsetY = event.clientY - cardRect.top; // px from top of card

  const evt = plannerEvents.find(e => e.id === eventId);
  const start = evt ? timeToMinutes(evt.startTime) : NaN;
  const end = evt ? timeToMinutes(evt.endTime) : NaN;
  const duration = (!isNaN(start) && !isNaN(end) && end > start) ? (end - start) : (parseInt(evt?.duration, 10) || 30);

  window._draggedEventState = {
    type: 'event-item',
    eventId: eventId,
    offsetY: offsetY,
    duration: duration
  };

  event.dataTransfer.setData('text/plain', JSON.stringify({
    type: 'event-item',
    eventId: eventId,
    offsetY: offsetY
  }));
  event.dataTransfer.effectAllowed = 'move';
}

function handlePlannerDayColDragOver(event) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  if (!window._draggedEventState) return;

  // Show a visual preview of where the dragged item would land, but do
  // not create an event on every dragover (that caused many duplicates).
  const col = event.currentTarget;
  const rect = col.getBoundingClientRect();
  const y = event.clientY - rect.top;

  const pxPerMin = 80 / 60;
  const grabOffsetY = window._draggedEventState.offsetY || 0;
  const rawMin = (y - grabOffsetY) / pxPerMin;
  const snapped = Math.round(rawMin / 15) * 15; // 15-min snap
  const duration = window._draggedEventState.duration || (typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30);
  const startMin = Math.max(0, Math.min(1440 - duration, snapped));

  const topPx = startMin * pxPerMin;
  const heightPx = Math.max(1, duration * pxPerMin);

  // Clear any existing previews globally so only one preview exists
  document.querySelectorAll('.planner-drop-preview').forEach(el => el.remove());
  const preview = document.createElement('div');
  preview.className = 'planner-drop-preview';
  preview.style.top = topPx + 'px';
  preview.style.height = heightPx + 'px';
  col.appendChild(preview);

  // Also create a horizontal row highlight for clarity
  document.querySelectorAll('.planner-drag-row-highlight').forEach(el => el.remove());
  const row = document.createElement('div');
  row.className = 'planner-drag-row-highlight';
  row.style.top = topPx + 'px';
  row.style.height = heightPx + 'px';
  col.appendChild(row);
}

async function handlePlannerDayColDrop(e, dateStr) {
  // Guard: avoid processing duplicate drop events for same drag operation
  if (window._lastPlannerDropTs && (Date.now() - window._lastPlannerDropTs) < 300) return;
  window._lastPlannerDropTs = Date.now();
  e.preventDefault();
  try {
    const dataStr = e.dataTransfer.getData('text/plain');
    if (!dataStr) return;
    const dragData = JSON.parse(dataStr);

    // Calculate start time based on drop position relative to the day column
    const dayCol = e.currentTarget;
    const rect = dayCol.getBoundingClientRect();
    const y = e.clientY - rect.top;

    // Snap to 15-min slots (each slot = 20px at 80px/hr)
    const pxPerMin = 80 / 60;
    // Subtract the grab-offset so the card top aligns to where the user grabbed it
    const grabOffsetY = (dragData.type === 'event-item' && dragData.offsetY) ? dragData.offsetY : 0;
    const rawMin = (y - grabOffsetY) / pxPerMin;
    const snapped = Math.round(rawMin / 15) * 15; // 15-min snap
    const duration = window._draggedEventState?.duration || 30;
    const startMin = Math.max(0, Math.min(1440 - duration, snapped));
    const startTimeStr = minutesToTime(startMin);

    if (dragData.type === 'todo-item') {
      // Create a todo event at this time
      const duration = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
      const endMin = startMin + duration;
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
      const todoTags = Array.isArray(matchingTodo?.tags) ? [...matchingTodo.tags] : [];
      const todoContext = matchingTodo?.description || matchingTodo?.context || matchingTodo?.details || '';

      const newEvent = {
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
        context: todoContext
      };
      plannerEvents = [...plannerEvents, newEvent];
      savePlanner();
      renderPlanner();
      toast(t('planner.todoScheduled'));
      // Clear drag state to avoid duplicate drops
      window._draggedEventState = null;
      return;
    } else if (dragData.type === 'event-item') {
      // Reschedule existing event
      const eventId = dragData.eventId;
      const eventIdx = plannerEvents.findIndex(evt => evt.id === eventId);
      if (eventIdx >= 0) {
        const evt = plannerEvents[eventIdx];
        const start = timeToMinutes(evt.startTime);
        const end = timeToMinutes(evt.endTime);
        const oldDuration = (!isNaN(start) && !isNaN(end) && end > start) ? (end - start) : (parseInt(evt.duration, 10) || 30);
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
          pe.date = dateStr;
          pe.startTime = minutesToTime(peStartMin);
          pe.endTime = minutesToTime(peEndMin);
          if (prevPrepDate !== dateStr) {
            recordPlannerSeriesMoveException(pe, prevPrepDate, dateStr);
          }
        });

        savePlanner();
        renderPlanner();
        toast(t('planner.eventRescheduled'));
        // Clear drag state to avoid duplicate drops
        window._draggedEventState = null;
      }
    }
  } catch (err) {
    console.error('Error handling planner drop:', err);
  }
}

// Helper to convert minutes back to HH:MM format
function minutesToTime(mins) {
  const clamped = Math.max(0, Math.min(1439, mins));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ── Day Capacity Score ──
// Returns { plannedMins, availableMins } for a given date string.
// availableMins = workday minutes (workStartTime to workEndTime).
// plannedMins   = total event minutes that fall within that window.
function _getDayCapacity(dateStr) {
  const workStartMin = timeToMinutes(workStartTime || '09:00');
  const workEndMin = timeToMinutes(workEndTime || '18:30');
  const availableMins = Math.max(0, workEndMin - workStartMin);

  const dayEvents = plannerEvents.filter(ev => ev.date === dateStr);
  let plannedMins = 0;
  dayEvents.forEach(ev => {
    const s = Math.max(workStartMin, timeToMinutes(ev.startTime));
    const e = Math.min(workEndMin, timeToMinutes(ev.endTime));
    if (e > s) plannedMins += (e - s);
  });

  return { plannedMins, availableMins };
}

function _renderPlannerSvgIcon(name, size = 16, className = '') {
  if (typeof AppIcons !== 'undefined' && typeof AppIcons.get === 'function') {
    return AppIcons.get(name, { size, className });
  }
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
window._renderPlannerSvgIcon = _renderPlannerSvgIcon;

function _getPlannerEventTypeSvg(type, size = 13) {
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
window._getPlannerEventTypeSvg = _getPlannerEventTypeSvg;

function _renderPlannerTypeSegmentedControl(currentType) {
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
window._renderPlannerTypeSegmentedControl = _renderPlannerTypeSegmentedControl;

function _selectPlannerSegmentType(type) {
  const selectEl = document.getElementById('pe-type');
  if (selectEl) {
    selectEl.value = type;
  }
  if (typeof togglePlannerModalFields === 'function') {
    togglePlannerModalFields(type);
  }
}
window._selectPlannerSegmentType = _selectPlannerSegmentType;

const _PLANNER_WEEKDAY_DEFS = [
  { day: 1, key: 'setupWizard.dayMon', fullKey: 'setupWizard.dayMonFull', fallback: 'Mon', fallbackFull: 'Monday' },
  { day: 2, key: 'setupWizard.dayTue', fullKey: 'setupWizard.dayTueFull', fallback: 'Tue', fallbackFull: 'Tuesday' },
  { day: 3, key: 'setupWizard.dayWed', fullKey: 'setupWizard.dayWedFull', fallback: 'Wed', fallbackFull: 'Wednesday' },
  { day: 4, key: 'setupWizard.dayThu', fullKey: 'setupWizard.dayThuFull', fallback: 'Thu', fallbackFull: 'Thursday' },
  { day: 5, key: 'setupWizard.dayFri', fullKey: 'setupWizard.dayFriFull', fallback: 'Fri', fallbackFull: 'Friday' },
  { day: 6, key: 'setupWizard.daySat', fullKey: 'setupWizard.daySatFull', fallback: 'Sat', fallbackFull: 'Saturday' },
  { day: 0, key: 'setupWizard.daySun', fullKey: 'setupWizard.daySunFull', fallback: 'Sun', fallbackFull: 'Sunday' }
];

function _isPlannerWorkday(date) {
  if (!date) return false;
  const day = date.getDay();
  return day >= 1 && day <= 5;
}

function _getNthWeekdayOfMonth(year, month, nth, weekday) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const matches = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    if (date.getDay() === weekday) {
      matches.push(d);
    }
  }
  if (!matches.length) return null;
  if (nth === -1 || nth === 'last' || String(nth) === '-1') return matches[matches.length - 1];
  const idx = parseInt(nth, 10) - 1;
  return (idx >= 0 && idx < matches.length) ? matches[idx] : null;
}

function _getNthWorkdayOfMonth(year, month, nth) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const workdays = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dayOfWeek = new Date(year, month, d).getDay();
    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
      workdays.push(d);
    }
  }
  if (!workdays.length) return null;
  if (nth === -1 || nth === 'last' || String(nth) === '-1') return workdays[workdays.length - 1];
  const idx = parseInt(nth, 10) - 1;
  return (idx >= 0 && idx < workdays.length) ? workdays[idx] : null;
}

function formatPlannerRecurrenceRuleSummary(recRule, startDate) {
  if (!recRule) return t('planner.recurrence') || 'Recurrence';
  const unit = recRule.unit || 'week';
  const interval = parseInt(recRule.interval, 10) || 1;
  const pDate = startDate ? parseLocalDateValue(startDate) : null;

  function getNthLabel(n) {
    const num = parseInt(n, 10);
    if (num === -1 || n === 'last' || String(n) === '-1') return t('planner.nthLast') || 'Last';
    if (num === 1) return t('planner.nthFirst') || '1st';
    if (num === 2) return t('planner.nthSecond') || '2nd';
    if (num === 3) return t('planner.nthThird') || '3rd';
    if (num === 4) return t('planner.nthFourth') || '4th';
    return `${num}.`;
  }

  function getWeekdayName(d) {
    const item = _PLANNER_WEEKDAY_DEFS.find(w => w.day === d);
    if (!item) return '';
    return t(item.fullKey) || item.fallbackFull;
  }

  if (unit === 'day') {
    if (recRule.workdaysOnly) {
      return t('planner.everyWorkday') || 'Every workday (Mon-Fri)';
    }
    const dayLabel = t('planner.dayLabel') || 'day(s)';
    return `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${dayLabel}`;
  }

  if (unit === 'week') {
    const weekLabel = t('planner.weekLabel') || 'week(s)';
    const prefix = `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${weekLabel}`;
    const days = (Array.isArray(recRule.weekdays) && recRule.weekdays.length > 0)
      ? recRule.weekdays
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
    const mType = recRule.monthlyType || 'day_of_month';
    if (mType === 'nth_workday') {
      const nthText = getNthLabel(recRule.monthlyNth !== undefined ? recRule.monthlyNth : 1);
      const wdText = t('planner.workdayLabel') || 'work day';
      return `${prefix} ${t('planner.onTheLabel') || 'on the'} ${nthText} ${wdText}`;
    }
    if (mType === 'nth_weekday') {
      const nthText = getNthLabel(recRule.monthlyNth !== undefined ? recRule.monthlyNth : 1);
      const dayNum = recRule.monthlyWeekday !== undefined ? parseInt(recRule.monthlyWeekday, 10) : (pDate ? pDate.getDay() : 2);
      const dayText = getWeekdayName(dayNum);
      return `${prefix} ${t('planner.onTheLabel') || 'on the'} ${nthText} ${dayText}`;
    }
    const dayNum = recRule.monthlyDay !== undefined ? recRule.monthlyDay : (pDate ? pDate.getDate() : 1);
    return `${prefix} ${t('planner.onDayLabel') || 'on day'} ${dayNum}`;
  }

  if (unit === 'year') {
    const yearLabel = t('planner.yearLabel') || 'year(s)';
    return `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${yearLabel}`;
  }

  return `${t('planner.repeatLabel') || 'Every'} ${interval} ${unit}`;
}
if (typeof window !== 'undefined') {
  window.formatPlannerRecurrenceRuleSummary = formatPlannerRecurrenceRuleSummary;
}

function _togglePlannerWeekdayPill(btn) {
  if (!btn) return;
  btn.classList.toggle('active');
  const isActive = btn.classList.contains('active');
  btn.style.background = isActive ? 'var(--accent)' : '';
  btn.style.color = isActive ? '#fff' : '';
  btn.style.borderColor = isActive ? 'var(--accent)' : '';

  const parentBox = btn.closest('#planner-series-modal');
  if (parentBox) {
    _updatePlannerSeriesRuleBadge();
  } else {
    updateRecurrenceButtonLabel();
  }
}

function _togglePlannerRecurrenceUnit(unit, prefix = 'pe') {
  const dailyWrap = document.getElementById(`${prefix}-recurrence-daily-wrap`);
  const weeklyWrap = document.getElementById(`${prefix}-recurrence-weekly-wrap`);
  const monthlyWrap = document.getElementById(`${prefix}-recurrence-monthly-wrap`);

  if (dailyWrap) dailyWrap.style.display = (unit === 'day') ? 'flex' : 'none';
  if (weeklyWrap) weeklyWrap.style.display = (unit === 'week') ? 'flex' : 'none';
  if (monthlyWrap) monthlyWrap.style.display = (unit === 'month') ? 'flex' : 'none';

  if (prefix === 'ps') {
    _updatePlannerSeriesRuleBadge();
  } else {
    updateRecurrenceButtonLabel();
  }
}

function _togglePlannerMonthlyType(type, prefix = 'pe') {
  const daySub = document.getElementById(`${prefix}-recurrence-monthly-day-sub`);
  const workdaySub = document.getElementById(`${prefix}-recurrence-monthly-nth-workday-sub`);
  const weekdaySub = document.getElementById(`${prefix}-recurrence-monthly-nth-weekday-sub`);

  if (daySub) daySub.style.display = (type === 'day_of_month') ? 'flex' : 'none';
  if (workdaySub) workdaySub.style.display = (type === 'nth_workday') ? 'flex' : 'none';
  if (weekdaySub) weekdaySub.style.display = (type === 'nth_weekday') ? 'flex' : 'none';

  if (prefix === 'ps') {
    _updatePlannerSeriesRuleBadge();
  } else {
    updateRecurrenceButtonLabel();
  }
}

function _updatePlannerSeriesRuleBadge() {
  const badge = document.getElementById('ps-rule-badge');
  if (!badge) return;
  const interval = parseInt(document.getElementById('ps-recurrence-interval')?.value || '1', 10) || 1;
  const unit = document.getElementById('ps-recurrence-unit')?.value || 'week';
  const workdaysOnly = !!document.getElementById('ps-recurrence-workdays-only')?.checked;
  const weekdays = Array.from(document.querySelectorAll('#ps-recurrence-weekdays .planner-weekday-pill.active'))
    .map(b => parseInt(b.getAttribute('data-day'), 10));
  const monthlyType = document.getElementById('ps-recurrence-monthly-type')?.value || 'day_of_month';
  const monthlyDay = parseInt(document.getElementById('ps-recurrence-monthly-day')?.value || '1', 10) || 1;
  const monthlyWorkdayNth = parseInt(document.getElementById('ps-recurrence-monthly-workday-nth')?.value || '1', 10);
  const monthlyWeekdayNth = parseInt(document.getElementById('ps-recurrence-monthly-weekday-nth')?.value || '1', 10);
  const monthlyWeekday = parseInt(document.getElementById('ps-recurrence-monthly-weekday')?.value || '1', 10);
  const monthlyNth = (monthlyType === 'nth_workday') ? monthlyWorkdayNth : monthlyWeekdayNth;

  const dummyRule = {
    interval,
    unit,
    workdaysOnly,
    weekdays,
    monthlyType,
    monthlyDay,
    monthlyNth,
    monthlyWeekday
  };
  badge.textContent = formatPlannerRecurrenceRuleSummary(dummyRule);
}

let _recurrenceBaselineState = null;

function openPlannerRecurrenceOverlay(e) {
  if (e) e.preventDefault();
  if (typeof window !== 'undefined' && _plannerDialogsBridge?.openRecurrencePopover) {
    _plannerDialogsBridge.openRecurrencePopover();
  }
}

function closePlannerRecurrenceOverlay(apply = false) {
  const overlay = document.getElementById('pe-recurrence-overlay');
  if (!overlay) return;

  if (!apply && _recurrenceBaselineState) {
    // Restore baseline state
    const enabledInput = document.getElementById('pe-recurrence-enabled');
    if (enabledInput) {
      enabledInput.checked = _recurrenceBaselineState.enabled;
      togglePlannerRecurrenceEnabled(_recurrenceBaselineState.enabled);
    }
    const intervalInput = document.getElementById('pe-recurrence-interval');
    if (intervalInput) intervalInput.value = _recurrenceBaselineState.interval;
    const unitInput = document.getElementById('pe-recurrence-unit');
    if (unitInput) {
      unitInput.value = _recurrenceBaselineState.unit;
      _togglePlannerRecurrenceUnit(_recurrenceBaselineState.unit, 'pe');
    }
    const untilInput = document.getElementById('pe-recurrence-until');
    if (untilInput) untilInput.value = _recurrenceBaselineState.until;
    const noEndInput = document.getElementById('pe-recurrence-no-end');
    if (noEndInput) {
      noEndInput.checked = _recurrenceBaselineState.noEnd;
      togglePlannerRecurrenceNoEnd(_recurrenceBaselineState.noEnd);
    }
    const workdaysInput = document.getElementById('pe-recurrence-workdays-only');
    if (workdaysInput) workdaysInput.checked = _recurrenceBaselineState.workdaysOnly;

    const weekdayBtns = document.querySelectorAll('#pe-recurrence-weekdays .planner-weekday-pill');
    weekdayBtns.forEach(btn => {
      const d = parseInt(btn.getAttribute('data-day'), 10);
      const isSel = _recurrenceBaselineState.weekdays.includes(d);
      btn.classList.toggle('active', isSel);
      btn.style.background = isSel ? 'var(--accent)' : '';
      btn.style.color = isSel ? '#fff' : '';
      btn.style.borderColor = isSel ? 'var(--accent)' : '';
    });

    const mTypeInput = document.getElementById('pe-recurrence-monthly-type');
    if (mTypeInput) {
      mTypeInput.value = _recurrenceBaselineState.monthlyType;
      _togglePlannerMonthlyType(_recurrenceBaselineState.monthlyType, 'pe');
    }
    const mDayInput = document.getElementById('pe-recurrence-monthly-day');
    if (mDayInput) mDayInput.value = _recurrenceBaselineState.monthlyDay;
    const mWorkdayNthInput = document.getElementById('pe-recurrence-monthly-workday-nth');
    if (mWorkdayNthInput) mWorkdayNthInput.value = _recurrenceBaselineState.monthlyWorkdayNth;
    const mWeekdayNthInput = document.getElementById('pe-recurrence-monthly-weekday-nth');
    if (mWeekdayNthInput) mWeekdayNthInput.value = _recurrenceBaselineState.monthlyWeekdayNth;
    const mWeekdayInput = document.getElementById('pe-recurrence-monthly-weekday');
    if (mWeekdayInput) mWeekdayInput.value = _recurrenceBaselineState.monthlyWeekday;
  }

  overlay.style.display = 'none';

  // Remove backdrop
  const modal = overlay.closest('.modal');
  if (modal) {
    const backdrop = modal.querySelector('.planner-recurrence-backdrop');
    if (backdrop) backdrop.style.display = 'none';
  }

  _recurrenceBaselineState = null;
  updateRecurrenceButtonLabel();
}

function togglePlannerRecurrenceEnabled(enabled) {
  const content = document.getElementById('pe-recurrence-overlay-content');
  if (content) {
    content.style.opacity = enabled ? '1' : '0.5';
    content.style.pointerEvents = enabled ? 'auto' : 'none';
  }
}

function updateRecurrenceButtonLabel() {
  const btn = document.getElementById('pe-recurrence-btn');
  if (!btn) return;
  const enabled = document.getElementById('pe-recurrence-enabled')?.checked;
  const iconSvg = _renderPlannerSvgIcon('repeat', 14);
  if (enabled) {
    const interval = parseInt(document.getElementById('pe-recurrence-interval')?.value || '1', 10);
    const unit = document.getElementById('pe-recurrence-unit')?.value || 'week';
    const workdaysOnly = !!document.getElementById('pe-recurrence-workdays-only')?.checked;
    const weekdays = Array.from(document.querySelectorAll('#pe-recurrence-weekdays .planner-weekday-pill.active'))
      .map(b => parseInt(b.getAttribute('data-day'), 10));
    const monthlyType = document.getElementById('pe-recurrence-monthly-type')?.value || 'day_of_month';
    const monthlyDay = parseInt(document.getElementById('pe-recurrence-monthly-day')?.value || '1', 10);
    const monthlyWorkdayNth = parseInt(document.getElementById('pe-recurrence-monthly-workday-nth')?.value || '1', 10);
    const monthlyWeekdayNth = parseInt(document.getElementById('pe-recurrence-monthly-weekday-nth')?.value || '1', 10);
    const monthlyWeekday = parseInt(document.getElementById('pe-recurrence-monthly-weekday')?.value || '1', 10);
    const monthlyNth = (monthlyType === 'nth_workday') ? monthlyWorkdayNth : monthlyWeekdayNth;

    const dummyRule = {
      interval,
      unit,
      workdaysOnly,
      weekdays,
      monthlyType,
      monthlyDay,
      monthlyNth,
      monthlyWeekday
    };
    const summary = formatPlannerRecurrenceRuleSummary(dummyRule);
    btn.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${iconSvg} <span>${escH(summary)}</span></span>`;
    btn.classList.add('btn-save');
  } else {
    btn.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${iconSvg} <span>${escH(t('planner.recurrence') || 'Recurrence')}</span></span>`;
    btn.classList.remove('btn-save');
  }
}

function togglePlannerRecurrenceNoEnd(noEnd) {
  const untilInput = document.getElementById('pe-recurrence-until');
  if (untilInput) {
    untilInput.disabled = noEnd;
    untilInput.style.opacity = noEnd ? '0.5' : '1';
  }
}

function shouldEventOccurOnDate(parent, dateStr) {
  if (!parent.recurrenceRule) return false;
  const { interval, unit, until, weekdays, monthlyType, monthlyDay, monthlyNth, monthlyWeekday, workdaysOnly } = parent.recurrenceRule;
  const parseFn = typeof parseLocalDateValue === 'function'
    ? parseLocalDateValue
    : (typeof window !== 'undefined' && typeof window.parseLocalDateValue === 'function' ? window.parseLocalDateValue : (s => new Date(s)));
  const pDate = parseFn(parent.recurrenceRule?.startDate || parent.date);
  const tDate = parseFn(dateStr);
  if (!pDate || !tDate) return false;

  if (tDate < pDate) return false;

  if (until) {
    const untilDate = parseFn(until);
    if (untilDate && tDate > untilDate) return false;
  }

  const intVal = parseInt(interval, 10) || 1;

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

    const weeksDiff = Math.round((tMonday - pMonday) / (7 * 24 * 60 * 60 * 1000));
    return weeksDiff >= 0 && weeksDiff % intVal === 0;
  }

  if (unit === 'month') {
    const monthsDiff = (tDate.getFullYear() - pDate.getFullYear()) * 12 + (tDate.getMonth() - pDate.getMonth());
    if (monthsDiff < 0 || monthsDiff % intVal !== 0) return false;

    const mType = monthlyType || 'day_of_month';
    if (mType === 'nth_workday') {
      const nth = monthlyNth !== undefined ? parseInt(monthlyNth, 10) : 1;
      const targetWorkday = _getNthWorkdayOfMonth(tDate.getFullYear(), tDate.getMonth(), nth);
      return targetWorkday !== null && tDate.getDate() === targetWorkday;
    }

    if (mType === 'nth_weekday') {
      const nth = monthlyNth !== undefined ? parseInt(monthlyNth, 10) : 1;
      const wday = monthlyWeekday !== undefined ? parseInt(monthlyWeekday, 10) : pDate.getDay();
      const targetDay = _getNthWeekdayOfMonth(tDate.getFullYear(), tDate.getMonth(), nth, wday);
      return targetDay !== null && tDate.getDate() === targetDay;
    }

    // Default: day_of_month
    const targetDay = monthlyDay !== undefined ? parseInt(monthlyDay, 10) : pDate.getDate();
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

function precreateRecurringEventsForWeek(days, options = {}) {
  let changed = false;
  const events = [...plannerEvents];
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
        const exists = events.some(e => e.recurrenceId === parent.recurrenceId && e.date === dayStr && e.type === parent.type);
        if (!exists) {
          const occEvent = {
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
            const prepSlot = _findSmartPrepSlot(dayStr, parent.startTime, 30, events);
            const prepEvent = {
              id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
              type: 'prep',
              title: `Prep: ${parent.title}`,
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
function showScopePromptDialog(title, message, isDelete = false) {
  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openScopePrompt === 'function') {
    return dialogsBridge.openScopePrompt({ title, message, isDelete });
  }
  return Promise.resolve(null);
}

// ── Continue Work Feature ──
async function _saveContinueWorkFollowUp(sourceEvent, { title, date, startTime, endTime, linkNote }) {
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

  const noteId = linkNote ? sourceEvent.noteId : '';
  const newEvent = {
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
    extra_tags: [...(sourceEvent.extra_tags || [])],
    recurrenceId
  };

  plannerEvents = [...plannerEvents, newEvent];
  await savePlanner();
  selectPlannerEventAndFocus(newEvent.id);
  toast(t('planner.followUpPlanned') || 'Follow-up session planned');
  return true;
}

function openContinueWorkModal(sourceEventId) {
  const sourceEvent = plannerEvents.find(e => e.id === sourceEventId);
  if (!sourceEvent) return;

  const srcDate = parseLocalDateValue(sourceEvent.date) || new Date();
  const nextDay = new Date(srcDate);
  nextDay.setDate(srcDate.getDate() + 1);
  const dateStr = formatLocalDateValue(nextDay);

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openContinueWork === 'function') {
    const todoOverlay = document.getElementById('todo-edit-overlay');
    const drOverlay = document.getElementById('daily-review-overlay');
    let zIndex = 2100;
    if (todoOverlay && todoOverlay.style.display !== 'none') zIndex = 3000;
    else if (drOverlay && drOverlay.style.display !== 'none') zIndex = 10000;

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

function _cwSyncEndFromDuration() {
  const startEl = document.getElementById('cw-start-time');
  const durEl = document.getElementById('cw-duration');
  const endEl = document.getElementById('cw-end-time');
  const efEl = document.getElementById('cw-end-time-field');
  if (!startEl || !durEl || !endEl) return;
  if (durEl.value === 'custom') {
    if (efEl) efEl.style.display = '';
    return;
  }
  if (efEl) efEl.style.display = 'none';
  const startMin = timeToMinutes(startEl.value);
  if (isNaN(startMin)) return;
  const endMin = startMin + parseInt(durEl.value, 10);
  endEl.value = minutesToTime(endMin);
}

function _cwSyncDurationFromEnd() {
  const startEl = document.getElementById('cw-start-time');
  const durEl = document.getElementById('cw-duration');
  const endEl = document.getElementById('cw-end-time');
  const efEl = document.getElementById('cw-end-time-field');
  if (!startEl || !durEl || !endEl) return;
  const dur = _calcDurationMins(startEl.value, endEl.value);
  const opts = [15, 30, 45, 60, 90, 120, 180];
  const isCustom = !opts.includes(dur);
  durEl.value = isCustom ? 'custom' : String(dur);
  if (efEl) efEl.style.display = isCustom ? '' : 'none';
}

function _cwSyncDuration() {
  const durEl = document.getElementById('cw-duration');
  if (durEl && durEl.value !== 'custom') {
    _cwSyncEndFromDuration();
  } else {
    _cwSyncDurationFromEnd();
  }
}

function selectPlannerEventAndFocus(eventId) {
  const event = plannerEvents.find(e => e.id === eventId);
  if (!event) return;

  selectedPlannerEventId = eventId;

  const displayedDays = getPlannerDaysToDisplay().map(d => formatLocalDateValue(d));
  if (!displayedDays.includes(event.date)) {
    const eventDate = parseLocalDateValue(event.date);
    initPlannerWeek(eventDate);
  }

  renderPlanner();

  requestAnimationFrame(() => {
    const card = document.querySelector(`.planner-event-card[data-event-id="${CSS.escape(eventId)}"]`);
    if (card) card.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}

async function openNoteForEvent(event) {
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
            syncTagsBetweenBlocAndNote(mainEv || event, note).catch(err => console.warn('Tag sync failed:', err));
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
            syncTagsBetweenBlocAndNote(event, note).catch(err => console.warn('Tag sync failed:', err));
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
        const note = {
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
        if (window.AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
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

        (window.renderPlanner || renderPlanner)();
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
        }).catch(e => {
          console.error('Failed to persist new note for todo bloc:', e);
          toast(t('planner.createNoteFailed', { message: e.message }) || ('Failed to create note: ' + e.message), true);
        });
        void persistPromise;

        if (typeof openNoteOverlay === 'function') {
          openNoteOverlay(notePath, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
        }
      } catch (e) {
        console.error('Failed to create new note for todo bloc:', e);
        toast(t('planner.createNoteFailed', { message: e.message }) || ('Failed to create note: ' + e.message), true);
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
        syncTagsBetweenBlocAndNote(event, note).catch(err => console.warn('Tag sync failed:', err));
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
  const note = {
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
    if (window.AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
      await StorageAPI._persistNoteTier1(noteId, notePath, fullHTML, note);
    }

    const writeContentPromise = StorageAPI.writeNoteContent(notePath, fullHTML);

    upsertManifest(note);

    event.noteId = noteId;
    const isNoteValid = id => id && (typeof getNoteById === 'function' ? !!getNoteById(id) : ((typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest.some(m => m && m.id === id) : false));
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

    (window.renderPlanner || renderPlanner)();
    renderFilterChips();
    if (typeof (window.renderPlannerInspector || renderPlannerInspector) === 'function') (window.renderPlannerInspector || renderPlannerInspector)();

    const persistPromise = Promise.all([
      writeContentPromise,
      (window.savePlanner || savePlanner)(),
      saveManifest({ force: true }),
      rebuildIndexHTML()
    ]).then(() => {
      (window.renderPlanner || renderPlanner)();
      renderFilterChips();
      if (typeof (window.renderPlannerInspector || renderPlannerInspector) === 'function') (window.renderPlannerInspector || renderPlannerInspector)();
    }).catch(err => {
      console.error('Failed to persist note on demand:', err);
      toast('Failed to create note: ' + err.message, true);
    });
    void persistPromise;

    if (typeof (window.openNoteOverlay || openNoteOverlay) === 'function') {
      (window.openNoteOverlay || openNoteOverlay)(notePath, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
    }
  } catch (err) {
    console.error('Failed to create note on demand:', err);
    toast('Failed to create note: ' + err.message, true);
  }
}

// Clean up drag-drop highlights on dragend or drop
document.addEventListener('dragend', () => {
  document.querySelectorAll('.planner-drop-preview').forEach(el => el.remove());
  document.querySelectorAll('.planner-drag-row-highlight').forEach(el => el.remove());
  window._draggedEventState = null;
});

document.addEventListener('drop', () => {
  document.querySelectorAll('.planner-drop-preview').forEach(el => el.remove());
  document.querySelectorAll('.planner-drag-row-highlight').forEach(el => el.remove());
  window._draggedEventState = null;
});

// ── Series detection and past history extraction helper functions ──
async function getPreviousSessionInfo(currentEvent) {
  if (!currentEvent || !currentEvent.recurrenceId) return null;

  // Sort all events in the same series chronologically
  const sameSeries = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).filter(e => e.recurrenceId === currentEvent.recurrenceId && e.id !== currentEvent.id);

  const getEventDateTime = (e) => {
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
  let prevNote = null;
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

function extractTodosFromMarkdown(md) {
  const todos = [];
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

async function generateEventNoteMarkdown(event, type, options = {}) {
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

  const sections = [];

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

async function quickCreateCallAndOpenNote(customTitle = '') {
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
    const newEvent = {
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
    
    const note = {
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
  } catch (err) {
    console.error('Failed to quick-create call note:', err);
    toast('Error: ' + err.message, true);
  }
}

window.quickCreateCallAndOpenNote = quickCreateCallAndOpenNote;

let _lastProposalsToastAt = 0;
let _plannerRenderDebounceTimer = null;

function _debouncedRenderPlanner() {
  if (_plannerRenderDebounceTimer) clearTimeout(_plannerRenderDebounceTimer);
  _plannerRenderDebounceTimer = setTimeout(() => {
    _plannerRenderDebounceTimer = null;
    if (typeof renderPlanner === 'function' && typeof activeTab !== 'undefined' && activeTab === 'planner') {
      renderPlanner();
    }
  }, 100);
}

async function checkPlannerRefresh() {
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
      const data = await StorageAPI.readPlanner();
      const rawEvents = (data && Array.isArray(data.events)) ? data.events : [];
      const newEvents = (typeof normalizePlannerEventsStrict === 'function')
        ? normalizePlannerEventsStrict(rawEvents).events
        : rawEvents;
      
      const currentEvents = plannerEvents || [];
      if (data && (currentEvents.length !== newEvents.length || JSON.stringify(currentEvents) !== JSON.stringify(newEvents))) {
        console.log('Planner file change detected on disk. Reloading...');
        await (window.loadPlanner || loadPlanner)();
        _debouncedRenderPlanner();
      }
    }

    if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.hasPlannerProposals === 'function' && await StorageAPI.hasPlannerProposals()) {
      const propData = await StorageAPI.readPlannerProposals();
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
document.addEventListener('keydown', (e) => {
  if (typeof activeTab === 'undefined' || activeTab !== 'planner') return;
  
  // Ignore if user is typing inside an input field
  const tag = (e.target.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
  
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

window.removePlannerCreatePreview = removePlannerCreatePreview;
window.syncPlannerModalCreationPreview = syncPlannerModalCreationPreview;
window.updateOrCreatePlannerCreationPreview = updateOrCreatePlannerCreationPreview;
window.renderPlannerEventsForDayHTML = renderPlannerEventsForDayHTML;
window.openPlanEventModal = openPlanEventModal;
window.openPlanEventModalById = openPlanEventModalById;
window._startPlannerEventResize = _startPlannerEventResize;
window.handlePlannerEmptyMouseDown = handlePlannerEmptyMouseDown;
window.handlePlannerDayColDragOver = handlePlannerDayColDragOver;
window.handlePlannerDayColDrop = handlePlannerDayColDrop;
window.handlePlannerEventDragStart = handlePlannerEventDragStart;
window.showPlannerEmptyContextMenu = showPlannerEmptyContextMenu;
window.showPlannerEventContextMenu = showPlannerEventContextMenu;
window.selectPlannerEvent = selectPlannerEvent;

// Proposals window exports
window.renderPlanner = renderPlanner;
window.setPlannerViewMode = setPlannerViewMode;
window.navigatePlannerWeek = navigatePlannerWeek;
window.togglePlannerRightSidebar = togglePlannerRightSidebar;
window.setPlannerPaneTab = setPlannerPaneTab;
window.getPreviousWorkingDay = getPreviousWorkingDay;
window.getNextWorkingDay = getNextWorkingDay;

// ═══ Upcoming Event Desktop Reminders ═══
const PlannerReminderEngine = {
  notifiedEventIds: new Set(),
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
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayStr = `${y}-${m}-${d}`;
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
        if (window.AppBridge?.notifications?.show) {
          const bodyText = `${evt.title || 'Event'} starts at ${evt.startTime} (${diffMins}m)`;
          window.AppBridge.notifications.show(typeof t === 'function' ? (t('planner.upcomingMeetingNotification') || 'Upcoming Event') : 'Upcoming Event', {
            body: bodyText
          });
        }
      }
    });
  }
};
window.PlannerReminderEngine = PlannerReminderEngine;

export function installPlannerModule(): void {
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  const defaults: Record<string, unknown> = {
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
    _initPlannerPaneResizeHandle,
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
    _plannerUpdateSuggestions,
    _plannerSelectSuggestion,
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
    _setPlannerModalFieldVisible,
    _plannerToggleOooAllDay,
    promptCancelOverlappingBlocs,
    removeWorkstreamFromPlannerEvent,
    assignPlannerEventToWorkstream,
    populatePlannerEventWorkstreamEditor,
    togglePlannerWorkstreamDropdown,
    sanitizePlannerInputText,
    openPlanEventModal,
    _calcDurationMins,
    _plannerSyncEndFromDuration,
    _plannerSyncDurationFromEnd,
    _plannerSyncDuration,
    togglePlannerModalFields,
    editPlannerEvent,
    syncPlannerEventTagsToLinkedNote,
    closePlannerSeriesModal,
    _initPlannerSeriesModalWidgets,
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
    _selectPlannerSegmentType,
    _isPlannerWorkday,
    _getNthWeekdayOfMonth,
    _getNthWorkdayOfMonth,
    formatPlannerRecurrenceRuleSummary,
    _togglePlannerWeekdayPill,
    _togglePlannerRecurrenceUnit,
    _togglePlannerMonthlyType,
    _updatePlannerSeriesRuleBadge,
    openPlannerRecurrenceOverlay,
    closePlannerRecurrenceOverlay,
    togglePlannerRecurrenceEnabled,
    updateRecurrenceButtonLabel,
    togglePlannerRecurrenceNoEnd,
    shouldEventOccurOnDate,
    precreateRecurringEventsForWeek,
    showScopePromptDialog,
    _saveContinueWorkFollowUp,
    openContinueWorkModal,
    _cwSyncEndFromDuration,
    _cwSyncDurationFromEnd,
    _cwSyncDuration,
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


