import { describe, it, expect, afterEach } from 'vitest';
import {
  calcDurationMinutes,
  minutesToTime,
  parseTimeToMinutes,
  timeToMinutes,
  toLocalDateStr,
} from '../../src/services/dateTime';
import {
  CANONICAL_LANGUAGE_NAMES,
  getLanguageName,
  getLanguageNamesMap,
} from '../../src/services/constants';
import { createExternalStore } from '../../src/store/createExternalStore';
import { normalizeTodoDueDate } from '../../src/services/todosService';
import { getPrimaryNoteWorkstream } from '../../src/services/collabService';

describe('Shared simplification utilities', () => {
  const originalAppLangNames = (window as unknown as Record<string, unknown>).APP_LANGUAGE_NAMES;

  afterEach(() => {
    (window as unknown as Record<string, unknown>).APP_LANGUAGE_NAMES = originalAppLangNames;
  });

  describe('dateTime', () => {
    it('formats local YYYY-MM-DD without UTC day shift', () => {
      const d = new Date(2026, 11, 5, 23, 55, 0);
      expect(toLocalDateStr(d)).toBe('2026-12-05');
    });

    it('parses HH:MM strings and handles isEndTime midnight rollover', () => {
      expect(timeToMinutes('09:30')).toBe(570);
      expect(timeToMinutes('invalid')).toBeNull();
      expect(parseTimeToMinutes('00:00', false)).toBe(0);
      expect(parseTimeToMinutes('00:00', true)).toBe(1440);
      expect(Number.isNaN(parseTimeToMinutes('bad'))).toBe(true);
    });

    it('clamps minutesToTime and computes positive durations', () => {
      expect(minutesToTime(-10)).toBe('00:00');
      expect(minutesToTime(1500, 1439)).toBe('23:59');
      expect(calcDurationMinutes('09:00', '10:30')).toBe(90);
      expect(calcDurationMinutes('10:00', '09:00', 30)).toBe(30);
    });
  });

  describe('constants (language names)', () => {
    it('falls back to CANONICAL_LANGUAGE_NAMES when runtime APP_LANGUAGE_NAMES is empty', () => {
      (window as unknown as Record<string, unknown>).APP_LANGUAGE_NAMES = {};
      expect(getLanguageNamesMap()).toBe(CANONICAL_LANGUAGE_NAMES);
      expect(getLanguageName('fr-FR')).toBe('Français (French)');
      expect(getLanguageName('unknown', 'English')).toBe('English');
    });
  });

  describe('createExternalStore', () => {
    it('notifies subscribers on state change and skips identical updates', () => {
      const store = createExternalStore({ count: 0, label: 'a' });
      let calls = 0;
      const unsub = store.subscribe(() => {
        calls += 1;
      });
      store.setState(store.getState());
      expect(calls).toBe(0);
      store.patchState({ count: 2 });
      expect(calls).toBe(1);
      expect(store.getState()).toEqual({ count: 2, label: 'a' });
      unsub();
    });
  });

  describe('domain normalization helpers', () => {
    it('normalizes todo dueDate from dueDate, due_date, or deadline', () => {
      expect(normalizeTodoDueDate({ dueDate: '2026-12-30' })).toBe('2026-12-30');
      expect(normalizeTodoDueDate({ due_date: '2026-12-31' })).toBe('2026-12-31');
      expect(normalizeTodoDueDate({ deadline: '2027-01-02' })).toBe('2027-01-02');
      expect(normalizeTodoDueDate(null)).toBe('');
    });

    it('extracts primary workstream from workstreams array or comma-separated string', () => {
      expect(getPrimaryNoteWorkstream({ workstreams: ['Alpha', 'Beta'] })).toBe('Alpha');
      expect(getPrimaryNoteWorkstream({ workstream: 'Gamma, Delta' })).toBe('Gamma');
      expect(getPrimaryNoteWorkstream(null)).toBe('');
    });
  });
});
