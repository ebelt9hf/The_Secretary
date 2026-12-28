import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

describe('Days follow the local time, not UTC', () => {
  beforeAll(() => {
    vi.stubEnv('TZ', 'Europe/Paris');
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-state.js', 'js/app-utils.js', 'js/app-board.js',
      'js/app-notes.js', 'js/app-todos-board.js', 'js/app-chat.js', 'js/app-collab.js',
    ]);
  });

  afterEach(() => vi.useRealTimers());

  afterAll(() => vi.unstubAllEnvs());

  it('names the weeks of notes correctly just after midnight', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 21, 0, 30) }); // a Monday, still Sunday in UTC
    const note = { id: 'n', path: 'notes/n.html', title: 'N', date: '2026-12-21' };
    const [group] = _buildRegisterNoteWeekGroups([note], []);
    const week = getNoteWeekKey('2026-12-21').key;
    expect(group.label).toBe(getWeekLaneLabel(week, week, getNoteWeekKey('2026-12-14').key));
  });

  it('resolves today, yesterday and tomorrow in the chat just after midnight', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 21, 0, 30) });
    const days = ['yesterday', 'today', 'tomorrow'].map((day) => AIChatController.resolveRelativeDate(day));
    expect(days).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
  });

  it('keeps the weekday of a recurring task when the clocks go forward', () => {
    expect(TodoRecurrenceEngine.calculateNextDueDate('2026-03-27', 'weekly')).toBe('2026-04-03');
  });
});
