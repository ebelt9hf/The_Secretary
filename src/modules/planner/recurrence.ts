// The rules of repeating events: on which dates they take place, and creating their sessions.
import { changePlannerEvent, setPlannerEvents } from '../../store/domain/plannerDataStore';
import type { PlannerSeriesRuleDraft } from '../../types/secretary';
import { plWin } from './shared';
import { _findSmartPrepSlot } from './slots';
import type { PlannerEventItem, PlannerRecurrenceRule } from './types';

declare const plannerEvents: PlannerEventItem[];
declare function t(key: string, params?: Record<string, unknown>): string;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function savePlanner(): Promise<void>;

// A repeating prep block is a series of its own: only its first block links to a call, its repeats have no link.
export function _isPrepSeries(recurrenceId: string): boolean {
  const members = plannerEvents.filter(e => e.recurrenceId === recurrenceId);
  return members.some(e => e.type === 'prep' && e.recurrenceRule) || members.every(e => e.type === 'prep');
}

/** A rule as text with its defaults filled in, without its start and end dates. */
export function canonicalPlannerRule(rule: PlannerRecurrenceRule, eventDate: string | undefined): string {
  const start = parseLocalDateValue(rule.startDate || eventDate || '');
  const unit = rule.unit || 'week';
  const parts: unknown[] = [Number(rule.interval) || 1, unit];
  if (unit === 'day') parts.push(Boolean(rule.workdaysOnly));
  if (unit === 'week') parts.push(rule.weekdays?.length ? [...rule.weekdays].sort((a, b) => a - b) : [start?.getDay()]);
  if (unit === 'month') {
    const type = rule.monthlyType || 'day_of_month';
    parts.push(type);
    if (type === 'day_of_month') parts.push(Number(rule.monthlyDay ?? start?.getDate()));
    else parts.push(Number(rule.monthlyNth ?? 1));
    if (type === 'nth_weekday') parts.push(Number(rule.monthlyWeekday ?? start?.getDay()));
  }
  return JSON.stringify(parts);
}

/** The first date from `fromDate` on which the series takes place (looks two years ahead, or five for yearly ones). */
export function findNextPlannerOccurrence(parent: PlannerEventItem, fromDate: string): string | null {
  const day = parseLocalDateValue(fromDate);
  if (!day) return null;
  const skipped = new Set(parent.recurrenceExceptions || []);
  for (let i = 0; i < (parent.recurrenceRule?.unit === 'year' ? 1830 : 731); i++) {
    const dateStr = formatLocalDateValue(day);
    if (!skipped.has(dateStr) && shouldEventOccurOnDate(parent, dateStr)) return dateStr;
    day.setDate(day.getDate() + 1);
  }
  return null;
}

export const _PLANNER_WEEKDAY_DEFS = [
  { day: 1, key: 'setupWizard.dayMon', fullKey: 'setupWizard.dayMonFull', fallback: 'Mon', fallbackFull: 'Monday' },
  { day: 2, key: 'setupWizard.dayTue', fullKey: 'setupWizard.dayTueFull', fallback: 'Tue', fallbackFull: 'Tuesday' },
  { day: 3, key: 'setupWizard.dayWed', fullKey: 'setupWizard.dayWedFull', fallback: 'Wed', fallbackFull: 'Wednesday' },
  { day: 4, key: 'setupWizard.dayThu', fullKey: 'setupWizard.dayThuFull', fallback: 'Thu', fallbackFull: 'Thursday' },
  { day: 5, key: 'setupWizard.dayFri', fullKey: 'setupWizard.dayFriFull', fallback: 'Fri', fallbackFull: 'Friday' },
  { day: 6, key: 'setupWizard.daySat', fullKey: 'setupWizard.daySatFull', fallback: 'Sat', fallbackFull: 'Saturday' },
  { day: 0, key: 'setupWizard.daySun', fullKey: 'setupWizard.daySunFull', fallback: 'Sun', fallbackFull: 'Sunday' }
];

export function _isPlannerWorkday(date: Date | null | undefined): boolean {
  if (!date) return false;
  const day = date.getDay();
  return day >= 1 && day <= 5;
}
plWin()._isPlannerWorkday = _isPlannerWorkday;

export function _getNthWeekdayOfMonth(year: number, month: number, nth: number | string, weekday: number): number | null {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const matches: number[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    if (date.getDay() === weekday) {
      matches.push(d);
    }
  }
  if (!matches.length) return null;
  if (nth === -1 || nth === 'last' || String(nth) === '-1') return matches[matches.length - 1];
  const idx = parseInt(String(nth), 10) - 1;
  return (idx >= 0 && idx < matches.length) ? matches[idx] : null;
}
plWin()._getNthWeekdayOfMonth = _getNthWeekdayOfMonth;

export function _getNthWorkdayOfMonth(year: number, month: number, nth: number | string): number | null {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const workdays: number[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dayOfWeek = new Date(year, month, d).getDay();
    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
      workdays.push(d);
    }
  }
  if (!workdays.length) return null;
  if (nth === -1 || nth === 'last' || String(nth) === '-1') return workdays[workdays.length - 1];
  const idx = parseInt(String(nth), 10) - 1;
  return (idx >= 0 && idx < workdays.length) ? workdays[idx] : null;
}
plWin()._getNthWorkdayOfMonth = _getNthWorkdayOfMonth;

export function formatPlannerRecurrenceRuleSummary(
  recRule: PlannerRecurrenceRule | PlannerSeriesRuleDraft | null | undefined,
  startDate?: string | null
): string {
  if (!recRule) return t('planner.recurrence') || 'Recurrence';
  const rule = recRule as PlannerRecurrenceRule;
  const unit = rule.unit || 'week';
  const interval = parseInt(String(rule.interval || 1), 10) || 1;
  const pDate = startDate ? parseLocalDateValue(startDate) : null;

  function getNthLabel(n: number | string): string {
    const num = parseInt(String(n), 10);
    if (num === -1 || n === 'last' || String(n) === '-1') return t('planner.nthLast') || 'Last';
    if (num === 1) return t('planner.nthFirst') || '1st';
    if (num === 2) return t('planner.nthSecond') || '2nd';
    if (num === 3) return t('planner.nthThird') || '3rd';
    if (num === 4) return t('planner.nthFourth') || '4th';
    return `${num}.`;
  }

  function getWeekdayName(d: number): string {
    const item = _PLANNER_WEEKDAY_DEFS.find(w => w.day === d);
    if (!item) return '';
    return t(item.fullKey) || item.fallbackFull;
  }

  if (unit === 'day') {
    if (rule.workdaysOnly) {
      return t('planner.everyWorkday') || 'Every workday (Mon-Fri)';
    }
    const dayLabel = t('planner.dayLabel') || 'day(s)';
    return `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${dayLabel}`;
  }

  if (unit === 'week') {
    const weekLabel = t('planner.weekLabel') || 'week(s)';
    const prefix = `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${weekLabel}`;
    const days = (Array.isArray(rule.weekdays) && rule.weekdays.length > 0)
      ? rule.weekdays
      : (pDate ? [pDate.getDay()] : []);
    if (days.length > 0) {
      const dayNames = days.map(getWeekdayName).filter(Boolean).join(', ');
      return `${prefix} ${t('planner.onTheLabel') || 'on'} ${dayNames}`;
    }
    return prefix;
  }

  if (unit === 'month') {
    const monthLabel = t('planner.monthLabel') || 'month(s)';
    const prefix = `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${monthLabel}`;
    const mType = rule.monthlyType || 'day_of_month';
    if (mType === 'nth_workday') {
      const nthText = getNthLabel(rule.monthlyNth !== undefined ? rule.monthlyNth : 1);
      const wdText = t('planner.workdayLabel') || 'work day';
      return `${prefix} ${t('planner.onTheLabel') || 'on the'} ${nthText} ${wdText}`;
    }
    if (mType === 'nth_weekday') {
      const nthText = getNthLabel(rule.monthlyNth !== undefined ? rule.monthlyNth : 1);
      const dayNum = rule.monthlyWeekday !== undefined ? parseInt(String(rule.monthlyWeekday), 10) : (pDate ? pDate.getDay() : 2);
      const dayText = getWeekdayName(dayNum);
      return `${prefix} ${t('planner.onTheLabel') || 'on the'} ${nthText} ${dayText}`;
    }
    const dayNum = rule.monthlyDay !== undefined ? rule.monthlyDay : (pDate ? pDate.getDate() : 1);
    return `${prefix} ${t('planner.onDayLabel') || 'on day'} ${dayNum}`;
  }

  if (unit === 'year') {
    const yearLabel = t('planner.yearLabel') || 'year(s)';
    return `${t('planner.repeatLabel') || 'Every'} ${interval > 1 ? interval + ' ' : ''}${yearLabel}`;
  }

  return `${t('planner.repeatLabel') || 'Every'} ${interval} ${unit}`;
}
plWin().formatPlannerRecurrenceRuleSummary = formatPlannerRecurrenceRuleSummary;

if (typeof window !== 'undefined') {
  plWin().formatPlannerRecurrenceRuleSummary = formatPlannerRecurrenceRuleSummary;
}

/**
 * The event whose recurrence rule governs a series on a date (or its latest rule without a date).
 * Changing only the coming sessions leaves the expired rule on the past ones, so a series can have several.
 */
export function findPlannerSeriesRuleEvent(recurrenceId: string | undefined, dateStr = '', events: PlannerEventItem[] = plannerEvents): PlannerEventItem | undefined {
  if (!recurrenceId) return undefined;
  const startOf = (e: PlannerEventItem): string => e.recurrenceRule?.startDate || e.date || '';
  const holders = (events || [])
    .filter(e => e && e.recurrenceId === recurrenceId && e.recurrenceRule)
    .sort((a, b) => startOf(a).localeCompare(startOf(b)));
  if (!dateStr) return holders[holders.length - 1];
  return holders.filter(e => startOf(e) <= dateStr).pop() || holders[0];
}

/** Hands the rule of an event that is about to be deleted to another session, with its deleted dates. */
export function passOnPlannerSeriesRule(event: PlannerEventItem): void {
  if (!event.recurrenceRule) return;
  const others = (plannerEvents || [])
    .filter(e => e && e.id !== event.id && e.recurrenceId === event.recurrenceId && (e.type === 'prep') === (event.type === 'prep') && !e.recurrenceRule)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const next = others.find(e => (e.date || '') >= (event.date || '')) || others[others.length - 1];
  if (!next) return;
  const rule = JSON.parse(JSON.stringify(event.recurrenceRule)) as PlannerRecurrenceRule;
  if (!rule.startDate) rule.startDate = event.date;
  if (rule.unit === 'week' && !rule.weekdays?.length) {
    const start = parseLocalDateValue(rule.startDate);
    if (start) rule.weekdays = [start.getDay()];
  }
  changePlannerEvent(next, {
    recurrenceRule: rule,
    recurrenceExceptions: Array.from(new Set([...(event.recurrenceExceptions || []), event.date || ''])).filter(Boolean),
  });
}

export function shouldEventOccurOnDate(parent: PlannerEventItem, dateStr: string): boolean {
  if (!parent.recurrenceRule) return false;
  const { interval, unit, until, weekdays, monthlyType, monthlyDay, monthlyNth, monthlyWeekday, workdaysOnly } = parent.recurrenceRule;
  const winParseFn = typeof window !== 'undefined' ? plWin().parseLocalDateValue : undefined;
  const parseFn = typeof parseLocalDateValue === 'function'
    ? parseLocalDateValue
    : (typeof winParseFn === 'function' ? winParseFn : ((s: string) => new Date(s)));
  const pDate = parseFn(parent.recurrenceRule?.startDate || parent.date);
  const tDate = parseFn(dateStr);
  if (!pDate || !tDate) return false;

  if (tDate < pDate) return false;

  if (until) {
    const untilDate = parseFn(until);
    if (untilDate && tDate > untilDate) return false;
  }

  const intVal = parseInt(String(interval || 1), 10) || 1;

  if (unit === 'day') {
    if (workdaysOnly) {
      if (!_isPlannerWorkday(tDate)) return false;
      if (intVal === 1) return true;
      let workdaysCount = 0;
      const cur = new Date(pDate);
      while (cur < tDate) {
        if (_isPlannerWorkday(cur)) workdaysCount++;
        cur.setDate(cur.getDate() + 1);
      }
      return workdaysCount % intVal === 0;
    }
    const diffTime = tDate.getTime() - pDate.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays % intVal === 0;
  }

  if (unit === 'week') {
    const targetDay = tDate.getDay();
    const allowedDays = Array.isArray(weekdays) && weekdays.length > 0
      ? weekdays
      : [pDate.getDay()];

    if (!allowedDays.includes(targetDay)) return false;

    const pMonday = new Date(pDate);
    const pDay = pMonday.getDay();
    pMonday.setDate(pMonday.getDate() + (pDay === 0 ? -6 : 1 - pDay));
    pMonday.setHours(0, 0, 0, 0);

    const tMonday = new Date(tDate);
    const tDay = tMonday.getDay();
    tMonday.setDate(tMonday.getDate() + (tDay === 0 ? -6 : 1 - tDay));
    tMonday.setHours(0, 0, 0, 0);

    const weeksDiff = Math.round((tMonday.getTime() - pMonday.getTime()) / (7 * 24 * 60 * 60 * 1000));
    return weeksDiff >= 0 && weeksDiff % intVal === 0;
  }

  if (unit === 'month') {
    const monthsDiff = (tDate.getFullYear() - pDate.getFullYear()) * 12 + (tDate.getMonth() - pDate.getMonth());
    if (monthsDiff < 0 || monthsDiff % intVal !== 0) return false;

    const mType = monthlyType || 'day_of_month';
    if (mType === 'nth_workday') {
      const nth = monthlyNth !== undefined ? parseInt(String(monthlyNth), 10) : 1;
      const targetWorkday = _getNthWorkdayOfMonth(tDate.getFullYear(), tDate.getMonth(), nth);
      return targetWorkday !== null && tDate.getDate() === targetWorkday;
    }

    if (mType === 'nth_weekday') {
      const nth = monthlyNth !== undefined ? parseInt(String(monthlyNth), 10) : 1;
      const wday = monthlyWeekday !== undefined ? parseInt(String(monthlyWeekday), 10) : pDate.getDay();
      const targetDay = _getNthWeekdayOfMonth(tDate.getFullYear(), tDate.getMonth(), nth, wday);
      return targetDay !== null && tDate.getDate() === targetDay;
    }

    // Default: day_of_month
    const targetDay = monthlyDay !== undefined ? parseInt(String(monthlyDay), 10) : pDate.getDate();
    const daysInMonth = new Date(tDate.getFullYear(), tDate.getMonth() + 1, 0).getDate();
    const effectiveDay = Math.min(targetDay, daysInMonth);
    return tDate.getDate() === effectiveDay;
  }

  if (unit === 'year') {
    if (pDate.getDate() !== tDate.getDate() || pDate.getMonth() !== tDate.getMonth()) return false;
    const yearsDiff = tDate.getFullYear() - pDate.getFullYear();
    return yearsDiff >= 0 && yearsDiff % intVal === 0;
  }

  return false;
}
plWin().shouldEventOccurOnDate = shouldEventOccurOnDate;

export function precreateRecurringEventsForWeek(days: string[], options: { skipSave?: boolean } = {}): Promise<boolean | void> {
  let changed = false;
  const events: PlannerEventItem[] = [...plannerEvents];
  const parents = events.filter(e => e.recurrenceRule);

  for (const parent of parents) {
    if (!parent.recurrenceId) {
      changePlannerEvent(parent, { recurrenceId: 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) });
      changed = true;
    }
    const exceptions = new Set(Array.isArray(parent.recurrenceExceptions) ? parent.recurrenceExceptions : []);
    for (const dayStr of days) {
      if (dayStr === parent.date) continue;
      if (exceptions.has(dayStr)) continue; // skip explicitly deleted occurrences

      if (shouldEventOccurOnDate(parent, dayStr)) {
        // A session whose own type was changed still fills its day; only its prep block does not count
        const exists = events.some(e => e.recurrenceId === parent.recurrenceId && e.date === dayStr && (e.type === 'prep') === (parent.type === 'prep'));
        if (!exists) {
          const occEvent: PlannerEventItem = {
            id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + '-occ',
            type: parent.type,
            title: parent.title,
            date: dayStr,
            startTime: parent.startTime,
            endTime: parent.endTime,
            todoId: parent.todoId || '',
            prepForEventId: '',
            noteId: '',
            recurrenceId: parent.recurrenceId,
            collaborators: [...(parent.collaborators || [])],
            group_tags: [...(parent.group_tags || [])],
            major_topic_tags: [...(parent.major_topic_tags || [])],
            topic_tags: [...(parent.topic_tags || [])]
          };
          events.push(occEvent);
          changed = true;

          const parentPrep = events.find(pe => pe.type === 'prep' && pe.prepForEventId === parent.id);
          if (parentPrep) {
            const prepSlot = _findSmartPrepSlot(dayStr, parent.startTime || '09:00', 30, events);
            const prepEvent: PlannerEventItem = {
              id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
              type: 'prep',
              title: t('planner.prepTitle', { title: parent.title }),
              date: prepSlot.date,
              startTime: prepSlot.startTime,
              endTime: prepSlot.endTime,
              prepForEventId: occEvent.id,
              recurrenceId: parent.recurrenceId,
              noteId: '',
              autoPlaced: true
            };
            events.push(prepEvent);
          }
        }
      }
    }
  }

  // Also runs on every planner render, so announce a new list only when occurrences were added.
  if (events.length > plannerEvents.length) setPlannerEvents(events);
  if (changed && !options?.skipSave) {
    return savePlanner();
  }
  return Promise.resolve(changed);
}
plWin().precreateRecurringEventsForWeek = precreateRecurringEventsForWeek;
