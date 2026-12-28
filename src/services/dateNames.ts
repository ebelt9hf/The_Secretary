/** Names of days and months in the language of the app. */

const formatters = new Map<string, Intl.DateTimeFormat>();

export function appLocale(): string {
  return (typeof window !== 'undefined' && window.getAppLocale?.()) || 'en-US';
}

function format(date: Date, options: Intl.DateTimeFormatOptions): string {
  const locale = appLocale();
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, formatter);
  }
  return formatter.format(date);
}

/** Short month name; January is 0. */
export function shortMonthName(month: number): string {
  return format(new Date(2026, month, 15), { month: 'short' });
}

/** Two-letter names of the days, Monday first. */
export function twoLetterDayNames(): string[] {
  // 5 January 2026 is a Monday
  return Array.from({ length: 7 }, (_, i) => format(new Date(2026, 0, 5 + i), { weekday: 'short' }).slice(0, 2));
}

/** Day heading such as "Tue - Sep 1"; the year is only shown when it is not the current one. */
export function dayHeading(date: Date): string {
  const otherYear = date.getFullYear() !== new Date().getFullYear();
  if (!appLocale().startsWith('en')) {
    return format(date, { weekday: 'short', day: 'numeric', month: 'short', ...(otherYear ? { year: 'numeric' } : {}) });
  }
  const label = `${format(date, { weekday: 'short' })} - ${shortMonthName(date.getMonth())} ${date.getDate()}`;
  return otherYear ? `${label}, ${date.getFullYear()}` : label;
}
