// Duplicating, pasting and placing copies of an event.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import { addPlannerEvents } from '../../store/domain/plannerDataStore';
import type { EventDraft } from '../../store/domain/plannerDataStore';
import { _plannerClipboard } from './contextMenu';
import { renderPlanner } from './render';
import { plWin } from './shared';
import { minutesToTime } from './slots';
import type { PlannerEventItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare function t(key: string, params?: Record<string, unknown>): string;
declare function escH(s: string): string;
declare function toast(msg: string, isError?: boolean): void;
declare function savePlanner(): Promise<void>;
declare function pushPlannerUndoState(desc: string): void;

export let _plannerCloneState: { sourceEvent: PlannerEventItem; ghostEl: HTMLElement; durationMins: number; offsetY?: number } | null = null;  // { sourceEvent, ghostEl, durationMins } for clone-drag

/** A copy is an event of its own: with the rule or the id of the series it would repeat the series a second time. */
function detachPlannerEventCopy(copy: EventDraft<PlannerEventItem>): void {
  delete copy.recurrenceRule;
  delete copy.recurrenceId;
  delete copy.recurrenceExceptions;
  delete (copy as { originalDate?: string }).originalDate;
  delete (copy as { isRescheduled?: boolean }).isRescheduled;
}

export function duplicatePlannerEventById(id: string) {
  const evt = plannerEvents.find(e => e.id === id);
  if (!evt) return;
  pushPlannerUndoState(t('planner.quickDuplicate'));
  const clone = JSON.parse(JSON.stringify(evt)) as EventDraft<PlannerEventItem>;
  clone.id = 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
  detachPlannerEventCopy(clone);
  const startMins = timeToMinutes(clone.startTime);
  const endMins = timeToMinutes(clone.endTime);
  const dur = (endMins > startMins) ? (endMins - startMins) : 30;
  clone.startTime = minutesToTime(Math.min(1440 - dur, endMins));
  clone.endTime = minutesToTime(Math.min(1440, endMins + dur));
  addPlannerEvents(clone);
  savePlanner();
  renderPlanner();
  toast(t('planner.eventDuplicated') || 'Event duplicated');
}
plWin().duplicatePlannerEventById = duplicatePlannerEventById;

// ── Paste a copied event at given date/startTime ──
export async function _pastePlannerEvent(dateStr: string, startTime: string): Promise<void> {
  if (!_plannerClipboard) return;
  const src = _plannerClipboard;
  const srcDuration = timeToMinutes(src.endTime) - timeToMinutes(src.startTime);
  const startMin = timeToMinutes(startTime);
  const endMin = startMin + Math.max(15, srcDuration);
  const endTime = minutesToTime(endMin);

  const newEvent: PlannerEventItem = {
    ...(JSON.parse(JSON.stringify(src)) as PlannerEventItem),
    id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    date: dateStr,
    startTime,
    endTime,
    noteId: ''
  };
  detachPlannerEventCopy(newEvent);

  // For todo events, attach an additional scheduled time reference on the todo
  if (newEvent.type === 'todo' && newEvent.todoId) {
    // Keep the todoId link — the todo is now scheduled at a second time slot
    // (both original and paste will reference the same todo)
  }

  addPlannerEvents(newEvent);
  savePlanner();
  renderPlanner();
  toast(t('planner.eventPasted'));
}

// ── Clone: attach ghost to mouse, place on left-click ──
export function _startPlannerClone(sourceEvent: PlannerEventItem): void {
  if (_plannerCloneState) _cancelPlannerClone();

  const durationMins = timeToMinutes(sourceEvent.endTime) - timeToMinutes(sourceEvent.startTime);
  const heightPx = durationMins * (80 / 60);

  const isGhostShort = durationMins <= 15;
  // Build ghost element
  const ghost = document.createElement('div');
  ghost.className = `planner-event-card event-${sourceEvent.type} planner-clone-ghost${isGhostShort ? ' short-event' : ''}`;
  ghost.style.cssText = `
    position: fixed;
    width: 140px;
    height: ${heightPx}px;
    opacity: 0.85;
    pointer-events: none;
    z-index: 9999;
    border: 2px dashed currentColor;
    transform: rotate(-2deg);
    transition: none;
  `;
  ghost.innerHTML = `
    <div class="planner-event-main-col">
      <div class="planner-event-title">${escH(sourceEvent.title || '')}</div>
    </div>
    <div class="planner-event-time-col">
      <span class="planner-event-time-start">${escH(sourceEvent.startTime || '')}</span>
      <span class="planner-event-time-end">${escH(sourceEvent.endTime || '')}</span>
    </div>
  `;
  document.body.appendChild(ghost);

  _plannerCloneState = { sourceEvent, ghostEl: ghost, durationMins };

  document.addEventListener('mousemove', _plannerCloneMouseMove);
  document.addEventListener('keydown', _plannerCloneKeyDown);
  document.body.classList.add('planner-cloning');

  // Delay attaching the click listener by two frames so the current context-menu
  // click event doesn't immediately fire the clone placement handler.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (_plannerCloneState) {
      document.addEventListener('click', _plannerCloneMouseClick);
    }
  }));

  toast(t('planner.cloneHint'), false);
}

export function _plannerCloneMouseMove(e: MouseEvent): void {
  if (!_plannerCloneState) return;
  const g = _plannerCloneState.ghostEl;
  g.style.left = (e.clientX + 8) + 'px';
  g.style.top = (e.clientY - 20) + 'px';
}

export async function _plannerCloneMouseClick(e: MouseEvent): Promise<void> {
  if (!_plannerCloneState) return;

  // Find if we clicked inside a day column
  const target = e.target as HTMLElement | null;
  const col = target?.closest<HTMLElement>('.planner-day-col') || null;
  if (!col) {
    // Clicking outside the grid cancels
    _cancelPlannerClone();
    return;
  }

  e.preventDefault();
  e.stopPropagation();

  const { sourceEvent, durationMins, offsetY = 0 } = _plannerCloneState;
  _cancelPlannerClone();

  const dateStr = col.dataset.date || '';
  const rect = col.getBoundingClientRect();
  const y = e.clientY - rect.top;
  const pxPerMin = 80 / 60;
  const rawMin = (y - offsetY) / pxPerMin;
  const snapped = Math.round(rawMin / 15) * 15; // 15-min snap
  const startMin = Math.max(0, Math.min(1440 - durationMins, snapped));
  const startTime = minutesToTime(startMin);
  const endTime = minutesToTime(startMin + durationMins);

  const newEvent: EventDraft<PlannerEventItem> = {
    ...(JSON.parse(JSON.stringify(sourceEvent)) as PlannerEventItem),
    id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    date: dateStr,
    startTime,
    endTime,
    noteId: ''
  };
  delete newEvent.recurrenceRule;
  delete newEvent.recurrenceId;
  delete newEvent.recurrenceExceptions;

  addPlannerEvents(newEvent);
  savePlanner();
  renderPlanner();
  toast(t('planner.eventCloned'));
}

export function _plannerCloneKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape') _cancelPlannerClone();
}

export function _cancelPlannerClone(): void {
  if (!_plannerCloneState) return;
  _plannerCloneState.ghostEl?.remove();
  _plannerCloneState = null;
  document.body.classList.remove('planner-cloning');
  document.removeEventListener('mousemove', _plannerCloneMouseMove);
  document.removeEventListener('click', _plannerCloneMouseClick);
  document.removeEventListener('keydown', _plannerCloneKeyDown);
}
