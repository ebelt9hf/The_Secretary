import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addPlannerEvents, changePlannerEvent, getPlannerEvents, setPlannerEvents, subscribeToPlannerEvents,
} from '../../src/store/domain/plannerDataStore';

const g = globalThis as unknown as { plannerEvents: unknown };

describe('the one place that changes planner events', () => {
  beforeEach(() => setPlannerEvents([{ id: 'a', title: 'A' }, { id: 'b' }]));

  it('replaces and extends the list, which everyone sees, and tells the listeners', () => {
    const before = getPlannerEvents();
    const listener = vi.fn();
    const stop = subscribeToPlannerEvents(listener);
    addPlannerEvents({ id: 'c' }, { id: 'd' });
    expect(getPlannerEvents().map((e) => e.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(g.plannerEvents).toBe(getPlannerEvents());
    expect(before).toHaveLength(2); // a list that someone is still going through does not change
    expect(listener).toHaveBeenCalledTimes(1);
    setPlannerEvents([]);
    expect(g.plannerEvents).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });

  it('changes an event with values or a function, keeps the object, and tells the listeners once', () => {
    const event = getPlannerEvents()[0];
    const listener = vi.fn();
    const stop = subscribeToPlannerEvents(listener);
    changePlannerEvent(event, { title: 'New' });
    expect(listener).toHaveBeenCalledTimes(1);
    changePlannerEvent(event, (e) => {
      e.date = '2026-05-20';
      delete e.title;
    });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getPlannerEvents()[0]).toBe(event);
    expect(event).toEqual({ id: 'a', date: '2026-05-20' });
    stop();
  });
});
