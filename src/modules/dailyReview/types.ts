import type { DailyReviewIntegratedTab, DailyReviewStep5Tab } from '../../store/dailyReviewStore';
import type { DailyReviewSuggestionActionState } from '../../types/secretary';
import type { DailyReview } from './controller';

export interface DailyReviewNoteItem {
  readonly id?: string;
  readonly path: string;
  readonly title?: string;
  readonly date?: string;
  readonly group?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly extra_tags?: readonly string[];
  readonly workstream?: string;
  readonly summary?: string;
  readonly preview?: string;
  readonly mainHTML?: string;
  readonly content?: string;
  readonly reviewed?: boolean;
  readonly updatedAt?: string;
  readonly modified?: string;
  readonly originalHTML?: string;
  readonly [key: string]: unknown;
}

export interface DailyReviewPlannerEvent {
  readonly id: string;
  readonly title?: string;
  readonly date?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly duration?: number | string;
  readonly type?: string;
  readonly description?: string;
  readonly context?: string;
  readonly collaborators?: readonly string[];
  readonly todoId?: string;
  readonly noteId?: string;
  readonly linkedNoteIds?: readonly string[];
  readonly prepForEventId?: string;
  readonly recurrenceId?: string;
  readonly group_tags?: readonly string[];
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly [key: string]: unknown;
}

export interface DailyReviewTodoItem {
  readonly id: string;
  readonly title: string;
  readonly priority?: string;
  readonly eisenhowerQuadrant?: string;
  readonly eisenhowerX?: number;
  readonly eisenhowerY?: number;
  readonly ownerId?: string;
  readonly owner?: string;
  readonly askedById?: string;
  readonly askedBy?: string;
  readonly dueDate?: string;
  readonly noteId?: string;
  readonly noteTodoMarkerId?: string;
  readonly depends_on?: readonly string[];
  readonly context?: string;
  readonly created?: string;
  readonly modified?: string;
  readonly [key: string]: unknown;
}

export interface DailyReviewStashEntry {
  id: string;
  text?: string;
  [key: string]: unknown;
}

export interface DailyReviewParsedNote {
  title?: string;
  date?: string;
  group_tags?: string[];
  major_topic_tags?: string[];
  topic_tags?: string[];
  extra_tags?: string[];
  summary?: string;
  summaryHTML?: string;
  previewText?: string;
  mainHTML?: string;
  [key: string]: unknown;
}

export interface DailyReviewWorkstreamUpdateStatus {
  workstream: string;
  updates?: string;
  summary?: string;
  name?: string;
  is_untagged_source?: boolean;
  status: 'syncing' | 'synced' | 'failed' | 'cancelled' | string;
}

export interface DailyReviewSuggestedWorkstreamItem {
  topic_name?: string;
  topicName?: string;
  workstream?: string;
  title?: string;
  scope?: string;
  reason?: string;
  tags?: { group?: string; major?: string; topic?: string; [key: string]: unknown };
  created?: boolean;
  createdName?: string;
}

export interface DailyReviewSuggestionEntry {
  title: string;
  duration: number;
  priority: string;
  isUpdate?: boolean;
  targetTodoId?: string | null;
  todoId?: string;
  eventId?: string;
  dependsOn?: string | null;
  reason?: string;
  eisenhowerX?: number;
  eisenhowerY?: number;
  urgencyPct?: number;
  importancePct?: number;
  quadrant?: string;
  eisenhowerQuadrant?: string;
  askedBy?: string;
  owner?: string;
  assignee?: string;
  reporter?: string;
  dueDate?: string;
  noteId?: string;
  context?: string;
  workstream?: string;
  _actionState?: DailyReviewSuggestionActionState;
}

export interface DailyReviewProposalActions {
  decisions?: Array<{ text?: string }>;
  todos?: Array<{ title?: string }>;
  [key: string]: unknown;
}

export interface DailyReviewNoteProposal {
  status: 'queued' | 'processing' | 'ready' | 'error';
  note: DailyReviewNoteItem;
  originalHtml?: string;
  originalHtmlSnapshot?: string;
  proposalA?: string;
  proposalB?: string;
  proposalC?: string;
  proposalActionsA?: DailyReviewProposalActions | null;
  proposalActionsB?: DailyReviewProposalActions | null;
  proposalActionsC?: DailyReviewProposalActions | null;
  meetingSummary?: string;
  meetingSummaryA?: string;
  meetingSummaryB?: string;
  meetingSummaryC?: string;
  scratchpad?: string;
  scratchpadLog?: Array<{ step?: number | string; title?: string; content?: unknown }>;
  topicMemories?: unknown;
  proposedWorkstreams?: unknown[];
  proposedGroup?: unknown;
  proposedTopic?: unknown;
  tagChangeReason?: string;
  acceptedTagChanges?: boolean;
  questions?: Array<{ question?: string; context?: string }>;
  activeTab?: DailyReviewIntegratedTab;
}

export interface DailyReviewSettingsShape {
  username?: string;
  ai?: {
    language?: string;
    suggestWorkstreams?: boolean;
    [key: string]: unknown;
  };
  ui?: {
    workStartTime?: string;
    workEndTime?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface DailyReviewWindowShape {
  _plannerInitialScrollDone?: boolean;
  updateRetroFlashAndHoverState?: () => void;
  AppBridge?: {
    noteWindow?: {
      open: (noteId?: string | null, notePath?: string | null) => void;
      isNoteOpen: (noteId?: string | null, notePath?: string | null) => boolean;
      onOpenNotesChanged?: (cb: () => void) => void;
    };
  };
  WorkstreamMemoryEngine?: {
    synthesizeWorkstreamMemoryWithAI?: (wsName: string, opts: Record<string, unknown>) => Promise<unknown>;
  };
  DailyReviewTimeTracker?: {
    recordSession?: (dateStr: string, durationMinutes: number, notesCount: number) => void;
  };
  createNewTodo?: (...args: unknown[]) => unknown;
  createNewNote?: (...args: unknown[]) => unknown;
  settings?: DailyReviewSettingsShape;
  startDailyReview?: (reviewDateValue?: string | Date | null, targetStep?: number) => Promise<void>;
  startDailyReviewForSelectedDate?: () => Promise<void>;
  confirmQuitDailyReview?: () => Promise<void>;
  navigateDailyReviewStep?: (dir: number) => Promise<void>;
  commitDailyReviewFinal?: () => Promise<void>;
  switchStep5Tab?: (tabName: DailyReviewStep5Tab) => void;
  refreshStep5SummariesList?: () => Promise<void>;
  openStandaloneNoteReader?: (path: string) => Promise<void>;
  DailyReviewController?: DailyReview;
  toggleSuggestWorkstreams?: (enabled: boolean) => void;
  finalStep?: (options?: Record<string, unknown>) => Promise<void>;
  finalstep?: (options?: Record<string, unknown>) => Promise<void>;
  finalizeStep?: (options?: Record<string, unknown>) => Promise<void>;
  finalizeSummary?: (options?: Record<string, unknown>) => Promise<void>;
}

export interface StorageAPIShape {
  readNoteContent: (path: string) => Promise<string>;
  writeNoteContent: (path: string, html: string) => Promise<void>;
  getNoteFromCache?: (key: string) => string | null | undefined;
  saveSnapshot?: (path: string, html: string, reason: string) => Promise<void>;
}

export interface StashServiceShape {
  list: () => Promise<DailyReviewStashEntry[]>;
  delete: (id: string) => Promise<void>;
}

export interface LLMServiceShape {
  isEnabled: () => boolean;
  chat: (
    messages: Array<{ role: string; content: string }>,
    opts?: { temperature?: number; reasoningEffort?: string; signal?: AbortSignal },
  ) => Promise<{ parsed?: Record<string, unknown> | null; reply?: string }>;
  extractJsonPayloadFromText: (text: string) => { parsed?: Record<string, unknown> | null };
  renderThinkingAccordionHTML?: (text: string, opts?: { isOpen?: boolean; title?: string }) => string;
  runRefactorAgentLoop: (
    note: DailyReviewNoteItem,
    content: string,
    opts: Record<string, unknown>,
  ) => Promise<{
    proposalA: string;
    proposalB: string;
    proposedDecisionsA?: unknown;
    proposedTodosA?: unknown;
    proposedColleaguesA?: unknown;
    proposedNotesA?: unknown;
    proposedDecisionsB?: unknown;
    proposedTodosB?: unknown;
    proposedColleaguesB?: unknown;
    proposedNotesB?: unknown;
    meetingSummary?: string;
    meetingSummaryA?: string;
    meetingSummaryB?: string;
    scratchpad?: string;
    scratchpadLog?: Array<{ step?: number | string; title?: string; content?: unknown }>;
    topicMemories?: unknown;
    proposedWorkstreams?: unknown[];
    proposedGroup?: unknown;
    proposedTopic?: unknown;
    tagChangeReason?: string;
    questions?: Array<{ question?: string; context?: string }>;
  }>;
  refineAmendedProposal: (
    note: DailyReviewNoteItem,
    originalHtml: string | undefined,
    baseHtml: string,
    feedback: string,
  ) => Promise<{
    proposalC: string;
    meetingSummary?: string;
    proposedDecisions?: unknown;
    proposedTodos?: unknown;
    proposedColleagues?: unknown;
    proposedNotes?: unknown;
  }>;
}

export interface RefactorModalControllerShape {
  renderTagsBanner?: (container: HTMLElement, opts: Record<string, unknown>) => void;
  commitWorkstreamAndTagChanges?: (note: DailyReviewNoteItem | null | undefined, proposal: DailyReviewNoteProposal) => Promise<void>;
}

export interface WorkstreamMemoryEngineShape {
  getTopicMemoriesCatalog?: (opts?: { includeArchived?: boolean; force?: boolean }) => Promise<Array<{ topicName?: string; key?: string }>>;
  getMajorTopicMemory?: (wsName: string, opts?: { skipAutoArchive?: boolean }) => Promise<{ oneSentenceSummary?: string; summary?: string } | null>;
  synthesizeWorkstreamMemoryWithAI?: (wsName: string, opts: Record<string, unknown>) => Promise<unknown>;
}

export interface EisenhowerUtilsShape {
  getQuadrantFromCoords?: (x: number, y: number) => string;
  getDefaultCoordsForQuadrant?: (quadrant: string, seed?: string) => { x: number; y: number };
  getPriorityForQuadrant?: (quadrant: string) => string;
}

export interface TaskGraphEngineShape {
  validateNoCircularDependency?: (todoId: string, prereqId: string) => { valid?: boolean };
}

export interface AIChatControllerShape {
  generateNoteSummaries?: (
    notes: DailyReviewNoteItem[],
    onProgress: (note: DailyReviewNoteItem, completed: number, total: number) => void,
    signal?: AbortSignal,
  ) => Promise<void>;
}
