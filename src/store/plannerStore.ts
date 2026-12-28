import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
import type {
  PlannerBridgeApi,
  PlannerCreationPreview,
  PlannerCurrentTimeState,
  PlannerDropPreview,
  PlannerFocusEventRequest,
  PlannerGridState,
  PlannerInspectorState,
  PlannerScrollRequest,
  PlannerShellState,
  PlannerSideTodoItem,
  PlannerSwipeAnim,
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
const hudStore = createExternalStore<{ visible: boolean }>({ visible: false });
const creationPreviewStore = createExternalStore<{ value: PlannerCreationPreview | null }>({ value: null });
const dropPreviewStore = createExternalStore<{ value: PlannerDropPreview | null }>({ value: null });
const currentTimeStore = createExternalStore<{ value: PlannerCurrentTimeState | null }>({ value: null });
const scrollRequestStore = createExternalStore<{ value: PlannerScrollRequest | null }>({ value: null });
const swipeAnimStore = createExternalStore<{ value: PlannerSwipeAnim | null }>({ value: null });
const focusEventStore = createExternalStore<{ value: PlannerFocusEventRequest | null }>({ value: null });
const panelMetricsStore = createExternalStore<{ width: number }>({ width: 0 });
const embeddedInDailyReviewStore = createExternalStore<{ value: boolean }>({ value: false });
const dissolvingEventIdsStore = createExternalStore<{ ids: ReadonlySet<string> }>({ ids: new Set() });
const plannerEventCardElements = new Map<string, HTMLElement>();
let plannerPanelElement: HTMLDivElement | null = null;
let plannerMoreButtonElement: HTMLButtonElement | null = null;
let _seq = 1;

export function registerPlannerPanelElement(el: HTMLDivElement | null): void {
  plannerPanelElement = el;
}

export function getPlannerPanelElement(): HTMLDivElement | null {
  return plannerPanelElement;
}

export function registerPlannerMoreButtonElement(el: HTMLButtonElement | null): void {
  plannerMoreButtonElement = el;
}

export function getPlannerMoreButtonElement(): HTMLButtonElement | null {
  return plannerMoreButtonElement;
}

export function registerPlannerEventCardElement(id: string, el: HTMLElement | null): void {
  if (!id) return;
  if (el) plannerEventCardElements.set(id, el);
  else plannerEventCardElements.delete(id);
}

export function getPlannerEventCardElement(id: string): HTMLElement | null {
  return id ? (plannerEventCardElements.get(id) ?? null) : null;
}

export function addDissolvingPlannerEventId(id: string): void {
  if (!id) return;
  const prev = dissolvingEventIdsStore.getState().ids;
  if (prev.has(id)) return;
  const next = new Set(prev);
  next.add(id);
  try {
    flushSync(() => dissolvingEventIdsStore.setState({ ids: next }));
  } catch {
    dissolvingEventIdsStore.setState({ ids: next });
  }
}

export function removeDissolvingPlannerEventId(id: string): void {
  if (!id) return;
  const prev = dissolvingEventIdsStore.getState().ids;
  if (!prev.has(id)) return;
  const next = new Set(prev);
  next.delete(id);
  dissolvingEventIdsStore.setState({ ids: next });
}

export function setPlannerEmbeddedInDailyReview(embedded: boolean): void {
  if (embeddedInDailyReviewStore.getState().value === embedded) return;
  embeddedInDailyReviewStore.setState({ value: embedded });
}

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

export function setPlannerPaneWidthStore(paneWidth: number): void {
  if (shellStore.getState().paneWidth === paneWidth) return;
  shellStore.patchState({ paneWidth });
}

export function setPlannerPanelWidthStore(width: number): void {
  if (panelMetricsStore.getState().width === width) return;
  panelMetricsStore.setState({ width });
}

export function getPlannerPanelWidthStore(): number {
  return panelMetricsStore.getState().width;
}

export function setPlannerHudVisibleStore(visible: boolean): void {
  if (hudStore.getState().visible === visible) return;
  hudStore.setState({ visible });
}

export function setPlannerCreationPreviewStore(value: PlannerCreationPreview | null): void {
  creationPreviewStore.setState({ value });
}

export function setPlannerDropPreviewStore(value: PlannerDropPreview | null): void {
  const prev = dropPreviewStore.getState().value;
  if (
    prev === value ||
    (prev &&
      value &&
      prev.dateStr === value.dateStr &&
      prev.topPx === value.topPx &&
      prev.heightPx === value.heightPx)
  ) {
    return;
  }
  dropPreviewStore.setState({ value });
}

export function setPlannerCurrentTimeStore(value: PlannerCurrentTimeState | null): void {
  currentTimeStore.setState({ value });
}

export function requestPlannerInitialScrollStore(workStartMin: number, focusDateStr: string): void {
  scrollRequestStore.setState({ value: { workStartMin, focusDateStr, seq: _seq++ } });
}

export function triggerPlannerSwipeAnimStore(direction: 'next' | 'prev'): void {
  swipeAnimStore.setState({ value: { direction, seq: _seq++ } });
}

export function clearPlannerSwipeAnimStore(): void {
  if (swipeAnimStore.getState().value === null) return;
  swipeAnimStore.setState({ value: null });
}

export function requestPlannerFocusEventStore(eventId: string): void {
  focusEventStore.setState({ value: { eventId, seq: _seq++ } });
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

export function getPlannerWeekTitleText(): string {
  const wt = gridStore.getState().weekTitle;
  if (!wt || wt.mode === 'empty') return '';
  if (wt.mode === 'range' && wt.weekNum !== undefined) {
    return `${wt.text} W${wt.weekNum}`;
  }
  return wt.text || '';
}

export function resetPlannerStore(): void {
  shellStore.setState({ ...DEFAULT_SHELL_STATE });
  unassignedStore.setState({ items: [] });
  notDoneStore.setState({ items: [] });
  inspectorStore.setState({ value: null });
  gridStore.setState({ ...DEFAULT_GRID_STATE });
  hudStore.setState({ visible: false });
  creationPreviewStore.setState({ value: null });
  dropPreviewStore.setState({ value: null });
  currentTimeStore.setState({ value: null });
  scrollRequestStore.setState({ value: null });
  swipeAnimStore.setState({ value: null });
  focusEventStore.setState({ value: null });
  panelMetricsStore.setState({ width: 0 });
  embeddedInDailyReviewStore.setState({ value: false });
  dissolvingEventIdsStore.setState({ ids: new Set() });
  plannerEventCardElements.clear();
  plannerPanelElement = null;
  plannerMoreButtonElement = null;
}

export const usePlannerShellState = shellStore.useStore;
export const usePlannerEmbeddedInDailyReview = (): boolean => embeddedInDailyReviewStore.useSelector((s) => s.value);
export const useDissolvingPlannerEventIds = (): ReadonlySet<string> =>
  dissolvingEventIdsStore.useSelector((s) => s.ids);
export const usePlannerUnassignedTodos = (): PlannerSideTodoItem[] => unassignedStore.useSelector((s) => s.items);
export const usePlannerNotDoneTodos = (): PlannerSideTodoItem[] => notDoneStore.useSelector((s) => s.items);
export const usePlannerInspectorState = (): PlannerInspectorState | null => inspectorStore.useSelector((s) => s.value);
export const usePlannerGridState = gridStore.useStore;
export const usePlannerHudVisible = (): boolean => hudStore.useSelector((s) => s.visible);
export const usePlannerCreationPreview = (): PlannerCreationPreview | null => creationPreviewStore.useSelector((s) => s.value);
export const usePlannerDropPreview = (): PlannerDropPreview | null => dropPreviewStore.useSelector((s) => s.value);
export const usePlannerCurrentTime = (): PlannerCurrentTimeState | null => currentTimeStore.useSelector((s) => s.value);
export const usePlannerScrollRequest = (): PlannerScrollRequest | null => scrollRequestStore.useSelector((s) => s.value);
export const usePlannerSwipeAnim = (): PlannerSwipeAnim | null => swipeAnimStore.useSelector((s) => s.value);
export const usePlannerFocusEventRequest = (): PlannerFocusEventRequest | null => focusEventStore.useSelector((s) => s.value);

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
  setHudVisible: withFlush(setPlannerHudVisibleStore),
  setCreationPreview: setPlannerCreationPreviewStore,
  setDropPreview: withFlush(setPlannerDropPreviewStore),
  setCurrentTime: withFlush(setPlannerCurrentTimeStore),
  requestInitialScroll: requestPlannerInitialScrollStore,
  triggerSwipeAnim: withFlush(triggerPlannerSwipeAnimStore),
  requestFocusEvent: requestPlannerFocusEventStore,
  setPaneWidth: setPlannerPaneWidthStore,
};
