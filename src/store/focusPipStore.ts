import { createExternalStore } from './createExternalStore';

export interface FocusPipStoreState {
  active: boolean;
  taskLabel: string;
  secondsRemaining: number;
  isRunning: boolean;
  celebrating: boolean;
}

const DEFAULT_SECONDS = 25 * 60;

const store = createExternalStore<FocusPipStoreState>({
  active: false,
  taskLabel: '',
  secondsRemaining: DEFAULT_SECONDS,
  isRunning: false,
  celebrating: false,
});

export function startFocusPip(taskLabel = '', initialSeconds = DEFAULT_SECONDS): void {
  store.setState({
    active: true,
    taskLabel: String(taskLabel || ''),
    secondsRemaining: Math.max(0, Math.floor(initialSeconds)),
    isRunning: initialSeconds > 0,
    celebrating: false,
  });
}

export function toggleFocusPipRunning(): void {
  const prev = store.getState();
  if (!prev.active) return;
  store.patchState({ isRunning: !prev.isRunning });
}

export function tickFocusPip(): void {
  const prev = store.getState();
  if (!prev.active || !prev.isRunning || prev.secondsRemaining <= 0) return;
  const next = prev.secondsRemaining - 1;
  if (next <= 0) {
    store.patchState({ secondsRemaining: 0, isRunning: false, celebrating: true });
  } else {
    store.patchState({ secondsRemaining: next });
  }
}

export function triggerFocusPipCelebration(): void {
  store.patchState({ isRunning: false, celebrating: true });
}

export function clearFocusPipCelebration(): void {
  if (!store.getState().celebrating) return;
  store.patchState({ celebrating: false });
}

export function stopFocusPip(): void {
  store.patchState({ active: false, isRunning: false, celebrating: false });
}

export function resetFocusPipStore(): void {
  store.setState({
    active: false,
    taskLabel: '',
    secondsRemaining: DEFAULT_SECONDS,
    isRunning: false,
    celebrating: false,
  });
}

export const useFocusPipState = store.useStore;
