/* ── Secretary: Eisenhower Matrix & Todos Board ── */
import { withOpenNote } from '../services/noteWindows';
import { ignoreCurrentTap } from '../services/touch';
import { EVENT, STOP, onAction } from '../services/inlineActions';
import { closeDialogWindow, focusDialogWindow, hasDialogWindow } from '../services/dialogWindows';
import { shortMonthName } from '../services/dateNames';
import type React from 'react';
import {
  getAllClusterGroupElements,
  getClusterGroupElement,
  getDelegatedGanttSection,
  getEisenhowerRefs,
  getScatterDotElement,
  setWorkspaceBoardModeWithFlush,
  syncTodosBoardWithFlush,
} from '../store/workspaceBoardStore';
import {
  closeTodoContextMenuStore,
  closeTodoQuadrantOverlayStore,
  closeTodoQuickUpdateStore,
  getMatrixPickerCanvas,
  getQuickUpdateRefs,
  getTodoEditorRefs,
  openTodoContextMenuStore,
  openTodoQuadrantOverlayWithFlush,
  openTodoQuickUpdateWithFlush,
  type TodoEditorChecklistItem,
  type TodoEditorDependsChip,
  type TodoEditorDependsOption,
  type TodoEditorMergeCandidate,
  type TodoEditorNoteChip,
  type TodoEditorNoteOption,
  type TodoEditorState,
  type TodoEditorStatus,
  type TodoEditorUpdate,
  type TodoMatrixPickerState,
} from '../store/todosOverlaysStore';
import {
  getMainEditorElement,
  getNoteEditOverlayElement,
  isNoteEditOverlayOpen,
} from '../store/noteEditorHostStore';
import { isPlannerDynamicModalOpen } from '../store/plannerDialogsStore';
import { newTodoDraftRepository } from '../store/ui/newTodoDraftRepository';
import { overlaysRepository } from '../store/ui/overlaysRepository';
import type {
  TodoCardCallbacks,
  TodoCardData,
  TodoContextMenuItem,
  TodoGanttRowViewData,
  TodoQuadrantId,
  TodoScatterClusterData,
  TodoScatterDotData,
  TodosBoardCallbacks,
  TodosBoardViewState,
} from '../types/secretary';
import { iconHtml } from '../services/iconHtml';
import { changePlannerEvent } from '../store/domain/plannerDataStore';
import type { Draft } from '../types/draft';
import { addTodos, changeTodo, setTodos } from '../store/domain/todosStore';
import { changeNote } from '../store/domain/notesStore';

// ─── File-Local Types & Legacy Global Declarations ──────────────────────────

interface TodoRecurrenceConfig {
  enabled?: boolean;
  freq?: string;
  interval?: number | string;
}

interface BoardTodoUpdate extends TodoEditorUpdate {
  id?: string;
  created?: string;
}

interface BoardTodoRecord {
  readonly id: string;
  readonly title?: string;
  readonly priority?: string;
  readonly originalPriority?: string;
  readonly status?: string;
  readonly workflow_state?: string;
  readonly eisenhowerQuadrant?: string;
  readonly eisenhowerX?: number;
  readonly eisenhowerY?: number;
  readonly isHighPriority?: boolean;
  readonly isDelegated?: boolean;
  readonly delegatedTo?: string;
  readonly delegated_to?: string;
  readonly delegatedToColleagueId?: string;
  readonly delegatedDate?: string;
  readonly startDate?: string;
  readonly dueDate?: string;
  readonly created?: string;
  readonly created_at?: string;
  readonly createdAt?: string;
  readonly modified?: string;
  readonly completedAt?: string;
  readonly updated_at?: string;
  readonly ownerId?: string;
  readonly owner?: string;
  readonly askedBy?: string;
  readonly askedById?: string;
  readonly assignmentStatus?: string;
  readonly assignmentConfirmed?: boolean;
  readonly collaborators?: readonly string[];
  readonly noteId?: string;
  readonly notePath?: string;
  readonly noteTodoMarkerId?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly workstream?: string;
  readonly major_topic_tags?: readonly string[];
  readonly tags?: readonly string[];
  readonly context?: string;
  readonly pendingComm?: boolean;
  readonly depends_on?: readonly string[];
  readonly checklist?: readonly TodoEditorChecklistItem[];
  readonly checklists?: ReadonlyArray<{ readonly items?: readonly TodoEditorChecklistItem[] }>;
  readonly subtasks?: readonly TodoEditorChecklistItem[];
  readonly updates?: readonly BoardTodoUpdate[];
  readonly recurrence?: TodoRecurrenceConfig | null;
  readonly [key: string]: unknown;
}

interface NewTodoDialogOptions {
  priority?: string;
  ownerId?: string;
  owner?: string;
  askedById?: string;
  askedBy?: string;
  focusTitle?: boolean;
  eisenhowerQuadrant?: string | null;
  eisenhowerX?: number | null;
  eisenhowerY?: number | null;
  title?: string;
  context?: string;
  dueDate?: string;
  delegatedDate?: string;
  workstream?: string;
  onCreated?: ((todo: BoardTodoRecord) => void) | null;
}

interface TodoFilterCriteria {
  query?: string;
  assignee?: string;
  priority?: string;
  status?: string;
  workstream?: string;
}

interface EisenhowerCanvasElement extends HTMLDivElement {
  _onPointerDown?: (e: PointerEvent) => void;
}

interface BoardNoteRecord {
  readonly id?: string;
  readonly path: string;
  readonly title?: string;
  readonly date?: string;
  readonly modified?: string;
  readonly originalHTML?: string;
  readonly mainHTML?: string;
  readonly major_topic_tags?: readonly string[];
  readonly [key: string]: unknown;
}

interface BoardColleagueRecord {
  id: string;
  label?: string;
  name?: string;
  [key: string]: unknown;
}

interface BoardPlannerEvent {
  readonly id?: string;
  readonly title?: string;
  readonly date?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly type?: string;
  readonly todoId?: string;
  readonly linkedTodoIds?: readonly string[];
  readonly [key: string]: unknown;
}

interface TodoDueDateInfo {
  date: string;
  dayLabel: string;
  relative: string;
  urgencyClass?: string;
  isOverdue?: boolean;
  [key: string]: unknown;
}

interface TodoEditorStoreBridge {
  get: () => TodoEditorState;
  update: (patch: Partial<TodoEditorState>) => void;
  getMatrixPicker: () => TodoMatrixPickerState;
  updateMatrixPicker: (patch: Partial<TodoMatrixPickerState>) => void;
}

interface GanttWeekItem {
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

interface GanttBounds {
  minTime: number;
  maxTime: number;
  startMs: number;
  endMs: number;
  numWeeks: number;
  totalDuration: number;
  todayTs: number;
  todayStr: string;
  todayPct: number;
  getPercent: (ts: number) => number;
  getTimeFromPercent: (pct: number) => number;
  weeks: GanttWeekItem[];
}

interface ScatterItem {
  todo: BoardTodoRecord;
  x: number;
  y: number;
  rank?: number;
}

interface ScatterCluster {
  id: string;
  cx: number;
  cy: number;
  items: ScatterItem[];
}

interface TodosBoardWindow {
  __secretaryTodoEditor?: TodoEditorStoreBridge;
  renderTodosBoard?: typeof renderTodosBoard;
  saveTodosManifest?: (opts?: unknown) => Promise<void>;
  assignTodoToDirectReport?: (todoId: string, directReportId: string) => Promise<void>;
  openNewTodoDialog?: (opts?: NewTodoDialogOptions) => Promise<void>;
  [key: string]: unknown;
}

interface TodosBoardGlobalScope {
  todosManifest?: BoardTodoRecord[];
  [key: string]: unknown;
}

const tbWin = (): TodosBoardWindow => window as unknown as TodosBoardWindow;
const tbGlobal = (): TodosBoardGlobalScope => globalThis as unknown as TodosBoardGlobalScope;

declare let ganttTimeScale: '4w' | '8w' | '12w' | 'fit';
declare let ganttTaskScope: 'delegated' | 'all';
declare let eisenhowerWorkstreamFilter: string | null;
declare let showDelegatedTodos: boolean;
declare let eisenhowerViewMode: string;
declare let showEisenhowerCriticalPath: boolean;
declare let showDoneTodos: boolean;
declare const todosManifest: BoardTodoRecord[];
declare let _todoOverlayFile: string | null;
declare let _todoModalDependsOn: string[];
declare let _todoModalDelegatedDate: string;
declare let _todoModalUpdates: BoardTodoUpdate[];
declare let _selectedMergeCandidateId: string | null;

declare const delegatedWorkstreamCollapsed: Set<string>;
declare const manifest: BoardNoteRecord[];
declare const currentNote: BoardNoteRecord | null | undefined;
declare const plannerEvents: BoardPlannerEvent[];
declare const currentUsername: string | undefined;
declare const collapsedLanes: Set<string>;

declare const EisenhowerUtils: {
  QUADRANTS: Record<TodoQuadrantId, { id: TodoQuadrantId; color: string; [key: string]: unknown }>;
  MIN_SCATTER_PCT: number;
  MAX_SCATTER_PCT: number;
  QUADRANT_MIDPOINT: number;
  getQuadrant: (todo: BoardTodoRecord | null | undefined) => TodoQuadrantId;
  getPriorityForQuadrant: (quadrant: string) => string;
  getQuadrantFromCoords: (pctX: number, pctY: number) => TodoQuadrantId;
  getDefaultCoordsForQuadrant: (quadrant: string, todoId?: string) => { x: number; y: number };
  cleanTaskTitle: (todo: BoardTodoRecord | string | null | undefined) => string;
};

declare const TaskGraphEngine: {
  getPrerequisites: (todoId: string) => BoardTodoRecord[];
  getDependents: (todoId: string) => BoardTodoRecord[];
  isBlocked: (todoId: string) => boolean;
  getUnresolvedBlockers: (todoId: string) => BoardTodoRecord[];
  validateNoCircularDependency: (sourceId: string, candidateId: string, returnDetails?: boolean) => boolean | { valid: boolean; cyclePath: string[] };
  calculateCriticalPath: () => string[];
  checkPriorityInversions: () => Array<{ task: BoardTodoRecord; blocker: BoardTodoRecord; todoQuad: string; blockerQuad: string }>;
};

declare const StorageAPI: {
  readNoteContent: (path: string) => Promise<string>;
  writeNoteContent: (path: string, content: string) => Promise<void>;
  writePlanner: (data: { events: BoardPlannerEvent[] }) => Promise<void>;
  writeTodosManifest: (manifest: BoardTodoRecord[]) => Promise<void>;
};

declare const StateBus: {
  emit: (event: string, payload?: unknown) => void;
};

declare const AIChatController: {
  pruneTask?: (todoId: string) => void;
};

declare function showUnsavedChangesDialog(): Promise<'cancel' | 'discard' | 'save'>;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string): string;
declare function escA(s: string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function toastAction(msg: string, actionLabel: string, onAction: () => Promise<void> | void, duration?: number): void;
declare function showConfirmDialog(message: string, opts?: { title?: string; confirmLabel?: string; cancelLabel?: string; isDanger?: boolean }): Promise<boolean>;
declare function showProgressDialog(title: string, steps: Array<{ label: string; percentage?: number; duration?: number; action?: () => Promise<void> | void }>): Promise<void>;
declare function saveTodosManifest(opts?: unknown): Promise<void>;
declare function getTodoById(id: string): BoardTodoRecord | undefined;
declare function getTodosByPriority(priority: string): BoardTodoRecord[];
declare function getTodoQuadrant(todo: BoardTodoRecord | null | undefined): TodoQuadrantId;
declare function isTodoWontDo(todo: BoardTodoRecord | null | undefined): boolean;
declare function isTodoWip(todo: BoardTodoRecord | null | undefined): boolean;
declare function isUserTask(todo: BoardTodoRecord | null | undefined): boolean;
declare function getTodoOwnerId(todo: BoardTodoRecord | null | undefined): string;
declare function isUserCollaborator(id: string): boolean;
declare function getTodoOwnerLabel(todo: BoardTodoRecord | null | undefined): string;
declare function getTodoAskedByLabel(todo: BoardTodoRecord | null | undefined): string;
declare function getTodoAskedById(todo: BoardTodoRecord | null | undefined): string;
declare function isAskedByManagerChain(todo: BoardTodoRecord | null | undefined): boolean;
declare function isColleagueImportant(colleagueId: string): boolean;
declare function getColleagueDirects(colleagueId: string): BoardColleagueRecord[];
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function getDefaultMeLabel(): string;
declare function getKnownWorkstreamsList(notes?: BoardNoteRecord[]): string[];
declare function getNoteById(noteId: string): BoardNoteRecord | undefined;
declare function getTodoDueDateInfo(todo: BoardTodoRecord | null | undefined): TodoDueDateInfo | null;
declare function getTodoPlannerAssociations(todoId: string): { workSessions: BoardPlannerEvent[]; meetings: BoardPlannerEvent[] };
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function cleanTaskTitleText(str?: string): string;
declare function refreshTodoViews(opts?: unknown): void;
declare function toggleTodoHighPriority(todoId: string): Promise<void> | void;
declare function confirmTodoAssignment(todoId: string): Promise<void> | void;
declare function changeTodoQuadrant(todoId: string, quadrant: string): Promise<void> | void;
declare function changeTodoPriority(todoId: string, priority: string, insertIndex?: number): Promise<void> | void;
declare function changeTodoStatus(todoId: string, status: string): Promise<void> | void;
declare function toggleShowDone(): void;
declare function toggleLane(laneId: string): void;
declare function confirmClearDone(): Promise<void> | void;
declare function openNoteOverlay(path: string, ...args: unknown[]): Promise<void> | void;
declare function openPlanEventModal(opts?: unknown): void;
declare function quickScheduleTodo(todoId: string, titleOrOpts?: unknown): void;
declare function renderPlanner(): void;
declare function renderPlannerInspector(): void;
declare function renderInspectorPanel(): Promise<void>;
declare function savePlanner(): Promise<void> | void;
declare function notifyDailyReviewNoteChanged(path?: string, opts?: unknown): void;
declare function createSyncNoteForCollaborator(colleagueId: string, opts?: unknown): Promise<void> | void;
declare function populateCollaboratorPicker(containerEl: HTMLElement | string | null, value?: string, opts?: Record<string, unknown>): void;
declare function readCollaboratorPicker(containerEl: HTMLElement | string | null): string;
declare function getCollaboratorPickerValue(containerEl: HTMLElement | string | null): string;
declare function updateNoteTodoMarkerInHTML(html: string, markerId: string, title: string, priority: string, originalPriority?: string, status?: string): string;
declare function patchNoteSpanInText(text: string, markerId: string, opts?: Record<string, unknown>): string;
declare function removeTodoFromWorkstream(todo: BoardTodoRecord, workstream?: string): void;
declare function mergeEdits<T>(shownBefore: T, edited: T, current: T): T;
declare function broadcastSync(payload?: unknown): void;
declare function syncPreview(): void;

let matrixCollapsedCols = new Set<string>();
let matrixCollapsedRows = new Set<string>();

function setGanttTimeScale(scale: '4w' | '8w' | '12w' | 'fit'): void {
  ganttTimeScale = scale;
  try { if (typeof localStorage !== 'undefined') localStorage.setItem('ganttTimeScale', scale); } catch (_) {}
  (tbWin().renderTodosBoard || renderTodosBoard)();
}
tbWin().setGanttTimeScale = setGanttTimeScale;

function setGanttTaskScope(scope: 'delegated' | 'all'): void {
  ganttTaskScope = scope;
  try { if (typeof localStorage !== 'undefined') localStorage.setItem('ganttTaskScope', scope); } catch (_) {}
  (tbWin().renderTodosBoard || renderTodosBoard)();
}
tbWin().setGanttTaskScope = setGanttTaskScope;

function isTodoDelegated(todo: BoardTodoRecord | null | undefined): boolean {
  if (!todo) return false;
  if (todo.isDelegated || todo.delegatedTo || todo.delegated_to || todo.delegatedToColleagueId) return true;
  if (typeof isUserTask === 'function' && isUserTask(todo)) return false;
  const ownerId = typeof getTodoOwnerId === 'function' ? getTodoOwnerId(todo) : (todo.ownerId || todo.owner);
  if (ownerId && typeof isUserCollaborator === 'function' && !isUserCollaborator(ownerId)) return true;
  return false;
}

function toggleDelegatedWorkstreamGroup(wsKey: string): void {
  if (delegatedWorkstreamCollapsed.has(wsKey)) delegatedWorkstreamCollapsed.delete(wsKey);
  else delegatedWorkstreamCollapsed.add(wsKey);
  (tbWin().renderTodosBoard || renderTodosBoard)();
}
tbWin().toggleDelegatedWorkstreamGroup = toggleDelegatedWorkstreamGroup;

function getDefinedWorkstreamsList(): string[] {
  if (typeof getKnownWorkstreamsList === 'function') {
    return getKnownWorkstreamsList();
  }
  return [];
}

function setEisenhowerWorkstreamFilter(ws: string | null): void {
  eisenhowerWorkstreamFilter = ws;
  try {
    if (ws) localStorage.setItem('eisenhowerWorkstreamFilter', ws);
    else localStorage.removeItem('eisenhowerWorkstreamFilter');
  } catch (e) {}
  (tbWin().renderTodosBoard || renderTodosBoard)();
}

function toggleShowDelegatedTodos(): void {
  showDelegatedTodos = !showDelegatedTodos;
  try {
    localStorage.setItem('showDelegatedTodos', String(showDelegatedTodos));
  } catch (e) {}
  renderTodosBoard();
}

function toggleMatrixColumn(colKey: string): void {
  if (matrixCollapsedCols.has(colKey)) matrixCollapsedCols.delete(colKey);
  else matrixCollapsedCols.add(colKey);
  renderTodosBoard();
}

function toggleMatrixRow(rowKey: string): void {
  if (matrixCollapsedRows.has(rowKey)) matrixCollapsedRows.delete(rowKey);
  else matrixCollapsedRows.add(rowKey);
  renderTodosBoard();
}

function setEisenhowerViewMode(mode: string): void {
  eisenhowerViewMode = mode;
  try { localStorage.setItem('eisenhowerViewMode', mode); } catch (e) {}
  renderTodosBoard();
}

tbWin().toggleMatrixColumn = toggleMatrixColumn;
tbWin().toggleMatrixRow = toggleMatrixRow;
tbWin().setEisenhowerViewMode = setEisenhowerViewMode;
tbWin().isTodoDelegated = isTodoDelegated;
tbWin().getDefinedWorkstreamsList = getDefinedWorkstreamsList;
tbWin().setEisenhowerWorkstreamFilter = setEisenhowerWorkstreamFilter;
tbWin().toggleShowDelegatedTodos = toggleShowDelegatedTodos;

function getTodoScatterCoordinates(todo: BoardTodoRecord, index: number, _totalTodos?: number): { x: number; y: number } {
  let x = typeof todo.eisenhowerX === 'number' ? todo.eisenhowerX : null;
  let y = typeof todo.eisenhowerY === 'number' ? todo.eisenhowerY : null;

  if (x === null || y === null) {
    const quad = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getQuadrant) 
      ? EisenhowerUtils.getQuadrant(todo) 
      : getTodoQuadrant(todo);
    
    if (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getDefaultCoordsForQuadrant) {
      const def = EisenhowerUtils.getDefaultCoordsForQuadrant(quad, todo.id || String(index));
      x = def.x;
      y = def.y;
    } else {
      if (quad === 'Q1') { x = 25; y = 25; }
      else if (quad === 'Q2') { x = 75; y = 25; }
      else if (quad === 'Q3') { x = 25; y = 75; }
      else if (quad === 'Q4') { x = 75; y = 75; }
      else { x = 50; y = 50; }
    }
  }
  return { x, y };
}

function getCleanTaskTitle(todo: BoardTodoRecord | string | null | undefined): string {
  if (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.cleanTaskTitle) {
    return EisenhowerUtils.cleanTaskTitle(todo);
  }
  if (typeof cleanTaskTitleText === 'function') {
    return cleanTaskTitleText(typeof todo === 'string' ? todo : (todo ? todo.title || todo.id : ''));
  }
  if (!todo) return '';
  const raw = typeof todo === 'string' ? todo : (todo.title || todo.id || '');
  return raw;
}

function truncateTaskText(text: string, maxLen = 20): string {
  if (!text) return '';
  if (text.length <= maxLen) return text;
  return text.substring(0, maxLen - 1).trim() + '…';
}

function clusterScatterItems(scatterItems: ScatterItem[], threshold = 4.2): ScatterCluster[] {
  const clusters: ScatterCluster[] = [];
  scatterItems.forEach((item, index) => {
    item.rank = index + 1;
    let added = false;
    for (const cluster of clusters) {
      const dx = cluster.cx - item.x;
      const dy = cluster.cy - item.y;
      if (Math.sqrt(dx * dx + dy * dy) <= threshold) {
        cluster.items.push(item);
        let sumX = 0, sumY = 0;
        cluster.items.forEach(it => { sumX += it.x; sumY += it.y; });
        cluster.cx = sumX / cluster.items.length;
        cluster.cy = sumY / cluster.items.length;
        added = true;
        break;
      }
    }
    if (!added) {
      clusters.push({
        id: `c${index}-${Math.floor(item.x)}-${Math.floor(item.y)}`,
        cx: item.x,
        cy: item.y,
        items: [item]
      });
    }
  });
  return clusters;
}

function getQuadrantMeta(qKey: string): { label: string; shortLabel: string; actionTitle: string; desc: string; motto: string; color: string } {
  const defaults: Record<TodoQuadrantId, { label: string; shortLabel: string; actionTitle: string; desc: string; motto: string; color: string }> = {
    Q1: {
      label: t('todo.q1') || 'À faire immédiatement (Urgent & Important)',
      shortLabel: t('todo.q1Short') || 'À faire',
      actionTitle: t('todo.q1Action') || 'À FAIRE MAINTENANT',
      desc: t('todo.q1Desc') || 'Tâches qui exigent votre attention immédiate.',
      motto: t('todo.q1Motto') || '« Je la fais maintenant »',
      color: '#ef4444'
    },
    Q2: {
      label: t('todo.q2') || 'Planifier (Important, Non urgent)',
      shortLabel: t('todo.q2Short') || 'Planifier',
      actionTitle: t('todo.q2Action') || 'À PLANIFIER',
      desc: t('todo.q2Desc') || 'Cruciales pour vos objectifs à long terme.',
      motto: t('todo.q2Motto') || '« Je planifie sa réalisation »',
      color: '#f59e0b'
    },
    Q3: {
      label: t('todo.q3') || 'Déléguer (Urgent, Non important)',
      shortLabel: t('todo.q3Short') || 'Déléguer',
      actionTitle: t('todo.q3Action') || 'À DÉLÉGUER',
      desc: t('todo.q3Desc') || 'Nécessitent une action rapide sans impact profond.',
      motto: t('todo.q3Motto') || '« Je demande à quelqu\'un de le faire »',
      color: '#6366f1'
    },
    Q4: {
      label: t('todo.q4') || 'Éliminer (Non urgent & Non important)',
      shortLabel: t('todo.q4Short') || 'Éliminer',
      actionTitle: t('todo.q4Action') || 'À ÉLIMINER OU LIMITER',
      desc: t('todo.q4Desc') || 'Faible importance et aucune urgence.',
      motto: t('todo.q4Motto') || '« Je fais le minimum, ou décide de ne pas le faire »',
      color: '#14b8a6'
    }
  };
  return defaults[qKey as TodoQuadrantId] || defaults.Q2;
}

function buildTodoCardData(todo: BoardTodoRecord, rank: number | null): TodoCardData {
  const display = getCleanTaskTitle(todo);
  const priority = todo.priority || 'Medium';
  const quadrant = getTodoQuadrant(todo);
  const isDone = priority === 'Done';
  const isWontDo = typeof isTodoWontDo === 'function' ? isTodoWontDo(todo) : (todo.status === 'wont_do');
  const isWip = isTodoWip(todo) && !isDone && !isWontDo;
  const isHighStar = Boolean(todo.isHighPriority);
  const badgeKind: TodoCardData['badgeKind'] = isDone ? 'done' : isWontDo ? 'wontdo' : isWip ? 'wip' : quadrant === 'Q1' ? 'high' : quadrant === 'Q2' ? 'med' : 'low';
  const qBadgeMap: Record<TodoQuadrantId, string> = {
    Q1: `${getQuadrantMeta('Q1').shortLabel}`,
    Q2: `${getQuadrantMeta('Q2').shortLabel}`,
    Q3: `${getQuadrantMeta('Q3').shortLabel}`,
    Q4: `${getQuadrantMeta('Q4').shortLabel}`
  };
  const badgeText = isDone && todo.originalPriority
    ? `${(t('todo.done') || 'Done').toUpperCase()} · ${qBadgeMap[quadrant] || quadrant}`
    : isWontDo
      ? (t('todo.statusWontDo') || "Won't Do")
      : isWip
        ? (t('todo.wip') || 'WIP')
        : (qBadgeMap[quadrant] || quadrant);

  const linkedNote = todo.noteId && typeof getNoteById === 'function' ? getNoteById(todo.noteId) : null;
  const dueInfo = typeof getTodoDueDateInfo === 'function' ? getTodoDueDateInfo(todo) : null;
  const isManagerTask = typeof isAskedByManagerChain === 'function' && isAskedByManagerChain(todo);
  const plannerAssoc = typeof getTodoPlannerAssociations === 'function' ? getTodoPlannerAssociations(todo.id) : { workSessions: [], meetings: [] };
  const hasWorkSession = plannerAssoc.workSessions.length > 0;
  const hasMeeting = plannerAssoc.meetings.length > 0;
  const hasNextStep = hasWorkSession || hasMeeting;

  const metaParts: string[] = [];
  const ownerLabel = typeof getTodoOwnerLabel === 'function' ? getTodoOwnerLabel(todo) : (todo.owner || '');
  if (ownerLabel) metaParts.push(ownerLabel);
  const askedByLabel = typeof getTodoAskedByLabel === 'function' ? getTodoAskedByLabel(todo) : '';
  if (askedByLabel) metaParts.push(`${t('todo.askedByLabel') || 'Asked by'}: ${askedByLabel}`);
  if (dueInfo) metaParts.push(`${dueInfo.dayLabel} · ${dueInfo.relative}`);
  if (linkedNote?.title) metaParts.push(`↗ ${linkedNote.title}`);
  else if (todo.noteId) metaParts.push(`↗ ${todo.noteId}`);

  const wsName = (todo.workstream || (Array.isArray(todo.major_topic_tags) && todo.major_topic_tags[0]) || '').trim();
  const isBlocked = typeof TaskGraphEngine !== 'undefined' && TaskGraphEngine.isBlocked(todo.id);
  const blockers = isBlocked && !isDone ? TaskGraphEngine.getUnresolvedBlockers(todo.id) : [];
  const blockerNames = blockers.length > 0 ? blockers.map(b => getCleanTaskTitle(b)).join(', ') : undefined;

  let checklistText: string | undefined;
  let checklistDone = false;
  if (Array.isArray(todo.checklist) && todo.checklist.length > 0 && typeof TodoChecklistEngine !== 'undefined') {
    const chkProgress = TodoChecklistEngine.getProgress(todo);
    checklistText = chkProgress.text;
    checklistDone = chkProgress.completed === chkProgress.total;
  }

  let directReportOptions: Array<{ id: string; label: string }> | undefined;
  if (quadrant === 'Q3' && !isDone && (!todo.ownerId || todo.ownerId === 'me' || !todo.owner)) {
    const directs = typeof getColleagueDirects === 'function' ? getColleagueDirects('me') : [];
    if (directs.length > 0) {
      directReportOptions = directs.map(d => ({ id: String(d.id), label: String(d.label || d.id) }));
    }
  }

  const askedById = typeof getTodoAskedById === 'function' ? getTodoAskedById(todo) : '';
  const isImportantManager = Boolean(askedById && typeof isColleagueImportant === 'function' && isColleagueImportant(askedById));

  return {
    id: String(todo.id),
    title: display,
    priority,
    quadrant,
    rank: rank || null,
    isDone,
    isWontDo,
    isWip,
    isHighPriority: isHighStar,
    isImportantManager,
    hasNextStep,
    urgencyClass: dueInfo?.urgencyClass || undefined,
    badgeKind,
    badgeText,
    showPriorityBadge: isWip || isDone || isWontDo,
    workstreamName: wsName || undefined,
    blockedByNames: blockerNames,
    checklistText,
    checklistDone,
    recurrenceFreq: todo.recurrence && todo.recurrence.enabled ? String(todo.recurrence.freq || '') : undefined,
    managerBadgeTooltip: isManagerTask ? (askedByLabel ? `Requested by ${askedByLabel}` : (t('todo.fromManager') || 'Manager Requested')) : undefined,
    workSessionText: hasWorkSession ? `${plannerAssoc.workSessions[0].date || ''} ${plannerAssoc.workSessions[0].startTime || ''}`.trim() : undefined,
    meetingTitle: hasMeeting ? (plannerAssoc.meetings[0].title || 'Meeting') : undefined,
    pendingComm: todo.assignmentStatus === 'pending_communication',
    directReportOptions,
    metaText: metaParts.join(' · '),
    contextText: todo.context ? String(todo.context) : '',
  };
}

function buildTodoCardCallbacks(): TodoCardCallbacks {
  return {
    onOpenTodo: (todoId: string) => {
      if (typeof openTodoOverlay === 'function') void openTodoOverlay(todoId);
    },
    onToggleTodoStar: (todoId: string) => {
      if (typeof toggleTodoHighPriority === 'function') void toggleTodoHighPriority(todoId);
    },
    onTodoContextMenu: (e: React.MouseEvent, todoId: string) => {
      const nativeEv = e?.nativeEvent || (e as unknown as MouseEvent);
      if (typeof showTodoCardContextMenu === 'function') showTodoCardContextMenu(nativeEv, todoId);
    },
    onConfirmTodoAssignment: (todoId: string) => {
      if (typeof confirmTodoAssignment === 'function') void confirmTodoAssignment(todoId);
    },
    onAssignTodoToDirectReport: (todoId: string, directId: string) => {
      const fn = tbWin().assignTodoToDirectReport;
      if (typeof fn === 'function') void fn(todoId, directId);
    },
  };
}

function buildTodosBoardViewState(): TodosBoardViewState {
  let doneCards: TodoCardData[] = [];
  if (showDoneTodos) {
    let doneItems = getTodosByPriority('Done').filter(isUserTask);
    if (typeof TodoFilterEngine !== 'undefined' && TodoFilterEngine.currentFilter.query) {
      doneItems = TodoFilterEngine.filterList(doneItems);
    }
    doneCards = doneItems.map(todo => buildTodoCardData(todo, null));
  }

  let activeTodos = (todosManifest || []).filter(item => item && item.priority !== 'Done' && isUserTask(item));
  if (!showDelegatedTodos) {
    activeTodos = activeTodos.filter(item => !isTodoDelegated(item));
  }
  const activeWsFilter = eisenhowerWorkstreamFilter;
  if (activeWsFilter) {
    activeTodos = activeTodos.filter(item => {
      const ws = (item.workstream || (Array.isArray(item.major_topic_tags) && item.major_topic_tags[0]) || '').trim();
      if (activeWsFilter === 'Other' || activeWsFilter === 'Autre') {
        return !ws || ['other', 'autre'].includes(ws.toLowerCase());
      }
      return ws.toLowerCase() === activeWsFilter.toLowerCase();
    });
  }
  if (typeof TodoFilterEngine !== 'undefined' && TodoFilterEngine.currentFilter.query) {
    activeTodos = TodoFilterEngine.filterList(activeTodos);
  }

  activeTodos.sort((a, b) => {
    const ya = typeof a.eisenhowerY === 'number' ? a.eisenhowerY : 50;
    const yb = typeof b.eisenhowerY === 'number' ? b.eisenhowerY : 50;
    if (ya !== yb) return ya - yb;
    const xa = typeof a.eisenhowerX === 'number' ? a.eisenhowerX : 50;
    const xb = typeof b.eisenhowerX === 'number' ? b.eisenhowerX : 50;
    return xa - xb;
  });

  const scatterItems: ScatterItem[] = activeTodos.map((item, idx) => {
    const coords = getTodoScatterCoordinates(item, idx, activeTodos.length);
    return { todo: item, x: coords.x, y: coords.y };
  });

  const todoCoordsMap = new Map<string, { x: number; y: number }>();
  scatterItems.forEach(it => {
    if (it.todo && it.todo.id) {
      todoCoordsMap.set(String(it.todo.id), { x: it.x, y: it.y });
    }
  });

  const criticalPathList = (showEisenhowerCriticalPath && typeof TaskGraphEngine !== 'undefined') ? TaskGraphEngine.calculateCriticalPath() : [];
  const criticalPathSet = new Set(criticalPathList.map(String));

  const depVectors: TodosBoardViewState['depVectors'] = [];
  activeTodos.forEach(depTodo => {
    if (Array.isArray(depTodo.depends_on)) {
      const toCoord = todoCoordsMap.get(String(depTodo.id));
      if (!toCoord) return;
      depTodo.depends_on.forEach(prereqId => {
        const fromCoord = todoCoordsMap.get(String(prereqId));
        if (!fromCoord) return;
        const isCritical = criticalPathSet.has(String(prereqId)) && criticalPathSet.has(String(depTodo.id));
        const dx = toCoord.x - fromCoord.x;
        const dy = toCoord.y - fromCoord.y;
        const cx1 = (fromCoord.x + dx * 0.25).toFixed(2);
        const cy1 = (fromCoord.y + dy * 0.1).toFixed(2);
        const cx2 = (fromCoord.x + dx * 0.75).toFixed(2);
        const cy2 = (fromCoord.y + dy * 0.9).toFixed(2);
        depVectors.push({
          fromId: String(prereqId),
          toId: String(depTodo.id),
          pathD: `M ${fromCoord.x.toFixed(2)}% ${fromCoord.y.toFixed(2)}% C ${cx1}% ${cy1}%, ${cx2}% ${cy2}%, ${toCoord.x.toFixed(2)}% ${toCoord.y.toFixed(2)}%`,
          isCritical,
        });
      });
    }
  });

  const quadrantCounts: Record<TodoQuadrantId, number> = {
    Q1: activeTodos.filter(item => getTodoQuadrant(item) === 'Q1').length,
    Q2: activeTodos.filter(item => getTodoQuadrant(item) === 'Q2').length,
    Q3: activeTodos.filter(item => getTodoQuadrant(item) === 'Q3').length,
    Q4: activeTodos.filter(item => getTodoQuadrant(item) === 'Q4').length,
  };

  const quadrantMeta: TodosBoardViewState['quadrantMeta'] = {
    Q1: getQuadrantMeta('Q1'),
    Q2: getQuadrantMeta('Q2'),
    Q3: getQuadrantMeta('Q3'),
    Q4: getQuadrantMeta('Q4'),
  };

  const toDotData = (item: ScatterItem, maxLen: number): TodoScatterDotData => {
    const todo = item.todo;
    const quad = getTodoQuadrant(todo);
    const meta = quadrantMeta[quad];
    const isWontDo = typeof isTodoWontDo === 'function' ? isTodoWontDo(todo) : (todo.status === 'wont_do');
    const isWip = isTodoWip(todo) && !isWontDo;
    const dueInfo = typeof getTodoDueDateInfo === 'function' ? getTodoDueDateInfo(todo) : null;
    const fullTitle = getCleanTaskTitle(todo);
    return {
      todoId: String(todo.id),
      x: item.x,
      y: item.y,
      quadrant: quad,
      color: meta.color,
      fullTitle,
      displayTitle: truncateTaskText(fullTitle, maxLen),
      isHighStar: Boolean(todo.isHighPriority),
      isWip,
      isWontDo,
      isOverdue: Boolean(dueInfo && dueInfo.urgencyClass === 'due-overdue'),
      isBlocked: Boolean(typeof TaskGraphEngine !== 'undefined' && TaskGraphEngine.isBlocked(todo.id)),
      isCritical: criticalPathSet.has(String(todo.id)),
    };
  };

  const rawClusters = clusterScatterItems(scatterItems, 4.2);
  _clusterMap = {};
  rawClusters.forEach(cl => { _clusterMap[cl.id] = cl; });

  const clusters: TodoScatterClusterData[] = rawClusters.map(cluster => {
    if (cluster.items.length === 1) {
      const dot = toDotData(cluster.items[0], 32);
      return {
        id: cluster.id,
        cx: cluster.cx,
        cy: cluster.cy,
        color: dot.color,
        fanoutRadius: 0,
        items: [dot],
        radialPositions: [],
      };
    }

    const count = cluster.items.length;
    const primaryMeta = quadrantMeta[getTodoQuadrant(cluster.items[0].todo)];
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

    return {
      id: cluster.id,
      cx: cluster.cx,
      cy: cluster.cy,
      color: primaryMeta.color,
      fanoutRadius,
      items: cluster.items.map(it => toDotData(it, 32)),
      radialPositions: cluster.items.map((it, k) => {
        const angle = (k / count) * 2 * Math.PI + angleOffset;
        const dot = toDotData(it, 18);
        return {
          dot,
          offsetX: Math.cos(angle) * fanoutRadius,
          offsetY: Math.sin(angle) * fanoutRadius,
          displayTitle: dot.displayTitle,
        };
      }),
    };
  });

  const priorityInversions = typeof TaskGraphEngine !== 'undefined' ? TaskGraphEngine.checkPriorityInversions() : [];
  const priorityInversion = priorityInversions.length > 0
    ? {
        blockerId: String(priorityInversions[0].blocker.id),
        taskTitle: getCleanTaskTitle(priorityInversions[0].task),
        blockerTitle: getCleanTaskTitle(priorityInversions[0].blocker),
      }
    : null;

  // Gantt data
  const filteredGantt = getGanttFilteredTasks(todosManifest, ganttTaskScope, eisenhowerWorkstreamFilter);
  const now = new Date();
  const todayStr = formatLocalDateValue(now);
  const todayTs = now.getTime();
  const bounds = calculateGanttTimeBounds(filteredGantt, ganttTimeScale, now);

  let overdueCount = 0;
  let awaitingFeedbackCount = 0;
  const wsMap = new Map<string, TodoGanttRowViewData[]>();
  filteredGantt.forEach(todo => {
    const dCreated = todo.created || '';
    const dDelegated = todo.delegatedDate || todo.created || todayStr;
    const dDue = todo.dueDate || '';
    const quad = getTodoQuadrant(todo);
    const meta = quadrantMeta[quad];
    const ownerName = todo.owner || (typeof getColleagueLabelById === 'function' ? getColleagueLabelById(todo.ownerId || '', todo.ownerId) : (todo.ownerId || '')) || (isTodoDelegated(todo) ? 'Colleague' : 'Me');
    const askedByName = todo.askedBy || '';
    const cleanTitle = getCleanTaskTitle(todo);

    const startTs = new Date(dDelegated).getTime();
    const startPct = !isNaN(startTs) ? bounds.getPercent(startTs) : bounds.todayPct;
    let endPct = bounds.todayPct;
    let isBounded = false;
    let isOverdue = false;
    let durationDays = 0;

    if (dDue) {
      const dueTs = new Date(dDue).getTime();
      if (!isNaN(dueTs)) {
        endPct = bounds.getPercent(dueTs);
        isBounded = true;
        durationDays = Math.ceil((dueTs - startTs) / 86400000);
        if (dueTs < todayTs) {
          isOverdue = true;
          overdueCount++;
        }
      }
    }

    if (Array.isArray(todo.updates) && todo.updates.some(u => u && u.type === 'awaiting_feedback')) {
      awaitingFeedbackCount++;
    }

    const barLeftPct = Math.min(startPct, endPct);
    const barWidthPct = isBounded
      ? Math.max(2.5, Math.abs(endPct - startPct))
      : Math.max(4, Math.abs(bounds.todayPct - startPct));
    const daysDelegated = !isNaN(startTs) ? Math.max(0, Math.floor((todayTs - startTs) / 86400000)) : 0;

    const milestoneFlags: TodoGanttRowViewData['milestoneFlags'] = [];
    if (Array.isArray(todo.updates)) {
      todo.updates.forEach((u, updateIndex) => {
        if (!u || !u.date) return;
        const uTs = new Date(u.date).getTime();
        if (isNaN(uTs)) return;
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
      latestUpdateText = `${lastU.date ? lastU.date + ': ' : ''}${lastU.text || ''}`;
    }

    const wsName = (todo.workstream || (Array.isArray(todo.major_topic_tags) && todo.major_topic_tags[0]) || t('todo.delegatedWorkstreamOther') || 'General').trim();
    if (!wsMap.has(wsName)) wsMap.set(wsName, []);
    wsMap.get(wsName)!.push({
      todoId: String(todo.id),
      quadrant: quad,
      quadrantColor: meta.color,
      quadrantActionTitle: meta.actionTitle,
      cleanTitle,
      ownerName,
      askedByName,
      createdDate: dCreated,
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
  });

  const ganttGroups: TodosBoardViewState['gantt']['groups'] = [];
  for (const [workstream, rows] of wsMap.entries()) {
    ganttGroups.push({ workstream, rows });
  }

  return {
    renderKey: Date.now(),
    searchQuery: (typeof TodoFilterEngine !== 'undefined' && TodoFilterEngine.currentFilter.query) || '',
    definedWorkstreams: getDefinedWorkstreamsList(),
    activeWorkstreamFilter: eisenhowerWorkstreamFilter,
    showEisenhowerCriticalPath: Boolean(showEisenhowerCriticalPath),
    showDoneTodos: Boolean(showDoneTodos),
    priorityInversion,
    quadrantCounts,
    quadrantMeta,
    depVectors,
    clusters,
    doneLane: {
      visible: Boolean(showDoneTodos),
      collapsed: collapsedLanes.has('todo-Done'),
      cards: doneCards,
    },
    gantt: {
      scope: ganttTaskScope,
      timeScale: ganttTimeScale,
      metrics: {
        totalCount: filteredGantt.length,
        overdueCount,
        awaitingFeedbackCount,
      },
      todayPct: bounds.todayPct,
      weeks: bounds.weeks.map(w => ({
        key: w.key,
        dateLabel: w.dateLabel,
        startDateStr: w.startDateStr,
        isCurrentWeek: w.isCurrentWeek,
      })),
      collapsedGroups: Array.from(delegatedWorkstreamCollapsed),
      groups: ganttGroups,
    },
    callbacks: {
      ...buildTodoCardCallbacks(),
      onSearchInput: (query: string) => onTodosSearchInput(query),
      onSelectWorkstreamFilter: (ws: string | null) => setEisenhowerWorkstreamFilter(ws),
      onToggleCriticalPath: () => toggleEisenhowerCriticalPath(),
      onToggleShowDone: () => {
        if (typeof toggleShowDone === 'function') toggleShowDone();
      },
      onConfirmClearDone: () => {
        if (typeof confirmClearDone === 'function') void confirmClearDone();
      },
      onOpenNewTodo: (opts?: Record<string, unknown>) => {
        if (typeof openNewTodoDialog === 'function') void openNewTodoDialog(opts as NewTodoDialogOptions | undefined);
      },
      onPromoteBlocker: (todoId: string) => {
        if (typeof changeTodoQuadrant === 'function') void changeTodoQuadrant(todoId, 'Q1');
      },
      onOpenQuadrantOverlay: (qKey: TodoQuadrantId) => openQuadrantDetailOverlay(qKey),
      onToggleLane: (laneId: string) => {
        if (typeof toggleLane === 'function') toggleLane(laneId);
      },
      onCanvasDoubleClick: (pctX: number, pctY: number) => {
        const quad = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getQuadrantFromCoords)
          ? EisenhowerUtils.getQuadrantFromCoords(pctX, pctY)
          : (pctX < 50 ? (pctY < 50 ? 'Q1' : 'Q3') : (pctY < 50 ? 'Q2' : 'Q4'));
        const pri = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getPriorityForQuadrant)
          ? EisenhowerUtils.getPriorityForQuadrant(quad)
          : (quad === 'Q1' ? 'High' : quad === 'Q2' ? 'Medium' : 'Low');
        void openNewTodoDialog({
          priority: pri,
          eisenhowerQuadrant: quad,
          eisenhowerX: Math.round(pctX * 10) / 10,
          eisenhowerY: Math.round(pctY * 10) / 10,
        });
      },
      onScatterDotMouseEnter: (e: React.MouseEvent, todoId: string) => handleScatterDotMouseEnter(e?.nativeEvent || (e as unknown as MouseEvent), todoId),
      onScatterDotMouseLeave: (e: React.MouseEvent, todoId: string) => handleScatterDotMouseLeave(e?.nativeEvent || (e as unknown as MouseEvent), todoId),
      onScatterDotContextMenu: (e: React.MouseEvent, todoId: string) => showScatterDotContextMenu(e?.nativeEvent || (e as unknown as MouseEvent), todoId),
      onScatterDotKeyDown: (e: React.KeyboardEvent, todoId: string) => handleScatterDotKeyDown(e?.nativeEvent || (e as unknown as KeyboardEvent), todoId),
      onClusterMouseEnter: (el: HTMLElement, clusterId: string) => handleClusterMouseEnter(el, clusterId),
      onClusterMouseLeave: (el: HTMLElement, clusterId: string) => handleClusterMouseLeave(el, clusterId),
      onClusterClick: (e: React.MouseEvent, clusterId: string) => handleClusterClick(e?.nativeEvent || (e as unknown as MouseEvent), clusterId),
      onSetGanttScope: (scope: 'delegated' | 'all') => setGanttTaskScope(scope),
      onSetGanttTimeScale: (scale: '4w' | '8w' | '12w' | 'fit') => setGanttTimeScale(scale),
      onToggleGanttWorkstreamGroup: (wsName: string) => toggleDelegatedWorkstreamGroup(wsName),
      onAddQuickTaskToWorkstream: (wsName: string) => addQuickTaskToWorkstream(wsName),
      onToggleTodoDoneFromGantt: (todoId: string) => {
        void toggleTodoDoneFromGantt(todoId);
      },
      onPushTodoTo1on1: (todoId: string) => {
        void pushTodoTo1on1(todoId);
      },
      onOpenQuickUpdate: (todoId: string, e: React.MouseEvent) => {
        if (typeof openQuickUpdatePopover === 'function') openQuickUpdatePopover(todoId, e?.nativeEvent || (e as unknown as MouseEvent));
      },
      onSetDelegatedReturnDate: (todoId: string) => {
        void setDelegatedReturnDateInline(todoId);
      },
      onScheduleTodoAtDateFromGantt: (todoId: string, dateStr: string) => {
        void scheduleTodoAtDateFromGantt(todoId, dateStr);
      },
      onGanttHoverEnter: (e: React.MouseEvent, todoId: string) => showGanttHoverCard(e?.nativeEvent || (e as unknown as MouseEvent), todoId),
      onGanttHoverLeave: () => hideGanttHoverCard(),
      onGanttMilestoneHoverEnter: (e: React.MouseEvent, todoId: string, updateIdx: number) => showGanttMilestoneHoverCard(e?.nativeEvent || (e as unknown as MouseEvent), todoId, updateIdx),
    },
  };
}

function finalizeTodosBoardInteractions(): void {
  initScatterplotDragAndDrop();
  if (typeof initGanttDragAndResize === 'function') initGanttDragAndResize();

  // If quick popover was active before redraw, preserve it without closing
  if (_eisenhowerQuickPopover && _activePopoverTodoId) {
    const refreshedDot = getScatterDotElement(_activePopoverTodoId);
    if (refreshedDot) {
      _activePopoverTargetEl = refreshedDot;
      if (typeof positionEisenhowerQuickActionPopover === 'function') {
        positionEisenhowerQuickActionPopover(_eisenhowerQuickPopover, refreshedDot);
      }
    } else {
      closeEisenhowerQuickActionPopover(true);
    }
  }
}

function renderTodosBoard(): void {
  if (typeof window === 'undefined') return;
  const board = setWorkspaceBoardModeWithFlush('todos');
  if (!board) return;
  closeTodoContextMenu();
  hideDotTooltip(0);
  if (typeof removeEisenhowerDraftDot === 'function') removeEisenhowerDraftDot();

  syncTodosBoardWithFlush(buildTodosBoardViewState());
  finalizeTodosBoardInteractions();
}

function handleScatterDotKeyDown(event: KeyboardEvent, todoId: string): void {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    const targetEl = event.target as Element | null;
    const dot = (event.currentTarget as HTMLElement | null) || (targetEl && targetEl.closest ? targetEl.closest<HTMLElement>('.eisenhower-task-text') : null);
    showEisenhowerQuickActionPopover(event, todoId, dot);
    return;
  }
  if (event.key === 's' || event.key === 'S') {
    event.preventDefault();
    void toggleTodoHighPriority(todoId);
    return;
  }
  if (['1', '2', '3', '4'].includes(event.key)) {
    event.preventDefault();
    const todo = getTodoById(todoId);
    if (!todo) return;
    const q = 'Q' + event.key;
    changeTodo(todo, {
      eisenhowerQuadrant: q,
      priority: (typeof EisenhowerUtils !== 'undefined')
        ? EisenhowerUtils.getPriorityForQuadrant(q)
        : (q === 'Q1' ? 'High' : q === 'Q2' ? 'Medium' : 'Low'),
    });
    const def = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getDefaultCoordsForQuadrant)
      ? EisenhowerUtils.getDefaultCoordsForQuadrant(q, todo.id)
      : { x: 50, y: 50 };
    changeTodo(todo, { eisenhowerX: def.x, eisenhowerY: def.y });
    if (typeof saveTodosManifest === 'function') saveTodosManifest();
    renderTodosBoard();
    return;
  }
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
    event.preventDefault();
    const todo = getTodoById(todoId);
    if (!todo) return;
    let x = typeof todo.eisenhowerX === 'number' ? todo.eisenhowerX : 50;
    let y = typeof todo.eisenhowerY === 'number' ? todo.eisenhowerY : 50;
    const step = 4;
    if (event.key === 'ArrowLeft') x = Math.max(8, x - step);
    if (event.key === 'ArrowRight') x = Math.min(92, x + step);
    if (event.key === 'ArrowUp') y = Math.max(8, y - step);
    if (event.key === 'ArrowDown') y = Math.min(92, y + step);

    changeTodo(todo, { eisenhowerX: Math.round(x * 10) / 10, eisenhowerY: Math.round(y * 10) / 10 });
    
    const newQuad = (typeof EisenhowerUtils !== 'undefined')
      ? EisenhowerUtils.getQuadrantFromCoords(x, y)
      : (x < 50 ? (y < 50 ? 'Q1' : 'Q3') : (y < 50 ? 'Q2' : 'Q4'));
    
    changeTodo(todo, {
      eisenhowerQuadrant: newQuad,
      priority: (typeof EisenhowerUtils !== 'undefined')
        ? EisenhowerUtils.getPriorityForQuadrant(newQuad)
        : (newQuad === 'Q1' ? 'High' : newQuad === 'Q2' ? 'Medium' : 'Low'),
    });

    if (typeof saveTodosManifest === 'function') saveTodosManifest();
    renderTodosBoard();
  }
}

function showNewTodoInQuadrant(quadrant: string): void {
  const priority = quadrant === 'Q1' ? 'High' : quadrant === 'Q2' ? 'Medium' : 'Low';
  void openNewTodoDialog({
    priority,
    eisenhowerQuadrant: quadrant
  });
}

async function assignTodoToDirectReport(todoId: string, directReportId: string): Promise<void> {
  if (!directReportId) return;
  const todo = getTodoById(todoId);
  if (!todo) return;
  changeTodo(todo, {
    ownerId: directReportId,
    owner: (typeof getColleagueLabelById === 'function') ? getColleagueLabelById(directReportId) : directReportId,
  });
  if (!todo.askedById) changeTodo(todo, { askedById: 'me' });
  changeTodo(todo, {
    assignmentStatus: 'pending_communication',
    assignmentConfirmed: false,
    modified: formatLocalDateValue(new Date()),
  });
  if (typeof saveTodosManifest === 'function') await saveTodosManifest();
  if (typeof renderTodosBoard === 'function') renderTodosBoard();
  if (typeof toast === 'function') toast(`${t('todo.assignedTo', { name: todo.owner })} (${t('todo.pendingCommunication')})`);
}
tbWin().assignTodoToDirectReport = assignTodoToDirectReport;

function closeTodoContextMenu(): void {
  closeTodoContextMenuStore();
}

function showTodoCardContextMenu(e: MouseEvent, todoId: string): boolean {
  e.preventDefault();
  e.stopPropagation();
  const todo = getTodoById(todoId);
  if (!todo) return false;

  closeTodoContextMenu();

  if (true) {
    const directs = typeof getColleagueDirects === 'function' ? getColleagueDirects('me') : [];
    const isWontDo = todo.status === 'wont_do' || (typeof isTodoWontDo === 'function' && isTodoWontDo(todo));
    const items: TodoContextMenuItem[] = [
      {
        id: 'edit',
        icon: 'edit',
        text: t('todo.editTodo') || 'Edit Todo',
        tooltip: t('todo.editTodoTooltip'),
        onClick: async () => { await openTodoOverlayInEditMode(todoId); },
      },
      {
        id: 'schedule-work',
        icon: 'calendar',
        text: t('todo.scheduleWorkSession') || 'Schedule Work Session',
        tooltip: t('todo.scheduleWorkSession'),
        onClick: async () => {
          const cleanTitle = typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || todoId);
          if (typeof quickScheduleTodo === 'function') quickScheduleTodo(todoId, cleanTitle);
          else if (typeof openPlanEventModal === 'function') openPlanEventModal({ type: 'todo', title: cleanTitle, todoId });
        },
      },
      {
        id: 'schedule-sync',
        icon: 'users',
        text: t('todo.scheduleSyncCall') || 'Schedule Sync / Call',
        tooltip: t('todo.scheduleSyncCall'),
        onClick: async () => {
          const cleanTitle = typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || todoId);
          if (typeof openPlanEventModal === 'function') {
            openPlanEventModal({
              type: 'sync',
              title: `Sync: ${cleanTitle}`,
              todoId: todo.id,
              linkedTodoIds: [todo.id],
              withWhom: todo.askedBy || todo.owner || ''
            });
          }
        },
      },
    ];
    if (directs.length > 0 && todo.priority !== 'Done') {
      directs.forEach(d => {
        items.push({
          id: `assign-${d.id}`,
          icon: 'user',
          text: `${t('todo.assignToDirectReport') || 'Assign'}: ${d.label || d.id}`,
          tooltip: t('todo.assignToDirectReportTooltip') || t('todo.assignToDirectReport'),
          onClick: async () => { await assignTodoToDirectReport(todo.id, d.id); },
        });
      });
    }
    items.push({
      id: 'star',
      icon: 'star',
      text: t('todo.starPriority') || 'High Priority Star',
      tooltip: t('todo.starPriority') || 'High Priority Star',
      onClick: async () => { await toggleTodoHighPriority(todoId); },
    });
    if (todo.assignmentStatus === 'pending_communication') {
      items.push({
        id: 'confirm-comm',
        icon: 'bell',
        text: t('todo.confirmCommunicated') || 'Confirm Communicated',
        tooltip: t('todo.confirmCommunicated'),
        onClick: async () => { await confirmTodoAssignment(todoId); },
      });
    }
    if (todo.priority !== 'Done') {
      items.push({
        id: 'wip',
        icon: 'clock',
        text: todo.status === 'WIP' ? (t('todo.clearInProgress') || 'Clear In Progress') : (t('todo.markInProgress') || 'Mark In Progress'),
        tooltip: t('todo.toggleInProgressTooltip'),
        onClick: async () => { await toggleTodoWipById(todoId); },
      });
      items.push({
        id: 'wont-do',
        icon: 'ban',
        text: isWontDo ? (t('todo.clearWontDo') || "Clear Won't Do") : (t('todo.markWontDo') || "Won't Do"),
        tooltip: t('todo.markWontDoTooltip') || "Mark this task as won't do",
        onClick: async () => { await setTodoQuickStatus(todoId, isWontDo ? 'pending' : 'wont_do'); },
      });
    }
    if (todo.priority === 'Done') {
      const quad = getTodoQuadrant(todo);
      items.push({
        id: 'reopen',
        icon: 'undo',
        text: `${t('todo.reopenAs') || 'Reopen in'} ${quad}`,
        tooltip: t('todo.reopenAsTooltip'),
        onClick: async () => { await reopenTodoById(todoId, todo.originalPriority || 'Medium'); },
      });
    } else {
      items.push({
        id: 'done',
        icon: 'check',
        text: t('todo.setDone') || 'Set Done',
        tooltip: t('todo.setDoneTooltip'),
        onClick: async () => { await setTodoDoneById(todoId); },
      });
    }
    items.push({
      id: 'delete',
      icon: 'trash',
      text: t('todo.delete') || 'Delete',
      tooltip: t('todo.deleteTooltip'),
      danger: true,
      onClick: async () => { await deleteTodoById(todoId); },
    });
    openTodoContextMenuStore({
      pageX: e.pageX,
      pageY: e.pageY,
      items,
    });
    return false;
  }
  return false;
}

async function updateTodoLinkedNote(
  todo: BoardTodoRecord | null | undefined,
  newTitle: string,
  newPriority: string,
  originalPriority = '',
  newStatus = ''
): Promise<void> {
  if (!todo?.noteId) return;
  const linkedNote = getNoteById(todo.noteId);
  if (!linkedNote?.path) return;
  try {
   let html = await StorageAPI.readNoteContent(linkedNote.path);
   html = updateNoteTodoMarkerInHTML(html, todo.noteTodoMarkerId || todo.id, newTitle, newPriority, originalPriority, newStatus);
   await StorageAPI.writeNoteContent(linkedNote.path, html);
   await withOpenNote({ path: linkedNote.path }, () => {
     if (!currentNote) return;
     changeNote(currentNote, {
       originalHTML: html,
       mainHTML: new DOMParser().parseFromString(html, 'text/html').querySelector('main')?.innerHTML || currentNote.mainHTML,
     });
     syncPreview();
     const ta = getMainEditorElement();
     if (ta) {
        if (ta.contentEditable === 'true') {
          const marker = ta.querySelector(`[data-todo-id="${todo.noteTodoMarkerId || todo.id}"]`);
          if (marker) {
            marker.setAttribute('data-todo-priority', newPriority);
            if (originalPriority) marker.setAttribute('data-todo-original-priority', originalPriority);
            else marker.removeAttribute('data-todo-original-priority');
            if (newStatus) marker.setAttribute('data-todo-status', newStatus);
            else marker.removeAttribute('data-todo-status');
            ta.dispatchEvent(new Event('input', { bubbles: true }));
          }
        } else {
          const taText = ta as unknown as HTMLTextAreaElement;
          const cursorStart = taText.selectionStart;
          const cursorEnd = taText.selectionEnd;
          taText.value = patchNoteSpanInText(taText.value, todo.noteTodoMarkerId || todo.id, {
            setAttr: {
              'data-todo-priority': newPriority,
              'data-todo-original-priority': originalPriority || todo.originalPriority || '',
              'data-todo-status': newStatus
            }
          });
          taText.selectionStart = cursorStart;
          taText.selectionEnd = cursorEnd;
        }
      }
      if (typeof renderInspectorPanel === 'function') {
        renderInspectorPanel().catch((err: unknown) => console.warn('Could not re-render inspector panel', err));
      }
    });
    if (typeof notifyDailyReviewNoteChanged === 'function') {
      notifyDailyReviewNoteChanged(linkedNote.path, { todoId: todo.id });
    }
  } catch (e) {
   console.warn('Could not update note span', e);
  }
}

async function removeTodoFromAllNotes(
  todoId: string,
  fallbackTitle = 'todo',
  todoRef: BoardTodoRecord | null = null
): Promise<void> {
  if (typeof manifest === 'undefined' || !Array.isArray(manifest) || manifest.length === 0) return;

  const todo = todoRef || (typeof getTodoById === 'function' ? getTodoById(todoId) : null);
  // If todo is known and has no note associations at all, there are no note markers to remove
  if (todo && !todo.noteId && (!Array.isArray(todo.linkedNoteIds) || !todo.linkedNoteIds.length) && !todo.notePath) {
    return;
  }

  let notesToScan = manifest;
  if (todo && (todo.noteId || (Array.isArray(todo.linkedNoteIds) && todo.linkedNoteIds.length) || todo.notePath)) {
    const targetIds = new Set([todo.noteId, ...(todo.linkedNoteIds || [])].filter(Boolean));
    const targetPaths = new Set([todo.notePath].filter(Boolean));
    notesToScan = manifest.filter(entry => entry && (targetIds.has(entry.id) || targetPaths.has(entry.path)));
    if (notesToScan.length === 0) return;
  }

  const totalNotes = notesToScan.length;
  const chunkSize = Math.max(1, Math.ceil(totalNotes / 10));
  const steps: Array<{ label: string; percentage: number; duration: number; action: () => Promise<void> }> = [];
  const title = t('confirm.deleteTodoTitle') || 'Cleaning up note references...';

  for (let i = 0; i < totalNotes; i += chunkSize) {
    const chunk = notesToScan.slice(i, i + chunkSize);
    const percentage = Math.round(((i + chunk.length) / totalNotes) * 100);
    const label = (typeof t === 'function' && t('todo.scanningNotesProgress'))
      ? t('todo.scanningNotesProgress', { current: i + 1, total: totalNotes })
      : `Scanning notes ${i + 1} - ${Math.min(totalNotes, i + chunk.length)} of ${totalNotes}...`;

    steps.push({
      label: label,
      percentage: percentage,
      duration: 1,
      action: async () => {
        for (const entry of chunk) {
          if (!entry || !entry.path) continue;
          try {
            const html = await StorageAPI.readNoteContent(entry.path);
            if (!html || !html.includes(todoId)) continue;

            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');
            const marker = doc.querySelector(`[data-todo-id="${todoId}"]`);
            if (marker) {
              const textSpan = marker.querySelector('.note-todo-text');
              const todoText = (textSpan ? (textSpan.textContent || '').trim() : (marker.textContent || '').replace(/^todo urgency:\s*(?:High|Medium|Low|Q1|Q2|Q3|Q4|\s*)*/i, '').trim()) || fallbackTitle;
              const textNode = doc.createTextNode(todoText);
              marker.parentNode?.replaceChild(textNode, marker);

              const nextHtml = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
              await StorageAPI.writeNoteContent(entry.path, nextHtml);

              await withOpenNote({ path: entry.path }, () => {
                if (!currentNote) return;
                changeNote(currentNote, {
                  originalHTML: nextHtml,
                  mainHTML: doc.querySelector('main')?.innerHTML || currentNote.mainHTML,
                });

                const ta = getMainEditorElement();
                if (ta) {
                  const isRich = ta.contentEditable === 'true';
                  if (isRich) {
                    const editorMarker = ta.querySelector(`[data-todo-id="${todoId}"]`);
                    if (editorMarker) {
                      const editorTextSpan = editorMarker.querySelector('.note-todo-text');
                      const editorTodoText = (editorTextSpan ? (editorTextSpan.textContent || '').trim() : (editorMarker.textContent || '').replace(/^todo urgency:\s*(?:High|Medium|Low|Q1|Q2|Q3|Q4|\s*)*/i, '').trim()) || fallbackTitle;
                      const editorTextNode = document.createTextNode(editorTodoText);
                      editorMarker.parentNode?.replaceChild(editorTextNode, editorMarker);
                    }
                  } else {
                    const taText = ta as unknown as HTMLTextAreaElement;
                    const regex = new RegExp(`\\{todo:[a-zA-Z]+:${todoId}(?::[a-zA-Z]+)?\\|([^\\}]+)\\}`, 'g');
                    taText.value = taText.value.replace(regex, (_match: string, text: string) => text);
                  }
                  ta.dispatchEvent(new Event('input', { bubbles: true }));
                }
                if (typeof syncPreview === 'function') syncPreview();
                if (typeof renderInspectorPanel === 'function') {
                  renderInspectorPanel().catch((err: unknown) => console.warn('Could not re-render inspector panel', err));
                }
              });
            }
          } catch (err) {
            console.warn(`Failed to remove todo ${todoId} from note ${entry.path}:`, err);
          }
        }
      }
    });
  }

  if (totalNotes > 5 && typeof showProgressDialog === 'function') {
    await showProgressDialog(title, steps);
  } else {
    for (const step of steps) {
      if (step.action) await step.action();
    }
  }
}

async function deleteTodoById(todoId: string, { confirmDelete = true }: { confirmDelete?: boolean } = {}): Promise<boolean> {
  const todo = getTodoById(todoId);
  if (!todo) return false;
  if (confirmDelete) {
    const confirmed = await showConfirmDialog(t('confirm.deleteTodo', { name: todo.title || todo.id }), { isDanger: true, confirmLabel: t('todo.delete') || 'Delete' });
    if (!confirmed) return false;
  }
  
  // 1. Instantaneous UI dismissal & memory updates
  if (_todoOverlayFile === todoId) closeTodoOverlay();
  setTodos((todosManifest || []).filter(t => t && String(t.id) !== String(todoId)));

  // 2. Prune from planner events
  let plannerChanged = false;
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    plannerEvents.forEach(pe => {
      if (!pe) return;
      if (String(pe.todoId || '').trim() === String(todoId)) {
        changePlannerEvent(pe, { todoId: '' });
        if (pe.type === 'todo') changePlannerEvent(pe, { type: 'work' });
        plannerChanged = true;
      }
      if (Array.isArray(pe.linkedTodoIds) && pe.linkedTodoIds.includes(todoId)) {
        changePlannerEvent(pe, { linkedTodoIds: pe.linkedTodoIds.filter(id => id !== todoId) });
        plannerChanged = true;
      }
    });
  }

  // 3. Prune from chat attachments
  if (typeof AIChatController !== 'undefined' && typeof AIChatController.pruneTask === 'function') {
    AIChatController.pruneTask(todoId);
  }

  // 4. Instant UI refresh & feedback
  toast(t('common.todoDeleted'));
  if (typeof refreshTodoViews === 'function') refreshTodoViews();
  if (plannerChanged && typeof renderPlanner === 'function') renderPlanner();
  if (plannerChanged && typeof renderPlannerInspector === 'function') renderPlannerInspector();

  // 5. Broadcast deletion across windows
  if (typeof broadcastSync === 'function') {
    broadcastSync({ type: 'TODO_DELETED', todoId });
  }

  // 6. Persistence & background cleanup
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }
  await saveTodosManifest({ deletedIds: [todoId] });
  await removeTodoFromAllNotes(todoId, todo.title || 'todo', todo);

  return true;
}

async function setTodoDoneById(todoId: string): Promise<boolean> {
  const todo = getTodoById(todoId);
  if (!todo || todo.priority === 'Done') return false;
  const previousPriority = todo.priority;
  const previousStatus = todo.status || '';

  // Track blocked dependents before completing
  const dependents = (typeof TaskGraphEngine !== 'undefined') ? TaskGraphEngine.getDependents(todoId) : [];
  const previouslyBlockedMap = new Map<string, boolean>();
  dependents.forEach(dep => {
    previouslyBlockedMap.set(dep.id, TaskGraphEngine.isBlocked(dep.id));
  });

  await changeTodoPriority(todoId, 'Done');
  await updateTodoLinkedNote(todo, todo.title || '', 'Done', todo.originalPriority || previousPriority || '', previousStatus);
  await saveTodosManifest();

  const undoFn = async () => {
    const tObj = getTodoById(todoId);
    if (!tObj) return;
    const restorePri = tObj.originalPriority || previousPriority || (tObj.eisenhowerQuadrant || 'Q2');
    changeTodo(tObj, {
      priority: restorePri,
      status: previousStatus || '',
      modified: formatLocalDateValue(new Date()),
    });
    const deletedIds = TodoRecurrenceEngine.removeNext(tObj);
    await updateTodoLinkedNote(tObj, tObj.title || '', restorePri, tObj.originalPriority || '', 'Done');
    if (typeof saveTodosManifest === 'function') await saveTodosManifest({ deletedIds });
    if (typeof StateBus !== 'undefined') StateBus.emit(`todo:update:${tObj.id}`, { todo: tObj });
    if (typeof refreshTodoViews === 'function') refreshTodoViews();
    else if (typeof renderTodosBoard === 'function') renderTodosBoard();
  };

  toastAction(t('common.todoMarkedDone') || 'Task marked as completed', t('common.undo') || 'Undo', undoFn, 10000);

  // Check for newly unblocked tasks
  dependents.forEach(dep => {
    const wasBlocked = previouslyBlockedMap.get(dep.id);
    const isNowBlocked = TaskGraphEngine.isBlocked(dep.id);
    if (wasBlocked && !isNowBlocked) {
      toast(t('todo.unblockedToast', { title: getCleanTaskTitle(dep) }) || `"${getCleanTaskTitle(dep)}" is now ready to begin!`);
      if (typeof StateBus !== 'undefined') StateBus.emit('todo:unblocked', { todo: dep, unblockedBy: todo });
    }
  });

  if (typeof StateBus !== 'undefined') StateBus.emit('todo:completed', { todo });
  if (typeof refreshTodoViews === 'function') refreshTodoViews();
  return true;
}

async function reopenTodoById(todoId: string, newPriority = 'Medium'): Promise<boolean> {
  const todo = getTodoById(todoId);
  if (!todo) return false;
  await changeTodoPriority(todoId, newPriority);
  
  const targetQuad = (typeof EisenhowerUtils !== 'undefined') ? EisenhowerUtils.getQuadrant(todo) : 'Q2';
  changeTodo(todo, { eisenhowerQuadrant: targetQuad });
  
  await updateTodoLinkedNote(todo, todo.title || '', newPriority, '', todo.status || '');
  await saveTodosManifest();
  toast(t('common.todoReopened', { priority: t(`todo.${newPriority.toLowerCase()}`) }));
  if (typeof refreshTodoViews === 'function') refreshTodoViews();
  return true;
}

async function toggleTodoWipById(todoId: string): Promise<boolean> {
  const todo = getTodoById(todoId);
  if (!todo || todo.priority === 'Done') return false;
  const previousPriority = todo.priority;
  const nextStatus = (todo.status || '') === 'WIP' ? '' : 'WIP';
  await changeTodoStatus(todoId, nextStatus);
  await updateTodoLinkedNote(todo, todo.title || '', todo.priority || '', todo.originalPriority || previousPriority || '', todo.status || '');
  await saveTodosManifest();
  toast(nextStatus === 'WIP' ? t('todo.markInProgress') : t('todo.clearInProgress'));
  if (typeof refreshTodoViews === 'function') refreshTodoViews();
  return true;
}

async function openTodoOverlayInEditMode(todoId: string): Promise<void> {
  await openTodoOverlay(todoId, { edit: true });
}

// ═══ Todos Board Drag & Drop ═══
let _draggingTodoId: string | null = null;

function updateNewTodoPinColor(priorityValue: string): void {
  newTodoDraftRepository.set('priority', String(priorityValue || ''));
}
tbWin().updateNewTodoPinColor = updateNewTodoPinColor;

async function populateTodoWorkstreamDropdown(selectedWorkstream = ''): Promise<void> {
  let wsOptions = (typeof getKnownWorkstreamsList === 'function')
    ? getKnownWorkstreamsList()
    : [];

  const currentWs = String(selectedWorkstream || '').trim();
  const matchedOpt = currentWs ? wsOptions.find(w => w.toLowerCase() === currentWs.toLowerCase()) : null;
  if (currentWs && !matchedOpt) {
    wsOptions = [currentWs, ...wsOptions];
  }

  const value = matchedOpt || currentWs;
  _todoModalInitialWorkstream = value;
  setTodoEditorUi({ workstreamOptions: Array.from(new Set(wsOptions)), workstream: value });
}
tbWin().populateTodoWorkstreamDropdown = populateTodoWorkstreamDropdown;

async function openNewTodoDialog(options: NewTodoDialogOptions = {}): Promise<void> {
  if (hasDialogWindow('todo-edit-overlay') && !(await closeDialogWindow('todo-edit-overlay'))) return;
  if (typeof removeEisenhowerDraftDot === 'function') removeEisenhowerDraftDot();
  const {
    priority = 'Medium',
    ownerId = 'me',
    owner = '',
    askedById = '',
    askedBy = '',
    focusTitle = true,
    eisenhowerQuadrant = null,
    eisenhowerX = null,
    eisenhowerY = null,
    title = '',
    context = '',
    dueDate = '',
    workstream = '',
    onCreated = null, // called with the task once it is saved, not if the dialog is cancelled
  } = options;
  _todoModalOnCreated = onCreated;

  _todoModalQuadrant = eisenhowerQuadrant || (priority && ['Q1','Q2','Q3','Q4'].includes(priority) ? priority : 'Q2');
  if (typeof eisenhowerX === 'number' && typeof eisenhowerY === 'number') {
    _todoModalEisenhowerX = eisenhowerX;
    _todoModalEisenhowerY = eisenhowerY;
  } else {
    const defCoords = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getDefaultCoordsForQuadrant)
      ? EisenhowerUtils.getDefaultCoordsForQuadrant(_todoModalQuadrant === 'Done' ? 'Q2' : _todoModalQuadrant, 'new_todo')
      : { x: 25, y: 25 };
    _todoModalEisenhowerX = defCoords.x;
    _todoModalEisenhowerY = defCoords.y;
  }

  _todoModalDependsOn = [];
  _todoModalDelegatedDate = options.delegatedDate || '';
  _todoModalUpdates = [];
  _todoModalChecklistTodo = null;
  _selectedMergeCandidateId = null;
  setTodoEditorUi({
    ..._blankTodoEditorForm(),
    zIndex: _computeTodoOverlayZIndex(),
    title,
    quadrant: _todoModalQuadrant,
    context,
    isExistingTodo: false,
  });
  _setTodoOverlayOpen('todoEdit', true);
  setTodoOverlayBusy(false);

  if (focusTitle) enableTodoModalTitleEdit();

  await populateTodoWorkstreamDropdown(workstream);

  updateTodoDueDateDisplay(/^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : '');
  setTodoModalStatus('pending');

  if (typeof populateCollaboratorPicker === 'function') {
    populateCollaboratorPicker('todo-edit-owner-picker', ownerId || owner || 'me', {
      allowEmpty: false,
      includeMe: true,
      createOnType: true,
    });
    populateCollaboratorPicker('todo-edit-asked-by-picker', askedById || askedBy || '', {
      allowEmpty: true,
      includeMe: true,
      createOnType: true,
      placeholder: t('todo.askedByPlaceholder') || 'Select requester...',
    });
  }

  renderTodoDepends('');
  renderTodoUpdatesInModal();
}

function enableTodoModalTitleEdit(): void {
  setTodoEditorUi({ isTitleEditing: true });
  const titleInp = getTodoEditorRefs().titleInput;
  if (!titleInp) return;
  // React may not have shown the overlay yet: focus again once it has.
  titleInp.focus();
  const len = String(getTodoEditorUi().title || '').length;
  try { titleInp.setSelectionRange(len, len); } catch (e) {}
  setTimeout(() => {
    if (titleInp.ownerDocument.activeElement !== titleInp) {
      titleInp.focus();
      const curLen = String(getTodoEditorUi().title || '').length;
      try { titleInp.setSelectionRange(curLen, curLen); } catch (e) {}
    }
  }, 0);
}
tbWin().enableTodoModalTitleEdit = enableTodoModalTitleEdit;

function finishTodoModalTitleEdit(): void {
  setTodoEditorUi({ isTitleEditing: false });
}
tbWin().finishTodoModalTitleEdit = finishTodoModalTitleEdit;

// ═══ Todo Overlay Edit Mode & Interactive Matrix Picker ═══
let _todoOverlayPriority: string | null = null;
let _todoModalStatus: TodoEditorStatus = 'pending';
let _todoModalDueDate = '';
let _todoModalEisenhowerX = 50;
let _todoModalEisenhowerY = 50;
let _todoModalQuadrant = 'Q2';

let _todoModalInitialWorkstream = '';
let _todoModalChecklistTodo: BoardTodoRecord | null = null;
let _todoModalOnCreated: ((todo: BoardTodoRecord) => void) | null = null;

// ═══ Todo editor state ═══
// React renders #todo-edit-overlay and #todo-matrix-picker-overlay (src/components/todo-editor/)
// from the store in src/store/todosOverlaysStore.ts. Whether each is open: `overlaysRepository`.
function _todoEditorStore(): TodoEditorStoreBridge | null {
  return (typeof window !== 'undefined' && tbWin().__secretaryTodoEditor) || null;
}

function getTodoEditorUi(): Partial<TodoEditorState> {
  const store = _todoEditorStore();
  return store ? store.get() : {};
}
tbWin().getTodoEditorUi = getTodoEditorUi;

function setTodoEditorUi(patch: Partial<TodoEditorState>): void {
  const store = _todoEditorStore();
  if (store) store.update(patch);
}

function setTodoMatrixPickerUi(patch: Partial<TodoMatrixPickerState>): void {
  const store = _todoEditorStore();
  if (store) store.updateMatrixPicker(patch);
}

function _setTodoOverlayOpen(key: 'todoEdit' | 'todoMatrixPicker', isOpen: boolean): void {
  if (overlaysRepository.get(key) !== isOpen) overlaysRepository.set(key, isOpen);
}

function isTodoEditOverlayOpen(): boolean {
  return Boolean(overlaysRepository.get('todoEdit'));
}
tbWin().isTodoEditOverlayOpen = isTodoEditOverlayOpen;

/** Form fields as they are when the editor opens, before the task's own values. */
function _blankTodoEditorForm(): Partial<TodoEditorState> {
  return {
    isBusy: false,
    isTitleEditing: false,
    isStatusComboOpen: false,
    checklist: [],
    checklistProgress: '',
    newChecklistText: '',
    isRecurrenceEnabled: false,
    recurrenceFreq: 'weekly',
    updateText: '',
    assocNotesQuery: '',
    isAssocNotesListOpen: false,
    assocNoteChips: [],
    assocNoteOptions: [],
    dependsQuery: '',
    isDependsListOpen: false,
    isMergePanelOpen: false,
    mergeQuery: '',
    mergeCandidates: [],
    mergePreview: null,
  };
}

/** Above the note editor or the planner's dialog when the todo editor opens from them. */
function _computeTodoOverlayZIndex(): string {
  const noteOverlayVisible = isNoteEditOverlayOpen();
  const noteOverlay = getNoteEditOverlayElement();
  const noteZ = noteOverlayVisible && noteOverlay
    ? (parseInt(noteOverlay.style.zIndex || window.getComputedStyle(noteOverlay).zIndex || '1000', 10) || 1000)
    : (noteOverlayVisible ? 1000 : 0);
  const plannerVisible = isPlannerDynamicModalOpen();
  if (noteOverlayVisible) return String(Math.max(noteZ + 50, 4000));
  if (plannerVisible) return '3000';
  return '1001';
}

function setTodoOverlayBusy(isBusy: boolean, state = 'saving'): void {
  setTodoEditorUi({ isBusy: !!isBusy, busyState: state });
  // The owner and requester pickers are built by populateCollaboratorPicker (js/app-overlay.js).
  const refs = getTodoEditorRefs();
  [refs.ownerPicker, refs.askedByPicker].forEach(picker => {
    if (!picker) return;
    picker.querySelectorAll('button, input, select, textarea').forEach(el => {
      if ('disabled' in el) (el as HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).disabled = !!isBusy;
    });
  });
}

function getEisenhowerQuadrantLabel(quad: string): string {
  const q = String(quad || 'Q2').toUpperCase();
  if (q === 'Q1') return 'Q1 - Do First';
  if (q === 'Q2') return 'Q2 - Schedule';
  if (q === 'Q3') return 'Q3 - Delegate';
  if (q === 'Q4') return 'Q4 - Eliminate';
  if (q === 'DONE') return 'Done';
  return q;
}

function updateTodoDueDateDisplay(dateStr: string): void {
  _todoModalDueDate = dateStr || '';
  setTodoEditorUi({ dueDate: _todoModalDueDate });
}

function triggerTodoDatePicker(): void {
  const dueInp = getTodoEditorRefs().dueDateInput;
  if (dueInp) {
    if (typeof dueInp.showPicker === 'function') {
      try { dueInp.showPicker(); } catch (e) { dueInp.focus(); }
    } else {
      dueInp.focus();
      dueInp.click();
    }
  }
}

function onTodoDueDateChanged(val: string): void {
  updateTodoDueDateDisplay(val);
}

function clearTodoDueDate(): void {
  updateTodoDueDateDisplay('');
}

function getTodoStatusIconSvg(status: string, size = 14): string {
  const s = String(status || 'pending').toLowerCase();
  if (s === 'wip') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none"/></svg>`;
  }
  if (s === 'done') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
  }
  if (s === 'wont_do') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
}
tbWin().getTodoStatusIconSvg = getTodoStatusIconSvg;

function openTodoStatusCombo(): void {
  setTodoEditorUi({ isStatusComboOpen: true });
}
tbWin().openTodoStatusCombo = openTodoStatusCombo;

function closeTodoStatusCombo(): void {
  setTodoEditorUi({ isStatusComboOpen: false });
}
tbWin().closeTodoStatusCombo = closeTodoStatusCombo;

function toggleTodoStatusCombo(event?: Event): void {
  if (event) event.stopPropagation();
  if (getTodoEditorUi().isStatusComboOpen) {
    closeTodoStatusCombo();
  } else {
    openTodoStatusCombo();
  }
}
tbWin().toggleTodoStatusCombo = toggleTodoStatusCombo;

function selectTodoModalStatus(status: TodoEditorStatus): void {
  setTodoModalStatus(status);
  closeTodoStatusCombo();
}
tbWin().selectTodoModalStatus = selectTodoModalStatus;

function setTodoModalStatus(status: TodoEditorStatus | string): void {
  _todoModalStatus = (status || 'pending') as TodoEditorStatus;
  const patch: Partial<TodoEditorState> = { status: _todoModalStatus };
  if (_todoModalStatus === 'done') {
    patch.quadrant = 'Done';
  } else if (getTodoEditorUi().quadrant === 'Done') {
    patch.quadrant = _todoModalQuadrant && _todoModalQuadrant !== 'Done' ? _todoModalQuadrant : 'Q2';
  }
  setTodoEditorUi(patch);
}

function onTodoModalQuadrantChanged(val: string): void {
  _todoModalQuadrant = val;
  setTodoEditorUi({ quadrant: val });
  if (val === 'Done') {
    setTodoModalStatus('done');
  } else {
    if (_todoModalStatus === 'done') {
      setTodoModalStatus('pending');
    }
    if (['Q1', 'Q2', 'Q3', 'Q4'].includes(val) && typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getDefaultCoordsForQuadrant) {
      const def = EisenhowerUtils.getDefaultCoordsForQuadrant(val, _todoOverlayFile || 'temp');
      _todoModalEisenhowerX = def.x;
      _todoModalEisenhowerY = def.y;
    }
  }
}

// ── Associated notes on a task (mirrors the bloc modal's linked-notes UI) ──
function _todoAssocNotesTodo(): BoardTodoRecord | null | undefined {
  return _todoOverlayFile ? getTodoById(_todoOverlayFile) : null;
}

function _findTodoAssocNote(noteId: string): BoardNoteRecord | undefined {
  return (typeof getNoteById === 'function') ? getNoteById(noteId) : (manifest || []).find(n => n.id === noteId);
}

function renderTodoAssocNotes(query = ''): void {
  const todo = _todoAssocNotesTodo();
  const ids = (todo && Array.isArray(todo.linkedNoteIds)) ? todo.linkedNoteIds.slice() : [];
  const primary = String(todo?.noteId || '').trim();

  // Chips: the task's primary/origin note (not removable here) followed by associated notes.
  const chipIds: string[] = [];
  if (primary) chipIds.push(primary);
  ids.forEach(id => { if (id && !chipIds.includes(id)) chipIds.push(id); });

  const assocNoteChips: TodoEditorNoteChip[] = [];
  chipIds.forEach(noteId => {
    const note = _findTodoAssocNote(noteId);
    if (!note) return;
    assocNoteChips.push({ noteId, title: note.title || 'Untitled', date: note.date || '', isPrimary: noteId === primary });
  });

  const fl = String(query || '').toLowerCase().trim();
  const taken = new Set(chipIds);
  const assocNoteOptions: TodoEditorNoteOption[] = (manifest || [])
    .filter((n): n is BoardNoteRecord & { id: string } => Boolean(n && n.id && !taken.has(n.id)))
    .filter(n => !fl || (n.title || '').toLowerCase().includes(fl))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .slice(0, 50)
    .map(n => ({ id: n.id, title: n.title || 'Untitled', date: n.date || '' }));

  setTodoEditorUi({ assocNoteChips, assocNoteOptions });
}
tbWin().renderTodoAssocNotes = renderTodoAssocNotes;

function openTodoAssocNote(noteId: string): void {
  const note = _findTodoAssocNote(noteId);
  if (note && note.path && typeof openNoteOverlay === 'function') void openNoteOverlay(note.path);
}
tbWin().openTodoAssocNote = openTodoAssocNote;

async function removeTodoAssocNote(noteId: string): Promise<void> {
  const tdo = _todoAssocNotesTodo();
  if (!tdo || !Array.isArray(tdo.linkedNoteIds)) return;
  changeTodo(tdo, { linkedNoteIds: tdo.linkedNoteIds.filter(x => x !== noteId) });
  await saveTodosManifest();
  renderTodoAssocNotes(getTodoEditorUi().assocNotesQuery || '');
}
tbWin().removeTodoAssocNote = removeTodoAssocNote;

async function addTodoAssocNote(noteId: string): Promise<void> {
  const tdo = _todoAssocNotesTodo();
  if (!tdo) return;
  const linkedNoteIds = Array.isArray(tdo.linkedNoteIds) ? tdo.linkedNoteIds : [];
  if (!linkedNoteIds.includes(noteId)) changeTodo(tdo, { linkedNoteIds: [...linkedNoteIds, noteId] });
  await saveTodosManifest();
  setTodoEditorUi({ assocNotesQuery: '', isAssocNotesListOpen: false });
  renderTodoAssocNotes('');
}
tbWin().addTodoAssocNote = addTodoAssocNote;

function showTodoAssocNotesDropdown(): void {
  setTodoEditorUi({ isAssocNotesListOpen: true });
  renderTodoAssocNotes(getTodoEditorUi().assocNotesQuery || '');
}
tbWin().showTodoAssocNotesDropdown = showTodoAssocNotesDropdown;

function filterTodoAssocNotes(): void {
  renderTodoAssocNotes(getTodoEditorUi().assocNotesQuery || '');
}
tbWin().filterTodoAssocNotes = filterTodoAssocNotes;

// Close the associate-notes and prerequisites dropdowns when clicking outside them.
document.addEventListener('mousedown', (e: MouseEvent) => {
  const ui = getTodoEditorUi();
  if (!ui.isAssocNotesListOpen && !ui.isDependsListOpen) return;
  const targetEl = e.target as Element | null;
  const inside = (selector: string): boolean => Boolean(targetEl && targetEl.closest && targetEl.closest(selector));
  const patch: Partial<TodoEditorState> = {};
  if (ui.isAssocNotesListOpen && !inside('#todo-edit-assoc-notes-search, #todo-edit-assoc-notes-list')) {
    patch.isAssocNotesListOpen = false;
  }
  if (ui.isDependsListOpen && !inside('#todo-edit-depends-search, #todo-edit-depends-list')) {
    patch.isDependsListOpen = false;
  }
  if (Object.keys(patch).length > 0) setTodoEditorUi(patch);
});

function renderTodoDepends(query = ''): void {
  const currentTodoId = _todoOverlayFile || '';
  const quadInfo = (todo: BoardTodoRecord) => {
    const quad = (typeof getTodoQuadrant === 'function') ? getTodoQuadrant(todo) : (todo.eisenhowerQuadrant || 'Q2');
    const quadMeta = (typeof getQuadrantMeta === 'function') ? getQuadrantMeta(quad) : { color: '#6366f1' };
    return { quad, color: quadMeta.color };
  };

  const dependsChips: TodoEditorDependsChip[] = [];
  _todoModalDependsOn.forEach(depId => {
    const depTodo = (typeof getTodoById === 'function') ? getTodoById(depId) : (todosManifest || []).find(t => t.id === depId);
    if (!depTodo) return;
    const { quad, color } = quadInfo(depTodo);
    dependsChips.push({ id: depId, title: getCleanTaskTitle(depTodo), quadrant: quad, color, isDone: depTodo.priority === 'Done' });
  });

  const fl = String(query || '').toLowerCase().trim();
  const taken = new Set(_todoModalDependsOn);
  if (currentTodoId) taken.add(currentTodoId);

  const dependsOptions: TodoEditorDependsOption[] = (todosManifest || [])
    .filter(t => t && t.id && !taken.has(t.id) && (typeof isUserTask === 'function' ? isUserTask(t) : true))
    .filter(t => !fl || getCleanTaskTitle(t).toLowerCase().includes(fl))
    .filter(t => {
      if (!currentTodoId) return true;
      return typeof TaskGraphEngine !== 'undefined' ? Boolean(TaskGraphEngine.validateNoCircularDependency(currentTodoId, t.id)) : true;
    })
    .slice(0, 30)
    .map(cand => {
      const { quad, color } = quadInfo(cand);
      return { id: cand.id, title: getCleanTaskTitle(cand), quadrant: quad, color, priority: cand.priority || 'Medium' };
    });

  setTodoEditorUi({ dependsChips, dependsOptions });
}
tbWin().renderTodoDepends = renderTodoDepends;

function addTodoDependency(todoId: string): void {
  if (!_todoModalDependsOn.includes(todoId)) {
    _todoModalDependsOn.push(todoId);
  }
  setTodoEditorUi({ dependsQuery: '', isDependsListOpen: false });
  renderTodoDepends('');
}
tbWin().addTodoDependency = addTodoDependency;

function removeTodoDependency(todoId: string): void {
  _todoModalDependsOn = _todoModalDependsOn.filter(x => x !== todoId);
  renderTodoDepends(getTodoEditorUi().dependsQuery || '');
}
tbWin().removeTodoDependency = removeTodoDependency;

function showTodoDependsDropdown(): void {
  setTodoEditorUi({ isDependsListOpen: true });
  renderTodoDepends(getTodoEditorUi().dependsQuery || '');
}
tbWin().showTodoDependsDropdown = showTodoDependsDropdown;

function filterTodoDepends(): void {
  renderTodoDepends(getTodoEditorUi().dependsQuery || '');
}
tbWin().filterTodoDepends = filterTodoDepends;

function handleTodoDependsSearchKeydown(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    setTodoEditorUi({ isDependsListOpen: true });
    // Once React has shown the list.
    setTimeout(() => {
      const firstItem = getTodoEditorRefs().dependsList?.querySelector<HTMLElement>('.planner-dropdown-item');
      if (firstItem) {
        firstItem.focus();
        firstItem.scrollIntoView({ block: 'nearest' });
      }
    }, 0);
  } else if (e.key === 'Escape') {
    setTodoEditorUi({ isDependsListOpen: false });
  }
}
tbWin().handleTodoDependsSearchKeydown = handleTodoDependsSearchKeydown;

interface TodoModalFieldsSnapshot {
  title: string;
  context: string;
  workstream: string;
  isRecurrenceEnabled: boolean;
  recurrenceFreq: string;
  shownQuadrant: string;
  quadrant: string;
  x: number;
  y: number;
  status: TodoEditorStatus;
  dueDate: string;
  delegatedDate: string;
  dependsOn: string[];
  updates: BoardTodoUpdate[];
  owner: string;
  askedBy: string;
}

// The editable fields as the task had them when the editor showed them last.
let _todoModalShownFields: TodoModalFieldsSnapshot | null = null;

/** The fields of the todo editor that are saved with the Save button. */
function _readTodoModalFields(): TodoModalFieldsSnapshot {
  const ui = getTodoEditorUi();
  const readPicker = (id: string) => (typeof readCollaboratorPicker === 'function' ? readCollaboratorPicker(id) : '');
  return JSON.parse(JSON.stringify({
    title: ui.title || '',
    context: ui.context || '',
    workstream: ui.workstream || '',
    isRecurrenceEnabled: !!ui.isRecurrenceEnabled,
    recurrenceFreq: ui.recurrenceFreq || '',
    shownQuadrant: ui.quadrant || '',
    quadrant: _todoModalQuadrant,
    x: _todoModalEisenhowerX,
    y: _todoModalEisenhowerY,
    status: _todoModalStatus,
    dueDate: _todoModalDueDate,
    delegatedDate: _todoModalDelegatedDate,
    dependsOn: _todoModalDependsOn,
    updates: _todoModalUpdates,
    owner: readPicker('todo-edit-owner-picker'),
    askedBy: readPicker('todo-edit-asked-by-picker'),
  })) as TodoModalFieldsSnapshot;
}

function _showTodoModalFields(fields: TodoModalFieldsSnapshot): void {
  _todoModalQuadrant = fields.quadrant;
  _todoModalEisenhowerX = fields.x;
  _todoModalEisenhowerY = fields.y;
  _todoModalStatus = fields.status;
  _todoModalDelegatedDate = fields.delegatedDate;
  _todoModalDependsOn = fields.dependsOn;
  _todoModalUpdates = fields.updates;
  updateTodoDueDateDisplay(fields.dueDate);
  const { title, context, workstream, isRecurrenceEnabled, recurrenceFreq, shownQuadrant, status } = fields;
  setTodoEditorUi({ title, context, workstream, isRecurrenceEnabled, recurrenceFreq, quadrant: shownQuadrant, status });
  _populateTodoModalPickers(fields.owner, fields.askedBy);
}

function _populateTodoModalPickers(owner: string, askedBy: string): void {
  if (typeof populateCollaboratorPicker !== 'function') return;
  populateCollaboratorPicker('todo-edit-owner-picker', owner, {
    allowEmpty: false,
    includeMe: true,
    createOnType: true,
  });
  populateCollaboratorPicker('todo-edit-asked-by-picker', askedBy, {
    allowEmpty: true,
    includeMe: true,
    createOnType: true,
    placeholder: t('todo.askedByPlaceholder') || 'Select requester...',
  });
}

async function openTodoOverlay(todoId: string, _maybeOptions: Record<string, unknown> = {}): Promise<void> {
  if (typeof document === 'undefined' || !document) return;
  closeTodoContextMenu();
  const todo = getTodoById(todoId);
  if (!todo) { toast(t('common.todoNotFound'), true); return; }
  if (hasDialogWindow('todo-edit-overlay')) {
    if (_todoOverlayFile !== todoId) {
      if (!(await closeDialogWindow('todo-edit-overlay'))) return;
    } else if (!_maybeOptions.isRefresh) focusDialogWindow('todo-edit-overlay');
  }
  // refreshTodoViews() reopens the open task: keep what is being typed and all unsaved edits.
  const current = getTodoEditorUi();
  const isRefresh = _todoOverlayFile === todoId && isTodoEditOverlayOpen();
  const drafts: Partial<TodoEditorState> = isRefresh
    ? { newChecklistText: current.newChecklistText, updateText: current.updateText, isTitleEditing: current.isTitleEditing }
    : {};
  const edited = isRefresh && _todoModalShownFields ? _readTodoModalFields() : null;
  _todoOverlayFile = todoId;
  _todoOverlayPriority = todo.priority || null;
  _todoModalQuadrant = todo.priority === 'Done' ? 'Done' : (getTodoQuadrant(todo) || 'Q2');
  if (typeof todo.eisenhowerX === 'number' && typeof todo.eisenhowerY === 'number') {
    _todoModalEisenhowerX = todo.eisenhowerX;
    _todoModalEisenhowerY = todo.eisenhowerY;
  } else {
    const defCoords = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getDefaultCoordsForQuadrant)
      ? EisenhowerUtils.getDefaultCoordsForQuadrant(_todoModalQuadrant === 'Done' ? 'Q2' : _todoModalQuadrant, todo.id)
      : { x: 25, y: 25 };
    _todoModalEisenhowerX = defCoords.x;
    _todoModalEisenhowerY = defCoords.y;
  }
  _todoModalDependsOn = Array.isArray(todo.depends_on) ? [...todo.depends_on] : [];

  const isDone = todo.priority === 'Done';
  const isWontDo = typeof isTodoWontDo === 'function' ? isTodoWontDo(todo) : (todo.status === 'wont_do');
  const isWip = isTodoWip(todo);

  _todoModalDelegatedDate = todo.delegatedDate || '';
  _todoModalUpdates = Array.isArray(todo.updates) ? JSON.parse(JSON.stringify(todo.updates)) : [];
  _selectedMergeCandidateId = null;
  setTodoEditorUi({
    ..._blankTodoEditorForm(),
    zIndex: _computeTodoOverlayZIndex(),
    title: getCleanTaskTitle(todo),
    quadrant: _todoModalQuadrant,
    context: todo.context || '',
    isRecurrenceEnabled: !!(todo.recurrence && todo.recurrence.enabled),
    recurrenceFreq: todo.recurrence?.freq || 'weekly',
    isExistingTodo: true,
    ...drafts,
  });

  const currentWorkstream = todo.workstream || (Array.isArray(todo.major_topic_tags) && todo.major_topic_tags[0]) || '';
  void populateTodoWorkstreamDropdown(currentWorkstream); // not awaited: a second refresh must not see half of the fields

  updateTodoDueDateDisplay(todo.dueDate || '');
  setTodoModalStatus(isDone ? 'done' : isWontDo ? 'wont_do' : isWip ? 'wip' : 'pending');

  _populateTodoModalPickers(todo.ownerId || todo.owner || 'me', todo.askedById || todo.askedBy || '');

  const shownBefore = _todoModalShownFields;
  _todoModalShownFields = _readTodoModalFields();
  if (edited && shownBefore && typeof mergeEdits === 'function') {
    _showTodoModalFields(mergeEdits(shownBefore, edited, _todoModalShownFields));
  }

  renderTodoAssocNotes('');
  renderTodoDepends('');
  renderTodoChecklistInModal(todo);
  renderTodoUpdatesInModal();

  _setTodoOverlayOpen('todoEdit', true);
  setTodoOverlayBusy(false);
}

function renderTodoChecklistInModal(todo: BoardTodoRecord | null | undefined): void {
  _todoModalChecklistTodo = todo || null;
  const list = Array.isArray(todo?.checklist) ? todo.checklist : [];
  const progress = typeof TodoChecklistEngine !== 'undefined' ? TodoChecklistEngine.getProgress(todo) : { total: 0, completed: 0, text: '0/0' };
  setTodoEditorUi({
    checklist: list.map((item, idx) => ({ id: String(item.id ?? `item-${idx}`), text: item.text || '', done: !!item.done })),
    checklistProgress: progress.total > 0 ? progress.text : '',
  });
}
tbWin().renderTodoChecklistInModal = renderTodoChecklistInModal;

function toggleTodoChecklistItemFromUI(itemId: string, done: boolean): void {
  const todo = _todoModalChecklistTodo;
  if (!todo || typeof TodoChecklistEngine === 'undefined') return;
  TodoChecklistEngine.toggleItem(todo.id, itemId, !!done);
  renderTodoChecklistInModal(todo);
}
tbWin().toggleTodoChecklistItemFromUI = toggleTodoChecklistItemFromUI;

function removeTodoChecklistItemFromUI(itemId: string): void {
  const todo = _todoModalChecklistTodo;
  if (!todo || typeof TodoChecklistEngine === 'undefined') return;
  TodoChecklistEngine.removeItem(todo.id, itemId);
  renderTodoChecklistInModal(todo);
}
tbWin().removeTodoChecklistItemFromUI = removeTodoChecklistItemFromUI;

function addTodoChecklistItemFromUI(): void {
  const text = String(getTodoEditorUi().newChecklistText || '').trim();
  if (!text || !_todoOverlayFile) return;
  if (typeof TodoChecklistEngine !== 'undefined') {
    TodoChecklistEngine.addItem(_todoOverlayFile, text);
    setTodoEditorUi({ newChecklistText: '' });
    const todo = getTodoById(_todoOverlayFile);
    if (todo) renderTodoChecklistInModal(todo);
  }
}
tbWin().addTodoChecklistItemFromUI = addTodoChecklistItemFromUI;

function onTodoRecurrenceToggle(enabled: boolean): void {
  setTodoEditorUi({ isRecurrenceEnabled: !!enabled });
}
tbWin().onTodoRecurrenceToggle = onTodoRecurrenceToggle;

async function markTodoDoneFromOverlay(): Promise<void> {
  if (!_todoOverlayFile) return;
  const todoId = _todoOverlayFile;
  const success = await setTodoDoneById(todoId);
  if (success) closeTodoOverlay();
}

async function toggleWipFromOverlay(): Promise<void> {
  if (!_todoOverlayFile) return;
  const todoId = _todoOverlayFile;
  await toggleTodoWipById(todoId);
  if (_todoOverlayFile === todoId) await openTodoOverlay(todoId);
}

async function reopenTodoFromOverlay(): Promise<void> {
  if (!_todoOverlayFile) return;
  const todoId = _todoOverlayFile;
  const success = await reopenTodoById(todoId, 'Q2');
  if (success && _todoOverlayFile === todoId) await openTodoOverlay(todoId);
}

async function deleteTodoFromOverlay(): Promise<void> {
  if (!_todoOverlayFile) return;
  const todoId = _todoOverlayFile;
  await deleteTodoById(todoId);
}

function enterTodoEditMode(): void {
  // Direct edit mode is always active.
}

async function saveTodoFromOverlay(): Promise<void> {
  const ui = getTodoEditorUi();
  const editorRefs = getTodoEditorRefs();
  const ownerPicker = editorRefs.ownerPicker;
  const askedByPicker = editorRefs.askedByPicker;

  const rawTitleVal = String(ui.title || '').trim();
  const titleVal = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(rawTitleVal) : rawTitleVal;
  if (!titleVal) {
    toast(t('common.titleRequired') || 'Title is required', true);
    editorRefs.titleInput?.focus();
    return;
  }

  setTodoOverlayBusy(true);
  try {
    const selectedQuad = ui.quadrant || 'Q2';
    const selectedWs = String(ui.workstream || '').trim();
    const contextVal = ui.context || '';
    const recurrence = ui.isRecurrenceEnabled
      ? { enabled: true, freq: ui.recurrenceFreq || 'weekly', interval: (_todoOverlayFile && getTodoById(_todoOverlayFile)?.recurrence?.interval) || 1 }
      : null;
    const delegatedDateVal = ui.delegatedDate || '';
    const isDone = _todoModalStatus === 'done' || selectedQuad === 'Done';
    const isWontDo = _todoModalStatus === 'wont_do';
    const isWip = _todoModalStatus === 'wip' && !isDone && !isWontDo;

    const finalPriority = isDone ? 'Done' : (selectedQuad === 'Done' ? 'Q2' : selectedQuad);
    const finalQuad = isDone ? (selectedQuad !== 'Done' ? selectedQuad : (/^Q[1-4]$/.test(_todoModalQuadrant) ? _todoModalQuadrant : 'Q2')) : finalPriority;

    if (_todoOverlayFile) {
      const todo = getTodoById(_todoOverlayFile);
      if (!todo) return;
      const previousPriority = todo.priority;
      const previousStatus = todo.status || '';

      changeTodo(todo, { title: titleVal, priority: finalPriority, eisenhowerQuadrant: finalQuad });
      if (typeof _todoModalEisenhowerX === 'number') changeTodo(todo, { eisenhowerX: _todoModalEisenhowerX });
      if (typeof _todoModalEisenhowerY === 'number') changeTodo(todo, { eisenhowerY: _todoModalEisenhowerY });
      changeTodo(todo, {
        dueDate: _todoModalDueDate,
        status: isWontDo ? 'wont_do' : (isWip ? 'WIP' : ''),
        context: contextVal,
        depends_on: Array.from(new Set(_todoModalDependsOn)),
      });

      const initialWs = _todoModalInitialWorkstream || '';
      if (selectedWs !== initialWs) removeTodoFromWorkstream(todo, initialWs);
      changeTodo(todo, { workstream: selectedWs });
      if (selectedWs) {
        const majorTags = Array.isArray(todo.major_topic_tags) ? todo.major_topic_tags : [];
        if (!majorTags.includes(selectedWs)) changeTodo(todo, { major_topic_tags: [...majorTags, selectedWs] });
      }

      const getPickerVal = (typeof readCollaboratorPicker === 'function')
        ? readCollaboratorPicker
        : (typeof getCollaboratorPickerValue === 'function' ? getCollaboratorPickerValue : null);

      const readOwnerId = getPickerVal ? getPickerVal('todo-edit-owner-picker') : '';
      if (ownerPicker || readOwnerId) {
        const nextOwnerId = readOwnerId || 'me';
        changeTodo(todo, {
          ownerId: nextOwnerId,
          owner: (typeof getColleagueLabelById === 'function')
            ? getColleagueLabelById(nextOwnerId, nextOwnerId === 'me' ? (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'me') : nextOwnerId)
            : nextOwnerId,
        });
      }
      const readAskedById = getPickerVal ? getPickerVal('todo-edit-asked-by-picker') : '';
      if (askedByPicker || readAskedById) {
        if (readAskedById) {
          changeTodo(todo, {
            askedById: readAskedById,
            askedBy: (typeof getColleagueLabelById === 'function')
              ? getColleagueLabelById(readAskedById, readAskedById)
              : readAskedById,
          });
        } else {
          changeTodo(todo, { askedBy: '', askedById: '' });
        }
      }

      // Recurrence settings
      if (recurrence) {
        changeTodo(todo, { recurrence });
      } else {
        changeTodo(todo, { recurrence: null }); // saving merges with the file, where a deleted field would come back
      }

      // Delegation & Dated Updates
      if (delegatedDateVal) {
        changeTodo(todo, { delegatedDate: delegatedDateVal });
      } else if (_todoModalDelegatedDate) {
        changeTodo(todo, { delegatedDate: _todoModalDelegatedDate });
      } else if (isTodoDelegated(todo) && !todo.delegatedDate) {
        changeTodo(todo, { delegatedDate: todo.created || formatLocalDateValue(new Date()) });
      }
      changeTodo(todo, {
        updates: Array.isArray(_todoModalUpdates) ? [..._todoModalUpdates] : [],
        modified: formatLocalDateValue(new Date()),
      });
      await updateTodoLinkedNote(todo, titleVal, finalPriority, todo.originalPriority || previousPriority, previousStatus);
      await saveTodosManifest();

      // If marked as done and recurrence is enabled, spawn the next recurring task!
      if (isDone && todo.recurrence?.enabled && previousPriority !== 'Done' && typeof TodoRecurrenceEngine !== 'undefined') {
        TodoRecurrenceEngine.completeAndSpawnNext(todo.id);
      }

      if (typeof StateBus !== 'undefined') StateBus.emit(`todo:update:${todo.id}`, { todo });
      toast(t('common.todoUpdated') || 'Todo updated');
    } else {
      const newId = 'todo-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7);
      const getPickerVal = (typeof readCollaboratorPicker === 'function')
        ? readCollaboratorPicker
        : (typeof getCollaboratorPickerValue === 'function' ? getCollaboratorPickerValue : null);

      const readOwnerId = getPickerVal ? getPickerVal('todo-edit-owner-picker') : '';
      const ownerPickerId = (ownerPicker || readOwnerId) ? (readOwnerId || 'me') : 'me';
      const ownerLabel = (typeof getColleagueLabelById === 'function')
        ? getColleagueLabelById(ownerPickerId, ownerPickerId === 'me' ? (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'me') : ownerPickerId)
        : ownerPickerId;

      const readAskedById = getPickerVal ? getPickerVal('todo-edit-asked-by-picker') : '';
      const askedByPickerId = (askedByPicker || readAskedById) ? (readAskedById || '') : '';
      const askedByLabel = askedByPickerId && (typeof getColleagueLabelById === 'function')
        ? getColleagueLabelById(askedByPickerId, askedByPickerId)
        : askedByPickerId;

      const newTodo: Draft<BoardTodoRecord> = {
        id: newId,
        title: titleVal,
        priority: finalPriority,
        eisenhowerQuadrant: finalQuad,
        eisenhowerX: typeof _todoModalEisenhowerX === 'number' ? _todoModalEisenhowerX : 50,
        eisenhowerY: typeof _todoModalEisenhowerY === 'number' ? _todoModalEisenhowerY : 50,
        owner: ownerLabel,
        ownerId: ownerPickerId,
        dueDate: _todoModalDueDate,
        status: isWontDo ? 'wont_do' : (isWip ? 'WIP' : ''),
        workstream: selectedWs,
        major_topic_tags: selectedWs ? [selectedWs] : [],
        context: contextVal,
        depends_on: Array.from(new Set(_todoModalDependsOn)),
        created: formatLocalDateValue(new Date()),
      };
      if (askedByLabel) {
        newTodo.askedBy = askedByLabel;
        newTodo.askedById = askedByPickerId;
      }

      const delDateVal = delegatedDateVal || _todoModalDelegatedDate || '';
      if (delDateVal) {
        newTodo.delegatedDate = delDateVal;
      } else if (isTodoDelegated(newTodo)) {
        newTodo.delegatedDate = newTodo.created;
      }
      if (Array.isArray(_todoModalUpdates) && _todoModalUpdates.length > 0) {
        newTodo.updates = [..._todoModalUpdates];
      }

      if (recurrence) {
        newTodo.recurrence = recurrence;
      }

      addTodos(newTodo);
      await saveTodosManifest();
      if (typeof StateBus !== 'undefined') StateBus.emit('todo:created', { todo: newTodo });
      _todoModalOnCreated?.(newTodo);
      toast(t('common.todoCreated') || 'Todo created');
    }

    closeTodoOverlay();
  } catch (err) {
    console.error(err);
    toast(t('common.errorSaving') || 'Error saving todo', true);
  } finally {
    setTodoOverlayBusy(false);
  }
}

// ═══ Modal Delegation & Dated Updates Handlers ═══
function onTodoDelegatedDateChanged(val: string): void {
  _todoModalDelegatedDate = val;
}
tbWin().onTodoDelegatedDateChanged = onTodoDelegatedDateChanged;

function renderTodoUpdatesInModal(): void {
  setTodoEditorUi({
    delegatedDate: _todoModalDelegatedDate || '',
    updateDate: getTodoEditorUi().updateDate || formatLocalDateValue(new Date()),
    updates: (Array.isArray(_todoModalUpdates) ? _todoModalUpdates : []).map(upd => ({
      date: upd.date || '',
      type: upd.type || 'general_update',
      text: upd.text || '',
    })),
  });
}
tbWin().renderTodoUpdatesInModal = renderTodoUpdatesInModal;

function addTodoDatedUpdateFromUI(): void {
  const ui = getTodoEditorUi();
  const uDate = ui.updateDate || '';
  const uType = ui.updateType || 'general_update';
  const uText = String(ui.updateText || '').trim();

  if (!uText) {
    toast(t('common.fillRequiredFields') || 'Please enter update details', true);
    return;
  }

  if (!Array.isArray(_todoModalUpdates)) _todoModalUpdates = [];
  _todoModalUpdates.push({
    id: 'upd-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    date: uDate || formatLocalDateValue(new Date()),
    type: uType,
    text: uText,
    created: new Date().toISOString()
  });

  setTodoEditorUi({ updateText: '' });
  renderTodoUpdatesInModal();
}
tbWin().addTodoDatedUpdateFromUI = addTodoDatedUpdateFromUI;

function removeTodoDatedUpdate(idx: number): void {
  if (Array.isArray(_todoModalUpdates) && idx >= 0 && idx < _todoModalUpdates.length) {
    _todoModalUpdates.splice(idx, 1);
    renderTodoUpdatesInModal();
  }
}
tbWin().removeTodoDatedUpdate = removeTodoDatedUpdate;

// ═══ Todo Fusion Engine ═══
function openTodoMergePanel(): void {
  _selectedMergeCandidateId = null;
  // React focuses the search field when the panel opens.
  setTodoEditorUi({ isMergePanelOpen: true, mergePreview: null, mergeQuery: '' });
  filterTodoMergeCandidates('');
}
tbWin().openTodoMergePanel = openTodoMergePanel;

function closeTodoMergePanel(): void {
  _selectedMergeCandidateId = null;
  setTodoEditorUi({ isMergePanelOpen: false, mergePreview: null });
}
tbWin().closeTodoMergePanel = closeTodoMergePanel;

function filterTodoMergeCandidates(query = ''): void {
  const currentId = _todoOverlayFile;
  const q = (query || '').toLowerCase().trim();

  const mergeCandidates: TodoEditorMergeCandidate[] = (todosManifest || []).filter(t => t && t.id !== currentId && (
    !q ||
    (t.title || '').toLowerCase().includes(q) ||
    (t.owner || '').toLowerCase().includes(q) ||
    (t.workstream || '').toLowerCase().includes(q)
  )).slice(0, 15).map(c => ({
    id: c.id,
    title: getCleanTaskTitle(c),
    owner: c.owner || '',
    priority: c.priority || '',
    workstream: c.workstream || '',
  }));

  setTodoEditorUi({ mergeCandidates });
}
tbWin().filterTodoMergeCandidates = filterTodoMergeCandidates;

function selectTodoMergeCandidate(candidateId: string): void {
  const candidate = getTodoById(candidateId);
  const currentTodo = _todoOverlayFile ? getTodoById(_todoOverlayFile) : null;
  if (!candidate || !currentTodo) return;

  _selectedMergeCandidateId = candidateId;
  const combinedChecklistCount = (Array.isArray(currentTodo.checklist) ? currentTodo.checklist.length : 0) + (Array.isArray(candidate.checklist) ? candidate.checklist.length : 0);
  const combinedUpdatesCount = (Array.isArray(_todoModalUpdates) ? _todoModalUpdates.length : 0) + (Array.isArray(candidate.updates) ? candidate.updates.length : 0);
  setTodoEditorUi({
    mergePreview: {
      sourceTitle: getCleanTaskTitle(candidate),
      targetTitle: getCleanTaskTitle(currentTodo),
      checklistCount: combinedChecklistCount,
      updatesCount: combinedUpdatesCount,
    },
  });
}
tbWin().selectTodoMergeCandidate = selectTodoMergeCandidate;

async function confirmExecuteTodoMerge(): Promise<void> {
  if (!_selectedMergeCandidateId || !_todoOverlayFile) return;
  const primaryId = _todoOverlayFile;
  const secondaryId = _selectedMergeCandidateId;

  const primaryTodo = getTodoById(primaryId);
  const secondaryTodo = getTodoById(secondaryId);

  if (!primaryTodo || !secondaryTodo) return;

  setTodoOverlayBusy(true);
  try {
    // 1. Merge checklists
    if (Array.isArray(secondaryTodo.checklist) && secondaryTodo.checklist.length > 0) {
      const ownItems = Array.isArray(primaryTodo.checklist) ? primaryTodo.checklist : [];
      const existingTexts = new Set(ownItems.map(c => (c.text || '').trim().toLowerCase()));
      const newItems = secondaryTodo.checklist
        .filter(item => item && item.text && !existingTexts.has(item.text.trim().toLowerCase()))
        .map(item => ({
          id: 'chk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          text: item.text,
          done: !!item.done
        }));
      changeTodo(primaryTodo, { checklist: [...ownItems, ...newItems] });
    }

    // 2. Merge context / description
    if (secondaryTodo.context && secondaryTodo.context.trim()) {
      if (!primaryTodo.context) changeTodo(primaryTodo, { context: secondaryTodo.context });
      else if (!primaryTodo.context.includes(secondaryTodo.context)) {
        changeTodo(primaryTodo, { context: `${primaryTodo.context}\n\n---\nMerged from [${getCleanTaskTitle(secondaryTodo)}]:\n${secondaryTodo.context}` });
      }
      setTodoEditorUi({ context: primaryTodo.context });
    }

    // 3. Merge updates
    if (Array.isArray(secondaryTodo.updates) && secondaryTodo.updates.length > 0) {
      if (!Array.isArray(_todoModalUpdates)) _todoModalUpdates = [];
      secondaryTodo.updates.forEach(u => {
        _todoModalUpdates.push({
          ...u,
          id: 'upd-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          text: `[Merged]: ${u.text || ''}`
        });
      });
    }

    // 4. Merge tags & dependencies
    if (Array.isArray(secondaryTodo.major_topic_tags)) {
      const ownTags = Array.isArray(primaryTodo.major_topic_tags) ? primaryTodo.major_topic_tags : [];
      const newTags = new Set(secondaryTodo.major_topic_tags.filter(tag => !ownTags.includes(tag)));
      changeTodo(primaryTodo, { major_topic_tags: [...ownTags, ...newTags] });
    }
    if (Array.isArray(secondaryTodo.depends_on)) {
      secondaryTodo.depends_on.forEach(depId => {
        if (depId !== primaryId && !_todoModalDependsOn.includes(depId)) {
          _todoModalDependsOn.push(depId);
        }
      });
    }

    // 5. Rewrite vault-wide Note HTML files referencing secondaryId in data-todo-id
    if (typeof StorageAPI !== 'undefined' && typeof manifest !== 'undefined' && Array.isArray(manifest)) {
      for (const note of manifest) {
        if (note && note.path) {
          try {
            const content = await StorageAPI.readNoteContent(note.path);
            if (content && (content.includes(`data-todo-id="${secondaryId}"`) || content.includes(`data-todo-id='${secondaryId}'`))) {
              const updatedContent = content
                .split(`data-todo-id="${secondaryId}"`).join(`data-todo-id="${primaryId}"`)
                .split(`data-todo-id='${secondaryId}'`).join(`data-todo-id='${primaryId}'`);
              await StorageAPI.writeNoteContent(note.path, updatedContent);
            }
          } catch (e) {
            console.warn(`Could not update note content for ${note.path}:`, e);
          }
        }
      }
    }

    // 6. Rewrite Planner calendar events linking to secondaryId
    if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
      let plannerChanged = false;
      plannerEvents.forEach(evt => {
        if (evt.todoId === secondaryId) {
          changePlannerEvent(evt, { todoId: primaryId });
          plannerChanged = true;
        }
        if (Array.isArray(evt.linkedTodoIds) && evt.linkedTodoIds.includes(secondaryId)) {
          changePlannerEvent(evt, { linkedTodoIds: evt.linkedTodoIds.map(id => id === secondaryId ? primaryId : id) });
          plannerChanged = true;
        }
      });
      if (plannerChanged) {
        if (typeof savePlanner === 'function') {
          await savePlanner();
        } else if (typeof StorageAPI !== 'undefined' && StorageAPI.writePlanner) {
          await StorageAPI.writePlanner({ events: plannerEvents });
        }
      }
    }

    // 7. Rewrite depends_on in other tasks
    (todosManifest || []).forEach(t => {
      if (t && Array.isArray(t.depends_on) && t.depends_on.includes(secondaryId)) {
        changeTodo(t, { depends_on: t.depends_on.map(id => id === secondaryId ? primaryId : id).filter(id => id !== t.id) });
      }
    });

    // 8. Remove secondary todo from manifest
    setTodos(todosManifest.filter(t => t?.id !== secondaryId));

    // 9. Save and refresh modal (saving adds back stored todos that are missing from the list, unless they are named)
    await saveTodosManifest({ deletedIds: [secondaryId] });
    renderTodoChecklistInModal(primaryTodo);
    renderTodoUpdatesInModal();
    closeTodoMergePanel();

    if (typeof StateBus !== 'undefined') {
      StateBus.emit(`todo:update:${primaryId}`, { todo: primaryTodo });
      StateBus.emit(`todo:deleted`, { id: secondaryId });
    }

    toast(t('todo.mergeSuccess') || 'Tasks merged successfully');
  } catch (err) {
    console.error('Error during todo fusion:', err);
    toast(t('common.errorMerging') || 'Error during task fusion', true);
  } finally {
    setTodoOverlayBusy(false);
  }
}
tbWin().confirmExecuteTodoMerge = confirmExecuteTodoMerge;

// ═══ Delegated & Follow-up Tasks Gantt Engine & Actions ═══

function getGanttFilteredTasks(
  manifestInput: BoardTodoRecord[] | string = (typeof todosManifest !== 'undefined' ? todosManifest : []),
  scope: string = (typeof ganttTaskScope !== 'undefined' ? ganttTaskScope : 'delegated'),
  wsFilter: string | null | undefined = (typeof eisenhowerWorkstreamFilter !== 'undefined' ? eisenhowerWorkstreamFilter : null)
): BoardTodoRecord[] {
  let manifestList: BoardTodoRecord[] | undefined;
  if (typeof manifestInput === 'string') {
    wsFilter = scope;
    scope = manifestInput;
    manifestList = (typeof globalThis !== 'undefined' && Array.isArray(tbGlobal().todosManifest))
      ? tbGlobal().todosManifest
      : (typeof todosManifest !== 'undefined' ? todosManifest : []);
  } else {
    manifestList = manifestInput;
  }
  if (!manifestList && typeof globalThis !== 'undefined' && Array.isArray(tbGlobal().todosManifest)) {
    manifestList = tbGlobal().todosManifest;
  } else if (!manifestList && typeof todosManifest !== 'undefined') {
    manifestList = todosManifest;
  }
  if (!scope) scope = typeof ganttTaskScope !== 'undefined' ? ganttTaskScope : 'delegated';
  if (wsFilter === undefined && typeof eisenhowerWorkstreamFilter !== 'undefined') {
    wsFilter = eisenhowerWorkstreamFilter;
  }

  let list = (manifestList || []).filter(t => t && t.priority !== 'Done');
  if (scope === 'delegated') {
    list = list.filter(isTodoDelegated);
  } else {
    list = list.filter(t => isTodoDelegated(t) || t.dueDate || t.delegatedDate || t.startDate || (Array.isArray(t.updates) && t.updates.length > 0));
  }

  if (wsFilter) {
    const activeFilterLower = wsFilter.toLowerCase();
    list = list.filter(t => {
      const ws = (t.workstream || (Array.isArray(t.major_topic_tags) && t.major_topic_tags[0]) || '').trim();
      if (wsFilter === 'Other' || wsFilter === 'Autre') {
        return !ws || ['other', 'autre'].includes(ws.toLowerCase());
      }
      return ws.toLowerCase() === activeFilterLower;
    });
  }

  if (typeof TodoFilterEngine !== 'undefined' && TodoFilterEngine.currentFilter.query) {
    list = TodoFilterEngine.filterList(list);
  }
  return list;
}
tbWin().getGanttFilteredTasks = getGanttFilteredTasks;

function calculateGanttTimeBounds(
  todosInput: BoardTodoRecord[] | BoardTodoRecord | Date = [],
  scale: string = (typeof ganttTimeScale !== 'undefined' ? ganttTimeScale : '8w'),
  baseNow: Date | BoardTodoRecord[] | BoardTodoRecord = new Date()
): GanttBounds {
  let todos: BoardTodoRecord[];
  let nowDate: Date;
  if (todosInput instanceof Date) {
    const tempTodos: BoardTodoRecord[] = Array.isArray(baseNow)
      ? baseNow
      : (typeof baseNow === 'object' && baseNow !== null && !(baseNow instanceof Date) ? [baseNow] : []);
    nowDate = todosInput;
    todos = tempTodos;
  } else if (!Array.isArray(todosInput) && typeof todosInput === 'object' && todosInput !== null) {
    todos = [todosInput];
    nowDate = baseNow instanceof Date ? baseNow : new Date();
  } else {
    todos = Array.isArray(todosInput) ? todosInput : [];
    nowDate = baseNow instanceof Date ? baseNow : new Date();
  }

  const now = new Date(nowDate);
  const todayStr = formatLocalDateValue(now);
  const todayTs = now.getTime();

  // Monday of current week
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
  } else if (scale === 'fit') {
    minWeeksBefore = 1;
    maxWeeksAfter = 2;
  }

  let minCalendarTs = currentMonTs - minWeeksBefore * 7 * 86400000;
  let maxCalendarTs = currentMonTs + maxWeeksAfter * 7 * 86400000;

  (todos || []).forEach(t => {
    const dDate = t.delegatedDate ? new Date(t.delegatedDate).getTime() : (t.created ? new Date(t.created).getTime() : todayTs);
    if (!isNaN(dDate) && dDate < minCalendarTs) minCalendarTs = dDate;
    if (t.dueDate) {
      const due = new Date(t.dueDate).getTime();
      if (!isNaN(due) && due > maxCalendarTs) maxCalendarTs = due;
    }
    if (Array.isArray(t.updates)) {
      t.updates.forEach(u => {
        if (u && u.date) {
          const uDate = new Date(u.date).getTime();
          if (!isNaN(uDate)) {
            if (uDate < minCalendarTs) minCalendarTs = uDate;
            if (uDate > maxCalendarTs) maxCalendarTs = uDate;
          }
        }
      });
    }
  });

  // Snap minCalendarTs to Monday (00:00)
  const minDateObj = new Date(minCalendarTs);
  const minDayOffset = (minDateObj.getDay() + 6) % 7;
  minDateObj.setDate(minDateObj.getDate() - minDayOffset);
  minDateObj.setHours(0, 0, 0, 0);
  const minTime = minDateObj.getTime();

  // Snap maxCalendarTs to Sunday (23:59:59.999)
  const maxDateObj = new Date(maxCalendarTs);
  const maxDayOffset = (7 - ((maxDateObj.getDay() + 6) % 7) - 1);
  maxDateObj.setDate(maxDateObj.getDate() + maxDayOffset);
  maxDateObj.setHours(23, 59, 59, 999);
  let maxTime = maxDateObj.getTime();

  let minSpanWeeks = scale === '8w' ? 8 : (scale === '12w' ? 12 : 4);
  if (scale === 'fit') minSpanWeeks = 4;
  if ((maxTime - minTime) < minSpanWeeks * 7 * 86400000) {
    maxTime = minTime + minSpanWeeks * 7 * 86400000 - 1;
  }

  const numWeeks = Math.max(1, Math.round((maxTime - minTime) / (7 * 86400000)));
  const totalDuration = Math.max(1, maxTime - minTime);

  const getPercent = (time: number): number => Math.max(0, Math.min(100, ((time - minTime) / totalDuration) * 100));
  const getTimeFromPercent = (pct: number): number => minTime + (Math.max(0, Math.min(100, pct)) / 100) * totalDuration;

  // Build weeks metadata
  const weeks: GanttWeekItem[] = [];
  for (let i = 0; i < numWeeks; i++) {
    // By calendar day: a week in which the clocks change is an hour shorter or longer
    const wStart = new Date(minTime);
    wStart.setDate(wStart.getDate() + i * 7);
    const wEnd = new Date(wStart);
    wEnd.setDate(wEnd.getDate() + 6);

    const thu = new Date(wStart);
    thu.setDate(wStart.getDate() + 3);
    const firstThursday = new Date(thu.getFullYear(), 0, 4);
    const weekNum = Math.ceil((((thu.getTime() - firstThursday.getTime()) / 86400000) + (firstThursday.getDay() || 7) + 1) / 7);

    const startMonth = shortMonthName(wStart.getMonth());
    const endMonth = shortMonthName(wEnd.getMonth());
    const startDay = wStart.getDate();
    const endDay = wEnd.getDate();
    const dateRangeStr = (startMonth === endMonth)
      ? `${startDay}–${endDay} ${startMonth}`
      : `${startDay} ${startMonth}–${endDay} ${endMonth}`;

    const isCurrent = (todayTs >= wStart.getTime() && todayTs <= wEnd.getTime() + 86400000 - 1);

    weeks.push({
      index: i,
      weekNum,
      dateLabel: dateRangeStr,
      dateRangeStr,
      startTs: wStart.getTime(),
      endTs: wEnd.getTime() + 86400000 - 1,
      startDateStr: formatLocalDateValue(wStart),
      endDateStr: formatLocalDateValue(wEnd),
      isCurrent,
      isCurrentWeek: isCurrent,
      key: `W${weekNum}`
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
    weeks
  };
}
tbWin().calculateGanttTimeBounds = calculateGanttTimeBounds;

function calculateGanttTimeShift(
  todoInput: BoardTodoRecord | string | null | undefined,
  arg2?: number | string | null,
  arg3?: number
): {
  updated: boolean;
  startDate?: string | null;
  dueDate?: string | null;
  deltaDays?: number;
  todo: BoardTodoRecord | null | undefined;
} {
  let todo: BoardTodoRecord | null | undefined;
  let deltaDays: number | undefined;
  if (typeof todoInput === 'string' || todoInput === null) {
    todo = { id: '', delegatedDate: todoInput || undefined, dueDate: typeof arg2 === 'string' ? arg2 : undefined };
    deltaDays = arg3;
  } else {
    todo = todoInput;
    deltaDays = typeof arg2 === 'number' ? arg2 : undefined;
  }
  if (!todo || deltaDays === undefined || deltaDays === null || isNaN(deltaDays)) return { updated: false, todo };

  let newStartStr: string | null = null;
  const initialStartStr = todo.delegatedDate || todo.created;
  if (initialStartStr) {
    const initialStartTs = new Date(initialStartStr).getTime();
    if (!isNaN(initialStartTs)) {
      const newStartTs = initialStartTs + deltaDays * 86400000;
      newStartStr = new Date(newStartTs).toISOString().slice(0, 10);
    }
  }

  let newDueStr: string | null = null;
  if (todo.dueDate) {
    const initialDueTs = new Date(todo.dueDate).getTime();
    if (!isNaN(initialDueTs)) {
      const newDueTs = initialDueTs + deltaDays * 86400000;
      newDueStr = new Date(newDueTs).toISOString().slice(0, 10);
    }
  }

  const updatedTodo: BoardTodoRecord = {
    ...todo,
    ...(newStartStr ? { delegatedDate: newStartStr } : {}),
    ...(newDueStr ? { dueDate: newDueStr } : {})
  };

  return {
    updated: true,
    startDate: newStartStr,
    dueDate: newDueStr,
    deltaDays,
    todo: updatedTodo
  };
}
tbWin().calculateGanttTimeShift = calculateGanttTimeShift;

function calculateGanttDurationResize(
  todoInput: BoardTodoRecord | string | null | undefined,
  handleInput?: string | null,
  deltaDaysInput?: number | string,
  arg4?: number
): {
  updated: boolean;
  startDate?: string;
  dueDate?: string;
  durationDays?: number;
  handle?: string | null;
  deltaDays?: number;
  todo: BoardTodoRecord | null | undefined;
} {
  let todo: BoardTodoRecord | null | undefined;
  let handle: string | null | undefined;
  let deltaDays: number | undefined;
  if (typeof todoInput === 'string' || todoInput === null) {
    const origStart = todoInput;
    const origDue = handleInput;
    const handleType = typeof deltaDaysInput === 'string' ? deltaDaysInput : undefined;
    deltaDays = arg4;
    todo = { id: '', delegatedDate: origStart || undefined, dueDate: origDue || undefined };
    handle = handleType;
  } else {
    todo = todoInput;
    handle = handleInput;
    deltaDays = typeof deltaDaysInput === 'number' ? deltaDaysInput : undefined;
  }
  if (typeof handle === 'string' && handle.startsWith('handle-')) {
    handle = handle.replace('handle-', '');
  }
  if (!todo || !handle || deltaDays === undefined || deltaDays === null || deltaDays === 0 || isNaN(deltaDays)) return { updated: false, todo };
  const dToday = formatLocalDateValue(new Date());
  const initialStartStr = todo.delegatedDate || todo.created || dToday;
  const initialStartTs = new Date(initialStartStr).getTime();
  if (isNaN(initialStartTs)) return { updated: false, todo };

  const initialDueTs = todo.dueDate ? new Date(todo.dueDate).getTime() : (initialStartTs + 7 * 86400000);

  let newStartStr = todo.delegatedDate || todo.created || dToday;
  let newDueStr = todo.dueDate || '';

  if (handle === 'start') {
    let newStartTs = initialStartTs + deltaDays * 86400000;
    if (!isNaN(initialDueTs) && newStartTs >= initialDueTs) {
      newStartTs = initialDueTs;
    }
    newStartStr = new Date(newStartTs).toISOString().slice(0, 10);
  } else if (handle === 'end') {
    let newDueTs = initialDueTs + deltaDays * 86400000;
    if (newDueTs <= initialStartTs) {
      newDueTs = initialStartTs;
    }
    newDueStr = new Date(newDueTs).toISOString().slice(0, 10);
  }

  const finalStartTs = new Date(newStartStr).getTime();
  const finalDueTs = new Date(newDueStr).getTime();
  const durationDays = (!isNaN(finalStartTs) && !isNaN(finalDueTs))
    ? Math.max(1, Math.round((finalDueTs - finalStartTs) / 86400000))
    : 1;

  const updatedTodo: BoardTodoRecord = {
    ...todo,
    delegatedDate: newStartStr,
    dueDate: newDueStr
  };

  return {
    updated: true,
    startDate: newStartStr,
    dueDate: newDueStr,
    durationDays,
    handle,
    deltaDays,
    todo: updatedTodo
  };
}
tbWin().calculateGanttDurationResize = calculateGanttDurationResize;

function buildGanttHoverCardData(todo: BoardTodoRecord | null | undefined, now = new Date()) {
  if (!todo) return null;
  const todayStr = formatLocalDateValue(now);
  const todayTs = now.getTime();

  const dCreated = todo.created || '';
  const dDelegated = todo.delegatedDate || todo.created || todayStr;
  const dDue = todo.dueDate || '';
  const quad = getTodoQuadrant(todo);
  const meta = getQuadrantMeta(quad);
  const ownerName = todo.owner || (typeof getColleagueLabelById === 'function' ? getColleagueLabelById(todo.ownerId || '', todo.ownerId) : (todo.ownerId || '')) || (isTodoDelegated(todo) ? 'Colleague' : 'Me');
  const isDelegated = isTodoDelegated(todo);
  const cleanTitle = getCleanTaskTitle(todo);
  const ws = (todo.workstream || (Array.isArray(todo.major_topic_tags) && todo.major_topic_tags[0]) || '').trim();

  const startTs = new Date(dDelegated).getTime();
  const dueTs = dDue ? new Date(dDue).getTime() : NaN;
  const isBounded = !isNaN(dueTs);
  const isOverdue = isBounded && dueTs < todayTs;

  let elapsedDays = 0;
  if (!isNaN(startTs)) elapsedDays = Math.max(0, Math.floor((todayTs - startTs) / 86400000));

  let totalDurationDays = 0;
  let remainingDays = 0;
  let progressPct = 0;

  if (isBounded && !isNaN(startTs)) {
    totalDurationDays = Math.max(1, Math.round((dueTs - startTs) / 86400000) + 1);
    if (isOverdue) {
      remainingDays = Math.floor((todayTs - dueTs) / 86400000);
      progressPct = 100;
    } else {
      remainingDays = Math.max(0, Math.ceil((dueTs - todayTs) / 86400000));
      progressPct = Math.min(100, Math.max(0, Math.round((elapsedDays / totalDurationDays) * 100)));
    }
  }

  let checklistTotal = 0;
  let checklistDone = 0;
  if (Array.isArray(todo.checklist)) {
    todo.checklist.forEach(it => {
      checklistTotal++;
      if (it && it.done) checklistDone++;
    });
  } else if (Array.isArray(todo.checklists)) {
    todo.checklists.forEach(ch => {
      if (ch && Array.isArray(ch.items)) {
        ch.items.forEach(it => {
          checklistTotal++;
          if (it && it.done) checklistDone++;
        });
      }
    });
  } else if (Array.isArray(todo.subtasks)) {
    todo.subtasks.forEach(st => {
      checklistTotal++;
      if (st && st.done) checklistDone++;
    });
  }

  const rawUpdates = Array.isArray(todo.updates) ? todo.updates.filter(u => u && (u.text || u.date)) : [];
  const latestUpdate = rawUpdates.length > 0 ? rawUpdates[rawUpdates.length - 1] : null;

  return {
    id: todo.id,
    title: cleanTitle,
    quad,
    quadMeta: meta,
    owner: ownerName,
    ownerName,
    isDelegated,
    askedBy: todo.askedBy || '',
    workstream: ws,
    createdDate: dCreated,
    delegatedDate: dDelegated,
    dueDate: dDue,
    isBounded,
    isOverdue,
    elapsedDays,
    remainingDays,
    totalDurationDays,
    durationDays: isBounded ? totalDurationDays : null,
    progressPct,
    checklistTotal,
    checklistDone,
    checklistPct: checklistTotal > 0 ? Math.round((checklistDone / checklistTotal) * 100) : 0,
    updates: rawUpdates.slice(-3).reverse(),
    updatesCount: rawUpdates.length,
    latestUpdate
  };
}
tbWin().buildGanttHoverCardData = buildGanttHoverCardData;

let _ganttHoverCardEl: HTMLDivElement | null = null;
let _ganttDragFeedbackBadgeEl: HTMLDivElement | null = null;
let _ganttHoverTimeout: ReturnType<typeof setTimeout> | null = null;
let _ganttHideTimeout: ReturnType<typeof setTimeout> | null = null;
let _ganttFadeTimeout: ReturnType<typeof setTimeout> | null = null;
let _isGanttDragging = false;

function cancelGanttHoverHide(): void {
  if (_ganttHideTimeout) {
    clearTimeout(_ganttHideTimeout);
    _ganttHideTimeout = null;
  }
  if (_ganttFadeTimeout) {
    clearTimeout(_ganttFadeTimeout);
    _ganttFadeTimeout = null;
  }
  const activeCard = _ganttHoverCardEl;
  if (activeCard) {
    _ganttHoverCardEl = activeCard;
    activeCard.style.opacity = '1';
    activeCard.style.transform = 'translateY(0) scale(1)';
  }
}

function attachGanttHoverCardEvents(card: HTMLElement | null): void {
  if (!card) return;
  card.addEventListener('mouseenter', () => {
    cancelGanttHoverHide();
  });
  card.addEventListener('mouseleave', () => {
    hideGanttHoverCard(false);
  });
}

function hideGanttHoverCard(immediate = false): void {
  if (_ganttHoverTimeout) {
    clearTimeout(_ganttHoverTimeout);
    _ganttHoverTimeout = null;
  }
  if (_ganttHideTimeout) {
    clearTimeout(_ganttHideTimeout);
    _ganttHideTimeout = null;
  }
  if (_ganttFadeTimeout) {
    clearTimeout(_ganttFadeTimeout);
    _ganttFadeTimeout = null;
  }

  if (immediate) {
    const el = _ganttHoverCardEl;
    if (el && el.parentNode) el.remove();
    _ganttHoverCardEl = null;
    return;
  }

  if (!_ganttHoverCardEl) return;

  _ganttHideTimeout = setTimeout(() => {
    _ganttHideTimeout = null;
    const el = _ganttHoverCardEl;
    if (!el) return;
    el.style.opacity = '0';
    el.style.transform = 'translateY(4px) scale(0.98)';
    _ganttFadeTimeout = setTimeout(() => {
      _ganttFadeTimeout = null;
      if (el && el.parentNode) {
        el.remove();
      }
      if (_ganttHoverCardEl === el) {
        _ganttHoverCardEl = null;
      }
    }, 150);
  }, 220);
}
tbWin().hideGanttHoverCard = hideGanttHoverCard;

function showGanttHoverCard(event: MouseEvent, todoId: string, immediate = false): void {
  if (_isGanttDragging) return;
  if (_ganttHoverTimeout) clearTimeout(_ganttHoverTimeout);

  if (!immediate && _ganttHoverCardEl && _ganttHoverCardEl.dataset && _ganttHoverCardEl.dataset.todoId === todoId && !_ganttHoverCardEl.classList.contains('ghc-milestone-card')) {
    cancelGanttHoverHide();
    return;
  }

  const targetEl = (event.currentTarget || event.target) as Element | null;

  const renderCard = () => {
    if (_isGanttDragging) return;
    cancelGanttHoverHide();
    const todo = typeof getTodoById === 'function' ? getTodoById(todoId) : (todosManifest || []).find(x => x && x.id === todoId);
    if (!todo) return;
    const data = buildGanttHoverCardData(todo);
    if (!data) return;

    if (_ganttHoverCardEl) _ganttHoverCardEl.remove();

    const card = document.createElement('div');
    card.id = 'gantt-hover-card';
    card.className = 'gantt-hover-card';
    card.dataset.todoId = todoId;
    attachGanttHoverCardEvents(card);

    let updatesHtml = '';
    if (data.updates.length > 0) {
      updatesHtml = `
        <div class="ghc-updates-section">
          <div class="ghc-section-title">${escH(t('todo.delegatedUpdatesSectionTitle') || 'Recent Updates')}</div>
          <div class="ghc-updates-list">
            ${data.updates.map(u => {
              const uType = u.type || 'general_update';
              let badgeIcon = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
              if (uType === 'feedback_received') {
                badgeIcon = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>';
              } else if (uType === 'awaiting_feedback') {
                badgeIcon = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>';
              } else if (uType === 'sync_meeting') {
                badgeIcon = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
              }
              return `
                <div class="ghc-update-item">
                  <span class="ghc-upd-icon">${badgeIcon}</span>
                  <div class="ghc-upd-body">
                    <span class="ghc-upd-date">${escH(u.date || '')}</span>
                    <span class="ghc-upd-text">${escH(u.text || '')}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    let checklistHtml = '';
    if (data.checklistTotal > 0) {
      checklistHtml = `
        <div class="ghc-checklist-bar-wrap">
          <div class="ghc-checklist-header">
            <span>${escH(t('todo.ganttSubtasksProgress', { done: data.checklistDone, total: data.checklistTotal, pct: data.checklistPct }))}</span>
          </div>
          <div class="ghc-progress-track">
            <div class="ghc-progress-fill" style="width:${data.checklistPct}%;"></div>
          </div>
        </div>
      `;
    }

    let statusBadgeHtml = '';
    if (data.isBounded) {
      if (data.isOverdue) {
        statusBadgeHtml = `<span class="ghc-badge is-danger">${escH(t('todo.overdue') || 'Overdue')} (${data.remainingDays}d)</span>`;
      } else {
        statusBadgeHtml = `<span class="ghc-badge is-active">${escH(t('todo.inProgress') || 'In Progress')} (${data.remainingDays}d left)</span>`;
      }
    } else {
      statusBadgeHtml = `<span class="ghc-badge is-open">${escH(t('todo.delegatedNoDueDate') || 'Open-ended')} (${data.elapsedDays}d)</span>`;
    }

    card.innerHTML = `
      <div class="ghc-header">
        <span class="ghc-quad-badge" style="background:${data.quadMeta.color};" title="${escA(data.quadMeta.actionTitle)}">${escH(data.quad)}</span>
        <div class="ghc-title">${escH(data.title)}</div>
      </div>
      <div class="ghc-meta-row">
        <span class="ghc-owner-pill" title="${escA(t('todo.ownerLabel') || 'Assignee')}: @${escA(data.ownerName)}">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          @${escH(data.ownerName)}
        </span>
        ${data.workstream ? `<span class="ghc-ws-pill" title="${escA(t('todo.filterWorkstreamLabel') || 'Workstream')}: ${escA(data.workstream)}">${escH(data.workstream)}</span>` : ''}
        ${statusBadgeHtml}
      </div>
      <div class="ghc-dates-grid">
        <div class="ghc-date-col">
          <span class="ghc-date-lbl">${escH(t('todo.delegatedDateLabel') || 'Start')}:</span>
          <span class="ghc-date-val">${escH(data.delegatedDate)}</span>
        </div>
        <div class="ghc-date-col">
          <span class="ghc-date-lbl">${escH(t('todo.dueShort') || 'Due')}:</span>
          <span class="ghc-date-val ${data.isOverdue ? 'is-overdue' : ''}">${escH(data.dueDate || '—')}</span>
        </div>
        <div class="ghc-date-col">
          <span class="ghc-date-lbl">${escH(t('common.duration') || 'Duration')}:</span>
          <span class="ghc-date-val">${data.isBounded ? `${data.totalDurationDays}d` : `${data.elapsedDays}d`}</span>
        </div>
      </div>
      ${checklistHtml}
      ${updatesHtml}
      <div class="ghc-actions-row">
        <button type="button" class="ghc-btn"${onAction('click', ['hideGanttHoverCard', true], ['toggleTodoDoneFromGantt', data.id])} title="${escA(t('todo.markDoneTooltip') || 'Mark completed')}">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
          <span>${escH(t('todo.done') || 'Done')}</span>
        </button>
        <button type="button" class="ghc-btn"${onAction('click', ['hideGanttHoverCard', true], ['openQuickUpdatePopover', data.id, EVENT])} title="${escA(t('todo.quickUpdateTooltip') || 'Log checkpoint')}">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          <span>${escH(t('todo.quickUpdateTitle') || 'Log Checkpoint')}</span>
        </button>
        <button type="button" class="ghc-btn"${onAction('click', ['hideGanttHoverCard', true], ['openTodoOverlay', data.id])} title="${escA(t('todo.editTodoTooltip') || 'Edit full details')}">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          <span>${escH(t('common.edit') || 'Edit')}</span>
        </button>
      </div>
    `;

    document.body.appendChild(card);
    ignoreCurrentTap(card);
    _ganttHoverCardEl = card;

    if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
      const targetRect = targetEl.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();

      let posX = targetRect.left + targetRect.width / 2 - cardRect.width / 2;
      let posY = targetRect.top - cardRect.height - 10;

      if (posY < 10) posY = targetRect.bottom + 10;
      if (posX < 10) posX = 10;
      if (posX + cardRect.width > window.innerWidth - 10) posX = window.innerWidth - cardRect.width - 10;

      card.style.left = `${posX}px`;
      card.style.top = `${posY}px`;

      requestAnimationFrame(() => {
        if (card) {
          card.style.opacity = '1';
          card.style.transform = 'translateY(0) scale(1)';
        }
      });
    }
  };

  if (immediate) {
    renderCard();
  } else {
    _ganttHoverTimeout = setTimeout(renderCard, 120);
  }
}
tbWin().showGanttHoverCard = showGanttHoverCard;

function showGanttMilestoneHoverCard(event: MouseEvent, todoId: string, updateIdx: number): void {
  if (_isGanttDragging) return;
  if (_ganttHoverTimeout) clearTimeout(_ganttHoverTimeout);

  if (_ganttHoverCardEl && _ganttHoverCardEl.dataset && _ganttHoverCardEl.dataset.todoId === todoId && _ganttHoverCardEl.dataset.updateIdx === String(updateIdx) && _ganttHoverCardEl.classList.contains('ghc-milestone-card')) {
    cancelGanttHoverHide();
    return;
  }

  const targetEl = (event.currentTarget || event.target) as Element | null;
  _ganttHoverTimeout = setTimeout(() => {
    if (_isGanttDragging) return;
    cancelGanttHoverHide();
    const todo = typeof getTodoById === 'function' ? getTodoById(todoId) : (todosManifest || []).find(x => x && x.id === todoId);
    if (!todo || !Array.isArray(todo.updates) || !todo.updates[updateIdx]) return;
    const u = todo.updates[updateIdx];

    if (_ganttHoverCardEl) _ganttHoverCardEl.remove();

    const card = document.createElement('div');
    card.id = 'gantt-hover-card';
    card.className = 'gantt-hover-card ghc-milestone-card';
    card.dataset.todoId = todoId;
    card.dataset.updateIdx = String(updateIdx);
    attachGanttHoverCardEvents(card);

    const uType = u.type || 'general_update';
    let typeLabel = t('todo.updateTypeGeneral') || 'Progress update';
    let iconSvg = iconHtml('doc', 16);
    if (uType === 'feedback_received') {
      typeLabel = t('todo.updateTypeFeedbackReceived') || 'Feedback received';
      iconSvg = iconHtml('check', 16);
    } else if (uType === 'awaiting_feedback') {
      typeLabel = t('todo.updateTypeAwaitingFeedback') || 'Awaiting feedback';
      iconSvg = iconHtml('clock', 16);
    } else if (uType === 'sync_meeting') {
      typeLabel = t('todo.updateTypeSyncMeeting') || '1-on-1 Sync meeting';
      iconSvg = iconHtml('users', 16);
    }

    card.innerHTML = `
      <div class="ghc-header" style="margin-bottom:6px;">
        <span style="font-size:var(--font-size-lg);margin-right:6px;">${iconSvg}</span>
        <div class="ghc-title">${escH(typeLabel)}</div>
      </div>
      <div class="ghc-milestone-date">${iconHtml('calendar', 12)} ${escH(u.date || '')}</div>
      <div class="ghc-milestone-text">${escH(u.text || '')}</div>
      <div class="ghc-milestone-task">${escH(getCleanTaskTitle(todo))}</div>
    `;

    document.body.appendChild(card);
    ignoreCurrentTap(card);
    _ganttHoverCardEl = card;

    if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
      const targetRect = targetEl.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();

      let posX = targetRect.left + targetRect.width / 2 - cardRect.width / 2;
      let posY = targetRect.top - cardRect.height - 8;

      if (posY < 10) posY = targetRect.bottom + 8;
      if (posX < 10) posX = 10;
      if (posX + cardRect.width > window.innerWidth - 10) posX = window.innerWidth - cardRect.width - 10;

      card.style.left = `${posX}px`;
      card.style.top = `${posY}px`;

      requestAnimationFrame(() => {
        if (card) {
          card.style.opacity = '1';
          card.style.transform = 'translateY(0) scale(1)';
        }
      });
    }
  }, 100);
}
tbWin().showGanttMilestoneHoverCard = showGanttMilestoneHoverCard;

function initGanttDragAndResize(): void {
  if (typeof document === 'undefined') return;
  const ganttSection = getDelegatedGanttSection();
  if (!ganttSection) return;

  const barEls = ganttSection.querySelectorAll<HTMLElement>('.delegated-gantt-bar-wrap');
  barEls.forEach(barEl => {
    barEl.onmousedown = (e: MouseEvent) => {
      const evTarget = e.target as Element | null;
      if (evTarget && evTarget.closest('.btn-delegated-action, .delegated-flag-pin, button, input, textarea, a')) return;
      
      const handleEl = evTarget ? evTarget.closest('.gantt-resize-handle') : null;
      const isResize = Boolean(handleEl);
      const resizeHandleType = isResize && handleEl ? handleEl.getAttribute('data-handle') : null;

      const todoId = barEl.getAttribute('data-todo-id');
      if (!todoId) return;
      const todo = typeof getTodoById === 'function' ? getTodoById(todoId) : (todosManifest || []).find(x => x && x.id === todoId);
      if (!todo) return;

      e.preventDefault();
      e.stopPropagation();
      hideGanttHoverCard(true);
      _isGanttDragging = true;

      const timelineCol = barEl.closest('.delegated-timeline-col');
      if (!timelineCol) return;
      const timelineRect = timelineCol.getBoundingClientRect();

      const initialMouseX = e.clientX;
      const dToday = formatLocalDateValue(new Date());
      const initialStartStr = todo.delegatedDate || todo.created || dToday;
      const initialStartTs = new Date(initialStartStr).getTime();
      const isBounded = Boolean(todo.dueDate);

      const allActive = getGanttFilteredTasks();
      const bounds = calculateGanttTimeBounds(allActive, ganttTimeScale);

      let feedbackBadge = _ganttDragFeedbackBadgeEl;
      if (!feedbackBadge || !feedbackBadge.parentNode) {
        feedbackBadge = document.createElement('div');
        feedbackBadge.id = 'gantt-drag-feedback-badge';
        feedbackBadge.className = 'gantt-drag-feedback-badge';
        document.body.appendChild(feedbackBadge);
        _ganttDragFeedbackBadgeEl = feedbackBadge;
      }
      feedbackBadge.style.display = 'flex';

      barEl.classList.add('is-dragging');
      document.body.style.cursor = isResize ? 'ew-resize' : 'grabbing';
      document.body.style.userSelect = 'none';

      let lastDeltaDays = 0;
      let finalStartStr = initialStartStr;
      let finalDueStr = todo.dueDate || '';

      const onMouseMove = (moveEv: MouseEvent) => {
        const deltaPx = moveEv.clientX - initialMouseX;
        const deltaPct = (deltaPx / timelineRect.width) * 100;
        const deltaMs = (deltaPct / 100) * bounds.totalDuration;
        const deltaDays = Math.round(deltaMs / 86400000);
        lastDeltaDays = deltaDays;

        if (isResize) {
          const res = calculateGanttDurationResize(todo, resizeHandleType, deltaDays);
          finalStartStr = res.startDate || initialStartStr;
          finalDueStr = res.dueDate || '';

          const startPct = bounds.getPercent(new Date(finalStartStr).getTime());
          const endPct = bounds.getPercent(new Date(finalDueStr).getTime());
          const newLeft = Math.min(startPct, endPct);
          const newWidth = Math.max(2.5, Math.abs(endPct - startPct));

          barEl.style.left = `${newLeft.toFixed(2)}%`;
          barEl.style.width = `${newWidth.toFixed(2)}%`;

          feedbackBadge!.textContent = `${resizeHandleType === 'start' ? 'Start: ' + finalStartStr : 'Due: ' + finalDueStr} (${res.durationDays}d)`;
        } else {
          const res = calculateGanttTimeShift(todo, deltaDays);
          finalStartStr = res.startDate || initialStartStr;
          finalDueStr = res.dueDate || '';

          const startPct = bounds.getPercent(new Date(finalStartStr).getTime());
          let endPct = startPct;
          if (finalDueStr) {
            endPct = bounds.getPercent(new Date(finalDueStr).getTime());
          } else {
            endPct = bounds.getPercent(new Date(finalStartStr).getTime() + (bounds.todayTs - initialStartTs));
          }

          const newLeft = Math.min(startPct, endPct);
          const newWidth = Math.max(isBounded ? 2.5 : 4, Math.abs(endPct - startPct));

          barEl.style.left = `${newLeft.toFixed(2)}%`;
          barEl.style.width = `${newWidth.toFixed(2)}%`;

          const daysLabel = deltaDays >= 0 ? `+${deltaDays}d` : `${deltaDays}d`;
          feedbackBadge!.textContent = `${finalStartStr} → ${finalDueStr || '...'} (${daysLabel})`;
        }

        feedbackBadge!.style.left = `${moveEv.clientX + 14}px`;
        feedbackBadge!.style.top = `${moveEv.clientY - 28}px`;
      };

      const onMouseUp = async () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        _isGanttDragging = false;
        barEl.classList.remove('is-dragging');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        if (feedbackBadge) feedbackBadge.style.display = 'none';

        if (lastDeltaDays !== 0) {
          changeTodo(todo, { delegatedDate: finalStartStr });
          if (finalDueStr) changeTodo(todo, { dueDate: finalDueStr });
          if (typeof saveTodosManifest === 'function') await saveTodosManifest();
          if (isResize) {
            const finalStartTs = new Date(finalStartStr).getTime();
            const finalDueTs = new Date(finalDueStr).getTime();
            const dur = Math.max(1, Math.round((finalDueTs - finalStartTs) / 86400000));
            if (typeof toast === 'function') toast(t('todo.ganttDurationUpdated', { duration: dur }) || `Task schedule updated (${dur}d duration)`);
          } else {
            if (typeof toast === 'function') toast(t('todo.ganttTimeShifted', { days: lastDeltaDays }) || `Task timeline shifted by ${lastDeltaDays} day(s)`);
          }
          renderTodosBoard();
        } else {
          renderTodosBoard();
        }
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    };
  });
}
tbWin().initGanttDragAndResize = initGanttDragAndResize;

async function scheduleTodoAtDateFromGantt(todoId: string, dateStr: string): Promise<void> {
  const todo = typeof getTodoById === 'function' ? getTodoById(todoId) : (todosManifest || []).find(x => x && x.id === todoId);
  if (!todo) return;
  changeTodo(todo, { dueDate: dateStr });
  if (typeof (tbWin().saveTodosManifest || saveTodosManifest) === 'function') await (tbWin().saveTodosManifest || saveTodosManifest)();
  if (typeof toast === 'function') toast(t('todo.ganttDurationUpdated', { duration: 7 }) || 'Due date scheduled');
  (tbWin().renderTodosBoard || renderTodosBoard)();
}
tbWin().scheduleTodoAtDateFromGantt = scheduleTodoAtDateFromGantt;

function addQuickTaskToWorkstream(wsName: string): void {
  const fn = tbWin().openNewTodoDialog || openNewTodoDialog;
  if (typeof fn === 'function') {
    void fn({
      workstream: wsName,
      ownerId: 'colleague'
    });
  }
}
tbWin().addQuickTaskToWorkstream = addQuickTaskToWorkstream;

function renderDelegatedTasksGanttHtml(): string {
  const filtered = getGanttFilteredTasks(todosManifest, ganttTaskScope, eisenhowerWorkstreamFilter);

  const now = new Date();
  const todayStr = formatLocalDateValue(now);
  const todayTs = now.getTime();

  // Compute KPI counts
  let overdueCount = 0;
  let inProgressCount = 0;
  let awaitingFeedbackCount = 0;

  filtered.forEach(todo => {
    if (todo.dueDate) {
      const dueTs = new Date(todo.dueDate).getTime();
      if (!isNaN(dueTs) && dueTs < todayTs) overdueCount++;
      else inProgressCount++;
    } else {
      inProgressCount++;
    }

    if (Array.isArray(todo.updates)) {
      const hasAwaiting = todo.updates.some(u => u && u.type === 'awaiting_feedback');
      if (hasAwaiting) awaitingFeedbackCount++;
    }
  });

  // Group by workstream
  const wsGroups = new Map<string, BoardTodoRecord[]>();
  filtered.forEach(todo => {
    const ws = (todo.workstream || (Array.isArray(todo.major_topic_tags) && todo.major_topic_tags[0]) || t('todo.delegatedWorkstreamOther') || 'General').trim();
    if (!wsGroups.has(ws)) wsGroups.set(ws, []);
    wsGroups.get(ws)!.push(todo);
  });

  const emptyStateHtml = `
    <div class="delegated-empty-state">
      <div class="delegated-empty-icon">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
        </svg>
      </div>
      <div class="delegated-empty-title">${escH(t('todo.noDelegatedTasks') || 'No delegated tasks')}</div>
      <div class="delegated-empty-desc">${escH(t('todo.noDelegatedTasksDesc') || 'Tasks assigned to colleagues or delegated will appear here in a visual Gantt timeline.')}</div>
    </div>
  `;

  // Compute time bounds using the active scale
  const bounds = calculateGanttTimeBounds(filtered, ganttTimeScale, now);
  const { weeks, todayPct, getPercent } = bounds;

  // Week scale header HTML
  const weekScaleHtml = weeks.map(w => `
    <div class="delegated-week-col-header${w.isCurrentWeek ? ' is-current-week' : ''}" style="flex:1;">
      <div class="week-title-row">
        <span class="week-num">${escH(w.key)}</span>
        ${w.isCurrentWeek ? `<span class="current-week-badge">${escH(t('todo.todayMarker') || 'Today')}</span>` : ''}
      </div>
      <div class="week-date-range">${escH(w.dateLabel)}</div>
    </div>
  `).join('');

  let groupsHtml = '';
  if (filtered.length === 0) {
    groupsHtml = emptyStateHtml;
  } else {
    for (const [wsName, todos] of wsGroups.entries()) {
      const isCollapsed = delegatedWorkstreamCollapsed.has(wsName);
      const rowsHtml = todos.map(todo => {
        const dCreated = todo.created || '';
        const dDelegated = todo.delegatedDate || todo.created || todayStr;
        const dDue = todo.dueDate || '';
        const quad = getTodoQuadrant(todo);
        const meta = getQuadrantMeta(quad);
        const ownerName = todo.owner || (typeof getColleagueLabelById === 'function' ? getColleagueLabelById(todo.ownerId || '', todo.ownerId) : (todo.ownerId || '')) || (isTodoDelegated(todo) ? 'Colleague' : 'Me');
        const askedByName = todo.askedBy || '';
        const cleanTitle = getCleanTaskTitle(todo);

        const startTs = new Date(dDelegated).getTime();
        const startPct = !isNaN(startTs) ? getPercent(startTs) : todayPct;

        let endPct = todayPct;
        let isBounded = false;
        let isOverdue = false;

        if (dDue) {
          const dueTs = new Date(dDue).getTime();
          if (!isNaN(dueTs)) {
            endPct = getPercent(dueTs);
            isBounded = true;
            if (dueTs < todayTs) isOverdue = true;
          }
        }

        let barLeft = Math.min(startPct, endPct);
        let barWidth = Math.max(2.5, Math.abs(endPct - startPct));
        if (!isBounded) {
          barLeft = Math.min(startPct, todayPct);
          barWidth = Math.max(4, Math.abs(todayPct - startPct));
        }

        // SVG Milestone flags along the timeline
        let flagsHtml = '';
        if (Array.isArray(todo.updates) && todo.updates.length > 0) {
          flagsHtml = todo.updates.map((u, uIdx) => {
            if (!u || !u.date) return '';
            const uTs = new Date(u.date).getTime();
            if (isNaN(uTs)) return '';
            const flagPct = getPercent(uTs);
            const uType = u.type || 'general_update';
            let flagClass = 'flag-update';
            let svgIcon = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

            if (uType === 'feedback_received') {
              flagClass = 'flag-feedback-received';
              svgIcon = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
            } else if (uType === 'awaiting_feedback') {
              flagClass = 'flag-awaiting-feedback';
              svgIcon = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>';
            } else if (uType === 'sync_meeting') {
              flagClass = 'flag-sync-meeting';
              svgIcon = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
            }

            const flagTitle = `[${escA(u.date)}] ${escA(u.type || '')}: ${escA(u.text || '')}`;

            return `
              <div class="delegated-flag-pin ${flagClass}"
                   style="left:${flagPct.toFixed(2)}%;"
                   title="${flagTitle}"
                   ${onAction('mouseenter', ['showGanttMilestoneHoverCard', EVENT, todo.id, uIdx])}
                   ${onAction('mouseleave', ['hideGanttHoverCard'])}
                   ${onAction('click', STOP, ['openTodoOverlay', todo.id])}>
                <span class="flag-icon">${svgIcon}</span>
              </div>
            `;
          }).join('');
        }

        // Latest status text
        let latestUpdateText = '';
        if (Array.isArray(todo.updates) && todo.updates.length > 0) {
          const lastU = todo.updates[todo.updates.length - 1];
          latestUpdateText = `${lastU.date ? lastU.date + ': ' : ''}${lastU.text || ''}`;
        }

        let daysDelegatedCount = 0;
        if (!isNaN(startTs)) {
          daysDelegatedCount = Math.max(0, Math.floor((todayTs - startTs) / 86400000));
        }

        const barClass = isOverdue ? 'is-overdue' : (isBounded ? 'is-bounded' : 'is-open-ended');

        // Row background grid cells with double-click quick schedule
        const rowGridBgsHtml = weeks.map(w => `
          <div class="delegated-week-grid-cell${w.isCurrentWeek ? ' is-current-week' : ''}"
               style="flex:1;"
               title="${escA(t('todo.ganttQuickSchedule') || 'Double-click to set due date for this week')}"
               ${onAction('dblclick', ['scheduleTodoAtDateFromGantt', todo.id, w.startDateStr])}></div>
        `).join('');

        return `
          <div class="delegated-task-row" data-todo-id="${escA(todo.id)}"${onAction('dblclick', ['openTodoOverlay', todo.id])}>
            <!-- Left: Task Info & Checkbox -->
            <div class="delegated-task-info-col">
              <input type="checkbox" id="delegated-task-done-${escA(todo.id)}" name="delegated-task-done-${escA(todo.id)}" class="delegated-task-done-chk" title="${escA(t('todo.markDoneTooltip') || 'Mark task as completed')}"${onAction('change', ['toggleTodoDoneFromGantt', todo.id])}>
              <span class="delegated-quad-badge" style="background:${meta.color};" title="${escA(meta.actionTitle)}">${escH(quad)}</span>
              <div class="delegated-task-title-group" title="${escA(cleanTitle)}">
                <div class="delegated-task-title-text">${escH(cleanTitle)}</div>
                <div class="delegated-task-meta-pills">
                  <span class="delegated-owner-pill" title="${escA(t('todo.ownerLabel') || 'Assignee')}: @${escA(ownerName)}">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    @${escH(ownerName)}
                  </span>
                  ${askedByName ? `
                    <span class="delegated-askedby-pill" title="${escA(t('todo.askedByLabel') || 'Asked by')}: ${escA(askedByName)}">
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
                      ${escH(askedByName)}
                    </span>
                  ` : ''}
                </div>
              </div>
              <div class="delegated-task-actions">
                <button type="button" class="btn-delegated-action"${onAction('click', ['pushTodoTo1on1', todo.id])} title="${escA(t('todo.pushTo1on1Tooltip') || 'Add follow-up to 1-on-1 sync notes')}">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                </button>
                <button type="button" class="btn-delegated-action"${onAction('click', ['openQuickUpdatePopover', todo.id, EVENT])} title="${escA(t('todo.quickUpdateTooltip') || 'Log a quick status update or checkpoint')}">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                </button>
                <button type="button" class="btn-delegated-action"${onAction('click', ['openTodoOverlay', todo.id])} title="${escA(t('todo.editTodoTooltip') || 'Edit full task details')}">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
              </div>
            </div>

            <!-- Middle: Dates Lifecycle -->
            <div class="delegated-lifecycle-col">
              <div class="delegated-date-chip" title="${escA(t('todo.createdDateTooltip') || 'Created date')}">
                <span class="date-lbl">${escH(t('todo.createdShort') || 'Cr:')}</span>
                <span class="date-val">${escH(dCreated || '—')}</span>
              </div>
              <div class="delegated-date-chip" title="${escA(t('todo.delegatedDateTooltip') || 'Date delegated')}">
                <span class="date-lbl">${escH(t('todo.delegatedShort') || 'Del:')}</span>
                <span class="date-val">${escH(dDelegated)}</span>
              </div>
              ${dDue ? `
                <div class="delegated-date-chip ${isOverdue ? 'date-overdue' : 'date-due'}" title="${escA(t('todo.dueDateTooltip') || 'Expected return date')}">
                  <span class="date-lbl">${escH(t('todo.dueShort') || 'Due:')}</span>
                  <span class="date-val">${escH(dDue)}</span>
                </div>
              ` : `
                <button type="button" class="btn-set-ret-date"${onAction('click', ['setDelegatedReturnDateInline', todo.id])} title="${escA(t('todo.setDueDateTooltip') || 'Set expected return date')}">+ ${escH(t('todo.setReturnDate') || 'Due Date')}</button>
              `}
            </div>

            <!-- Right: Gantt Bar & Milestone Flags with Week Grid -->
            <div class="delegated-timeline-col">
              <div class="delegated-timeline-grid-bg">${rowGridBgsHtml}</div>
              <div class="delegated-today-marker-line" style="left:${todayPct.toFixed(2)}%;" title="${escA(t('todo.todayMarker') || 'Today')}">
                <span class="delegated-today-marker-label">${escH(t('todo.todayMarker') || 'Today')}</span>
              </div>
              <div class="delegated-gantt-bar-wrap ${barClass}"
                   data-todo-id="${escA(todo.id)}"
                   data-start-date="${escA(dDelegated)}"
                   data-due-date="${escA(dDue)}"
                   style="left:${barLeft.toFixed(2)}%; width:${barWidth.toFixed(2)}%; --bar-bg:${meta.color || 'var(--accent)'};"
                   ${onAction('mouseenter', ['showGanttHoverCard', EVENT, todo.id])}
                   ${onAction('mouseleave', ['hideGanttHoverCard'])}
                   title="${escA(cleanTitle)} (${isBounded ? (isOverdue ? t('todo.overdue') || 'Overdue' : t('todo.inProgress') || 'In Progress') : `${daysDelegatedCount}d waiting`})">
                <!-- Left duration resize handle -->
                <div class="gantt-resize-handle handle-start" data-handle="start" title="${escA(t('todo.ganttResizeStartTooltip') || 'Drag to change start date')}"></div>
                <div class="delegated-bar-fill"></div>
                <div class="delegated-bar-inner-label">
                  <span class="bar-title-text">${escH(cleanTitle)}</span>
                  <span class="bar-duration-badge">${isBounded ? (isOverdue ? escH(t('todo.overdue') || 'Overdue') : `${Math.ceil((new Date(dDue).getTime() - startTs) / 86400000)}d`) : `${daysDelegatedCount}d`}</span>
                </div>
                ${!isBounded ? `<div class="delegated-open-ended-arrow">➔</div>` : ''}
                <!-- Right duration resize handle -->
                <div class="gantt-resize-handle handle-end" data-handle="end" title="${escA(t('todo.ganttResizeEndTooltip') || 'Drag to change due date / duration')}"></div>
              </div>
              ${flagsHtml}
              ${latestUpdateText ? `<div class="delegated-inline-status" style="left:${Math.min(92, Math.max(barLeft + barWidth + 1, 10)).toFixed(2)}%;" title="${escA(latestUpdateText)}">${escH(latestUpdateText)}</div>` : ''}
            </div>
          </div>
        `;
      }).join('');

      groupsHtml += `
        <div class="delegated-workstream-group">
          <div class="delegated-group-header"${onAction('click', ['toggleDelegatedWorkstreamGroup', wsName])} title="${escA(t('todo.toggleWorkstreamGroupTooltip') || 'Toggle workstream group')}">
            <div class="delegated-group-header-left">
              <span class="delegated-group-swatch"></span>
              <span class="delegated-group-name">${escH(wsName)}</span>
              <span class="delegated-group-count">(${todos.length})</span>
            </div>
            <div class="delegated-group-header-right">
              <button type="button" class="btn-add-ws-task"${onAction('click', STOP, ['addQuickTaskToWorkstream', wsName])} title="${escA(t('todo.ganttAddTaskToWorkstreamTooltip') || 'Add task to workstream')}">+ ${escH(t('todo.ganttAddTaskToWorkstream') || 'Add task')}</button>
              <span class="delegated-group-toggle-icon ${isCollapsed ? 'collapsed' : ''}">▼</span>
            </div>
          </div>
          ${!isCollapsed ? `<div class="delegated-group-rows">${rowsHtml}</div>` : ''}
        </div>
      `;
    }
  }

  return `
    <div class="delegated-section-container" id="delegated-tasks-gantt-section">
      <div class="delegated-section-header">
        <div class="delegated-section-header-left">
          <span class="ui-icon-wrap" style="color:var(--accent);"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span>
          <div>
            <h3 class="delegated-section-title">${escH(t('todo.delegatedMatrixTitle') || 'Delegated & Follow-up Tasks')} <span class="delegated-total-count">(${filtered.length})</span></h3>
            <p class="delegated-section-subtitle">${escH(t('todo.delegatedMatrixSubtitle') || 'Visual Gantt view grouped by workstream for tasks owned by or delegated to team members.')}</p>
          </div>
        </div>
        <div class="delegated-section-header-right">
          <!-- Scope Segmented Switcher (Delegated vs All Scheduled) -->
          <div class="gantt-segmented-ctrl gantt-scope-segmented" title="${escA(t('todo.ganttScopeTooltip') || 'Filter Gantt view')}">
            <button type="button" class="gantt-seg-btn${ganttTaskScope === 'delegated' ? ' active' : ''}"${onAction('click', ['setGanttTaskScope', 'delegated'])} title="${escA(t('todo.ganttScopeTooltip'))}">${escH(t('todo.ganttScopeDelegated') || 'Delegated')}</button>
            <button type="button" class="gantt-seg-btn${ganttTaskScope === 'all' ? ' active' : ''}"${onAction('click', ['setGanttTaskScope', 'all'])} title="${escA(t('todo.ganttScopeTooltip'))}">${escH(t('todo.ganttScopeAll') || 'All Tasks')}</button>
          </div>

          <!-- Scale / Zoom Segmented Switcher (4w / 8w / 12w / Fit) -->
          <div class="gantt-segmented-ctrl gantt-scale-segmented" title="${escA(t('todo.ganttScaleTooltip') || 'Timeline zoom and scale')}">
            <button type="button" class="gantt-seg-btn${ganttTimeScale === '4w' ? ' active' : ''}"${onAction('click', ['setGanttTimeScale', '4w'])} title="${escA(t('todo.ganttScaleTooltip'))}">${escH(t('todo.ganttScale4w') || '4w')}</button>
            <button type="button" class="gantt-seg-btn${ganttTimeScale === '8w' ? ' active' : ''}"${onAction('click', ['setGanttTimeScale', '8w'])} title="${escA(t('todo.ganttScaleTooltip'))}">${escH(t('todo.ganttScale8w') || '8w')}</button>
            <button type="button" class="gantt-seg-btn${ganttTimeScale === '12w' ? ' active' : ''}"${onAction('click', ['setGanttTimeScale', '12w'])} title="${escA(t('todo.ganttScaleTooltip'))}">${escH(t('todo.ganttScale12w') || '12w')}</button>
            <button type="button" class="gantt-seg-btn${ganttTimeScale === 'fit' ? ' active' : ''}"${onAction('click', ['setGanttTimeScale', 'fit'])} title="${escA(t('todo.ganttScaleTooltip'))}">${escH(t('todo.ganttScaleFit') || 'Fit')}</button>
          </div>

          <div class="delegated-kpi-chips">
            <span class="delegated-kpi-chip" title="${escA(t('todo.delegatedSummaryCount', { count: filtered.length, workstreams: wsGroups.size }))}">
              <strong>${filtered.length}</strong> ${escH(t('todo.delegatedMatrixTitle') || 'Delegated')}
            </span>
            ${overdueCount > 0 ? `
              <span class="delegated-kpi-chip is-danger" title="${escA(t('todo.delegatedOverdueCount', { count: overdueCount }))}">
                <strong>${overdueCount}</strong> ${escH(t('todo.overdue') || 'Overdue')}
              </span>
            ` : ''}
            ${awaitingFeedbackCount > 0 ? `
              <span class="delegated-kpi-chip is-warning" title="${escA(t('todo.delegatedAwaitingFeedbackCount', { count: awaitingFeedbackCount }))}">
                <strong>${awaitingFeedbackCount}</strong> ${iconHtml('clock', 12)} ${escH(t('todo.awaitingFeedback') || 'Awaiting')}
              </span>
            ` : ''}
          </div>
          <button type="button" class="btn btn-secondary btn-sm"${onAction('click', ['openNewTodoDialog', { ownerId: 'colleague' }])} title="${escA(t('todo.newDelegatedTaskTooltip') || 'Create a new delegated task')}">+ ${escH(t('todo.newDelegatedTask') || 'New Delegated Task')}</button>
        </div>
      </div>
      <div class="delegated-timeline-canvas-card">
        <div class="delegated-timeline-canvas-header">
          <div class="col-lbl col-task">${escH(t('todo.colTask') || 'Task & Assignee')}</div>
          <div class="col-lbl col-dates">${escH(t('todo.colDates') || 'Lifecycle Dates')}</div>
          <div class="col-lbl col-gantt">
            <div class="delegated-week-scale-wrap">${weekScaleHtml}</div>
          </div>
        </div>
        <div class="delegated-groups-container">
          ${groupsHtml}
        </div>
      </div>
    </div>
  `;
}
tbWin().renderDelegatedTasksGanttHtml = renderDelegatedTasksGanttHtml;

async function toggleTodoDoneFromGantt(todoId: string): Promise<void> {
  const todo = typeof getTodoById === 'function' ? getTodoById(todoId) : (todosManifest || []).find(x => x && x.id === todoId);
  if (!todo) return;
  const doneFn = tbWin().setTodoDoneById || setTodoDoneById;
  if (typeof doneFn === 'function') await (doneFn as (id: string) => Promise<boolean>)(todoId);
  else changeTodo(todo, { priority: 'Done' });
  (tbWin().renderTodosBoard || renderTodosBoard)();
}
tbWin().toggleTodoDoneFromGantt = toggleTodoDoneFromGantt;

async function setDelegatedReturnDateInline(todoId: string): Promise<void> {
  const todo = typeof getTodoById === 'function' ? getTodoById(todoId) : (todosManifest || []).find(x => x && x.id === todoId);
  if (!todo) return;
  const newDate = prompt(t('todo.promptReturnDate') || 'Enter expected return date (YYYY-MM-DD):', formatLocalDateValue(new Date(Date.now() + 7 * 86400000)));
  if (newDate && /^\d{4}-\d{2}-\d{2}$/.test(newDate.trim())) {
    changeTodo(todo, { dueDate: newDate.trim() });
    if (typeof saveTodosManifest === 'function') await saveTodosManifest();
    renderTodosBoard();
  }
}
tbWin().setDelegatedReturnDateInline = setDelegatedReturnDateInline;

async function pushTodoTo1on1(todoId: string): Promise<void> {
  const todo = typeof getTodoById === 'function' ? getTodoById(todoId) : (todosManifest || []).find(x => x && x.id === todoId);
  if (!todo) return;
  const ownerName = todo.owner || (typeof getColleagueLabelById === 'function' ? getColleagueLabelById(todo.ownerId || '', todo.ownerId) : (todo.ownerId || '')) || 'Colleague';
  if (typeof createSyncNoteForCollaborator === 'function') {
    await createSyncNoteForCollaborator(ownerName);
  } else {
    if (typeof toast === 'function') toast(t('common.featureNotAvailable') || 'Sync note feature not available', true);
  }
}
tbWin().pushTodoTo1on1 = pushTodoTo1on1;

function closeQuickUpdatePopover(): void {
  closeTodoQuickUpdateStore();
}
tbWin().closeQuickUpdatePopover = closeQuickUpdatePopover;

function openQuickUpdatePopover(todoId: string, event?: MouseEvent): void {
  if (event) event.stopPropagation();
  closeQuickUpdatePopover();
  const todo = getTodoById(todoId);
  if (!todo) return;

  const todayStr = formatLocalDateValue(new Date());
  openTodoQuickUpdateWithFlush({
    todoId: todo.id,
    defaultDate: todayStr,
    clientX: event?.clientX ?? 120,
    clientY: event?.clientY ?? 120,
    onSave: (id: string) => saveQuickUpdateFromPopover(id),
  });
}
tbWin().openQuickUpdatePopover = openQuickUpdatePopover;

async function saveQuickUpdateFromPopover(todoId: string): Promise<void> {
  const todo = getTodoById(todoId);
  if (!todo) return;
  const { dateInput: dateInp, typeSelect: typeInp, textArea: textInp } = getQuickUpdateRefs();

  const uDate = dateInp ? dateInp.value : '';
  const uType = typeInp ? typeInp.value : 'general_update';
  const uText = textInp ? textInp.value.trim() : '';

  if (!uText) {
    toast(t('common.fillRequiredFields') || 'Please enter update text', true);
    return;
  }

  const update: BoardTodoUpdate = {
    id: 'upd-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    date: uDate || formatLocalDateValue(new Date()),
    type: uType,
    text: uText,
    created: new Date().toISOString()
  };
  changeTodo(todo, { updates: [...(Array.isArray(todo.updates) ? todo.updates : []), update] });

  await saveTodosManifest();
  closeQuickUpdatePopover();
  toast(t('common.updateSaved') || 'Update logged successfully');
  renderTodosBoard();
}
tbWin().saveQuickUpdateFromPopover = saveQuickUpdateFromPopover;

// Single-Todo Interactive Matrix Picker Modal Logic
let _tempMatrixX = 50;
let _tempMatrixY = 50;
let _tempMatrixQuad = 'Q2';
let _matrixPickerDragging = false;

function openSingleTodoMatrixPicker(): void {
  const currentQuad = _todoModalQuadrant && _todoModalQuadrant !== 'Done' ? _todoModalQuadrant : 'Q2';
  if (typeof _todoModalEisenhowerX === 'number' && typeof _todoModalEisenhowerY === 'number') {
    _tempMatrixX = _todoModalEisenhowerX;
    _tempMatrixY = _todoModalEisenhowerY;
  } else {
    const defCoords = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getDefaultCoordsForQuadrant)
      ? EisenhowerUtils.getDefaultCoordsForQuadrant(currentQuad, _todoOverlayFile || 'temp')
      : { x: 25, y: 25 };
    _tempMatrixX = defCoords.x;
    _tempMatrixY = defCoords.y;
  }

  const taskTitle = String(getTodoEditorUi().title || '').trim() || (t('todo.tasks') || 'Task');
  setTodoMatrixPickerUi({ label: truncateTaskText(taskTitle, 20), isSnapped: false });
  updateSingleTodoMatrixPickerDisplay();
  _setTodoOverlayOpen('todoMatrixPicker', true);
}

function updateSingleTodoMatrixPickerDisplay(): void {
  _tempMatrixQuad = (_tempMatrixX < 50) ? (_tempMatrixY < 50 ? 'Q1' : 'Q3') : (_tempMatrixY < 50 ? 'Q2' : 'Q4');
  const meta = getQuadrantMeta(_tempMatrixQuad);
  setTodoMatrixPickerUi({
    x: _tempMatrixX,
    y: _tempMatrixY,
    quadrant: _tempMatrixQuad,
    color: meta.color,
    actionTitle: meta.actionTitle,
  });
}

function _setMatrixPickerPointFromEvent(e: PointerEvent): void {
  const canvas = getMatrixPickerCanvas();
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const px = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
  const py = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
  _tempMatrixX = Math.max(5, Math.min(95, (px / rect.width) * 100));
  _tempMatrixY = Math.max(5, Math.min(95, (py / rect.height) * 100));
  updateSingleTodoMatrixPickerDisplay();
}

function _handleMatrixPickerPointerMove(e: PointerEvent): void {
  if (!_matrixPickerDragging) return;
  _setMatrixPickerPointFromEvent(e);
}

function _handleMatrixPickerPointerUp(): void {
  _matrixPickerDragging = false;
  window.removeEventListener('pointermove', _handleMatrixPickerPointerMove);
  window.removeEventListener('pointerup', _handleMatrixPickerPointerUp);

  // Magnetic snap to quadrant center if close (< 6%)
  const snapCenters = [25, 75];
  let didSnap = false;
  for (const cx of snapCenters) {
    if (Math.abs(_tempMatrixX - cx) < 6) {
      if (_tempMatrixX !== cx) didSnap = true;
      _tempMatrixX = cx;
    }
  }
  for (const cy of snapCenters) {
    if (Math.abs(_tempMatrixY - cy) < 6) {
      if (_tempMatrixY !== cy) didSnap = true;
      _tempMatrixY = cy;
    }
  }
  updateSingleTodoMatrixPickerDisplay();

  if (didSnap) {
    // A new snapCount replays the dot's snap animation.
    const store = _todoEditorStore();
    const snapCount = store ? (store.getMatrixPicker().snapCount || 0) + 1 : 1;
    setTodoMatrixPickerUi({ isSnapped: true, snapCount });
    setTimeout(() => {
      const current = _todoEditorStore();
      if (current && current.getMatrixPicker().snapCount === snapCount) setTodoMatrixPickerUi({ isSnapped: false });
    }, 400);
  }
}

/** Pointer down on the picker's canvas: moves the dot there and follows the pointer until released. */
function startSingleTodoMatrixPickerDrag(e: PointerEvent): void {
  _matrixPickerDragging = true;
  _setMatrixPickerPointFromEvent(e);
  window.addEventListener('pointermove', _handleMatrixPickerPointerMove);
  window.addEventListener('pointerup', _handleMatrixPickerPointerUp);
}
tbWin().startSingleTodoMatrixPickerDrag = startSingleTodoMatrixPickerDrag;

function confirmSingleTodoMatrixPicker(): void {
  _todoModalEisenhowerX = _tempMatrixX;
  _todoModalEisenhowerY = _tempMatrixY;
  _todoModalQuadrant = _tempMatrixQuad;
  setTodoEditorUi({ quadrant: _tempMatrixQuad });

  closeSingleTodoMatrixPicker();
}

function closeSingleTodoMatrixPicker(): void {
  _setTodoOverlayOpen('todoMatrixPicker', false);
  _matrixPickerDragging = false;
}

function requestCloseTodoOverlay(): void {
  closeTodoOverlay();
}

/** Something was typed that is not saved yet. */
function hasUnsavedTodoEdits(): boolean {
  const ui = getTodoEditorUi();
  if (ui.newChecklistText || ui.updateText) return true;
  if (!_todoOverlayFile) return Boolean(String(ui.title || '').trim() || String(ui.context || '').trim());
  return JSON.stringify(_readTodoModalFields()) !== JSON.stringify(_todoModalShownFields);
}

/** Closes the task editor in its own window, for example because that window is closed. */
async function askAndCloseTodoOverlay(): Promise<void> {
  if (!isTodoEditOverlayOpen()) return;
  const choice = hasUnsavedTodoEdits() ? await showUnsavedChangesDialog() : 'discard';
  if (choice === 'save') await saveTodoFromOverlay();
  else if (choice === 'discard') closeTodoOverlay();
}
tbWin().askAndCloseTodoOverlay = askAndCloseTodoOverlay;

function closeTodoOverlay(): void {
  closeTodoContextMenu();
  setTodoOverlayBusy(false);
  setTodoEditorUi({ zIndex: '', isStatusComboOpen: false, isTitleEditing: false });
  _setTodoOverlayOpen('todoEdit', false);
  _todoOverlayFile = null;
  _todoOverlayPriority = null;
  _todoModalChecklistTodo = null;
  _todoModalOnCreated = null;
  if (typeof refreshTodoViews === 'function') refreshTodoViews();
}

tbWin().updateTodoDueDateDisplay = updateTodoDueDateDisplay;
tbWin().triggerTodoDatePicker = triggerTodoDatePicker;
tbWin().onTodoDueDateChanged = onTodoDueDateChanged;
tbWin().clearTodoDueDate = clearTodoDueDate;
tbWin().setTodoModalStatus = setTodoModalStatus;
tbWin().onTodoModalQuadrantChanged = onTodoModalQuadrantChanged;
tbWin().openSingleTodoMatrixPicker = openSingleTodoMatrixPicker;
tbWin().confirmSingleTodoMatrixPicker = confirmSingleTodoMatrixPicker;
tbWin().closeSingleTodoMatrixPicker = closeSingleTodoMatrixPicker;
tbWin().markTodoDoneFromOverlay = markTodoDoneFromOverlay;
tbWin().toggleWipFromOverlay = toggleWipFromOverlay;
tbWin().reopenTodoFromOverlay = reopenTodoFromOverlay;
tbWin().deleteTodoFromOverlay = deleteTodoFromOverlay;
tbWin().enterTodoEditMode = enterTodoEditMode;
tbWin().saveTodoFromOverlay = saveTodoFromOverlay;
tbWin().requestCloseTodoOverlay = requestCloseTodoOverlay;
tbWin().closeTodoOverlay = closeTodoOverlay;

/* ═══ Scatterplot Pointer Drag & Drop, Live Percentages & Ghost Dot ═══ */

let _scatterplotInitialized = false;
let activeDot: HTMLElement | null = null;
let activeTodoId: string | null = null;
let isDragging = false;
let ghostDot: HTMLElement | null = null;
let _clusterMap: Record<string, ScatterCluster> = {};
let activeClusterId: string | null = null;
let activeIsClusterCenter = false;
let activeIsRadialDot = false;
let clusterInitialTodos: Array<{ todo: BoardTodoRecord; origX: number; origY: number }> = [];
let radialDotProxy: HTMLDivElement | null = null;
let _eisenhowerDraftDot: HTMLDivElement | null = null;
let _draftDotX = 50;
let _draftDotY = 50;
let activeIsDraftDot = false;
let wasAlreadyDraftDot = false;

function removeEisenhowerDraftDot(): void {
  if (_eisenhowerDraftDot) {
    if (_eisenhowerDraftDot.parentElement) {
      _eisenhowerDraftDot.parentElement.removeChild(_eisenhowerDraftDot);
    }
    _eisenhowerDraftDot = null;
  }
}
tbWin().removeEisenhowerDraftDot = removeEisenhowerDraftDot;

function openNewTodoFromDraftDot(initialTitle = ''): void {
  const curX = _draftDotX;
  const curY = _draftDotY;
  const curQuad = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getQuadrantFromCoords)
    ? EisenhowerUtils.getQuadrantFromCoords(curX, curY)
    : (curX < 50 ? (curY < 50 ? 'Q1' : 'Q3') : (curY < 50 ? 'Q2' : 'Q4'));
  const curPri = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getPriorityForQuadrant)
    ? EisenhowerUtils.getPriorityForQuadrant(curQuad)
    : (curQuad === 'Q1' ? 'High' : curQuad === 'Q2' ? 'Medium' : 'Low');
  removeEisenhowerDraftDot();
  void (tbWin().openNewTodoDialog || openNewTodoDialog)({
    priority: curPri,
    eisenhowerQuadrant: curQuad,
    eisenhowerX: Math.round(curX * 10) / 10,
    eisenhowerY: Math.round(curY * 10) / 10,
    title: initialTitle
  });
}

function isEditableKeyTarget(el: EventTarget | Element | null): boolean {
  if (!el || !('tagName' in el) || typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if ('isContentEditable' in el && (el as HTMLElement).isContentEditable) return true;
  return false;
}

function createOrUpdateEisenhowerDraftDot(canvas: HTMLElement, pctX: number, pctY: number): HTMLDivElement {
  const minPct = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.MIN_SCATTER_PCT) ? EisenhowerUtils.MIN_SCATTER_PCT : 6;
  const maxPct = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.MAX_SCATTER_PCT) ? EisenhowerUtils.MAX_SCATTER_PCT : 94;
  pctX = Math.max(minPct, Math.min(maxPct, pctX));
  pctY = Math.max(minPct, Math.min(maxPct, pctY));

  _draftDotX = pctX;
  _draftDotY = pctY;

  const quad = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getQuadrantFromCoords)
    ? EisenhowerUtils.getQuadrantFromCoords(pctX, pctY)
    : (pctX < 50 ? (pctY < 50 ? 'Q1' : 'Q3') : (pctY < 50 ? 'Q2' : 'Q4'));
  const meta = (typeof getQuadrantMeta === 'function') ? getQuadrantMeta(quad) : { color: '#f59e0b' };

  if (!_eisenhowerDraftDot || !_eisenhowerDraftDot.parentElement) {
    _eisenhowerDraftDot = document.createElement('div');
    _eisenhowerDraftDot.className = 'eisenhower-task-text eisenhower-draft-dot';
    _eisenhowerDraftDot.id = 'eisenhower-draft-dot';
    _eisenhowerDraftDot.setAttribute('role', 'button');
    _eisenhowerDraftDot.setAttribute('tabindex', '0');
    _eisenhowerDraftDot.setAttribute('title', (typeof t === 'function' ? (t('todo.newTodoTooltip') || 'Create a new task') : 'Create a new task'));
    _eisenhowerDraftDot.innerHTML = `
      <span class="eisenhower-task-bullet" style="background-color:${meta.color};"></span>
      <span class="eisenhower-task-title-text">+ ${escH(typeof t === 'function' ? (t('todo.newShort') || 'Nouvelle tâche') : 'Nouvelle tâche')}</span>
    `;
    _eisenhowerDraftDot.onkeydown = (ev: KeyboardEvent) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        ev.stopPropagation();
        openNewTodoFromDraftDot('');
      } else if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && ev.key && ev.key.length === 1) {
        ev.preventDefault();
        ev.stopPropagation();
        openNewTodoFromDraftDot(ev.key);
      }
    };
    canvas.appendChild(_eisenhowerDraftDot);
  }

  _eisenhowerDraftDot.style.left = `${pctX.toFixed(2)}%`;
  _eisenhowerDraftDot.style.top = `${pctY.toFixed(2)}%`;
  _eisenhowerDraftDot.style.setProperty('--task-accent', meta.color);
  _eisenhowerDraftDot.style.color = meta.color;
  const bullet = _eisenhowerDraftDot.querySelector<HTMLElement>('.eisenhower-task-bullet');
  if (bullet) bullet.style.backgroundColor = meta.color;

  return _eisenhowerDraftDot;
}
tbWin().createOrUpdateEisenhowerDraftDot = createOrUpdateEisenhowerDraftDot;

function initScatterplotDragAndDrop(): void {
  const refs = getEisenhowerRefs();
  const canvas = refs.canvasEl as EisenhowerCanvasElement | null;
  if (!canvas) return;

  let startX = 0, startY = 0;
  let dotInitialLeft = 0, dotInitialTop = 0;
  let origPctX = 50, origPctY = 50;

  const guideX = refs.guideXEl;
  const guideY = refs.guideYEl;
  const pillPctUrgent = refs.pillPctUrgentEl;
  const pillPctNotUrgent = refs.pillPctNotUrgentEl;
  const pillPctImportant = refs.pillPctImportantEl;
  const pillPctNotImportant = refs.pillPctNotImportantEl;

  function getEventCoords(e: PointerEvent | TouchEvent | MouseEvent): { clientX: number; clientY: number } {
    if ('touches' in e && e.touches && e.touches[0]) {
      return { clientX: e.touches[0].clientX, clientY: e.touches[0].clientY };
    }
    if ('changedTouches' in e && e.changedTouches && e.changedTouches[0]) {
      return { clientX: e.changedTouches[0].clientX, clientY: e.changedTouches[0].clientY };
    }
    if ('clientX' in e) {
      return { clientX: e.clientX, clientY: e.clientY };
    }
    return { clientX: 0, clientY: 0 };
  }

  function cleanupGhostDot(): void {
    if (ghostDot && ghostDot.parentElement) {
      ghostDot.parentElement.removeChild(ghostDot);
    }
    ghostDot = null;
  }

  function resetQuadrantHighlights(): void {
    [refs.rectQ1El, refs.rectQ2El, refs.rectQ3El, refs.rectQ4El].forEach(el => {
      if (el) el.setAttribute('fill-opacity', '1');
    });
  }

  function highlightActiveQuadrant(quad: TodoQuadrantId): void {
    const quadMap: Record<TodoQuadrantId, SVGRectElement | null> = { Q1: refs.rectQ1El, Q2: refs.rectQ2El, Q3: refs.rectQ3El, Q4: refs.rectQ4El };
    [refs.rectQ1El, refs.rectQ2El, refs.rectQ3El, refs.rectQ4El].forEach(el => {
      if (el) {
        if (el === quadMap[quad]) el.setAttribute('fill-opacity', '1.8');
        else el.setAttribute('fill-opacity', '0.4');
      }
    });
  }

  function cancelDragState(): void {
    if (activeDot) {
      activeDot.classList.remove('dragging');
      if (activeIsRadialDot) {
        activeDot.style.opacity = '';
        activeDot.style.pointerEvents = '';
      }
    }
    if (radialDotProxy && radialDotProxy.parentElement) {
      radialDotProxy.parentElement.removeChild(radialDotProxy);
    }
    radialDotProxy = null;
    cleanupGhostDot();
    resetQuadrantHighlights();
    if (guideX) guideX.style.display = 'none';
    if (guideY) guideY.style.display = 'none';

    [pillPctUrgent, pillPctNotUrgent, pillPctImportant, pillPctNotImportant].forEach(el => {
      if (el) { el.textContent = ''; el.style.display = 'none'; }
    });

    activeDot = null;
    activeTodoId = null;
    activeClusterId = null;
    activeIsClusterCenter = false;
    activeIsRadialDot = false;
    activeIsDraftDot = false;
    wasAlreadyDraftDot = false;
    clusterInitialTodos = [];
    isDragging = false;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
  }

  /** The browser scrolls the page with this finger instead. */
  function onPointerCancel(): void {
    const isNewTodo = activeIsDraftDot;
    cancelDragState();
    if (isNewTodo) removeEisenhowerDraftDot();
    else renderTodosBoard();
  }

  function onPointerDown(e: PointerEvent): void {
    const evTarget = e.target as Element | null;
    if (_eisenhowerQuickPopover && evTarget && _eisenhowerQuickPopover.contains(evTarget)) return;
    if (evTarget && evTarget.closest('.eisenhower-quadrant-bg-title')) return;

    const draftDotEl = evTarget ? evTarget.closest<HTMLElement>('.eisenhower-draft-dot') : null;
    const dot = evTarget ? evTarget.closest<HTMLElement>('.eisenhower-task-text') : null;

    // Immediately hide hover popover when clicking/interacting with matrix
    closeEisenhowerQuickActionPopover(true);
    hideDotTooltip(0);

    const coords = getEventCoords(e);
    startX = coords.clientX;
    startY = coords.clientY;

    const rect = canvas!.getBoundingClientRect();

    if (draftDotEl) {
      // User clicked on existing draft dot
      activeDot = draftDotEl;
      activeIsDraftDot = true;
      wasAlreadyDraftDot = true;
      activeIsClusterCenter = false;
      activeIsRadialDot = false;
      activeTodoId = null;
      activeClusterId = null;

      const dotRect = draftDotEl.getBoundingClientRect();
      dotInitialLeft = dotRect.left - rect.left + dotRect.width / 2;
      dotInitialTop = dotRect.top - rect.top + dotRect.height / 2;

      origPctX = _draftDotX;
      origPctY = _draftDotY;
      isDragging = false;

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
      return;
    }

    if (dot) {
      // User clicked on existing task / cluster dot
      removeEisenhowerDraftDot();

      activeDot = dot;
      activeIsDraftDot = false;
      wasAlreadyDraftDot = false;
      activeIsClusterCenter = dot.classList.contains('eisenhower-cluster-dot');
      activeIsRadialDot = dot.classList.contains('eisenhower-radial-dot');
      activeTodoId = dot.getAttribute('data-todo-id');

      const clusterGroupEl = dot.closest<HTMLElement>('.eisenhower-cluster-group');
      activeClusterId = activeIsClusterCenter
        ? dot.getAttribute('data-cluster-id')
        : (clusterGroupEl?.dataset.clusterId || null);

      const dotRect = dot.getBoundingClientRect();
      dotInitialLeft = dotRect.left - rect.left + dotRect.width / 2;
      dotInitialTop = dotRect.top - rect.top + dotRect.height / 2;

      origPctX = Math.max(6, Math.min(94, (dotInitialLeft / (rect.width || 1)) * 100));
      origPctY = Math.max(6, Math.min(94, (dotInitialTop / (rect.height || 1)) * 100));

      isDragging = false;

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
      return;
    }

    // Clicked on empty/non-used canvas space: spawn or relocate draft dot
    const clickPxX = coords.clientX - rect.left;
    const clickPxY = coords.clientY - rect.top;
    const pctX = Math.max(6, Math.min(94, (clickPxX / (rect.width || 1)) * 100));
    const pctY = Math.max(6, Math.min(94, (clickPxY / (rect.height || 1)) * 100));

    const draftDot = createOrUpdateEisenhowerDraftDot(canvas!, pctX, pctY);
    activeDot = draftDot;
    activeIsDraftDot = true;
    wasAlreadyDraftDot = false;
    activeIsClusterCenter = false;
    activeIsRadialDot = false;
    activeTodoId = null;
    activeClusterId = null;

    dotInitialLeft = clickPxX;
    dotInitialTop = clickPxY;
    origPctX = pctX;
    origPctY = pctY;

    isDragging = false;

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
  }

  function onPointerMove(e: PointerEvent): void {
    if (!activeDot) return;
    const coords = getEventCoords(e);
    const dx = coords.clientX - startX;
    const dy = coords.clientY - startY;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (!isDragging && dist > 4) {
      isDragging = true;
      hideDotTooltip(0);
      if (guideX) guideX.style.display = 'block';
      if (guideY) guideY.style.display = 'block';

      if (activeIsDraftDot) {
        activeDot.classList.add('dragging');
      } else if (activeIsRadialDot) {
        // Promote radial dot into a freely-positionable canvas proxy
        const taskAccent = getComputedStyle(activeDot).getPropertyValue('--task-accent').trim() || activeDot.style.color || '';
        radialDotProxy = document.createElement('div');
        radialDotProxy.className = 'eisenhower-task-text dragging';
        radialDotProxy.innerHTML = activeDot.innerHTML;
        radialDotProxy.style.cssText = `position:absolute;left:${dotInitialLeft}px;top:${dotInitialTop}px;transform:translate(-50%,-50%);z-index:100;pointer-events:none;--task-accent:${taskAccent};color:${activeDot.style.color || taskAccent};`;
        canvas!.appendChild(radialDotProxy);

        // Ghost at original fanout position
        cleanupGhostDot();
        ghostDot = document.createElement('div');
        ghostDot.className = 'eisenhower-task-text eisenhower-task-text-ghost';
        ghostDot.innerHTML = activeDot.innerHTML;
        ghostDot.style.cssText = `position:absolute;left:${dotInitialLeft}px;top:${dotInitialTop}px;transform:translate(-50%,-50%);z-index:5;pointer-events:none;--task-accent:${taskAccent};color:${activeDot.style.color || taskAccent};`;
        canvas!.appendChild(ghostDot);

        // Hide the original slot inside the fanout
        activeDot.style.opacity = '0';
        activeDot.style.pointerEvents = 'none';

      } else if (activeIsClusterCenter) {
        // Snapshot all cluster todos for batch move
        const cluster = activeClusterId ? _clusterMap[activeClusterId] : undefined;
        if (cluster) {
          clusterInitialTodos = cluster.items.map(it => ({
            todo: it.todo,
            origX: typeof it.todo.eisenhowerX === 'number' ? it.todo.eisenhowerX : it.x,
            origY: typeof it.todo.eisenhowerY === 'number' ? it.todo.eisenhowerY : it.y,
          }));
        }
        activeDot.classList.add('dragging');
        const taskAccent = getComputedStyle(activeDot).getPropertyValue('--task-accent').trim() || activeDot.style.color || '';
        cleanupGhostDot();
        ghostDot = document.createElement('div');
        ghostDot.className = 'eisenhower-task-text eisenhower-task-text-ghost';
        ghostDot.innerHTML = activeDot.innerHTML;
        ghostDot.style.cssText = `position:absolute;left:${dotInitialLeft}px;top:${dotInitialTop}px;transform:translate(-50%,-50%);z-index:5;pointer-events:none;--task-accent:${taskAccent};color:${activeDot.style.color || taskAccent};`;
        canvas!.appendChild(ghostDot);

      } else {
        // Solo dot drag
        activeDot.classList.add('dragging');
        cleanupGhostDot();
        ghostDot = activeDot.cloneNode(true) as HTMLElement;
        ghostDot.className = 'eisenhower-task-text eisenhower-task-text-ghost';
        ghostDot.style.pointerEvents = 'none';
        ghostDot.style.zIndex = '5';
        canvas!.appendChild(ghostDot);
      }
    }

    if (isDragging) {
      const rect = canvas!.getBoundingClientRect();
      let newPxX = dotInitialLeft + dx;
      let newPxY = dotInitialTop + dy;
      newPxX = Math.max(20, Math.min(rect.width - 20, newPxX));
      newPxY = Math.max(20, Math.min(rect.height - 20, newPxY));
      const pctX = (newPxX / (rect.width || 1)) * 100;
      const pctY = (newPxY / (rect.height || 1)) * 100;

      if (activeIsDraftDot) {
        _draftDotX = pctX;
        _draftDotY = pctY;
        activeDot.style.left = `${pctX}%`;
        activeDot.style.top = `${pctY}%`;

        // Live quadrant color update for draft dot
        const currentQuad = (typeof EisenhowerUtils !== 'undefined')
          ? EisenhowerUtils.getQuadrantFromCoords(pctX, pctY)
          : (pctX < 50 ? (pctY < 50 ? 'Q1' : 'Q3') : (pctY < 50 ? 'Q2' : 'Q4'));
        const meta = (typeof getQuadrantMeta === 'function') ? getQuadrantMeta(currentQuad) : { color: '#f59e0b' };
        activeDot.style.setProperty('--task-accent', meta.color);
        activeDot.style.color = meta.color;
        const bullet = activeDot.querySelector<HTMLElement>('.eisenhower-task-bullet');
        if (bullet) bullet.style.backgroundColor = meta.color;

      } else if (activeIsRadialDot && radialDotProxy) {
        // Move free proxy
        radialDotProxy.style.left = `${newPxX}px`;
        radialDotProxy.style.top = `${newPxY}px`;
      } else if (activeIsClusterCenter) {
        // Slide whole cluster group
        const clGroupEl = activeClusterId ? getClusterGroupElement(activeClusterId) : null;
        if (clGroupEl) { clGroupEl.style.left = `${pctX}%`; clGroupEl.style.top = `${pctY}%`; }
      } else {
        activeDot.style.left = `${pctX}%`;
        activeDot.style.top = `${pctY}%`;
      }

      // Quadrant highlight & axis pill readouts (common to all modes)
      const origUrgency = Math.round(100 - origPctX);
      const currUrgency = Math.round(100 - pctX);
      const deltaUrgency = currUrgency - origUrgency;
      const origImportance = Math.round(100 - origPctY);
      const currImportance = Math.round(100 - pctY);
      const deltaImportance = currImportance - origImportance;

      const currentQuad: TodoQuadrantId = (typeof EisenhowerUtils !== 'undefined')
        ? EisenhowerUtils.getQuadrantFromCoords(pctX, pctY)
        : (pctX < 50 ? (pctY < 50 ? 'Q1' : 'Q3') : (pctY < 50 ? 'Q2' : 'Q4'));
      highlightActiveQuadrant(currentQuad);

      if (guideX) { guideX.style.top = `${pctY}%`; guideX.style.left = '0%'; guideX.style.width = '100%'; }
      if (guideY) { guideY.style.left = `${pctX}%`; guideY.style.top = '0%'; guideY.style.height = '100%'; }

      const deltaUStr = deltaUrgency > 0 ? `+${deltaUrgency}%` : `${deltaUrgency}%`;
      const deltaIStr = deltaImportance > 0 ? `+${deltaImportance}%` : `${deltaImportance}%`;
      if (pctX < 50) {
        if (pillPctUrgent) { pillPctUrgent.textContent = `${currUrgency}% (${t('todo.originalValue', { value: `${origUrgency}%` })}, ${deltaUStr})`; pillPctUrgent.style.display = 'inline-block'; }
        if (pillPctNotUrgent) pillPctNotUrgent.style.display = 'none';
      } else {
        if (pillPctNotUrgent) { pillPctNotUrgent.textContent = `${100 - currUrgency}% (${t('todo.originalValue', { value: `${100 - origUrgency}%` })}, ${-deltaUrgency > 0 ? '+' : ''}${-deltaUrgency}%)`; pillPctNotUrgent.style.display = 'inline-block'; }
        if (pillPctUrgent) pillPctUrgent.style.display = 'none';
      }
      if (pctY < 50) {
        if (pillPctImportant) { pillPctImportant.textContent = `${currImportance}% (${t('todo.originalValue', { value: `${origImportance}%` })}, ${deltaIStr})`; pillPctImportant.style.display = 'inline-block'; }
        if (pillPctNotImportant) pillPctNotImportant.style.display = 'none';
      } else {
        if (pillPctNotImportant) { pillPctNotImportant.textContent = `${100 - currImportance}% (${t('todo.originalValue', { value: `${100 - origImportance}%` })}, ${-deltaImportance > 0 ? '+' : ''}${-deltaImportance}%)`; pillPctNotImportant.style.display = 'inline-block'; }
        if (pillPctImportant) pillPctImportant.style.display = 'none';
      }
    }
  }

  async function onPointerUp(e: PointerEvent): Promise<void> {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);

    if (!activeDot) return;

    const coords = getEventCoords(e);
    const dx = coords.clientX - startX;
    const dy = coords.clientY - startY;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (guideX) guideX.style.display = 'none';
    if (guideY) guideY.style.display = 'none';
    [pillPctUrgent, pillPctNotUrgent, pillPctImportant, pillPctNotImportant].forEach(el => {
      if (el) { el.textContent = ''; el.style.display = 'none'; }
    });
    resetQuadrantHighlights();
    cleanupGhostDot();
    if (radialDotProxy && radialDotProxy.parentElement) {
      radialDotProxy.parentElement.removeChild(radialDotProxy);
    }
    radialDotProxy = null;

    const minPct = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.MIN_SCATTER_PCT) ? EisenhowerUtils.MIN_SCATTER_PCT : 6;
    const maxPct = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.MAX_SCATTER_PCT) ? EisenhowerUtils.MAX_SCATTER_PCT : 94;

    if (activeIsDraftDot) {
      if (dist > 4 && isDragging) {
        // Dragged draft dot across matrix and released -> open modal with final coords
        const rect = canvas!.getBoundingClientRect();
        const finalPxX = Math.max(20, Math.min(rect.width - 20, dotInitialLeft + dx));
        const finalPxY = Math.max(20, Math.min(rect.height - 20, dotInitialTop + dy));
        const pctX = Math.max(minPct, Math.min(maxPct, (finalPxX / (rect.width || 1)) * 100));
        const pctY = Math.max(minPct, Math.min(maxPct, (finalPxY / (rect.height || 1)) * 100));

        const quad = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getQuadrantFromCoords)
          ? EisenhowerUtils.getQuadrantFromCoords(pctX, pctY)
          : (pctX < 50 ? (pctY < 50 ? 'Q1' : 'Q3') : (pctY < 50 ? 'Q2' : 'Q4'));
        const pri = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getPriorityForQuadrant)
          ? EisenhowerUtils.getPriorityForQuadrant(quad)
          : (quad === 'Q1' ? 'High' : quad === 'Q2' ? 'Medium' : 'Low');

        removeEisenhowerDraftDot();
        void (tbWin().openNewTodoDialog || openNewTodoDialog)({
          priority: pri,
          eisenhowerQuadrant: quad,
          eisenhowerX: Math.round(pctX * 10) / 10,
          eisenhowerY: Math.round(pctY * 10) / 10
        });

      } else if (wasAlreadyDraftDot) {
        // Second click on already-existing draft dot -> open modal with its coords
        const pctX = Math.max(minPct, Math.min(maxPct, _draftDotX));
        const pctY = Math.max(minPct, Math.min(maxPct, _draftDotY));

        const quad = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getQuadrantFromCoords)
          ? EisenhowerUtils.getQuadrantFromCoords(pctX, pctY)
          : (pctX < 50 ? (pctY < 50 ? 'Q1' : 'Q3') : (pctY < 50 ? 'Q2' : 'Q4'));
        const pri = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getPriorityForQuadrant)
          ? EisenhowerUtils.getPriorityForQuadrant(quad)
          : (quad === 'Q1' ? 'High' : quad === 'Q2' ? 'Medium' : 'Low');

        removeEisenhowerDraftDot();
        void (tbWin().openNewTodoDialog || openNewTodoDialog)({
          priority: pri,
          eisenhowerQuadrant: quad,
          eisenhowerX: Math.round(pctX * 10) / 10,
          eisenhowerY: Math.round(pctY * 10) / 10
        });

      } else {
        // First click on empty location: keep draft dot visible on canvas and focus it
        activeDot.classList.remove('dragging');
        if (typeof activeDot.focus === 'function') {
          try { activeDot.focus({ preventScroll: true }); } catch (_) { activeDot.focus(); }
        }
      }

      activeDot = null;
      activeTodoId = null;
      activeClusterId = null;
      activeIsClusterCenter = false;
      activeIsRadialDot = false;
      activeIsDraftDot = false;
      wasAlreadyDraftDot = false;
      clusterInitialTodos = [];
      isDragging = false;
      return;
    }

    if (dist > 4 && isDragging) {
      const rect = canvas!.getBoundingClientRect();

      if (activeIsRadialDot) {
        // Radial dot dragged out of cluster — save individual position
        const finalPxX = Math.max(20, Math.min(rect.width - 20, dotInitialLeft + dx));
        const finalPxY = Math.max(20, Math.min(rect.height - 20, dotInitialTop + dy));
        const pctX = Math.max(minPct, Math.min(maxPct, (finalPxX / (rect.width || 1)) * 100));
        const pctY = Math.max(minPct, Math.min(maxPct, (finalPxY / (rect.height || 1)) * 100));

        const todo = (todosManifest || []).find(t => t.id === activeTodoId);
        if (todo) {
          changeTodo(todo, { eisenhowerX: Math.round(pctX * 10) / 10, eisenhowerY: Math.round(pctY * 10) / 10 });
          const newQuad = (typeof EisenhowerUtils !== 'undefined')
            ? EisenhowerUtils.getQuadrantFromCoords(pctX, pctY)
            : (pctX < 50 ? (pctY < 50 ? 'Q1' : 'Q3') : (pctY < 50 ? 'Q2' : 'Q4'));
          changeTodo(todo, {
            eisenhowerQuadrant: newQuad,
            priority: (typeof EisenhowerUtils !== 'undefined')
              ? EisenhowerUtils.getPriorityForQuadrant(newQuad)
              : (newQuad === 'Q1' ? 'High' : newQuad === 'Q2' ? 'Medium' : 'Low'),
          });
          const persistTodos = typeof saveTodosManifest === 'function'
            ? saveTodosManifest()
            : (typeof StorageAPI !== 'undefined' && StorageAPI.writeTodosManifest ? StorageAPI.writeTodosManifest(todosManifest) : Promise.resolve());
          persistTodos.catch((err: unknown) => {
            console.warn('Could not write todos manifest', err);
            const msg = err instanceof Error ? err.message : String(err);
            if (typeof toast === 'function') toast(t('common.saveFailed', { message: msg }), true);
          });
        }

      } else if (activeIsClusterCenter && clusterInitialTodos.length > 0) {
        // Cluster center drag — apply same delta to every member todo
        const finalPxX = Math.max(20, Math.min(rect.width - 20, dotInitialLeft + dx));
        const finalPxY = Math.max(20, Math.min(rect.height - 20, dotInitialTop + dy));
        const finalPctX = Math.max(minPct, Math.min(maxPct, (finalPxX / (rect.width || 1)) * 100));
        const finalPctY = Math.max(minPct, Math.min(maxPct, (finalPxY / (rect.height || 1)) * 100));
        const deltaPctX = finalPctX - origPctX;
        const deltaPctY = finalPctY - origPctY;

        for (const snap of clusterInitialTodos) {
          const newX = Math.max(minPct, Math.min(maxPct, snap.origX + deltaPctX));
          const newY = Math.max(minPct, Math.min(maxPct, snap.origY + deltaPctY));
          changeTodo(snap.todo, { eisenhowerX: Math.round(newX * 10) / 10, eisenhowerY: Math.round(newY * 10) / 10 });
          const newQuad = (typeof EisenhowerUtils !== 'undefined')
            ? EisenhowerUtils.getQuadrantFromCoords(newX, newY)
            : (newX < 50 ? (newY < 50 ? 'Q1' : 'Q3') : (newY < 50 ? 'Q2' : 'Q4'));
          changeTodo(snap.todo, {
            eisenhowerQuadrant: newQuad,
            priority: (typeof EisenhowerUtils !== 'undefined')
              ? EisenhowerUtils.getPriorityForQuadrant(newQuad)
              : (newQuad === 'Q1' ? 'High' : newQuad === 'Q2' ? 'Medium' : 'Low'),
          });
        }
        const persistTodos = typeof saveTodosManifest === 'function'
          ? saveTodosManifest()
          : (typeof StorageAPI !== 'undefined' && StorageAPI.writeTodosManifest ? StorageAPI.writeTodosManifest(todosManifest) : Promise.resolve());
        persistTodos.catch((err: unknown) => {
          console.warn('Could not write todos manifest', err);
          const msg = err instanceof Error ? err.message : String(err);
          if (typeof toast === 'function') toast(t('common.saveFailed', { message: msg }), true);
        });

      } else if (!activeIsClusterCenter) {
        // Solo dot drag (unchanged behaviour)
        activeDot.classList.remove('dragging');
        const dotRect = activeDot.getBoundingClientRect();
        const newPxX = dotRect.left - rect.left + dotRect.width / 2;
        const newPxY = dotRect.top - rect.top + dotRect.height / 2;
        const pctX = Math.max(minPct, Math.min(maxPct, (newPxX / (rect.width || 1)) * 100));
        const pctY = Math.max(minPct, Math.min(maxPct, (newPxY / (rect.height || 1)) * 100));

        const todo = (todosManifest || []).find(t => t.id === activeTodoId);
        if (todo) {
          changeTodo(todo, { eisenhowerX: Math.round(pctX * 10) / 10, eisenhowerY: Math.round(pctY * 10) / 10 });
          const newQuad = (typeof EisenhowerUtils !== 'undefined')
            ? EisenhowerUtils.getQuadrantFromCoords(pctX, pctY)
            : (pctX < 50 ? (pctY < 50 ? 'Q1' : 'Q3') : (pctY < 50 ? 'Q2' : 'Q4'));
          changeTodo(todo, {
            eisenhowerQuadrant: newQuad,
            priority: (typeof EisenhowerUtils !== 'undefined')
              ? EisenhowerUtils.getPriorityForQuadrant(newQuad)
              : (newQuad === 'Q1' ? 'High' : newQuad === 'Q2' ? 'Medium' : 'Low'),
          });
          const persistTodos = typeof saveTodosManifest === 'function'
            ? saveTodosManifest()
            : (typeof StorageAPI !== 'undefined' && StorageAPI.writeTodosManifest ? StorageAPI.writeTodosManifest(todosManifest) : Promise.resolve());
          persistTodos.catch((err: unknown) => {
            console.warn('Could not write todos manifest', err);
            const msg = err instanceof Error ? err.message : String(err);
            if (typeof toast === 'function') toast(t('common.saveFailed', { message: msg }), true);
          });
        }
      }

      renderTodosBoard();

      // After drag and drop, show hover again for the dropped task
      const droppedDot = activeTodoId ? getScatterDotElement(activeTodoId) : null;
      if (droppedDot && activeTodoId) {
        showEisenhowerQuickActionPopover(null, activeTodoId, droppedDot);
      }

    } else {
      // Clean click — no drag
      activeDot.classList.remove('dragging');
      if (activeIsRadialDot) {
        activeDot.style.opacity = '';
        activeDot.style.pointerEvents = '';
      }
    }

    activeDot = null;
    activeTodoId = null;
    activeClusterId = null;
    activeIsClusterCenter = false;
    activeIsRadialDot = false;
    activeIsDraftDot = false;
    wasAlreadyDraftDot = false;
    clusterInitialTodos = [];
    isDragging = false;
  }

  if (canvas._onPointerDown) {
    canvas.removeEventListener('pointerdown', canvas._onPointerDown);
  }
  canvas._onPointerDown = onPointerDown;
  canvas.addEventListener('pointerdown', onPointerDown);

  if (!_scatterplotInitialized) {
    window.addEventListener('blur', () => { cancelDragState(); closeEisenhowerQuickActionPopover(); removeEisenhowerDraftDot(); });
    window.addEventListener('scroll', () => { hideDotTooltip(0); closeEisenhowerQuickActionPopover(); }, { passive: true });
    window.addEventListener('resize', () => { hideDotTooltip(0); closeEisenhowerQuickActionPopover(); }, { passive: true });
    
    window.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        closeEisenhowerQuickActionPopover();
        removeEisenhowerDraftDot();
        return;
      }
      if (_eisenhowerDraftDot && _eisenhowerDraftDot.parentElement) {
        if (isEditableKeyTarget(ev.target) || isEditableKeyTarget(document.activeElement)) return;
        if (isTodoEditOverlayOpen()) return;
        if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && ev.key && ev.key.length === 1 && ev.key !== ' ') {
          ev.preventDefault();
          openNewTodoFromDraftDot(ev.key);
        }
      }
    });
    
    _scatterplotInitialized = true;
  }
}

// ═══ Eisenhower Quick Action Popover ═══
let _eisenhowerQuickPopover: HTMLDivElement | null = null;
let _eisenhowerQuickPopoverHandlers: {
  close: (ev: MouseEvent) => void;
  esc: (ev: KeyboardEvent) => void;
  pointermove: (e: PointerEvent) => void;
} | null = null;
let _quickPopoverHideTimer: ReturnType<typeof setTimeout> | null = null;
let _activePopoverTargetEl: HTMLElement | null = null;
let _activePopoverTodoId: string | null = null;

function checkDirectionalHover(e: PointerEvent): void {
  if (!_eisenhowerQuickPopover || _eisenhowerQuickPopover.classList.contains('is-closing')) return;

  const mouseX = e.clientX;
  const mouseY = e.clientY;
  const evTarget = e.target as Element | null;

  // 1. If mouse is directly over the popover itself, keep open
  if (evTarget && _eisenhowerQuickPopover.contains(evTarget)) {
    if (_quickPopoverHideTimer) {
      clearTimeout(_quickPopoverHideTimer);
      _quickPopoverHideTimer = null;
    }
    return;
  }

  // 2. If mouse is directly over the originating task dot, keep open
  const currentHoveredDot = evTarget && evTarget.closest ? evTarget.closest('.eisenhower-task-text') : null;
  if (currentHoveredDot && _activePopoverTodoId && currentHoveredDot.getAttribute('data-todo-id') === String(_activePopoverTodoId)) {
    if (_quickPopoverHideTimer) {
      clearTimeout(_quickPopoverHideTimer);
      _quickPopoverHideTimer = null;
    }
    return;
  }

  // 3. If mouse entered a different task dot, handleScatterDotMouseEnter will handle switching immediately
  if (currentHoveredDot && _activePopoverTodoId && currentHoveredDot.getAttribute('data-todo-id') !== String(_activePopoverTodoId)) {
    return;
  }

  // 4. Check if mouse is in the space (bridge corridor) between the task and the popover
  const popRect = _eisenhowerQuickPopover.getBoundingClientRect();
  const taskRect = _activePopoverTargetEl ? _activePopoverTargetEl.getBoundingClientRect() : null;

  if (taskRect) {
    const pad = 18; // Generous corridor tolerance around the task and popover
    const unionMinX = Math.min(popRect.left, taskRect.left) - pad;
    const unionMaxX = Math.max(popRect.right, taskRect.right) + pad;
    const unionMinY = Math.min(popRect.top, taskRect.top) - pad;
    const unionMaxY = Math.max(popRect.bottom, taskRect.bottom) + pad;

    const inBridge = (mouseX >= unionMinX && mouseX <= unionMaxX && mouseY >= unionMinY && mouseY <= unionMaxY);
    if (inBridge) {
      if (_quickPopoverHideTimer) {
        clearTimeout(_quickPopoverHideTimer);
        _quickPopoverHideTimer = null;
      }
      return;
    }
  }

  // 5. Mouse has left the task, the hover, and the space between them -> close
  if (!_quickPopoverHideTimer) {
    _quickPopoverHideTimer = setTimeout(() => {
      closeEisenhowerQuickActionPopover();
    }, 80);
  }
}

function closeEisenhowerQuickActionPopover(immediate = false): void {
  if (_quickPopoverHideTimer) {
    clearTimeout(_quickPopoverHideTimer);
    _quickPopoverHideTimer = null;
  }
  if (_eisenhowerQuickPopoverHandlers?.close) {
    document.removeEventListener('click', _eisenhowerQuickPopoverHandlers.close);
  }
  if (_eisenhowerQuickPopoverHandlers?.esc) {
    document.removeEventListener('keydown', _eisenhowerQuickPopoverHandlers.esc);
  }
  if (_eisenhowerQuickPopoverHandlers?.pointermove) {
    window.removeEventListener('pointermove', _eisenhowerQuickPopoverHandlers.pointermove);
  }
  _eisenhowerQuickPopoverHandlers = null;
  _activePopoverTargetEl = null;
  _activePopoverTodoId = null;

  const pop = _eisenhowerQuickPopover;
  _eisenhowerQuickPopover = null;

  if (pop) {
    if (immediate) {
      pop.remove();
    } else {
      pop.classList.add('is-closing');
      setTimeout(() => {
        pop.remove();
      }, 150);
    }
  }
}
tbWin().closeEisenhowerQuickActionPopover = closeEisenhowerQuickActionPopover;

async function setTodoQuickStatus(todoId: string, newStatus: string): Promise<void> {
  const todo = getTodoById(todoId);
  if (!todo) return;

  const prevPriority = todo.priority || 'Medium';
  const prevStatus = todo.status || '';

  if (newStatus === 'wip') {
    changeTodo(todo, { status: 'WIP' });
    if (todo.priority === 'Done') {
      changeTodo(todo, { priority: todo.originalPriority || (todo.eisenhowerQuadrant || 'Q2') });
    }
  } else if (newStatus === 'done') {
    if (todo.priority !== 'Done') {
      changeTodo(todo, { originalPriority: todo.priority });
    }
    changeTodo(todo, { priority: 'Done', status: '' });
    if (prevPriority !== 'Done') TodoRecurrenceEngine.spawnNext(todo);
  } else if (newStatus === 'wont_do') {
    changeTodo(todo, { status: 'wont_do' });
    if (todo.priority === 'Done') {
      changeTodo(todo, { priority: todo.originalPriority || (todo.eisenhowerQuadrant || 'Q2') });
    }
  } else if (newStatus === 'pending') {
    changeTodo(todo, { status: '' });
    if (todo.priority === 'Done') {
      changeTodo(todo, { priority: todo.originalPriority || (todo.eisenhowerQuadrant || 'Q2') });
    }
  }

  changeTodo(todo, { modified: formatLocalDateValue(new Date()) });
  await updateTodoLinkedNote(todo, todo.title || '', todo.priority || 'Medium', todo.originalPriority || prevPriority, prevStatus);
  if (typeof saveTodosManifest === 'function') await saveTodosManifest();
  if (typeof StateBus !== 'undefined') StateBus.emit(`todo:update:${todo.id}`, { todo });

  renderTodosBoard();

  const statusLabel = newStatus === 'wip'
    ? (t('todo.quickStatusWip') || 'In Progress')
    : newStatus === 'done'
    ? (t('todo.quickStatusDone') || 'Done')
    : newStatus === 'wont_do'
    ? (t('todo.statusWontDo') || "Won't Do")
    : (t('todo.quickStatusPending') || 'Pending');

  if (newStatus === 'done') {
    closeEisenhowerQuickActionPopover(true);
    const undoFn = async () => {
      const tObj = getTodoById(todoId);
      if (!tObj) return;
      const restorePri = tObj.originalPriority || prevPriority || (tObj.eisenhowerQuadrant || 'Q2');
      changeTodo(tObj, { priority: restorePri, status: prevStatus || '', modified: formatLocalDateValue(new Date()) });
      const deletedIds = TodoRecurrenceEngine.removeNext(tObj);
      await updateTodoLinkedNote(tObj, tObj.title || '', restorePri, tObj.originalPriority || '', 'Done');
      if (typeof saveTodosManifest === 'function') await saveTodosManifest({ deletedIds });
      if (typeof StateBus !== 'undefined') StateBus.emit(`todo:update:${tObj.id}`, { todo: tObj });
      if (typeof refreshTodoViews === 'function') refreshTodoViews();
      else if (typeof renderTodosBoard === 'function') renderTodosBoard();
      const restoredDot = getScatterDotElement(todoId);
      if (restoredDot) showEisenhowerQuickActionPopover(null, todoId, restoredDot);
    };
    toastAction(t('common.todoMarkedDone') || 'Task marked as completed', t('common.undo') || 'Undo', undoFn, 10000);
  } else {
    const refreshedDot = getScatterDotElement(todoId);
    if (refreshedDot) {
      showEisenhowerQuickActionPopover(null, todoId, refreshedDot);
    } else {
      closeEisenhowerQuickActionPopover(true);
    }
    toast(t('todo.quickStatusUpdated', { status: statusLabel }) || `Status: ${statusLabel}`);
  }
}
tbWin().setTodoQuickStatus = setTodoQuickStatus;

function positionEisenhowerQuickActionPopover(
  popover: HTMLElement | null,
  targetEl: HTMLElement | null,
  e: MouseEvent | PointerEvent | KeyboardEvent | null = null
): void {
  if (!popover) return;
  const popRect = popover.getBoundingClientRect();
  const popWidth = popRect.width || 290;
  const popHeight = popRect.height || 180;

  const viewportWidth = window.innerWidth || 1024;
  const viewportHeight = window.innerHeight || 768;

  const pad = 12;
  const minX = pad;
  const maxX = Math.max(pad, viewportWidth - popWidth - pad);
  const minY = pad;
  const maxY = Math.max(pad, viewportHeight - popHeight - pad);

  if (!targetEl && e && ('clientX' in e || 'pageX' in e)) {
    const mouseE = e as MouseEvent;
    const rawX = typeof mouseE.clientX === 'number' ? mouseE.clientX : mouseE.pageX;
    const rawY = typeof mouseE.clientY === 'number' ? mouseE.clientY : mouseE.pageY;
    let posX = rawX - popWidth / 2;
    let posY = rawY + 10;
    posX = Math.max(minX, Math.min(maxX, posX));
    posY = Math.max(minY, Math.min(maxY, posY));
    popover.style.left = `${Math.round(posX)}px`;
    popover.style.top = `${Math.round(posY)}px`;
    return;
  }

  if (!targetEl) {
    let posX = viewportWidth / 2 - popWidth / 2;
    let posY = viewportHeight / 2 - popHeight / 2;
    posX = Math.max(minX, Math.min(maxX, posX));
    posY = Math.max(minY, Math.min(maxY, posY));
    popover.style.left = `${Math.round(posX)}px`;
    popover.style.top = `${Math.round(posY)}px`;
    return;
  }

  const r = targetEl.getBoundingClientRect();
  const targetCenterX = r.left + r.width / 2;
  const targetCenterY = r.top + r.height / 2;

  // Sibling dots bounding boxes for collision checking (tie-breaker only)
  const siblingRects: DOMRect[] = [];
  const mapCanvas = getEisenhowerRefs().canvasEl;
  if (mapCanvas) {
    const dots = mapCanvas.querySelectorAll('.eisenhower-task-text');
    dots.forEach(d => {
      if (d !== targetEl && !targetEl.contains(d)) {
        siblingRects.push(d.getBoundingClientRect());
      }
    });
  }

  // Candidate placements:
  // Primary axis: Vertical (down preferred, up as primary flip when bottom overflows)
  // Secondary axis: Horizontal (right/left only as last resort when vertical space is completely constrained)
  const candidates = [
    {
      dir: 'down',
      x: targetCenterX - popWidth / 2,
      y: r.bottom + 8,
      penalty: 0
    },
    {
      dir: 'up',
      x: targetCenterX - popWidth / 2,
      y: r.top - popHeight - 8,
      penalty: 2
    },
    {
      dir: 'right',
      x: r.right + 8,
      y: targetCenterY - popHeight / 2,
      penalty: 200
    },
    {
      dir: 'left',
      x: r.left - popWidth - 8,
      y: targetCenterY - popHeight / 2,
      penalty: 220
    }
  ];

  let bestCandidate: { x: number; y: number; dir: string } | null = null;
  let minScore = Infinity;

  candidates.forEach(cand => {
    const clampedX = Math.max(minX, Math.min(maxX, cand.x));
    const clampedY = Math.max(minY, Math.min(maxY, cand.y));

    // Viewport overflow penalty (heavily penalize positions that clip out of viewport)
    let overflowScore = 0;
    if (cand.x < minX) overflowScore += (minX - cand.x) * 4;
    if (cand.x > maxX) overflowScore += (cand.x - maxX) * 4;
    if (cand.y < minY) overflowScore += (minY - cand.y) * 4;
    if (cand.y > maxY) overflowScore += (cand.y - maxY) * 4;

    // Small sibling collision tie-breaker (never enough to trigger horizontal jump over vertical flip)
    const candScreenLeft = clampedX;
    const candScreenTop = clampedY;
    const candScreenRight = candScreenLeft + popWidth;
    const candScreenBottom = candScreenTop + popHeight;

    let collisionScore = 0;
    for (const sib of siblingRects) {
      const noOverlap = (
        candScreenRight <= sib.left ||
        candScreenLeft >= sib.right ||
        candScreenBottom <= sib.top ||
        candScreenTop >= sib.bottom
      );
      if (!noOverlap) {
        const overlapW = Math.min(candScreenRight, sib.right) - Math.max(candScreenLeft, sib.left);
        const overlapH = Math.min(candScreenBottom, sib.bottom) - Math.max(candScreenTop, sib.top);
        collisionScore += (overlapW * overlapH) / 1000;
      }
    }

    const totalScore = cand.penalty + overflowScore + collisionScore;
    if (totalScore < minScore) {
      minScore = totalScore;
      bestCandidate = { x: clampedX, y: clampedY, dir: cand.dir };
    }
  });

  const finalX = bestCandidate ? (bestCandidate as { x: number; y: number }).x : Math.max(minX, Math.min(maxX, targetCenterX - popWidth / 2));
  const finalY = bestCandidate ? (bestCandidate as { x: number; y: number }).y : Math.max(minY, Math.min(maxY, r.bottom + 8));

  popover.style.left = `${Math.round(finalX)}px`;
  popover.style.top = `${Math.round(finalY)}px`;
}
tbWin().positionEisenhowerQuickActionPopover = positionEisenhowerQuickActionPopover;

function showScatterDotContextMenu(e: MouseEvent, todoId: string): boolean {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const evTarget = e?.target as Element | null;
  const dotEl = e ? ((e.currentTarget as HTMLElement | null) || (evTarget && evTarget.closest ? evTarget.closest<HTMLElement>('.eisenhower-task-text') : null)) : null;
  showEisenhowerQuickActionPopover(e, todoId, dotEl);
  return false;
}
tbWin().showScatterDotContextMenu = showScatterDotContextMenu;

function showEisenhowerQuickActionPopover(
  e: Event | null,
  todoId: string,
  targetEl: HTMLElement | null
): void {
  if (e && e.preventDefault && e.type === 'contextmenu') e.preventDefault();
  if (e && e.stopPropagation) e.stopPropagation();

  if (_quickPopoverHideTimer) {
    clearTimeout(_quickPopoverHideTimer);
    _quickPopoverHideTimer = null;
  }

  closeEisenhowerQuickActionPopover(true);
  hideDotTooltip(0);

  const todo = getTodoById(todoId);
  if (!todo) return;

  const quad = getTodoQuadrant(todo);
  const meta = getQuadrantMeta(quad);
  const isDone = todo.priority === 'Done';
  const isWontDo = typeof isTodoWontDo === 'function' ? isTodoWontDo(todo) : (todo.status === 'wont_do');
  const isWip = isTodoWip(todo) && !isDone && !isWontDo;
  const isPending = !isDone && !isWip && !isWontDo;
  const isHighStar = Boolean(todo.isHighPriority);
  const cleanTitle = getCleanTaskTitle(todo);
  const ownerLabel = typeof getTodoOwnerLabel === 'function' ? getTodoOwnerLabel(todo) : null;
  const dueInfo = typeof getTodoDueDateInfo === 'function' ? getTodoDueDateInfo(todo) : null;
  const wsName = todo.workstream || (Array.isArray(todo.major_topic_tags) && todo.major_topic_tags[0]) || '';
  const blockers = typeof TaskGraphEngine !== 'undefined' ? TaskGraphEngine.getUnresolvedBlockers(todo.id) : [];
  const dependents = typeof TaskGraphEngine !== 'undefined' ? TaskGraphEngine.getDependents(todo.id) : [];
  const badgeTextColor = (quad === 'Q2' || meta.color === '#f59e0b') ? '#0f172a' : '#ffffff';

  const popover = document.createElement('div');
  popover.className = 'eisenhower-quick-popover';
  ignoreCurrentTap(popover);
  popover.setAttribute('data-todo-id', todoId);

  // Prevent popover clicks and presses from closing the popover
  popover.onpointerdown = (ev: PointerEvent) => ev.stopPropagation();
  popover.onmousedown = (ev: MouseEvent) => ev.stopPropagation();
  popover.onclick = (ev: MouseEvent) => ev.stopPropagation();

  popover.innerHTML = `
    <div class="eq-popover-header">
      <span class="sl-badge" style="background:${meta.color};color:${badgeTextColor};font-weight:800;padding:3px 8px;border-radius:var(--radius-xs);font-size:var(--font-size-caption);">${escH(quad)} · ${escH(meta.shortLabel)}</span>
      <div class="eq-header-actions">
        <button type="button" class="eq-header-btn${isHighStar ? ' is-starred' : ''}" id="eq-star-btn" title="${escA(t('todo.starPriority') || 'Toggle Star Priority')}">
          ${isHighStar ? '★' : '☆'}
        </button>
        <button type="button" class="eq-header-btn" id="eq-close-btn" title="${escA(t('todo.closeOverlay') || 'Close')}">✕</button>
      </div>
    </div>
    <div class="eq-popover-title">${escH(cleanTitle)}</div>
    ${(ownerLabel || dueInfo || wsName) ? `
      <div class="eq-popover-meta">
        ${wsName ? `<span class="todo-badge-workstream" title="${escA((t('todo.workstreamLabel') || 'Workstream') + ': ' + wsName)}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 9v12"/><path d="M18 9a9 9 0 0 0-9 9"/></svg> <span>${escH(wsName)}</span></span>` : ''}
        ${ownerLabel ? `<span>${iconHtml('user', 12)} ${escH(ownerLabel)}</span>` : ''}
        ${dueInfo ? `<span>${iconHtml('calendar', 12)} ${escH(dueInfo.dayLabel)}</span>` : ''}
      </div>
    ` : ''}
    ${blockers.length > 0 ? `
      <div class="eq-popover-blockers">
        ${iconHtml('lock', 12)} <strong>${escH(t('todo.blockedBy') || 'Blocked by')}:</strong> ${escH(blockers.map(b => getCleanTaskTitle(b)).join(', '))}
      </div>
    ` : ''}
    ${dependents.length > 0 ? `
      <div class="eq-popover-dependents">
        ${iconHtml('link', 12)} <strong>${escH(t('todo.blocks') || 'Blocks')}:</strong> ${escH(dependents.map(d => getCleanTaskTitle(d)).join(', '))}
      </div>
    ` : ''}
    <div class="eq-status-strip">
      <button type="button" class="eq-status-btn status-pending${isPending ? ' active' : ''}" id="eq-status-pending" title="${escA(t('todo.quickStatusPendingTooltip') || 'Set task status to Pending (To Do)')}">
        ${getTodoStatusIconSvg('pending', 13)} <span>${escH(t('todo.quickStatusPending') || 'Pending')}</span>
      </button>
      <button type="button" class="eq-status-btn status-wip${isWip ? ' active' : ''}" id="eq-status-wip" title="${escA(t('todo.quickStatusWipTooltip') || 'Set task status to Work in Progress (WIP)')}">
        ${getTodoStatusIconSvg('wip', 13)} <span>${escH(t('todo.quickStatusWip') || 'In Progress')}</span>
      </button>
      <div class="eq-status-done-wrap${isWontDo ? ' is-wontdo-active' : ''}">
        <button type="button" class="eq-status-btn status-done${isDone ? ' active' : ''}" id="eq-status-done" title="${escA(t('todo.quickStatusDoneTooltip') || 'Mark this task as completed')}">
          ${getTodoStatusIconSvg('done', 13)} <span>${escH(t('todo.quickStatusDone') || 'Done')}</span>
        </button>
        <div class="eq-status-done-submenu">
          <button type="button" class="eq-status-btn status-wontdo${isWontDo ? ' active' : ''}" id="eq-status-wontdo" title="${escA(t('todo.quickStatusWontDoTooltip') || "Set task status to Won't Do")}">
            ${getTodoStatusIconSvg('wont_do', 13)} <span>${escH(t('todo.statusWontDo') || "Won't Do")}</span>
          </button>
        </div>
      </div>
    </div>
    <div class="eq-popover-actions">
      <button type="button" class="eq-action-btn-main" id="eq-edit-btn" title="${escA(t('todo.editTodoTooltip') || 'Open full modal to edit task details')}">
        ${iconHtml('edit')} ${escH(t('todo.editTodo') || 'Edit Todo')}
      </button>
      <button type="button" class="eq-action-icon-btn" id="eq-sched-btn" title="${escA(t('todo.scheduleWorkSession') || 'Schedule Work Session')}">
        ${iconHtml('calendar')}
      </button>
      <button type="button" class="eq-action-icon-btn btn-danger" id="eq-del-btn" title="${escA(t('todo.deleteTooltip') || 'Delete')}">
        ${iconHtml('trash')}
      </button>
    </div>
  `;

  document.body.appendChild(popover);
  _eisenhowerQuickPopover = popover;

  // Hover persistence: keep open when mouse enters popover
  popover.addEventListener('mouseenter', () => {
    if (_quickPopoverHideTimer) {
      clearTimeout(_quickPopoverHideTimer);
      _quickPopoverHideTimer = null;
    }
  });

  popover.addEventListener('mouseleave', () => {
    if (!_quickPopoverHideTimer) {
      _quickPopoverHideTimer = setTimeout(() => {
        closeEisenhowerQuickActionPopover();
      }, 100);
    }
  });

  // Target element resolution
  if (!targetEl) {
    const evTarget = e?.target as Element | null;
    targetEl = (evTarget && evTarget.closest) ? evTarget.closest<HTMLElement>('.eisenhower-task-text') : null;
  }
  if (!targetEl) {
    targetEl = getScatterDotElement(todoId);
  }

  positionEisenhowerQuickActionPopover(popover, targetEl, e as MouseEvent | PointerEvent | KeyboardEvent | null);

  // Attach button events
  popover.querySelector('#eq-close-btn')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    closeEisenhowerQuickActionPopover();
  });

  popover.querySelector('#eq-star-btn')?.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    await toggleTodoHighPriority(todoId);
    const refreshedDot = getScatterDotElement(todoId);
    showEisenhowerQuickActionPopover(null, todoId, refreshedDot);
  });

  popover.querySelector('#eq-status-pending')?.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    await setTodoQuickStatus(todoId, 'pending');
  });

  popover.querySelector('#eq-status-wip')?.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    await setTodoQuickStatus(todoId, 'wip');
  });

  popover.querySelector('#eq-status-done')?.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    await setTodoQuickStatus(todoId, 'done');
  });

  popover.querySelector('#eq-status-wontdo')?.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    await setTodoQuickStatus(todoId, 'wont_do');
  });

  popover.querySelector('#eq-edit-btn')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    closeEisenhowerQuickActionPopover(true);
    void openTodoOverlay(todoId);
  });

  popover.querySelector('#eq-sched-btn')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    closeEisenhowerQuickActionPopover(true);
    const cleanTitleVal = typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : (todo.title || todoId);
    if (typeof quickScheduleTodo === 'function') quickScheduleTodo(todoId, cleanTitleVal);
    else if (typeof openPlanEventModal === 'function') openPlanEventModal({ type: 'todo', title: cleanTitleVal, todoId });
  });

  popover.querySelector('#eq-del-btn')?.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    closeEisenhowerQuickActionPopover(true);
    await deleteTodoById(todoId);
  });

  // Clicking outside or pressing escape closes it
  const closeOnOutsideClick = (ev: MouseEvent) => {
    const evTarget = ev.target as Node | null;
    if (_eisenhowerQuickPopover && evTarget && !_eisenhowerQuickPopover.contains(evTarget)) {
      if (_activePopoverTargetEl && _activePopoverTargetEl.contains(evTarget)) return;
      closeEisenhowerQuickActionPopover();
    }
  };
  const closeOnEsc = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      closeEisenhowerQuickActionPopover();
    }
  };

  _activePopoverTargetEl = targetEl;
  _activePopoverTodoId = todoId;

  window.addEventListener('pointermove', checkDirectionalHover, { passive: true });
  _eisenhowerQuickPopoverHandlers = { 
    close: closeOnOutsideClick, 
    esc: closeOnEsc,
    pointermove: checkDirectionalHover
  };

  setTimeout(() => {
    if (_eisenhowerQuickPopover === popover) {
      document.addEventListener('click', closeOnOutsideClick);
    }
  }, 0);
  document.addEventListener('keydown', closeOnEsc);
}
tbWin().showEisenhowerQuickActionPopover = showEisenhowerQuickActionPopover;

// ═══ Non-Blocking Top-Attached Tooltips ═══
let _tooltipHideTimer: ReturnType<typeof setTimeout> | null = null;

function positionDotTooltipAboveTarget(_dotEl: HTMLElement | null): void {
  // Dot tooltips are superseded by showEisenhowerQuickActionPopover.
}

function toggleEisenhowerCriticalPath(): void {
  showEisenhowerCriticalPath = !showEisenhowerCriticalPath;
  renderTodosBoard();
}
tbWin().toggleEisenhowerCriticalPath = toggleEisenhowerCriticalPath;

function handleScatterDotMouseEnter(e: MouseEvent | null, todoId: string): void {
  if (isDragging) return;
  if (_quickPopoverHideTimer) {
    clearTimeout(_quickPopoverHideTimer);
    _quickPopoverHideTimer = null;
  }

  const evTarget = e?.target as Element | null;
  const dotEl = e ? ((e.currentTarget as HTMLElement | null) || (evTarget && evTarget.closest ? evTarget.closest<HTMLElement>('.eisenhower-task-text') : null)) : null;

  if (!_eisenhowerQuickPopover || _eisenhowerQuickPopover.getAttribute('data-todo-id') !== String(todoId)) {
    showEisenhowerQuickActionPopover(e, todoId, dotEl);
  }

  const canvas = getEisenhowerRefs().canvasEl;
  if (!canvas || !todoId || typeof TaskGraphEngine === 'undefined') return;

  const prereqIds = new Set(TaskGraphEngine.getPrerequisites(todoId).map(t => String(t.id)));
  const depIds = new Set(TaskGraphEngine.getDependents(todoId).map(t => String(t.id)));

  if (prereqIds.size === 0 && depIds.size === 0) return;

  canvas.classList.add('has-dependency-hover');

  canvas.querySelectorAll('.eisenhower-task-text').forEach(dot => {
    const id = dot.getAttribute('data-todo-id');
    if (!id) return;
    if (id === String(todoId)) {
      dot.classList.add('is-hover-focus');
    } else if (prereqIds.has(id)) {
      dot.classList.add('is-upstream-blocker');
    } else if (depIds.has(id)) {
      dot.classList.add('is-downstream-dependent');
    }
  });

  canvas.querySelectorAll('.eis-dep-vector').forEach(vec => {
    const fromId = vec.getAttribute('data-from-id');
    const toId = vec.getAttribute('data-to-id');
    if (fromId === String(todoId) || toId === String(todoId)) {
      vec.classList.add('is-highlighted-vector');
    }
  });
}
tbWin().handleScatterDotMouseEnter = handleScatterDotMouseEnter;

function handleScatterDotMouseLeave(_e: MouseEvent | null, todoId: string): void {
  if (_eisenhowerQuickPopover && _activePopoverTodoId === String(todoId)) {
    if (!_quickPopoverHideTimer) {
      _quickPopoverHideTimer = setTimeout(() => {
        closeEisenhowerQuickActionPopover();
      }, 120);
    }
  }

  const canvas = getEisenhowerRefs().canvasEl;
  if (!canvas) return;
  canvas.classList.remove('has-dependency-hover');
  canvas.querySelectorAll('.eisenhower-task-text').forEach(dot => {
    dot.classList.remove('is-hover-focus', 'is-upstream-blocker', 'is-downstream-dependent');
  });
  canvas.querySelectorAll('.eis-dep-vector').forEach(vec => {
    vec.classList.remove('is-highlighted-vector');
  });
}
tbWin().handleScatterDotMouseLeave = handleScatterDotMouseLeave;

function showDotTooltip(e: MouseEvent | null, todoId: string): void {
  const evTarget = e?.target as Element | null;
  const dotEl = e ? ((e.currentTarget as HTMLElement | null) || (evTarget && evTarget.closest ? evTarget.closest<HTMLElement>('.eisenhower-task-text') : null)) : null;
  showEisenhowerQuickActionPopover(e, todoId, dotEl);
}
tbWin().showDotTooltip = showDotTooltip;

function showClusterTooltip(_e: Event | null, _count: number, _primaryQuad: string, _shortLabel: string): void {
  // Overlapping cluster dot hover suppressed per requirement
}
tbWin().showClusterTooltip = showClusterTooltip;

function hideDotTooltip(_delay = 80): void {
  if (_tooltipHideTimer) {
    clearTimeout(_tooltipHideTimer);
    _tooltipHideTimer = null;
  }
}

const _clusterTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

function handleClusterMouseEnter(groupEl: HTMLElement | null, clusterId: string): void {
  if (_clusterTimeouts.has(clusterId)) {
    clearTimeout(_clusterTimeouts.get(clusterId));
    _clusterTimeouts.delete(clusterId);
  }
  if (groupEl) groupEl.classList.add('is-expanded');
}

function handleClusterMouseLeave(groupEl: HTMLElement | null, clusterId: string): void {
  if (_clusterTimeouts.has(clusterId)) {
    clearTimeout(_clusterTimeouts.get(clusterId));
  }
  const timer = setTimeout(() => {
    if (groupEl && !groupEl.classList.contains('is-pinned')) {
      groupEl.classList.remove('is-expanded');
    }
    _clusterTimeouts.delete(clusterId);
  }, 220);
  _clusterTimeouts.set(clusterId, timer);
}

function handleClusterClick(event: Event | null, clusterId: string): void {
  if (event) event.stopPropagation();
  const group = getClusterGroupElement(clusterId);
  if (!group) return;
  const isPinned = group.classList.toggle('is-pinned');
  if (isPinned) {
    group.classList.add('is-expanded');
  } else {
    group.classList.remove('is-expanded');
  }
}

function expandRadialCluster(clusterId: string): void {
  const group = getClusterGroupElement(clusterId);
  if (group) group.classList.add('is-expanded');
}

function collapseRadialCluster(clusterId: string): void {
  const group = getClusterGroupElement(clusterId);
  if (group) {
    group.classList.remove('is-expanded');
    group.classList.remove('is-pinned');
  }
}

function toggleRadialCluster(clusterId: string): void {
  handleClusterClick(null, clusterId);
}

tbWin().handleClusterMouseEnter = handleClusterMouseEnter;
tbWin().handleClusterMouseLeave = handleClusterMouseLeave;
tbWin().handleClusterClick = handleClusterClick;
tbWin().expandRadialCluster = expandRadialCluster;
tbWin().collapseRadialCluster = collapseRadialCluster;
tbWin().toggleRadialCluster = toggleRadialCluster;

document.addEventListener('click', (e: MouseEvent) => {
  const evTarget = e.target as Element | null;
  if (!evTarget || !evTarget.closest('.eisenhower-cluster-group')) {
    getAllClusterGroupElements().forEach(group => {
      group.classList.remove('is-pinned', 'is-expanded');
    });
  }
});

function openQuadrantDetailOverlay(qKey: string): void {
  hideDotTooltip(0);
  const meta = getQuadrantMeta(qKey);

  let items = (todosManifest || []).filter(t => t && t.priority !== 'Done' && isUserTask(t) && getTodoQuadrant(t) === qKey);

  if (!showDelegatedTodos) {
    items = items.filter(t => !isTodoDelegated(t));
  }

  const activeWsFilter = eisenhowerWorkstreamFilter;
  if (activeWsFilter) {
    items = items.filter(t => {
      const ws = (t.workstream || (Array.isArray(t.major_topic_tags) && t.major_topic_tags[0]) || '').trim();
      if (activeWsFilter === 'Other' || activeWsFilter === 'Autre') {
        return !ws || ['other', 'autre'].includes(ws.toLowerCase());
      }
      return ws.toLowerCase() === activeWsFilter.toLowerCase();
    });
  }

  items.sort((a, b) => {
    const ya = typeof a.eisenhowerY === 'number' ? a.eisenhowerY : 50;
    const yb = typeof b.eisenhowerY === 'number' ? b.eisenhowerY : 50;
    if (ya !== yb) return ya - yb;
    const xa = typeof a.eisenhowerX === 'number' ? a.eisenhowerX : 50;
    const xb = typeof b.eisenhowerX === 'number' ? b.eisenhowerX : 50;
    return xa - xb;
  });

  let reactRank = 1;
  openTodoQuadrantOverlayWithFlush({
    qKey,
    color: meta.color,
    actionTitle: meta.actionTitle,
    count: items.length,
    cards: items.map(todo => buildTodoCardData(todo, reactRank++)),
    callbacks: buildTodoCardCallbacks(),
    onCreateInQuadrant: (key: string) => {
      closeQuadrantDetailOverlay();
      showNewTodoInQuadrant(key);
    },
  });
}

function closeQuadrantDetailOverlay(): void {
  closeTodoQuadrantOverlayStore();
}

tbWin().showDotTooltip = showDotTooltip;
tbWin().hideDotTooltip = hideDotTooltip;
tbWin().openQuadrantDetailOverlay = openQuadrantDetailOverlay;
tbWin().closeQuadrantDetailOverlay = closeQuadrantDetailOverlay;
tbWin().handleScatterDotKeyDown = handleScatterDotKeyDown;

tbWin().EisenhowerBoard = {
  render: renderTodosBoard,
  setMode: setEisenhowerViewMode,
  toggleColumn: toggleMatrixColumn,
  toggleRow: toggleMatrixRow,
  openDetail: openQuadrantDetailOverlay,
  closeDetail: closeQuadrantDetailOverlay
};

// ═══ Todos In-Task Checklist Engine ═══
const TodoChecklistEngine = {
  getProgress(todo: BoardTodoRecord | null | undefined) {
    const list = Array.isArray(todo?.checklist) ? todo.checklist : [];
    const total = list.length;
    if (total === 0) return { total: 0, completed: 0, percentage: 0, text: '0/0' };
    const completed = list.filter(item => Boolean(item.done)).length;
    const percentage = (completed / total) * 100;
    return {
      total,
      completed,
      percentage,
      text: `${completed}/${total}`
    };
  },

  addItem(todoId: string, text: string): TodoEditorChecklistItem | null {
    if (!text || !text.trim()) return null;
    const manifestList = tbGlobal().todosManifest || (typeof todosManifest !== 'undefined' ? todosManifest : []);
    const todo = manifestList.find(t => String(t.id) === String(todoId));
    if (!todo) return null;
    const newItem: TodoEditorChecklistItem = {
      id: 'chk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      text: text.trim(),
      done: false
    };
    changeTodo(todo, { checklist: [...(Array.isArray(todo.checklist) ? todo.checklist : []), newItem] });
    if (typeof saveTodosManifest === 'function') void saveTodosManifest();
    return newItem;
  },

  toggleItem(todoId: string, itemId: string, done?: boolean): boolean {
    const manifestList = tbGlobal().todosManifest || (typeof todosManifest !== 'undefined' ? todosManifest : []);
    const todo = manifestList.find(t => String(t.id) === String(todoId));
    if (!todo || !Array.isArray(todo.checklist)) return false;
    const item = todo.checklist.find(i => String(i.id) === String(itemId));
    if (!item) return false;
    changeTodo(todo, () => { item.done = done !== undefined ? Boolean(done) : !item.done; });
    if (typeof saveTodosManifest === 'function') void saveTodosManifest();
    return true;
  },

  removeItem(todoId: string, itemId: string): boolean {
    const manifestList = tbGlobal().todosManifest || (typeof todosManifest !== 'undefined' ? todosManifest : []);
    const todo = manifestList.find(t => String(t.id) === String(todoId));
    if (!todo || !Array.isArray(todo.checklist)) return false;
    const item = todo.checklist.find(i => String(i.id) === String(itemId));
    if (!item) return false;
    changeTodo(todo, { checklist: todo.checklist.filter(i => i !== item) });
    if (typeof saveTodosManifest === 'function') void saveTodosManifest();
    return true;
  }
};
tbWin().TodoChecklistEngine = TodoChecklistEngine;

// ═══ Recurring Tasks Engine ═══
const TodoRecurrenceEngine = {
  calculateNextDueDate(baseDateStr?: string, freq?: string, interval: number | string = 1): string {
    const base = baseDateStr ? parseLocalDateValue(baseDateStr) : new Date();
    if (!base) return formatLocalDateValue(new Date());

    const next = new Date(base.getTime());
    const intv = Math.max(1, parseInt(String(interval), 10) || 1);

    if (freq === 'daily') {
      next.setDate(next.getDate() + intv);
    } else if (freq === 'weekly') {
      next.setDate(next.getDate() + (7 * intv));
    } else if (freq === 'biweekly') {
      next.setDate(next.getDate() + (14 * intv));
    } else if (freq === 'monthly') {
      const day = next.getDate();
      next.setDate(1);
      next.setMonth(next.getMonth() + intv);
      next.setDate(Math.min(day, new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate())); // the 31st, in a shorter month
    } else {
      next.setDate(next.getDate() + (7 * intv));
    }

    return formatLocalDateValue(next);
  },

  /** Adds the next task of a repeating one that was just finished; the caller saves. */
  spawnNext(todo: BoardTodoRecord | null | undefined): BoardTodoRecord | null {
    if (!todo?.recurrence?.enabled) return null;
    if (todo.nextTodoId && todosManifest.some(other => String(other.id) === String(todo.nextTodoId))) return null;

    const rec = todo.recurrence;
    const today = formatLocalDateValue(new Date());
    const openPriority = todo.priority === 'Done'
      ? (todo.originalPriority && todo.originalPriority !== 'Done' ? todo.originalPriority : (todo.eisenhowerQuadrant || 'Q2'))
      : todo.priority;
    const spawnedTodo: Draft<BoardTodoRecord> = {
      ...todo,
      id: 'todo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      priority: openPriority,
      status: 'To Do',
      dueDate: this.calculateNextDueDate(todo.dueDate, rec.freq, rec.interval),
      checklist: Array.isArray(todo.checklist)
        ? todo.checklist.map(c => ({ ...c, id: 'chk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), done: false }))
        : [],
      created: today,
      modified: today,
      created_at: new Date().toISOString(),
      recurrence: { ...rec }
    };
    // These belong to the finished task: its place in the note, its progress, its successor
    delete spawnedTodo.originalPriority;
    delete spawnedTodo.noteTodoMarkerId;
    delete spawnedTodo.updates;
    delete spawnedTodo.nextTodoId;
    if (spawnedTodo.delegatedDate) spawnedTodo.delegatedDate = today;

    changeTodo(todo, { nextTodoId: spawnedTodo.id });
    addTodos(spawnedTodo);
    return spawnedTodo;
  },

  /** Takes back the task that finishing this one added; returns the ids to delete on saving. */
  removeNext(todo: BoardTodoRecord): string[] {
    const next = todo.nextTodoId ? todosManifest.find(other => String(other.id) === String(todo.nextTodoId)) : null;
    changeTodo(todo, { nextTodoId: '' });
    if (!next || next.priority === 'Done') return [];
    setTodos(todosManifest.filter(other => other !== next));
    return [String(next.id)];
  },

  completeAndSpawnNext(todoId: string): BoardTodoRecord | null {
    const todo = todosManifest.find(t => String(t.id) === String(todoId));
    if (!todo) return null;

    changeTodo(todo, { status: 'Done' });

    const spawnedTodo = this.spawnNext(todo);
    if (typeof saveTodosManifest === 'function') void saveTodosManifest();
    return spawnedTodo;
  }
};
tbWin().TodoRecurrenceEngine = TodoRecurrenceEngine;

// ═══ Todos Filter & Search Engine ═══
const TodoFilterEngine = {
  currentFilter: {
    query: '',
    assignee: 'all',
    priority: 'all',
    status: 'all',
    workstream: 'all'
  } as Required<TodoFilterCriteria>,

  filterList(list: BoardTodoRecord[], criteria: TodoFilterCriteria = {}): BoardTodoRecord[] {
    if (!Array.isArray(list)) return [];
    const q = (criteria.query !== undefined ? criteria.query : this.currentFilter.query || '').trim().toLowerCase();
    const assignee = criteria.assignee !== undefined ? criteria.assignee : this.currentFilter.assignee;
    const priority = criteria.priority !== undefined ? criteria.priority : this.currentFilter.priority;
    const status = criteria.status !== undefined ? criteria.status : this.currentFilter.status;
    const workstream = criteria.workstream !== undefined ? criteria.workstream : this.currentFilter.workstream;

    return list.filter(item => {
      if (!item) return false;

      if (q) {
        const title = (item.title || '').toLowerCase();
        const owner = (item.owner || '').toLowerCase();
        const ws = (item.workstream || '').toLowerCase();
        const tags = Array.isArray(item.tags) ? item.tags.join(' ').toLowerCase() : '';
        const chkText = Array.isArray(item.checklist) ? item.checklist.map(c => c.text).join(' ').toLowerCase() : '';
        const match = title.includes(q) || owner.includes(q) || ws.includes(q) || tags.includes(q) || chkText.includes(q);
        if (!match) return false;
      }

      if (assignee && assignee !== 'all') {
        const itemOwner = item.owner || '';
        if (assignee === 'me') {
          const username = (typeof currentUsername !== 'undefined' && currentUsername) ? currentUsername : 'me';
          if (itemOwner.toLowerCase() !== username.toLowerCase() && itemOwner.toLowerCase() !== 'me') return false;
        } else if (itemOwner.toLowerCase() !== assignee.toLowerCase()) {
          return false;
        }
      }

      if (priority && priority !== 'all') {
        if (item.priority !== priority && item.eisenhowerQuadrant !== priority) return false;
      }

      if (status && status !== 'all') {
        const itemStatus = (item.status || '').toLowerCase();
        const normFilterStatus = String(status).toLowerCase();
        if (normFilterStatus === 'wont_do' || normFilterStatus === "won't do" || normFilterStatus === 'wontdo') {
          if (typeof isTodoWontDo === 'function') {
            if (!isTodoWontDo(item)) return false;
          } else if (item.status !== 'wont_do') {
            return false;
          }
        } else if (normFilterStatus === 'wip') {
          if (typeof isTodoWip === 'function') {
            if (!isTodoWip(item)) return false;
          } else if (item.status !== 'WIP') {
            return false;
          }
        } else if (normFilterStatus === 'done') {
          if (item.priority !== 'Done' && itemStatus !== 'done') return false;
        } else if (normFilterStatus === 'pending') {
          const isDoneItem = item.priority === 'Done';
          const isWipItem = typeof isTodoWip === 'function' ? isTodoWip(item) : item.status === 'WIP';
          const isWontDoItem = typeof isTodoWontDo === 'function' ? isTodoWontDo(item) : item.status === 'wont_do';
          if (isDoneItem || isWipItem || isWontDoItem) return false;
        } else if (item.status !== status) {
          return false;
        }
      }

      if (workstream && workstream !== 'all') {
        if (item.workstream !== workstream) return false;
      }

      return true;
    });
  }
};
tbWin().TodoFilterEngine = TodoFilterEngine;

function onTodosSearchInput(val: string): void {
  if (typeof TodoFilterEngine !== 'undefined') {
    TodoFilterEngine.currentFilter.query = val;
  }
  renderTodosBoard();
  const inp = getEisenhowerRefs().searchInputEl;
  if (inp) {
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  }
}
tbWin().onTodosSearchInput = onTodosSearchInput;

export function installTodosBoardModule(): void {
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  const defaults: Record<string, unknown> = {
    eisenhowerViewMode: (typeof localStorage !== 'undefined' && localStorage.getItem('eisenhowerViewMode')) || 'graph',
    eisenhowerWorkstreamFilter: (typeof localStorage !== 'undefined' && localStorage.getItem('eisenhowerWorkstreamFilter')) || null,
    showDelegatedTodos: typeof localStorage !== 'undefined' && localStorage.getItem('showDelegatedTodos') === 'true',
    delegatedWorkstreamCollapsed: new Set(),
    ganttTimeScale: (typeof localStorage !== 'undefined' && localStorage.getItem('ganttTimeScale')) || '4w',
    ganttTaskScope: (typeof localStorage !== 'undefined' && localStorage.getItem('ganttTaskScope')) || 'delegated',
    _todoModalDelegatedDate: '',
    _todoModalDependsOn: [],
    _todoModalUpdates: [],
    _selectedMergeCandidateId: null,
    _todoOverlayFile: null,
  };
  for (const [k, v] of Object.entries(defaults)) {
    g[k] = v;
    if (typeof globalThis !== 'undefined') {
      (globalThis as unknown as Record<string, unknown>)[k] = v;
    }
  }
  const exportsObj: Record<string, unknown> = {
    setGanttTimeScale,
    setGanttTaskScope,
    isTodoDelegated,
    toggleDelegatedWorkstreamGroup,
    getDefinedWorkstreamsList,
    setEisenhowerWorkstreamFilter,
    toggleShowDelegatedTodos,
    toggleMatrixColumn,
    toggleMatrixRow,
    setEisenhowerViewMode,
    getTodoScatterCoordinates,
    getCleanTaskTitle,
    truncateTaskText,
    clusterScatterItems,
    getQuadrantMeta,
    buildTodoCardData,
    buildTodoCardCallbacks,
    buildTodosBoardViewState,
    finalizeTodosBoardInteractions,
    renderTodosBoard,
    handleScatterDotKeyDown,
    showNewTodoInQuadrant,
    closeTodoContextMenu,
    showTodoCardContextMenu,
    updateTodoLinkedNote,
    removeTodoFromAllNotes,
    deleteTodoById,
    setTodoDoneById,
    reopenTodoById,
    toggleTodoWipById,
    openTodoOverlayInEditMode,
    updateNewTodoPinColor,
    populateTodoWorkstreamDropdown,
    openNewTodoDialog,
    enableTodoModalTitleEdit,
    finishTodoModalTitleEdit,
    getTodoEditorUi,
    setTodoEditorUi,
    setTodoMatrixPickerUi,
    isTodoEditOverlayOpen,
    setTodoOverlayBusy,
    getEisenhowerQuadrantLabel,
    updateTodoDueDateDisplay,
    triggerTodoDatePicker,
    onTodoDueDateChanged,
    clearTodoDueDate,
    getTodoStatusIconSvg,
    openTodoStatusCombo,
    closeTodoStatusCombo,
    toggleTodoStatusCombo,
    selectTodoModalStatus,
    setTodoModalStatus,
    onTodoModalQuadrantChanged,
    renderTodoAssocNotes,
    openTodoAssocNote,
    removeTodoAssocNote,
    addTodoAssocNote,
    showTodoAssocNotesDropdown,
    filterTodoAssocNotes,
    renderTodoDepends,
    addTodoDependency,
    removeTodoDependency,
    showTodoDependsDropdown,
    filterTodoDepends,
    handleTodoDependsSearchKeydown,
    _showTodoModalFields,
    _populateTodoModalPickers,
    openTodoOverlay,
    renderTodoChecklistInModal,
    toggleTodoChecklistItemFromUI,
    removeTodoChecklistItemFromUI,
    addTodoChecklistItemFromUI,
    onTodoRecurrenceToggle,
    markTodoDoneFromOverlay,
    toggleWipFromOverlay,
    reopenTodoFromOverlay,
    deleteTodoFromOverlay,
    enterTodoEditMode,
    saveTodoFromOverlay,
    onTodoDelegatedDateChanged,
    renderTodoUpdatesInModal,
    addTodoDatedUpdateFromUI,
    removeTodoDatedUpdate,
    openTodoMergePanel,
    closeTodoMergePanel,
    filterTodoMergeCandidates,
    selectTodoMergeCandidate,
    confirmExecuteTodoMerge,
    getGanttFilteredTasks,
    calculateGanttTimeBounds,
    calculateGanttTimeShift,
    calculateGanttDurationResize,
    buildGanttHoverCardData,
    cancelGanttHoverHide,
    attachGanttHoverCardEvents,
    hideGanttHoverCard,
    showGanttHoverCard,
    showGanttMilestoneHoverCard,
    initGanttDragAndResize,
    scheduleTodoAtDateFromGantt,
    addQuickTaskToWorkstream,
    renderDelegatedTasksGanttHtml,
    toggleTodoDoneFromGantt,
    setDelegatedReturnDateInline,
    pushTodoTo1on1,
    closeQuickUpdatePopover,
    openQuickUpdatePopover,
    saveQuickUpdateFromPopover,
    openSingleTodoMatrixPicker,
    updateSingleTodoMatrixPickerDisplay,
    startSingleTodoMatrixPickerDrag,
    confirmSingleTodoMatrixPicker,
    closeSingleTodoMatrixPicker,
    requestCloseTodoOverlay,
    closeTodoOverlay,
    removeEisenhowerDraftDot,
    openNewTodoFromDraftDot,
    isEditableKeyTarget,
    createOrUpdateEisenhowerDraftDot,
    initScatterplotDragAndDrop,
    checkDirectionalHover,
    closeEisenhowerQuickActionPopover,
    setTodoQuickStatus,
    positionEisenhowerQuickActionPopover,
    showScatterDotContextMenu,
    showEisenhowerQuickActionPopover,
    positionDotTooltipAboveTarget,
    toggleEisenhowerCriticalPath,
    handleScatterDotMouseEnter,
    handleScatterDotMouseLeave,
    showDotTooltip,
    showClusterTooltip,
    hideDotTooltip,
    handleClusterMouseEnter,
    handleClusterMouseLeave,
    handleClusterClick,
    expandRadialCluster,
    collapseRadialCluster,
    toggleRadialCluster,
    openQuadrantDetailOverlay,
    closeQuadrantDetailOverlay,
    TodoChecklistEngine,
    TodoRecurrenceEngine,
    TodoFilterEngine,
    onTodosSearchInput,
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

