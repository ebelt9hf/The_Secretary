// What the event dialog starts with: its own copy of the event, the form values and the lists to choose from.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { changePlannerEvent } from '../../store/domain/plannerDataStore';
import type { EventDraft } from '../../store/domain/plannerDataStore';
import { overlaysRepository } from '../../store/ui/overlaysRepository';
import type {
  PlannerEventCallOption, PlannerEventNoteOption, PlannerEventPrepSessionItem, PlannerEventTodoOption,
  PlannerRecurrenceDraft,
} from '../../types/secretary';
import { getIntrinsicAssociatedNotesForPlannerEvent, getPlannerEventLinkedTodoIds } from './links';
import { findPlannerSeriesRuleEvent, shouldEventOccurOnDate } from './recurrence';
import { findNextAvailablePlannerSlot, minutesToTime } from './slots';
import type { PlannerEventItem, PlannerNoteItem, PlannerTodoItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare const manifest: PlannerNoteItem[];
declare const todosManifest: PlannerTodoItem[];
declare const workEndTime: string;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function isUserTask(todo: PlannerTodoItem): boolean;
declare function isTodoWip(todo: PlannerTodoItem): boolean;
declare function getTodoQuadrant(todo: PlannerTodoItem): string;
declare function getCleanTaskTitle(todo: PlannerTodoItem): string;
declare function cleanTaskTitleText(title: string): string;
declare function resolveColleagueId(nameOrId: string, opts?: Record<string, unknown>): string;
declare function normalizePlannerCollaboratorIds(idsOrNames: readonly unknown[], optsOrNames?: Record<string, unknown> | string[]): string[];
declare function getPlannerCollaboratorLabelsByIds(ids: readonly unknown[], names?: string[]): string[];
declare function inferPlannerEventType(title?: string, description?: string): string;

export interface EventDialog {
  /** The dialog's own copy of the event. */
  event: EventDraft<PlannerEventItem>;
  prefill: Partial<PlannerEventItem>;
  isEdit: boolean;
  isDraft: boolean;
  isProposal: boolean;
  /** The event with the rule of the series, which can be the event itself. */
  parentEvent: PlannerEventItem | null | undefined;
  initialEventDate: string;
  /** Notes to take over from another event when saving: note id to event id. */
  noteTransfers: Map<string, string>;
}

export function createDialogEvent(prefill: Partial<PlannerEventItem>, isEdit: boolean, isDraft: boolean, defDur: number): EventDraft<PlannerEventItem> {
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
  return event;
}

export function getInitialLinks(event: EventDraft<PlannerEventItem>, isEdit: boolean): { linkedNoteIds: string[]; linkedTodoIds: string[] } {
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
  return { linkedNoteIds: initialLinkedNoteIds, linkedTodoIds: initialLinkedTodoIds };
}

/** Finds the event with the rule of the series, and gives older series the id that they lack. */
export function findDialogSeries(event: EventDraft<PlannerEventItem>, isEdit: boolean): PlannerEventItem | null | undefined {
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
  return parentEvent;
}

export function getInitialRecurrence(event: EventDraft<PlannerEventItem>, parentEvent: PlannerEventItem | null | undefined): { recurrence: PlannerRecurrenceDraft; defaultUntil: string } {
  const recRule = parentEvent ? parentEvent.recurrenceRule : (event.recurrenceRule || null);
  const evDate = parseLocalDateValue(event.date) || new Date();
  const ruleStart = (recRule && parseLocalDateValue(recRule.startDate || parentEvent?.date || '')) || evDate;
  const defaultUntil = new Date(evDate);
  defaultUntil.setMonth(defaultUntil.getMonth() + 6);
  const defaultUntilStr = formatLocalDateValue(defaultUntil);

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

  const recurrence: PlannerRecurrenceDraft = {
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
  };
  return { recurrence, defaultUntil: defaultUntilStr };
}

/** People that a proposal names, but who are not colleagues yet. They are only added once the form is saved. */
export function getNewPeople(event: EventDraft<PlannerEventItem>, isEdit: boolean): string[] {
  return (isEdit || typeof resolveColleagueId !== 'function' || !Array.isArray(event.collaborators))
    ? []
    : event.collaborators.map(name => String(name || '').trim()).filter(name => name && !resolveColleagueId(name));
}

/** Fills in the people, tags and type that the event lacks from its note. */
export function completeFromNote(event: EventDraft<PlannerEventItem>, isEdit: boolean): void {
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
}

export function getInitialTags(event: EventDraft<PlannerEventItem>): { groupTags: string[]; majorTags: string[]; topicTags: string[] } {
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
      if (!initialGroupTags.length) initialGroupTags = [...(linkedNote.group_tags || initialGroupTags)];
      if (!initialMajorTags.length) initialMajorTags = [...(linkedNote.major_topic_tags || [])];
      if (!initialTopicTags.length) initialTopicTags = [...(linkedNote.topic_tags || [])];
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
  return { groupTags: initialGroupTags, majorTags: initialMajorTags, topicTags: initialTopicTags };
}

export function getInitialCollaboratorIds(event: EventDraft<PlannerEventItem>, newPeople: string[]): string[] {
  return Array.from(new Set([
    ...(Array.isArray(event.collaboratorIds) ? event.collaboratorIds.map(id => String(id || '').trim()) : []),
    ...(Array.isArray(event.collaborators)
      ? event.collaborators.map(name => (typeof resolveColleagueId === 'function')
        ? resolveColleagueId(name, { allowCreate: false, allowMe: false })
        : String(name || '').trim())
      : []),
    ...newPeople
  ].filter(Boolean)));
}

export function getNoteOptions(event: EventDraft<PlannerEventItem>): PlannerEventNoteOption[] {
  const currentEventId = String(event.id || '').trim();
  const linkedNoteMap = new Map<string, PlannerEventItem>();
  (plannerEvents || []).forEach(pe => {
    if (pe && String(pe.id || '').trim() !== currentEventId && pe.noteId) {
      linkedNoteMap.set(String(pe.noteId).trim(), pe);
    }
  });

  return (manifest || []).filter((n): n is PlannerNoteItem => Boolean(n && n.id)).map(n => {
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
}

function toTodoOption(todo: PlannerTodoItem): PlannerEventTodoOption {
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
}

export function getTodoOptions(): { allTodoOptions: PlannerEventTodoOption[]; openTodoOptions: PlannerEventTodoOption[] } {
  const userTodos = (todosManifest || []).filter(todo => todo && todo.id && (typeof isUserTask !== 'function' || isUserTask(todo)));
  const allTodoOptions = userTodos.map(toTodoOption);
  const openTodoOptions = userTodos.filter(todo => todo.priority !== 'Done').map(toTodoOption);
  return { allTodoOptions, openTodoOptions };
}

export function getCallOptions(): PlannerEventCallOption[] {
  return (plannerEvents || [])
    .filter(e => e && e.type === 'call')
    .map(c => ({ id: c.id, title: c.title || t('planner.call'), date: c.date || '', startTime: c.startTime || '', endTime: c.endTime || '' }));
}

export function getPrepSessions(evtId: string): PlannerEventPrepSessionItem[] {
  return (plannerEvents || [])
    .filter(pe => pe && pe.type === 'prep' && pe.prepForEventId === evtId)
    .sort((a, b) => `${a.date || ''} ${a.startTime || ''}`.localeCompare(`${b.date || ''} ${b.startTime || ''}`))
    .map(p => ({ id: p.id, title: p.title || t('planner.prepHours'), date: p.date || '', startTime: p.startTime || '', endTime: p.endTime || '' }));
}

/** The dialog opens above the window that it was opened from. */
export function getDialogZIndex(): number {
  const todoOverlayOpen = Boolean(overlaysRepository.get('todoEdit'));
  const drOverlayOpen = Boolean(overlaysRepository.get('dailyReview'));
  let modalZIndex = 2100;
  if (todoOverlayOpen) modalZIndex = 3000;
  else if (drOverlayOpen) modalZIndex = 10000;
  return modalZIndex;
}

/** The next start times on the same day, and whether another event is in the way. */
export function getTimeSuggestions(dateVal: string, startVal: string, durationMins: number, evtId?: string): Array<{ time: string; booked: boolean }> {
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
}
