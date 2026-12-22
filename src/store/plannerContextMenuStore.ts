import { createExternalStore } from './createExternalStore';
import type { PlannerContextMenuPayload } from '../types/secretary';

export interface PlannerContextMenuState {
  menu: PlannerContextMenuPayload | null;
  revision: number;
}

const DEFAULT_STATE: PlannerContextMenuState = {
  menu: null,
  revision: 0,
};

const store = createExternalStore<PlannerContextMenuState>({ ...DEFAULT_STATE });

export function openPlannerContextMenuStore(payload: PlannerContextMenuPayload): void {
  store.setState((prev) => ({
    menu: {
      anchorX: typeof payload.anchorX === 'number' && Number.isFinite(payload.anchorX) ? payload.anchorX : 8,
      anchorY: typeof payload.anchorY === 'number' && Number.isFinite(payload.anchorY) ? payload.anchorY : 8,
      enableArrowNav: !!payload.enableArrowNav,
      items: Array.isArray(payload.items) ? payload.items : [],
    },
    revision: prev.revision + 1,
  }));
}

export function closePlannerContextMenuStore(): void {
  if (!store.getState().menu) return;
  store.setState((prev) => ({
    menu: null,
    revision: prev.revision + 1,
  }));
}

export function resetPlannerContextMenuStore(): void {
  store.setState({ ...DEFAULT_STATE });
}

export const usePlannerContextMenuState = store.useStore;
