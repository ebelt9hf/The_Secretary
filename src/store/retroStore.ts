import { useSyncExternalStore } from 'react';

export interface RetroStoreState {
  selectedDateMs: number;
  refreshTick: number;
  isWeekNavigation: boolean;
}

let state: RetroStoreState = {
  selectedDateMs: Date.now(),
  refreshTick: 0,
  isWeekNavigation: false,
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function navigateRetroWeekStore(offsetDays: number): void {
  const nextDate = offsetDays === 0 ? new Date() : new Date(state.selectedDateMs);
  if (offsetDays !== 0) {
    nextDate.setDate(nextDate.getDate() + offsetDays);
  }
  state = {
    selectedDateMs: nextDate.getTime(),
    refreshTick: state.refreshTick + 1,
    isWeekNavigation: true,
  };
  emit();
}

export function requestRetroRefresh(options?: { isWeekNavigation?: boolean }): void {
  state = {
    ...state,
    refreshTick: state.refreshTick + 1,
    isWeekNavigation: Boolean(options?.isWeekNavigation),
  };
  emit();
}

export function setRetroDateStore(date: Date): void {
  state = {
    selectedDateMs: date.getTime(),
    refreshTick: state.refreshTick + 1,
    isWeekNavigation: false,
  };
  emit();
}

export function resetRetroStore(baseDate = new Date()): void {
  state = {
    selectedDateMs: baseDate.getTime(),
    refreshTick: 0,
    isWeekNavigation: false,
  };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): RetroStoreState {
  return state;
}

export function useRetroStore(): RetroStoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
