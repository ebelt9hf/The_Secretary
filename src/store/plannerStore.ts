import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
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

const shellStore = createExternalStore<PlannerShellState>({ ...DEFAULT_SHELL_STATE });
const unassignedStore = createExternalStore<{ items: PlannerSideTodoItem[] }>({ items: [] });
const notDoneStore = createExternalStore<{ items: PlannerSideTodoItem[] }>({ items: [] });
const inspectorStore = createExternalStore<{ value: PlannerInspectorState | null }>({ value: null });
const gridStore = createExternalStore<PlannerGridState>({ ...DEFAULT_GRID_STATE });

export function syncPlannerShellStore(next: PlannerShellState): void {
  shellStore.setState({ ...next });
}

export function setPlannerTabLabelsStore(tabUnassigned: string, tabNotDone: string): void {
  const prev = shellStore.getState();
  if (prev.tabUnassigned === tabUnassigned && prev.tabNotDone === tabNotDone) return;
  shellStore.patchState({ tabUnassigned, tabNotDone });
}

export function setPlannerSideSearchStore(sideSearchQuery: string): void {
  if (shellStore.getState().sideSearchQuery === sideSearchQuery) return;
  shellStore.patchState({ sideSearchQuery });
}

export function syncPlannerUnassignedTodosStore(items: PlannerSideTodoItem[]): void {
  unassignedStore.setState({ items: Array.isArray(items) ? items : [] });
}

export function syncPlannerNotDoneTodosStore(items: PlannerSideTodoItem[]): void {
  notDoneStore.setState({ items: Array.isArray(items) ? items : [] });
}

export function syncPlannerInspectorStore(next: PlannerInspectorState | null): void {
  inspectorStore.setState({ value: next });
}

export function syncPlannerGridStore(next: PlannerGridState): void {
  gridStore.setState(next);
}

export function resetPlannerStore(): void {
  shellStore.setState({ ...DEFAULT_SHELL_STATE });
  unassignedStore.setState({ items: [] });
  notDoneStore.setState({ items: [] });
  inspectorStore.setState({ value: null });
  gridStore.setState({ ...DEFAULT_GRID_STATE });
}

export const usePlannerShellState = shellStore.useStore;
export const usePlannerUnassignedTodos = (): PlannerSideTodoItem[] => unassignedStore.useSelector((s) => s.items);
export const usePlannerNotDoneTodos = (): PlannerSideTodoItem[] => notDoneStore.useSelector((s) => s.items);
export const usePlannerInspectorState = (): PlannerInspectorState | null => inspectorStore.useSelector((s) => s.value);
export const usePlannerGridState = gridStore.useStore;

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
