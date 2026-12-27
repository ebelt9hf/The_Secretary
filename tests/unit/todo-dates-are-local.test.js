import { describe, it, expect, afterEach, vi } from 'vitest';
import { applyTodoStatusChange, createTodoEntry } from '../../src/services/todosService';

/**
 * 4-Point Audit:
 * 1. Protected Behavior: a task created or finished shortly after midnight belongs to the user's day.
 * 2. Regression Target: the UTC day was stored, so Retro counted the task on the day before (or after, in America).
 * 3. Coverage Overlap & Redundancy: other task tests pass the day in explicitly.
 * 4. Production Code Footprint: none.
 */
describe('Task dates', () => {
  const realTimezone = process.env.TZ;
  afterEach(() => {
    vi.useRealTimers();
    if (realTimezone === undefined) delete process.env.TZ; else process.env.TZ = realTimezone;
  });

  it.each([
    ['Europe/Berlin', '2026-09-15T22:30:00Z', '2026-09-16'],
    ['America/Los_Angeles', '2026-09-17T03:00:00Z', '2026-09-16']
  ])('uses the local day in %s', (timezone, now, day) => {
    process.env.TZ = timezone;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(now));
    const todo = createTodoEntry({ id: 't', title: 'Report' });
    expect([todo.created, todo.modified]).toEqual([day, day]);
    todo.modified = '';
    applyTodoStatusChange(todo, 'WIP', t => t.priority);
    expect(todo.modified).toBe(day);
  });
});
