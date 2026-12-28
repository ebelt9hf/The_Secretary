// Days out of office, and the events that overlap with them.
import { setPlannerEvents } from '../../store/domain/plannerDataStore';
import { renderPlanner } from './render';
import type { PlannerEventItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function savePlanner(): Promise<void>;

/**
 * Return an array of YYYY-MM-DD strings for every date in [startStr, endStr] inclusive.
 */
export function getAllDatesInRange(startStr: string, endStr?: string): string[] {
  const dates: string[] = [];
  const start = parseLocalDateValue(startStr);
  const end = parseLocalDateValue(endStr || startStr);
  if (!start || !end) return dates;
  const cur = new Date(start);
  while (cur <= end) {
    dates.push(formatLocalDateValue(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

/**
 * After saving a full-day OOO event, prompt the user to remove overlapping non-OOO events.
 */
export async function promptCancelOverlappingBlocs(oooEvent: PlannerEventItem): Promise<void> {
  const dates = getAllDatesInRange(oooEvent.date || '', oooEvent.endDate || oooEvent.date || '');
  if (!dates.length) return;
  const overlapping = plannerEvents.filter(e =>
    e.id !== oooEvent.id &&
    e.type !== 'ooo' &&
    Boolean(e.date && dates.includes(e.date))
  );
  if (!overlapping.length) return;

  const msgTemplate = t('planner.oooRemoveOverlappingConfirm') ||
    'This OOO period covers {count} event(s) across {days} day(s). Would you like to remove them all?';
  const msg = msgTemplate
    .replace('{count}', String(overlapping.length))
    .replace('{days}', String(dates.length));

  const confirmed = await showConfirmDialog(msg, {
    title: t('planner.oooRemoveOverlappingTitle') || 'Remove overlapping events?',
    confirmLabel: t('planner.oooRemoveOverlappingBtn') || 'Remove events',
    isDanger: true
  });
  if (!confirmed) return;

  const toRemove = new Set(overlapping.map(e => e.id));
  setPlannerEvents(plannerEvents.filter(e => !toRemove.has(e.id)));
  await savePlanner();
  renderPlanner();
  const toastTemplate = t('planner.oooOverlappingRemovedToast') || '{count} event(s) removed.';
  toast(toastTemplate.replace('{count}', String(overlapping.length)));
}
