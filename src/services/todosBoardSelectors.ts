import type { RetroTodoEntry } from '../types/secretary';

export type TodoQuadrantKey = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type GanttTimeScale = '4w' | '8w' | '12w' | 'fit';
export type GanttTaskScope = 'delegated' | 'all';

export interface TodoSelectorEntry extends RetroTodoEntry {
  status?: string;
  workflow_state?: string;
  originalPriority?: string;
  eisenhowerQuadrant?: string;
  eisenhowerX?: number;
  eisenhowerY?: number;
  isHighPriority?: boolean;
  isDelegated?: boolean;
  delegatedTo?: string;
  delegated_to?: string;
  delegatedToColleagueId?: string;
  delegatedDate?: string;
  startDate?: string;
  created?: string;
  modified?: string;
  dueDate?: string;
  workstream?: string;
  major_topic_tags?: string[];
  depends_on?: string[];
  askedBy?: string;
  askedById?: string;
  ownerId?: string;
  noteId?: string;
  context?: string;
  assignmentStatus?: string;
  checklist?: Array<{ text?: string; done?: boolean }>;
  recurrence?: { enabled?: boolean; freq?: string };
  updates?: Array<{ date?: string; type?: string; text?: string }>;
}

export interface ScatterItem {
  todo: TodoSelectorEntry;
  x: number;
  y: number;
  rank: number;
}

export interface ScatterRadialPosition {
  item: ScatterItem;
  angle: number;
  offsetX: number;
  offsetY: number;
}

export interface ScatterCluster {
  id: string;
  cx: number;
  cy: number;
  items: ScatterItem[];
  fanoutRadius: number;
  radialPositions: ScatterRadialPosition[];
}

export interface DependencyVectorDescriptor {
  fromId: string;
  toId: string;
  pathD: string;
  isCritical: boolean;
}

export interface GanttWeekColumn {
  index: number;
  weekNum: number;
  dateLabel: string;
  dateRangeStr: string;
  startTs: number;
  endTs: number;
  startDateStr: string;
  endDateStr: string;
  isCurrent: boolean;
  isCurrentWeek: boolean;
  key: string;
}

export interface GanttTimeBounds {
  minTime: number;
  maxTime: number;
  startMs: number;
  endMs: number;
  numWeeks: number;
  totalDuration: number;
  todayTs: number;
  todayStr: string;
  todayPct: number;
  getPercent: (time: number) => number;
  getTimeFromPercent: (pct: number) => number;
  weeks: GanttWeekColumn[];
}

export interface GanttMilestoneFlag {
  updateIndex: number;
  date: string;
  type: string;
  text: string;
  leftPct: number;
}

export interface GanttTaskRowGeometry {
  todo: TodoSelectorEntry;
  quadrant: TodoQuadrantKey;
  delegatedDate: string;
  dueDate: string;
  isBounded: boolean;
  isOverdue: boolean;
  daysDelegated: number;
  durationDays: number;
  barLeftPct: number;
  barWidthPct: number;
  inlineStatusLeftPct: number;
  latestUpdateText: string;
  milestoneFlags: GanttMilestoneFlag[];
}

export interface GanttWorkstreamGroup {
  workstream: string;
  rows: GanttTaskRowGeometry[];
}

export interface GanttSummaryMetrics {
  totalCount: number;
  overdueCount: number;
  inProgressCount: number;
  awaitingFeedbackCount: number;
}

const DEFAULT_QUADRANT_COORDS: Record<TodoQuadrantKey, { x: number; y: number }> = {
  Q1: { x: 25, y: 25 },
  Q2: { x: 75, y: 25 },
  Q3: { x: 25, y: 75 },
  Q4: { x: 75, y: 75 },
};

const MIN_SCATTER_PCT = 6;
const MAX_SCATTER_PCT = 94;
const DAY_MS = 86400000;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getTodoWorkstream(todo: TodoSelectorEntry | null | undefined): string {
  if (!todo) return '';
  const raw =
    todo.workstream ||
    (Array.isArray(todo.major_topic_tags) && todo.major_topic_tags[0]) ||
    '';
  return String(raw).trim();
}

export function matchesTodoWorkstream(
  todo: TodoSelectorEntry | null | undefined,
  wsFilter: string | null | undefined,
): boolean {
  if (!wsFilter) return true;
  const ws = getTodoWorkstream(todo);
  if (wsFilter === 'Other' || wsFilter === 'Autre') {
    return !ws || ['other', 'autre'].includes(ws.toLowerCase());
  }
  return ws.toLowerCase() === wsFilter.toLowerCase();
}

export function isTodoDelegatedEntry(
  todo: TodoSelectorEntry | null | undefined,
  isUserTaskFn?: (t: TodoSelectorEntry) => boolean,
  isUserCollaboratorFn?: (ownerId: string) => boolean,
): boolean {
  if (!todo) return false;
  if (todo.isDelegated || todo.delegatedTo || todo.delegated_to || todo.delegatedToColleagueId) {
    return true;
  }
  if (isUserTaskFn && isUserTaskFn(todo)) return false;
  const ownerId = todo.ownerId || todo.owner;
  if (ownerId && isUserCollaboratorFn && !isUserCollaboratorFn(ownerId)) {
    return true;
  }
  return false;
}

export function resolveTodoQuadrant(
  todo: TodoSelectorEntry | null | undefined,
  isAskedByManagerFn?: (t: TodoSelectorEntry) => boolean,
): TodoQuadrantKey {
  if (!todo) return 'Q2';
  if (
    todo.eisenhowerQuadrant === 'Q1' ||
    todo.eisenhowerQuadrant === 'Q2' ||
    todo.eisenhowerQuadrant === 'Q3' ||
    todo.eisenhowerQuadrant === 'Q4'
  ) {
    return todo.eisenhowerQuadrant;
  }
  if (isAskedByManagerFn && isAskedByManagerFn(todo)) return 'Q2';
  const prio =
    todo.priority === 'Done' &&
    todo.originalPriority &&
    todo.originalPriority !== 'Done' &&
    todo.originalPriority !== 'WIP'
      ? todo.originalPriority
      : todo.priority;
  if (prio === 'High') return 'Q1';
  if (prio === 'Medium') return 'Q2';
  if (prio === 'Low') return 'Q3';
  return 'Q2';
}

export function getDefaultCoordsForQuadrant(
  quadrant: TodoQuadrantKey,
  todoId = '',
): { x: number; y: number } {
  const meta = DEFAULT_QUADRANT_COORDS[quadrant] || DEFAULT_QUADRANT_COORDS.Q2;
  let x = meta.x;
  let y = meta.y;
  if (todoId) {
    let hash = 0;
    for (let i = 0; i < todoId.length; i++) {
      hash = (hash << 5) - hash + todoId.charCodeAt(i);
      hash |= 0;
    }
    const dx = ((Math.abs(hash) % 17) - 8) * 1.2;
    const dy = ((Math.abs(hash >> 3) % 17) - 8) * 1.2;
    x = Math.max(MIN_SCATTER_PCT + 8, Math.min(MAX_SCATTER_PCT - 8, x + dx));
    y = Math.max(MIN_SCATTER_PCT + 8, Math.min(MAX_SCATTER_PCT - 8, y + dy));
  }
  return { x, y };
}

export function getTodoScatterCoords(
  todo: TodoSelectorEntry,
  index: number,
  isAskedByManagerFn?: (t: TodoSelectorEntry) => boolean,
): { x: number; y: number } {
  if (typeof todo.eisenhowerX === 'number' && typeof todo.eisenhowerY === 'number') {
    return { x: todo.eisenhowerX, y: todo.eisenhowerY };
  }
  const quad = resolveTodoQuadrant(todo, isAskedByManagerFn);
  const def = getDefaultCoordsForQuadrant(quad, todo.id || String(index));
  return {
    x: typeof todo.eisenhowerX === 'number' ? todo.eisenhowerX : def.x,
    y: typeof todo.eisenhowerY === 'number' ? todo.eisenhowerY : def.y,
  };
}

export interface FilterActiveTodosOptions {
  showDelegated?: boolean;
  workstreamFilter?: string | null;
  searchQuery?: string;
  isUserTaskFn?: (t: TodoSelectorEntry) => boolean;
  isUserCollaboratorFn?: (ownerId: string) => boolean;
  filterListFn?: (items: TodoSelectorEntry[]) => TodoSelectorEntry[];
}

export function matchesTodoSearchQuery(todo: TodoSelectorEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if ((todo.title || '').toLowerCase().includes(q)) return true;
  if ((todo.owner || '').toLowerCase().includes(q)) return true;
  if ((todo.context || '').toLowerCase().includes(q)) return true;
  if (Array.isArray(todo.checklist)) {
    return todo.checklist.some((c) => String(c?.text || '').toLowerCase().includes(q));
  }
  return false;
}

export function filterActiveTodos(
  manifest: readonly TodoSelectorEntry[],
  options: FilterActiveTodosOptions = {},
): TodoSelectorEntry[] {
  const {
    showDelegated = true,
    workstreamFilter = null,
    searchQuery = '',
    isUserTaskFn,
    isUserCollaboratorFn,
    filterListFn,
  } = options;

  let items = (manifest || []).filter(
    (item) => item && item.priority !== 'Done' && (!isUserTaskFn || isUserTaskFn(item)),
  );

  if (!showDelegated) {
    items = items.filter((item) => !isTodoDelegatedEntry(item, isUserTaskFn, isUserCollaboratorFn));
  }

  if (workstreamFilter) {
    items = items.filter((item) => matchesTodoWorkstream(item, workstreamFilter));
  }

  if (searchQuery.trim()) {
    items = filterListFn
      ? filterListFn(items)
      : items.filter((item) => matchesTodoSearchQuery(item, searchQuery));
  }

  return items.slice().sort((a, b) => {
    const ya = typeof a.eisenhowerY === 'number' ? a.eisenhowerY : 50;
    const yb = typeof b.eisenhowerY === 'number' ? b.eisenhowerY : 50;
    if (ya !== yb) return ya - yb;
    const xa = typeof a.eisenhowerX === 'number' ? a.eisenhowerX : 50;
    const xb = typeof b.eisenhowerX === 'number' ? b.eisenhowerX : 50;
    return xa - xb;
  });
}

export function groupTodosByQuadrant(
  todos: readonly TodoSelectorEntry[],
  isAskedByManagerFn?: (t: TodoSelectorEntry) => boolean,
): Record<TodoQuadrantKey, TodoSelectorEntry[]> {
  const grouped: Record<TodoQuadrantKey, TodoSelectorEntry[]> = {
    Q1: [],
    Q2: [],
    Q3: [],
    Q4: [],
  };
  for (const todo of todos) {
    if (!todo) continue;
    grouped[resolveTodoQuadrant(todo, isAskedByManagerFn)].push(todo);
  }
  return grouped;
}

export function groupTodosByPriorityLane(
  todos: readonly TodoSelectorEntry[],
): Record<'High' | 'Medium' | 'Low' | 'WIP' | 'Done', TodoSelectorEntry[]> {
  const lanes: Record<'High' | 'Medium' | 'Low' | 'WIP' | 'Done', TodoSelectorEntry[]> = {
    High: [],
    Medium: [],
    Low: [],
    WIP: [],
    Done: [],
  };
  for (const todo of todos) {
    if (!todo) continue;
    if (todo.priority === 'Done') lanes.Done.push(todo);
    else if (todo.status === 'WIP' || todo.priority === 'WIP') lanes.WIP.push(todo);
    else if (todo.priority === 'High') lanes.High.push(todo);
    else if (todo.priority === 'Low') lanes.Low.push(todo);
    else lanes.Medium.push(todo);
  }
  return lanes;
}

export function clusterScatterItems(
  scatterItems: Array<{ todo: TodoSelectorEntry; x: number; y: number }>,
  threshold = 4.2,
): ScatterCluster[] {
  const rawClusters: Array<{ id: string; cx: number; cy: number; items: ScatterItem[] }> = [];

  scatterItems.forEach((entry, index) => {
    const item: ScatterItem = { todo: entry.todo, x: entry.x, y: entry.y, rank: index + 1 };
    let added = false;
    for (const cluster of rawClusters) {
      const dx = cluster.cx - item.x;
      const dy = cluster.cy - item.y;
      if (Math.sqrt(dx * dx + dy * dy) <= threshold) {
        cluster.items.push(item);
        let sumX = 0;
        let sumY = 0;
        cluster.items.forEach((it) => {
          sumX += it.x;
          sumY += it.y;
        });
        cluster.cx = sumX / cluster.items.length;
        cluster.cy = sumY / cluster.items.length;
        added = true;
        break;
      }
    }
    if (!added) {
      rawClusters.push({
        id: `c${index}-${Math.floor(item.x)}-${Math.floor(item.y)}`,
        cx: item.x,
        cy: item.y,
        items: [item],
      });
    }
  });

  return rawClusters.map((cluster) => {
    const count = cluster.items.length;
    if (count <= 1) {
      return {
        ...cluster,
        fanoutRadius: 0,
        radialPositions: [],
      };
    }

    const DOT_HALF = 50;
    const minFromChord = count < 2 ? 70 : Math.ceil(DOT_HALF / Math.sin(Math.PI / count));
    const fanoutRadius = Math.max(80, minFromChord);

    const isNearRight = cluster.cx > 82;
    const isNearLeft = cluster.cx < 18;
    const isNearBottom = cluster.cy > 82;
    const isNearTop = cluster.cy < 18;

    let angleOffset = count === 2 ? -Math.PI / 4 : -Math.PI / 2;
    if (isNearRight) angleOffset = Math.PI;
    else if (isNearLeft) angleOffset = 0;
    else if (isNearBottom) angleOffset = count === 2 ? -Math.PI / 4 : -Math.PI / 2;
    else if (isNearTop) angleOffset = count === 2 ? (3 * Math.PI) / 4 : Math.PI / 2;

    const radialPositions = cluster.items.map((item, k) => {
      const angle = (k / count) * 2 * Math.PI + angleOffset;
      return {
        item,
        angle,
        offsetX: Math.cos(angle) * fanoutRadius,
        offsetY: Math.sin(angle) * fanoutRadius,
      };
    });

    return {
      ...cluster,
      fanoutRadius,
      radialPositions,
    };
  });
}

export function computeDependencyVectors(
  todos: readonly TodoSelectorEntry[],
  coordsMap: ReadonlyMap<string, { x: number; y: number }>,
  criticalPathSet: ReadonlySet<string>,
): DependencyVectorDescriptor[] {
  const vectors: DependencyVectorDescriptor[] = [];
  for (const depTodo of todos) {
    if (!depTodo || !Array.isArray(depTodo.depends_on)) continue;
    const toId = String(depTodo.id);
    const toCoord = coordsMap.get(toId);
    if (!toCoord) continue;

    for (const prereqRaw of depTodo.depends_on) {
      const fromId = String(prereqRaw);
      const fromCoord = coordsMap.get(fromId);
      if (!fromCoord) continue;
      const isCritical = criticalPathSet.has(fromId) && criticalPathSet.has(toId);
      const dx = toCoord.x - fromCoord.x;
      const dy = toCoord.y - fromCoord.y;
      const cx1 = (fromCoord.x + dx * 0.25).toFixed(2);
      const cy1 = (fromCoord.y + dy * 0.1).toFixed(2);
      const cx2 = (fromCoord.x + dx * 0.75).toFixed(2);
      const cy2 = (fromCoord.y + dy * 0.9).toFixed(2);
      const pathD = `M ${fromCoord.x.toFixed(2)}% ${fromCoord.y.toFixed(2)}% C ${cx1}% ${cy1}%, ${cx2}% ${cy2}%, ${toCoord.x.toFixed(2)}% ${toCoord.y.toFixed(2)}%`;

      vectors.push({ fromId, toId, pathD, isCritical });
    }
  }
  return vectors;
}

export function filterGanttTasks(
  manifest: readonly TodoSelectorEntry[],
  options: {
    scope?: GanttTaskScope;
    workstreamFilter?: string | null;
    searchQuery?: string;
    isUserTaskFn?: (t: TodoSelectorEntry) => boolean;
    isUserCollaboratorFn?: (ownerId: string) => boolean;
    filterListFn?: (items: TodoSelectorEntry[]) => TodoSelectorEntry[];
  } = {},
): TodoSelectorEntry[] {
  const {
    scope = 'delegated',
    workstreamFilter = null,
    searchQuery = '',
    isUserTaskFn,
    isUserCollaboratorFn,
    filterListFn,
  } = options;

  let list = (manifest || []).filter((t) => t && t.priority !== 'Done');
  if (scope === 'delegated') {
    list = list.filter((t) => isTodoDelegatedEntry(t, isUserTaskFn, isUserCollaboratorFn));
  } else {
    list = list.filter(
      (t) =>
        isTodoDelegatedEntry(t, isUserTaskFn, isUserCollaboratorFn) ||
        Boolean(t.dueDate || t.delegatedDate || t.startDate) ||
        (Array.isArray(t.updates) && t.updates.length > 0),
    );
  }

  if (workstreamFilter) {
    list = list.filter((t) => matchesTodoWorkstream(t, workstreamFilter));
  }

  if (searchQuery.trim()) {
    list = filterListFn
      ? filterListFn(list)
      : list.filter((t) => matchesTodoSearchQuery(t, searchQuery));
  }

  return list;
}

/** The user's calendar day. toISOString() would give the day in UTC. */
function toLocalDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function calculateGanttTimeBounds(
  todos: readonly TodoSelectorEntry[],
  scale: GanttTimeScale = '8w',
  baseNow: Date = new Date(),
): GanttTimeBounds {
  const now = new Date(baseNow);
  const todayStr = toLocalDateStr(now);
  const todayTs = now.getTime();

  const currentMon = new Date(now);
  const curDayOffset = (currentMon.getDay() + 6) % 7;
  currentMon.setDate(currentMon.getDate() - curDayOffset);
  currentMon.setHours(0, 0, 0, 0);
  const currentMonTs = currentMon.getTime();

  let minWeeksBefore = 1;
  let maxWeeksAfter = 2;
  if (scale === '8w') {
    minWeeksBefore = 2;
    maxWeeksAfter = 5;
  } else if (scale === '12w') {
    minWeeksBefore = 2;
    maxWeeksAfter = 9;
  }

  let minCalendarTs = currentMonTs - minWeeksBefore * 7 * DAY_MS;
  let maxCalendarTs = currentMonTs + maxWeeksAfter * 7 * DAY_MS;

  (todos || []).forEach((t) => {
    const dDate = t.delegatedDate
      ? new Date(t.delegatedDate).getTime()
      : t.created
        ? new Date(t.created).getTime()
        : todayTs;
    if (!Number.isNaN(dDate) && dDate < minCalendarTs) minCalendarTs = dDate;
    if (t.dueDate) {
      const due = new Date(t.dueDate).getTime();
      if (!Number.isNaN(due) && due > maxCalendarTs) maxCalendarTs = due;
    }
    if (Array.isArray(t.updates)) {
      t.updates.forEach((u) => {
        if (u && u.date) {
          const uDate = new Date(u.date).getTime();
          if (!Number.isNaN(uDate)) {
            if (uDate < minCalendarTs) minCalendarTs = uDate;
            if (uDate > maxCalendarTs) maxCalendarTs = uDate;
          }
        }
      });
    }
  });

  const minDateObj = new Date(minCalendarTs);
  const minDayOffset = (minDateObj.getDay() + 6) % 7;
  minDateObj.setDate(minDateObj.getDate() - minDayOffset);
  minDateObj.setHours(0, 0, 0, 0);
  const minTime = minDateObj.getTime();

  const maxDateObj = new Date(maxCalendarTs);
  const maxDayOffset = 7 - ((maxDateObj.getDay() + 6) % 7) - 1;
  maxDateObj.setDate(maxDateObj.getDate() + maxDayOffset);
  maxDateObj.setHours(23, 59, 59, 999);
  let maxTime = maxDateObj.getTime();

  const minSpanWeeks = scale === '8w' ? 8 : scale === '12w' ? 12 : 4;
  if (maxTime - minTime < minSpanWeeks * 7 * DAY_MS) {
    maxTime = minTime + minSpanWeeks * 7 * DAY_MS - 1;
  }

  const numWeeks = Math.max(1, Math.round((maxTime - minTime) / (7 * DAY_MS)));
  const totalDuration = Math.max(1, maxTime - minTime);

  const getPercent = (time: number): number =>
    Math.max(0, Math.min(100, ((time - minTime) / totalDuration) * 100));
  const getTimeFromPercent = (pct: number): number =>
    minTime + (Math.max(0, Math.min(100, pct)) / 100) * totalDuration;

  const weeks: GanttWeekColumn[] = [];
  for (let i = 0; i < numWeeks; i++) {
    // By calendar day: a week in which the clocks change is an hour shorter or longer
    const wStart = new Date(minTime);
    wStart.setDate(wStart.getDate() + i * 7);
    const wEnd = new Date(wStart);
    wEnd.setDate(wEnd.getDate() + 6);

    const thu = new Date(wStart);
    thu.setDate(wStart.getDate() + 3);
    const firstThursday = new Date(thu.getFullYear(), 0, 4);
    const weekNum = Math.ceil(
      ((thu.getTime() - firstThursday.getTime()) / DAY_MS + (firstThursday.getDay() || 7) + 1) / 7,
    );

    const startMonth = MONTH_NAMES[wStart.getMonth()];
    const endMonth = MONTH_NAMES[wEnd.getMonth()];
    const startDay = wStart.getDate();
    const endDay = wEnd.getDate();
    const dateRangeStr =
      startMonth === endMonth
        ? `${startDay}–${endDay} ${startMonth}`
        : `${startDay} ${startMonth}–${endDay} ${endMonth}`;

    const isCurrent = todayTs >= wStart.getTime() && todayTs <= wEnd.getTime() + DAY_MS - 1;
    weeks.push({
      index: i,
      weekNum,
      dateLabel: dateRangeStr,
      dateRangeStr,
      startTs: wStart.getTime(),
      endTs: wEnd.getTime() + DAY_MS - 1,
      startDateStr: toLocalDateStr(wStart),
      endDateStr: toLocalDateStr(wEnd),
      isCurrent,
      isCurrentWeek: isCurrent,
      key: `W${weekNum}`,
    });
  }

  return {
    minTime,
    maxTime,
    startMs: minTime,
    endMs: maxTime,
    numWeeks,
    totalDuration,
    todayTs,
    todayStr,
    todayPct: getPercent(todayTs),
    getPercent,
    getTimeFromPercent,
    weeks,
  };
}

export function computeGanttMetricsAndGroups(
  todos: readonly TodoSelectorEntry[],
  bounds: GanttTimeBounds,
  fallbackWorkstream = 'General',
  isAskedByManagerFn?: (t: TodoSelectorEntry) => boolean,
): { metrics: GanttSummaryMetrics; groups: GanttWorkstreamGroup[] } {
  let overdueCount = 0;
  let inProgressCount = 0;
  let awaitingFeedbackCount = 0;

  const wsMap = new Map<string, GanttTaskRowGeometry[]>();

  for (const todo of todos) {
    if (!todo) continue;
    const dDelegated = todo.delegatedDate || todo.created || bounds.todayStr;
    const dDue = todo.dueDate || '';
    const startTs = new Date(dDelegated).getTime();
    const startPct = !Number.isNaN(startTs) ? bounds.getPercent(startTs) : bounds.todayPct;

    let endPct = bounds.todayPct;
    let isBounded = false;
    let isOverdue = false;
    let durationDays = 0;

    if (dDue) {
      const dueTs = new Date(dDue).getTime();
      if (!Number.isNaN(dueTs)) {
        endPct = bounds.getPercent(dueTs);
        isBounded = true;
        durationDays = Math.ceil((dueTs - startTs) / DAY_MS);
        if (dueTs < bounds.todayTs) {
          isOverdue = true;
          overdueCount++;
        } else {
          inProgressCount++;
        }
      } else {
        inProgressCount++;
      }
    } else {
      inProgressCount++;
    }

    if (Array.isArray(todo.updates) && todo.updates.some((u) => u && u.type === 'awaiting_feedback')) {
      awaitingFeedbackCount++;
    }

    const barLeftPct = Math.min(startPct, endPct);
    const barWidthPct = isBounded
      ? Math.max(2.5, Math.abs(endPct - startPct))
      : Math.max(4, Math.abs(bounds.todayPct - startPct));

    const daysDelegated = !Number.isNaN(startTs)
      ? Math.max(0, Math.floor((bounds.todayTs - startTs) / DAY_MS))
      : 0;

    const milestoneFlags: GanttMilestoneFlag[] = [];
    if (Array.isArray(todo.updates)) {
      todo.updates.forEach((u, updateIndex) => {
        if (!u || !u.date) return;
        const uTs = new Date(u.date).getTime();
        if (Number.isNaN(uTs)) return;
        milestoneFlags.push({
          updateIndex,
          date: u.date,
          type: u.type || 'general_update',
          text: u.text || '',
          leftPct: bounds.getPercent(uTs),
        });
      });
    }

    let latestUpdateText = '';
    if (Array.isArray(todo.updates) && todo.updates.length > 0) {
      const lastU = todo.updates[todo.updates.length - 1];
      latestUpdateText = `${lastU.date ? `${lastU.date}: ` : ''}${lastU.text || ''}`;
    }

    const wsName = getTodoWorkstream(todo) || fallbackWorkstream;
    if (!wsMap.has(wsName)) wsMap.set(wsName, []);
    wsMap.get(wsName)!.push({
      todo,
      quadrant: resolveTodoQuadrant(todo, isAskedByManagerFn),
      delegatedDate: dDelegated,
      dueDate: dDue,
      isBounded,
      isOverdue,
      daysDelegated,
      durationDays,
      barLeftPct,
      barWidthPct,
      inlineStatusLeftPct: Math.min(92, Math.max(barLeftPct + barWidthPct + 1, 10)),
      latestUpdateText,
      milestoneFlags,
    });
  }

  const groups: GanttWorkstreamGroup[] = [];
  for (const [workstream, rows] of wsMap.entries()) {
    groups.push({ workstream, rows });
  }

  return {
    metrics: {
      totalCount: todos.length,
      overdueCount,
      inProgressCount,
      awaitingFeedbackCount,
    },
    groups,
  };
}
