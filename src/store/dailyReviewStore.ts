import { useSyncExternalStore } from 'react';
import type { DailyReviewNextMode } from '../types/secretary';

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

let state: DailyReviewFooterState = { ...DEFAULT_STATE };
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

export function resetDailyReviewStore(): void {
  state = { ...DEFAULT_STATE };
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
