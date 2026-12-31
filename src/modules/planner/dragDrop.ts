// Moving events and tasks with the mouse, and changing the length of an event.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { addPlannerEvents, changePlannerEvent } from '../../store/domain/plannerDataStore';
import { renderPlanner } from './render';
import { _plannerBridge, plWin } from './shared';
import { minutesToTime } from './slots';
import type { PlannerEventItem, PlannerTodoItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare const todosManifest: PlannerTodoItem[];
declare const workStartTime: string;
declare const defaultPlannerDuration: number;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function cleanTaskTitleText(title: string): string;
declare function savePlanner(): Promise<void>;
declare function pushPlannerUndoState(desc: string): void;
declare function recordPlannerSeriesMoveException(evt: PlannerEventItem | null | undefined, prevDate: string, newDate: string): void;

// Add off-hours dim zones and unplanned-time indicators for each day column

interface PlannerResizeCardEl extends HTMLElement {
  _pendingEndTime?: string;
  _pendingStartTime?: string;
}

export function _startPlannerEventResize(e: MouseEvent, eventId: string, edge: string) {
  e.stopPropagation();
  e.preventDefault();
  const evObj = plannerEvents.find(ev => ev.id === eventId);
  if (!evObj) return;

  const targetEl = e.currentTarget as HTMLElement | null;
  const card = targetEl?.closest?.('.planner-event-card') as PlannerResizeCardEl | null;
  const col = card?.closest?.('.planner-day-col') as HTMLElement | null;
  if (!card || !col) return;

  // The card stays mounted between renders, so a time left over from an earlier drag must not be applied
  delete card._pendingStartTime;
  delete card._pendingEndTime;

  const colRect = col.getBoundingClientRect();
  const pxPerMin = 80 / 60;
  const gridStart = 0;

  const startMinRaw = timeToMinutes(evObj.startTime);
  const endMinRaw = timeToMinutes(evObj.endTime);
  const isTimeInvalid = isNaN(startMinRaw) || isNaN(endMinRaw) || endMinRaw <= startMinRaw;
  const defaultWorkStartMins = timeToMinutes(workStartTime || '09:00');
  const isBottom = edge === 'bottom';
  const anchorStartMin = isTimeInvalid ? defaultWorkStartMins : startMinRaw;
  const anchorEndMin = isTimeInvalid ? (defaultWorkStartMins + (parseInt(String(evObj.duration ?? ''), 10) || 30)) : endMinRaw;

  const tooltip = document.createElement('div');
  tooltip.className = 'planner-resize-tooltip';
  document.body.appendChild(tooltip);

  function onMove(mv: MouseEvent) {
    if (!card) return;
    const y = mv.clientY - colRect.top;
    const rawMin = gridStart + y / pxPerMin;
    const snapped = Math.round(rawMin / 15) * 15;
    if (isBottom) {
      const newEndMin = Math.max(anchorStartMin + 15, Math.min(1440, snapped));
      const newEndTime = minutesToTime(newEndMin);
      card.style.height = `${(newEndMin - anchorStartMin) * pxPerMin}px`;
      const elStart = card.querySelector('.planner-event-time-start');
      const elEnd = card.querySelector('.planner-event-time-end');
      if (elStart) elStart.textContent = evObj?.startTime || '';
      if (elEnd) elEnd.textContent = newEndTime;
      card.classList.toggle('short-event', (newEndMin - anchorStartMin) <= 15);
      card._pendingEndTime = newEndTime;
      tooltip.textContent = `${evObj?.startTime || ''} – ${newEndTime}`;
    } else {
      const newStartMin = Math.min(anchorEndMin - 15, Math.max(0, snapped));
      const newStartTime = minutesToTime(newStartMin);
      card.style.top = `${(newStartMin - gridStart) * pxPerMin}px`;
      card.style.height = `${(anchorEndMin - newStartMin) * pxPerMin}px`;
      const elStart = card.querySelector('.planner-event-time-start');
      const elEnd = card.querySelector('.planner-event-time-end');
      if (elStart) elStart.textContent = newStartTime;
      if (elEnd) elEnd.textContent = evObj?.endTime || '';
      card.classList.toggle('short-event', (anchorEndMin - newStartMin) <= 15);
      card._pendingStartTime = newStartTime;
      tooltip.textContent = `${newStartTime} – ${evObj?.endTime || ''}`;
    }
    tooltip.style.left = `${mv.clientX + 14}px`;
    tooltip.style.top = `${mv.clientY - 18}px`;
  }

  function onUp() {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    tooltip.remove();
    if (!card || !evObj) return;
    if (isBottom && card._pendingEndTime && card._pendingEndTime !== evObj.endTime) {
      if (isTimeInvalid) changePlannerEvent(evObj, { startTime: minutesToTime(anchorStartMin) });
      changePlannerEvent(evObj, { endTime: card._pendingEndTime });
      delete card._pendingEndTime;
      savePlanner();
      renderPlanner();
    } else if (!isBottom && card._pendingStartTime && card._pendingStartTime !== evObj.startTime) {
      changePlannerEvent(evObj, { startTime: card._pendingStartTime });
      if (isTimeInvalid) changePlannerEvent(evObj, { endTime: minutesToTime(anchorEndMin) });
      delete card._pendingStartTime;
      savePlanner();
      renderPlanner();
    }
  }

  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
}
plWin()._startPlannerEventResize = _startPlannerEventResize;

export function handlePlannerTodoDragStart(event: DragEvent, todoId: string, todoTitle: string): void {
  const cleanTitle = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(todoTitle) : todoTitle;
  const duration = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
  plWin()._draggedEventState = {
    type: 'todo-item',
    todoId: todoId,
    todoTitle: cleanTitle,
    duration: duration,
    offsetY: 0
  };

  event.dataTransfer?.setData('text/plain', JSON.stringify({
    type: 'todo-item',
    todoId: todoId,
    todoTitle: cleanTitle
  }));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copyMove';
}

export function handlePlannerEventDragStart(event: DragEvent, eventId: string): void {
  // Record where inside the card the user grabbed so the drop position is accurate
  const target = event.target as HTMLElement | null;
  const card = target?.closest<HTMLElement>('.planner-event-card') || target;
  const cardRect = card?.getBoundingClientRect();
  const offsetY = cardRect ? (event.clientY - cardRect.top) : 0; // px from top of card

  const evt = plannerEvents.find(e => e.id === eventId);
  const start = evt ? timeToMinutes(evt.startTime) : NaN;
  const end = evt ? timeToMinutes(evt.endTime) : NaN;
  const duration = (!isNaN(start) && !isNaN(end) && end > start) ? (end - start) : (parseInt(String(evt?.duration || ''), 10) || 30);

  plWin()._draggedEventState = {
    type: 'event-item',
    eventId: eventId,
    offsetY: offsetY,
    duration: duration
  };

  event.dataTransfer?.setData('text/plain', JSON.stringify({
    type: 'event-item',
    eventId: eventId,
    offsetY: offsetY
  }));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}
plWin().handlePlannerEventDragStart = handlePlannerEventDragStart;

export function handlePlannerDayColDragOver(event: DragEvent, dateStr: string | null = null): void {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  const draggedState = plWin()._draggedEventState;
  if (!draggedState) return;

  // Show a visual preview of where the dragged item would land, but do
  // not create an event on every dragover (that caused many duplicates).
  const col = event.currentTarget as HTMLElement;
  const rect = col.getBoundingClientRect();
  const y = event.clientY - rect.top;

  const pxPerMin = 80 / 60;
  const grabOffsetY = draggedState.offsetY || 0;
  const rawMin = (y - grabOffsetY) / pxPerMin;
  const snapped = Math.round(rawMin / 15) * 15; // 15-min snap
  const duration = draggedState.duration || (typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30);
  const startMin = Math.max(0, Math.min(1440 - duration, snapped));

  const topPx = startMin * pxPerMin;
  const heightPx = Math.max(1, duration * pxPerMin);
  const colDate = dateStr || col.getAttribute?.('data-date') || '';
  if (colDate) {
    _plannerBridge?.setDropPreview?.({ dateStr: colDate, topPx, heightPx });
  }
}
plWin().handlePlannerDayColDragOver = handlePlannerDayColDragOver;

/** Moves a prep block by as many days as its meeting, so one planned for the day before stays before it. */
export function shiftPlannerPrepDate(prepDate: string, fromDate: string, toDate: string): string {
  const from = parseLocalDateValue(fromDate);
  const to = parseLocalDateValue(toDate);
  const prep = parseLocalDateValue(prepDate);
  if (!from || !to || !prep) return toDate;
  prep.setDate(prep.getDate() + Math.round((to.getTime() - from.getTime()) / 86400000));
  return formatLocalDateValue(prep);
}

/** Moves an event, and the preparation that belongs to it, to another day or time. */
export function movePlannerEventTo(eventId: string | undefined, dateStr: string, startMin: number): boolean {
  const evt = plannerEvents.find(e => e.id === eventId);
  if (!evt) return false;
  const start = timeToMinutes(evt.startTime);
  const end = timeToMinutes(evt.endTime);
  const oldDuration = (!isNaN(start) && !isNaN(end) && end > start) ? (end - start) : (parseInt(String(evt.duration || ''), 10) || 30);
  const newEndMin = startMin + oldDuration;
  const newEndTimeStr = minutesToTime(newEndMin);

  // Save previous date and start time for shifting preps
  const prevDate = evt.date;
  const prevStartMin = timeToMinutes(evt.startTime);

  pushPlannerUndoState(t('planner.undoMove'));

  changePlannerEvent(evt, { date: dateStr, startTime: minutesToTime(startMin), endTime: newEndTimeStr });

  if (prevDate !== dateStr) {
    recordPlannerSeriesMoveException(evt, prevDate, dateStr);
  }

  // Shift prep block linked by prepForEventId
  const prepEvents = (plannerEvents || []).filter(pe => pe && pe.prepForEventId === evt.id);
  prepEvents.forEach(pe => {
    const callDiffMin = startMin - prevStartMin;
    const peStartMin = timeToMinutes(pe.startTime) + callDiffMin;
    const peEndMin = timeToMinutes(pe.endTime) + callDiffMin;
    const prevPrepDate = pe.date;
    changePlannerEvent(pe, {
      date: shiftPlannerPrepDate(pe.date, prevDate, dateStr),
      startTime: minutesToTime(peStartMin),
      endTime: minutesToTime(peEndMin),
    });
    if (prevPrepDate !== pe.date) {
      recordPlannerSeriesMoveException(pe, prevPrepDate, pe.date);
    }
  });

  savePlanner();
  renderPlanner();
  toast(t('planner.eventRescheduled'));
  return true;
}

export async function handlePlannerDayColDrop(e: DragEvent, dateStr: string): Promise<void> {
  // Guard: avoid processing duplicate drop events for same drag operation
  const lastDrop = plWin()._lastPlannerDropTs;
  if (lastDrop && (Date.now() - lastDrop) < 300) return;
  plWin()._lastPlannerDropTs = Date.now();
  e.preventDefault();
  try {
    const dataStr = e.dataTransfer?.getData('text/plain');
    if (!dataStr) return;
    const dragData = JSON.parse(dataStr) as { type?: string; todoId?: string; todoTitle?: string; eventId?: string; offsetY?: number };

    // Calculate start time based on drop position relative to the day column
    const dayCol = e.currentTarget as HTMLElement;
    const rect = dayCol.getBoundingClientRect();
    const y = e.clientY - rect.top;

    // Snap to 15-min slots (each slot = 20px at 80px/hr)
    const pxPerMin = 80 / 60;
    // Subtract the grab-offset so the card top aligns to where the user grabbed it
    const grabOffsetY = (dragData.type === 'event-item' && dragData.offsetY) ? dragData.offsetY : 0;
    const rawMin = (y - grabOffsetY) / pxPerMin;
    const snapped = Math.round(rawMin / 15) * 15; // 15-min snap
    const duration = plWin()._draggedEventState?.duration || 30;
    const startMin = Math.max(0, Math.min(1440 - duration, snapped));
    const startTimeStr = minutesToTime(startMin);

    if (dragData.type === 'todo-item') {
      // Create a todo event at this time
      const dur = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
      const endMin = startMin + dur;
      const endTimeStr = minutesToTime(endMin);
      const matchingTodo = (Array.isArray(todosManifest) ? todosManifest : []).find(t => String(t.id) === String(dragData.todoId));
      const rawTitle = dragData.todoTitle || matchingTodo?.title || 'Todo';
      const cleanTitle = (typeof cleanTaskTitleText === 'function') ? cleanTaskTitleText(rawTitle) : rawTitle;

      const todoNoteId = matchingTodo?.noteId || '';
      const todoLinkedNoteIds = matchingTodo?.noteId
        ? [matchingTodo.noteId]
        : (Array.isArray(matchingTodo?.linkedNoteIds) ? [...matchingTodo.linkedNoteIds] : []);
      const todoCollabIds = Array.isArray(matchingTodo?.collaboratorIds) ? [...matchingTodo.collaboratorIds] : [];
      const todoCollabs = Array.isArray(matchingTodo?.collaborators) ? [...matchingTodo.collaborators] : [];
      const todoGroupTags = Array.isArray(matchingTodo?.group_tags) ? [...matchingTodo.group_tags] : [];
      const todoMajorTags = matchingTodo?.major_topic
        ? [matchingTodo.major_topic]
        : (Array.isArray(matchingTodo?.major_topic_tags) ? [...matchingTodo.major_topic_tags] : []);
      const todoTopicTags = Array.isArray(matchingTodo?.topic_tags) ? [...matchingTodo.topic_tags] : [];
      const todoTags = Array.isArray(matchingTodo?.tags) ? [...(matchingTodo.tags as string[])] : [];
      const todoContext = matchingTodo?.description || matchingTodo?.context || (typeof matchingTodo?.details === 'string' ? matchingTodo.details : '') || '';

      const newEvent: PlannerEventItem = {
        id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        type: 'todo',
        title: cleanTitle,
        date: dateStr,
        startTime: startTimeStr,
        endTime: endTimeStr,
        todoId: dragData.todoId || '',
        noteId: todoNoteId,
        linkedNoteIds: todoLinkedNoteIds,
        collaboratorIds: todoCollabIds,
        collaborators: todoCollabs,
        group_tags: todoGroupTags,
        major_topic_tags: todoMajorTags,
        topic_tags: todoTopicTags,
        tags: [...new Set([...todoTags, ...todoGroupTags, ...todoMajorTags, ...todoTopicTags])],
        context: String(todoContext)
      };
      addPlannerEvents(newEvent);
      savePlanner();
      renderPlanner();
      toast(t('planner.todoScheduled'));
      // Clear drag state to avoid duplicate drops
      plWin()._draggedEventState = null;
      return;
    } else if (dragData.type === 'event-item') {
      // Reschedule existing event
      const eventId = dragData.eventId;
      if (movePlannerEventTo(eventId, dateStr, startMin)) {
        // Clear drag state to avoid duplicate drops
        plWin()._draggedEventState = null;
      }
    }
  } catch (err) {
    console.error('Error handling planner drop:', err);
  } finally {
    _plannerBridge?.setDropPreview?.(null);
  }
}
plWin().handlePlannerDayColDrop = handlePlannerDayColDrop;

// Clean up drag-drop highlights on dragend or drop
document.addEventListener('dragend', () => {
  _plannerBridge?.setDropPreview?.(null);
  plWin()._draggedEventState = null;
});

document.addEventListener('drop', () => {
  _plannerBridge?.setDropPreview?.(null);
  plWin()._draggedEventState = null;
});
