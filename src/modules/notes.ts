import { withOpenNote } from '../services/noteWindows';
import { chatText, mailHtml } from './noteEditor/shareText';
import { sanitizeUntrustedHtml } from '../services/htmlSanitizer';
import { bindLiveGlobals } from './liveGlobals';
import { noteEditorModalsStoreBridge } from '../store/noteEditorModalsStore';
import {
  getContainerElement,
  getNoteEditOverlayElement,
  getOverlayPanelElement,
  getRecoveredNotesModalElement,
  isNoteEditOverlayOpen,
} from '../store/noteEditorHostStore';
import {
  closeAppModal,
  getRegisteredModalElement,
  isAppModalActive,
  openAppModal,
} from '../store/modalStore';
import { changeNote, notesRepository, setNotes, touchNotes } from '../store/domain/notesStore';
import type { Draft } from '../types/draft';
import { addTodos, changeTodo, setTodos, touchTodos } from '../store/domain/todosStore';
import { newTodoDraftRepository } from '../store/ui/newTodoDraftRepository';
import { addPlannerEvents, changePlannerEvent } from '../store/domain/plannerDataStore';
import { setCurrentNote } from '../store/selectionStore';
import { printWithAllImages } from './noteEditor/imagesWhileScrolling';

interface NotesTodoRecord {
  readonly id: string;
  readonly title?: string;
  readonly priority?: string;
  readonly originalPriority?: string;
  readonly status?: string;
  readonly eisenhowerQuadrant?: string;
  readonly eisenhowerX?: number;
  readonly eisenhowerY?: number;
  readonly isHighPriority?: boolean;
  readonly assignmentStatus?: string;
  readonly assignmentConfirmed?: boolean;
  readonly ownerId?: string;
  readonly owner?: string;
  readonly askedById?: string;
  readonly dueDate?: string;
  readonly noteId?: string;
  readonly noteTodoMarkerId?: string;
  readonly context?: string;
  readonly workstream?: string;
  readonly workstreamClearedForNote?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly depends_on?: readonly string[];
  readonly created?: string;
  readonly modified?: string;
  readonly [key: string]: unknown;
}

interface NotesDecisionEntry {
  text: string;
  status: string;
  isLinked: boolean;
  major_topic_tags: string[];
  topic_tags?: string[];
  authority: string;
  impact: string;
  rationale: string;
  context: string;
  noteId?: string;
  noteTitle?: string;
  notePath?: string;
  date?: string;
}

interface NoteStatsRecord {
  todoMarkers: number;
  mentions: number;
  decisions: number;
}

interface NotesRecord {
  readonly id?: string;
  readonly title?: string;
  readonly path: string;
  readonly workstream?: string;
  readonly workstreams?: readonly string[];
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly date?: string;
  readonly modified?: string;
  readonly updatedAt?: number;
  readonly created?: string;
  readonly preview?: string;
  readonly summary?: string;
  readonly mainHTML?: string;
  readonly originalHTML?: string;
  readonly body_html?: string;
  readonly content?: string;
  readonly decisionsReady?: boolean;
  readonly decisions?: readonly NotesDecisionEntry[];
  readonly stats?: NoteStatsRecord;
  readonly reviewed?: boolean;
  readonly [key: string]: unknown;
}

interface ParsedNoteData {
  id: string;
  title: string;
  date: string;
  group_tags: string[];
  major_topic_tags: string[];
  topic_tags: string[];
  extra_tags: string[];
  mainHTML: string;
  workstream: string;
  workstreams: string[];
  reviewed: boolean;
  summary: string;
}

interface EditableNoteData {
  id: string;
  title: string;
  date: string;
  group_tags: string[];
  major_topic_tags: string[];
  topic_tags: string[];
  extra_tags: string[];
  mainHTML: string;
  summary: string;
  [key: string]: unknown;
}

interface NoteEditsInput {
  path?: string;
  title?: string;
  date?: string;
  group_tags?: readonly string[];
  major_topic_tags?: readonly string[];
  topic_tags?: readonly string[];
  extra_tags?: readonly string[];
  mainHTML?: string;
  summary?: string;
  reviewed?: boolean;
  workstream?: string;
  workstreams?: readonly string[];
}

interface NotesPlannerEvent {
  readonly id: string;
  readonly type?: string;
  readonly title?: string;
  readonly date?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly todoId?: string;
  readonly prepForEventId?: string;
  readonly noteId?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly linkedTodoIds?: readonly string[];
  readonly workstream?: string;
  readonly workstreams?: readonly string[];
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly [key: string]: unknown;
}

interface MetadataShardMeta {
  file: string;
  count: number;
  signature: string;
}

interface MetadataShardIndex {
  version: number;
  updatedAt?: string;
  total?: number;
  shardSize?: number;
  shardFiles: string[];
  shards?: MetadataShardMeta[];
}

interface RecoveredNoteDuplicate {
  id: string;
  path: string;
  title: string;
  date: string;
  timeDiffMinutes: number | null;
}

interface StagedRecoveredNote {
  note: NotesRecord;
  source: string;
  rawHtml: string;
  duplicateOf: RecoveredNoteDuplicate | null;
  finalized: boolean;
  assignedBlocTitle?: string;
}

interface NoteGraphIndexState {
  forwardLinks: Map<string, Set<string>>;
  backlinks: Map<string, Set<string>>;
  titleToPathMap: Map<string, string>;
  isHydrated: boolean;
  includesDiskScan?: boolean;
  /** The links of the notes on this device are known, which are not all in a cloud vault */
  includesDeviceScan?: boolean;
}

declare const manifest: NotesRecord[];
declare const todosManifest: NotesTodoRecord[];
declare let todosLoadState: string;
declare let metadataBuffer: NotesRecord[];
declare let metadataById: Map<string, NotesRecord>;
declare let metadataByPath: Map<string, NotesRecord>;
declare let metadataVersion: number;
declare let metadataStorageMode: string;
declare let metadataShardIndexCache: MetadataShardIndex | null;
declare let metadataHydrationProgress: { done: number; total: number; running: boolean };
declare let _saveManifestTimer: ReturnType<typeof setTimeout> | null;
declare let _saveManifestResolveQueue: Array<() => void>;
declare let _manifestSaveInFlight: boolean;
declare let _manifestSavePending: boolean;
declare let _manifestSavePendingWaiters: Array<{ resolve: () => void; reject: (err: unknown) => void }>;
declare const currentNote: NotesRecord | null | undefined;
declare const plannerEvents: NotesPlannerEvent[];
declare let noteGraphIndex: NoteGraphIndexState;

declare const activeTab: string;
declare const rootHandle: FileSystemDirectoryHandle | null | undefined;
declare const settings: Record<string, unknown>;
declare const htmlLRUCache: Map<string, { text?: string }>;
declare const noteContentCache: Record<string, { text?: string } | undefined>;
declare const perfTelemetry: {
  sharding: {
    mode: string;
    shardsDeleted: number;
    shardsWritten: number;
    indexWrites: number;
    partialRewriteCount: number;
    fullRewriteCount: number;
  };
};
declare const StateBus: {
  emit: (topic: string, payload?: unknown) => void;
  on: (topic: string, cb: (...args: unknown[]) => void) => () => void;
};
declare const StorageAPI: {
  readManyNotes: (paths: string[], onNote: (path: string, content: string) => void, options?: { onlyOnDevice?: boolean; isStopped?: () => boolean }) => Promise<void>;
  getStorageEngine?: () => string;
  hasTodosManifest: () => Promise<boolean>;
  readTodosManifest: () => Promise<unknown>;
  readTodosFromBeforeUnlock: () => Promise<unknown>;
  writeTodosManifest: (todos: NotesTodoRecord[]) => Promise<void>;
  writeTodosIndex: (html: string) => Promise<void>;
  isListSaveBlocked?: (listName: string) => boolean;
  isListUnloaded: (listName: string) => boolean;
  startLoad?: () => unknown;
  isWorkspaceLeft?: (load: unknown) => boolean;
  isLoadOutdated?: (load: unknown) => boolean;
  allowListSaves?: (listName: string, load: unknown, data: unknown) => void;
  hasMetadataShardsIndex: () => Promise<boolean>;
  readMetadataShardsIndex: () => Promise<MetadataShardIndex | null>;
  writeMetadataShardsIndex: (indexPayload: MetadataShardIndex) => Promise<void>;
  deleteMetadataShardsIndex: () => Promise<void>;
  readMetadataShard: (shardFile: string) => Promise<{ items?: unknown[] } | null>;
  writeMetadataShard: (shardFile: string, payload: unknown) => Promise<void>;
  deleteMetadataShard: (shardFile: string) => Promise<void>;
  hasMetadataBuffer: () => Promise<boolean>;
  readMetadataBuffer: () => Promise<{ version?: number; items?: unknown[] } | null>;
  writeMetadataBuffer: (payload: unknown) => Promise<void>;
  hasNoteContent: (path: string) => Promise<boolean>;
  readNoteContent: (path: string, options?: { onlyOnDevice?: boolean }) => Promise<string>;
  writeNoteContent: (path: string, html: string, meta?: { title?: string }) => Promise<void>;
  deleteNoteContent: (path: string) => Promise<void>;
  readNotesManifest: () => Promise<NotesRecord[]>;
  writeNotesManifest: (entries: NotesRecord[]) => Promise<void>;
  writeNotesManifestJS: (content: string) => Promise<void>;
  listNoteFiles?: () => Promise<string[]>;
  listLegacyTodoMdFiles: (priority: string) => Promise<string[]>;
  deleteLegacyTodoFile: (priority: string, filename: string) => Promise<void>;
  deleteLegacyTodoOrderFile: () => Promise<void>;
  writeSettings: (s: Record<string, unknown>) => Promise<void>;
  getNoteFromCache?: (path: string) => string | null | undefined;
  _noteCache?: Map<string, string>;
};
declare const FirebaseSyncService: {
  state?: { isUnlocked?: boolean };
  getAllNotes?: () => Promise<Array<Record<string, any>>>;
  getNote?: (id: string) => Promise<Record<string, any> | null>;
} | undefined;
declare const VaultIDBStorage: {
  getAllNotes?: () => Promise<Array<Record<string, any>>>;
} | undefined;
declare const EisenhowerUtils: {
  getQuadrant?: (todo: NotesTodoRecord) => string;
  getPriorityForQuadrant: (quadrant: string) => string;
  getDefaultCoordsForQuadrant?: (quadrant: string, id?: string) => { x: number; y: number };
} | undefined;
declare const turndownService: {
  turndown?: (html: string) => string;
} | undefined;

declare const TodoRecurrenceEngine: { spawnNext: (todo: NotesTodoRecord) => unknown } | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string | null | undefined): string;
declare function escA(s: string | null | undefined): string;
declare function toast(msg: string, isError?: boolean): void;
declare function safeJSON(val: unknown): string;
declare function broadcastSync(msg: Record<string, unknown>): void;
declare function cleanTaskTitleText(str?: string): string;
declare function getTodoById(id: string): NotesTodoRecord | undefined;
declare function getTodosByPriority(priority: string): NotesTodoRecord[];
declare function isTodoWip(todo: NotesTodoRecord | null | undefined): boolean;
declare function isUserTask(todo: NotesTodoRecord | null | undefined): boolean;
declare function getTodoEffectivePriority(todo: NotesTodoRecord | null | undefined): string;
declare function getTodoQuadrant(todo: NotesTodoRecord | null | undefined): string;
declare function getTodoClassForTag(tag: unknown): string | null;
declare function getLabelField(type: string): string;
declare function getCanonicalNotePath(noteOrId: NotesRecord | string | null | undefined): string;
declare function generateNoteId(): string;
declare function getNoteWorkstreamName(note: NotesRecord | null | undefined): string;
declare function formatLocalDateValue(date: Date): string;
declare function getWorkingLanguage(): string;
declare function getNoteLanguage(sampleText?: string): string;
declare function getDefaultNoteTemplateHTML(lang: string, options?: unknown): string;
declare function findNextAvailablePlannerSlot(durationMins: number): { date: string; startTime: string; endTime: string } | null;
declare function openPlanEventModal(prefill?: Record<string, unknown>): void;
declare function getPlannerEventEffectiveNoteId(event: NotesPlannerEvent): string;
declare function normalizePlannerLinkedNoteIds(noteIds: unknown, primaryNoteId?: string): string[];
declare function syncTagsBetweenBlocAndNote(event: NotesPlannerEvent, note: NotesRecord): Promise<void>;
declare function readCollaboratorPicker(containerId: string): string;
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function resolveColleagueId(value: string, options?: Record<string, unknown>): string;
declare function saveLocalSettings(): void;
declare function setLandingBusy(isBusy: boolean, message?: string): void;
declare function setOverlayViewMode(isView: boolean): void;
declare function openNoteOverlay(
  path: string,
  arg2?: unknown,
  arg3?: unknown,
  arg4?: boolean,
  arg5?: unknown,
  options?: Record<string, unknown>
): unknown;
declare function savePlanner(): Promise<void>;
declare function renderPlanner(): void;
declare function renderPlannerInspector(): void;
declare function renderBoard(): void;
declare function renderFilterChips(): void;
declare function renderTodosBoard(): void;
declare function refreshTodoViews(): void;
declare function renderTeamPanel(): void;
declare function renderRetroPanel(): void;
declare function rebuildCollaborativeAggregates(): void;
declare function refreshDecisionListFromMetadataIfAvailable(): void;

const notesWin = (): Record<string, any> => window as unknown as Record<string, any>;
const notesGlobal = (): Record<string, any> => globalThis as unknown as Record<string, any>;

/** Extract plain text from an HTML string using token-safe string stripping. */
function htmlToPlainText(html: string | null | undefined): string {
  if (!html) return '';
  // Only strips when followed by valid HTML markup identifiers (e.g., <div>, </p>, <br/>)
  const text = html.replace(/<\/?[a-zA-Z!/][^>]*>/g, " ");
  return text.replace(/\s+/g, ' ').trim();
}

function mergeTodoEntries(
  base: Partial<NotesTodoRecord> | null | undefined,
  override: Partial<NotesTodoRecord> | null | undefined
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...(base || {}) };
  for (const [key, value] of Object.entries(override || {})) {
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}

function normalizeTodoEntry(entry: Partial<NotesTodoRecord> | null | undefined): NotesTodoRecord | null {
  if (!entry || !entry.id) return null;
  const todo: Draft<NotesTodoRecord> = { ...entry, id: String(entry.id) };
  if (todo.title && typeof todo.title === 'string') {
    todo.title = (typeof cleanTaskTitleText === 'function')
      ? cleanTaskTitleText(todo.title)
      : todo.title.replace(/^todo urgency:\s*(?:High|Medium|Low|Q1|Q2|Q3|Q4|\s*)*/i, '').trim();
  }
  if (todo.priority === 'WIP') {
    const basePriority = todo.originalPriority && todo.originalPriority !== 'WIP' ? todo.originalPriority : 'Medium';
    todo.status = 'WIP';
    todo.priority = basePriority;
    if (!todo.originalPriority || todo.originalPriority === 'WIP') todo.originalPriority = basePriority;
  }
  if (todo.status !== 'WIP' && todo.status !== 'wont_do') delete todo.status;
  if (todo.priority === 'Done' && todo.originalPriority === 'WIP') {
    todo.originalPriority = 'Medium';
  }
  // Ensure Eisenhower quadrant
  if (!todo.eisenhowerQuadrant || !['Q1', 'Q2', 'Q3', 'Q4'].includes(todo.eisenhowerQuadrant)) {
    todo.eisenhowerQuadrant = (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getQuadrant)
      ? EisenhowerUtils.getQuadrant(todo)
      : (todo.priority === 'High' ? 'Q1' : todo.priority === 'Low' ? 'Q3' : 'Q2');
  }
  todo.isHighPriority = Boolean(todo.isHighPriority);
  if (!todo.assignmentStatus) {
    const hasOwner = (todo.ownerId || todo.owner) && (todo.ownerId || todo.owner) !== 'me';
    todo.assignmentStatus = hasOwner ? 'pending_communication' : 'unassigned';
  }
  // Assign workstream from note if todo is linked to a note with a workstream and has no workstream assigned
  if (!todo.workstream && todo.noteId && todo.noteId !== todo.workstreamClearedForNote) {
    const winManifest = typeof window !== 'undefined' ? (notesWin().manifest as NotesRecord[] | undefined) : undefined;
    const globalManifest = typeof globalThis !== 'undefined' ? (notesGlobal().manifest as NotesRecord[] | undefined) : undefined;
    const linkedNote = (typeof getNoteById === 'function')
      ? getNoteById(todo.noteId)
      : ((typeof manifest !== 'undefined' && Array.isArray(manifest))
          ? manifest.find(n => n && (n.id === todo.noteId || n.path === todo.noteId))
          : (Array.isArray(winManifest)
              ? winManifest.find(n => n && (n.id === todo.noteId || n.path === todo.noteId))
              : (Array.isArray(globalManifest)
                  ? globalManifest.find(n => n && (n.id === todo.noteId || n.path === todo.noteId))
                  : ((typeof currentNote !== 'undefined' && currentNote && (currentNote.id === todo.noteId || currentNote.path === todo.noteId)) ? currentNote : null))));
    if (linkedNote) {
      const winGetWs = typeof window !== 'undefined' ? notesWin().getNoteWorkstreamName : undefined;
      const globalGetWs = typeof globalThis !== 'undefined' ? notesGlobal().getNoteWorkstreamName : undefined;
      const noteWs = (typeof getNoteWorkstreamName === 'function' ? getNoteWorkstreamName(linkedNote) : '')
        || (typeof winGetWs === 'function' ? winGetWs(linkedNote) : '')
        || (typeof globalGetWs === 'function' ? globalGetWs(linkedNote) : '')
        || (linkedNote.workstream || (Array.isArray(linkedNote.workstreams) ? linkedNote.workstreams[0] : '') || '');
      if (noteWs) {
        todo.workstream = noteWs;
      }
    }
  }
  if (todo.workstream) {
    if (!Array.isArray(todo.major_topic_tags)) {
      todo.major_topic_tags = [todo.workstream];
    } else if (!todo.major_topic_tags.includes(todo.workstream)) {
      todo.major_topic_tags = [...todo.major_topic_tags, todo.workstream];
    }
  }
  // Normalize task dependencies (array of prerequisite todo IDs)
  if (!Array.isArray(todo.depends_on)) {
    todo.depends_on = [];
  } else {
    todo.depends_on = Array.from(new Set(todo.depends_on.map(String).filter(Boolean)));
  }
  return todo;
}

const _workstreamNamesIn = (value: unknown): string[] => String(value || '').split(',').map(name => name.trim()).filter(Boolean);

/** Whether a task is in a workstream; its `workstream` can list several, separated by commas. */
function isTodoInWorkstream(todo: NotesTodoRecord | null | undefined, workstream: string): boolean {
  const name = String(workstream || '').trim().toLowerCase();
  return Boolean(name) && _workstreamNamesIn(todo && todo.workstream).some(n => n.toLowerCase() === name);
}

/** Renames one workstream of a task and keeps its other ones. */
function renameTodoWorkstream(todo: NotesTodoRecord, from: string, to: string): void {
  const source = String(from || '').trim().toLowerCase();
  const names = _workstreamNamesIn(todo.workstream).map(name => name.toLowerCase() === source ? to : name);
  changeTodo(todo, { workstream: [...new Set(names)].join(', ') });
}

/** Takes a task out of a workstream (or of several, separated by commas) so that it stays out. */
function removeTodoFromWorkstream(todo: NotesTodoRecord, workstream: string): void {
  const namesIn = _workstreamNamesIn;
  const removed = new Set(namesIn(workstream).map(name => name.toLowerCase()));
  const isRemoved = (name: string): boolean => removed.has(name.toLowerCase());
  changeTodo(todo, {
    workstream: namesIn(todo.workstream).filter(name => !isRemoved(name)).join(', '),
    major_topic_tags: (todo.major_topic_tags || []).filter(tag => !namesIn(tag).some(isRemoved)),
    topic_tags: (todo.topic_tags || []).filter(tag => !isRemoved(tag)),
  });
  // Otherwise the next save would give the task the workstream of its note again.
  if (!todo.workstream) changeTodo(todo, { workstreamClearedForNote: todo.noteId || '' });
}

// ═══ Task Dependency & DAG Graph Engine ═══
const TaskGraphEngine = {
  getPrerequisites(todoId: string): NotesTodoRecord[] {
    if (!todoId || typeof todosManifest === 'undefined' || !Array.isArray(todosManifest)) return [];
    const todo = (typeof getTodoById === 'function') ? getTodoById(todoId) : todosManifest.find(t => t.id === todoId);
    if (!todo || !Array.isArray(todo.depends_on)) return [];
    return todo.depends_on
      .map(id => (typeof getTodoById === 'function') ? getTodoById(id) : todosManifest.find(t => t.id === id))
      .filter((t): t is NotesTodoRecord => Boolean(t));
  },

  getDependents(todoId: string): NotesTodoRecord[] {
    if (!todoId || typeof todosManifest === 'undefined' || !Array.isArray(todosManifest)) return [];
    const strId = String(todoId);
    return todosManifest.filter(t => t && Array.isArray(t.depends_on) && t.depends_on.map(String).includes(strId));
  },

  isBlocked(todoId: string): boolean {
    const prereqs = this.getPrerequisites(todoId);
    if (!prereqs.length) return false;
    return prereqs.some(t => t.priority !== 'Done');
  },

  getUnresolvedBlockers(todoId: string): NotesTodoRecord[] {
    const prereqs = this.getPrerequisites(todoId);
    return prereqs.filter(t => t && t.priority !== 'Done');
  },

  validateNoCircularDependency(
    sourceId: string,
    candidatePrereqId: string,
    returnDetails = false
  ): boolean | { valid: boolean; cyclePath: string[] } {
    if (!sourceId || !candidatePrereqId) return returnDetails ? { valid: true, cyclePath: [] } : true;
    const src = String(sourceId);
    const cand = String(candidatePrereqId);
    if (src === cand) {
      return returnDetails ? { valid: false, cyclePath: [src, cand] } : false;
    }

    const visited = new Set<string>();
    const parentMap = new Map<string, string>();
    const stack: string[] = [cand];

    while (stack.length > 0) {
      const currentId = stack.pop()!;
      if (currentId === src) {
        const cycle = [src];
        let curr = currentId;
        while (parentMap.has(curr) && curr !== cand) {
          curr = parentMap.get(curr)!;
          cycle.unshift(curr);
        }
        cycle.unshift(cand);
        return returnDetails ? { valid: false, cyclePath: cycle } : false;
      }
      if (visited.has(currentId)) continue;
      visited.add(currentId);

      const todo = (typeof getTodoById === 'function') ? getTodoById(currentId) : (todosManifest || []).find(t => t.id === currentId);
      if (todo && Array.isArray(todo.depends_on)) {
        for (const depId of todo.depends_on) {
          const depStr = String(depId);
          parentMap.set(depStr, currentId);
          stack.push(depStr);
        }
      }
    }
    return returnDetails ? { valid: true, cyclePath: [] } : true;
  },

  calculateCriticalPath(): string[] {
    if (typeof todosManifest === 'undefined' || !Array.isArray(todosManifest)) return [];
    const active = todosManifest.filter(t => t && t.priority !== 'Done' && (typeof isUserTask === 'function' ? isUserTask(t) : true));
    const activeMap = new Map<string, NotesTodoRecord>(active.map(t => [String(t.id), t]));
    
    const memo = new Map<string, number>();
    const pathMemo = new Map<string, string[]>();

    function getLongestPath(id: string): number {
      if (memo.has(id)) return memo.get(id)!;
      const todo = activeMap.get(id);
      if (!todo) return 0;

      const deps = TaskGraphEngine.getDependents(id).filter(d => activeMap.has(String(d.id)));
      if (deps.length === 0) {
        memo.set(id, 1);
        pathMemo.set(id, [id]);
        return 1;
      }

      let maxLen = 0;
      let bestNextPath: string[] = [];
      for (const next of deps) {
        const nextId = String(next.id);
        const len = getLongestPath(nextId);
        if (len > maxLen) {
          maxLen = len;
          bestNextPath = pathMemo.get(nextId) || [];
        }
      }

      const total = 1 + maxLen;
      memo.set(id, total);
      pathMemo.set(id, [id, ...bestNextPath]);
      return total;
    }

    let overallMax = 0;
    let criticalPathIds: string[] = [];

    for (const t of active) {
      const len = getLongestPath(String(t.id));
      if (len > overallMax) {
        overallMax = len;
        criticalPathIds = pathMemo.get(String(t.id)) || [];
      }
    }

    return criticalPathIds;
  },

  checkPriorityInversions(): Array<{ task: NotesTodoRecord; blocker: NotesTodoRecord; todoQuad: string; blockerQuad: string }> {
    if (typeof todosManifest === 'undefined' || !Array.isArray(todosManifest)) return [];
    const inversions: Array<{ task: NotesTodoRecord; blocker: NotesTodoRecord; todoQuad: string; blockerQuad: string }> = [];
    const quadRank: Record<string, number> = { Q1: 4, Q2: 3, Q3: 2, Q4: 1 };

    for (const todo of todosManifest) {
      if (!todo || todo.priority === 'Done' || (typeof isUserTask === 'function' && !isUserTask(todo))) continue;
      const todoQuad = (typeof getTodoQuadrant === 'function') ? getTodoQuadrant(todo) : (todo.eisenhowerQuadrant || 'Q2');
      const todoRank = quadRank[todoQuad] || 2;

      const blockers = this.getUnresolvedBlockers(todo.id);
      for (const blocker of blockers) {
        const blockerQuad = (typeof getTodoQuadrant === 'function') ? getTodoQuadrant(blocker) : (blocker.eisenhowerQuadrant || 'Q2');
        const blockerRank = quadRank[blockerQuad] || 2;

        if (todoRank >= 3 && blockerRank < 3) {
          inversions.push({
            task: todo,
            blocker: blocker,
            todoQuad,
            blockerQuad
          });
        }
      }
    }
    return inversions;
  }
};

if (typeof window !== 'undefined') {
  notesWin().TaskGraphEngine = TaskGraphEngine;
}


notesWin().changeTodoQuadrant = async function(todoId: string, newQuadrant: string): Promise<void> {
  const todo = getTodoById(todoId);
  if (!todo) return;
  changeTodo(todo, {
    eisenhowerQuadrant: newQuadrant,
    priority: (typeof EisenhowerUtils !== 'undefined') ? EisenhowerUtils.getPriorityForQuadrant(newQuadrant) : (newQuadrant === 'Q1' ? 'High' : 'Medium'),
  });
  
  if (typeof EisenhowerUtils !== 'undefined' && EisenhowerUtils.getDefaultCoordsForQuadrant) {
    const def = EisenhowerUtils.getDefaultCoordsForQuadrant(newQuadrant, todo.id);
    changeTodo(todo, { eisenhowerX: def.x, eisenhowerY: def.y });
  }

  changeTodo(todo, { modified: formatLocalDateValue(new Date()) });
  if (typeof saveTodosManifest === 'function') await saveTodosManifest();
  if (typeof renderTodosBoard === 'function') renderTodosBoard();
};

notesWin().toggleTodoHighPriority = async function(todoId: string): Promise<void> {
  const todo = getTodoById(todoId);
  if (!todo) return;
  changeTodo(todo, { isHighPriority: !todo.isHighPriority, modified: formatLocalDateValue(new Date()) });
  if (typeof saveTodosManifest === 'function') await saveTodosManifest();
  if (typeof renderTodosBoard === 'function') renderTodosBoard();
};

notesWin().confirmTodoAssignment = async function(todoId: string): Promise<void> {
  const todo = getTodoById(todoId);
  if (!todo) return;
  changeTodo(todo, {
    assignmentStatus: 'confirmed',
    assignmentConfirmed: true,
    modified: formatLocalDateValue(new Date()),
  });
  if (typeof saveTodosManifest === 'function') await saveTodosManifest();
  if (typeof renderTodosBoard === 'function') renderTodosBoard();
  if (typeof toast === 'function') toast(t('todo.finallyAssigned') || 'Assignment confirmed!');
};

function normalizeTodoManifestEntries(entries: Array<Partial<NotesTodoRecord> | null | undefined> | null | undefined): NotesTodoRecord[] {
  if (!entries || !entries.length) return [];
  const uniqMap = new Map<string, NotesTodoRecord>();

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const todo = normalizeTodoEntry(entry);
    if (!todo) continue;

    const existing = uniqMap.get(todo.id);
    if (!existing) {
      uniqMap.set(todo.id, todo);
    } else {
      const merged = normalizeTodoEntry(mergeTodoEntries(existing, todo));
      if (merged) uniqMap.set(todo.id, merged);
    }
  }
  return Array.from(uniqMap.values());
}

let _todosFullLoadPromise: Promise<void> | null = null;

async function _readTodosManifestFromDisk(): Promise<NotesTodoRecord[]> {
  const isFirebase = typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase';
  const exists = await StorageAPI.hasTodosManifest();
  if (!exists) {
    if (!isFirebase) {
      await migrateToManifest();
    }
    // What is in memory can be this device's older copy, which must not fill the vault.
    return StorageAPI.isListSaveBlocked?.('todos') ? [] : normalizeTodoManifestEntries(todosManifest || []);
  }
  try {
    const data = await StorageAPI.readTodosManifest();
    return normalizeTodoManifestEntries(Array.isArray(data) ? (data as Array<Partial<NotesTodoRecord>>) : (todosManifest || []));
  } catch (e) {
    return normalizeTodoManifestEntries(todosManifest || []);
  }
}

async function ensureTodosManifestFullyLoaded(): Promise<void> {
  if (todosLoadState === 'ready') return;
  if (_todosFullLoadPromise) {
    await _todosFullLoadPromise;
    // It did nothing when it was started for a workspace that has been left since.
    if (todosLoadState === 'partial') await ensureTodosManifestFullyLoaded();
    return;
  }

  _todosFullLoadPromise = (async () => {
    const load = StorageAPI.startLoad?.();
    try {
      const allTodos = await _readTodosManifestFromDisk();
      if (StorageAPI.isLoadOutdated?.(load)) return;
      StorageAPI.allowListSaves?.('todos', load, allTodos);
      setTodos(allTodos);
      todosLoadState = 'ready';

      if (typeof rebuildCollaborativeAggregates === 'function') rebuildCollaborativeAggregates();
      if (typeof renderBoard === 'function') renderBoard(); // also draws the planner, if that is open
      if (activeTab === 'team' && typeof renderTeamPanel === 'function') renderTeamPanel();
      if (activeTab === 'retro' && typeof renderRetroPanel === 'function') renderRetroPanel();
    } catch (e) {
      if (StorageAPI.isLoadOutdated?.(load)) return;
      todosLoadState = 'error';
      console.warn('Full todo hydration failed', e);
    }
  })();

  try {
    await _todosFullLoadPromise;
  } finally {
    _todosFullLoadPromise = null;
  }
}

let _saveTodosQueue: Promise<void> = Promise.resolve();
async function saveTodosManifest(options: { deletedIds?: Array<string | number> } = {}): Promise<void> {
  // Announces changes made to the todos themselves (`todo.status = ...`) right away.
  touchTodos();
  const deletedIds = Array.isArray(options?.deletedIds) ? [...options.deletedIds] : [];
  const run = _saveTodosQueue.then(() => _doSaveTodosManifest({ ...options, deletedIds }));
  _saveTodosQueue = run.catch(() => {});
  return run;
}

async function _doSaveTodosManifest(options: { deletedIds?: Array<string | number> } = {}): Promise<void> {
  // Writing keeps edits to a list that was loaded before the vault was unlocked for later.
  const isFromBeforeUnlock = Boolean(StorageAPI.isListSaveBlocked?.('todos'));
  if (isFromBeforeUnlock && StorageAPI.isListUnloaded('todos')) return;
  try {
    const deletedTodoIds = new Set((options.deletedIds || []).map(id => String(id)));
    // Advisory: signal intent to write so other windows can yield
    broadcastSync({ type: 'WILL_WRITE', file: 'todos/manifest.json' });
    // Re-read-before-write: merge our in-memory state onto the latest on-disk state
    // to prevent overwriting concurrent changes from another window
    let diskArr: NotesTodoRecord[] = [];
    try {
      const rawDisk = await (isFromBeforeUnlock ? StorageAPI.readTodosFromBeforeUnlock() : StorageAPI.readTodosManifest());
      diskArr = normalizeTodoManifestEntries(Array.isArray(rawDisk) ? (rawDisk as Array<Partial<NotesTodoRecord>>) : []);
    } catch (e) { /* file may not exist yet — use in-memory array as-is */ }

    const diskById = new Map(diskArr.map(todo => [todo.id, todo]));
    const merged: Array<Partial<NotesTodoRecord>> = [];
    const ourIds = new Set<string>();
    for (const todo of todosManifest) {
      if (deletedTodoIds.has(String(todo.id))) continue;
      const diskTodo = diskById.get(todo.id);
      merged.push(mergeTodoEntries(diskTodo, todo) as Partial<NotesTodoRecord>);
      ourIds.add(todo.id);
    }
    for (const diskTodo of diskArr) {
      if (!ourIds.has(diskTodo.id) && !deletedTodoIds.has(String(diskTodo.id))) merged.push({ ...diskTodo });
    }
    setTodos(normalizeTodoManifestEntries(merged).filter(todo => !deletedTodoIds.has(String(todo.id))));
    todosLoadState = 'ready';
    await StorageAPI.writeTodosManifest(todosManifest);
    broadcastSync({ type: 'WRITE_DONE', file: 'todos/manifest.json' });
    broadcastSync({ type: 'TODOS_UPDATED' });

    if (typeof rebuildCollaborativeAggregates === 'function') {
      rebuildCollaborativeAggregates();
    }
    if (typeof renderTeamPanel === 'function' && activeTab === 'team') {
      renderTeamPanel();
    }
  } catch (e: unknown) {
    const errMsg = e instanceof Error ? e.message : String(e ?? '');
    if (e && !errMsg.includes('No root folder handle loaded')) {
      console.warn('Could not save todos manifest', e);
    }
  }
}

function manifestEntryScore(entry: Partial<NotesRecord> | null | undefined): number {
  if (!entry) return 0;
  let score = 0;
  if ((entry.group_tags || []).length) score += 8;
  if ((entry.major_topic_tags || []).length) score += 8;
  if ((entry.topic_tags || []).length) score += 4;
  if ((entry.extra_tags || []).length) score += 2;
  if (entry.date) score += 1;
  if (entry.modified) score += 1;
  return score;
}

function mergeManifestEntries(a: NotesRecord, b: NotesRecord): NotesRecord {
  const preferred = manifestEntryScore(b) >= manifestEntryScore(a) ? b : a;
  const preferredDecisions = Array.isArray(b.decisions)
    ? b.decisions
    : (Array.isArray(a.decisions) ? a.decisions : []);
  const preferredDecisionReady = b.decisionsReady === true || a.decisionsReady === true;
  // An empty workstream was removed on purpose, a missing one is only not known in this copy
  const withWorkstream = [preferred, b, a].find(entry => typeof entry.workstream === 'string' || Array.isArray(entry.workstreams));
  const workstream = withWorkstream?.workstream || withWorkstream?.workstreams?.join(', ') || '';
  const workstreams = withWorkstream?.workstreams || workstream.split(',').map(s => s.trim()).filter(Boolean);
  return {
    id: preferred.id || a.id || b.id || '',
    title: preferred.title || a.title || b.title || '',
    path: preferred.path || a.path || b.path || '',
    group_tags: [...new Set([...(a.group_tags || []), ...(b.group_tags || [])])],
    major_topic_tags: [...new Set([...(a.major_topic_tags || []), ...(b.major_topic_tags || [])])],
    topic_tags: [...new Set([...(a.topic_tags || []), ...(b.topic_tags || [])])],
    extra_tags: [...new Set([...(a.extra_tags || []), ...(b.extra_tags || [])])],
    workstream,
    workstreams,
    date: preferred.date || a.date || b.date || '',
    modified: preferred.modified || a.modified || b.modified || '',
    preview: preferred.preview || a.preview || b.preview || '',
    summary: preferred.summary || a.summary || b.summary || '',
    decisionsReady: preferredDecisionReady,
    decisions: normalizeMetadataDecisions(preferredDecisions),
    stats: {
      todoMarkers: Number(preferred.stats?.todoMarkers || a.stats?.todoMarkers || b.stats?.todoMarkers || 0),
      mentions: Number(preferred.stats?.mentions || a.stats?.mentions || b.stats?.mentions || 0),
      decisions: preferredDecisionReady
        ? normalizeMetadataDecisions(preferredDecisions).length
        : Number(preferred.stats?.decisions || a.stats?.decisions || b.stats?.decisions || 0),
    },
    reviewed: a.reviewed === true || b.reviewed === true,
  };
}

function normalizeManifestEntries(entries: Array<NotesRecord | null | undefined> | null | undefined): NotesRecord[] {
  const byPath = new Map<string, NotesRecord>();
  for (const entry of entries || []) {
    if (!entry || !entry.path) continue;
    const current = byPath.get(entry.path);
    byPath.set(entry.path, current ? mergeManifestEntries(current, entry) : { ...entry });
  }
  return [...byPath.values()];
}

function changeTodoPriority(id: string, toPriority: string, insertIndex?: number | null): void {
  const todo = getTodoById(id);
  if (!todo) return;
  if (toPriority === 'WIP') {
    changeTodoStatus(id, 'WIP');
  }
  const fromPriority = todo.priority;
  const effectiveFromPriority = getTodoEffectivePriority(todo);
  const otherTodos = todosManifest.filter(t => t !== todo);

  const targetPriority = toPriority === 'WIP' ? (todo.priority || 'Medium') : toPriority;

  // Get the visible todos in target lane (excluding the moving one)
  const visibleTodos = otherTodos.filter(t => t.priority === targetPriority && isUserTask(t));

  let insertAt: number;
  if (typeof insertIndex === 'number' && insertIndex >= 0) {
    if (visibleTodos.length === 0) {
      // Lane is visually empty: append after the last item of targetPriority in the full manifest (if any)
      const allWithPriority = otherTodos.map((t, i) => ({ t, i })).filter(({ t }) => t.priority === targetPriority);
      const lastOfPriority = allWithPriority[allWithPriority.length - 1];
      insertAt = lastOfPriority ? lastOfPriority.i + 1 : otherTodos.length;
    } else {
      const clampedIdx = Math.min(insertIndex, visibleTodos.length);
      if (clampedIdx >= visibleTodos.length) {
        // Insert after the last visible card
        const lastVisible = visibleTodos[visibleTodos.length - 1];
        const lastIdx = otherTodos.indexOf(lastVisible);
        insertAt = lastIdx >= 0 ? lastIdx + 1 : otherTodos.length;
      } else {
        // Insert before the visible card at clampedIdx
        const targetVisible = visibleTodos[clampedIdx];
        const targetIdx = otherTodos.indexOf(targetVisible);
        insertAt = targetIdx >= 0 ? targetIdx : otherTodos.length;
      }
    }
  } else {
    // No insertIndex: append after the last item of targetPriority in the full manifest (if any)
    const allWithPriority = otherTodos.map((t, i) => ({ t, i })).filter(({ t }) => t.priority === targetPriority);
    const lastOfPriority = allWithPriority[allWithPriority.length - 1];
    insertAt = lastOfPriority ? lastOfPriority.i + 1 : otherTodos.length;
  }

  if (toPriority === 'Done' && fromPriority !== 'Done') {
    changeTodo(todo, { originalPriority: effectiveFromPriority });
  } else if (fromPriority === 'Done' && toPriority !== 'Done') {
    changeTodo(todo, (draft) => {
      delete draft.originalPriority;
    });
  }
  if (toPriority !== 'WIP') {
    changeTodo(todo, { priority: toPriority });
  }
  changeTodo(todo, { modified: formatLocalDateValue(new Date()) });
  setTodos([...otherTodos.slice(0, insertAt), todo, ...otherTodos.slice(insertAt)]);
  // Every way of finishing a task comes through here, so a repeating one gets its successor from all of them
  if (toPriority === 'Done' && fromPriority !== 'Done' && typeof TodoRecurrenceEngine !== 'undefined') {
    TodoRecurrenceEngine.spawnNext(todo);
  }
}

function changeTodoStatus(id: string, toStatus: string): void {
  const todo = getTodoById(id);
  if (!todo) return;
  const nextStatus = toStatus === 'WIP' ? 'WIP' : (toStatus === 'wont_do' ? 'wont_do' : '');
  if ((todo.status || '') === nextStatus) return;
  if (todo.priority === 'WIP') {
    changeTodo(todo, { priority: getTodoEffectivePriority(todo) });
    if (!todo.originalPriority || todo.originalPriority === 'WIP') changeTodo(todo, { originalPriority: todo.priority });
  }
  changeTodo(todo, { status: nextStatus, modified: formatLocalDateValue(new Date()) });
}

const METADATA_BUFFER_PATH = 'notes/metadata-buffer.json';
const METADATA_BUFFER_SCHEMA = 1;
const METADATA_SHARDS_DIR = 'notes/metadata-shards';
const METADATA_SHARDS_INDEX_PATH = `${METADATA_SHARDS_DIR}/index.json`;
const METADATA_SHARD_SWITCH_THRESHOLD = 20000;
const METADATA_SHARD_SIZE = 5000;
let metadataDecisionEntriesCache: NotesDecisionEntry[] = [];
let metadataDecisionsByNoteId = new Map<string, NotesDecisionEntry[]>();
let metadataDecisionsByPath = new Map<string, NotesDecisionEntry[]>();
let metadataDecisionsByMajor = new Map<string, NotesDecisionEntry[]>();

function normalizeMetadataDecisionText(rawText: unknown): string {
  if (!rawText) return '';
  let text = String(rawText);
  text = text.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  text = text.replace(/\((?:reference|r[ée]f[ée]rence|supersedes|remplace)\s*:\s*"[^"]*"\)\s*$/i, '');
  text = text
    .replace(/^[\s*\-+]+(?:\s+|$)/, '')
    .replace(/^\d+[\.)]\s+/, '')
    .replace(/^"+|"+$/g, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

function isMeaningfulMetadataDecisionText(text: string): boolean {
  if (!text) return false;
  if (text.length < 4) return false;
  if (!/[\p{L}\p{N}]/u.test(text)) return false;
  const punctuationNoise = text.replace(/[\p{L}\p{N}\s]/gu, '');
  if (punctuationNoise.length > 0 && punctuationNoise.length >= text.length * 0.6) return false;
  return true;
}

function normalizeMetadataDecisions(decisions: ReadonlyArray<Partial<NotesDecisionEntry> | null | undefined> | null | undefined): NotesDecisionEntry[] {
  const out: NotesDecisionEntry[] = [];
  const seen = new Set<string>();
  for (const entry of decisions || []) {
    const statusRaw = String(entry?.status || 'active').toLowerCase();
    const status = (statusRaw === 'superseded' || statusRaw === 'proposed') ? statusRaw : 'active';
    const text = normalizeMetadataDecisionText(entry?.text || '');
    if (!isMeaningfulMetadataDecisionText(text)) continue;
    const isLinked = !!entry?.isLinked;
    const major_topic_tags = Array.isArray(entry?.major_topic_tags)
      ? entry.major_topic_tags.map(x => String(x || '').trim()).filter(Boolean)
      : [];
    const authority = entry?.authority || '';
    const impact = entry?.impact || '';
    const rationale = entry?.rationale || entry?.context || '';
    const key = `${status}::${isLinked ? '1' : '0'}::${text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ text, status, isLinked, major_topic_tags, authority, impact, rationale, context: rationale });
  }
  return out;
}

/** Extract decisions directly from the note's HTML (replaces the old Markdown regex parser). */
function extractDecisionsFromHTML(mainHTML: string | null | undefined): NotesDecisionEntry[] {
  const decisions: Partial<NotesDecisionEntry>[] = [];
  const doc = new DOMParser().parseFromString(`<div>${mainHTML || ''}</div>`, 'text/html');
  doc.querySelectorAll('.note-decision-wrapper').forEach(el => {
    const status = (el.getAttribute('data-decision-status') || 'active').trim().toLowerCase();
    const textEl = el.querySelector('.note-decision-text');
    let rawText = textEl ? textEl.textContent : (el.getAttribute('data-decision-text') || el.textContent || '');
    rawText = String(rawText || '').replace(/^!decision:\w+\s*/i, '').trim();
    const text = normalizeMetadataDecisionText(rawText);
    if (!isMeaningfulMetadataDecisionText(text)) return;
    const isLinked = el.hasAttribute('data-decision-ref') || el.classList.contains('decision-linked');
    const major_topic_tags = decodeTagListFromStorage(el.getAttribute('data-decision-major') || '');
    const authority = el.getAttribute('data-decision-authority') || '';
    const impact = el.getAttribute('data-decision-impact') || '';
    const rationale = el.getAttribute('data-decision-context') || '';
    decisions.push({ text, status, isLinked, major_topic_tags, authority, impact, rationale, context: rationale });
  });
  return normalizeMetadataDecisions(decisions);
}

function normalizeMetadataEntry(entry: Partial<NotesRecord> | null | undefined): NotesRecord | null {
  if (!entry || !entry.path) return null;
  const hasDecisionsField = Object.prototype.hasOwnProperty.call(entry, 'decisions');
  const normalizedDecisions = normalizeMetadataDecisions(hasDecisionsField ? entry.decisions : []);
  const decisionsReady = entry.decisionsReady === true || hasDecisionsField;
  const resolvedDecisionCount = decisionsReady
    ? normalizedDecisions.length
    : Number(entry.stats?.decisions || 0);
  return {
    id: entry.id || '',
    path: entry.path,
    title: entry.title || '',
    workstream: entry.workstream || '',
    workstreams: Array.isArray(entry.workstreams) ? [...entry.workstreams] : (entry.workstream ? entry.workstream.split(',').map(s => s.trim()).filter(Boolean) : []),
    group_tags: [...(entry.group_tags || [])],
    major_topic_tags: [...(entry.major_topic_tags || [])],
    topic_tags: [...(entry.topic_tags || [])],
    extra_tags: [...(entry.extra_tags || [])],
    date: entry.date || '',
    modified: entry.modified || '',
    preview: entry.preview || '',
    summary: entry.summary || '',
    decisionsReady,
    decisions: normalizedDecisions,
    stats: {
      todoMarkers: Number(entry.stats?.todoMarkers || 0),
      mentions: Number(entry.stats?.mentions || 0),
      decisions: resolvedDecisionCount,
    },
    reviewed: entry.reviewed === true,
  };
}

function manifestEntryToMetadata(entry: Partial<NotesRecord>): NotesRecord | null {
  return normalizeMetadataEntry({
    ...entry,
    preview: entry.preview || '',
    decisionsReady: entry.decisionsReady === true,
    decisions: entry.decisions || [],
    stats: entry.stats || { todoMarkers: 0, mentions: 0, decisions: 0 },
  });
}

function hasMetadataDecisionCoverage(): boolean {
  return metadataBuffer.some(item => item && item.decisionsReady === true);
}

function getAllMetadataDecisionEntries(): NotesDecisionEntry[] {
  return metadataDecisionEntriesCache.slice();
}

function getMetadataDecisionEntriesForMajor(major: string): NotesDecisionEntry[] {
  const key = String(major || '').trim().toLowerCase();
  if (!key) return [];
  return (metadataDecisionsByMajor.get(key) || []).slice();
}

function getMetadataDecisionEntriesForNote(noteLike: { id?: string; path?: string } | null | undefined): NotesDecisionEntry[] {
  if (!noteLike) return [];
  if (noteLike.id && metadataDecisionsByNoteId.has(noteLike.id)) {
    return (metadataDecisionsByNoteId.get(noteLike.id) || []).slice();
  }
  if (noteLike.path && metadataDecisionsByPath.has(noteLike.path)) {
    return (metadataDecisionsByPath.get(noteLike.path) || []).slice();
  }
  return [];
}

function searchMetadataDecisionEntries(
  query: string,
  { major = '', status = '' }: { major?: string; status?: string } = {}
): NotesDecisionEntry[] {
  const q = String(query || '').trim().toLowerCase();
  const source = major ? getMetadataDecisionEntriesForMajor(major) : metadataDecisionEntriesCache;
  let out = source;
  if (status) {
    const statusKey = String(status).trim().toLowerCase();
    out = out.filter(d => String(d.status || 'active').toLowerCase() === statusKey);
  }
  if (!q) return out.slice();
  return out.filter(d => {
    return (d.text || '').toLowerCase().includes(q) || (d.noteTitle || '').toLowerCase().includes(q);
  });
}

function isNoteDecisionMetadataReady(noteLike: { id?: string; path?: string } | null | undefined): boolean {
  if (!noteLike) return false;
  const meta = (noteLike.id ? getMetaById(noteLike.id) : null)
    || (noteLike.path ? getMetaByPath(noteLike.path) : null)
    || null;
  return !!meta && meta.decisionsReady === true;
}

function syncMetadataIndexes(): void {
  metadataById = new Map();
  metadataByPath = new Map();
  for (const item of metadataBuffer) {
    if (!item) continue;
    if (item.id) metadataById.set(item.id, item);
    metadataByPath.set(item.path, item);
  }
  rebuildMetadataDecisionIndexes();
}

function rebuildMetadataDecisionIndexes(): void {
  metadataDecisionEntriesCache = [];
  metadataDecisionsByNoteId = new Map();
  metadataDecisionsByPath = new Map();
  metadataDecisionsByMajor = new Map();

  for (const item of metadataBuffer) {
    if (!item || item.decisionsReady !== true) continue;
    const localEntries: NotesDecisionEntry[] = [];
    for (const d of item.decisions || []) {
      // A decision may carry its own major topic(s) (e.g. a project decision taken in a sync note
      // whose note-level major is a person). When present, those override the note's majors for
      // registry grouping; otherwise fall back to the note's major topics.
      const decMajors = (Array.isArray(d.major_topic_tags) && d.major_topic_tags.length)
        ? d.major_topic_tags
        : (item.major_topic_tags || []);
      const entry: NotesDecisionEntry = {
        text: d.text,
        status: d.status || 'active',
        isLinked: !!d.isLinked,
        authority: d.authority || '',
        impact: d.impact || '',
        rationale: d.rationale || d.context || '',
        context: d.rationale || d.context || '',
        noteId: item.id || '',
        noteTitle: item.title || item.path.split('/').pop()!.replace('.html', ''),
        notePath: item.path,
        date: item.date || '',
        major_topic_tags: [...decMajors],
        topic_tags: [...(item.topic_tags || [])],
      };
      localEntries.push(entry);
      metadataDecisionEntriesCache.push(entry);
      for (const major of decMajors) {
        const key = String(major || '').trim().toLowerCase();
        if (!key) continue;
        if (!metadataDecisionsByMajor.has(key)) metadataDecisionsByMajor.set(key, []);
        metadataDecisionsByMajor.get(key)!.push(entry);
      }
    }
    if (item.id) metadataDecisionsByNoteId.set(item.id, localEntries);
    metadataDecisionsByPath.set(item.path, localEntries);
  }
}

function metadataShardFileName(index: number): string {
  return `metadata-${String(index).padStart(4, '0')}.json`;
}

function metadataShardSignature(items: NotesRecord[] | null | undefined): string {
  const src = JSON.stringify(items || []);
  let h1 = 0xdeadbeef ^ 2166136261;
  let h2 = 0x41c6ce57 ^ 2166136261;
  for (let i = 0; i < src.length; i++) {
    const ch = src.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

function mergeManifestWithExistingMetadata(entries: Array<Partial<NotesRecord>> | null | undefined): NotesRecord[] {
  return (entries || []).map(entry => {
    const existing = (entry.path ? getMetaByPath(entry.path) : null) || (entry.id ? getMetaById(entry.id) : null) || ({} as Partial<NotesRecord>);
    return manifestEntryToMetadata({
      ...existing,
      ...entry,
      preview: existing.preview || entry.preview || '',
      stats: existing.stats || entry.stats || { todoMarkers: 0, mentions: 0, decisions: 0 },
    });
  }).filter((item): item is NotesRecord => Boolean(item));
}

async function loadMetadataShards(load: unknown): Promise<boolean> {
  if (!await StorageAPI.hasMetadataShardsIndex()) return false;
  try {
    const parsedIndex = await StorageAPI.readMetadataShardsIndex();
    const version = Number(parsedIndex?.version || 0);
    if (version !== METADATA_BUFFER_SCHEMA) return false;
    const shardFiles = Array.isArray(parsedIndex?.shardFiles) ? parsedIndex.shardFiles : [];
    if (!shardFiles.length) return false;

    const items: NotesRecord[] = [];
    for (const shardFile of shardFiles) {
      const shardPath = `${METADATA_SHARDS_DIR}/${shardFile}`;
      if (!await StorageAPI.hasNoteContent(shardPath)) return false;
      const parsedShard = await StorageAPI.readMetadataShard(shardFile);
      const shardItems = Array.isArray(parsedShard?.items) ? parsedShard.items : [];
      for (const item of shardItems) {
        const normalized = normalizeMetadataEntry(item as Partial<NotesRecord>);
        if (normalized) items.push(normalized);
      }
    }

    if (StorageAPI.isLoadOutdated?.(load)) return false;
    metadataVersion = version;
    metadataShardIndexCache = parsedIndex;
    metadataBuffer = normalizeManifestEntries(items);
    metadataStorageMode = 'sharded';
    perfTelemetry.sharding.mode = 'sharded';
    syncMetadataIndexes();
    setNotes(metadataBuffer.map(item => ({ ...item })));
    return true;
  } catch (e) {
    console.warn('Could not load metadata shards', e);
    return false;
  }
}

async function loadMetadataBuffer(load: unknown): Promise<boolean> {
  const loadedSharded = await loadMetadataShards(load);
  if (loadedSharded) return true;
  if (!await StorageAPI.hasMetadataBuffer()) return false;
  try {
    const parsed = await StorageAPI.readMetadataBuffer();
    const version = Number(parsed?.version || 0);
    if (version !== METADATA_BUFFER_SCHEMA || !Array.isArray(parsed?.items)) {
      return false;
    }
    if (StorageAPI.isLoadOutdated?.(load)) return false;
    metadataVersion = version;
    metadataShardIndexCache = null;
    metadataBuffer = normalizeManifestEntries(
      parsed.items.map(item => normalizeMetadataEntry(item as Partial<NotesRecord>)).filter((item): item is NotesRecord => Boolean(item))
    );
    metadataStorageMode = 'single';
    perfTelemetry.sharding.mode = 'single';
    syncMetadataIndexes();
    setNotes(metadataBuffer.map(item => ({ ...item })));
    return true;
  } catch (e) {
    console.warn('Could not load metadata buffer', e);
    return false;
  }
}

async function cleanupMetadataShards(indexData: MetadataShardIndex | null = null): Promise<void> {
  try {
    const index = indexData || (await StorageAPI.hasMetadataShardsIndex()
      ? await StorageAPI.readMetadataShardsIndex()
      : null);
    const shardFiles = Array.isArray(index?.shardFiles) ? index.shardFiles : [];
    for (const shardFile of shardFiles) {
      try {
        await StorageAPI.deleteMetadataShard(shardFile);
        perfTelemetry.sharding.shardsDeleted += 1;
      } catch (e) {
        // Ignore missing files.
      }
    }
    try {
      await StorageAPI.deleteMetadataShardsIndex();
      perfTelemetry.sharding.shardsDeleted += 1;
    } catch (e) {
      // Ignore missing index.
    }
  } catch (e) {
    console.warn('Could not cleanup metadata shards', e);
  }
}

async function saveMetadataShards(): Promise<void> {
  metadataBuffer = normalizeManifestEntries(metadataBuffer.map(normalizeMetadataEntry).filter((item): item is NotesRecord => Boolean(item)));
  syncMetadataIndexes();

  const shardSize = METADATA_SHARD_SIZE;
  const previousIndex = metadataShardIndexCache || (await StorageAPI.hasMetadataShardsIndex()
    ? await StorageAPI.readMetadataShardsIndex()
    : null);
  const previousMetaByFile = new Map<string, MetadataShardMeta>();
  const previousFiles = Array.isArray(previousIndex?.shardFiles) ? previousIndex.shardFiles : [];
  const previousShardMeta = Array.isArray(previousIndex?.shards) ? previousIndex.shards : [];
  for (const item of previousShardMeta) {
    if (item?.file) previousMetaByFile.set(item.file, item);
  }

  const shardFiles: string[] = [];
  const nextShardMeta: MetadataShardMeta[] = [];
  let changedShardWrites = 0;
  for (let i = 0; i < metadataBuffer.length; i += shardSize) {
    const shardIndex = Math.floor(i / shardSize);
    const shardFile = metadataShardFileName(shardIndex);
    const shardPath = `${METADATA_SHARDS_DIR}/${shardFile}`;
    const shardItems = metadataBuffer.slice(i, i + shardSize);
    const signature = metadataShardSignature(shardItems);
    const prevMeta = previousMetaByFile.get(shardFile);
    const unchanged = prevMeta && prevMeta.signature === signature && Number(prevMeta.count || 0) === shardItems.length;

    if (!unchanged) {
      const shardPayload = {
        version: METADATA_BUFFER_SCHEMA,
        shard: shardIndex,
        updatedAt: new Date().toISOString(),
        items: shardItems,
      };
      broadcastSync({ type: 'WILL_WRITE', file: shardPath });
      await StorageAPI.writeMetadataShard(shardFile, shardPayload);
      broadcastSync({ type: 'WRITE_DONE', file: shardPath });
      perfTelemetry.sharding.shardsWritten += 1;
      changedShardWrites += 1;
    }

    const shardPayload: MetadataShardMeta = {
      file: shardFile,
      count: shardItems.length,
      signature,
    };
    nextShardMeta.push(shardPayload);
    shardFiles.push(shardFile);
  }

  for (const oldFile of previousFiles) {
    if (!shardFiles.includes(oldFile)) {
      try {
        await StorageAPI.deleteMetadataShard(oldFile);
        perfTelemetry.sharding.shardsDeleted += 1;
      } catch (e) {
        // Ignore missing stale files.
      }
    }
  }

  const indexPayload: MetadataShardIndex = {
    version: METADATA_BUFFER_SCHEMA,
    updatedAt: new Date().toISOString(),
    total: metadataBuffer.length,
    shardSize,
    shardFiles,
    shards: nextShardMeta,
  };
  broadcastSync({ type: 'WILL_WRITE', file: METADATA_SHARDS_INDEX_PATH });
  await StorageAPI.writeMetadataShardsIndex(indexPayload);
  broadcastSync({ type: 'WRITE_DONE', file: METADATA_SHARDS_INDEX_PATH });
  perfTelemetry.sharding.indexWrites += 1;
  if (changedShardWrites > 0 && changedShardWrites < shardFiles.length) perfTelemetry.sharding.partialRewriteCount += 1;
  else if (changedShardWrites >= shardFiles.length && shardFiles.length > 0) perfTelemetry.sharding.fullRewriteCount += 1;
  metadataShardIndexCache = indexPayload;
  metadataStorageMode = 'sharded';
  perfTelemetry.sharding.mode = 'sharded';
}

async function saveMetadataBuffer(): Promise<void> {
  if (StorageAPI.isListSaveBlocked?.('notes')) return;
  metadataBuffer = normalizeManifestEntries(metadataBuffer.map(normalizeMetadataEntry).filter((item): item is NotesRecord => Boolean(item)));
  syncMetadataIndexes();

  if (metadataBuffer.length > METADATA_SHARD_SWITCH_THRESHOLD) {
    await saveMetadataShards();
    return;
  }

  const payload = {
    version: METADATA_BUFFER_SCHEMA,
    updatedAt: new Date().toISOString(),
    items: metadataBuffer,
  };
  if (metadataStorageMode === 'sharded' || metadataShardIndexCache) {
    await cleanupMetadataShards(metadataShardIndexCache);
    metadataShardIndexCache = null;
  }
  broadcastSync({ type: 'WILL_WRITE', file: METADATA_BUFFER_PATH });
  await StorageAPI.writeMetadataBuffer(payload);
  broadcastSync({ type: 'WRITE_DONE', file: METADATA_BUFFER_PATH });
  metadataStorageMode = 'single';
  perfTelemetry.sharding.mode = 'single';
}

function getMetaPage(page = 0, pageSize = 200): NotesRecord[] {
  const start = Math.max(0, page) * Math.max(1, pageSize);
  const end = start + Math.max(1, pageSize);
  return metadataBuffer.slice(start, end);
}

function getMetaById(noteId: string): NotesRecord | null {
  if (!noteId) return null;
  return (typeof metadataById !== 'undefined' && metadataById) ? (metadataById.get(noteId) || null) : null;
}

function getMetaByPath(path: string): NotesRecord | null {
  if (!path) return null;
  if (typeof metadataByPath === 'undefined' || !metadataByPath) return null;
  const direct = metadataByPath.get(path);
  if (direct) return direct;
  const norm = String(path).replace(/\\/g, '/').replace(/^\/+/, '').trim();
  return metadataByPath.get(norm) || null;
}

async function getNoteHtmlOnDemand(path: string): Promise<string> {
  return await StorageAPI.readNoteContent(path);
}

function upsertMeta(meta: Partial<NotesRecord> | null | undefined, options: { skipIndexSync?: boolean } = {}): void {
  if (!meta) return;
  const idx = metadataBuffer.findIndex(m => m.path === meta.path || (meta.id && m.id === meta.id));
  const hasDecisions = Object.prototype.hasOwnProperty.call(meta, 'decisions');
  const hasDecisionReady = Object.prototype.hasOwnProperty.call(meta, 'decisionsReady');

  if (idx >= 0) {
    const base = metadataBuffer[idx] || ({} as NotesRecord);
    const mergedRaw: Draft<Partial<NotesRecord>> = { ...base, ...meta };
    if (!hasDecisions) mergedRaw.decisions = base.decisions || [];
    if (!hasDecisionReady) mergedRaw.decisionsReady = base.decisionsReady === true;
    const normalized = normalizeMetadataEntry(mergedRaw);
    if (normalized) metadataBuffer[idx] = normalized;
  } else {
    const normalized = normalizeMetadataEntry(meta);
    if (!normalized) return;
    metadataBuffer.push(normalized);
  }
  if (!options?.skipIndexSync) {
    metadataBuffer = normalizeManifestEntries(metadataBuffer);
    syncMetadataIndexes();
  }
}

async function hydrateMetadataFromManifestIncremental(
  { chunkSize = 100, maxAgeDays = null }: { chunkSize?: number; maxAgeDays?: number | null } = {}
): Promise<void> {
  const load = StorageAPI.startLoad?.();
  const normalizedChunk = Math.max(10, Number(chunkSize) || 100);
  let sourceEntries = manifest;
  try {
    sourceEntries = normalizeManifestEntries(await StorageAPI.readNotesManifest());
  } catch (e) {
    // Fall back to in-memory list when canonical manifest file is missing.
  }
  if (StorageAPI.isLoadOutdated?.(load)) return;

  const cutoffMs = maxAgeDays && Number(maxAgeDays) > 0
    ? Date.now() - Number(maxAgeDays) * 24 * 60 * 60 * 1000
    : null;

  metadataHydrationProgress = { done: 0, total: sourceEntries.length, running: true };
  let dirty = false;
  let anyDirty = false;
  for (let i = 0; i < sourceEntries.length; i += normalizedChunk) {
    const chunk = sourceEntries.slice(i, i + normalizedChunk);
    for (const entry of chunk) {
      if (!entry?.path) continue;
      if (cutoffMs !== null) {
        const tsVal = entry.updatedAt || entry.modified || entry.date || entry.created;
        const ms = tsVal ? (typeof tsVal === 'number' ? tsVal : Date.parse(String(tsVal))) : NaN;
        if (!Number.isNaN(ms) && ms < cutoffMs) {
          metadataHydrationProgress.done += 1;
          continue;
        }
      }
      const current = getMetaByPath(entry.path);
      const alreadyFresh = Boolean(
        current
        && current.decisionsReady === true
        && (current.modified || '') === (entry.modified || '')
      );
      if (alreadyFresh) {
        metadataHydrationProgress.done += 1;
        continue;
      }

      let preview = current?.preview || '';
      let decisions: readonly NotesDecisionEntry[] = current?.decisions || [];
      let decisionsReady = current?.decisionsReady === true;
      let stats: NoteStatsRecord = current?.stats || { todoMarkers: 0, mentions: 0, decisions: 0 };
      let parsedSummary = current?.summary || entry.summary || '';
      let parsed: ParsedNoteData | null = null;
      try {
        const html = await getNoteHtmlOnDemand(entry.path);
        parsed = parseNoteHTML(html);
        parsedSummary = parsed.summary || parsedSummary;
        const previewData = extractNotePreviewData(parsed.mainHTML || '');
        preview = previewData?.text || '';
        decisions = extractDecisionsFromHTML(parsed.mainHTML || '');
        decisionsReady = true;
        stats = {
          todoMarkers: (parsed.mainHTML || '').match(/data-todo-id=/g)?.length || 0,
          mentions: (parsed.mainHTML || '').match(/class="pill-mention"/g)?.length || 0,
          decisions: decisions.length,
        };
      } catch (e) {
        // Keep previous lightweight values on read error.
      }
      if (StorageAPI.isLoadOutdated?.(load)) return;

      let effectiveTitle = entry.title || current?.title || '';
      const isDummy = (titleStr: string, id: string | undefined): boolean =>
        !titleStr || titleStr === id || titleStr === 'Untitled' || titleStr === 'Untitled Note' || /^\d{4}-\d{2}-\d{2}(-\d+)?$/.test(titleStr) || /^note[-_]/.test(titleStr);
      if (isDummy(effectiveTitle, entry.id) && parsed?.title && !isDummy(parsed.title, entry.id)) {
        effectiveTitle = parsed.title;
      }

      upsertMeta({
        ...entry,
        title: effectiveTitle,
        preview,
        decisions,
        decisionsReady,
        stats,
        summary: parsedSummary,
      }, { skipIndexSync: true });
      dirty = true;
      anyDirty = true;
      metadataHydrationProgress.done += 1;
    }

    if (dirty) {
      metadataBuffer = normalizeManifestEntries(metadataBuffer);
      syncMetadataIndexes();
      setNotes(normalizeManifestEntries([
        ...metadataBuffer,
        ...(Array.isArray(manifest) ? manifest : [])
      ]));
      metadataBuffer = mergeManifestWithExistingMetadata(manifest);
      syncMetadataIndexes();
      if (typeof refreshDecisionListFromMetadataIfAvailable === 'function') {
        refreshDecisionListFromMetadataIfAvailable();
      }
      dirty = false;
    }

    await new Promise(resolve => setTimeout(resolve, 0));
    if (StorageAPI.isLoadOutdated?.(load)) return;
  }

  if (anyDirty) {
    setNotes(normalizeManifestEntries([
      ...metadataBuffer,
      ...(Array.isArray(manifest) ? manifest : [])
    ]));
    metadataBuffer = mergeManifestWithExistingMetadata(manifest);
    await saveMetadataBuffer();
  }

  metadataHydrationProgress.running = false;
}
// ═══ Manifest helpers ═══
async function loadManifest(): Promise<void> {
  const load = StorageAPI.startLoad?.();
  try {
    await _loadManifestEntries(load);
  } finally {
    StorageAPI.allowListSaves?.('notes', load, manifest);
  }
}

async function _loadManifestEntries(load: unknown): Promise<void> {
  const loadedMeta = await loadMetadataBuffer(load);
  try {
    const diskEntries = normalizeManifestEntries(await StorageAPI.readNotesManifest());
    if (StorageAPI.isLoadOutdated?.(load)) return;
    if (loadedMeta) {
      if (diskEntries.length > 0) {
        setNotes(normalizeManifestEntries([...metadataBuffer, ...diskEntries]));
        metadataBuffer = mergeManifestWithExistingMetadata(manifest);
        syncMetadataIndexes();
      }
      return;
    }
    setNotes(diskEntries);
  } catch {
    if (loadedMeta || StorageAPI.isLoadOutdated?.(load)) return;
    setNotes([]);
  }
  metadataBuffer = mergeManifestWithExistingMetadata(manifest);
  syncMetadataIndexes();
}

function _syncManifestAndMetadataInMemory(): void {
  setNotes(normalizeManifestEntries(manifest));
  metadataBuffer = mergeManifestWithExistingMetadata(manifest);
  metadataBuffer = normalizeManifestEntries(metadataBuffer.map(normalizeMetadataEntry).filter((item): item is NotesRecord => Boolean(item)));
  syncMetadataIndexes();
}

async function _flushManifestFilesOnce({ isSynced = false }: { isSynced?: boolean } = {}): Promise<void> {
  if (!isSynced) _syncManifestAndMetadataInMemory();
  const manifestSnapshot = manifest.map(item => ({ ...item }));

  const writeManifestPromise = (async () => {
    broadcastSync({ type: 'WILL_WRITE', file: 'notes/manifest.json' });
    await StorageAPI.writeNotesManifest(manifestSnapshot);
    broadcastSync({ type: 'WRITE_DONE', file: 'notes/manifest.json' });
  })();

  const writeManifestJSPromise = (async () => {
    if (StorageAPI.getStorageEngine?.() === 'firebase') return; // only for a folder
    try {
      const jsContent = `window.MANIFEST_DATA = ${safeJSON(manifestSnapshot)};`;
      broadcastSync({ type: 'WILL_WRITE', file: 'notes/manifest.js' });
      await StorageAPI.writeNotesManifestJS(jsContent);
      broadcastSync({ type: 'WRITE_DONE', file: 'notes/manifest.js' });
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : String(e ?? '');
      console.warn('Could not write notes/manifest.js:', errMsg);
    }
  })();

  const writeBufferPromise = (async () => {
    try {
      await saveMetadataBuffer();
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : String(e ?? '');
      console.warn('Could not write metadata buffer:', errMsg);
    }
  })();

  await Promise.all([writeManifestPromise, writeBufferPromise]);
  // Legacy file:// manifest.js is non-critical; never let slow/locked manifest.js streams block note saving.
  void writeManifestJSPromise;
  broadcastSync({ type: 'MANIFEST_UPDATED' });
}

async function _doSaveManifestDirect(): Promise<void> {
  // Always synchronize in-memory indexes immediately (0ms) so callers see consistent state
  _syncManifestAndMetadataInMemory();

  if (_manifestSaveInFlight) {
    _manifestSavePending = true;
    return new Promise<void>((resolve, reject) => {
      _manifestSavePendingWaiters.push({ resolve, reject });
    });
  }

  _manifestSaveInFlight = true;
  let initialError: unknown = null;
  try {
    try {
      await _flushManifestFilesOnce({ isSynced: true });
    } catch (firstErr) {
      initialError = firstErr;
    }
    while (_manifestSavePending) {
      _manifestSavePending = false;
      const waiters = _manifestSavePendingWaiters;
      _manifestSavePendingWaiters = [];
      try {
        await _flushManifestFilesOnce();
        for (const w of waiters) w.resolve();
      } catch (err) {
        for (const w of waiters) w.reject(err);
      }
    }
    if (initialError) throw initialError;
  } finally {
    _manifestSaveInFlight = false;
  }
}

async function saveManifest(options: { force?: boolean } = {}): Promise<void> {
  // Announces changes made to the entries themselves (`note.title = ...`) right away.
  touchNotes();
  if (options && options.force) {
    if (_saveManifestTimer) {
      clearTimeout(_saveManifestTimer);
      _saveManifestTimer = null;
    }
    const resolves = _saveManifestResolveQueue;
    _saveManifestResolveQueue = [];
    await _doSaveManifestDirect();
    for (const r of resolves) r();
    return;
  }

  if (_saveManifestTimer) clearTimeout(_saveManifestTimer);

  return new Promise<void>((resolve) => {
    _saveManifestResolveQueue.push(resolve);
    _saveManifestTimer = setTimeout(async () => {
      _saveManifestTimer = null;
      const resolves = _saveManifestResolveQueue;
      _saveManifestResolveQueue = [];
      try {
        await _doSaveManifestDirect();
      } finally {
        for (const r of resolves) r();
      }
    }, 2000); // 2 second debounce
  });
}

function getNoteById(id: string): NotesRecord | null {
  if (!id) return null;
  const rawId = String(id).replace(/\\/g, '/').trim();
  if (!rawId) return null;
  const cleanId = rawId.replace(/^notes\//i, '').replace(/\.html$/i, '');
  const cleanPath = rawId.startsWith('notes/') ? rawId : (rawId.endsWith('.html') ? ('notes/' + rawId.replace(/^notes\//i, '')) : ('notes/' + rawId + '.html'));
  return (typeof getMetaById === 'function' ? getMetaById(rawId) : null)
    || (cleanId !== rawId && typeof getMetaById === 'function' ? getMetaById(cleanId) : null)
    || (typeof getMetaByPath === 'function' ? getMetaByPath(rawId) : null)
    || (typeof getMetaByPath === 'function' ? getMetaByPath(cleanPath) : null)
    || (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest.find(n => n && (n.id === rawId || n.id === cleanId || n.path === rawId || n.path === cleanPath || n.path?.replace(/\\/g, '/') === cleanPath)) : null)
    || (typeof currentNote !== 'undefined' && currentNote && (currentNote.id === rawId || currentNote.id === cleanId || currentNote.path === rawId || currentNote.path === cleanPath) ? currentNote : null)
    || null;
}
function getNoteByPath(path: string): NotesRecord | null {
  if (!path) return null;
  const rawPath = String(path).replace(/\\/g, '/').trim();
  if (!rawPath) return null;
  const cleanPath = rawPath.startsWith('notes/') ? rawPath : (rawPath.endsWith('.html') ? ('notes/' + rawPath.replace(/^notes\//i, '')) : ('notes/' + rawPath + '.html'));
  const cleanId = rawPath.replace(/^notes\//i, '').replace(/\.html$/i, '');
  return getMetaByPath(rawPath)
    || (cleanPath !== rawPath ? getMetaByPath(cleanPath) : null)
    || getMetaById(cleanId)
    || (Array.isArray(manifest) ? manifest.find(n => n && (n.path === rawPath || n.path === cleanPath || n.id === cleanId || n.id === rawPath || n.path?.replace(/\\/g, '/') === cleanPath)) : null)
    || null;
}
notesWin().getNoteById = getNoteById;
if (typeof globalThis !== 'undefined') notesGlobal().getNoteById = getNoteById;
notesWin().getNoteByPath = getNoteByPath;
if (typeof globalThis !== 'undefined') notesGlobal().getNoteByPath = getNoteByPath;

function upsertManifest(note: Partial<NotesRecord> & { path: string }): void {
  let preview = '';
  let decisions: NotesDecisionEntry[] = [];
  let decisionsReady = false;
  let stats: NoteStatsRecord = { todoMarkers: 0, mentions: 0, decisions: 0 };
  if (typeof note.mainHTML === 'string') {
    const previewData = extractNotePreviewData(note.mainHTML || '');
    preview = previewData?.text || '';
    decisions = extractDecisionsFromHTML(note.mainHTML || '');
    decisionsReady = true;
    stats = {
      todoMarkers: (note.mainHTML || '').match(/data-todo-id=/g)?.length || 0,
      mentions: (note.mainHTML || '').match(/class="pill-mention"/g)?.length || 0,
      decisions: decisions.length,
    };
  }

  const existing = manifest.find(m => m.path === note.path || (note.id && m.id === note.id)) || ({} as Partial<NotesRecord>);
  const entry: NotesRecord = {
    id: note.id || '',
    title: note.title,
    path: note.path,
    workstream: note.workstream || '',
    workstreams: Array.isArray(note.workstreams) ? note.workstreams : (note.workstream ? note.workstream.split(',').map(s => s.trim()).filter(Boolean) : []),
    group_tags: note.group_tags || [],
    major_topic_tags: note.major_topic_tags || [],
    topic_tags: note.topic_tags || [],
    extra_tags: note.extra_tags || [],
    date: note.date || '',
    modified: new Date().toISOString(),
    preview,
    // summary_text: plain-text cache for fast board loading; summaryHTML stored in note file
    summary: htmlToPlainText(note.summary ?? existing.summary ?? ''),
    decisionsReady,
    decisions,
    stats,
    reviewed: note.reviewed || false,
  };
  const idx = manifest.findIndex(m => m.path === entry.path || (entry.id && m.id === entry.id));
  setNotes(normalizeManifestEntries(idx >= 0
    ? manifest.map((item, i) => (i === idx ? { ...item, ...entry } : item))
    : [...manifest, entry]));
  upsertMeta(entry);
  if (typeof refreshDecisionListFromMetadataIfAvailable === 'function') {
    refreshDecisionListFromMetadataIfAvailable();
  }
}

function normalizeLabelList(values: unknown): string[] {
  return [...new Set((Array.isArray(values) ? values : []).map(v => String(v || '').trim()).filter(Boolean))];
}

// Tag lists (group/major/topic/extra, and per-decision data-decision-major) are stored comma-separated
// in note <meta> tags and DOM attributes. A tag value that itself contains a comma would be split into
// two on read; escape literal commas as %2C so values round-trip intact. Backward compatible: values
// without commas serialize and parse exactly as before, so existing notes are unaffected.
function encodeTagListToStorage(arr: readonly unknown[] | null | undefined): string {
  return (arr || [])
    .map(v => String(v || '').trim())
    .filter(Boolean)
    .map(v => v.replace(/,/g, '%2C'))
    .join(', ');
}
function decodeTagListFromStorage(str: string | null | undefined): string[] {
  return String(str || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .map(s => s.replace(/%2C/gi, ','));
}

function buildEditableNoteData(parsed: ParsedNoteData, entry: NotesRecord | undefined): EditableNoteData {
  return {
    id: parsed.id || entry?.id || '',
    title: parsed.title || entry?.title || '',
    date: entry?.date || '',
    group_tags: [...(parsed.group_tags || [])],
    major_topic_tags: [...(parsed.major_topic_tags || [])],
    topic_tags: [...(parsed.topic_tags || [])],
    extra_tags: [...(parsed.extra_tags || [])],
    mainHTML: parsed.mainHTML || '',
    summary: parsed.summary || entry?.summary || '',
  };
}

function injectNoteIdMeta(html: string, noteId: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  let el = doc.querySelector('meta[name="note-id"]');
  if (!el) {
    el = doc.createElement('meta');
    el.setAttribute('name', 'note-id');
    doc.head.insertBefore(el, doc.head.firstChild);
  }
  el.setAttribute('content', noteId);
  return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
}

async function ensureNoteStoragePaths(): Promise<boolean | undefined> {
  const load = StorageAPI.startLoad?.();
  let changed = false;
  for (const entry of manifest) {
    if (StorageAPI.isLoadOutdated?.(load)) return;
    if (!entry?.path) continue;
    const oldPath = entry.path;
    let html: string | null = null;
    let noteId = entry.id || '';

    try {
      if (noteId && oldPath === getCanonicalNotePath(noteId)) {
        void withOpenNote({ path: oldPath }, () => changeNote(currentNote!, { id: noteId }));
        continue;
      }

      const oldExists = await StorageAPI.hasNoteContent(oldPath);

      if (!noteId) {
        if (!oldExists) {
          console.warn('Could not normalize note storage path', oldPath, new Error('Note file missing'));
          continue;
        }
        html = await StorageAPI.readNoteContent(oldPath);
        const parsed = parseNoteHTML(html);
        noteId = parsed.id || generateNoteId();
        changeNote(entry, { id: noteId });
        if (!parsed.id) {
          html = injectNoteIdMeta(html, noteId);
          await StorageAPI.writeNoteContent(oldPath, html);
        }
        changed = true;
      }

      const targetPath = getCanonicalNotePath(noteId);
      const targetExists = oldPath !== targetPath ? await StorageAPI.hasNoteContent(targetPath) : false;

      // Some manifests still point at pre-migration paths; keep the canonical
      // note-id file if it already exists on disk.
      if (oldPath !== targetPath && targetExists) {
        changeNote(entry, { path: targetPath });
        void withOpenNote({ path: oldPath }, () => changeNote(currentNote!, { path: targetPath, id: noteId }));
        changed = true;
        if (oldExists) {
          console.warn('Legacy note path still exists alongside canonical path', oldPath, '→', targetPath);
        }
        continue;
      }

      if (oldPath !== targetPath) {
        if (!oldExists) throw new Error(`Note file missing: ${oldPath}`);
        if (!html) html = await StorageAPI.readNoteContent(oldPath);
        if (StorageAPI.isLoadOutdated?.(load)) return;
        await StorageAPI.writeNoteContent(targetPath, html);
        try { await StorageAPI.deleteNoteContent(oldPath); } catch (e) { console.warn('Could not delete old note path', oldPath, e); }
        changeNote(entry, { path: targetPath });
        void withOpenNote({ path: oldPath }, () => changeNote(currentNote!, { path: targetPath, id: noteId, originalHTML: html! }));
        changed = true;
      } else {
        void withOpenNote({ path: oldPath }, () => changeNote(currentNote!, { id: noteId }));
      }
    } catch (e) {
      console.warn('Could not normalize note storage path', oldPath, e);
    }
  }

  if (changed && !StorageAPI.isLoadOutdated?.(load)) {
    await saveManifest({ force: true });
    await rebuildIndexHTML();
  }
  return changed;
}

async function updateNoteAtPath(
  path: string,
  transform: (data: EditableNoteData, parsed: ParsedNoteData, entry: NotesRecord | undefined) => EditableNoteData | null | Promise<EditableNoteData | null>
): Promise<boolean> {
  const html = await StorageAPI.readNoteContent(path);
  const parsed = parseNoteHTML(html);
  const entry = manifest.find(m => m.path === path);
  const base = buildEditableNoteData(parsed, entry);
  const next = await transform({ ...base }, parsed, entry);
  if (!next) return false;

  const normalized = {
    title: next.title ?? base.title,
    date: next.date ?? base.date,
    group_tags: normalizeLabelList(next.group_tags ?? base.group_tags),
    major_topic_tags: normalizeLabelList(next.major_topic_tags ?? base.major_topic_tags),
    topic_tags: normalizeLabelList(next.topic_tags ?? base.topic_tags),
    extra_tags: normalizeLabelList(next.extra_tags ?? base.extra_tags),
    mainHTML: next.mainHTML ?? base.mainHTML,
    summary: next.summary ?? base.summary,
  };

  const updatedHTML = applyNoteEdits(html, normalized);
  await StorageAPI.writeNoteContent(path, updatedHTML);
  upsertManifest({
    id: base.id,
    title: normalized.title,
    path,
    group_tags: normalized.group_tags,
    major_topic_tags: normalized.major_topic_tags,
    topic_tags: normalized.topic_tags,
    extra_tags: normalized.extra_tags,
    date: normalized.date,
    summary: normalized.summary,
  });

  await withOpenNote({ path }, () => {
    if (!currentNote) return;
    setCurrentNote({
      ...currentNote,
      id: base.id || entry?.id || currentNote.id || '',
      title: normalized.title,
      date: normalized.date,
      group_tags: normalized.group_tags,
      major_topic_tags: normalized.major_topic_tags,
      topic_tags: normalized.topic_tags,
      extra_tags: normalized.extra_tags,
      originalHTML: updatedHTML,
      mainHTML: normalized.mainHTML,
      summary: normalized.summary,
    });
    const noteOverlayEl = getNoteEditOverlayElement();
    if ((isNoteEditOverlayOpen() || (noteOverlayEl && noteOverlayEl.style.display !== 'none')) &&
      getOverlayPanelElement()?.classList.contains('overlay-view-mode')) {
      setOverlayViewMode(true);
    }
  });
  broadcastSync({ type: 'NOTE_SAVED', noteId: base.id || entry?.id || '', path, modified: new Date().toISOString() });
  return true;
}

function getNotesByLabel(type: string, label: string): NotesRecord[] {
  const field = getLabelField(type);
  return manifest.filter(n => ((n[field] as string[] | undefined) || []).includes(label));
}

function getSplitBuckets(sourceType: string, sourceLabel: string, partitionType: string): Array<[string, NotesRecord[]]> {
  const partitionField = getLabelField(partitionType);
  const notes = getNotesByLabel(sourceType, sourceLabel);
  const buckets = new Map<string, NotesRecord[]>();
  for (const note of notes) {
    const values = normalizeLabelList(note[partitionField]);
    const bucketValues = values.length ? values : ['(Untagged)'];
    for (const value of bucketValues) {
      if (!buckets.has(value)) buckets.set(value, []);
      buckets.get(value)!.push(note);
    }
  }
  return [...buckets.entries()].sort((a, b) => {
    if (a[0] === '(Untagged)') return 1;
    if (b[0] === '(Untagged)') return -1;
    return a[0].localeCompare(b[0]);
  });
}

async function syncLabelRenameAcrossEntities(type: string, fromLabel: string, toLabel: string): Promise<void> {
  const source = String(fromLabel || '').trim();
  const target = String(toLabel || '').trim();
  if (!source || !target || source === target) return;
  const field = getLabelField(type);

  // 1. Planner events
  let plannerChanged = false;
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    plannerEvents.forEach(evt => {
      if (!evt) return;
      const evtField = evt[field];
      if (Array.isArray(evtField) && evtField.includes(source)) {
        changePlannerEvent(evt, { [field]: normalizeLabelList(evtField.map(tag => tag === source ? target : tag)) });
        plannerChanged = true;
      }
    });
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }

  // 2. Todos manifest
  let todosChanged = false;
  if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
    todosManifest.forEach(td => {
      if (!td) return;
      const tdField = td[field];
      if (Array.isArray(tdField) && tdField.includes(source)) {
        changeTodo(td, { [field]: normalizeLabelList(tdField.map(tag => tag === source ? target : tag)) });
        todosChanged = true;
      }
      if (type === 'major' || field === 'major_topic_tags') {
        if (isTodoInWorkstream(td, source)) {
          renameTodoWorkstream(td, source, target);
          todosChanged = true;
        }
      }
    });
  }
  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }
}

async function syncLabelRemovalAcrossEntities(type: string, label: string): Promise<void> {
  const source = String(label || '').trim();
  if (!source) return;
  const field = getLabelField(type);

  // 1. Planner events
  let plannerChanged = false;
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    plannerEvents.forEach(evt => {
      if (!evt) return;
      const evtField = evt[field];
      if (Array.isArray(evtField) && evtField.includes(source)) {
        changePlannerEvent(evt, { [field]: normalizeLabelList(evtField.filter(tag => tag !== source)) });
        plannerChanged = true;
      }
    });
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }

  // 2. Todos manifest
  let todosChanged = false;
  if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
    todosManifest.forEach(td => {
      if (!td) return;
      const tdField = td[field];
      if (Array.isArray(tdField) && tdField.includes(source)) {
        changeTodo(td, { [field]: normalizeLabelList(tdField.filter(tag => tag !== source)) });
        todosChanged = true;
      }
      if ((type === 'major' || field === 'major_topic_tags') && isTodoInWorkstream(td, source)) {
        removeTodoFromWorkstream(td, source);
        todosChanged = true;
      }
    });
  }
  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }
}

async function syncLabelPromotionAcrossEntities(sourceType: string, label: string, targetType: string, targetLabel: string): Promise<void> {
  const source = String(label || '').trim();
  const target = String(targetLabel || '').trim();
  if (!source || !target || sourceType === targetType) return;
  const sourceField = getLabelField(sourceType);
  const targetField = getLabelField(targetType);

  // 1. Planner events
  let plannerChanged = false;
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    plannerEvents.forEach(evt => {
      if (!evt) return;
      const evtSourceField = evt[sourceField];
      if (Array.isArray(evtSourceField) && evtSourceField.includes(source)) {
        changePlannerEvent(evt, { [sourceField]: normalizeLabelList(evtSourceField.filter(tag => tag !== source)) });
        changePlannerEvent(evt, { [targetField]: normalizeLabelList([...((evt[targetField] as string[] | undefined) || []), target]) });
        plannerChanged = true;
      }
    });
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }

  // 2. Todos manifest
  let todosChanged = false;
  if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
    todosManifest.forEach(td => {
      if (!td) return;
      const tdSourceField = td[sourceField];
      const hasSource = Array.isArray(tdSourceField) && tdSourceField.includes(source);
      // Before the label moves, as this also removes the task's label
      if (sourceType === 'major' && targetType !== 'major' && isTodoInWorkstream(td, source)) {
        removeTodoFromWorkstream(td, source);
        todosChanged = true;
      }
      if (hasSource) {
        changeTodo(td, { [sourceField]: normalizeLabelList(tdSourceField.filter(tag => tag !== source)) });
        changeTodo(td, { [targetField]: normalizeLabelList([...((td[targetField] as string[] | undefined) || []), target]) });
        todosChanged = true;
      }
      if (sourceType === 'major' && targetType === 'major' && isTodoInWorkstream(td, source)) {
        renameTodoWorkstream(td, source, target);
        todosChanged = true;
      } else if (targetType === 'major' && Array.isArray(td.major_topic_tags) && td.major_topic_tags.includes(target) && !td.workstream) {
        changeTodo(td, { workstream: target });
        todosChanged = true;
      }
    });
  }
  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }
}

async function syncLabelSplitAcrossEntities(sourceType: string, sourceLabel: string, bucketMappings: Record<string, string>): Promise<void> {
  const source = String(sourceLabel || '').trim();
  if (!source || !bucketMappings) return;
  const field = getLabelField(sourceType);
  const target = Object.values(bucketMappings).find(v => v && v !== source);
  if (!target) return;

  // 1. Planner events
  let plannerChanged = false;
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    plannerEvents.forEach(evt => {
      if (!evt) return;
      const evtField = evt[field];
      if (Array.isArray(evtField) && evtField.includes(source)) {
        changePlannerEvent(evt, { [field]: normalizeLabelList(evtField.map(tag => tag === source ? target : tag)) });
        plannerChanged = true;
      }
    });
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }

  // 2. Todos manifest
  let todosChanged = false;
  if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
    todosManifest.forEach(td => {
      if (!td) return;
      const tdField = td[field];
      if (Array.isArray(tdField) && tdField.includes(source)) {
        changeTodo(td, { [field]: normalizeLabelList(tdField.map(tag => tag === source ? target : tag)) });
        todosChanged = true;
      }
      if (sourceType === 'major' && isTodoInWorkstream(td, source)) {
        renameTodoWorkstream(td, source, target);
        todosChanged = true;
      }
    });
  }
  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }
}

async function renameLabelAcrossNotes(type: string, fromLabel: string, toLabel: string): Promise<number> {
  const source = String(fromLabel || '').trim();
  const target = String(toLabel || '').trim();
  if (!source || !target) throw new Error(t('board.labelNameRequired'));
  if (source === target) return 0;
  const notes = getNotesByLabel(type, source);
  let changed = 0;
  for (const note of notes) {
    const ok = await updateNoteAtPath(note.path, data => {
      const field = getLabelField(type);
      const next = normalizeLabelList(data[field]);
      if (!next.includes(source)) return null;
      const replaced = normalizeLabelList(next.map(v => v === source ? target : v));
      if (replaced.join('\u0000') === next.join('\u0000')) return null;
      data[field] = replaced;
      return data;
    });
    if (ok) changed++;
  }
  if (changed) await saveManifest({ force: true });
  await syncLabelRenameAcrossEntities(type, source, target);
  return changed;
}

async function mergeLabelAcrossNotes(type: string, sourceLabel: string, targetLabel: string): Promise<number> {
  return renameLabelAcrossNotes(type, sourceLabel, targetLabel);
}

async function promoteLabelAcrossNotes(sourceType: string, label: string, targetType: string, targetLabel = label): Promise<number> {
  const source = String(label || '').trim();
  const target = String(targetLabel || '').trim();
  if (!source) throw new Error(t('board.labelNameRequired'));
  if (!target) throw new Error(t('board.labelNameRequired'));
  if (sourceType === targetType) throw new Error(t('board.labelTypeSame'));
  const sourceField = getLabelField(sourceType);
  const targetField = getLabelField(targetType);
  const notes = getNotesByLabel(sourceType, source);
  let changed = 0;
  for (const note of notes) {
    const ok = await updateNoteAtPath(note.path, data => {
      const src = normalizeLabelList(data[sourceField]);
      if (!src.includes(source)) return null;
      const nextSource = src.filter(v => v !== source);
      const nextTarget = normalizeLabelList([...((data[targetField] as string[] | undefined) || []), target]);
      if (nextSource.join('\u0000') === src.join('\u0000') && nextTarget.join('\u0000') === normalizeLabelList(data[targetField]).join('\u0000')) return null;
      data[sourceField] = nextSource;
      data[targetField] = nextTarget;
      return data;
    });
    if (ok) changed++;
  }
  if (changed) await saveManifest({ force: true });
  await syncLabelPromotionAcrossEntities(sourceType, source, targetType, target);
  return changed;
}

async function splitLabelAcrossNotes(
  sourceType: string,
  sourceLabel: string,
  partitionType: string,
  bucketMappings: Record<string, string>
): Promise<number> {
  const source = String(sourceLabel || '').trim();
  if (!source) throw new Error(t('board.labelNameRequired'));
  const sourceField = getLabelField(sourceType);
  const partitionField = getLabelField(partitionType);
  const notes = getNotesByLabel(sourceType, source);
  let changed = 0;

  for (const note of notes) {
    const ok = await updateNoteAtPath(note.path, data => {
      const currentSource = normalizeLabelList(data[sourceField]);
      if (!currentSource.includes(source)) return null;
      const partitionValues = normalizeLabelList(data[partitionField]);
      const bucketValues = partitionValues.length ? partitionValues : ['(Untagged)'];
      const nextSource = new Set(currentSource);
      const additions = new Set<string>();
      let keepSource = false;

      for (const bucketValue of bucketValues) {
        const targetLabel = String(bucketMappings[bucketValue] || '').trim();
        if (!targetLabel || targetLabel === source) {
          keepSource = true;
          continue;
        }
        additions.add(targetLabel);
      }

      if (!keepSource && additions.size) nextSource.delete(source);
      for (const label of additions) nextSource.add(label);

      const nextList = [...nextSource];
      if (nextList.join('\u0000') === currentSource.join('\u0000')) return null;
      data[sourceField] = nextList;
      return data;
    });
    if (ok) changed++;
  }

  if (changed) await saveManifest({ force: true });
  await syncLabelSplitAcrossEntities(sourceType, source, bucketMappings);
  return changed;
}

async function removeLabelAcrossNotes(type: string, label: string): Promise<number> {
  const source = String(label || '').trim();
  if (!source) throw new Error(t('board.labelNameRequired'));
  const field = getLabelField(type);
  const notes = getNotesByLabel(type, source);
  let changed = 0;
  for (const note of notes) {
    const ok = await updateNoteAtPath(note.path, data => {
      const next = normalizeLabelList(data[field]).filter(v => v !== source);
      const current = normalizeLabelList(data[field]);
      if (next.join('\u0000') === current.join('\u0000')) return null;
      data[field] = next;
      return data;
    });
    if (ok) changed++;
  }
  if (changed) await saveManifest({ force: true });
  await syncLabelRemovalAcrossEntities(type, source);
  return changed;
}

// ═══ Note HTML: parse + surgical update ═══

/** Parse a note's HTML to extract editable fields. */
function parseNoteHTML(html: string): ParsedNoteData {
  const safeHtml = typeof html === 'string' ? html : String(html || '');
  const doc = new DOMParser().parseFromString(safeHtml, 'text/html');
  const getMeta = (name: string): string[] => {
    const c = doc.querySelector(`meta[name="${name}"]`)?.getAttribute('content') || '';
    return c ? decodeTagListFromStorage(c) : [];
  };
  // Summary: prefer the dedicated <section id="note-summary">, fall back to legacy <meta> for old notes
  const summarySection = doc.querySelector('section#note-summary');
  const summaryHTML = summarySection
    ? summarySection.innerHTML.trim()
    : (doc.querySelector('meta[name="summary"]')?.getAttribute('content') || '');
  let mainHTML = doc.querySelector('main')?.innerHTML?.trim() || '';
  if (!mainHTML && doc.body) {
    const bodyClone = doc.body.cloneNode(true) as HTMLElement;
    bodyClone.querySelectorAll('header, nav, section#note-summary, script, style').forEach(el => el.remove());
    mainHTML = bodyClone.innerHTML.trim();
  }
  let title = doc.querySelector('title')?.textContent?.trim() || '';
  if (!title) {
    title = doc.querySelector('meta[name="title"]')?.getAttribute('content')?.trim() || '';
  }
  if (!title) {
    title = doc.querySelector('h1.title, h1#note-title, header h1, h1')?.textContent?.trim() || '';
  }
  return {
    id: doc.querySelector('meta[name="note-id"]')?.getAttribute('content') || '',
    title,
    date: doc.querySelector('meta[name="date"]')?.getAttribute('content')?.trim()
      || doc.querySelector('header .date, header .meta .date, .meta .date')?.textContent?.trim()
      || '',
    group_tags: getMeta('group-tags'),
    major_topic_tags: getMeta('major-topic-tags'),
    topic_tags: getMeta('topic-tags'),
    extra_tags: getMeta('extra-tags'),
    // A note can come from a colleague, an import or another program, so nothing in it may run code.
    mainHTML: sanitizeUntrustedHtml(mainHTML),
    workstream: doc.querySelector('meta[name="workstream"]')?.getAttribute('content') || '',
    workstreams: (() => {
      const metas = [...doc.querySelectorAll('meta[name="workstream"], meta[name="workstreams"]')];
      const all: string[] = [];
      metas.forEach(m => {
        const c = m.getAttribute('content');
        if (c) c.split(',').forEach(s => {
          const trimmed = s.trim();
          if (trimmed && !all.includes(trimmed)) all.push(trimmed);
        });
      });
      return all;
    })(),
    reviewed: doc.querySelector('meta[name="reviewed"]')?.getAttribute('content') === 'true',
    summary: sanitizeUntrustedHtml(summaryHTML),
  };
}

const PLAIN_TAG = /<\/?[a-z][a-z0-9-]*(?:\s+[^\s"'<>/=]+(?:=(?:"[^"]*"|'[^']*'))?)*\s*\/?>/iy;
const HEAD_PART = /<!doctype[^>]*>|<!--[\s\S]*?-->|<(style|script|title)\b[^>]*>[\s\S]*?<\/\1>/iy;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: '\u00a0' };

/** The text between the tags, or null as soon as a "<" does not start one of the given parts. */
function readTextBetween(html: string, parts: RegExp[]): string | null {
  let text = '';
  let position = 0;
  for (;;) {
    const next = html.indexOf('<', position);
    if (next < 0) return text + html.slice(position);
    text += html.slice(position, next);
    const part = parts.find((pattern) => {
      pattern.lastIndex = next;
      return pattern.test(html);
    });
    if (!part) return null;
    position = part.lastIndex;
  }
}

/** The text of <main> without building a document, or null for anything that is not certain to give the same text. */
function readPlainNoteText(html: string): string | null {
  const start = html.indexOf('<main');
  const end = html.indexOf('</main>');
  if (start < 0 || end < start || html.includes('<main', start + 5)) return null;
  if (readTextBetween(html.slice(0, start), [HEAD_PART, PLAIN_TAG]) === null) return null; // such as a <main> in a comment
  const main = html.slice(start, end);
  // Elements with text that is not shown, or that the parser changes or moves
  if (/<(?:[!?]|(?:script|style|template|textarea|title|svg|math|iframe|noscript|noembed|noframes|xmp|plaintext|listing|pre|table|select|frameset)\b)|[\r\0]/i.test(main)) return null;
  const text = readTextBetween(main, [PLAIN_TAG]);
  if (!text?.trim() || /&(?!(?:amp|lt|gt|quot|#39|nbsp);)[#a-z0-9]/i.test(text)) return null;
  return text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name]);
}

/** Only the text of a note, for the search. Much quicker than parseNoteHTML, which cleans the HTML for display. */
function readNoteText(html: string): string {
  const plain = readPlainNoteText(String(html || ''));
  if (plain !== null) return plain;
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const main = doc.querySelector('main');
  const root = main?.innerHTML.trim() ? main : doc.body;
  if (!root) return '';
  root.querySelectorAll(root === main ? 'script, style' : 'header, nav, section#note-summary, script, style').forEach(el => el.remove());
  return root.textContent || '';
}

function normalizePreviewText(value: unknown): string {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function truncatePreviewText(value: unknown, max = 120): string {
  const text = normalizePreviewText(value);
  if (!text) return '';
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  return chars.slice(0, Math.max(0, max - 1)).join('').trimEnd() + '…';
}

function isSentenceLikeHighlight(text: string): boolean {
  const normalized = normalizePreviewText(text);
  if (!normalized) return false;
  const wordCount = normalized.split(/\s+/).filter(Boolean).length;
  if (wordCount < 3) return false;
  return /[.!?]\s*$/.test(normalized) || normalized.length >= 20 || wordCount >= 3;
}

function extractNotePreviewData(mainHTML: string | null | undefined): { text: string; highlights: string[] } {
  const doc = new DOMParser().parseFromString(`<div>${mainHTML || ''}</div>`, 'text/html');
  // Without a space, the end of a heading or paragraph runs into the next word.
  doc.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,div,td,th,tr,blockquote,pre,br').forEach(node => node.after(' '));
  const highlights: string[] = [];
  doc.querySelectorAll('mark, .note-highlight').forEach(node => {
    const text = normalizePreviewText(node.textContent);
    if (isSentenceLikeHighlight(text)) highlights.push(text);
  });
  const seen = new Set<string>();
  const uniqueHighlights: string[] = [];
  for (const text of highlights) {
    if (seen.has(text)) continue;
    seen.add(text);
    uniqueHighlights.push(text);
  }
  return {
    text: truncatePreviewText(doc.body.textContent || '', 320),
    highlights: uniqueHighlights,
  };
}

function buildNoteHighlightSectionHTML(
  highlights: string[] | null | undefined,
  { compact = false, label = null, showAll = false }: { compact?: boolean; label?: string | null; showAll?: boolean } = {}
): string {
  const items = [...(highlights || [])].map(normalizePreviewText).filter(Boolean);
  if (!items.length) return '';
  const sectionLabel = label != null ? label : (typeof t === 'function' ? t('board.highlights') : 'Highlights');

  if (showAll) {
    // Render all highlights as stacked items (full text) so they can fill the card height.
    const itemsHTML = items.map(text => `<div class="note-highlight" title="${escA(text)}">${escH(text)}</div>`).join('');
    return `<section class="note-highlights${compact ? ' compact' : ''} full"><div class="note-highlights-label">${escH(sectionLabel)}</div><div class="note-highlights-items">${itemsHTML}</div></section>`;
  }

  const limit = compact ? 3 : 5;
  const visible = items.slice(0, limit);
  const chips = visible.map(text => `<span class="note-highlight-chip" title="${escA(text)}">${escH(truncatePreviewText(text, compact ? 64 : 120))}</span>`).join('');
  const hidden = items.length - visible.length;
  const moreChip = hidden > 0 ? `<span class="note-highlight-chip note-highlight-chip-more">+${hidden}</span>` : '';
  return `<section class="note-highlights${compact ? ' compact' : ''}"><div class="note-highlights-label">${escH(sectionLabel)}</div><div class="note-highlights-items">${chips}${moreChip}</div></section>`;
}

// renderMarkdownToPlainText and stripCallSummaryHeader removed — notes are now pure HTML.
// Use htmlToPlainText(html) wherever plain text is needed.

function buildNoteCardTooltip(
  baseTooltip: string,
  highlights: string[] | null | undefined,
  { maxItems = 3, maxLen = 60 }: { maxItems?: number; maxLen?: number } = {}
): string {
  const items = [...(highlights || [])].map(normalizePreviewText).filter(Boolean);
  if (!items.length) return baseTooltip;
  const summary = items.slice(0, maxItems).map(text => truncatePreviewText(text, maxLen)).join(' • ');
  return `${baseTooltip}\n${typeof t === 'function' ? t('board.highlights') : 'Highlights'}: ${summary}`;
}

/** Surgically update a note's HTML, preserving all structure outside of the edited parts. */
function applyNoteEdits(originalHTML: string, changes: NoteEditsInput): string {
  if (!originalHTML || typeof originalHTML !== 'string') {
    return buildNewNoteHTML({
      path: changes.path || 'notes/untitled.html',
      title: changes.title || '',
      date: changes.date || '',
      group_tags: changes.group_tags || [],
      major_topic_tags: changes.major_topic_tags || [],
      topic_tags: changes.topic_tags || [],
      extra_tags: changes.extra_tags || [],
      mainHTML: changes.mainHTML || '',
      summary: changes.summary || '',
      reviewed: changes.reviewed || false,
    });
  }

  const doc = new DOMParser().parseFromString(originalHTML, 'text/html');

  let titleEl = doc.querySelector('title');
  if (!titleEl && changes.title) {
    titleEl = doc.createElement('title');
    doc.head.appendChild(titleEl);
  }
  if (titleEl) {
    titleEl.textContent = changes.title || '';
  }

  const setMeta = (name: string, arr: readonly string[]): void => {
    let el = doc.querySelector(`meta[name="${name}"]`);
    if (!el) {
      el = doc.createElement('meta');
      el.setAttribute('name', name);
      doc.head.appendChild(el);
    }
    el.setAttribute('content', encodeTagListToStorage(arr));
  };

  setMeta('group-tags', changes.group_tags || []);
  setMeta('major-topic-tags', changes.major_topic_tags || []);
  setMeta('topic-tags', changes.topic_tags || []);
  setMeta('extra-tags', changes.extra_tags || []);

  if (Object.prototype.hasOwnProperty.call(changes, 'workstream') || Object.prototype.hasOwnProperty.call(changes, 'workstreams')) {
    let wsVal = changes.workstream;
    if (wsVal === undefined && Array.isArray(changes.workstreams)) {
      wsVal = changes.workstreams.join(', ');
    }
    let wsMeta = doc.querySelector('meta[name="workstream"]');
    if (wsVal) {
      if (!wsMeta) {
        wsMeta = doc.createElement('meta');
        wsMeta.setAttribute('name', 'workstream');
        doc.head.appendChild(wsMeta);
      }
      wsMeta.setAttribute('content', wsVal);
    } else if (wsMeta) {
      wsMeta.remove();
    }
  }

  if (Object.prototype.hasOwnProperty.call(changes, 'reviewed')) {
    let el = doc.querySelector('meta[name="reviewed"]');
    if (changes.reviewed) {
      if (!el) { el = doc.createElement('meta'); el.setAttribute('name', 'reviewed'); doc.head.appendChild(el); }
      el.setAttribute('content', 'true');
    } else if (el) {
      el.remove();
    }
  }

  if (Object.prototype.hasOwnProperty.call(changes, 'summary')) {
    let summarySection = doc.querySelector('section#note-summary');
    if (!summarySection) {
      summarySection = doc.createElement('section');
      summarySection.id = 'note-summary';
      summarySection.setAttribute('aria-label', (typeof t === 'function' ? t('editor.summary') : null) || 'Summary');
      doc.body.appendChild(summarySection);
    }
    summarySection.innerHTML = changes.summary || '';
    doc.querySelector('meta[name="summary"]')?.remove();
  }

  const headerH1 = doc.querySelector('header h1') || doc.querySelector('h1');
  if (headerH1) headerH1.textContent = changes.title || '';

  const dateEl = doc.querySelector('header .date, header .meta .date, .meta .date');
  if (dateEl) dateEl.textContent = changes.date || '';
  // parseNoteHTML prefers <meta name="date">, so an existing one has to follow the edit
  let dateMeta = doc.querySelector('meta[name="date"]');
  if (!dateMeta && !dateEl && changes.date) {
    dateMeta = doc.createElement('meta');
    dateMeta.setAttribute('name', 'date');
    doc.head.appendChild(dateMeta);
  }
  if (dateMeta && changes.date) dateMeta.setAttribute('content', changes.date);

  const metaDiv = doc.querySelector('header .meta, .meta');
  if (metaDiv) {
    metaDiv.querySelectorAll('.tag').forEach(el => el.remove());
    const groupTags = changes.group_tags || [];
    const majorTags = changes.major_topic_tags || [];
    const topicTags = changes.topic_tags || [];
    const extraTags = changes.extra_tags || [];
    const newTags = [
      ...groupTags.map(tag => `<span class="tag group-tag">${escH(tag)}</span>`),
      ...majorTags.map(tag => `<span class="tag major-tag">${escH(tag)}</span>`),
      ...topicTags.map(tag => `<span class="tag topic-tag">${escH(tag)}</span>`),
      ...extraTags.map(tag => {
        const todoCls = getTodoClassForTag(tag);
        const cls = `extra-tag${todoCls ? ' ' + escA(todoCls) : ''}`; // Guard class string
        return `<span class="tag ${cls}">${escH(tag)}</span>`;
      }),
    ].join('');
    metaDiv.insertAdjacentHTML('beforeend', newTags);
  }

  let main = doc.querySelector('main');
  if (Object.prototype.hasOwnProperty.call(changes, 'mainHTML')) {
    if (!main) {
      // Without a <main>, parseNoteHTML reads the loose body content as the note text: replace exactly that
      const keep = 'header, nav, section#note-summary, script, style';
      const loose = [...doc.body.childNodes].filter(node => !(node instanceof Element && (node.matches(keep) || node.querySelector(keep))));
      main = doc.createElement('main');
      const firstLoose = loose[0];
      if (firstLoose) doc.body.insertBefore(main, firstLoose);
      else doc.body.insertBefore(main, doc.querySelector('body > section#note-summary'));
      loose.forEach(node => node.remove());
    }
    main.innerHTML = changes.mainHTML || '';
  }

  return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
}

/** Build a brand-new note HTML file from scratch. */
function buildNewNoteHTML(note: Partial<NotesRecord> & { path?: string }): string {
  const pathParts = (note.path || '').split('/');
  const depth = Math.max(0, pathParts.length - 1);   // dirs between root and file
  const back = '../'.repeat(depth);

  const groupTags = note.group_tags || [];
  const majorTags = note.major_topic_tags || [];
  const topicTags = note.topic_tags || [];
  const extraTags = note.extra_tags || [];

  const tagSpans = [
    ...groupTags.map(tag => `<span class="tag group-tag">${escH(tag)}</span>`),
    ...majorTags.map(tag => `<span class="tag major-tag">${escH(tag)}</span>`),
    ...topicTags.map(tag => `<span class="tag topic-tag">${escH(tag)}</span>`),
    ...extraTags.map(tag => {
      const todoCls = getTodoClassForTag(tag);
      const cls = `extra-tag${todoCls ? ' ' + todoCls : ''}`;
      return `<span class="tag ${cls}">${escH(tag)}</span>`;
    }),
  ].join('');

  const breadcrumb = [...groupTags, ...topicTags, note.title].filter(Boolean).join(' › ');

  const noteId = note.id || ('note-' + Date.now());
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8">
<meta name="note-id" content="${escA(noteId)}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" type="image/svg+xml" href="${back}icon.svg">
<meta name="group-tags" content="${escA(encodeTagListToStorage(groupTags))}">
<meta name="major-topic-tags" content="${escA(encodeTagListToStorage(majorTags))}">
<meta name="topic-tags" content="${escA(encodeTagListToStorage(topicTags))}">
<meta name="extra-tags" content="${escA(encodeTagListToStorage(extraTags))}">
<!-- summary stored in <section id="note-summary"> below -->
${note.reviewed ? '<meta name="reviewed" content="true">' : ''}
<title>${escH(note.title || '')}</title>
<style>
body{font-family:Calibri,Segoe UI,sans-serif;max-width:900px;margin:0 auto;padding:1rem 1.5rem;color:#1a1a1a}
header{border-bottom:2px solid #e5e7eb;padding-bottom:.75rem;margin-bottom:1.5rem}
nav{font-size:.85rem;color:#6b7280;margin-bottom:.5rem}
nav a{color:#374151;text-decoration:none}nav a:hover{text-decoration:underline}
h1{font-size:1.5rem;font-weight:600;margin:.25rem 0 .5rem}
.meta{display:flex;flex-wrap:wrap;gap:.35rem;align-items:center;margin-top:.5rem}
.date{font-size:.8rem;color:#6b7280;margin-right:.25rem}
.tag{display:inline-block;padding:2px 9px;border-radius:12px;font-size:.75rem;font-weight:500}
.group-tag{background:#bfdbfe;color:#1d4ed8}.major-tag{background:#fde68a;color:#9a3412}
.topic-tag{background:#bbf7d0;color:#166534}.extra-tag{background:#e5e7eb;color:#111827}
mark,.note-highlight{background:#fef3c7;color:#92400e;padding:0 .16em;border-radius:.2em;-webkit-box-decoration-break:clone;box-decoration-break:clone}

.tag.todo-high{background:#fee2e2;color:#b91c1c}
.tag.todo-med{background:#fffbeb;color:#92400e}
.tag.todo-wip{background:#eff6ff;color:#1d4ed8}
.tag.todo-low{background:#ecfdf5;color:#065f46}

.tag.todo-high::before,.tag.todo-med::before,.tag.todo-wip::before,.tag.todo-low::before{content:'';display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:middle}
.tag.todo-high::before{background:#ef4444}
.tag.todo-med::before{background:#f59e0b}
.tag.todo-wip::before{background:#3b82f6}
.tag.todo-low::before{background:#10b981}

/* Inline todo markers inside note content */
.note-todo{display:inline-block;padding:2px 6px;border-radius:4px;background:rgba(0,0,0,0.02);border:1px dashed rgba(0,0,0,0.04);position:relative;cursor:pointer}
.note-todo::before{content:'';display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:middle}
.note-todo[data-todo-quadrant='Q1']::before,.note-todo[data-todo-priority='High']::before{background:#ef4444}
.note-todo[data-todo-quadrant='Q2']::before,.note-todo[data-todo-priority='Medium']::before{background:#3b82f6}
.note-todo[data-todo-quadrant='Q3']::before,.note-todo[data-todo-priority='Low']::before{background:#f59e0b}
.note-todo[data-todo-quadrant='Q4']::before{background:#6b7280}
.note-todo[data-todo-priority='WIP']::before,.note-todo[data-todo-status='WIP']::before{background:#7c3aed}
.note-todo.note-todo-done{opacity:0.6;text-decoration:line-through;border-style:solid;border-color:rgba(0,0,0,0.06)}
.note-todo.note-todo-wip{background:#eff6ff;border-color:#bfdbfe}

/* Compact todo action bar above note body */
.note-todo-bar{display:flex;flex-wrap:wrap;gap:5px;align-items:center;padding:5px 8px;background:#f8f9fb;border:1px solid #e5e7eb;border-radius:6px;margin:4px 0 6px;font-size:.78rem}
.note-todo-bar-label{font-weight:700;color:#6b7280;margin-right:2px;white-space:nowrap}
.note-todo-bar-item{display:inline-flex;align-items:center;gap:3px;background:#fff;border:1px solid #e5e7eb;border-radius:4px;padding:2px 5px}
.note-todo-badge{display:inline-block;padding:1px 5px;border-radius:3px;font-size:.68rem;font-weight:700;letter-spacing:.02em}
.note-todo-badge.q-q1,.note-todo-badge.p-high{background:#fee2e2;color:#b91c1c}
.note-todo-badge.q-q2,.note-todo-badge.p-medium{background:#eff6ff;color:#1d4ed8}
.note-todo-badge.q-q3,.note-todo-badge.p-low{background:#fffbeb;color:#92400e}
.note-todo-badge.q-q4{background:#f3f4f6;color:#374151}
.note-todo-badge.p-wip{background:#f3e8ff;color:#6b21a8}
.note-todo-badge.p-done{background:#f3f4f6;color:#6b7280;text-decoration:line-through}
.note-todo-action-btn{font-size:.7rem;padding:1px 6px;border:1px solid #d1d5db;border-radius:3px;background:#f9fafb;cursor:pointer;font-family:inherit}
.note-todo-action-btn:hover{background:#eff6ff;border-color:#93c5fd}

main{line-height:1.6}p{margin:.35rem 0}ul{margin:.25rem 0 .25rem 1.2rem;padding:0}li{margin:.15rem 0}
</style>
</head>
<body>
<header>
  <nav><a href="${back}app.html" id="back-link">← Index</a> &nbsp;|&nbsp; ${escH(breadcrumb)}</nav>
  <h1>${escH(note.title)}</h1>
  <div class="meta"><span class="date">${escH(note.date)}</span>${tagSpans}</div>
</header>
<main>
${note.mainHTML || '<p></p>'}
</main>
${note.summary ? `<section id="note-summary" aria-label="Summary">${note.summary}</section>` : ''}
</body>
</html>`;
}

// ═══ Rebuild index files ═══

/** Rebuild index files (no-op since index.html was removed). */
// ═══ Rebuild / Init ═══
async function rebuildIndexHTML(): Promise<void> {
  // no-op (index.html is removed)
}

async function rebuildTodosBoardHTML(): Promise<void> {
  function cards(items: NotesTodoRecord[]): string {
    if (!items.length) return '<p style="color:#bbb;font-size:9pt;margin-top:8px">Empty.</p>';
    return items.slice().sort((a, b) => Number(isTodoWip(b)) - Number(isTodoWip(a))).map(item => {
      const display = item.title || item.id;
      const isWip = isTodoWip(item);
      return `    <div class="task${isWip ? ' task-wip' : ''}">${escH(display)}${isWip ? '<span class="task-badge task-badge-wip">WIP</span>' : ''}</div>`;
    }).join('\n');
  }
  const h = getTodosByPriority('High').length, m = getTodosByPriority('Medium').length, w = todosManifest.filter(item => isTodoWip(item) && item.priority !== 'Done').length, l = getTodosByPriority('Low').length, d = getTodosByPriority('Done').length;
  const html = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><title>Todo Board</title>
<style>
  body{font-family:Calibri,sans-serif;font-size:11pt;max-width:1100px;margin:40px auto;padding:0 24px;color:#222}
  h1{font-family:'Calibri Light',Calibri,sans-serif;font-size:20pt;color:#1a3a5c;border-bottom:2px solid #1a3a5c;padding-bottom:6px}
  .meta{color:#767676;font-size:9pt;margin-top:2px;margin-bottom:24px}
  nav{background:#f0f4f8;padding:10px 16px;border-radius:6px;margin-bottom:24px;font-size:10pt}
  nav a{color:#1a3a5c;text-decoration:none;margin-right:12px}
  .board{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
  .col{border-radius:8px;padding:14px 16px;min-height:200px}
  .col-high{background:#fff5f5;border:1px solid #f5c6c6}
  .col-medium{background:#fffbea;border:1px solid #f5e6a0}
  .col-low{background:#f0fff4;border:1px solid #b2dfcc}
  .col-done{background:#f5f5f5;border:1px solid #ddd}
  .col h2{font-size:12pt;margin:0 0 12px 0;padding-bottom:6px;border-bottom:2px solid}
  .col-high h2{color:#c0392b;border-color:#c0392b}.col-medium h2{color:#b7860b;border-color:#d4a017}
  .col-low h2{color:#1e7e44;border-color:#27ae60}.col-done h2{color:#888;border-color:#ccc}
  .task{background:#fff;border-radius:5px;padding:7px 10px;margin-bottom:8px;font-size:10pt;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  .task-wip{background:#eff6ff;border-left:3px solid #3b82f6}
  .task-badge{display:inline-block;margin-left:6px;padding:1px 5px;border-radius:3px;font-size:8pt;font-weight:700}
  .task-badge-wip{background:#dbeafe;color:#1d4ed8}
  .task a{color:#1a3a5c;text-decoration:none}.task a:hover{text-decoration:underline}
  .col-done .task{opacity:.6}.count{font-size:9pt;color:#999;font-weight:normal;margin-left:4px}
</style>
</head><body>
<nav><a href="../app.html" id="back-link">⬆ Index</a></nav>
<h1>📋 Todo Board</h1>
<p class="meta">🔴 ${h} high &nbsp;·&nbsp; 🟡 ${m} medium &nbsp;·&nbsp; 🔵 ${w} in progress &nbsp;·&nbsp; 🟢 ${l} low &nbsp;·&nbsp; ✅ ${d} done</p>
<div class="board">
  <div class="col col-high">
    <h2>🔴 High <span class="count">(${h})</span></h2>
${cards(getTodosByPriority('High'))}
  </div>
  <div class="col col-medium">
    <h2>🟡 Medium <span class="count">(${m})</span></h2>
${cards(getTodosByPriority('Medium'))}
  </div>
  <div class="col col-low">
    <h2>🟢 Low <span class="count">(${l})</span></h2>
${cards(getTodosByPriority('Low'))}
  </div>
  <div class="col col-done">
    <h2>✅ Done <span class="count">(${d})</span></h2>
${cards(getTodosByPriority('Done'))}
  </div>
</div>
</body></html>`;
  await StorageAPI.writeTodosIndex(html);
}

const RECOVERED_DUPLICATE_WINDOW_MS = 30 * 60 * 1000;
let _stagedRecoveredNotes: StagedRecoveredNote[] = [];

function _normalizeRecoveredTitle(title: unknown): string {
  return String(title || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function _extractRecoveredDate(entry: Partial<NotesRecord> | null | undefined): string {
  const explicit = String(entry?.date || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(explicit)) return explicit.slice(0, 10);
  const ts = _extractRecoveredNoteTimestamp(entry);
  if (ts !== null) {
    // A plain day has no time zone; anything else is a moment, shown as the user's day.
    const modified = String(entry?.modified || '').trim();
    return !Number.isFinite(entry?.updatedAt) && /^\d{4}-\d{2}-\d{2}$/.test(modified) ? modified : formatLocalDateValue(new Date(ts));
  }
  return explicit;
}

function _extractRecoveredNoteTimestamp(entry: Partial<NotesRecord> | null | undefined): number | null {
  if (!entry) return null;
  if (typeof entry.updatedAt === 'number' && Number.isFinite(entry.updatedAt)) {
    return entry.updatedAt;
  }
  const mod = String(entry.modified || '').trim();
  if (mod) {
    const parsed = Date.parse(mod);
    if (Number.isFinite(parsed)) return parsed;
  }
  const idStr = String(entry.id || entry.path || '');
  const match = idStr.match(/note-(\d{12,14})/);
  if (match) {
    const num = Number(match[1]);
    if (Number.isFinite(num)) return num;
  }
  return null;
}

function findRecoveredNoteDuplicate(
  candidateEntry: Partial<NotesRecord> | null | undefined,
  existingList: Array<Partial<NotesRecord> | null | undefined> = []
): RecoveredNoteDuplicate | null {
  const normTitle = _normalizeRecoveredTitle(candidateEntry?.title);
  if (!normTitle) return null;
  const candDate = _extractRecoveredDate(candidateEntry);
  if (!candDate) return null;
  const candTs = _extractRecoveredNoteTimestamp(candidateEntry);

  for (const existing of (existingList || [])) {
    if (!existing) continue;
    if (candidateEntry?.id && existing.id && candidateEntry.id === existing.id) continue;
    if (candidateEntry?.path && existing.path && candidateEntry.path === existing.path) continue;
    const existTitle = _normalizeRecoveredTitle(existing.title);
    if (!existTitle || existTitle !== normTitle) continue;
    const existDate = _extractRecoveredDate(existing);
    if (!existDate || existDate !== candDate) continue;

    const existTs = _extractRecoveredNoteTimestamp(existing);
    if (candTs !== null && existTs !== null) {
      const diffMs = Math.abs(candTs - existTs);
      if (diffMs > RECOVERED_DUPLICATE_WINDOW_MS) continue;
      return {
        id: existing.id || '',
        path: existing.path || '',
        title: existing.title || '',
        date: existDate,
        timeDiffMinutes: Math.round(diffMs / 60000)
      };
    }

    return {
      id: existing.id || '',
      path: existing.path || '',
      title: existing.title || '',
      date: existDate,
      timeDiffMinutes: null
    };
  }
  return null;
}

function _buildRecoveredManifestEntry(raw: Partial<NotesRecord> | null | undefined, fallbackPath = ''): NotesRecord {
  const id = String(raw?.id || '').trim() || (typeof generateNoteId === 'function' ? generateNoteId() : ('note-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)));
  const path = String(raw?.path || fallbackPath || '').trim() || (typeof getCanonicalNotePath === 'function' ? getCanonicalNotePath(id) : `notes/${id}.html`);
  const title = String(raw?.title || '').trim() || path.split('/').pop()!.replace(/\.html$/, '') || (typeof t === 'function' ? t('common.untitledNote') : 'Untitled Note');
  return {
    id,
    title,
    path,
    group_tags: Array.isArray(raw?.group_tags) ? [...raw.group_tags] : [],
    major_topic_tags: Array.isArray(raw?.major_topic_tags) ? [...raw.major_topic_tags] : [],
    topic_tags: Array.isArray(raw?.topic_tags) ? [...raw.topic_tags] : [],
    extra_tags: Array.isArray(raw?.extra_tags) ? [...raw.extra_tags] : [],
    workstream: raw?.workstream || '',
    workstreams: Array.isArray(raw?.workstreams) ? [...raw.workstreams] : (raw?.workstream ? [raw.workstream] : []),
    date: String(raw?.date || '').trim(),
    modified: raw?.modified || '',
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : undefined,
    summary: raw?.summary || '',
  };
}

async function rebuildAll(): Promise<StagedRecoveredNote[]> {
  try {
    const engine = (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function')
      ? StorageAPI.getStorageEngine()
      : 'filesystem';
    const hasLocalFS = Boolean(
      (typeof window !== 'undefined' && (window.AppBridge as { fs?: { hasNativeFS?: () => boolean } } | undefined)?.fs?.hasNativeFS?.()) ||
      (typeof rootHandle !== 'undefined' && rootHandle)
    );

    const recoveredNotes: StagedRecoveredNote[] = [];
    const seenRecoveredKeys = new Set<string>();
    let removed = 0;

    const isRegistered = (id: string | undefined, path: string | undefined): boolean => {
      return manifest.some(m => (id && m.id === id) || (path && m.path === path));
    };

    const stageRecovered = (rawEntry: Partial<NotesRecord>, source: string, rawHtml = ''): boolean => {
      const entry = _buildRecoveredManifestEntry(rawEntry);
      if (isRegistered(entry.id, entry.path)) return false;
      const dedupKey = entry.id || entry.path;
      if (seenRecoveredKeys.has(dedupKey)) return false;
      seenRecoveredKeys.add(dedupKey);

      const duplicateOf = findRecoveredNoteDuplicate(entry, [
        ...manifest,
        ...recoveredNotes.map(r => r.note)
      ]);

      recoveredNotes.push({
        note: entry,
        source,
        rawHtml: String(rawHtml || ''),
        duplicateOf,
        finalized: false
      });
      return true;
    };

    // 1. Local filesystem scan (when local FS is active and not in firebase-only mode)
    if (engine !== 'firebase' && hasLocalFS && typeof StorageAPI?.listNoteFiles === 'function') {
      const htmlFiles = await StorageAPI.listNoteFiles();
      const safeHtmlFiles = Array.isArray(htmlFiles) ? htmlFiles.filter(p => typeof p === 'string' && p.endsWith('.html')) : [];
      const before = manifest.length;
      setNotes(manifest.filter(m => m && safeHtmlFiles.includes(m.path)));
      removed = before - manifest.length;
      if (removed > 0 && typeof syncMetadataIndexes === 'function') {
        syncMetadataIndexes();
      }

      for (const path of safeHtmlFiles) {
        if (manifest.some(m => m && m.path === path)) continue;
        try {
          const html = await StorageAPI.readNoteContent(path);
          if (typeof html !== 'string' || !html.trim()) continue;
          const meta = parseNoteHTML(html);
          if (!meta || !String(meta.mainHTML || '').trim()) continue;
          stageRecovered({ ...meta, path }, 'local', html);
        } catch (e) {
          console.warn('Failed to parse orphan note', path, e);
        }
      }
    }

    // 2. Firebase cloud vault scan
    if (engine === 'firebase' && typeof FirebaseSyncService !== 'undefined' && FirebaseSyncService.state?.isUnlocked && typeof FirebaseSyncService.getAllNotes === 'function') {
      try {
        const remoteNotes = await FirebaseSyncService.getAllNotes();
        for (const rec of (remoteNotes || [])) {
          if (!rec || rec.deleted || rec.meta?.deleted) continue;
          const id = String(rec.id || '').trim();
          const path = String(rec.path || '').trim() || (id && typeof getCanonicalNotePath === 'function' ? getCanonicalNotePath(id) : '');
          if (isRegistered(id, path)) continue;
          const html = String(rec.contentHtml || rec.html || '').trim();
          const meta: Partial<ParsedNoteData> = html ? parseNoteHTML(html) : {};
          if (!html && !rec.title) continue;
          if (html && !String(meta.mainHTML || '').trim() && !rec.title) continue;
          stageRecovered({
            id: id || meta.id,
            path,
            title: rec.title || meta.title,
            date: rec.date || meta.date || '',
            group_tags: rec.group_tags || meta.group_tags || [],
            major_topic_tags: rec.major_topic_tags || meta.major_topic_tags || [],
            topic_tags: rec.topic_tags || meta.topic_tags || [],
            extra_tags: rec.extra_tags || meta.extra_tags || [],
            workstream: rec.workstream || meta.workstream || '',
            workstreams: rec.workstreams || meta.workstreams || [],
            modified: rec.modified || (rec.updatedAt ? new Date(rec.updatedAt).toISOString() : ''),
            updatedAt: rec.updatedAt,
            summary: rec.summary || meta.summary || '',
          }, 'firebase', html);
        }
      } catch (e) {
        console.warn('Firebase orphan note scan warning:', e);
      }
    }

    // 3. IndexedDB (VaultIDBStorage) scan
    if (typeof VaultIDBStorage !== 'undefined' && typeof VaultIDBStorage.getAllNotes === 'function') {
      try {
        const idbNotes = await VaultIDBStorage.getAllNotes();
        for (const rec of (idbNotes || [])) {
          if (!rec || rec.deleted || rec.meta?.deleted) continue;
          let resolved = rec;
          if ((rec.ciphertext || rec.meta?.ciphertext) && typeof FirebaseSyncService !== 'undefined' && FirebaseSyncService.state?.isUnlocked && typeof FirebaseSyncService.getNote === 'function') {
            try {
              const dec = await FirebaseSyncService.getNote(rec.id);
              if (dec) resolved = dec;
            } catch (_) { /* ignore undecryptable record */ }
          }
          if (resolved.ciphertext || resolved.meta?.ciphertext) continue;
          const id = String(resolved.id || '').trim();
          const path = String(resolved.path || '').trim() || (id && typeof getCanonicalNotePath === 'function' ? getCanonicalNotePath(id) : '');
          if (isRegistered(id, path)) continue;
          const html = String(resolved.contentHtml || resolved.html || '').trim();
          const meta: Partial<ParsedNoteData> = html ? parseNoteHTML(html) : {};
          if (!html && !resolved.title) continue;
          if (html && !String(meta.mainHTML || '').trim() && !resolved.title) continue;
          stageRecovered({
            id: id || meta.id,
            path,
            title: resolved.title || meta.title,
            date: resolved.date || meta.date || '',
            group_tags: resolved.group_tags || meta.group_tags || [],
            major_topic_tags: resolved.major_topic_tags || meta.major_topic_tags || [],
            topic_tags: resolved.topic_tags || meta.topic_tags || [],
            extra_tags: resolved.extra_tags || meta.extra_tags || [],
            workstream: resolved.workstream || meta.workstream || '',
            workstreams: resolved.workstreams || meta.workstreams || [],
            modified: resolved.modified || (resolved.updatedAt ? new Date(resolved.updatedAt).toISOString() : ''),
            updatedAt: resolved.updatedAt,
            summary: resolved.summary || meta.summary || '',
          }, 'indexeddb', html);
        }
      } catch (e) {
        console.warn('IndexedDB orphan note scan warning:', e);
      }
    }

    // 4. In-memory cache scan (StorageAPI._noteCache)
    if (typeof StorageAPI !== 'undefined' && StorageAPI._noteCache instanceof Map) {
      for (const [path, html] of StorageAPI._noteCache.entries()) {
        if (!path || !String(path).startsWith('notes/') || !String(path).endsWith('.html')) continue;
        if (typeof html !== 'string' || !html.trim()) continue;
        if (isRegistered('', path)) continue;
        try {
          const meta = parseNoteHTML(html);
          if (!meta || !String(meta.mainHTML || '').trim()) continue;
          if (isRegistered(meta.id, path)) continue;
          stageRecovered({ ...meta, path }, 'memory', html);
        } catch (e) {
          console.warn('Failed to parse in-memory cached note', path, e);
        }
      }
    }

    _stagedRecoveredNotes = recoveredNotes;

    if (removed > 0) {
      await saveManifest({ force: true });
      await rebuildIndexHTML();
      if (typeof renderFilterChips === 'function') renderFilterChips();
      if (typeof renderBoard === 'function') renderBoard();
    }

    if (recoveredNotes.length > 0) {
      toast(t('recovery.foundToast', { count: recoveredNotes.length }) || `Found ${recoveredNotes.length} unregistered note(s) ready for review`);
      if (typeof openRecoveredNotesModal === 'function') {
        openRecoveredNotesModal(recoveredNotes);
      }
    } else if (removed > 0) {
      const details = `-${removed}`;
      toast(t('recovery.rebuiltSummary', { details }) || `Rebuilt: ${details}`);
    } else {
      toast(t('recovery.rebuiltNoChanges') || 'Index is up to date');
    }

    return recoveredNotes;
  } catch (e: unknown) {
    const errMsg = e instanceof Error ? e.message : String(e ?? '');
    toast(t('common.rebuildError', { message: errMsg }), true);
    return [];
  }
}

function _getRecoveredSourceLabel(source: string): string {
  switch (source) {
    case 'firebase': return (typeof t === 'function' ? t('recovery.sourceFirebase') : '') || 'Firebase Cloud';
    case 'indexeddb': return (typeof t === 'function' ? t('recovery.sourceIndexeddb') : '') || 'Browser Cache (IndexedDB)';
    case 'memory': return (typeof t === 'function' ? t('recovery.sourceMemory') : '') || 'Memory';
    default: return (typeof t === 'function' ? t('recovery.sourceLocal') : '') || 'Local';
  }
}

function _syncRecoveredNotesToReact(): boolean {
  const bridge = noteEditorModalsStoreBridge;
  if (!bridge || typeof bridge.syncRecoveredNotes !== 'function') return false;

  const events = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const hasAssignableBlocs = events.some(e => e && e.id && e.type !== 'ooo' && e.type !== 'personal' && e.type !== 'custom');

  const items = (_stagedRecoveredNotes || []).map((item, idx) => {
    const note = item?.note || (item as unknown as NotesRecord);
    const sourceLabel = _getRecoveredSourceLabel(item?.source || 'local');
    const duplicateTooltip = item?.duplicateOf
      ? (t('recovery.duplicateTooltip', { date: item.duplicateOf.date || '' }) || `A note with the same title on ${item.duplicateOf.date || ''} already exists in your index`)
      : '';
    return {
      rowId: `recovered-note-row-${idx}`,
      id: note?.id || '',
      path: note?.path || '',
      title: note?.title || note?.path || '',
      date: note?.date || '',
      sourceLabel,
      duplicateTooltip,
      finalized: Boolean(item?.finalized),
      assignedBlocTitle: item?.assignedBlocTitle || '',
    };
  });

  bridge.syncRecoveredNotes({
    items,
    hasAssignableBlocs,
    onPreview: (notePath: string) => previewRecoveredNoteReadOnly(notePath),
    onLinkBloc: (noteId: string, rowId: string) => openRecoveredBlocPickerModal(noteId, rowId),
    onFinalize: (noteId: string, rowId: string) => finalizeRecoveredNote(noteId, { rowId }),
    onFinalizeAll: () => finalizeAllNonDuplicateRecoveredNotes(),
  });
  return true;
}

function _findStagedRecoveredItem(noteIdOrPath: string): StagedRecoveredNote | null {
  return _stagedRecoveredNotes.find(item => item && item.note && (item.note.id === noteIdOrPath || item.note.path === noteIdOrPath)) || null;
}

function previewRecoveredNoteReadOnly(notePath: string): Promise<unknown> | undefined {
  if (!notePath || typeof openNoteOverlay !== 'function') return;
  const recModal = getRecoveredNotesModalElement() || getRegisteredModalElement('recovered-notes-modal');
  if (isAppModalActive('recovered-notes-modal') || (recModal && (recModal.classList.contains('active') || recModal.style.display !== 'none'))) {
    if (typeof window !== 'undefined') notesWin()._restoreRecoveredNotesModalOnClose = true;
    closeAppModal('recovered-notes-modal');
  }
  const staged = _findStagedRecoveredItem(notePath);
  const previewOpts: Record<string, unknown> = {
    viewMode: true,
    sameWindow: true,
    previewOnly: true,
    ...(staged && staged.rawHtml ? { previewHtml: staged.rawHtml } : {})
  };
  return Promise.resolve(openNoteOverlay(notePath, null, null, false, null, previewOpts));
}

async function finalizeRecoveredNote(
  noteId: string,
  options: { save?: boolean; silent?: boolean; rowId?: string } = {}
): Promise<NotesRecord | null> {
  const { save = true, silent = false } = options;
  const staged = _findStagedRecoveredItem(noteId);
  const note = staged?.note
    || (typeof getNoteById === 'function' ? getNoteById(noteId) : null)
    || (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest.find(n => n && n.id === noteId) : null);
  if (!note) return null;

  if (staged && !staged.finalized) {
    if (!note.modified) {
      changeNote(note, { modified: new Date().toISOString() });
    }
    if (staged.rawHtml && (staged.source === 'indexeddb' || staged.source === 'memory' || staged.source === 'firebase')) {
      if (typeof StorageAPI !== 'undefined') {
        if (StorageAPI._noteCache instanceof Map) {
          StorageAPI._noteCache.set(note.path, staged.rawHtml);
        }
        if ((staged.source === 'indexeddb' || staged.source === 'memory') && typeof StorageAPI.writeNoteContent === 'function') {
          await StorageAPI.writeNoteContent(note.path, staged.rawHtml);
        }
      }
    }
    if (typeof upsertManifest === 'function') {
      upsertManifest(note);
    } else if (typeof manifest !== 'undefined' && Array.isArray(manifest) && !manifest.some(m => m && m.id === note.id)) {
      setNotes([...manifest, note]);
    }
    staged.finalized = true;
  }

  if (save) {
    if (typeof saveManifest === 'function') await saveManifest({ force: true });
    if (typeof rebuildIndexHTML === 'function') await rebuildIndexHTML();
    if (typeof renderFilterChips === 'function') renderFilterChips();
    if (typeof renderBoard === 'function') renderBoard();
  }

  _syncRecoveredNotesToReact();

  if (!silent) {
    toast(t('recovery.mergedToast', { title: note.title || '' }) || `Recovered note "${note.title || ''}" merged into index`);
  }

  return (typeof getNoteById === 'function' && note.id ? getNoteById(note.id) : null) || note;
}

/** Puts a note that came back from the trash into the list again. */
async function addRestoredNote(path: string, html: string, title = ''): Promise<void> {
  const parsed = parseNoteHTML(html);
  let id = parsed.id;
  if (!id || manifest.some(n => n && n.id === id && n.path !== path)) {
    // Another note took its place meanwhile, so this one needs an id of its own. The vault takes it from the path.
    const pathId = path.replace(/^notes\//, '').replace(/\.html$/, '');
    id = manifest.some(n => n && n.id === pathId && n.path !== path) ? generateNoteId() : pathId;
    await StorageAPI.writeNoteContent(path, injectNoteIdMeta(html, id), { title: parsed.title || title });
  }
  upsertManifest({
    ..._buildRecoveredManifestEntry({ ...parsed, id, path, title: parsed.title || title }),
    mainHTML: parsed.mainHTML
  });
  await saveManifest({ force: true });
  await rebuildIndexHTML();
  renderFilterChips();
}

async function finalizeAllNonDuplicateRecoveredNotes(): Promise<number> {
  let count = 0;
  for (let i = 0; i < _stagedRecoveredNotes.length; i++) {
    const item = _stagedRecoveredNotes[i];
    if (!item || item.finalized || item.duplicateOf || !item.note.id) continue;
    await finalizeRecoveredNote(item.note.id, { save: false, silent: true, rowId: `recovered-note-row-${i}` });
    count++;
  }
  if (count > 0) {
    if (typeof saveManifest === 'function') await saveManifest({ force: true });
    if (typeof rebuildIndexHTML === 'function') await rebuildIndexHTML();
    if (typeof renderFilterChips === 'function') renderFilterChips();
    if (typeof renderBoard === 'function') renderBoard();
    toast(t('recovery.mergedAllToast', { count }) || `Merged ${count} recovered note(s) into index`);
  }
  return count;
}

function openRecoveredBlocPickerModal(noteId: string, rowId = ''): void {
  const staged = _findStagedRecoveredItem(noteId);
  const note = staged?.note
    || (typeof getNoteById === 'function' ? getNoteById(noteId) : null)
    || (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest.find(n => n && n.id === noteId) : null);
  if (!note) return;

  const events = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const rawNoteDate = _extractRecoveredDate(note);
  const assignableEvents = events
    .filter(e => e && e.id && e.type !== 'ooo' && e.type !== 'personal' && e.type !== 'custom')
    .slice()
    .sort((a, b) => {
      const aSame = rawNoteDate && a.date === rawNoteDate ? 1 : 0;
      const bSame = rawNoteDate && b.date === rawNoteDate ? 1 : 0;
      if (aSame !== bSame) return bSame - aSame;
      return `${b.date || ''} ${b.startTime || ''}`.localeCompare(`${a.date || ''} ${a.startTime || ''}`);
    });

  const modalsBridge = noteEditorModalsStoreBridge;
  if (modalsBridge && typeof modalsBridge.syncRecoveredBlocPicker === 'function') {
    const items = assignableEvents.map((ev) => {
      const isSameDate = Boolean(rawNoteDate && ev.date && ev.date === rawNoteDate);
      const effectiveLinkedId = (typeof getPlannerEventEffectiveNoteId === 'function')
        ? getPlannerEventEffectiveNoteId(ev)
        : (ev.noteId || (Array.isArray(ev.linkedNoteIds) && ev.linkedNoteIds[0]) || '');
      const linkedNoteObj = effectiveLinkedId
        ? ((typeof getNoteById === 'function' ? getNoteById(effectiveLinkedId) : null)
          || (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest.find(n => n && n.id === effectiveLinkedId) : null))
        : null;
      const hasLinked = Boolean(effectiveLinkedId);
      const linkedText = hasLinked
        ? (t('recovery.alreadyLinkedNote', { title: linkedNoteObj?.title || effectiveLinkedId }) || `Already linked: ${linkedNoteObj?.title || effectiveLinkedId}`)
        : '';
      const typeLabel = ev.type ? ((typeof t === 'function' ? t(`planner.${ev.type}`) : '') || ev.type) : '';
      const timeRange = [ev.startTime, ev.endTime].filter(Boolean).join('–');
      return {
        id: ev.id,
        title: ev.title || ev.type || '',
        type: ev.type || '',
        typeLabel,
        date: ev.date || '—',
        timeRange,
        isSameDate,
        hasNoteDate: Boolean(rawNoteDate),
        hasLinked,
        linkedText,
      };
    });

    modalsBridge.syncRecoveredBlocPicker({
      noteId: note.id || '',
      noteTitle: note.title || note.path || '',
      noteDate: rawNoteDate || '—',
      rowId,
      items,
      onAssign: (nId: string, eId: string, rId: string) => assignRecoveredNoteToBlocById(nId, eId, rId),
    });

    openAppModal('recovered-bloc-picker-modal');
    const searchEl = getContainerElement('recovered-bloc-picker-search');
    if (searchEl && typeof searchEl.focus === 'function') {
      setTimeout(() => searchEl.focus(), 20);
    }
  }
}

async function assignRecoveredNoteToBlocById(noteId: string, eventId: string, rowId = ''): Promise<boolean> {
  if (!eventId) {
    toast(t('recovery.selectBlocFirst') || 'Please select a calendar bloc first', true);
    return false;
  }

  const events = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const event = events.find(e => e && e.id === eventId);
  if (!event) return false;

  const note = await finalizeRecoveredNote(noteId, { save: false, silent: true, rowId });
  if (!note) return false;

  changePlannerEvent(event, { noteId: note.id });
  if (typeof normalizePlannerLinkedNoteIds === 'function') {
    changePlannerEvent(event, { linkedNoteIds: normalizePlannerLinkedNoteIds([note.id, ...(event.linkedNoteIds || [])], note.id) });
  } else {
    const existing = Array.isArray(event.linkedNoteIds) ? event.linkedNoteIds : [];
    changePlannerEvent(event, { linkedNoteIds: [note.id!, ...existing.filter(id => id !== note.id)] });
  }

  if (event.type === 'call' || event.type === 'sync') {
    events.forEach(pe => {
      if (pe && pe.type === 'prep' && pe.prepForEventId === event.id) {
        changePlannerEvent(pe, { noteId: note.id });
        if (typeof normalizePlannerLinkedNoteIds === 'function') {
          changePlannerEvent(pe, { linkedNoteIds: normalizePlannerLinkedNoteIds([note.id, ...(pe.linkedNoteIds || [])], note.id) });
        } else {
          const peExisting = Array.isArray(pe.linkedNoteIds) ? pe.linkedNoteIds : [];
          changePlannerEvent(pe, { linkedNoteIds: [note.id!, ...peExisting.filter(id => id !== note.id)] });
        }
      }
    });
  }

  if (event.workstream && !note.workstream) {
    changeNote(note, { workstream: event.workstream });
    if (Array.isArray(event.workstreams) && event.workstreams.length) {
      changeNote(note, { workstreams: [...event.workstreams] });
    }
  }

  if (typeof syncTagsBetweenBlocAndNote === 'function') {
    await syncTagsBetweenBlocAndNote(event, note);
  }
  if (typeof upsertManifest === 'function') upsertManifest(note);
  if (typeof saveManifest === 'function') await saveManifest({ force: true });
  if (typeof rebuildIndexHTML === 'function') await rebuildIndexHTML();
  if (typeof savePlanner === 'function') await savePlanner();
  if (typeof renderPlanner === 'function') renderPlanner();
  if (typeof renderPlannerInspector === 'function') renderPlannerInspector();
  if (typeof renderBoard === 'function') renderBoard();
  if (typeof renderFilterChips === 'function') renderFilterChips();

  const stagedForBadge = _findStagedRecoveredItem(noteId);
  if (stagedForBadge) {
    stagedForBadge.assignedBlocTitle = event.title || '';
  }

  const pickerModal = getRegisteredModalElement('recovered-bloc-picker-modal');
  if (pickerModal || isAppModalActive('recovered-bloc-picker-modal')) {
    closeAppModal('recovered-bloc-picker-modal');
  }

  _syncRecoveredNotesToReact();

  toast(t('recovery.assignedToast', { title: event.title || '' }) || `Note linked to "${event.title || ''}" and tags synced`);
  return true;
}

async function assignRecoveredNoteToBloc(noteId: string, selectId: string, rowId: string): Promise<boolean> {
  const selectEl = getContainerElement(selectId) as HTMLSelectElement | HTMLInputElement | null;
  const eventId = selectEl ? String(selectEl.value || '').trim() : '';
  return assignRecoveredNoteToBlocById(noteId, eventId, rowId);
}

function openRecoveredNotesModal(recoveredNotes: StagedRecoveredNote[] = []): void {
  if (!Array.isArray(recoveredNotes) || recoveredNotes.length === 0) return;
  _stagedRecoveredNotes = recoveredNotes;
  if (_syncRecoveredNotesToReact()) {
    openAppModal('recovered-notes-modal');
  }
}

if (typeof window !== 'undefined') {
  notesWin().openRecoveredNotesModal = openRecoveredNotesModal;
  notesWin().openRecoveredBlocPickerModal = openRecoveredBlocPickerModal;
  notesWin().previewRecoveredNoteReadOnly = previewRecoveredNoteReadOnly;
  notesWin().assignRecoveredNoteToBloc = assignRecoveredNoteToBloc;
  notesWin().assignRecoveredNoteToBlocById = assignRecoveredNoteToBlocById;
  notesWin().finalizeRecoveredNote = finalizeRecoveredNote;
  notesWin().finalizeAllNonDuplicateRecoveredNotes = finalizeAllNonDuplicateRecoveredNotes;
  notesWin().findRecoveredNoteDuplicate = findRecoveredNoteDuplicate;
}
if (typeof globalThis !== 'undefined') {
  notesGlobal().openRecoveredNotesModal = openRecoveredNotesModal;
  notesGlobal().openRecoveredBlocPickerModal = openRecoveredBlocPickerModal;
  notesGlobal().previewRecoveredNoteReadOnly = previewRecoveredNoteReadOnly;
  notesGlobal().assignRecoveredNoteToBloc = assignRecoveredNoteToBloc;
  notesGlobal().assignRecoveredNoteToBlocById = assignRecoveredNoteToBlocById;
  notesGlobal().finalizeRecoveredNote = finalizeRecoveredNote;
  notesGlobal().finalizeAllNonDuplicateRecoveredNotes = finalizeAllNonDuplicateRecoveredNotes;
  notesGlobal().findRecoveredNoteDuplicate = findRecoveredNoteDuplicate;
}
// LEGACY — replaced by loadTodosManifest / saveTodosManifest
async function loadTodosOrder(): Promise<{ High: unknown[]; Medium: unknown[]; Low: unknown[]; Done: unknown[] }> { return { High: [], Medium: [], Low: [], Done: [] }; }
async function saveTodosOrder(): Promise<void> { /* LEGACY */ }
async function loadAllTodos(): Promise<void> { /* LEGACY */ }
async function moveTodoFile(_filename: string, _fromPriority: string, _toPriority: string, _skipConfirm = false, _insertIndex: number | null = null): Promise<void> { /* LEGACY */ }
async function renameTodoFile(_oldFilename: string, _priority: string, _newTitle: string): Promise<void> { /* LEGACY */ }

// Clear all done todos
async function clearDone(): Promise<void> {
  const deletedIds = todosManifest.filter(item => item.priority === 'Done').map(item => item.id);
  setTodos(todosManifest.filter(item => item.priority !== 'Done'));
  await saveTodosManifest({ deletedIds });
  if (typeof refreshTodoViews === 'function') refreshTodoViews();
  toast(t('common.clearedDoneTasks'));
}

async function loadTodosManifest(options: { nonDoneOnly?: boolean } = {}): Promise<void> {
  const nonDoneOnly = !!options.nonDoneOnly;
  const load = StorageAPI.startLoad?.();
  todosLoadState = 'loading';
  try {
    const allTodos = await _readTodosManifestFromDisk();
    if (StorageAPI.isLoadOutdated?.(load)) return;
    StorageAPI.allowListSaves?.('todos', load, allTodos);
    setTodos(nonDoneOnly
      ? allTodos.filter(todo => todo.priority !== 'Done')
      : allTodos);
    todosLoadState = nonDoneOnly ? 'partial' : 'ready';
  } catch (e) {
    if (StorageAPI.isLoadOutdated?.(load)) return;
    setTodos([]);
    todosLoadState = 'error';
  }
}

async function migrateToManifest(): Promise<void> {
  // Step 1: Stamp note IDs on all existing notes missing one
  for (const entry of manifest) {
    if (entry.id) continue;
    try {
      const html = await StorageAPI.readNoteContent(entry.path);
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const existingNoteIdMeta = doc.querySelector('meta[name="note-id"]');
      if (existingNoteIdMeta) {
        const existingId = existingNoteIdMeta.getAttribute('content') || '';
        changeNote(entry, { id: existingId });
        continue;
      }
      const noteId = 'note-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      const metaEl = doc.createElement('meta');
      metaEl.setAttribute('name', 'note-id');
      metaEl.setAttribute('content', noteId);
      doc.head.insertBefore(metaEl, doc.head.firstChild);
      await StorageAPI.writeNoteContent(entry.path, '<!DOCTYPE html>\n' + doc.documentElement.outerHTML);
      changeNote(entry, { id: noteId });
    } catch (e) { console.warn('Could not stamp note-id on', entry.path, e); }
  }
  await saveManifest({ force: true });

  // Step 2: Build todos/manifest.json from .md files
  const todosArr: NotesTodoRecord[] = [];
  for (const p of ['High', 'Medium', 'Low', 'Done']) {
    const files = await StorageAPI.listLegacyTodoMdFiles(p);
    for (const filename of files) {
      try {
        const content = await StorageAPI.readNoteContent(`todos/${p}/${filename}`);
        const lines = content.split('\n');
        const sourceLine = (lines.find(l => l.startsWith('Source:')) || '').replace(/^Source:\s*/, '').trim();
        const noteTodoIdLine = (lines.find(l => l.startsWith('NoteTodoID:')) || '').replace(/^NoteTodoID:\s*/, '').trim();
        const ownerLine = (lines.find(l => l.startsWith('Owner:')) || '').replace(/^Owner:\s*/, '').trim();
        const blankIdx = lines.findIndex(l => l.trim() === '');
        const context = (blankIdx >= 0 ? lines.slice(blankIdx + 1) : []).join('\n').trim();
        const title = filename.replace(/\.md$/, '').replace(/[-_]/g, ' ');
        const noteEntry = sourceLine ? manifest.find(n => n.path === sourceLine) : null;
        const todoId = noteTodoIdLine || ('todo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7));
        todosArr.push({
          id: todoId,
          title,
          priority: p,
          ownerId: (typeof resolveColleagueId === 'function') ? (resolveColleagueId(ownerLine || 'me', { allowCreate: false, allowMe: true }) || 'me') : (ownerLine || 'me'),
          owner: ownerLine,
          noteId: noteEntry ? (noteEntry.id || '') : '',
          noteTodoMarkerId: noteTodoIdLine || todoId,
          context,
          created: formatLocalDateValue(new Date()),
          modified: formatLocalDateValue(new Date()),
        });
      } catch (e) { console.warn('Migration: could not parse', filename, e); }
    }
  }
  setTodos(todosArr);
  await saveTodosManifest();

  // Step 3: Delete old .md files
  for (const p of ['High', 'Medium', 'Low', 'Done']) {
    const files = await StorageAPI.listLegacyTodoMdFiles(p);
    for (const f of files) {
      try { await StorageAPI.deleteLegacyTodoFile(p, f); } catch (e) { console.warn('Migration: could not delete', f, e); }
    }
  }
  try { await StorageAPI.deleteLegacyTodoOrderFile(); } catch (e) { /* might not exist */ }

  // Step 4: Strip data-todo-file from all note HTML spans
  for (const entry of manifest) {
    try {
      const html = await StorageAPI.readNoteContent(entry.path);
      if (!html.includes('data-todo-file')) continue;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll('[data-todo-file]').forEach(el => el.removeAttribute('data-todo-file'));
      await StorageAPI.writeNoteContent(entry.path, '<!DOCTYPE html>\n' + doc.documentElement.outerHTML);
      await withOpenNote({ path: entry.path }, () => {
        if (!currentNote) return;
        changeNote(currentNote, {
          originalHTML: '<!DOCTYPE html>\n' + doc.documentElement.outerHTML,
          mainHTML: doc.querySelector('main')?.innerHTML || currentNote.mainHTML,
        });
      });
    } catch (e) { console.warn('Migration: could not strip data-todo-file from', entry.path, e); }
  }

  toast(t('common.migratedTodos'));
}

async function handleTodoScheduling(todoId: string, todoTitle: string, scheduleOption: string): Promise<void> {
  if (scheduleOption === 'next-slot') {
    const defDur = 30;
    const slot = (typeof findNextAvailablePlannerSlot === 'function') ? findNextAvailablePlannerSlot(defDur) : null;
    if (slot) {
      const newEvent: NotesPlannerEvent = {
        id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        type: 'todo',
        title: todoTitle,
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        todoId: todoId,
        prepForEventId: '',
        noteId: '',
        linkedNoteIds: [],
        linkedTodoIds: []
      };
      addPlannerEvents(newEvent);
      if (typeof savePlanner === 'function') {
        await savePlanner();
      }
    }
  } else if (scheduleOption === 'open-modal') {
    setTimeout(() => {
      if (typeof openPlanEventModal === 'function') {
        openPlanEventModal({
          type: 'todo',
          title: todoTitle,
          todoId: todoId
        });
      }
    }, 100);
  }
}
if (typeof window !== 'undefined') {
  notesWin().handleTodoScheduling = handleTodoScheduling;
}

async function createNewTodo(): Promise<void> {
  const draft = newTodoDraftRepository;
  // The dialog shows these defaults while the draft has no value (see WorkspaceModals).
  const scheduleOption = draft.get('schedule') || 'next-slot';
  const priority = draft.get('priority') || 'Q2';
  const text = String(draft.get('text') || '').trim();
  const ownerIdFromPicker = (typeof readCollaboratorPicker === 'function')
    ? readCollaboratorPicker('nt-owner-picker')
    : '';
  const ownerId = String(ownerIdFromPicker || draft.get('owner') || '').trim() || 'me';
  const owner = (typeof getColleagueLabelById === 'function')
    ? getColleagueLabelById(ownerId, ownerId)
    : ownerId;
  const askedByIdFromPicker = (typeof readCollaboratorPicker === 'function')
    ? readCollaboratorPicker('nt-asked-by-picker')
    : '';
  const askedById = String(askedByIdFromPicker || draft.get('askedBy') || '').trim();
  const dueDate = draft.get('dueDate') || '';
  const context = String(draft.get('context') || '').trim();
  const titleFromInput = String(draft.get('title') || '').trim();
  const titleForCreation = titleFromInput || text;
  if (!titleForCreation) {
    toast(t('common.taskTextRequired'), true);
    getContainerElement('nt-text')?.focus();
    return;
  }

  // Creating new todo
  const date = formatLocalDateValue(new Date());
  const todoId = 'todo-' + Date.now();
  const todo: NotesTodoRecord = {
    id: todoId,
    title: titleForCreation.slice(0, 120),
    priority,
    ownerId,
    owner,
    askedById,
    dueDate,
    noteId: '',
    noteTodoMarkerId: todoId,
    context: context || text,
    created: date,
    modified: date,
  };
  try {
    addTodos(todo);
    const saveFn = (typeof window !== 'undefined' && notesWin().saveTodosManifest) || saveTodosManifest;
    await saveFn();
    if (typeof refreshTodoViews === 'function') refreshTodoViews();
    closeAppModal('modal-new-todo');
    (['title', 'text', 'context', 'dueDate', 'owner', 'askedBy'] as const).forEach(key => draft.set(key, ''));
    toast(t('common.todoAddedToPriority', { priority }));
    const schedFn = (typeof window !== 'undefined' && notesWin().handleTodoScheduling) || handleTodoScheduling;
    await schedFn(todoId, todo.title || '', scheduleOption);
  } catch (e: unknown) {
    const errMsg = e instanceof Error ? e.message : String(e ?? '');
    toast(t('common.createTodoFailed', { message: errMsg }), true);
  }
}
if (typeof window !== 'undefined') {
  notesWin().createNewTodo = createNewTodo;
}
function generateTodoId(): string {
  return 'ntodo-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}
if (typeof window !== 'undefined') {
  notesWin().generateTodoId = generateTodoId;
}

async function migrateFavicons(): Promise<void> {
  if (!rootHandle) return;
  // The icon is for files that are opened in a browser. In the cloud vault there are none, and
  // looking for it would download every note.
  if (StorageAPI.getStorageEngine?.() === 'firebase') return;

  // Check migration flags
  const folderName = rootHandle.name;
  if (settings.faviconMigrated || localStorage.getItem('secretaryFaviconMigrated_' + folderName) === '1') {
    return;
  }

  let updatedCount = 0;
  const load = StorageAPI.startLoad?.();
  const entries = manifest.slice();
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry || !entry.path) continue;

    // Runs while the app is in use, so it lets go of the page now and then
    if (i % 20 === 19) await new Promise(resolve => setTimeout(resolve, 0));
    if (StorageAPI.isWorkspaceLeft?.(load)) return;

    try {
      const html = await StorageAPI.readNoteContent(entry.path);
      if (!html) continue;

      // Check if favicon already present
      if (html.toLowerCase().includes('rel="icon"') || html.toLowerCase().includes("rel='icon'")) {
        continue;
      }

      // Calculate back path depth
      const pathParts = entry.path.split('/');
      const depth = pathParts.length - 1;
      const back = '../'.repeat(depth);

      // Parse and manipulate via DOMParser
      const doc = new DOMParser().parseFromString(html, 'text/html');
      let head = doc.querySelector('head');
      if (!head) {
        head = doc.createElement('head');
        doc.documentElement.insertBefore(head, doc.body || doc.documentElement.firstChild);
      }

      const link = doc.createElement('link');
      link.rel = 'icon';
      link.type = 'image/svg+xml';
      link.href = `${back}icon.svg`;
      head.appendChild(link);

      const nextHtml = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;

      await StorageAPI.writeNoteContent(entry.path, nextHtml);
      updatedCount++;
    } catch (err) {
      console.warn(`Favicon migration failed for note ${entry.path}:`, err);
    }
  }

  // Save flags so it runs only once
  settings.faviconMigrated = true;
  localStorage.setItem('secretaryFaviconMigrated_' + folderName, '1');

  if (rootHandle) {
    try {
      await StorageAPI.writeSettings(settings);
    } catch (e) {
      console.warn('Could not write secretary-settings.json', e);
    }
  }
  saveLocalSettings();

  // Nothing to tell the user: the notes look the same as before.
}

// ═══ Wikilinks & Knowledge Graph Index ═══

interface NoteLinkRefs {
  /** Changes when the note is saved, so that its links are read again */
  readonly version: string;
  readonly links: ReadonlyArray<{ id?: string; path?: string; title?: string }>;
}
/** The version of the note list that the index was made from */
let indexedNotesVersion = -1;
const noteLinkRefsCache = new Map<string, NoteLinkRefs>();
/** Paths of notes that are only in the cloud. Once they are opened, their text is in the cache. */
const notesNotOnDevice = new Set<string>();

/** Links to other notes: `<a data-note-id data-note-path>` of the editor and `[[Title]]` in plain text. */
function extractNoteLinkRefs(content: string): NoteLinkRefs['links'] {
  const decode = (value: string): string => value
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
  // Exclude code and pre blocks
  const clean = content.replace(/<pre\b[\s\S]*?<\/pre>/gi, '').replace(/<code\b[\s\S]*?<\/code>/gi, '');
  const links: Array<{ id?: string; path?: string; title?: string }> = [];
  for (const [tag] of clean.matchAll(/<a\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
    const attribute = (name: string): string => {
      const m = tag.match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, 'i'));
      return decode(m?.[1] ?? m?.[2] ?? '');
    };
    const id = attribute('data-note-id');
    const path = attribute('data-note-path');
    if (id || path) links.push({ id, path });
  }
  for (const [, title] of clean.matchAll(/\[\[([^\]]+)\]\]/g)) {
    links.push({ title: decode(title).toLowerCase() });
  }
  return links;
}

async function rebuildNoteGraphIndex(options: { fetchDisk?: boolean; onlyOnDevice?: boolean } = {}): Promise<NoteGraphIndexState | undefined> {
  if (typeof manifest === 'undefined' || !Array.isArray(manifest)) return;

  const notesVersion = notesRepository.getVersion();
  const forwardLinks = new Map<string, Set<string>>(); // path -> Set<path>
  const backlinks = new Map<string, Set<string>>();    // path -> Set<path>
  const titleToPathMap = new Map<string, string>();
  const idToPathMap = new Map<string, string>();

  manifest.forEach(note => {
    if (!note?.path) return;
    if (note.title) titleToPathMap.set(note.title.toLowerCase().trim(), note.path);
    if (note.id) idToPathMap.set(note.id, note.path);
  });

  const versionOf = (note: NotesRecord): string => `${note.modified || ''}|${note.updatedAt || ''}`;
  const addLinks = (note: NotesRecord, links: NoteLinkRefs['links']): void => {
    const outgoing = new Set<string>();
    for (const { id, path, title } of links) {
      // The id stays the same when a note moves
      const target = (id && idToPathMap.get(id)) || path || (title && titleToPathMap.get(title));
      if (target && target !== note.path) outgoing.add(target);
    }
    forwardLinks.set(note.path, outgoing);
  };
  const readLinks = (note: NotesRecord, content: string): void => {
    const links = extractNoteLinkRefs(content);
    const version = versionOf(note);
    if (content && version !== '|') noteLinkRefsCache.set(note.path, { version, links });
    addLinks(note, links);
  };

  const missingNotes: NotesRecord[] = [];
  let isComplete = true;
  let isDeviceComplete = true;
  for (const note of manifest) {
    if (!note || !note.path) continue;
    const path = note.path;
    const known = noteLinkRefsCache.get(path);
    if (known && known.version === versionOf(note)) {
      addLinks(note, known.links);
      continue;
    }
    // Not from htmlLRUCache or noteContentCache: their text is for the search and has no links any more
    let content = note.mainHTML || '';
    if (!content && typeof StorageAPI !== 'undefined' && StorageAPI.getNoteFromCache) {
      content = StorageAPI.getNoteFromCache(path) || '';
    }
    if (!content && typeof currentNote !== 'undefined' && currentNote && currentNote.path === path) {
      content = currentNote.mainHTML || currentNote.originalHTML || '';
    }

    if (content) readLinks(note, content);
    else if (options.fetchDisk && !(options.onlyOnDevice && notesNotOnDevice.has(path))) missingNotes.push(note);
    else {
      isComplete = false;
      if (!notesNotOnDevice.has(path)) isDeviceComplete = false;
      forwardLinks.set(path, new Set());
    }
  }

  if (missingNotes.length > 0) {
    const load = StorageAPI.startLoad?.();
    const unread = new Map(missingNotes.map((note) => [note.path, note]));
    await StorageAPI.readManyNotes([...unread.keys()], (path, content) => {
      const note = unread.get(path)!;
      unread.delete(path);
      if (!content && options.onlyOnDevice) {
        isComplete = false;
        notesNotOnDevice.add(path);
      } else notesNotOnDevice.delete(path);
      readLinks(note, content);
    }, { onlyOnDevice: options.onlyOnDevice });
    if (StorageAPI.isWorkspaceLeft?.(load)) return;
    // Not remembered, so that the next time reads them again
    for (const path of unread.keys()) forwardLinks.set(path, new Set());
  }

  forwardLinks.forEach((targets, sourcePath) => {
    targets.forEach(targetPath => {
      if (!backlinks.has(targetPath)) {
        backlinks.set(targetPath, new Set());
      }
      backlinks.get(targetPath)!.add(sourcePath);
    });
  });

  indexedNotesVersion = notesVersion;
  noteGraphIndex = {
    forwardLinks,
    backlinks,
    titleToPathMap,
    isHydrated: true,
    includesDiskScan: isComplete,
    includesDeviceScan: isDeviceComplete
  };

  if (typeof StateBus !== 'undefined') {
    StateBus.emit('notegraph:rebuilt', { noteGraphIndex });
  }
  return noteGraphIndex;
}
if (typeof window !== 'undefined') {
  notesWin().rebuildNoteGraphIndex = rebuildNoteGraphIndex;
}

let runningLinkScan: Promise<unknown> | null = null;
let isRunningOnDevice = false;

/** Reads the links of all notes, once at a time however many ask for it. */
async function scanNoteLinks({ onlyOnDevice = false } = {}): Promise<unknown> {
  if (runningLinkScan && isRunningOnDevice && !onlyOnDevice) await runningLinkScan;
  if (!runningLinkScan) {
    isRunningOnDevice = onlyOnDevice;
    runningLinkScan = rebuildNoteGraphIndex({ fetchDisk: true, onlyOnDevice }).finally(() => { runningLinkScan = null; });
  }
  return runningLinkScan;
}

/**
 * The notes that link to this one. As long as not every note has been read, these can be too few.
 * `onComplete` is called once the notes on this device have been read. `isWaiting` waits for all
 * notes, also those that must be downloaded from the cloud vault first.
 */
async function getBacklinksForNote(
  note: NotesRecord | null | undefined,
  { isWaiting = false, onComplete }: { isWaiting?: boolean; onComplete?: () => void } = {}
): Promise<NotesRecord[]> {
  if (!note || !note.path) return [];
  if (!noteGraphIndex.isHydrated || indexedNotesVersion !== notesRepository.getVersion()) await rebuildNoteGraphIndex();
  if (isWaiting) {
    if (!noteGraphIndex.includesDiskScan) await scanNoteLinks();
  } else if (onComplete && !noteGraphIndex.includesDiskScan && !noteGraphIndex.includesDeviceScan) {
    // Nobody asked for this, so it must not download the whole cloud vault
    scanNoteLinks({ onlyOnDevice: true }).then(onComplete, (e) => console.warn('Could not read the links of all notes', e));
  }
  const sourcePaths = noteGraphIndex.backlinks.get(note.path);
  if (!sourcePaths || sourcePaths.size === 0) return [];
  return manifest.filter(n => n && sourcePaths.has(n.path));
}
if (typeof window !== 'undefined') {
  notesWin().getBacklinksForNote = getBacklinksForNote;
}

async function getUnlinkedMentionsForNote(note: NotesRecord | null | undefined): Promise<Array<{ note: NotesRecord; snippet: string }>> {
  if (!note || !note.path || !note.title) return [];
  const title = (note.title || '').trim();
  if (title.length < 3) return [];

  const escapeReg = (str: string): string => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Safe cross-browser matching without lookbehind assertion
  const titlePattern = new RegExp(`(^|[^\\[\\w])(${escapeReg(title)})(?=[^\\]\\w]|$)`, 'gi');
  const unlinked: Array<{ note: NotesRecord; snippet: string }> = [];

  for (const otherNote of (manifest || [])) {
    if (!otherNote || otherNote.path === note.path) continue;
    let content = (htmlLRUCache.get(otherNote.path)?.text) || (noteContentCache[otherNote.path]?.text) || (otherNote.mainHTML || '');
    if (!content && typeof StorageAPI !== 'undefined' && StorageAPI.getNoteFromCache) {
      content = StorageAPI.getNoteFromCache(otherNote.path) || '';
    }
    if (!content) continue;

    // Strip existing wikilinks and code blocks before matching to avoid false positives
    const strippedContent = content
      .replace(/\[\[[^\]]+\]\]/g, ' ')
      .replace(/<pre[\s\S]*?<\/pre>/gi, ' ')
      .replace(/<code[\s\S]*?<\/code>/gi, ' ');

    const match = titlePattern.exec(strippedContent);
    titlePattern.lastIndex = 0;
    if (match) {
      const idx = match.index;
      const start = Math.max(0, idx - 40);
      const end = Math.min(strippedContent.length, idx + title.length + 40);
      const snippet = (start > 0 ? '…' : '') + strippedContent.substring(start, end).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() + (end < strippedContent.length ? '…' : '');
      unlinked.push({
        note: otherNote,
        snippet: snippet
      });
    }
  }

  return unlinked;
}
if (typeof window !== 'undefined') {
  notesWin().getUnlinkedMentionsForNote = getUnlinkedMentionsForNote;
}

// ═══ Note Templates Engine ═══
const NoteTemplateManager = {
  getTemplates(lang?: string) {
    const l = lang || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en'));
    return [
      {
        id: 'standard',
        name: t('templates.standardName', { lang: l }),
        description: t('templates.standardDesc', { lang: l }),
        icon: '📝',
        headers: [
          t('common.goal', { lang: l }),
          t('common.notes', { lang: l }),
          t('common.decisions', { lang: l }),
          t('common.actions', { lang: l })
        ]
      },
      {
        id: 'meeting_1on1',
        name: t('templates.meeting1on1Name', { lang: l }),
        description: t('templates.meeting1on1Desc', { lang: l }),
        icon: '👥',
        headers: [
          t('templates.1on1CheckIn', { lang: l }),
          t('templates.1on1Feedback', { lang: l }),
          t('common.actions', { lang: l })
        ]
      },
      {
        id: 'project_kickoff',
        name: t('templates.projectKickoffName', { lang: l }),
        description: t('templates.projectKickoffDesc', { lang: l }),
        icon: '🚀',
        headers: [
          t('common.goal', { lang: l }),
          t('templates.kickoffScope', { lang: l }),
          t('common.decisions', { lang: l }),
          t('common.actions', { lang: l })
        ]
      },
      {
        id: 'decision_rfc',
        name: t('templates.decisionRfcName', { lang: l }),
        description: t('templates.decisionRfcDesc', { lang: l }),
        icon: '⚖️',
        headers: [
          t('templates.rfcContext', { lang: l }),
          t('templates.rfcOptions', { lang: l }),
          t('common.decisions', { lang: l }),
          t('common.actions', { lang: l })
        ]
      },
      {
        id: 'postmortem',
        name: t('templates.postmortemName', { lang: l }),
        description: t('templates.postmortemDesc', { lang: l }),
        icon: '🛠️',
        headers: [
          t('templates.postmortemSummary', { lang: l }),
          t('templates.postmortemRootCause', { lang: l }),
          t('common.decisions', { lang: l }),
          t('common.actions', { lang: l })
        ]
      },
      {
        id: 'daily_standup',
        name: t('templates.dailyStandupName', { lang: l }),
        description: t('templates.dailyStandupDesc', { lang: l }),
        icon: '☀️',
        headers: [
          t('common.goal', { lang: l }),
          t('templates.standupBlockers', { lang: l }),
          t('common.actions', { lang: l })
        ]
      }
    ];
  },

  getTemplateHTML(templateId: string, lang?: string, options: string | { context?: string; description?: string } = {}): string {
    const l = lang || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en'));
    const context = (typeof options === 'string' ? options : (options?.context || options?.description || '')).trim();
    const goalTitle = t('common.goal', { lang: l }) || 'Goal';
    const goalSection = context ? `<h1>${escH(goalTitle)}</h1>\n<p>${escH(context)}</p>\n` : '';

    switch (templateId) {
      case 'meeting_1on1':
        return `${goalSection}<h1>${escH(t('templates.1on1CheckIn', { lang: l }))}</h1>
<p></p>
<h1>${escH(t('templates.1on1Feedback', { lang: l }))}</h1>
<p></p>
<h1>${escH(t('common.actions', { lang: l }))}</h1>
<ul>
  <li></li>
</ul>`;

      case 'project_kickoff':
        return `<h1>${escH(goalTitle)}</h1>
<p>${context ? escH(context) : ''}</p>
<h1>${escH(t('templates.kickoffScope', { lang: l }))}</h1>
<ul>
  <li></li>
</ul>
<h1>${escH(t('common.decisions', { lang: l }))}</h1>
<p></p>
<h1>${escH(t('common.actions', { lang: l }))}</h1>
<ul>
  <li></li>
</ul>`;

      case 'decision_rfc':
        return `${goalSection}<h1>${escH(t('templates.rfcContext', { lang: l }))}</h1>
<p></p>
<h1>${escH(t('templates.rfcOptions', { lang: l }))}</h1>
<ul>
  <li><strong>Option A:</strong> </li>
  <li><strong>Option B:</strong> </li>
</ul>
<h1>${escH(t('common.decisions', { lang: l }))}</h1>
<p>!decision:active ""</p>
<h1>${escH(t('common.actions', { lang: l }))}</h1>
<ul>
  <li></li>
</ul>`;

      case 'postmortem':
        return `${goalSection}<h1>${escH(t('templates.postmortemSummary', { lang: l }))}</h1>
<p></p>
<h1>${escH(t('templates.postmortemRootCause', { lang: l }))}</h1>
<p></p>
<h1>${escH(t('common.decisions', { lang: l }))}</h1>
<p></p>
<h1>${escH(t('common.actions', { lang: l }))}</h1>
<ul>
  <li></li>
</ul>`;

      case 'daily_standup':
        return `<h1>${escH(goalTitle)}</h1>
<p>${context ? escH(context) : ''}</p>
<h1>${escH(t('templates.standupBlockers', { lang: l }))}</h1>
<p></p>
<h1>${escH(t('common.actions', { lang: l }))}</h1>
<ul>
  <li></li>
</ul>`;

      default:
        return typeof getDefaultNoteTemplateHTML === 'function'
          ? getDefaultNoteTemplateHTML(l, options)
          : `<h1>${escH(goalTitle)}</h1><p>${context ? escH(context) : ''}</p><h1>${escH(t('common.notes', { lang: l }))}</h1><p></p><h1>${escH(t('common.decisions', { lang: l }))}</h1><p></p><h1>${escH(t('common.actions', { lang: l }))}</h1><p></p>`;
    }
  }
};
if (typeof window !== 'undefined') {
  notesWin().NoteTemplateManager = NoteTemplateManager;
}

// ═══ Note Share & Export Formatter ═══
const NoteShareFormatter = {
  formatForSlack(title: string | null | undefined, html: string | null | undefined): string {
    return `*${title || 'Note'}*\n\n${chatText(String(html || ''))}`;
  },

  formatForEmail(title: string | null | undefined, html: string | null | undefined): string {
    const cleanTitle = typeof escH === 'function' ? escH(title || 'Note') : (title || 'Note');
    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${cleanTitle}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #1e293b; max-width: 680px; margin: 0 auto; padding: 20px;">
  <h1 style="color: #0f172a; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 20px;">${cleanTitle}</h1>
  <div style="font-size: 15px;">
    ${mailHtml(html || '')}
  </div>
</body>
</html>`;
  },

  formatForMarkdown(title: string | null | undefined, html: string | null | undefined): string {
    let md = `# ${title || 'Note'}\n\n`;
    if (typeof turndownService !== 'undefined' && typeof turndownService.turndown === 'function') {
      md += turndownService.turndown(html || '');
    } else {
      let clean = String(html || '')
        .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
        .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
        .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
        .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
        .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '$1\n\n')
        .replace(/<strong>([\s\S]*?)<\/strong>/gi, '**$1**')
        .replace(/<em>([\s\S]*?)<\/em>/gi, '*$1*');

      let prevClean: string;
      do {
        prevClean = clean;
        clean = clean.replace(/<[^>]+>/g, '');
      } while (clean !== prevClean);

      const mdEntityMap: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' };
      md += clean.replace(/&(?:amp|lt|gt|quot|#39);/g, m => mdEntityMap[m] || m).trim();
    }
    return md;
  }
};
if (typeof window !== 'undefined') {
  notesWin().NoteShareFormatter = NoteShareFormatter;
}

/**
 * Secretary - Standalone Note File Export Engine
 * Generates standalone markdown files and manages PDF printing.
 */
const NoteFileExportEngine = {
  getSanitizedFilename(title: string | null | undefined): string {
    const raw = String(title || '').trim().toLowerCase();
    const clean = raw.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '');
    return (clean || 'note') + '.md';
  },

  generateMarkdownContent(note: Partial<NotesRecord> | null | undefined): string {
    if (!note) return '';
    const title = note.title || 'Note';
    const html = note.mainHTML || note.body_html || note.content || '';
    return NoteShareFormatter.formatForMarkdown(title, html);
  },

  downloadMarkdown(note: Partial<NotesRecord> | null | undefined): void {
    if (!note) return;
    const md = this.generateMarkdownContent(note);
    const filename = this.getSanitizedFilename(note.title);

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    if (typeof toast === 'function') {
      toast(t('share.downloadMdSuccess') || 'Markdown file downloaded!');
    }
  },

  printToPdf(): void {
    void printWithAllImages();
  }
};
if (typeof window !== 'undefined') {
  notesWin().NoteFileExportEngine = NoteFileExportEngine;
}

export function installNotesModule(): void {
  const g = (typeof window !== 'undefined' ? window : globalThis) as unknown as Record<string, unknown>;
  const defaults: Record<string, unknown> = {
    manifest: [],
    todosManifest: [],
    metadataBuffer: [],
    metadataById: new Map(),
    metadataByPath: new Map(),
    metadataShardIndexCache: null,
    _saveManifestTimer: null,
    _saveManifestResolveQueue: [],
    _manifestSaveInFlight: false,
    _manifestSavePending: false,
    _manifestSavePendingWaiters: [],
  };
  for (const [k, v] of Object.entries(defaults)) {
    if (typeof g[k] === 'undefined') g[k] = v;
    if (typeof globalThis !== 'undefined' && typeof (globalThis as unknown as Record<string, unknown>)[k] === 'undefined') {
      (globalThis as unknown as Record<string, unknown>)[k] = g[k];
    }
  }
  bindLiveGlobals([
    ['_saveTodosQueue', () => _saveTodosQueue, (v) => { _saveTodosQueue = v as Promise<void>; }],
  ]);
  const exportsObj: Record<string, unknown> = {
    htmlToPlainText,
    mergeTodoEntries,
    normalizeTodoEntry,
    _workstreamNamesIn,
    isTodoInWorkstream,
    renameTodoWorkstream,
    removeTodoFromWorkstream,
    TaskGraphEngine,
    normalizeTodoManifestEntries,
    ensureTodosManifestFullyLoaded,
    saveTodosManifest,
    manifestEntryScore,
    mergeManifestEntries,
    normalizeManifestEntries,
    changeTodoPriority,
    changeTodoStatus,
    METADATA_BUFFER_PATH,
    METADATA_BUFFER_SCHEMA,
    METADATA_SHARDS_DIR,
    METADATA_SHARDS_INDEX_PATH,
    METADATA_SHARD_SWITCH_THRESHOLD,
    METADATA_SHARD_SIZE,
    normalizeMetadataDecisionText,
    isMeaningfulMetadataDecisionText,
    normalizeMetadataDecisions,
    extractDecisionsFromHTML,
    normalizeMetadataEntry,
    manifestEntryToMetadata,
    hasMetadataDecisionCoverage,
    getAllMetadataDecisionEntries,
    getMetadataDecisionEntriesForMajor,
    getMetadataDecisionEntriesForNote,
    searchMetadataDecisionEntries,
    isNoteDecisionMetadataReady,
    syncMetadataIndexes,
    rebuildMetadataDecisionIndexes,
    metadataShardFileName,
    metadataShardSignature,
    mergeManifestWithExistingMetadata,
    loadMetadataShards,
    loadMetadataBuffer,
    cleanupMetadataShards,
    saveMetadataShards,
    saveMetadataBuffer,
    getMetaPage,
    getMetaById,
    getMetaByPath,
    getNoteHtmlOnDemand,
    upsertMeta,
    hydrateMetadataFromManifestIncremental,
    loadManifest,
    saveManifest,
    getNoteById,
    getNoteByPath,
    upsertManifest,
    normalizeLabelList,
    encodeTagListToStorage,
    decodeTagListFromStorage,
    buildEditableNoteData,
    injectNoteIdMeta,
    ensureNoteStoragePaths,
    updateNoteAtPath,
    getNotesByLabel,
    getSplitBuckets,
    syncLabelRenameAcrossEntities,
    syncLabelRemovalAcrossEntities,
    syncLabelPromotionAcrossEntities,
    syncLabelSplitAcrossEntities,
    renameLabelAcrossNotes,
    mergeLabelAcrossNotes,
    promoteLabelAcrossNotes,
    splitLabelAcrossNotes,
    removeLabelAcrossNotes,
    parseNoteHTML,
    readNoteText,
    normalizePreviewText,
    truncatePreviewText,
    isSentenceLikeHighlight,
    extractNotePreviewData,
    buildNoteHighlightSectionHTML,
    buildNoteCardTooltip,
    applyNoteEdits,
    buildNewNoteHTML,
    rebuildIndexHTML,
    rebuildTodosBoardHTML,
    RECOVERED_DUPLICATE_WINDOW_MS,
    findRecoveredNoteDuplicate,
    rebuildAll,
    previewRecoveredNoteReadOnly,
    finalizeRecoveredNote,
    addRestoredNote,
    finalizeAllNonDuplicateRecoveredNotes,
    openRecoveredBlocPickerModal,
    assignRecoveredNoteToBlocById,
    assignRecoveredNoteToBloc,
    openRecoveredNotesModal,
    loadTodosOrder,
    saveTodosOrder,
    loadAllTodos,
    moveTodoFile,
    renameTodoFile,
    clearDone,
    loadTodosManifest,
    migrateToManifest,
    createNewTodo,
    generateTodoId,
    migrateFavicons,
    rebuildNoteGraphIndex,
    getBacklinksForNote,
    getUnlinkedMentionsForNote,
    NoteTemplateManager,
    NoteShareFormatter,
    NoteFileExportEngine,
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



