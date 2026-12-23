// Colleagues and decisions. `src/store/collabStore.ts` holds the team panel's view state.
import type { Colleague, ColleaguesDb, DecisionEntry, LoadState } from '../../types/secretary';
import { createStateRepository } from '../createStateRepository';

const g = globalThis as Record<string, unknown>;

export const collabDataRepository = createStateRepository({
  colleaguesDb: (g.colleaguesDb ?? null) as ColleaguesDb | null,
  colleaguesById: new Map<string, Colleague>(),
  colleaguesByNormLabel: new Map<string, Colleague>(),
  colleaguesLoadState: 'idle' as LoadState,
  decisionsList: Array.isArray(g.decisionsList) ? (g.decisionsList as DecisionEntry[]) : [],
  pendingDecisionsList: Array.isArray(g.pendingDecisionsList)
    ? (g.pendingDecisionsList as DecisionEntry[])
    : [],
});

export const touchCollabData = collabDataRepository.touch;
export const subscribeToCollabData = collabDataRepository.subscribe;

// `src/modules/collab.ts` builds its lookup maps from the database, so only that module replaces it.
export const getColleaguesDb = (): ColleaguesDb | null => collabDataRepository.get('colleaguesDb');
export const useColleaguesDb = (): ColleaguesDb | null => collabDataRepository.useValue('colleaguesDb');

export const getColleaguesLoadState = (): LoadState => collabDataRepository.get('colleaguesLoadState');
export const useColleaguesLoadState = (): LoadState => collabDataRepository.useValue('colleaguesLoadState');

export const getDecisions = (): DecisionEntry[] => collabDataRepository.get('decisionsList');
export const setDecisions = (decisions: DecisionEntry[]): void =>
  collabDataRepository.set('decisionsList', decisions);
export const useDecisions = (): DecisionEntry[] => collabDataRepository.useValue('decisionsList');

export const getPendingDecisions = (): DecisionEntry[] => collabDataRepository.get('pendingDecisionsList');
export const setPendingDecisions = (decisions: DecisionEntry[]): void =>
  collabDataRepository.set('pendingDecisionsList', decisions);
export const usePendingDecisions = (): DecisionEntry[] => collabDataRepository.useValue('pendingDecisionsList');
