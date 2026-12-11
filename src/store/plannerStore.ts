import { useSyncExternalStore } from 'react';
import type { PlannerShellState } from '../types/secretary';

const DEFAULT_STATE: PlannerShellState = {
  viewMode: '3days',
  pendingProposalsCount: 0,
  showPlannerProposals: false,
  prevOffset: -1,
  nextOffset: 1,
  prevTextOnly: '',
  nextTextOnly: '',
  prevTitle: 'Previous period',
  nextTitle: 'Next period',
  rightSidebarCollapsed: false,
  paneWidth: 320,
  sidebarTitleText: 'Tasks',
  hasSelectedBlock: false,
  activePaneTab: 'unassigned',
  tabUnassigned: 'Planned Tasks (0)',
  tabNotDone: 'Tasks (0)',
  tabDetails: 'Block Details',
  sideSearchQuery: '',
  sidePriorityFilter: 'All',
};

let state: PlannerShellState = { ...DEFAULT_STATE };
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function syncPlannerShellStore(next: PlannerShellState): void {
  state = { ...next };
  notify();
}

export function setPlannerTabLabelsStore(tabUnassigned: string, tabNotDone: string): void {
  if (state.tabUnassigned === tabUnassigned && state.tabNotDone === tabNotDone) return;
  state = { ...state, tabUnassigned, tabNotDone };
  notify();
}

export function setPlannerSideSearchStore(sideSearchQuery: string): void {
  if (state.sideSearchQuery === sideSearchQuery) return;
  state = { ...state, sideSearchQuery };
  notify();
}

export function resetPlannerStore(): void {
  state = { ...DEFAULT_STATE };
  notify();
}

export function usePlannerShellState(): PlannerShellState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}
