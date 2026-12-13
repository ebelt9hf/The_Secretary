import { useSyncExternalStore } from 'react';

export interface RetroHoverPayload {
  top: number;
  left: number;
  todayStr: string;
  unreviewedCount: number;
  estimateMinutes: number | null;
}

export interface RetroHoverState extends RetroHoverPayload {
  visible: boolean;
}

const INITIAL_STATE: RetroHoverState = {
  visible: false,
  top: 0,
  left: 0,
  todayStr: '',
  unreviewedCount: 0,
  estimateMinutes: null,
};

let currentState: RetroHoverState = { ...INITIAL_STATE };
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function showRetroHover(payload: RetroHoverPayload): void {
  currentState = {
    visible: true,
    top: payload.top,
    left: payload.left,
    todayStr: String(payload.todayStr || ''),
    unreviewedCount: Number(payload.unreviewedCount || 0),
    estimateMinutes:
      typeof payload.estimateMinutes === 'number' ? payload.estimateMinutes : null,
  };
  emit();
}

export function hideRetroHover(): void {
  if (!currentState.visible) return;
  currentState = {
    ...currentState,
    visible: false,
  };
  emit();
}

export function resetRetroHoverStore(): void {
  currentState = { ...INITIAL_STATE };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): RetroHoverState {
  return currentState;
}

export function useRetroHoverState(): RetroHoverState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
