// The dialog that creates or changes an event.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { addPlannerEvents, changePlannerEvent, setPlannerEvents } from '../../store/domain/plannerDataStore';
import type { EventDraft } from '../../store/domain/plannerDataStore';
import { overlaysRepository } from '../../store/ui/overlaysRepository';
import type {
  PlannerEventCallOption, PlannerEventFormValues, PlannerEventNoteOption, PlannerEventPrepSessionItem,
  PlannerEventTodoOption, PlannerRecurrenceDraft,
} from '../../types/secretary';
import { getPlannerDaysToDisplay } from './days';
import { deleteLinkedPrepSession } from './deletion';
import { removePlannerCreatePreview, syncPlannerModalCreationPreview } from './dragCreate';
import { renderPlannerInspector } from './inspector';
import {
  getIntrinsicAssociatedNotesForPlannerEvent, getPlannerEventLinkedNoteIds, getPlannerEventLinkedTodoIds,
  normalizePlannerLinkedNoteIds, normalizePlannerLinkedTodoIds, syncPlannerEventTagsToLinkedNote,
} from './links';
import { generateEventNoteMarkdown } from './noteContent';
import { promptCancelOverlappingBlocs } from './outOfOffice';
import { schedulePrepBeforeCall } from './prep';
import { showPlannerBlocCreationProgress } from './progress';
import { findPlannerSeriesRuleEvent, precreateRecurringEventsForWeek, shouldEventOccurOnDate } from './recurrence';
import { renderPlanner } from './render';
import { openPlannerSeriesModal } from './seriesModal';
import { _plannerDialogsBridge, plGlobal, plWin } from './shared';
import { _calcDurationMins, _findSmartPrepSlot, findNextAvailablePlannerSlot, minutesToTime } from './slots';
import type {
  PlannerEventItem, PlannerNoteItem, PlannerProposalItem, PlannerRecurrenceRule, PlannerTodoItem,
} from './types';
import {
  _detectPlannerEventWorkstreamChips, assignPlannerEventToWorkstream, removeWorkstreamFromPlannerEvent,
} from './workstreams';

declare const plannerEvents: PlannerEventItem[];
declare let showPlannerProposals: boolean;
declare let manifest: PlannerNoteItem[];
declare let todosManifest: PlannerTodoItem[];
declare const workEndTime: string;
declare const defaultPlannerDuration: number;
declare const StorageAPI: {
  getStorageEngine?: () => string;
  hasPlanner?: () => Promise<boolean>;
  readPlanner?: () => Promise<{ events?: PlannerEventItem[] } | null>;
  hasPlannerProposals?: () => Promise<boolean>;
  readPlannerProposals?: () => Promise<{ proposals?: unknown[]; events?: unknown[] } | unknown[]>;
  writeNoteContent: (path: string, content: string) => Promise<void>;
  deleteNoteContent?: (path: string) => Promise<void>;
  _persistNoteTier1?: (...args: unknown[]) => Promise<void>;
  _isProcessingSyncQueue?: boolean;
  _syncQueue?: Set<string>;
  _noteCache?: Map<string, string>;
  [key: string]: unknown;
};
declare const NoteTemplateManager: {
  getTemplates?: (lang?: string) => Array<{ id: string; name: string; icon?: string }>;
  getTemplateHTML?: (id: string, lang?: string, opts?: Record<string, unknown>) => string;
  [key: string]: unknown;
};
declare const AIChatController: {
  activeSuggestionRoute?: { proposalId?: string; eventId?: string; msgIdx?: number; actIdx?: number; [key: string]: unknown } | null;
  messages?: Array<{ parsed?: { suggested_actions?: Array<{ accepted?: boolean; createdId?: string }> }; [key: string]: unknown }>;
  renderMessages?: () => void;
  saveCurrentConversation?: () => Promise<void>;
  [key: string]: unknown;
};
declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;
declare function showUnsavedChangesDialog(...args: unknown[]): Promise<string>;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function getWorkingLanguage(): string;
declare function getNoteLanguage(sampleText?: string): string;
declare function stripHtmlTags(html: string): string;
declare function mdToPreviewHTML(md: string): string;
declare function generateNoteId(): string;
declare function getCanonicalNotePath(noteId: string): string;
declare function buildNewNoteHTML(opts: Record<string, unknown>): string;
declare function upsertManifest(entry: PlannerNoteItem): void;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function openNoteOverlay(path: string, ...args: unknown[]): Promise<void> | void;
declare function openTodoOverlay(todoId: string, opts?: Record<string, unknown>): Promise<void> | void;
declare function isUserTask(todo: PlannerTodoItem): boolean;
declare function isTodoWip(todo: PlannerTodoItem): boolean;
declare function getTodoQuadrant(todo: PlannerTodoItem): string;
declare function getCleanTaskTitle(todo: PlannerTodoItem): string;
declare function cleanTaskTitleText(title: string): string;
declare function renderFilterChips(): void;
declare function getKnownWorkstreamsList(notes?: PlannerNoteItem[]): string[];
declare function detectWorkstreamDetailsForNote(note: PlannerNoteItem | Record<string, unknown>, liveTags?: Record<string, unknown> | null): Array<{ name: string; isSelectionGroupMatch?: boolean; matchedRule?: Record<string, unknown> }>;
declare function populateTagEditor(id: string, tags: string[], type: string, onChange?: () => void): void;
declare function readTagEditor(id: string): string[];
declare function populateCollaboratorMultiPicker(containerId: string, ids?: unknown[], opts?: { onChange?: (ids: string[]) => void; [key: string]: unknown }): void;
declare function readCollaboratorMultiPicker(containerId: string): string[];
declare function resolveColleagueId(nameOrId: string, opts?: Record<string, unknown>): string;
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function normalizePlannerCollaboratorIds(idsOrNames: readonly unknown[], optsOrNames?: Record<string, unknown> | string[]): string[];
declare function getPlannerCollaboratorLabelsByIds(ids: unknown[], names?: string[]): string[];
declare function pruneUnusedAutoCreatedColleagues(): boolean;
declare function rememberDialogFormState(container: HTMLElement | null | undefined): void;
declare function clearDialogFormState(container: HTMLElement | null | undefined): void;
declare function savePlanner(): Promise<void>;
declare function getPlannerProposals(): PlannerProposalItem[];
declare function setPlannerProposals(list: PlannerProposalItem[]): void;
declare function persistPlannerProposals(changes?: PlannerProposalItem[]): Promise<void>;
declare function markPlannerProposalAccepted(proposalId: string): Promise<void>;
declare function discardPlannerDraft(draft: PlannerProposalItem): Promise<void>;
declare function inferPlannerEventType(title?: string, description?: string): string;
declare function syncTagsBetweenBlocAndNote(evt: PlannerEventItem, note: PlannerNoteItem): Promise<void>;
declare function rebuildIndexHTML(): Promise<void>;
declare function deletePlannerEventWithDissolve(eventId: string): void;
declare function recordPlannerSeriesMoveException(evt: PlannerEventItem | null | undefined, prevDate: string, newDate: string): void;

export let _activeCreationModalValues: Partial<PlannerEventFormValues> | null = null;

export function openPlanEventModalById(eventId: string) {
  const evObj = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
    ? (plannerEvents.find(e => e.id === eventId) || {})
    : {};
  openPlanEventModal(evObj);
}
plWin().openPlanEventModalById = openPlanEventModalById;

export function closePlannerDynamicModal() {
  if (typeof window !== 'undefined' && _plannerDialogsBridge?.closeEventModal) {
    _plannerDialogsBridge.closeEventModal();
  }
}
if (typeof window !== 'undefined') plWin().closePlannerDynamicModal = closePlannerDynamicModal;

export function getHeaderPrefixAndSuffix(type: string, _lang?: string, isEdit = false): { prefix: string; suffix: string } {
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

export function getHeaderOptionsHtml(_lang: string | undefined, currentType: string): string {
  const isSelected = (t_val: string): string => t_val === currentType ? 'selected' : '';
  const types = currentType === 'personal'
    ? ['call', 'sync', 'prep', 'todo', 'work', 'ooo', 'custom', 'personal']
    : ['call', 'sync', 'prep', 'todo', 'work', 'ooo', 'custom'];
  return types.map(type => {
    const label = t('planner.' + type) || type;
    // Nur das reine Label zurückgeben, da die Erklärung im separaten Info-Kasten steht
    return `<option value="${type}" ${isSelected(type)}>${escH(label)}</option>`;
  }).join('\n        ');
}

export function sanitizePlannerInputText(val: unknown): string {
  if (val === null || val === undefined) return '';
  const text = (typeof stripHtmlTags === 'function') ? stripHtmlTags(String(val)) : String(val);
  return String(text).replace(/[&<>"']/g, '').trim();
}

export function openPlanEventModal(prefill: Partial<PlannerEventItem> = {}): void {
  plGlobal()._customRecurrenceDates = [];
  const isDraft = Boolean(prefill._isDraft || prefill._proposalSource === 'Draft' || (prefill._proposalId && getPlannerProposals().some(p => p.id === prefill._proposalId && (p.isDraft || p.source === 'Draft'))));
  const winPlannerEvents = typeof window !== 'undefined' && Array.isArray(plWin().plannerEvents) ? plWin().plannerEvents : undefined;
  const currentPlannerEvents: PlannerEventItem[] = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents))
    ? plannerEvents
    : (winPlannerEvents || []);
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
      ? inferPlannerEventType(prefill.title || '', prefill.context || prefill.description || '')
      : 'call';
  }

  const event: EventDraft<PlannerEventItem> = isEdit
    ? {
        ...prefill,
        id: String(prefill.id || ''),
        date: String(prefill.date || formatLocalDateValue(new Date())),
        type: validTypes.has(String(prefill.type || '').trim().toLowerCase()) ? prefill.type : initialType
      }
    : {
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
    ? getIntrinsicAssociatedNotesForPlannerEvent(event, 12).map(n => n.id || '').filter(Boolean)
    : [];
  const initialLinkedNoteIds = Array.from(new Set([
    ...(Array.isArray(event.linkedNoteIds) ? event.linkedNoteIds : []),
    ...inferredLinkedIds
  ].map(v => String(v || '').trim()).filter(Boolean))).filter(id => id !== event.noteId);
  const initialLinkedTodoIds = Array.from(new Set(
    getPlannerEventLinkedTodoIds(event, { includePrimary: false }).map(v => String(v || '').trim()).filter(Boolean)
  ));
  const pendingPrimaryNoteTransferByNoteId = new Map<string, string>();

  let parentEvent: PlannerEventItem | null | undefined = null;
  if (!event.recurrenceId && event.recurrenceRule) {
    event.recurrenceId = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const existing = (plannerEvents || []).find(e => e && e.id === event.id);
    if (existing) changePlannerEvent(existing, { recurrenceId: event.recurrenceId });
  }
  if (!event.recurrenceId && isEdit) {
    const candidateParent = (plannerEvents || []).find(p => p && p.id !== event.id && p.recurrenceRule && p.type === event.type && p.title === event.title && typeof shouldEventOccurOnDate === 'function' && shouldEventOccurOnDate(p, event.date));
    if (candidateParent) {
      if (!candidateParent.recurrenceId) {
        changePlannerEvent(candidateParent, { recurrenceId: 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) });
      }
      event.recurrenceId = candidateParent.recurrenceId;
      parentEvent = candidateParent;
      const existing = (plannerEvents || []).find(e => e && e.id === event.id);
      if (existing) changePlannerEvent(existing, { recurrenceId: event.recurrenceId });
    }
  }
  if (event.recurrenceId && !parentEvent) {
    parentEvent = event.recurrenceRule ? event : findPlannerSeriesRuleEvent(event.recurrenceId, event.date);
  }
  const recRule = parentEvent ? parentEvent.recurrenceRule : (event.recurrenceRule || null);
  const evDate = parseLocalDateValue(event.date) || new Date();
  const ruleStart = (recRule && parseLocalDateValue(recRule.startDate || parentEvent?.date || '')) || evDate;
  const defaultUntil = new Date(evDate);
  defaultUntil.setMonth(defaultUntil.getMonth() + 6);
  const defaultUntilStr = formatLocalDateValue(defaultUntil);

  // People that a proposal names, but who are not colleagues yet. They are only added once the form is saved.
  const newPeople = (isEdit || typeof resolveColleagueId !== 'function' || !Array.isArray(event.collaborators))
    ? []
    : event.collaborators.map(name => String(name || '').trim()).filter(name => name && !resolveColleagueId(name));

  if (event.noteId) {
    const note = manifest.find(n => n.id === event.noteId);
    if (note) {
      if (note.topic_tags && note.topic_tags.length > 0 && (!event.collaborators || event.collaborators.length === 0)) {
        event.collaborators = [...note.topic_tags];
      }
      if ((!Array.isArray(event.collaboratorIds) || event.collaboratorIds.length === 0) && Array.isArray(event.collaborators)) {
        event.collaboratorIds = (typeof normalizePlannerCollaboratorIds === 'function')
          ? normalizePlannerCollaboratorIds(event.collaborators, { allowCreate: false })
          : [...event.collaborators];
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

  const initialCollabIds: string[] = Array.from(new Set([
    ...(Array.isArray(event.collaboratorIds) ? event.collaboratorIds.map(id => String(id || '').trim()) : []),
    ...(Array.isArray(event.collaborators)
      ? event.collaborators.map(name => (typeof resolveColleagueId === 'function')
        ? resolveColleagueId(name, { allowCreate: false, allowMe: false })
        : String(name || '').trim())
      : []),
    ...newPeople
  ].filter(Boolean)));

  const currentEventId = String(event.id || '').trim();
  const linkedNoteMap = new Map<string, PlannerEventItem>();
  (plannerEvents || []).forEach(pe => {
    if (pe && String(pe.id || '').trim() !== currentEventId && pe.noteId) {
      linkedNoteMap.set(String(pe.noteId).trim(), pe);
    }
  });

  const noteOptions: PlannerEventNoteOption[] = (manifest || []).filter((n): n is PlannerNoteItem => Boolean(n && n.id)).map(n => {
    const noteIdStr = String(n.id || '');
    const owner = linkedNoteMap.get(noteIdStr.trim());
    return {
      id: noteIdStr,
      title: n.title || t('common.untitled'),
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

  const mapTodoOption = (todo: PlannerTodoItem): PlannerEventTodoOption => {
    const isDone = todo.priority === 'Done';
    const isWip = typeof isTodoWip === 'function' ? isTodoWip(todo) : (todo.status === 'WIP' || todo.priority === 'WIP');
    const rawQuad = typeof getTodoQuadrant === 'function' ? getTodoQuadrant(todo) : 'Q2';
    const quadrant: PlannerEventTodoOption['quadrant'] =
      (rawQuad === 'Q1' || rawQuad === 'Q2' || rawQuad === 'Q3' || rawQuad === 'Q4') ? rawQuad : 'Q2';
    return {
      id: String(todo.id),
      title: (typeof getCleanTaskTitle === 'function' ? getCleanTaskTitle(todo) : todo.title) || String(todo.id),
      priority: todo.priority || 'Medium',
      originalPriority: todo.originalPriority,
      quadrant,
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

  const callOptions: PlannerEventCallOption[] = (plannerEvents || [])
    .filter(e => e && e.type === 'call')
    .map(c => ({ id: c.id, title: c.title || t('planner.call'), date: c.date || '', startTime: c.startTime || '', endTime: c.endTime || '' }));

  const buildPrepSessionsList = (evtId: string): PlannerEventPrepSessionItem[] => (plannerEvents || [])
    .filter(pe => pe && pe.type === 'prep' && pe.prepForEventId === evtId)
    .sort((a, b) => `${a.date || ''} ${a.startTime || ''}`.localeCompare(`${b.date || ''} ${b.startTime || ''}`))
    .map(p => ({ id: p.id, title: p.title || t('planner.prepHours'), date: p.date || '', startTime: p.startTime || '', endTime: p.endTime || '' }));

  const todoOverlayOpen = Boolean(overlaysRepository.get('todoEdit'));
  const drOverlayOpen = Boolean(overlaysRepository.get('dailyReview'));
  let modalZIndex = 2100;
  if (todoOverlayOpen) modalZIndex = 3000;
  else if (drOverlayOpen) modalZIndex = 10000;

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (!dialogsBridge || typeof dialogsBridge.openEventModal !== 'function') return;

  // The people and tag widgets keep their values in the DOM, not in the form values.
  const readFormState = (values: PlannerEventFormValues): string => JSON.stringify([
    values,
    typeof readCollaboratorMultiPicker === 'function' ? readCollaboratorMultiPicker('pe-collaborators-list') : [],
    ...['pe-group-tags', 'pe-major-tags', 'pe-topic-tags'].map(id => (typeof readTagEditor === 'function' ? readTagEditor(id) : []))
  ]);
  let savedFormState: string | null = null;

  const rawRecUnit = recRule ? (recRule.unit || 'week') : 'week';
  const recUnit: PlannerRecurrenceDraft['unit'] =
    (rawRecUnit === 'day' || rawRecUnit === 'week' || rawRecUnit === 'month' || rawRecUnit === 'year')
      ? rawRecUnit
      : 'week';
  const rawMonthlyType = recRule ? (recRule.monthlyType || 'day_of_month') : 'day_of_month';
  const monthlyType: PlannerRecurrenceDraft['monthlyType'] =
    (rawMonthlyType === 'day_of_month' || rawMonthlyType === 'nth_workday' || rawMonthlyType === 'nth_weekday')
      ? rawMonthlyType
      : 'day_of_month';

  const initialFormValues: PlannerEventFormValues = {
    eventId: event.id,
    type: event.type || 'call',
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
      unit: recUnit,
      workdaysOnly: recRule ? Boolean(recRule.workdaysOnly) : false,
      weekdays: (recRule && Array.isArray(recRule.weekdays) && recRule.weekdays.length) ? [...recRule.weekdays] : [ruleStart.getDay()],
      monthlyType,
      monthlyDay: recRule?.monthlyDay || ruleStart.getDate(),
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
  };

  _activeCreationModalValues = !isEdit ? initialFormValues : null;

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
    initialValues: initialFormValues,
    knownWorkstreams: typeof getKnownWorkstreamsList === 'function' ? getKnownWorkstreamsList() : [],
    onDetectWorkstreams: (values) => _detectPlannerEventWorkstreamChips(event, values),
    onAssignWorkstream: (wsName) => assignPlannerEventToWorkstream(event, wsName),
    onRemoveWorkstream: (wsName, values) => removeWorkstreamFromPlannerEvent(event, wsName, values?.majorTags),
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
      const slots: Array<{ time: string; booked: boolean }> = [];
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
      if (typeof openPlannerSeriesModal === 'function') openPlannerSeriesModal(recurrenceId, evtId || null);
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
            Promise.resolve(syncTagsBetweenBlocAndNote(event, existing)).catch(() => {});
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
        const note: PlannerNoteItem = { id: newNoteId, path: notePath, title: noteTitle, date: noteDate, group_tags: groupTags, major_topic_tags: majorTags, topic_tags: topicTags, extra_tags: [], mainHTML };
        const fullHTML = buildNewNoteHTML(note);
        if (StorageAPI?._noteCache) StorageAPI._noteCache.set(notePath, fullHTML);
        if (plWin().AppBridge?.isElectron && typeof StorageAPI?._persistNoteTier1 === 'function') {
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
        if (liveEv && liveEv !== event) changePlannerEvent(liveEv, { noteId: event.noteId, group_tags: event.group_tags, major_topic_tags: event.major_topic_tags, topic_tags: event.topic_tags, tags: event.tags, linkedNoteIds: event.linkedNoteIds });
        if (liveEv) { renderPlanner(); if (typeof renderPlannerInspector === 'function') renderPlannerInspector(); }
        renderFilterChips();
        void Promise.all([
          StorageAPI.writeNoteContent(notePath, fullHTML),
          saveManifest({ force: true }),
          rebuildIndexHTML(),
          liveEv ? savePlanner() : Promise.resolve()
        ]).catch((err: unknown) => toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true));
        if (typeof openNoteOverlay === 'function') {
          openNoteOverlay(notePath, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: event });
        }
        return { id: newNoteId, title: noteTitle, date: noteDate, path: notePath, groupTags, majorTags, topicTags };
      } catch (err) {
        toast(t('planner.createNoteFailed', { message: err instanceof Error ? err.message : String(err) }), true);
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
    onMountTagWidgets: (overlayEl, initVals, callbacks) => {
      if (typeof populateCollaboratorMultiPicker === 'function') {
        populateCollaboratorMultiPicker('pe-collaborators-list', initVals.collaboratorIds || [], {
          includeMe: false,
          allowEmpty: true,
          createOnType: true,
          placeholder: t('planner.addNewNamePlaceholder') || 'Add new name...',
          title: t('planner.peopleInputTitle') || t('common.typeOrClickSuggestion') || 'Type or click a suggestion',
          onChange: (ids) => {
            callbacks?.onCollaboratorIdsChange?.(Array.isArray(ids) ? ids : []);
          }
        });
      }
      if (typeof populateTagEditor === 'function') {
        populateTagEditor('pe-group-tags', initVals.groupTags || [], 'group', () => {
          callbacks?.onGroupTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('pe-group-tags') : []);
        });
        populateTagEditor('pe-major-tags', initVals.majorTags || [], 'major', () => {
          callbacks?.onMajorTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('pe-major-tags') : []);
        });
        populateTagEditor('pe-topic-tags', initVals.topicTags || [], 'topic', () => {
          callbacks?.onTopicTagsChange?.(typeof readTagEditor === 'function' ? readTagEditor('pe-topic-tags') : []);
        });
      }
      savedFormState = readFormState(initVals);
      if (overlayEl && typeof rememberDialogFormState === 'function') {
        rememberDialogFormState(overlayEl);
      }
      return undefined;
    },
    onChangePreview: (values) => {
      _activeCreationModalValues = !isEdit ? values : null;
      if (!isEdit && typeof syncPlannerModalCreationPreview === 'function') {
        syncPlannerModalCreationPreview(values);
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
        if (!date) throw new Error(t('common.fillRequiredFields'));
      } else {
        if (!date || !startTime || !endTime) throw new Error(t('planner.fillDateTimeError'));
        if (timeToMinutes(endTime) <= timeToMinutes(startTime)) throw new Error(t('planner.endAfterStartError'));
      }

      const closeCreateProgress = !isEdit ? (plWin().showPlannerBlocCreationProgress || showPlannerBlocCreationProgress)() : null;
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

        let recurrenceRule: PlannerRecurrenceRule | null = null;
        let recurrenceId = event.recurrenceId || '';
        const rec = values.recurrence;
        if (rec?.enabled && (!parentEvent || event.id === parentEvent.id)) {
          const intervalVal = rec.interval || 1;
          const unitVal = rec.unit || 'week';
          const untilVal = rec.noEnd ? null : (rec.until || null);
          recurrenceRule = { interval: intervalVal, unit: unitVal, until: untilVal };
          // A moved first session keeps the start of its series: weeks and days are counted from there
          if (event.recurrenceRule?.startDate) recurrenceRule.startDate = event.recurrenceRule.startDate;
          if (unitVal === 'day' && rec.workdaysOnly) recurrenceRule.workdaysOnly = true;
          if (unitVal === 'week') {
            const evD = parseLocalDateValue(recurrenceRule.startDate || initialEventDate || date);
            const defaultDay = evD ? evD.getDay() : 1;
            if ((rec.weekdays || []).length > 1 || ((rec.weekdays || []).length === 1 && rec.weekdays[0] !== defaultDay)) {
              recurrenceRule.weekdays = [...rec.weekdays];
            }
          }
          if (unitVal === 'month') {
            if (rec.monthlyType !== 'day_of_month') recurrenceRule.monthlyType = rec.monthlyType;
            if (rec.monthlyType === 'day_of_month') {
              const evD = parseLocalDateValue(recurrenceRule.startDate || initialEventDate || date);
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
          event.title = rawTitle || (type === 'sync' ? (t('planner.sync') || 'Sync Up') : t('planner.call'));
          event.todoId = '';
          event.prepForEventId = '';
        } else if (type === 'prep') {
          const callId = /^[a-zA-Z0-9_\-.]+$/.test(values.prepForEventId || '') ? values.prepForEventId : '';
          if (!callId) throw new Error(t('planner.selectCall'));
          event.prepForEventId = callId;
          const linkedCall = plannerEvents.find(c => c.id === callId);
          event.title = t('planner.prepTitle', { title: String(linkedCall?.title || t('planner.call')).replace(/^Prep:\s*/i, '') });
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
            changePlannerEvent(owner, {
              noteId: '',
              linkedNoteIds: normalizePlannerLinkedNoteIds(owner.linkedNoteIds || []).filter(id => id !== transferredNoteId),
            });
            if (owner.type === 'call' || owner.type === 'sync') {
              plannerEvents.forEach(pe => {
                if (pe.type === 'prep' && pe.prepForEventId === owner.id) {
                  changePlannerEvent(pe, {
                    noteId: '',
                    linkedNoteIds: normalizePlannerLinkedNoteIds(pe.linkedNoteIds || []).filter(id => id !== transferredNoteId),
                  });
                }
              });
            }
          });
        }

        if (type === 'call' || type === 'sync') {
          plannerEvents.forEach(e => {
            if (e.type === 'prep' && e.prepForEventId === event.id) {
              changePlannerEvent(e, {
                noteId: event.noteId || '',
                linkedNoteIds: getPlannerEventLinkedNoteIds(event),
                linkedTodoIds: normalizePlannerLinkedTodoIds(event.linkedTodoIds || []),
              });
            }
          });
        }

        if (!isEdit) {
          if (recurrenceRule) {
            event.recurrenceRule = recurrenceRule;
            event.recurrenceId = recurrenceId;
          }
          addPlannerEvents(event);
          if (plWin().AIChatController && AIChatController.activeSuggestionRoute) {
            const { msgIdx, actIdx } = AIChatController.activeSuggestionRoute;
            const msg = typeof msgIdx === 'number' ? AIChatController.messages?.[msgIdx] : undefined;
            if (typeof actIdx === 'number' && msg?.parsed?.suggested_actions?.[actIdx]) {
              msg.parsed.suggested_actions[actIdx].accepted = true;
              msg.parsed.suggested_actions[actIdx].createdId = event.id;
              AIChatController.saveCurrentConversation?.();
              AIChatController.renderMessages?.();
            }
            AIChatController.activeSuggestionRoute = null;
          }
          if ((type === 'call' || type === 'sync') && values.createPrep) {
            const prepSlot = _findSmartPrepSlot(date, startTime, 30);
            addPlannerEvents({
              id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
              type: 'prep',
              title: t('planner.prepTitle', { title: event.title }),
              date: prepSlot.date,
              startTime: prepSlot.startTime,
              endTime: prepSlot.endTime,
              prepForEventId: event.id,
              recurrenceId: recurrenceId || '',
              noteId: event.noteId || '',
              linkedNoteIds: getPlannerEventLinkedNoteIds(event),
              linkedTodoIds: normalizePlannerLinkedTodoIds(event.linkedTodoIds || []),
              autoPlaced: true
            });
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
          if (idx >= 0) setPlannerEvents(plannerEvents.map((e, i) => (i === idx ? event : e)));
          if (event.noteId) syncPlannerEventTagsToLinkedNote(event);
        }

        if (recurrenceRule && typeof precreateRecurringEventsForWeek === 'function') {
          const getDaysFn = typeof getPlannerDaysToDisplay === 'function' ? getPlannerDaysToDisplay : plWin().getPlannerDaysToDisplay;
          const formatFn = typeof formatLocalDateValue === 'function' ? formatLocalDateValue : ((d: Date) => d.toISOString().slice(0, 10));
          const parseFn = typeof parseLocalDateValue === 'function' ? parseLocalDateValue : ((s: string) => new Date(s));
          const horizonDays = new Set((getDaysFn ? getDaysFn() : []).map((d: Date) => formatFn(d)));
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
        if (prefill._stashId && typeof plWin().DailyReviewController?.onRoutingSuccess === 'function') {
          await plWin().DailyReviewController!.onRoutingSuccess!(prefill._stashId);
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
        if (choice === 'save') return 'save';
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
      const draftProposal: PlannerProposalItem = {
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
      if (typeof window !== 'undefined') plWin().showPlannerProposals = true;
      renderPlanner();
      toast(t('planner.savedAsDraft') || 'Saved as draft in planner');
      return true;
    },
    onDelete: (isEdit && !isProposal && event.id) ? async () => {
      const confirmMsg = t('planner.deleteEventNamed', { title: event.title || t('planner.event') }) || `Delete "${event.title || 'Event'}"?`;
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
      _activeCreationModalValues = null;
      if (typeof removePlannerCreatePreview === 'function') removePlannerCreatePreview();
      if (typeof clearDialogFormState === 'function' && overlayEl) clearDialogFormState(overlayEl);
      const aiCtrl = plWin().AIChatController as { activeSuggestionRoute?: unknown } | undefined;
      if (aiCtrl) aiCtrl.activeSuggestionRoute = null;
    }
  });
}
plWin().openPlanEventModal = openPlanEventModal;

// Edit existing planned block
export function editPlannerEvent(eventId: string): void {
  const event = plannerEvents.find(e => e.id === eventId);
  if (event) {
    openPlanEventModal(event);
  }
}
