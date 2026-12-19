// Colleagues and decisions. `src/store/collabStore.ts` holds the team panel's view state.
import type { ColleaguesDb, DecisionEntry, LoadState } from '../../types/secretary';
import { createRepositoryStore } from '../createRepositoryStore';

const store = createRepositoryStore(() => window.SecretaryState.collab);

export const touchCollabData = store.touch;
export const subscribeToCollabData = store.subscribe;

// js/app-collab.js builds its lookup maps from the database, so only that script replaces it.
export const getColleaguesDb = (): ColleaguesDb | null => store.get('colleaguesDb');
export const useColleaguesDb = (): ColleaguesDb | null => store.useValue('colleaguesDb');

export const getColleaguesLoadState = (): LoadState => store.get('colleaguesLoadState');
export const useColleaguesLoadState = (): LoadState => store.useValue('colleaguesLoadState');

export const getDecisions = (): DecisionEntry[] => store.get('decisionsList');
export const setDecisions = (decisions: DecisionEntry[]): void => store.set('decisionsList', decisions);
export const useDecisions = (): DecisionEntry[] => store.useValue('decisionsList');

export const getPendingDecisions = (): DecisionEntry[] => store.get('pendingDecisionsList');
export const setPendingDecisions = (decisions: DecisionEntry[]): void =>
  store.set('pendingDecisionsList', decisions);
export const usePendingDecisions = (): DecisionEntry[] => store.useValue('pendingDecisionsList');
