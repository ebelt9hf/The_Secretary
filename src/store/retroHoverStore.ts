import { createExternalStore } from './createExternalStore';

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

const store = createExternalStore<RetroHoverState>({ ...INITIAL_STATE });

export function showRetroHover(payload: RetroHoverPayload): void {
  store.setState({
    visible: true,
    top: payload.top,
    left: payload.left,
    todayStr: String(payload.todayStr || ''),
    unreviewedCount: Number(payload.unreviewedCount || 0),
    estimateMinutes:
      typeof payload.estimateMinutes === 'number' ? payload.estimateMinutes : null,
  });
}

export function hideRetroHover(): void {
  if (!store.getState().visible) return;
  store.patchState({ visible: false });
}

let retroTabButtonEl: HTMLButtonElement | null = null;

export function registerRetroTabButton(el: HTMLButtonElement | null): void {
  retroTabButtonEl = el;
}

export function getRetroTabButton(): HTMLButtonElement | null {
  return retroTabButtonEl;
}

export function resetRetroHoverStore(): void {
  retroTabButtonEl = null;
  store.setState({ ...INITIAL_STATE });
}

export const useRetroHoverState = store.useStore;
