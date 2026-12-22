import { describe, it, expect } from 'vitest';
import {
  computePlannerWheelSwipe,
  eventsOverlap,
  getEventDurationMinutes,
  getNextWorkingDay,
  getPlannerIsoWeekNumber,
  getPreviousWorkingDay,
  hasPlannerDayGap,
  minutesToTime,
  timeToMinutes,
} from '../../src/services/plannerService';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `plannerService` computes working-day navigation, non-adjacent day gaps, ISO week numbers,
 *      wheel-swipe gesture locking, and time/collision math with zero DOM dependencies.
 * 2. Regression Target:
 *    - Fails if weekend/holiday gaps are missed, ISO week calculation drifts, wheel momentum triggers
 *      multiple navigations, or overlapping events are not detected.
 * 3. Coverage Overlap & Redundancy:
 *    - Directly tests the pure TypeScript `plannerService` module.
 * 4. Production Code Footprint:
 *    - Zero test-only helpers or DOM dependencies.
 */
describe('plannerService (Step 3.6b)', () => {
  it('computes working-day navigation and day gaps accurately', () => {
    expect(hasPlannerDayGap('2026-12-18', '2026-12-21')).toBe(true); // Fri -> Mon
    expect(hasPlannerDayGap('2026-12-21', '2026-12-22')).toBe(false);

    const nextFromFri = getNextWorkingDay('2026-12-18', [1, 2, 3, 4, 5]);
    expect(nextFromFri.getDay()).toBe(1); // Monday

    const prevFromMon = getPreviousWorkingDay('2026-12-21', [1, 2, 3, 4, 5]);
    expect(prevFromMon.getDay()).toBe(5); // Friday

    expect(getPlannerIsoWeekNumber('2026-12-21')).toBe(52);
  });

  it('debounces horizontal wheel swipes and respects scrollable overflow', () => {
    const state = { accum: 0, locked: false, lastEventAt: 0 };

    // Native horizontal scroll owns the gesture when scrollLeft < maxScrollLeft
    expect(
      computePlannerWheelSwipe(state, {
        deltaX: 60,
        deltaY: 0,
        now: 1000,
        scrollLeft: 10,
        scrollWidth: 500,
        clientWidth: 300,
      }),
    ).toEqual({ direction: 0, handled: false });

    // After gesture gap, a swipe past threshold flips direction once and locks
    expect(
      computePlannerWheelSwipe(state, {
        deltaX: 45,
        deltaY: 0,
        now: 1300,
        scrollLeft: 200,
        scrollWidth: 500,
        clientWidth: 300,
      }),
    ).toEqual({ direction: 1, handled: true });

    // Trailing momentum within gap is ignored
    expect(
      computePlannerWheelSwipe(state, {
        deltaX: 45,
        deltaY: 0,
        now: 1320,
        scrollLeft: 200,
        scrollWidth: 500,
        clientWidth: 300,
      }),
    ).toEqual({ direction: 0, handled: true });
  });

  it('converts time strings, computes durations, and detects overlaps', () => {
    expect(timeToMinutes('09:30')).toBe(570);
    expect(minutesToTime(570)).toBe('09:30');
    expect(getEventDurationMinutes({ startTime: '09:00', endTime: '10:30' })).toBe(90);

    expect(
      eventsOverlap(
        { startTime: '09:00', endTime: '10:00' },
        { startTime: '09:30', endTime: '10:30' },
      ),
    ).toBe(true);
    expect(
      eventsOverlap(
        { startTime: '09:00', endTime: '10:00' },
        { startTime: '10:00', endTime: '11:00' },
      ),
    ).toBe(false);
  });
});
