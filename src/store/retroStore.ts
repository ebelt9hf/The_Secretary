import { createExternalStore } from './createExternalStore';

export interface RetroStoreState {
  selectedDateMs: number;
  refreshTick: number;
  isWeekNavigation: boolean;
}

const store = createExternalStore<RetroStoreState>({
  selectedDateMs: Date.now(),
  refreshTick: 0,
  isWeekNavigation: false,
});

export function navigateRetroWeekStore(offsetDays: number): void {
  store.setState((prev) => {
    const nextDate = offsetDays === 0 ? new Date() : new Date(prev.selectedDateMs);
    if (offsetDays !== 0) {
      nextDate.setDate(nextDate.getDate() + offsetDays);
    }
    return {
      selectedDateMs: nextDate.getTime(),
      refreshTick: prev.refreshTick + 1,
      isWeekNavigation: true,
    };
  });
}

export function requestRetroRefresh(options?: { isWeekNavigation?: boolean }): void {
  store.setState((prev) => ({
    ...prev,
    refreshTick: prev.refreshTick + 1,
    isWeekNavigation: Boolean(options?.isWeekNavigation),
  }));
}

export function setRetroDateStore(date: Date): void {
  store.setState((prev) => ({
    selectedDateMs: date.getTime(),
    refreshTick: prev.refreshTick + 1,
    isWeekNavigation: false,
  }));
}

export function resetRetroStore(baseDate = new Date()): void {
  store.setState({
    selectedDateMs: baseDate.getTime(),
    refreshTick: 0,
    isWeekNavigation: false,
  });
}

export const useRetroStore = store.useStore;
