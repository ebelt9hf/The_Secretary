// The planner's events. `src/store/plannerStore.ts` holds the planner's view state.
import type { LoadState, RetroPlannerEvent } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

const initialEvents = Array.isArray((globalThis as Record<string, unknown>).plannerEvents)
  ? ((globalThis as Record<string, unknown>).plannerEvents as RetroPlannerEvent[])
  : [];

export const plannerDataRepository = createStateRepository({
  plannerEvents: initialEvents,
  plannerLoadState: 'idle' as LoadState,
});

export const getPlannerEvents = (): RetroPlannerEvent[] => plannerDataRepository.get('plannerEvents');

// The only place that changes the planner's events. Everything that shows them hears about each change.
// `ensureGlobals` takes over a list that was put on the window directly, as tests do.

/** Replaces the whole list, for example after loading, or without the events that were deleted. */
export function setPlannerEvents(events: readonly object[]): void {
  plannerDataRepository.ensureGlobals();
  plannerDataRepository.set('plannerEvents', events as RetroPlannerEvent[]);
}

export function addPlannerEvents(...events: object[]): void {
  plannerDataRepository.ensureGlobals();
  setPlannerEvents([...getPlannerEvents(), ...events]);
}

/**
 * Changes one event, with new values or with a function that changes it. The event stays the same object, because
 * dialogs and series hold on to it.
 */
export function changePlannerEvent<T extends object>(event: T, change: Partial<EventDraft<T>> | ((event: EventDraft<T>) => void)): void {
  if (typeof change === 'function') change(event as EventDraft<T>);
  else Object.assign(event, change);
  touchPlannerEvents();
}

/** An event that is not in the calendar yet, or a copy of one: it may be changed freely. */
export type EventDraft<T> = { -readonly [K in keyof T]: T[K] };

export const touchPlannerEvents = plannerDataRepository.touch;
export const subscribeToPlannerEvents = plannerDataRepository.subscribe;
export const usePlannerEvents = (): RetroPlannerEvent[] => plannerDataRepository.useValue('plannerEvents');

export const getPlannerLoadState = (): LoadState => plannerDataRepository.get('plannerLoadState');
export const setPlannerLoadState = (state: LoadState): void =>
  plannerDataRepository.set('plannerLoadState', state);
export const usePlannerLoadState = (): LoadState => plannerDataRepository.useValue('plannerLoadState');
