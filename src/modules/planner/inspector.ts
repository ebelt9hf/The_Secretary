// The details of the selected event.
import { onAction } from '../../services/inlineActions';
import { changePlannerEvent } from '../../store/domain/plannerDataStore';
import type { PlannerInspectorAssocRow } from '../../types/secretary';
import { getPlannerDaysToDisplay, initPlannerWeek } from './days';
import { deletePlannerEvent } from './deletion';
import { editPlannerEvent } from './eventModal';
import { openNoteForEvent } from './eventNotes';
import {
  getIntrinsicAssociatedNotesForPlannerEvent, getPlannerEventEffectiveNoteId, getPlannerEventLinkedTodoIds,
  getPlannerEventNoteActionLabel, getPlannerEventsForNote, getRelatedNotesForTags, normalizePlannerLinkedNoteIds,
  normalizePlannerLinkedTodoIds, openPlannerLinkedNote, plannerEventSupportsNoteAction,
} from './links';
import { renderPlanner } from './render';
import { _plannerBridge, plWin } from './shared';
import type { PlannerEventItem, PlannerNoteItem, PlannerTodoItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare let selectedPlannerEventId: string | null;
declare let plannerActivePaneTab: string;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string): string;
declare function escA(s: string): string;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function getNoteById(id: string): PlannerNoteItem | null | undefined;
declare function openTodoOverlay(todoId: string, opts?: Record<string, unknown>): Promise<void> | void;
declare function getTodoById(id: string): PlannerTodoItem | null | undefined;
declare function savePlanner(): Promise<void>;

// Select event to inspect
export function selectPlannerEvent(eventId: string) {
  selectedPlannerEventId = selectedPlannerEventId === eventId ? null : eventId;
  if (selectedPlannerEventId) {
    plannerActivePaneTab = 'details';
    try { sessionStorage.setItem('secretaryPlannerActivePaneTab', plannerActivePaneTab); } catch (e) { }
  }
  renderPlanner();
}
plWin().selectPlannerEvent = selectPlannerEvent;

export function renderPlannerInspector() {
  const bridge = typeof window !== 'undefined' ? _plannerBridge : null;
  if (!bridge || typeof bridge.syncInspector !== 'function') return;

  if (typeof selectedPlannerEventId === 'undefined' || !selectedPlannerEventId) {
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
  let eventGroupTags: readonly string[] = [];
  let eventMajorTags: readonly string[] = [];
  let eventTopicTags: readonly string[] = [];
  let tags: string[] = [];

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
    eventGroupTags = [...(event.group_tags || [])];
    eventMajorTags = [...(event.major_topic_tags || [])];
    eventTopicTags = [...(event.topic_tags || [])];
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
        tags = [...new Set([todo.priority, todo.status].filter((x): x is string => Boolean(x)))];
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
  const relatedNotes: PlannerNoteItem[] = [];
  const seenRelated = new Set<string>();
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

  const eventTypeLabel: string = (event.type ? t(`planner.${event.type}`) : '') || event.type || '';

  let btnContainer = '';
  if (plannerEventSupportsNoteAction(event)) {
    const noteActionLabel = getPlannerEventNoteActionLabel(event);
    btnContainer += `
      <button class="planner-inspector-action-btn primary"${onAction('click', ['openNoteForEventById', event.id])} title="${escA(noteActionLabel)}">
        ${escH(noteActionLabel)}
      </button>
    `;
  }

  const noteAssociationEntries: Array<{ note: PlannerNoteItem; selected: boolean }> = [];
  const noteSeenIds = new Set<string>();
  const pushNoteEntry = (note: PlannerNoteItem | null | undefined, selected = false): void => {
    if (!note || !note.id || noteSeenIds.has(note.id)) return;
    noteSeenIds.add(note.id);
    noteAssociationEntries.push({ note, selected });
  };
  if (effectiveNoteId) pushNoteEntry(getNoteById(effectiveNoteId), true);
  relatedNotes.forEach(note => pushNoteEntry(note, false));
  noteAssociationEntries.sort((a, b) => _plannerInspectorEventSortDate(a.note, b.note));

  const linkedTodoIds = getPlannerEventLinkedTodoIds(event, { includePrimary: false });
  const todoAssociationEntries: Array<{ todo: PlannerTodoItem; selected: boolean }> = [];
  const todoSeenIds = new Set<string>();
  const pushTodoEntry = (todo: PlannerTodoItem | null | undefined, selected = false): void => {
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
      title: prep.title || t('planner.prepHours'),
      subtitle: `${prep.date || ''} · ${prep.startTime || ''}-${prep.endTime || ''}`.trim(),
      rowTitle: t('planner.focusPrepSessionTooltip') || 'Click or double-click to focus preparation session',
      removeTitle: t('planner.removePreparationSession') || 'Remove preparation session',
      onClick: () => selectPlannerEventAndFocus(prep.id),
      onDblClick: () => selectPlannerEventAndFocus(prep.id),
      onRemove: () => removePlannerInspectorPrepAssociation(event.id, prep.id)
    }));

    const noteRows: PlannerInspectorAssocRow[] = [];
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
      const noteIdStr = String(note.id || '');
      noteRows.push({
        id: `note-${noteIdStr}`,
        title: note.title || t('common.untitled'),
        subtitle: _plannerNoteSubtitle(note, event),
        selected: !!entry.selected,
        rowTitle: t('planner.openLinkedNoteTooltip') || 'Click or double-click to open note',
        removeTitle: t('planner.removeToChange') || 'Remove to change',
        onClick: () => openPlannerLinkedNote(noteIdStr),
        onDblClick: () => openPlannerLinkedNote(noteIdStr),
        onRemove: () => removePlannerInspectorNoteAssociation(event.id, noteIdStr)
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
      eventType: event.type || 'custom',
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

export function _plannerNoteSubtitle(note: PlannerNoteItem | null | undefined, currentEvent: PlannerEventItem | null = null): string {
  const parts: string[] = [];
  if (note?.date) parts.push(note.date);
  const linkedEvents = getPlannerEventsForNote(note?.id || '');
  const eventLabel = linkedEvents.find(ev => !currentEvent || ev.id !== currentEvent.id) || linkedEvents[0];
  if (eventLabel) {
    parts.push(`${t('planner.blockLabel') || 'Bloc'}: ${eventLabel.title || eventLabel.id || ''}`.trim());
  }
  return parts.filter(Boolean).join(' · ');
}

export function _plannerTodoSubtitle(todo: PlannerTodoItem | null | undefined): string {
  const parts: string[] = [];
  if (todo?.priority) parts.push(todo.priority);
  if (todo?.status) parts.push(todo.status);
  return parts.filter(Boolean).join(' · ');
}

export async function removePlannerInspectorNoteAssociation(eventId: string, noteId: string): Promise<void> {
  const event = plannerEvents.find(e => e.id === eventId);
  const targetNoteId = String(noteId || '').trim();
  if (!event || !targetNoteId) return;

  if (String(event.noteId || '').trim() === targetNoteId) {
    changePlannerEvent(event, { noteId: '' });
  }
  changePlannerEvent(event, { linkedNoteIds: normalizePlannerLinkedNoteIds((event.linkedNoteIds || []).filter(id => String(id || '').trim() !== targetNoteId), event.noteId || '') });

  if (event.type === 'call' || event.type === 'sync') {
    (plannerEvents || []).forEach(pe => {
      if (pe.type === 'prep' && pe.prepForEventId === event.id) {
        changePlannerEvent(pe, { linkedNoteIds: normalizePlannerLinkedNoteIds((pe.linkedNoteIds || []).filter(id => String(id || '').trim() !== targetNoteId), pe.noteId || '') });
      }
    });
  }

  await savePlanner();
  renderPlanner();
  renderPlannerInspector();
}

export async function removePlannerInspectorTodoAssociation(eventId: string, todoId: string): Promise<void> {
  const event = plannerEvents.find(e => e.id === eventId);
  const targetTodoId = String(todoId || '').trim();
  if (!event || !targetTodoId) return;

  if (String(event.todoId || '').trim() === targetTodoId) {
    changePlannerEvent(event, { todoId: '' });
  }
  changePlannerEvent(event, { linkedTodoIds: normalizePlannerLinkedTodoIds((event.linkedTodoIds || []).filter(id => String(id || '').trim() !== targetTodoId), event.todoId || '') });

  await savePlanner();
  renderPlanner();
  renderPlannerInspector();
}

export async function removePlannerInspectorPrepAssociation(eventId: string, prepId: string): Promise<void> {
  const event = plannerEvents.find(e => e.id === eventId);
  const targetPrepId = String(prepId || '').trim();
  if (!event || !targetPrepId) return;
  const prep = plannerEvents.find(e => e.id === targetPrepId && e.type === 'prep' && e.prepForEventId === event.id);
  if (!prep) return;
  await deletePlannerEvent(targetPrepId);
  renderPlannerInspector();
}

export function _plannerInspectorEventSortDate(a: { date?: string; startTime?: string; title?: string } | null | undefined, b: { date?: string; startTime?: string; title?: string } | null | undefined): number {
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

export function _plannerInspectorTodoSort(a: PlannerTodoItem | null | undefined, b: PlannerTodoItem | null | undefined): number {
  const priorityOrder: Record<string, number> = { High: 0, WIP: 1, Medium: 2, Low: 3 };
  const aPrio = priorityOrder[String(a?.priority || 'Medium')] ?? 9;
  const bPrio = priorityOrder[String(b?.priority || 'Medium')] ?? 9;
  if (aPrio !== bPrio) return aPrio - bPrio;
  return String(a?.title || a?.id || '').localeCompare(String(b?.title || b?.id || ''));
}

export function selectPlannerEventAndFocus(eventId: string): void {
  const event = plannerEvents.find(e => e.id === eventId);
  if (!event) return;

  selectedPlannerEventId = eventId;

  const displayedDays = getPlannerDaysToDisplay().map(d => formatLocalDateValue(d));
  if (!displayedDays.includes(event.date)) {
    const eventDate = parseLocalDateValue(event.date);
    if (eventDate) initPlannerWeek(eventDate);
  }

  renderPlanner();
  _plannerBridge?.requestFocusEvent?.(eventId);
}
