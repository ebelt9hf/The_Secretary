// Planning time before or after a meeting.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { addPlannerEvents } from '../../store/domain/plannerDataStore';
import { getPlannerEventLinkedNoteIds } from './links';
import { renderPlanner } from './render';
import { minutesToTime } from './slots';
import type { PlannerEventItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function savePlanner(): Promise<void>;

export function schedulePrepBeforeCall(eventId: string): void {
  const callEv = plannerEvents.find(e => e.id === eventId);
  if (!callEv || (callEv.type !== 'call' && callEv.type !== 'sync')) return;

  const callStartMins = timeToMinutes(callEv.startTime);
  const prepStartMins = callStartMins - 30;

  if (prepStartMins < 0) {
    toast(t('planner.prepBeforeMidnightError'), true);
    return;
  }

  const prepStartTime = minutesToTime(prepStartMins);
  const prepEndTime = callEv.startTime;

  const prepEv: PlannerEventItem = {
    id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
    type: 'prep',
    title: t('planner.prepTitle', { title: callEv.title }),
    date: callEv.date,
    startTime: prepStartTime,
    endTime: prepEndTime,
    prepForEventId: callEv.id,
    noteId: callEv.noteId || '',
    linkedNoteIds: getPlannerEventLinkedNoteIds(callEv)
  };

  addPlannerEvents(prepEv);
  savePlanner();
  renderPlanner();
  toast(t('planner.prepScheduled'));
}

// Keep the old name as alias to avoid breaking inspector or other places
export function schedulePrepForCall(eventId: string): void {
  schedulePrepBeforeCall(eventId);
}

export function schedulePrepAfterCall(eventId: string): void {
  const callEv = plannerEvents.find(e => e.id === eventId);
  if (!callEv || (callEv.type !== 'call' && callEv.type !== 'sync')) return;

  const callEndMins = timeToMinutes(callEv.endTime);
  const prepEndMins = callEndMins + 30;

  if (prepEndMins > 1440) {
    toast(t('planner.prepAfterMidnightError'), true);
    return;
  }

  const prepStartTime = callEv.endTime;
  const prepEndTime = minutesToTime(prepEndMins);

  const prepEv: PlannerEventItem = {
    id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
    type: 'prep',
    title: t('planner.prepTitle', { title: callEv.title }),
    date: callEv.date,
    startTime: prepStartTime,
    endTime: prepEndTime,
    prepForEventId: callEv.id,
    noteId: callEv.noteId || '',
    linkedNoteIds: getPlannerEventLinkedNoteIds(callEv)
  };

  addPlannerEvents(prepEv);
  savePlanner();
  renderPlanner();
  toast(t('planner.prepFollowupScheduled'));
}
