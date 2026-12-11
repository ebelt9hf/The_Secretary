import { useSyncExternalStore } from 'react';

export interface ToastState {
  id: number;
  visible: boolean;
  message: string;
  isError: boolean;
  actionLabel?: string;
  actionFn?: () => unknown | Promise<unknown>;
}

const INITIAL_STATE: ToastState = {
  id: 0,
  visible: false,
  message: '',
  isError: false,
};

let currentState: ToastState = { ...INITIAL_STATE };
let timer: ReturnType<typeof setTimeout> | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function clearPendingTimer(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

export function showToast(msg: string, isError = false, duration = 3000): void {
  clearPendingTimer();
  currentState = {
    id: nextId++,
    visible: true,
    message: String(msg ?? ''),
    isError: Boolean(isError),
  };
  emit();
  if (duration > 0) {
    timer = setTimeout(() => {
      dismissToast();
    }, duration);
  }
}

export function showToastAction(
  msg: string,
  actionLabel: string,
  actionFn: () => unknown | Promise<unknown>,
  duration = 7000,
): void {
  clearPendingTimer();
  currentState = {
    id: nextId++,
    visible: true,
    message: String(msg ?? ''),
    isError: false,
    actionLabel: String(actionLabel ?? ''),
    actionFn,
  };
  emit();
  if (duration > 0) {
    timer = setTimeout(() => {
      dismissToast();
    }, duration);
  }
}

export function dismissToast(): void {
  clearPendingTimer();
  if (!currentState.visible) return;
  currentState = {
    ...currentState,
    visible: false,
  };
  emit();
}

export function resetToastStore(): void {
  clearPendingTimer();
  currentState = { ...INITIAL_STATE };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ToastState {
  return currentState;
}

export function useToastState(): ToastState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
