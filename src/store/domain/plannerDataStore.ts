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
export const setPlannerEvents = (events: RetroPlannerEvent[]): void =>
  plannerDataRepository.set('plannerEvents', events);
export const touchPlannerEvents = plannerDataRepository.touch;
export const subscribeToPlannerEvents = plannerDataRepository.subscribe;
export const usePlannerEvents = (): RetroPlannerEvent[] => plannerDataRepository.useValue('plannerEvents');

export const getPlannerLoadState = (): LoadState => plannerDataRepository.get('plannerLoadState');
export const setPlannerLoadState = (state: LoadState): void =>
  plannerDataRepository.set('plannerLoadState', state);
export const usePlannerLoadState = (): LoadState => plannerDataRepository.useValue('plannerLoadState');
