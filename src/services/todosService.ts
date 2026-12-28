/**
 * Pure domain service for Todos normalization, workstream membership, priority/status
 * transitions, and DTO-based task creation (Step 3.6a). Zero DOM or UI dependencies.
 */

export interface TodoDomainEntry {
  id: string;
  title?: string;
  text?: string;
  context?: string;
  priority: string;
  originalPriority?: string;
  status?: string;
  eisenhowerQuadrant?: string;
  isHighPriority?: boolean;
  dueDate?: string;
  owner?: string;
  ownerId?: string;
  askedBy?: string;
  askedById?: string;
  assignmentStatus?: string;
  workstream?: string;
  workstreamClearedForNote?: string;
  noteId?: string;
  major_topic_tags?: string[];
  topic_tags?: string[];
  depends_on?: string[];
  created?: string;
  modified?: string;
  [key: string]: unknown;
}

export interface CreateTodoDto {
  id: string;
  title?: string;
  text: string;
  context?: string;
  dueDate?: string;
  priority?: string;
  isHighPriority?: boolean;
  owner?: string;
  ownerId?: string;
  askedBy?: string;
  askedById?: string;
  workstream?: string;
  noteId?: string;
  nowDate?: string;
}

export function normalizeTodoDueDate(
  props: { dueDate?: unknown; due_date?: unknown; deadline?: unknown } | null | undefined,
): string {
  if (!props) return '';
  const raw = props.dueDate ?? props.due_date ?? props.deadline ?? '';
  return typeof raw === 'string' ? raw : String(raw || '');
}

export function mergeTodoEntries<T extends Record<string, unknown>>(
  base: T | null | undefined,
  override: Partial<T> | null | undefined,
): T {
  const merged = { ...(base || {}) } as T;
  for (const [key, value] of Object.entries(override || {})) {
    if (value !== undefined) {
      (merged as Record<string, unknown>)[key] = value;
    }
  }
  return merged;
}

function splitWorkstreamNames(value: unknown): string[] {
  return String(value || '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
}

/** Whether a task is in a workstream; its `workstream` can list several, separated by commas. */
export function isTodoInWorkstream(
  todo: Pick<TodoDomainEntry, 'workstream'> | null | undefined,
  workstream: string | null | undefined,
): boolean {
  const name = String(workstream || '').trim().toLowerCase();
  return (
    Boolean(name) &&
    splitWorkstreamNames(todo?.workstream).some((n) => n.toLowerCase() === name)
  );
}

/** Renames one workstream of a task and keeps its other ones. */
export function renameTodoWorkstream(
  todo: Pick<TodoDomainEntry, 'workstream'>,
  from: string,
  to: string,
): void {
  const source = String(from || '').trim().toLowerCase();
  const names = splitWorkstreamNames(todo.workstream).map((name) =>
    name.toLowerCase() === source ? to : name,
  );
  todo.workstream = [...new Set(names)].join(', ');
}

/** Takes a task out of a workstream (or of several, separated by commas) so that it stays out. */
export function removeTodoFromWorkstream(
  todo: Pick<
    TodoDomainEntry,
    'workstream' | 'major_topic_tags' | 'topic_tags' | 'workstreamClearedForNote' | 'noteId'
  >,
  workstream: string,
): void {
  const removed = new Set(splitWorkstreamNames(workstream).map((name) => name.toLowerCase()));
  const isRemoved = (name: string) => removed.has(name.toLowerCase());
  todo.workstream = splitWorkstreamNames(todo.workstream)
    .filter((name) => !isRemoved(name))
    .join(', ');
  todo.major_topic_tags = (todo.major_topic_tags || []).filter(
    (tag) => !splitWorkstreamNames(tag).some(isRemoved),
  );
  todo.topic_tags = (todo.topic_tags || []).filter((tag) => !isRemoved(tag));
  if (!todo.workstream) {
    todo.workstreamClearedForNote = todo.noteId || '';
  }
}

/** The user's day, not the UTC one: Retro counts a finished task on the day in `modified`. */
function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Builds a normalized Todo entry from an explicit DTO payload (no DOM reads). */
export function createTodoEntry(dto: CreateTodoDto): TodoDomainEntry {
  const nowDate = dto.nowDate || localToday();
  const rawPriority = String(dto.priority || 'Q2').toUpperCase();
  const quadrant = ['Q1', 'Q2', 'Q3', 'Q4'].includes(rawPriority)
    ? rawPriority
    : rawPriority === 'HIGH'
      ? 'Q1'
      : rawPriority === 'LOW'
        ? 'Q3'
        : 'Q2';
  const legacyPriority = quadrant === 'Q1' ? 'High' : quadrant === 'Q3' ? 'Low' : 'Medium';
  const ownerId = dto.ownerId || dto.owner || 'me';
  const hasExternalOwner = Boolean(ownerId && ownerId !== 'me');
  const workstream = String(dto.workstream || '').trim();

  return {
    id: dto.id,
    title: String(dto.title || '').trim(),
    text: String(dto.text || '').trim(),
    context: String(dto.context || '').trim(),
    priority: rawPriority === 'WIP' ? 'Medium' : legacyPriority,
    ...(rawPriority === 'WIP' ? { status: 'WIP', originalPriority: 'Medium' } : {}),
    eisenhowerQuadrant: quadrant,
    isHighPriority: Boolean(dto.isHighPriority || quadrant === 'Q1'),
    dueDate: String(dto.dueDate || '').trim(),
    owner: dto.owner || (ownerId === 'me' ? 'Me' : ownerId),
    ownerId,
    askedBy: String(dto.askedBy || '').trim(),
    askedById: String(dto.askedById || '').trim(),
    assignmentStatus: hasExternalOwner ? 'pending_communication' : 'unassigned',
    ...(workstream ? { workstream, major_topic_tags: [workstream] } : {}),
    ...(dto.noteId ? { noteId: dto.noteId } : {}),
    depends_on: [],
    created: nowDate,
    modified: nowDate,
  };
}

export function applyTodoStatusChange(
  todo: TodoDomainEntry,
  toStatus: string,
  getEffectivePriority: (t: TodoDomainEntry) => string,
  todayStr = localToday(),
): boolean {
  const nextStatus = toStatus === 'WIP' ? 'WIP' : toStatus === 'wont_do' ? 'wont_do' : '';
  if ((todo.status || '') === nextStatus) return false;
  if (todo.priority === 'WIP') {
    todo.priority = getEffectivePriority(todo);
    if (!todo.originalPriority || todo.originalPriority === 'WIP') {
      todo.originalPriority = todo.priority;
    }
  }
  todo.status = nextStatus;
  todo.modified = todayStr;
  return true;
}

export function applyTodoPriorityChange(
  todos: TodoDomainEntry[],
  id: string,
  toPriority: string,
  insertIndex: number | undefined,
  isUserTask: (t: TodoDomainEntry) => boolean,
  getEffectivePriority: (t: TodoDomainEntry) => string,
  todayStr = localToday(),
): TodoDomainEntry[] {
  const todo = todos.find((t) => t && t.id === id);
  if (!todo) return todos;

  if (toPriority === 'WIP') {
    applyTodoStatusChange(todo, 'WIP', getEffectivePriority, todayStr);
  }
  const fromPriority = todo.priority;
  const effectiveFromPriority = getEffectivePriority(todo);
  const otherTodos = todos.filter((t) => t !== todo);
  const targetPriority = toPriority === 'WIP' ? todo.priority || 'Medium' : toPriority;
  const visibleTodos = otherTodos.filter((t) => t.priority === targetPriority && isUserTask(t));

  let insertAt: number;
  if (typeof insertIndex === 'number' && insertIndex >= 0) {
    if (visibleTodos.length === 0) {
      const allWithPriority = otherTodos
        .map((t, i) => ({ t, i }))
        .filter(({ t }) => t.priority === targetPriority);
      const lastOfPriority = allWithPriority[allWithPriority.length - 1];
      insertAt = lastOfPriority ? lastOfPriority.i + 1 : otherTodos.length;
    } else {
      const clampedIdx = Math.min(insertIndex, visibleTodos.length);
      if (clampedIdx >= visibleTodos.length) {
        const lastVisible = visibleTodos[visibleTodos.length - 1];
        const lastIdx = otherTodos.indexOf(lastVisible);
        insertAt = lastIdx >= 0 ? lastIdx + 1 : otherTodos.length;
      } else {
        const targetVisible = visibleTodos[clampedIdx];
        const targetIdx = otherTodos.indexOf(targetVisible);
        insertAt = targetIdx >= 0 ? targetIdx : otherTodos.length;
      }
    }
  } else {
    const allWithPriority = otherTodos
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => t.priority === targetPriority);
    const lastOfPriority = allWithPriority[allWithPriority.length - 1];
    insertAt = lastOfPriority ? lastOfPriority.i + 1 : otherTodos.length;
  }

  if (toPriority === 'Done' && fromPriority !== 'Done') {
    todo.originalPriority = effectiveFromPriority;
  } else if (fromPriority === 'Done' && toPriority !== 'Done') {
    delete todo.originalPriority;
  }
  if (toPriority !== 'WIP') {
    todo.priority = toPriority;
  }
  todo.modified = todayStr;
  return [...otherTodos.slice(0, insertAt), todo, ...otherTodos.slice(insertAt)];
}
