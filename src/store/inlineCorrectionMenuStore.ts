import { useSyncExternalStore } from 'react';
import type { InlineCorrectionMenuBridgeApi, InlineCorrectionMenuPayload } from '../types/secretary';

export interface InlineCorrectionMenuState {
  visible: boolean;
  cardIdx: number;
  annotation: string;
  top: number;
  left: number;
}

const DEFAULT_STATE: InlineCorrectionMenuState = {
  visible: false,
  cardIdx: -1,
  annotation: '',
  top: 0,
  left: 0,
};

let currentState: InlineCorrectionMenuState = { ...DEFAULT_STATE };
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function openInlineCorrectionMenu(payload: InlineCorrectionMenuPayload): void {
  currentState = {
    visible: true,
    cardIdx: Number.isFinite(payload.cardIdx) ? payload.cardIdx : -1,
    annotation: String(payload.annotation || ''),
    top: typeof payload.top === 'number' ? payload.top : 0,
    left: typeof payload.left === 'number' ? payload.left : 0,
  };
  emit();
}

export function closeInlineCorrectionMenu(): void {
  if (!currentState.visible) return;
  currentState = { ...DEFAULT_STATE };
  emit();
}

export function resetInlineCorrectionMenuStore(): void {
  currentState = { ...DEFAULT_STATE };
  emit();
}

export function useInlineCorrectionMenuState(): InlineCorrectionMenuState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => currentState,
    () => currentState,
  );
}

export const inlineCorrectionMenuStoreBridge: InlineCorrectionMenuBridgeApi = {
  open: openInlineCorrectionMenu,
  close: closeInlineCorrectionMenu,
};
