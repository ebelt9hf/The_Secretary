// Planning time to continue the work of an event.
import { closeDialogWindow, hasDialogWindow } from '../../services/dialogWindows';
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { addPlannerEvents, changePlannerEvent } from '../../store/domain/plannerDataStore';
import { overlaysRepository } from '../../store/ui/overlaysRepository';
import { selectPlannerEventAndFocus } from './inspector';
import { _plannerDialogsBridge } from './shared';
import type { PlannerEventItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function savePlanner(): Promise<void>;

export async function _saveContinueWorkFollowUp(
  sourceEvent: PlannerEventItem,
  { title, date, startTime, endTime, linkNote }: { title: string; date: string; startTime: string; endTime: string; linkNote: boolean }
): Promise<boolean> {
  if (!date || !startTime || !endTime) {
    throw new Error(t('planner.fillDateTimeError') || 'Please fill in Date, Start Time and End Time.');
  }
  if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    throw new Error(t('planner.endAfterStartError') || 'End Time must be after Start Time.');
  }

  let recurrenceId = sourceEvent.recurrenceId;
  if (!recurrenceId) {
    recurrenceId = 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    changePlannerEvent(sourceEvent, { recurrenceId });
  }

  const noteId = linkNote ? (sourceEvent.noteId || '') : '';
  const extraTags = Array.isArray(sourceEvent.extra_tags) ? [...(sourceEvent.extra_tags as string[])] : [];
  const newEvent: PlannerEventItem = {
    id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + '-cont',
    type: sourceEvent.type,
    title: title || sourceEvent.title,
    date,
    startTime,
    endTime,
    noteId,
    todoId: sourceEvent.todoId || '',
    prepForEventId: sourceEvent.prepForEventId || '',
    group_tags: [...(sourceEvent.group_tags || [])],
    major_topic_tags: [...(sourceEvent.major_topic_tags || [])],
    topic_tags: [...(sourceEvent.topic_tags || [])],
    extra_tags: extraTags,
    recurrenceId
  };

  addPlannerEvents(newEvent);
  await savePlanner();
  selectPlannerEventAndFocus(newEvent.id);
  toast(t('planner.followUpPlanned') || 'Follow-up session planned');
  return true;
}

export function openContinueWorkModal(sourceEventId: string): void {
  if (hasDialogWindow('planner-continue')) {
    void closeDialogWindow('planner-continue').then((isClosed) => { if (isClosed) openContinueWorkModal(sourceEventId); });
    return;
  }
  const sourceEvent = plannerEvents.find(e => e.id === sourceEventId);
  if (!sourceEvent) return;

  const srcDate = parseLocalDateValue(sourceEvent.date) || new Date();
  const nextDay = new Date(srcDate);
  nextDay.setDate(srcDate.getDate() + 1);
  const dateStr = formatLocalDateValue(nextDay);

  const dialogsBridge = typeof window !== 'undefined' ? _plannerDialogsBridge : null;
  if (dialogsBridge && typeof dialogsBridge.openContinueWork === 'function') {
    const todoOverlayOpen = Boolean(overlaysRepository.get('todoEdit'));
    const drOverlayOpen = Boolean(overlaysRepository.get('dailyReview'));
    let zIndex = 2100;
    if (todoOverlayOpen) zIndex = 3000;
    else if (drOverlayOpen) zIndex = 10000;

    dialogsBridge.openContinueWork({
      initialTitle: sourceEvent.title || '',
      initialDate: dateStr,
      initialStartTime: sourceEvent.startTime || '',
      initialEndTime: sourceEvent.endTime || '',
      hasSourceNote: Boolean(sourceEvent.noteId),
      zIndex,
      onSave: ({ title, date, startTime, endTime, linkSameNote }) =>
        _saveContinueWorkFollowUp(sourceEvent, { title, date, startTime, endTime, linkNote: linkSameNote })
    });
  }
}
