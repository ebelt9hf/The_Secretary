// The task pane beside the calendar.
import { EVENT, STOP, onAction } from '../../services/inlineActions';
import type { PlannerSideTodoItem } from '../../types/secretary';
import { openPlanEventModal } from './eventModal';
import { renderPlannerInspector } from './inspector';
import { getPlannerEventLinkedTodoIds } from './links';
import { renderPlanner } from './render';
import { _plannerBridge, plWin } from './shared';
import type { PlannerEventItem, PlannerTodoItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare let plannerRightSidebarCollapsed: boolean;
declare let plannerLeftSidebarCollapsed: boolean;
declare let plannerRightPaneWidth: number;
declare let plannerActivePaneTab: string;
declare let _plannerSideSearchQuery: string;
declare let _plannerSidePriorityFilter: string;
declare const todosManifest: PlannerTodoItem[];
declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string): string;
declare function escA(s: string): string;
declare function formatLocalDateValue(date: Date): string;
declare function isUserTask(todo: PlannerTodoItem): boolean;
declare function getTodoQuadrant(todo: PlannerTodoItem): string;
declare function getTodoDueDateInfo(todo: PlannerTodoItem): { label?: string; text?: string; urgent?: boolean; overdue?: boolean; urgencyClass?: string; dayLabel?: string; relative?: string; [key: string]: unknown } | null;
declare function getCleanTaskTitle(todo: PlannerTodoItem): string;
declare function cleanTaskTitleText(title: string): string;
declare function compareTodosByDueDate(a: PlannerTodoItem, b: PlannerTodoItem): number;
declare function isAskedByManagerChain(todo: PlannerTodoItem): boolean;
declare function getTodoPlannerAssociations(todoId: string): { workSessions: PlannerEventItem[]; meetings: PlannerEventItem[] };

export function togglePlannerLeftSidebar() {
  plannerLeftSidebarCollapsed = !plannerLeftSidebarCollapsed;
  try { localStorage.setItem('secretaryPlannerLeftCollapsed', plannerLeftSidebarCollapsed ? '1' : '0'); } catch (e) { }
  renderPlanner();
}

export function togglePlannerRightSidebar() {
  plannerRightSidebarCollapsed = !plannerRightSidebarCollapsed;
  try { localStorage.setItem('secretaryPlannerRightCollapsed', plannerRightSidebarCollapsed ? '1' : '0'); } catch (e) { }
  renderPlanner();
}
plWin().togglePlannerRightSidebar = togglePlannerRightSidebar;

export function setPlannerPaneTab(tab: string) {
  const allowed = new Set(['unassigned', 'notdone', 'details']);
  plannerActivePaneTab = allowed.has(tab) ? tab : 'unassigned';
  try { sessionStorage.setItem('secretaryPlannerActivePaneTab', plannerActivePaneTab); } catch (e) { }
  renderPlanner();
}
plWin().setPlannerPaneTab = setPlannerPaneTab;

export function _filterTodosBySideQueryAndPriority(todos: PlannerTodoItem[]): PlannerTodoItem[] {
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

export function openPlanSyncModalForTodo(todoId: string) {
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

export function _plannerTodoCardHTML(todo: PlannerTodoItem, { scheduledTodoIds = null, hideWhenScheduled = false, draggable = false }: { scheduledTodoIds?: Set<string> | null; hideWhenScheduled?: boolean; draggable?: boolean } = {}): string {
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
    ? `draggable="true"${onAction('dragstart', ['handlePlannerTodoDragStart', EVENT, todo.id, displayTitle])}`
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
      <button class="planner-todo-card-btn btn-plan-work"${onAction('click', STOP, ['quickScheduleTodo', todo.id, displayTitle])} title="${escA(t('todo.scheduleWorkSession'))}">+ ${escH(t('planner.workShort'))}</button>
      <button class="planner-todo-card-btn btn-plan-sync"${onAction('click', STOP, ['openPlanSyncModalForTodo', todo.id])} title="${escA(t('todo.scheduleSyncCall'))}">+ ${escH(t('team.syncButton'))}</button>
    `;

  return `
    <div class="planner-todo-card${isHighStar ? ' todo-high-priority' : ''}${hasWorkSession || hasMeeting ? ' todo-commitment-ring' : ''}${dueInfo ? ` ${dueInfo.urgencyClass || ''}` : ''}" ${dragAttrs}
      ${onAction('click', ['openTodoOverlay', todo.id])}
      ${onAction('contextmenu', ['showTodoCardContextMenu', EVENT, todo.id])}
      title="${escA(t('todo.clickToOpen'))}">
      <div class="planner-todo-card-title">${isHighStar ? '<span class="planner-star-icon" title="Priority"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span> ' : ''}${escH(displayTitle)}</div>
      ${isManagerTask ? `<div style="font-size:var(--font-size-micro); color:#92400e; font-weight:700; margin-top:2px;">${escH(t('todo.fromManager') || 'Manager Requested')}</div>` : ''}
      ${dueInfo ? `<div class="planner-todo-card-due ${escA(dueInfo.urgencyClass || '')}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg> ${escH(`${dueInfo.dayLabel} · ${dueInfo.relative}`)}</div>` : ''}
      <div class="planner-todo-card-footer" style="margin-top:4px;">
        <span class="planner-todo-card-badge ${badgeCls}" style="font-weight:700;">${qIcon ? `<span class="planner-side-pill-icon">${qIcon}</span> ` : ''}${escH(qLabel)}</span>
        <div style="display:flex; gap:3px;">${actionHtml}</div>
      </div>
    </div>
  `;
}

export function getPlannerNotDoneTodos(): PlannerTodoItem[] {
  const todos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : [];
  const checkUser = (typeof isUserTask === 'function') ? isUserTask : (() => true);
  const base = todos.filter(t => t && t.priority !== 'Done' && checkUser(t));
  return _filterTodosBySideQueryAndPriority(base);
}

export function getPlannerActiveScheduledTodoIds(): Set<string> {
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

export function getPlannerUnassignedTodos(): PlannerTodoItem[] {
  const scheduledTodoIds = getPlannerActiveScheduledTodoIds();
  const todos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : [];
  const checkUser = (typeof isUserTask === 'function') ? isUserTask : (() => true);
  const base = todos.filter(t => t && t.priority !== 'Done' && checkUser(t) && !scheduledTodoIds.has(t.id));
  return _filterTodosBySideQueryAndPriority(base);
}

export function _plannerOnSideSearchInput(val: string) {
  _plannerSideSearchQuery = String(val || '').trim();
  renderPlannerSidePaneContent();
}
plWin()._plannerOnSideSearchInput = _plannerOnSideSearchInput;

export function _plannerSetSidePriority(prio: string) {
  _plannerSidePriorityFilter = prio;
  renderPlanner();
}
plWin()._plannerSetSidePriority = _plannerSetSidePriority;

export function _plannerText(key: string, fallback: string): string {
  const v = typeof t === 'function' ? t(key) : key;
  return (!v || v === key) ? fallback : v;
}

export function _plannerTabLabel(base: string, count: number): string {
  return `${base} (${count})`;
}

export function _plannerSetRightPaneWidth(width: number | string) {
  plannerRightPaneWidth = Math.round(Number(width) || 320);
}

if (typeof window !== 'undefined') {
  plWin()._plannerSetRightPaneWidth = _plannerSetRightPaneWidth;
}

export function renderPlannerSidePaneContent() {
  renderUnscheduledTodos();
  renderNotDoneTodos();

  const unassignedLabel = _plannerTabLabel(_plannerText('planner.plannedTasksTab', 'Planned Tasks'), getPlannerUnassignedTodos().length);
  const notDoneLabel = _plannerTabLabel(_plannerText('planner.tasksTab', 'Tasks'), getPlannerNotDoneTodos().length);
  if (typeof window !== 'undefined' && _plannerBridge && typeof _plannerBridge.setTabLabels === 'function') {
    _plannerBridge.setTabLabels(unassignedLabel, notDoneLabel);
  }

  renderPlannerInspector();
}

export function _buildPlannerSideTodoItem(todo: PlannerTodoItem, scheduledTodoIds: Set<string> | null = null): PlannerSideTodoItem {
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
    dueDate: dueInfo ? dueInfo.dayLabel : undefined,
    dueRelative: dueInfo ? dueInfo.relative : undefined,
    dueUrgencyClass: dueInfo ? dueInfo.urgencyClass : undefined
  };
}

// ── Left Sidebar: Unscheduled Todos ──
export function renderUnscheduledTodos(container: HTMLElement | null = null) {
  const bridge = typeof window !== 'undefined' ? _plannerBridge : null;
  if ((!container || container.id === 'planner-pane-tab-unassigned') && bridge && typeof bridge.syncUnassignedTodos === 'function') {
    const uncompletedTodos = getPlannerUnassignedTodos();
    const sortedTodos = typeof compareTodosByDueDate === 'function' ? [...uncompletedTodos].sort(compareTodosByDueDate) : [...uncompletedTodos];
    bridge.syncUnassignedTodos(sortedTodos.map(todo => _buildPlannerSideTodoItem(todo)));
  }
}

export function renderNotDoneTodos(container: HTMLElement | null = null) {
  const bridge = typeof window !== 'undefined' ? _plannerBridge : null;
  if ((!container || container.id === 'planner-pane-tab-notdone') && bridge && typeof bridge.syncNotDoneTodos === 'function') {
    const allNotDone = getPlannerNotDoneTodos();
    const scheduledTodoIds = getPlannerActiveScheduledTodoIds();
    const sortedTodos = typeof compareTodosByDueDate === 'function' ? [...allNotDone].sort(compareTodosByDueDate) : [...allNotDone];
    bridge.syncNotDoneTodos(sortedTodos.map(todo => _buildPlannerSideTodoItem(todo, scheduledTodoIds)));
  }
}

// Quick schedule action from the sidebar list
export function quickScheduleTodo(todoId: string, todoTitle: string) {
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
