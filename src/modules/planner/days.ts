// Which days are shown, and moving between them.
import type { PlannerShellState } from '../../types/secretary';
import { renderPlanner } from './render';
import { plGlobal, plWin } from './shared';

declare let currentPlannerWeekStart: Date | null;
declare let plannerViewMode: PlannerShellState['viewMode'];
declare let plannerDisplayDateOverride: string[] | null | undefined;
declare const plannerWorkingDays: number[];
declare function parseLocalDateValue(dateStr: string): Date | null;

// Set active start date based on view mode and given date
export function initPlannerWeek(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const viewMode = (typeof plannerViewMode !== 'undefined') ? plannerViewMode : 'week';
  let start: Date;
  if (viewMode === 'week') {
    const day = d.getDay();
    // Monday is 1, Sunday is 0. If Sunday, go back 6 days, otherwise go back day-1 days.
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    start = new Date(d.setDate(diff));
  } else {
    start = d;
  }
  const g = plWin();
  g.currentPlannerWeekStart = start;
  if (typeof globalThis !== 'undefined') plGlobal().currentPlannerWeekStart = start;
}

export function getPlannerDaysToDisplay(): Date[] {
  if (typeof plannerDisplayDateOverride !== 'undefined' && Array.isArray(plannerDisplayDateOverride) && plannerDisplayDateOverride.length > 0) {
    return plannerDisplayDateOverride
      .map(dateStr => parseLocalDateValue(dateStr))
      .filter((d): d is Date => Boolean(d));
  }

  const startWeek = (typeof currentPlannerWeekStart !== 'undefined' && currentPlannerWeekStart) ? currentPlannerWeekStart : new Date();
  const startDate = new Date(startWeek);
  const activeWorkingDays = (typeof plannerWorkingDays !== 'undefined' && Array.isArray(plannerWorkingDays) && plannerWorkingDays.length > 0) ? plannerWorkingDays : [1, 2, 3, 4, 5];
  const viewMode = (typeof plannerViewMode !== 'undefined') ? plannerViewMode : 'week';

  if (viewMode === 'today') {
    return [new Date(startDate)];
  }

  const countNeeded = viewMode === '3days' ? 3 : viewMode === '5days' ? 5 : 7;

  if (viewMode === 'week') {
    const baseDate = new Date(startWeek);
    const weekDays: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() + i);
      if (!activeWorkingDays.includes(d.getDay())) continue;
      weekDays.push(d);
    }
    return weekDays;
  }

  const days: Date[] = [];
  const curr = new Date(startDate);
  let iterations = 0;

  while (days.length < countNeeded && iterations < 30) {
    iterations++;
    if (activeWorkingDays.includes(curr.getDay())) {
      days.push(new Date(curr));
    }
    curr.setDate(curr.getDate() + 1);
  }
  return days;
}

/**
 * Determines whether two displayed calendar dates have a gap between them
 * (i.e. are non-neighbouring calendar days separated by 1 or more hidden days,
 * such as weekends or non-working days).
 *
 * @param {Date|string} prevDate - The preceding date displayed in the calendar.
 * @param {Date|string} currDate - The current date displayed in the calendar.
 * @returns {boolean} True if currDate is more than 1 calendar day after prevDate.
 */
export function hasPlannerDayGap(prevDate: Date | string, currDate: Date | string): boolean {
  if (!prevDate || !currDate) return false;
  const p = (prevDate instanceof Date)
    ? prevDate
    : ((typeof parseLocalDateValue === 'function' ? parseLocalDateValue(prevDate) : null) || new Date(prevDate));
  const c = (currDate instanceof Date)
    ? currDate
    : ((typeof parseLocalDateValue === 'function' ? parseLocalDateValue(currDate) : null) || new Date(currDate));
  if (!p || !c || isNaN(p.getTime()) || isNaN(c.getTime())) return false;
  const utc1 = Date.UTC(p.getFullYear(), p.getMonth(), p.getDate());
  const utc2 = Date.UTC(c.getFullYear(), c.getMonth(), c.getDate());
  const diffDays = Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
  return diffDays > 1;
}

if (typeof window !== 'undefined') {
  plWin().hasPlannerDayGap = hasPlannerDayGap;
}

/**
 * Calculates the previous working day before a given date based on activeWorkingDays.
 * @param {Date|string} date - Base date
 * @param {number[]} activeWorkingDays - Array of active day numbers (0=Sun, 1=Mon, ..., 6=Sat)
 * @returns {Date}
 */
export function getPreviousWorkingDay(date: Date | string, activeWorkingDays: number[] = [1, 2, 3, 4, 5]): Date {
  const d = (date instanceof Date)
    ? new Date(date)
    : ((typeof parseLocalDateValue === 'function' ? parseLocalDateValue(date) : null) || new Date(date));
  d.setHours(0, 0, 0, 0);
  const validDays = (Array.isArray(activeWorkingDays) && activeWorkingDays.length > 0) ? activeWorkingDays : [1, 2, 3, 4, 5];
  let iterations = 0;
  do {
    d.setDate(d.getDate() - 1);
    iterations++;
  } while (!validDays.includes(d.getDay()) && iterations < 14);
  return d;
}
plWin().getPreviousWorkingDay = getPreviousWorkingDay;

/**
 * Calculates the next working day after a given date based on activeWorkingDays.
 * @param {Date|string} date - Base date
 * @param {number[]} activeWorkingDays - Array of active day numbers (0=Sun, 1=Mon, ..., 6=Sat)
 * @returns {Date}
 */
export function getNextWorkingDay(date: Date | string, activeWorkingDays: number[] = [1, 2, 3, 4, 5]): Date {
  const d = (date instanceof Date)
    ? new Date(date)
    : ((typeof parseLocalDateValue === 'function' ? parseLocalDateValue(date) : null) || new Date(date));
  d.setHours(0, 0, 0, 0);
  const validDays = (Array.isArray(activeWorkingDays) && activeWorkingDays.length > 0) ? activeWorkingDays : [1, 2, 3, 4, 5];
  let iterations = 0;
  do {
    d.setDate(d.getDate() + 1);
    iterations++;
  } while (!validDays.includes(d.getDay()) && iterations < 14);
  return d;
}
plWin().getNextWorkingDay = getNextWorkingDay;

export function setPlannerViewMode(mode: PlannerShellState['viewMode']) {
  const shownDays = getPlannerDaysToDisplay();
  plannerViewMode = mode;
  try { localStorage.setItem('secretaryPlannerViewMode', mode); } catch (e) { }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (mode === 'today') {
    // One of the days that were shown, and today if it was among them
    const isTodayShown = !shownDays.length || shownDays.some(d => d.toDateString() === today.toDateString());
    currentPlannerWeekStart = isTodayShown ? today : new Date(shownDays[0]);
  } else if (mode !== 'week') {
    // If the active week start matches the current week's Monday, default to today
    const currentWeekMon = new Date();
    const day = currentWeekMon.getDay();
    const diff = currentWeekMon.getDate() - day + (day === 0 ? -6 : 1);
    currentWeekMon.setDate(diff);
    currentWeekMon.setHours(0, 0, 0, 0);

    if (currentPlannerWeekStart && currentPlannerWeekStart.getTime() === currentWeekMon.getTime()) {
      currentPlannerWeekStart = today;
    } else if (!currentPlannerWeekStart) {
      currentPlannerWeekStart = today;
    }
  } else {
    initPlannerWeek(currentPlannerWeekStart || today);
  }
  renderPlanner();
}
plWin().setPlannerViewMode = setPlannerViewMode;

export function _getPlannerIsoWeekNumber(d: Date): number {
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setUTCMonth(0, 1);
  if (target.getUTCDay() !== 4) {
    target.setUTCMonth(0, 1 + ((4 - target.getUTCDay()) + 7) % 7);
  }
  return 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
}

// Navigate week
export function navigatePlannerWeek(daysOffset: number) {
  if (daysOffset === 0 || !currentPlannerWeekStart) {
    initPlannerWeek(new Date());
  } else {
    const nextStart = new Date(currentPlannerWeekStart);
    nextStart.setDate(currentPlannerWeekStart.getDate() + daysOffset);
    currentPlannerWeekStart = nextStart;
  }
  renderPlanner();
}
plWin().navigatePlannerWeek = navigatePlannerWeek;
