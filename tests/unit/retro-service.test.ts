import { describe, it, expect } from 'vitest';
import {
  computeRetroWeekBounds,
  parseTimeMinutes,
  retroCategorizeEvent,
  retroComputeTimeAllocation,
  retroHoursBetween,
} from '../../src/services/retroService';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `retroService` computes ISO week bounds (Monday–Sunday, ISO week number & year),
 *      categorizes planner events, and sums time-allocation hours with zero DOM dependencies.
 * 2. Regression Target:
 *    - Fails if week boundaries drift off Monday–Sunday, ISO week numbers misalign at year
 *      boundaries, or event categories/durations are miscounted.
 * 3. Coverage Overlap & Redundancy:
 *    - Directly tests the shared `retroService` used by both `RetroPanel.tsx` and `js/app-retro.js`.
 * 4. Production Code Footprint:
 *    - Zero test-only helpers or DOM dependencies.
 */
describe('retroService (Step 3.6e)', () => {
  it('computes ISO week bounds and year-boundary week numbers', () => {
    const bounds = computeRetroWeekBounds(new Date(2026, 11, 22), {
      locale: 'en-US',
    });
    expect(bounds.weekMonday.getDay()).toBe(1);
    expect(bounds.weekSunday.getDay()).toBe(0);
    expect(bounds.weekStr).toBe('2026-W52');
    expect(bounds.sundayDateStr).toBe('2026-12-27');
  });

  it('categorizes events and sums time allocation accurately', () => {
    expect(parseTimeMinutes('09:30')).toBe(570);
    expect(retroHoursBetween('09:00', '10:30')).toBe(1.5);
    expect(retroCategorizeEvent({ id: '1', type: 'work' })).toBe('deep');
    expect(retroCategorizeEvent({ id: '2', type: 'unknown' })).toBe('admin');

    const allocation = retroComputeTimeAllocation([
      { id: '1', type: 'work', startTime: '09:00', endTime: '11:00' },
      { id: '2', type: 'sync', startTime: '11:00', endTime: '11:30' },
      { id: '3', type: 'call', startTime: '14:00', endTime: '15:00' },
      { id: '4', type: 'ooo', startTime: '15:00', endTime: '16:00' },
      { id: '5', type: 'personal', startTime: '16:00', endTime: '16:30' },
    ]);
    expect(allocation).toEqual({
      deep: 2,
      sync: 0.5,
      call: 1,
      ooo: 1,
      admin: 0.5,
      total: 5,
    });
  });
});
