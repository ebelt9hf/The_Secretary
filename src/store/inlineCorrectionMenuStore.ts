import { createExternalStore } from './createExternalStore';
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

const store = createExternalStore<InlineCorrectionMenuState>({ ...DEFAULT_STATE });

export function openInlineCorrectionMenu(payload: InlineCorrectionMenuPayload): void {
  store.setState({
    visible: true,
    cardIdx: Number.isFinite(payload.cardIdx) ? payload.cardIdx : -1,
    annotation: String(payload.annotation || ''),
    top: typeof payload.top === 'number' ? payload.top : 0,
    left: typeof payload.left === 'number' ? payload.left : 0,
  });
}

export function closeInlineCorrectionMenu(): void {
  if (!store.getState().visible) return;
  store.setState({ ...DEFAULT_STATE });
}

export function resetInlineCorrectionMenuStore(): void {
  store.setState({ ...DEFAULT_STATE });
}

export const useInlineCorrectionMenuState = store.useStore;

export const inlineCorrectionMenuStoreBridge: InlineCorrectionMenuBridgeApi = {
  open: openInlineCorrectionMenu,
  close: closeInlineCorrectionMenu,
};
