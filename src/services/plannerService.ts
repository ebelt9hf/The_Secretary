/**
 * Pure domain service for Planner calendar math, working-day navigation, ISO week
 * numbers, wheel-swipe gesture state, and collision/capacity calculations (Step 3.6b).
 * Zero DOM or UI dependencies.
 */

export const PLANNER_SWIPE_THRESHOLD_PX = 42;
export const PLANNER_SWIPE_GESTURE_GAP_MS = 180;

export interface PlannerWheelSwipeState {
  accum: number;
  locked: boolean;
  lastEventAt: number;
}

export interface PlannerWheelSwipeInput {
  deltaX?: number;
  deltaY?: number;
  now?: number;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  scrollLeft?: number;
  scrollWidth?: number;
  clientWidth?: number;
}

export interface PlannerWheelSwipeResult {
  direction: -1 | 0 | 1;
  handled: boolean;
}

export interface PlannerTimeBlock {
  startTime?: string;
  endTime?: string;
  duration?: number;
}

function toLocalDate(input: Date | string): Date {
  if (input instanceof Date) return new Date(input.getTime());
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(input).trim());
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  return new Date(input);
}

/** True if `currDate` is more than 1 calendar day after `prevDate`. */
export function hasPlannerDayGap(
  prevDate: Date | string | null | undefined,
  currDate: Date | string | null | undefined,
): boolean {
  if (!prevDate || !currDate) return false;
  const p = toLocalDate(prevDate);
  const c = toLocalDate(currDate);
  if (Number.isNaN(p.getTime()) || Number.isNaN(c.getTime())) return false;
  const utc1 = Date.UTC(p.getFullYear(), p.getMonth(), p.getDate());
  const utc2 = Date.UTC(c.getFullYear(), c.getMonth(), c.getDate());
  const diffDays = Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
  return diffDays > 1;
}

export function getPreviousWorkingDay(
  date: Date | string,
  activeWorkingDays: number[] = [1, 2, 3, 4, 5],
): Date {
  const d = toLocalDate(date);
  d.setHours(0, 0, 0, 0);
  const validDays =
    Array.isArray(activeWorkingDays) && activeWorkingDays.length > 0
      ? activeWorkingDays
      : [1, 2, 3, 4, 5];
  let iterations = 0;
  do {
    d.setDate(d.getDate() - 1);
    iterations++;
  } while (!validDays.includes(d.getDay()) && iterations < 14);
  return d;
}

export function getNextWorkingDay(
  date: Date | string,
  activeWorkingDays: number[] = [1, 2, 3, 4, 5],
): Date {
  const d = toLocalDate(date);
  d.setHours(0, 0, 0, 0);
  const validDays =
    Array.isArray(activeWorkingDays) && activeWorkingDays.length > 0
      ? activeWorkingDays
      : [1, 2, 3, 4, 5];
  let iterations = 0;
  do {
    d.setDate(d.getDate() + 1);
    iterations++;
  } while (!validDays.includes(d.getDay()) && iterations < 14);
  return d;
}

export function getPlannerIsoWeekNumber(date: Date | string): number {
  const d = toLocalDate(date);
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function computePlannerWheelSwipe(
  state: PlannerWheelSwipeState,
  input: PlannerWheelSwipeInput,
): PlannerWheelSwipeResult {
  const deltaX = Number(input.deltaX) || 0;
  const deltaY = Number(input.deltaY) || 0;
  const now = Number(input.now) || Date.now();
  if (input.ctrlKey) return { direction: 0, handled: false };

  let dx = deltaX;
  if (input.shiftKey && dx === 0) dx = deltaY;
  else if (Math.abs(deltaX) <= Math.abs(deltaY)) return { direction: 0, handled: false };
  if (dx === 0) return { direction: 0, handled: false };

  const sl = Number(input.scrollLeft) || 0;
  const maxSl = Math.max(0, (Number(input.scrollWidth) || 0) - (Number(input.clientWidth) || 0));
  if ((dx > 0 && sl < maxSl - 1) || (dx < 0 && sl > 1)) {
    state.accum = 0;
    state.locked = true;
    state.lastEventAt = now;
    return { direction: 0, handled: false };
  }

  if (now - state.lastEventAt > PLANNER_SWIPE_GESTURE_GAP_MS) {
    state.accum = 0;
    state.locked = false;
  }
  state.lastEventAt = now;
  if (state.locked) return { direction: 0, handled: true };

  if (state.accum !== 0 && Math.sign(state.accum) !== Math.sign(dx)) state.accum = 0;
  state.accum += dx;
  if (Math.abs(state.accum) >= PLANNER_SWIPE_THRESHOLD_PX) {
    const direction: -1 | 1 = state.accum > 0 ? 1 : -1;
    state.accum = 0;
    state.locked = true;
    return { direction, handled: true };
  }
  return { direction: 0, handled: true };
}

export function timeToMinutes(hhmm: string | null | undefined): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 24 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getEventDurationMinutes(event: PlannerTimeBlock): number {
  const start = timeToMinutes(event.startTime);
  const end = timeToMinutes(event.endTime);
  if (start !== null && end !== null && end > start) {
    return end - start;
  }
  const dur = Number(event.duration);
  return Number.isFinite(dur) && dur > 0 ? dur : 0;
}

export function eventsOverlap(a: PlannerTimeBlock, b: PlannerTimeBlock): boolean {
  const aStart = timeToMinutes(a.startTime);
  const bStart = timeToMinutes(b.startTime);
  if (aStart === null || bStart === null) return false;
  const aEnd = timeToMinutes(a.endTime) ?? aStart + getEventDurationMinutes(a);
  const bEnd = timeToMinutes(b.endTime) ?? bStart + getEventDurationMinutes(b);
  return aStart < bEnd && bStart < aEnd;
}
