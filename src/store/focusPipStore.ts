import { useSyncExternalStore } from 'react';

export interface FocusPipStoreState {
  active: boolean;
  taskLabel: string;
  secondsRemaining: number;
  isRunning: boolean;
  celebrating: boolean;
}

const DEFAULT_SECONDS = 25 * 60;

let state: FocusPipStoreState = {
  active: false,
  taskLabel: '',
  secondsRemaining: DEFAULT_SECONDS,
  isRunning: false,
  celebrating: false,
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function startFocusPip(taskLabel = '', initialSeconds = DEFAULT_SECONDS): void {
  state = {
    active: true,
    taskLabel: String(taskLabel || ''),
    secondsRemaining: Math.max(0, Math.floor(initialSeconds)),
    isRunning: initialSeconds > 0,
    celebrating: false,
  };
  emit();
}

export function toggleFocusPipRunning(): void {
  if (!state.active) return;
  state = {
    ...state,
    isRunning: !state.isRunning,
  };
  emit();
}

export function tickFocusPip(): void {
  if (!state.active || !state.isRunning || state.secondsRemaining <= 0) return;
  const next = state.secondsRemaining - 1;
  if (next <= 0) {
    state = {
      ...state,
      secondsRemaining: 0,
      isRunning: false,
      celebrating: true,
    };
  } else {
    state = {
      ...state,
      secondsRemaining: next,
    };
  }
  emit();
}

export function triggerFocusPipCelebration(): void {
  state = {
    ...state,
    isRunning: false,
    celebrating: true,
  };
  emit();
}

export function clearFocusPipCelebration(): void {
  if (!state.celebrating) return;
  state = {
    ...state,
    celebrating: false,
  };
  emit();
}

export function stopFocusPip(): void {
  state = {
    ...state,
    active: false,
    isRunning: false,
    celebrating: false,
  };
  emit();
}

export function resetFocusPipStore(): void {
  state = {
    active: false,
    taskLabel: '',
    secondsRemaining: DEFAULT_SECONDS,
    isRunning: false,
    celebrating: false,
  };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): FocusPipStoreState {
  return state;
}

export function useFocusPipState(): FocusPipStoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
