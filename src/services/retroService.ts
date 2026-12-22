/**
 * Pure domain service for Retrospective analytics, ISO week bounds, and time-allocation
 * calculations (Step 3.6e). Shared by `RetroPanel.tsx` and `js/app-retro.js` to eliminate
 * duplicated week/allocation math. Zero DOM or UI dependencies.
 */

import type { RetroPlannerEvent, RetroTimeAllocation, RetroWeekBounds } from '../types/secretary';

export type RetroAllocationCategory = 'deep' | 'sync' | 'call' | 'ooo' | 'admin';

export function parseTimeMinutes(timeStr?: string): number {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function retroCategorizeEvent(ev: RetroPlannerEvent): RetroAllocationCategory {
  const type = String(ev?.type || '').toLowerCase();
  if (type === 'work' || type === 'deep') return 'deep';
  if (type === 'sync') return 'sync';
  if (type === 'call') return 'call';
  if (type === 'ooo') return 'ooo';
  return 'admin';
}

export function retroHoursBetween(start?: string, end?: string): number {
  const s = parseTimeMinutes(start || '00:00');
  const e = parseTimeMinutes(end || '00:00');
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return (e - s) / 60;
}

export function retroComputeTimeAllocation(
  events: readonly RetroPlannerEvent[] | null | undefined,
): RetroTimeAllocation {
  const totals = { deep: 0, sync: 0, call: 0, ooo: 0, admin: 0 };
  for (const ev of events || []) {
    const cat = retroCategorizeEvent(ev);
    totals[cat] += retroHoursBetween(ev.startTime, ev.endTime);
  }
  const total = totals.deep + totals.sync + totals.call + totals.ooo + totals.admin;
  return { ...totals, total };
}

export function computeRetroWeekBounds(
  baseDate: Date,
  options: {
    locale?: string;
    formatDate?: (d: Date) => string;
    formatRangeLabel?: (startStr: string, endStr: string) => string;
  } = {},
): RetroWeekBounds {
  const d = new Date(baseDate);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const weekMonday = new Date(d.setDate(diff));
  const weekSunday = new Date(weekMonday);
  weekSunday.setDate(weekMonday.getDate() + 6);
  weekSunday.setHours(23, 59, 59, 999);

  const targetThursday = new Date(weekMonday);
  targetThursday.setDate(weekMonday.getDate() + 3);
  const year = targetThursday.getFullYear();

  const target = new Date(weekMonday.valueOf());
  const dayNr = (weekMonday.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  const weekNumber = 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);

  const locale = options.locale || 'en-US';
  const startStr = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(
    weekMonday,
  );
  const endStr = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(
    weekSunday,
  );
  const weekStr = `${year}-W${String(weekNumber).padStart(2, '0')}`;
  const rangeLabel = options.formatRangeLabel
    ? options.formatRangeLabel(startStr, endStr)
    : `Week of ${startStr} to ${endStr}`;
  const formatDate =
    options.formatDate ||
    ((dt: Date) => {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const dayNum = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${dayNum}`;
    });

  return {
    weekMonday,
    weekSunday,
    weekNumber,
    year,
    weekStr,
    startStr,
    endStr,
    rangeLabel,
    sundayDateStr: formatDate(weekSunday),
  };
}
