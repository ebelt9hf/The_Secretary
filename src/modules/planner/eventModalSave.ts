// Saves the event dialog, or keeps it as a draft.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { addPlannerEvents, changePlannerEvent, setPlannerEvents } from '../../store/domain/plannerDataStore';
import type { EventDraft } from '../../store/domain/plannerDataStore';
import type { PlannerEventFormValues } from '../../types/secretary';
import { getPlannerDaysToDisplay } from './days';
import { sanitizePlannerInputText } from './eventModal';
import type { EventDialog } from './eventModalStart';
import {
  getPlannerEventLinkedNoteIds, normalizePlannerLinkedNoteIds, normalizePlannerLinkedTodoIds,
  syncPlannerEventTagsToLinkedNote,
} from './links';
import { promptCancelOverlappingBlocs } from './outOfOffice';
import { showPlannerBlocCreationProgress } from './progress';
import { precreateRecurringEventsForWeek } from './recurrence';
import { renderPlanner } from './render';
import { plWin } from './shared';
import { _calcDurationMins, _findSmartPrepSlot } from './slots';
import type {
  PlannerEventItem, PlannerNoteItem, PlannerProposalItem, PlannerRecurrenceRule, PlannerTodoItem,
} from './types';
import { changeNote } from '../../store/domain/notesStore';

declare const plannerEvents: PlannerEventItem[];
declare let showPlannerProposals: boolean;
declare const manifest: PlannerNoteItem[];
declare const todosManifest: PlannerTodoItem[];
declare const AIChatController: {
  activeSuggestionRoute?: { proposalId?: string; eventId?: string; msgIdx?: number; actIdx?: number; [key: string]: unknown } | null;
  messages?: Array<{ parsed?: { suggested_actions?: Array<{ accepted?: boolean; createdId?: string }> }; [key: string]: unknown }>;
  renderMessages?: () => void;
  saveCurrentConversation?: () => Promise<void>;
  [key: string]: unknown;
};
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function getCleanTaskTitle(todo: PlannerTodoItem): string;
declare function detectWorkstreamDetailsForNote(note: PlannerNoteItem | Record<string, unknown>, liveTags?: Record<string, unknown> | null): Array<{ name: string; isSelectionGroupMatch?: boolean; matchedRule?: Record<string, unknown> }>;
declare function readTagEditor(id: string): string[];
declare function readCollaboratorMultiPicker(containerId: string): string[];
declare function getColleagueLabelById(id: string, fallback?: string): string;
declare function normalizePlannerCollaboratorIds(idsOrNames: readonly unknown[], optsOrNames?: Record<string, unknown> | string[]): string[];
declare function getPlannerCollaboratorLabelsByIds(ids: unknown[], names?: string[]): string[];
declare function pruneUnusedAutoCreatedColleagues(): boolean;
declare function savePlanner(): Promise<void>;
declare function getPlannerProposals(): PlannerProposalItem[];
declare function setPlannerProposals(list: PlannerProposalItem[]): void;
declare function persistPlannerProposals(changes?: PlannerProposalItem[]): Promise<void>;
declare function markPlannerProposalAccepted(proposalId: string): Promise<void>;
declare function recordPlannerSeriesMoveException(evt: PlannerEventItem | null | undefined, prevDate: string, newDate: string): void;

interface DialogSchedule { type: string; date: string; startTime: string; endTime: string; isAllDay: boolean }
interface DialogRecurrence { recurrenceRule: PlannerRecurrenceRule | null; recurrenceId: string }

/** The type and times in the form. Throws with a message for the user when something is missing. */
function readSchedule(values: PlannerEventFormValues): DialogSchedule {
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
  return { type, date, startTime, endTime, isAllDay };
}

function applySchedule(event: EventDraft<PlannerEventItem>, { type, date, startTime, endTime, isAllDay }: DialogSchedule): void {
  event.type = type;
  event.date = date;
  if (isAllDay) {
    delete event.startTime;
    delete event.endTime;
  } else {
    event.startTime = startTime;
    event.endTime = endTime;
  }
}

function readRecurrence({ event, parentEvent, initialEventDate }: EventDialog, values: PlannerEventFormValues, date: string): DialogRecurrence {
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
  return { recurrenceRule, recurrenceId };
}

function applyPeople(event: EventDraft<PlannerEventItem>, values: PlannerEventFormValues): void {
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
}

/** The title, note, tasks and other fields, which depend on the type of the event. */
function applyDetails(event: EventDraft<PlannerEventItem>, type: string, isAllDay: boolean, values: PlannerEventFormValues): void {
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
}

function applyTags(event: EventDraft<PlannerEventItem>, values: PlannerEventFormValues): void {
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
}

/** The note has the tags and workstreams of its event. */
function copyTagsToNote(event: EventDraft<PlannerEventItem>): void {
  if (event.noteId) {
    const linkedNote = manifest.find(n => n.id === event.noteId);
    if (linkedNote) {
      changeNote(linkedNote, {
        group_tags: [...(event.group_tags || [])],
        major_topic_tags: [...(event.major_topic_tags || [])],
        topic_tags: [...(event.topic_tags || [])],
        workstreams: event.workstreams ? [...event.workstreams] : [],
        workstream: event.workstream || '',
      });
      if (typeof saveManifest === 'function') saveManifest();
    }
  }
}

/** Takes notes away from the events that had them before, as the user confirmed. */
function takeOverNotes(noteTransfers: Map<string, string>): void {
  noteTransfers.forEach((ownerEventId, transferredNoteId) => {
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

/** The preparation of a meeting has the same note and tasks as the meeting. */
function updatePrepSessions(event: EventDraft<PlannerEventItem>): void {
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

/** Tells the chat that its suggestion, which opened the dialog, was accepted. */
function acceptChatSuggestion(event: EventDraft<PlannerEventItem>): void {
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
}

function addPrepSession(event: EventDraft<PlannerEventItem>, date: string, startTime: string, recurrenceId: string): void {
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

function addNewEvent({ event }: EventDialog, values: PlannerEventFormValues, { type, date, startTime }: DialogSchedule, { recurrenceRule, recurrenceId }: DialogRecurrence): void {
  if (recurrenceRule) {
    event.recurrenceRule = recurrenceRule;
    event.recurrenceId = recurrenceId;
  }
  addPlannerEvents(event);
  acceptChatSuggestion(event);
  if ((type === 'call' || type === 'sync') && values.createPrep) addPrepSession(event, date, startTime, recurrenceId);
}

function replaceEvent({ event, parentEvent, initialEventDate }: EventDialog, values: PlannerEventFormValues, { date }: DialogSchedule, { recurrenceRule, recurrenceId }: DialogRecurrence): void {
  if (recurrenceRule) {
    event.recurrenceRule = recurrenceRule;
    event.recurrenceId = recurrenceId;
  } else if (!parentEvent && event.recurrenceRule && !values.recurrence?.enabled) {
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

/** Creates the sessions of a series for the days on screen and the next two months. */
function createComingSessions(event: EventDraft<PlannerEventItem>): void {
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

type SaveProgress = ReturnType<typeof showPlannerBlocCreationProgress>;

async function showStage(progress: SaveProgress, text: string, percent: number): Promise<void> {
  progress.updateStage?.(text, '', percent);
  await new Promise(r => setTimeout(r, 16));
}

export async function saveDialogEvent(dialog: EventDialog, values: PlannerEventFormValues): Promise<boolean> {
  const { event, prefill, isEdit, isDraft, isProposal, noteTransfers } = dialog;
  const schedule = readSchedule(values);
  const { type, date, isAllDay } = schedule;

  const progress = !isEdit ? (plWin().showPlannerBlocCreationProgress || showPlannerBlocCreationProgress)() : null;
  try {
    if (progress) await showStage(progress, t('planner.validatingBloc') || 'Validating schedule details...', 20);

    applySchedule(event, schedule);
    const recurrence = readRecurrence(dialog, values, date);
    applyPeople(event, values);
    applyDetails(event, type, isAllDay, values);
    applyTags(event, values);
    copyTagsToNote(event);

    if (progress) await showStage(progress, t('planner.schedulingBloc') || 'Scheduling block and linked associations...', 50);
    if (!isEdit && prefill._proposalId) {
      event.proposalId = prefill._proposalId;
      await markPlannerProposalAccepted(prefill._proposalId);
    }
    if (progress) await showStage(progress, t('planner.savingPlannerData') || 'Saving planner timeline to disk...', 75);

    // Do not await between here and savePlanner(): checkPlannerRefresh() could reload the file
    // in the meantime and drop the unsaved changes.
    takeOverNotes(noteTransfers);
    if (type === 'call' || type === 'sync') updatePrepSessions(event);
    if (isEdit) replaceEvent(dialog, values, schedule, recurrence);
    else addNewEvent(dialog, values, schedule, recurrence);
    if (recurrence.recurrenceRule && typeof precreateRecurringEventsForWeek === 'function') createComingSessions(event);
    await savePlanner();

    if (progress) await showStage(progress, t('planner.finalizingBloc') || 'Finalizing schedule and updating view...', 95);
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
    if (typeof progress === 'function') progress();
  }
}

/** Keeps what was typed as a draft, when the dialog is left by clicking beside it. */
export async function saveDialogDraft(event: EventDraft<PlannerEventItem>, values: PlannerEventFormValues): Promise<boolean> {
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
}
