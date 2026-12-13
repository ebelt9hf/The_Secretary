import { useSyncExternalStore } from 'react';
import type {
  DailyReviewMeetingSummaryItem,
  DailyReviewNextMode,
  DailyReviewStashItem,
  DailyReviewStep5SuggestionsState,
  DailyReviewTourStep,
  DailyReviewWorkstreamUpdateItem,
} from '../types/secretary';

export interface DailyReviewFooterState {
  stepNum: number;
  prevDisabled: boolean;
  nextDisabled: boolean;
  nextMode: DailyReviewNextMode;
  regenWrapVisible: boolean;
  regenBtnVisible: boolean;
  regenPopoverOpen: boolean;
  regenContext: string;
  regenSuggestWorkstreams: boolean;
}

export interface DailyReviewGuidedTourState {
  open: boolean;
  stepIndex: number;
  steps: DailyReviewTourStep[];
  onFinish?: () => void;
}

const DEFAULT_STATE: DailyReviewFooterState = {
  stepNum: 1,
  prevDisabled: true,
  nextDisabled: false,
  nextMode: 'next',
  regenWrapVisible: false,
  regenBtnVisible: true,
  regenPopoverOpen: false,
  regenContext: '',
  regenSuggestWorkstreams: true,
};

const DEFAULT_GUIDED_TOUR_STATE: DailyReviewGuidedTourState = {
  open: false,
  stepIndex: 0,
  steps: [],
};

let state: DailyReviewFooterState = { ...DEFAULT_STATE };
let guidedTourState: DailyReviewGuidedTourState = { ...DEFAULT_GUIDED_TOUR_STATE };
let step5WorkstreamUpdates: DailyReviewWorkstreamUpdateItem[] | null = null;
let step5MeetingSummaries: DailyReviewMeetingSummaryItem[] | null = null;
let step1StashItems: DailyReviewStashItem[] | null = null;
let step5Suggestions: DailyReviewStep5SuggestionsState | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function setDrStepStore(stepNum: number): void {
  state = {
    ...state,
    stepNum,
    prevDisabled: stepNum === 1,
    nextDisabled: false,
    regenWrapVisible: stepNum === 5 ? state.regenWrapVisible : false,
    regenPopoverOpen: stepNum === 5 ? state.regenPopoverOpen : false,
  };
  notify();
}

export function setDrButtonsDisabledStore(prevDisabled: boolean, nextDisabled: boolean): void {
  if (state.prevDisabled === prevDisabled && state.nextDisabled === nextDisabled) return;
  state = { ...state, prevDisabled, nextDisabled };
  notify();
}

export function setDrNextModeStore(nextMode: DailyReviewNextMode): void {
  if (state.nextMode === nextMode) return;
  state = { ...state, nextMode };
  notify();
}

export function setDrRegenVisibilityStore(
  regenWrapVisible: boolean,
  regenBtnVisible?: boolean,
): void {
  state = {
    ...state,
    regenWrapVisible,
    regenBtnVisible: regenBtnVisible === undefined ? state.regenBtnVisible : regenBtnVisible,
    regenPopoverOpen: regenWrapVisible ? state.regenPopoverOpen : false,
  };
  notify();
}

export function setDrRegenPopoverOpenStore(regenPopoverOpen: boolean, clearContext = false): void {
  state = {
    ...state,
    regenPopoverOpen,
    regenContext: clearContext ? '' : state.regenContext,
  };
  notify();
}

export function setDrRegenContextStore(regenContext: string): void {
  if (state.regenContext === regenContext) return;
  state = { ...state, regenContext };
  notify();
}

export function setDrRegenSuggestWorkstreamsStore(regenSuggestWorkstreams: boolean): void {
  if (state.regenSuggestWorkstreams === regenSuggestWorkstreams) return;
  state = { ...state, regenSuggestWorkstreams };
  notify();
}

export function getDrRegenContextValue(): string {
  return state.regenContext.trim();
}

export function getDrRegenSuggestWorkstreamsValue(): boolean {
  return state.regenSuggestWorkstreams;
}

export function openDrGuidedTourStore(
  steps: DailyReviewTourStep[],
  onFinish?: () => void,
): void {
  guidedTourState = {
    open: Array.isArray(steps) && steps.length > 0,
    stepIndex: 0,
    steps: Array.isArray(steps) ? [...steps] : [],
    onFinish,
  };
  notify();
}

export function setDrGuidedTourStepStore(stepIndex: number): void {
  if (!guidedTourState.open || guidedTourState.steps.length === 0) return;
  const clamped = Math.max(0, Math.min(guidedTourState.steps.length - 1, stepIndex));
  if (guidedTourState.stepIndex === clamped) return;
  guidedTourState = {
    ...guidedTourState,
    stepIndex: clamped,
  };
  notify();
}

export function closeDrGuidedTourStore(): void {
  if (!guidedTourState.open) return;
  guidedTourState = { ...DEFAULT_GUIDED_TOUR_STATE };
  notify();
}

export function syncDrStep5WorkstreamUpdatesStore(
  items: DailyReviewWorkstreamUpdateItem[],
): void {
  step5WorkstreamUpdates = Array.isArray(items) ? [...items] : [];
  notify();
}

export function syncDrStep5MeetingSummariesStore(
  items: DailyReviewMeetingSummaryItem[],
): void {
  step5MeetingSummaries = Array.isArray(items) ? [...items] : [];
  notify();
}

export function syncDrStep1StashItemsStore(items: DailyReviewStashItem[]): void {
  step1StashItems = Array.isArray(items) ? [...items] : [];
  notify();
}

export function syncDrStep5SuggestionsStore(
  next: DailyReviewStep5SuggestionsState | null,
): void {
  step5Suggestions = next
    ? {
        mode: next.mode,
        showWorkstreams: Boolean(next.showWorkstreams),
        suggestedWorkstreams: Array.isArray(next.suggestedWorkstreams)
          ? [...next.suggestedWorkstreams]
          : [],
        suggestions: Array.isArray(next.suggestions) ? [...next.suggestions] : [],
      }
    : null;
  notify();
}

export function resetDailyReviewStore(): void {
  state = { ...DEFAULT_STATE };
  guidedTourState = { ...DEFAULT_GUIDED_TOUR_STATE };
  step5WorkstreamUpdates = null;
  step5MeetingSummaries = null;
  step1StashItems = null;
  step5Suggestions = null;
  notify();
}

export function useDailyReviewFooterState(): DailyReviewFooterState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

export function useDailyReviewGuidedTourState(): DailyReviewGuidedTourState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => guidedTourState,
    () => guidedTourState,
  );
}

export function useDrStep5WorkstreamUpdates(): DailyReviewWorkstreamUpdateItem[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step5WorkstreamUpdates,
    () => step5WorkstreamUpdates,
  );
}

export function useDrStep5MeetingSummaries(): DailyReviewMeetingSummaryItem[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step5MeetingSummaries,
    () => step5MeetingSummaries,
  );
}

export function useDrStep1StashItems(): DailyReviewStashItem[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step1StashItems,
    () => step1StashItems,
  );
}

export function useDrStep5Suggestions(): DailyReviewStep5SuggestionsState | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step5Suggestions,
    () => step5Suggestions,
  );
}
