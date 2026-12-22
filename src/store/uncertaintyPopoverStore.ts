import { useSyncExternalStore } from 'react';
import type { UncertaintyPopoverBridgeApi, UncertaintyPopoverPayload } from '../types/secretary';

export interface UncertaintyPopoverState {
  visible: boolean;
  reason: string;
  originalText: string;
  top: number;
  left: number;
}

const DEFAULT_STATE: UncertaintyPopoverState = {
  visible: false,
  reason: '',
  originalText: '',
  top: 0,
  left: 0,
};

let currentState: UncertaintyPopoverState = { ...DEFAULT_STATE };
let hideTimer: number | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function cancelUncertaintyPopoverHide(): void {
  if (hideTimer !== null) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }
}

export function openUncertaintyPopover(payload: UncertaintyPopoverPayload): void {
  cancelUncertaintyPopoverHide();
  currentState = {
    visible: true,
    reason: String(payload?.reason || ''),
    originalText: String(payload?.originalText || ''),
    top: typeof payload?.top === 'number' ? payload.top : 0,
    left: typeof payload?.left === 'number' ? payload.left : 0,
  };
  emit();
}

export function closeUncertaintyPopover(): void {
  cancelUncertaintyPopoverHide();
  if (!currentState.visible) return;
  currentState = {
    ...currentState,
    visible: false,
  };
  emit();
}

export function scheduleUncertaintyPopoverHide(delayMs = 250): void {
  cancelUncertaintyPopoverHide();
  hideTimer = window.setTimeout(() => {
    hideTimer = null;
    closeUncertaintyPopover();
  }, delayMs);
}

export function resetUncertaintyPopoverStore(): void {
  cancelUncertaintyPopoverHide();
  currentState = { ...DEFAULT_STATE };
  emit();
}

export function useUncertaintyPopoverState(): UncertaintyPopoverState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => currentState,
    () => currentState,
  );
}

export const uncertaintyPopoverStoreBridge: UncertaintyPopoverBridgeApi = {
  show: openUncertaintyPopover,
  hide: closeUncertaintyPopover,
  scheduleHide: scheduleUncertaintyPopoverHide,
  cancelHide: cancelUncertaintyPopoverHide,
};
