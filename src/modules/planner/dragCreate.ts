// Drawing a new event with the mouse, and its preview.
import { parseTimeToMinutes as timeToMinutes } from '../../services/dateTime';
import type { PlannerEventFormValues } from '../../types/secretary';
import { clickEmptySlot } from './calendarGrid';
import { _plannerCloneState } from './copies';
import { _activeCreationModalValues } from './eventModal';
import { _plannerBridge, plWin } from './shared';

declare const defaultPlannerDuration: number;

interface PlannerDragCreateState {
  dateStr: string;
  originMins: number;
  startMins: number;
  endMins: number;
  defaultEndMins: number;
  maxMins: number;
  startY: number;
  hasDragged: boolean;
  colEl: HTMLElement | null;
}

export let _dragCreateState: PlannerDragCreateState | null = null;

export function removePlannerCreatePreview() {
  _plannerBridge?.setCreationPreview?.(null);
}
plWin().removePlannerCreatePreview = removePlannerCreatePreview;

export function updateOrCreatePlannerCreationPreview({ dateStr, startMins, endMins, type = 'call', title = '' }: { dateStr: string; startMins: number; endMins: number; type?: string; title?: string }) {
  if (!dateStr || isNaN(startMins) || isNaN(endMins) || endMins <= startMins) {
    removePlannerCreatePreview();
    return null;
  }

  const preview = { dateStr, startMins, endMins, type, title };
  _plannerBridge?.setCreationPreview?.(preview);
  return preview;
}
plWin().updateOrCreatePlannerCreationPreview = updateOrCreatePlannerCreationPreview;

export function syncPlannerModalCreationPreview(values: Partial<PlannerEventFormValues> | null = null) {
  const v = values || _activeCreationModalValues;
  if (!v) {
    removePlannerCreatePreview();
    return;
  }

  const type = v.type || 'call';
  const title = (v.title || '').trim();
  const dateStr = v.date || '';
  const startTime = v.startTime || '';
  const endTime = v.endTime || '';
  const isAllDay = type === 'ooo' && Boolean(v.allDay);

  if (isAllDay || !dateStr || !startTime || !endTime) {
    removePlannerCreatePreview();
    return;
  }

  const startMins = timeToMinutes(startTime);
  const endMins = timeToMinutes(endTime);
  if (isNaN(startMins) || isNaN(endMins) || endMins <= startMins) {
    return;
  }

  updateOrCreatePlannerCreationPreview({
    dateStr,
    startMins,
    endMins,
    type,
    title
  });
}
plWin().syncPlannerModalCreationPreview = syncPlannerModalCreationPreview;

export function handlePlannerEmptyMouseDown(e: MouseEvent, dateStr: string, slotStartMins: number) {
  if (e.button !== 0) return; // Only left click
  if (_plannerCloneState) return; // Clone mode: let the clone placement handler deal with this click

  const duration = typeof defaultPlannerDuration === 'number' ? defaultPlannerDuration : 30;
  const maxMins = 1440; // 24:00 cap, allowing overlapping blocks anywhere

  const actualDuration = Math.min(duration, maxMins - slotStartMins);

  const curTarget = e.currentTarget as HTMLElement | null;
  _dragCreateState = {
    dateStr,
    originMins: slotStartMins,
    startMins: slotStartMins,
    endMins: slotStartMins + actualDuration,
    defaultEndMins: slotStartMins + actualDuration, // used on quick click
    maxMins: maxMins,
    startY: e.clientY,
    hasDragged: false,
    colEl: curTarget ? curTarget.closest('.planner-day-col') : null
  };

  updateOrCreatePlannerCreationPreview({
    dateStr,
    startMins: slotStartMins,
    endMins: slotStartMins + actualDuration,
    type: 'call',
    title: ''
  });

  document.addEventListener('mousemove', _plannerEmptyMouseMove);
  document.addEventListener('mouseup', _plannerEmptyMouseUp);
}
plWin().handlePlannerEmptyMouseDown = handlePlannerEmptyMouseDown;

export function _plannerEmptyMouseMove(e: MouseEvent) {
  if (!_dragCreateState) return;

  const dist = Math.abs(e.clientY - _dragCreateState.startY);
  if (dist > 8) {
    _dragCreateState.hasDragged = true;
  }

  if (_dragCreateState.hasDragged && _dragCreateState.colEl) {
    const colRect = _dragCreateState.colEl.getBoundingClientRect();
    const y = e.clientY - colRect.top;

    const minMins = 0; // 00:00
    let currentMins = minMins + (y / (80 / 60));

    // snap to 15 mins
    currentMins = Math.round(currentMins / 15) * 15;

    const origin = _dragCreateState.originMins != null ? _dragCreateState.originMins : _dragCreateState.startMins;
    let start: number, end: number;
    if (currentMins >= origin) {
      start = origin;
      end = Math.max(origin + 15, Math.min(_dragCreateState.maxMins, currentMins));
    } else {
      start = Math.max(0, currentMins);
      end = Math.max(start + 15, origin + 30);
    }

    _dragCreateState.startMins = start;
    _dragCreateState.endMins = end;
    updateOrCreatePlannerCreationPreview({
      dateStr: _dragCreateState.dateStr,
      startMins: _dragCreateState.startMins,
      endMins: _dragCreateState.endMins,
      type: 'call',
      title: ''
    });
  }
}

export function _plannerEmptyMouseUp(_e: MouseEvent) {
  if (!_dragCreateState) return;

  document.removeEventListener('mousemove', _plannerEmptyMouseMove);
  document.removeEventListener('mouseup', _plannerEmptyMouseUp);

  const state = _dragCreateState;
  _dragCreateState = null;

  // Quick click (no drag): always use the configured default duration.
  // Drag: use wherever the mouse was released.
  const resolvedStartMins = state.hasDragged ? state.startMins : state.startMins;
  const resolvedEndMins = state.hasDragged
    ? state.endMins
    : state.defaultEndMins;

  updateOrCreatePlannerCreationPreview({
    dateStr: state.dateStr,
    startMins: resolvedStartMins,
    endMins: resolvedEndMins,
    type: 'call',
    title: ''
  });

  const startHour = Math.floor(resolvedStartMins / 60);
  const startMin = resolvedStartMins % 60;
  const endHour = Math.floor(resolvedEndMins / 60);
  const endMin = resolvedEndMins % 60;

  const startTime = `${String(startHour).padStart(2, '0')}:${String(startMin).padStart(2, '0')}`;
  const endTime = `${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}`;

  clickEmptySlot(state.dateStr, startTime, endTime);
}
