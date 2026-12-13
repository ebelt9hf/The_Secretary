import { useSyncExternalStore } from 'react';
import type { PlannerContextMenuPayload } from '../types/secretary';

export interface PlannerContextMenuState {
  menu: PlannerContextMenuPayload | null;
  revision: number;
}

const DEFAULT_STATE: PlannerContextMenuState = {
  menu: null,
  revision: 0,
};

let currentState: PlannerContextMenuState = { ...DEFAULT_STATE };
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function openPlannerContextMenuStore(payload: PlannerContextMenuPayload): void {
  currentState = {
    menu: {
      anchorX: typeof payload.anchorX === 'number' && Number.isFinite(payload.anchorX) ? payload.anchorX : 8,
      anchorY: typeof payload.anchorY === 'number' && Number.isFinite(payload.anchorY) ? payload.anchorY : 8,
      enableArrowNav: !!payload.enableArrowNav,
      items: Array.isArray(payload.items) ? payload.items : [],
    },
    revision: currentState.revision + 1,
  };
  emit();
}

export function closePlannerContextMenuStore(): void {
  if (!currentState.menu) return;
  currentState = {
    menu: null,
    revision: currentState.revision + 1,
  };
  emit();
}

export function resetPlannerContextMenuStore(): void {
  currentState = { ...DEFAULT_STATE };
  emit();
}

export function usePlannerContextMenuState(): PlannerContextMenuState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => currentState,
    () => currentState,
  );
}
