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
