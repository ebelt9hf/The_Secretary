/**
 * Canonical date/time formatting and parsing utilities shared across services,
 * modules, and React components. Zero DOM or UI dependencies.
 */

/**
 * Formats a Date as local `YYYY-MM-DD`. (`toISOString()` would shift to UTC.)
 */
export function toLocalDateStr(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * Parses `"HH:MM"` into minutes since midnight, returning `null` if invalid.
 */
export function timeToMinutes(hhmm: string | null | undefined): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 24 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

/**
 * Parses `"HH:MM"` into minutes since midnight, returning `NaN` if invalid.
 * When `isEndTime` is true, `"00:00"` and `"24:00"` map to `1440`.
 */
export function parseTimeToMinutes(
  timeStr: string | null | undefined,
  isEndTime = false,
): number {
  const mins = timeToMinutes(timeStr);
  if (mins === null) return Number.NaN;
  if (isEndTime && mins === 0) return 1440;
  return mins;
}

/**
 * Formats minutes since midnight as `"HH:MM"`, clamped to `[0, maxMinutes]`.
 */
export function minutesToTime(totalMinutes: number, maxMinutes = 24 * 60): string {
  const clamped = Math.max(0, Math.min(maxMinutes, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Computes duration in minutes between two `"HH:MM"` strings, or `fallback` when invalid/non-positive.
 */
export function calcDurationMinutes(
  startTime: string | null | undefined,
  endTime: string | null | undefined,
  fallback = 0,
): number {
  const s = timeToMinutes(startTime);
  const e = timeToMinutes(endTime);
  if (s === null || e === null || e <= s) return fallback;
  return e - s;
}

export function appLocale(): string {
  return (typeof window !== 'undefined' && window.getAppLocale?.()) || 'en-US';
}

/** 2.5 -> "2.5", in French "2,5" */
export function formatHours(hours: number): string {
  return new Intl.NumberFormat(appLocale(), { maximumFractionDigits: 1 }).format(hours);
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();

/** Creating a format is slow, and lists need the same one for every entry. */
export function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = dateFormats.get(key);
  if (!format) dateFormats.set(key, format = new Intl.DateTimeFormat(locale, options));
  return format;
}

/** "Dec 30", with the year if it is not the current one */
export function formatDayLabel(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(`${value}T00:00:00`);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  return dateFormat(appLocale(), { month: 'short', day: 'numeric', year }).format(d);
}
