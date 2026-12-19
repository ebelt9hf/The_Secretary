// The planner's events. `src/store/plannerStore.ts` holds the planner's view state.
import type { LoadState, RetroPlannerEvent } from '../../types/secretary';
import { createRepositoryStore } from '../createRepositoryStore';

const store = createRepositoryStore(() => window.SecretaryState.planner);

export const getPlannerEvents = (): RetroPlannerEvent[] => store.get('plannerEvents');
export const setPlannerEvents = (events: RetroPlannerEvent[]): void => store.set('plannerEvents', events);
export const touchPlannerEvents = store.touch;
export const subscribeToPlannerEvents = store.subscribe;
export const usePlannerEvents = (): RetroPlannerEvent[] => store.useValue('plannerEvents');

export const getPlannerLoadState = (): LoadState => store.get('plannerLoadState');
export const usePlannerLoadState = (): LoadState => store.useValue('plannerLoadState');
