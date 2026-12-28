/** Dates on which a repeating calendar entry (RFC 5545 RRULE) takes place. */
const DAY_MS = 86400000;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const toDay = (date: string): number => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const toDate = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);
const numbers = (value: string | undefined): number[] => (value ? value.split(',').map(Number) : []);

export const shiftDate = (date: string, days: number): string => toDate(toDay(date) + days);
export const daysBetween = (from: string, to: string): number => toDay(to) - toDay(from);

/**
 * Returns the dates from `from` to `to`, or null for a rule that is not supported. The first date of the
 * series always counts. The end of the rule (UNTIL) is up to the caller, because it can be a time in UTC.
 */
export function occurrenceDates(rule: string, start: string, from: string, to: string): string[] | null {
  const parts = Object.fromEntries(rule.toUpperCase().split(';').map((part) => part.split('=')));
  const { FREQ: freq } = parts;
  const interval = Number(parts.INTERVAL || 1);
  const count = parts.COUNT ? Number(parts.COUNT) : Infinity;
  const months = numbers(parts.BYMONTH);
  const monthDays = numbers(parts.BYMONTHDAY);
  const positions = numbers(parts.BYSETPOS);
  const weekdays = (parts.BYDAY ? String(parts.BYDAY).split(',') : []).map((entry) => {
    const match = entry.match(/^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/);
    return match ? { nth: Number(match[1] || 0), weekday: WEEKDAYS.indexOf(match[2]) } : null;
  });
  const isByMonth = freq === 'MONTHLY' || freq === 'YEARLY';
  if (
    !['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq) || !(interval >= 1) || !(count >= 1) || weekdays.includes(null)
    || ['BYWEEKNO', 'BYYEARDAY', 'BYHOUR', 'BYMINUTE', 'BYSECOND'].some((key) => parts[key])
    || (!isByMonth && (positions.length || weekdays.some((entry) => entry!.nth)))
    || (freq === 'YEARLY' && weekdays.length && !months.length)
  ) return null;

  const first = toDay(start);
  const firstDate = new Date(first * DAY_MS);
  const weekStart = Math.max(0, WEEKDAYS.indexOf(parts.WKST || 'MO'));
  const weekOf = (day: number): number => Math.floor((day + 4 - weekStart) / 7); // day 0 was a Thursday
  const monthOf = (date: Date): number => date.getUTCFullYear() * 12 + date.getUTCMonth();

  const fitsDay = (day: number, date: Date): boolean => {
    const dayOfMonth = date.getUTCDate();
    const daysInMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    if (monthDays.length && !monthDays.some((n) => (n < 0 ? daysInMonth + n + 1 : n) === dayOfMonth)) return false;
    if (weekdays.length) {
      return weekdays.some((entry) => {
        if (entry!.weekday !== date.getUTCDay()) return false;
        const { nth } = entry!;
        if (!nth) return true;
        return nth > 0 ? Math.ceil(dayOfMonth / 7) === nth : Math.ceil((daysInMonth - dayOfMonth + 1) / 7) === -nth;
      });
    }
    if (monthDays.length || freq === 'DAILY') return true;
    return freq === 'WEEKLY' ? date.getUTCDay() === firstDate.getUTCDay() : dayOfMonth === firstDate.getUTCDate();
  };
  const fitsPosition = (day: number, date: Date): boolean => {
    if (!positions.length) return true;
    const monthStart = day - date.getUTCDate() + 1;
    const fitting: number[] = [];
    for (let at = monthStart; ; at += 1) {
      const candidate = new Date(at * DAY_MS);
      if (candidate.getUTCMonth() !== date.getUTCMonth()) break;
      if (fitsDay(at, candidate)) fitting.push(at);
    }
    return positions.some((n) => fitting[n < 0 ? fitting.length + n : n - 1] === day);
  };
  const takesPlace = (day: number): boolean => {
    const date = new Date(day * DAY_MS);
    if (months.length ? !months.includes(date.getUTCMonth() + 1) : freq === 'YEARLY' && date.getUTCMonth() !== firstDate.getUTCMonth()) return false;
    let distance = day - first;
    if (freq === 'WEEKLY') distance = weekOf(day) - weekOf(first);
    if (freq === 'MONTHLY') distance = monthOf(date) - monthOf(firstDate);
    if (freq === 'YEARLY') distance = date.getUTCFullYear() - firstDate.getUTCFullYear();
    return distance % interval === 0 && fitsDay(day, date) && fitsPosition(day, date);
  };

  const dates: string[] = [];
  const wanted = toDay(from);
  const last = toDay(to);
  let found = 0;
  // Only a rule with a number of repeats has to be counted from its start
  for (let day = count === Infinity ? Math.max(first, wanted) : first; day <= last && found < count; day += 1) {
    if (day !== first && !takesPlace(day)) continue;
    found += 1;
    if (day >= wanted) dates.push(toDate(day));
  }
  return dates;
}
