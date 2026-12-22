import { createExternalStore } from './createExternalStore';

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

const store = createExternalStore<ToastState>({ ...INITIAL_STATE });
let timer: ReturnType<typeof setTimeout> | null = null;
let nextId = 1;

function clearPendingTimer(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

export function showToast(msg: string, isError = false, duration = 3000): void {
  clearPendingTimer();
  store.setState({
    id: nextId++,
    visible: true,
    message: String(msg ?? ''),
    isError: Boolean(isError),
  });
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
  store.setState({
    id: nextId++,
    visible: true,
    message: String(msg ?? ''),
    isError: false,
    actionLabel: String(actionLabel ?? ''),
    actionFn,
  });
  if (duration > 0) {
    timer = setTimeout(() => {
      dismissToast();
    }, duration);
  }
}

export function dismissToast(): void {
  clearPendingTimer();
  if (!store.getState().visible) return;
  store.patchState({ visible: false });
}

export function resetToastStore(): void {
  clearPendingTimer();
  store.setState({ ...INITIAL_STATE });
}

export const useToastState = store.useStore;
