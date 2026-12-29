import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDayLabel, formatHours } from '../../src/services/dateTime';
import { getTodoDueDateInfo } from '../../src/modules/utils';

describe('dates and hours as the user reads them', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 29, 10));
  });
  afterEach(() => {
    vi.useRealTimers();
    delete window.getAppLocale;
  });

  it('shows a due date in the language of the app, with the year only if it is another one', () => {
    window.getAppLocale = () => 'fr-FR';
    expect(getTodoDueDateInfo({ dueDate: '2026-12-30' })).toMatchObject({ dayLabel: '30 déc.', relative: 'demain' });
    expect(formatDayLabel('2027-01-01')).toBe('1 janv. 2027');
    window.getAppLocale = () => 'en-US';
    expect(getTodoDueDateInfo({ dueDate: '2026-12-28' })).toMatchObject({ dayLabel: 'Dec 28', relative: 'yesterday' });
  });

  it('writes hours with the decimal sign of the language', () => {
    window.getAppLocale = () => 'fr-FR';
    expect(formatHours(2.5)).toBe('2,5');
    expect(formatHours(3)).toBe('3');
  });

  it('does not show an empty or wrong date', () => {
    expect(formatDayLabel('')).toBe('');
    expect(formatDayLabel('nonsense')).toBe('');
  });
});
