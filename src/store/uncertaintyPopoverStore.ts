import { createExternalStore } from './createExternalStore';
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

const store = createExternalStore<UncertaintyPopoverState>({ ...DEFAULT_STATE });
let hideTimer: number | null = null;
let popoverElement: HTMLDivElement | null = null;

export function registerUncertaintyPopoverElement(el: HTMLDivElement | null): void {
  popoverElement = el;
}

export function getUncertaintyPopoverElement(): HTMLDivElement | null {
  return popoverElement;
}

export function cancelUncertaintyPopoverHide(): void {
  if (hideTimer !== null) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }
}

export function openUncertaintyPopover(payload: UncertaintyPopoverPayload): void {
  cancelUncertaintyPopoverHide();
  store.setState({
    visible: true,
    reason: String(payload?.reason || ''),
    originalText: String(payload?.originalText || ''),
    top: typeof payload?.top === 'number' ? payload.top : 0,
    left: typeof payload?.left === 'number' ? payload.left : 0,
  });
}

export function closeUncertaintyPopover(): void {
  cancelUncertaintyPopoverHide();
  if (!store.getState().visible) return;
  store.patchState({ visible: false });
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
  popoverElement = null;
  store.setState({ ...DEFAULT_STATE });
}

export const useUncertaintyPopoverState = store.useStore;

export const uncertaintyPopoverStoreBridge: UncertaintyPopoverBridgeApi = {
  show: openUncertaintyPopover,
  hide: closeUncertaintyPopover,
  scheduleHide: scheduleUncertaintyPopoverHide,
  cancelHide: cancelUncertaintyPopoverHide,
};
