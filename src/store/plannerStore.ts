import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type {
  PlannerBridgeApi,
  PlannerGridState,
  PlannerInspectorState,
  PlannerShellState,
  PlannerSideTodoItem,
} from '../types/secretary';

const DEFAULT_SHELL_STATE: PlannerShellState = {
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

const DEFAULT_GRID_STATE: PlannerGridState = {
  weekTitle: { mode: 'empty', text: '' },
  days: [],
};

let shellState: PlannerShellState = { ...DEFAULT_SHELL_STATE };
let unassignedTodosState: PlannerSideTodoItem[] = [];
let notDoneTodosState: PlannerSideTodoItem[] = [];
let inspectorState: PlannerInspectorState | null = null;
let gridState: PlannerGridState = { ...DEFAULT_GRID_STATE };

const shellListeners = new Set<() => void>();
const unassignedListeners = new Set<() => void>();
const notDoneListeners = new Set<() => void>();
const inspectorListeners = new Set<() => void>();
const gridListeners = new Set<() => void>();

function notify(listeners: Set<() => void>): void {
  listeners.forEach((listener) => listener());
}

export function syncPlannerShellStore(next: PlannerShellState): void {
  shellState = { ...next };
  notify(shellListeners);
}

export function setPlannerTabLabelsStore(tabUnassigned: string, tabNotDone: string): void {
  if (shellState.tabUnassigned === tabUnassigned && shellState.tabNotDone === tabNotDone) return;
  shellState = { ...shellState, tabUnassigned, tabNotDone };
  notify(shellListeners);
}

export function setPlannerSideSearchStore(sideSearchQuery: string): void {
  if (shellState.sideSearchQuery === sideSearchQuery) return;
  shellState = { ...shellState, sideSearchQuery };
  notify(shellListeners);
}

export function syncPlannerUnassignedTodosStore(items: PlannerSideTodoItem[]): void {
  unassignedTodosState = Array.isArray(items) ? items : [];
  notify(unassignedListeners);
}

export function syncPlannerNotDoneTodosStore(items: PlannerSideTodoItem[]): void {
  notDoneTodosState = Array.isArray(items) ? items : [];
  notify(notDoneListeners);
}

export function syncPlannerInspectorStore(next: PlannerInspectorState | null): void {
  inspectorState = next;
  notify(inspectorListeners);
}

export function syncPlannerGridStore(next: PlannerGridState): void {
  gridState = next;
  notify(gridListeners);
}

export function resetPlannerStore(): void {
  shellState = { ...DEFAULT_SHELL_STATE };
  unassignedTodosState = [];
  notDoneTodosState = [];
  inspectorState = null;
  gridState = { ...DEFAULT_GRID_STATE };
  notify(shellListeners);
  notify(unassignedListeners);
  notify(notDoneListeners);
  notify(inspectorListeners);
  notify(gridListeners);
}

export function usePlannerShellState(): PlannerShellState {
  return useSyncExternalStore(
    (listener) => {
      shellListeners.add(listener);
      return () => shellListeners.delete(listener);
    },
    () => shellState,
    () => shellState,
  );
}

export function usePlannerUnassignedTodos(): PlannerSideTodoItem[] {
  return useSyncExternalStore(
    (listener) => {
      unassignedListeners.add(listener);
      return () => unassignedListeners.delete(listener);
    },
    () => unassignedTodosState,
    () => unassignedTodosState,
  );
}

export function usePlannerNotDoneTodos(): PlannerSideTodoItem[] {
  return useSyncExternalStore(
    (listener) => {
      notDoneListeners.add(listener);
      return () => notDoneListeners.delete(listener);
    },
    () => notDoneTodosState,
    () => notDoneTodosState,
  );
}

export function usePlannerInspectorState(): PlannerInspectorState | null {
  return useSyncExternalStore(
    (listener) => {
      inspectorListeners.add(listener);
      return () => inspectorListeners.delete(listener);
    },
    () => inspectorState,
    () => inspectorState,
  );
}

export function usePlannerGridState(): PlannerGridState {
  return useSyncExternalStore(
    (listener) => {
      gridListeners.add(listener);
      return () => gridListeners.delete(listener);
    },
    () => gridState,
    () => gridState,
  );
}

function withFlush<T extends unknown[]>(fn: (...args: T) => void): (...args: T) => void {
  return (...args: T): void => {
    try {
      flushSync(() => {
        fn(...args);
      });
    } catch {
      fn(...args);
    }
  };
}

export const plannerStoreBridge: PlannerBridgeApi = {
  syncShell: withFlush(syncPlannerShellStore),
  setTabLabels: setPlannerTabLabelsStore,
  setSideSearchQuery: setPlannerSideSearchStore,
  syncUnassignedTodos: withFlush(syncPlannerUnassignedTodosStore),
  syncNotDoneTodos: withFlush(syncPlannerNotDoneTodosStore),
  syncInspector: withFlush(syncPlannerInspectorStore),
  syncGrid: withFlush(syncPlannerGridStore),
};
