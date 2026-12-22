import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
import type {
  PlannerAutoBalanceOpenPayload,
  PlannerContinueWorkPayload,
  PlannerDeleteConfirmResult,
  PlannerDialogsBridgeApi,
  PlannerEventModalPayload,
  PlannerMoreDropdownPayload,
  PlannerProgressPayload,
  PlannerProgressUpdatePayload,
  PlannerScopeChoice,
  PlannerSeriesModalPayload,
} from '../types/secretary';

export interface PlannerProgressState {
  visible: boolean;
  title: string;
  message: string;
  detail: string;
  percentage: number;
}

export interface PlannerScopePromptRequest {
  id: number;
  title: string;
  message: string;
  isDelete: boolean;
  resolve: (value: PlannerScopeChoice | null) => void;
}

export interface PlannerDeleteConfirmRequest {
  id: number;
  message: string;
  noteTitle?: string;
  resolve: (value: PlannerDeleteConfirmResult) => void;
}

export interface PlannerDialogsSnapshot {
  progress: PlannerProgressState;
  scopePrompt: PlannerScopePromptRequest | null;
  deleteConfirm: PlannerDeleteConfirmRequest | null;
  shortcutsOpen: boolean;
  autoBalance: (PlannerAutoBalanceOpenPayload & { requestId: number }) | null;
  moreDropdown: (PlannerMoreDropdownPayload & { requestId: number }) | null;
  continueWork: (PlannerContinueWorkPayload & { requestId: number }) | null;
  seriesModal: (PlannerSeriesModalPayload & { requestId: number }) | null;
  eventModal: (PlannerEventModalPayload & { requestId: number }) | null;
  recurrencePopoverOpenTick: number;
}

const DEFAULT_PROGRESS: PlannerProgressState = {
  visible: false,
  title: '',
  message: '',
  detail: '',
  percentage: 0,
};

let nextRequestId = 1;
const store = createExternalStore<PlannerDialogsSnapshot>({
  progress: { ...DEFAULT_PROGRESS },
  scopePrompt: null,
  deleteConfirm: null,
  shortcutsOpen: false,
  autoBalance: null,
  moreDropdown: null,
  continueWork: null,
  seriesModal: null,
  eventModal: null,
  recurrencePopoverOpenTick: 0,
});
let snapshot: PlannerDialogsSnapshot = store.getState();

function emit(): void {
  store.setState(snapshot);
}

export function showPlannerProgressDialogStore(payload: PlannerProgressPayload): void {
  snapshot = {
    ...snapshot,
    progress: {
      visible: true,
      title: String(payload.title || ''),
      message: String(payload.message || ''),
      detail: '',
      percentage: 0,
    },
  };
  emit();
}

export function updatePlannerProgressDialogStore(payload: PlannerProgressUpdatePayload): void {
  if (!snapshot.progress.visible) return;
  const pct =
    payload.percentage !== undefined
      ? Math.max(0, Math.min(100, typeof payload.percentage === 'number' ? payload.percentage : 0))
      : snapshot.progress.percentage;
  snapshot = {
    ...snapshot,
    progress: {
      ...snapshot.progress,
      message: payload.message ? String(payload.message) : snapshot.progress.message,
      detail:
        payload.detail !== undefined
          ? String(payload.detail || '')
          : snapshot.progress.detail,
      percentage: pct,
    },
  };
  emit();
}

export function hidePlannerProgressDialogStore(): void {
  if (!snapshot.progress.visible) return;
  snapshot = {
    ...snapshot,
    progress: { ...DEFAULT_PROGRESS },
  };
  emit();
}

export function openPlannerScopePromptStore(opts: {
  title: string;
  message: string;
  isDelete?: boolean;
}): Promise<PlannerScopeChoice | null> {
  if (snapshot.scopePrompt) {
    snapshot.scopePrompt.resolve(null);
  }
  return new Promise((resolve) => {
    snapshot = {
      ...snapshot,
      scopePrompt: {
        id: nextRequestId++,
        title: String(opts.title || ''),
        message: String(opts.message || ''),
        isDelete: Boolean(opts.isDelete),
        resolve,
      },
    };
    emit();
  });
}

export function resolvePlannerScopePromptStore(
  value: PlannerScopeChoice | null,
  requestId?: number,
): void {
  const current = snapshot.scopePrompt;
  if (!current) return;
  if (requestId !== undefined && current.id !== requestId) return;
  snapshot = {
    ...snapshot,
    scopePrompt: null,
  };
  emit();
  current.resolve(value);
}

export function openPlannerDeleteConfirmStore(opts: {
  message: string;
  noteTitle?: string;
}): Promise<PlannerDeleteConfirmResult> {
  if (snapshot.deleteConfirm) {
    snapshot.deleteConfirm.resolve({ confirmed: false, deleteBlocNote: false });
  }
  return new Promise((resolve) => {
    snapshot = {
      ...snapshot,
      deleteConfirm: {
        id: nextRequestId++,
        message: String(opts.message || ''),
        noteTitle: opts.noteTitle,
        resolve,
      },
    };
    emit();
  });
}

export function resolvePlannerDeleteConfirmStore(
  result: PlannerDeleteConfirmResult,
  requestId?: number,
): void {
  const current = snapshot.deleteConfirm;
  if (!current) return;
  if (requestId !== undefined && current.id !== requestId) return;
  snapshot = {
    ...snapshot,
    deleteConfirm: null,
  };
  emit();
  current.resolve(result);
}

export function openPlannerShortcutsModalStore(): void {
  if (snapshot.shortcutsOpen) return;
  snapshot = {
    ...snapshot,
    shortcutsOpen: true,
  };
  emit();
}

export function closePlannerShortcutsModalStore(): void {
  if (!snapshot.shortcutsOpen) return;
  snapshot = {
    ...snapshot,
    shortcutsOpen: false,
  };
  emit();
}

export function openPlannerAutoBalanceStore(payload: PlannerAutoBalanceOpenPayload): void {
  snapshot = {
    ...snapshot,
    autoBalance: {
      ...payload,
      requestId: nextRequestId++,
    },
  };
  emit();
}

export function closePlannerAutoBalanceStore(): void {
  if (!snapshot.autoBalance) return;
  snapshot = {
    ...snapshot,
    autoBalance: null,
  };
  emit();
}

export function togglePlannerMoreDropdownStore(payload: PlannerMoreDropdownPayload): void {
  if (snapshot.moreDropdown) {
    snapshot = {
      ...snapshot,
      moreDropdown: null,
    };
  } else {
    snapshot = {
      ...snapshot,
      moreDropdown: {
        ...payload,
        requestId: nextRequestId++,
      },
    };
  }
  emit();
}

export function closePlannerMoreDropdownStore(): void {
  if (!snapshot.moreDropdown) return;
  snapshot = {
    ...snapshot,
    moreDropdown: null,
  };
  emit();
}

export function openPlannerContinueWorkStore(payload: PlannerContinueWorkPayload): void {
  snapshot = {
    ...snapshot,
    continueWork: {
      ...payload,
      requestId: nextRequestId++,
    },
  };
  emit();
}

export function closePlannerContinueWorkStore(): void {
  if (!snapshot.continueWork) return;
  snapshot = {
    ...snapshot,
    continueWork: null,
  };
  emit();
}

export function openPlannerSeriesModalStore(payload: PlannerSeriesModalPayload): void {
  snapshot = {
    ...snapshot,
    seriesModal: {
      ...payload,
      requestId: nextRequestId++,
    },
  };
  emit();
}

export function closePlannerSeriesModalStore(): void {
  if (!snapshot.seriesModal) return;
  snapshot = {
    ...snapshot,
    seriesModal: null,
  };
  emit();
}

export function openPlannerEventModalStore(payload: PlannerEventModalPayload): void {
  snapshot = {
    ...snapshot,
    eventModal: {
      ...payload,
      requestId: nextRequestId++,
    },
    recurrencePopoverOpenTick: payload.openRecurrenceOnMount ? snapshot.recurrencePopoverOpenTick + 1 : 0,
  };
  emit();
}

export function closePlannerEventModalStore(): void {
  if (!snapshot.eventModal) return;
  snapshot = {
    ...snapshot,
    eventModal: null,
    recurrencePopoverOpenTick: 0,
  };
  emit();
}

export function openPlannerRecurrencePopoverStore(): void {
  if (!snapshot.eventModal) return;
  snapshot = {
    ...snapshot,
    recurrencePopoverOpenTick: snapshot.recurrencePopoverOpenTick + 1,
  };
  emit();
}

export function isPlannerEventModalOpen(): boolean {
  return Boolean(snapshot.eventModal);
}

export function resetPlannerDialogsStore(): void {
  if (snapshot.scopePrompt) {
    snapshot.scopePrompt.resolve(null);
  }
  if (snapshot.deleteConfirm) {
    snapshot.deleteConfirm.resolve({ confirmed: false, deleteBlocNote: false });
  }
  snapshot = {
    progress: { ...DEFAULT_PROGRESS },
    scopePrompt: null,
    deleteConfirm: null,
    shortcutsOpen: false,
    autoBalance: null,
    moreDropdown: null,
    continueWork: null,
    seriesModal: null,
    eventModal: null,
    recurrencePopoverOpenTick: 0,
  };
  emit();
}

export function isPlannerDynamicModalOpen(): boolean {
  return Boolean(snapshot.eventModal || snapshot.continueWork);
}

export const usePlannerDialogsState = store.useStore;

export function isPlannerDynamicModalOpen(): boolean {
  return Boolean(snapshot.eventModal || snapshot.continueWork);
}

function withDialogsFlush<T extends unknown[]>(fn: (...args: T) => void): (...args: T) => void {
  return (...args: T): void => {
    try {
      flushSync(() => {
        fn(...args);
      });
    } catch {
      fn(...args);
    }
  };
}

export const plannerDialogsStoreBridge: PlannerDialogsBridgeApi = {
  showProgress: withDialogsFlush(showPlannerProgressDialogStore),
  updateProgress: withDialogsFlush(updatePlannerProgressDialogStore),
  hideProgress: withDialogsFlush(hidePlannerProgressDialogStore),
  openScopePrompt: openPlannerScopePromptStore,
  openDeleteConfirm: openPlannerDeleteConfirmStore,
  openShortcuts: withDialogsFlush(openPlannerShortcutsModalStore),
  closeShortcuts: withDialogsFlush(closePlannerShortcutsModalStore),
  openAutoBalance: withDialogsFlush(openPlannerAutoBalanceStore),
  closeAutoBalance: withDialogsFlush(closePlannerAutoBalanceStore),
  toggleMoreDropdown: withDialogsFlush(togglePlannerMoreDropdownStore),
  closeMoreDropdown: withDialogsFlush(closePlannerMoreDropdownStore),
  openContinueWork: withDialogsFlush(openPlannerContinueWorkStore),
  closeContinueWork: withDialogsFlush(closePlannerContinueWorkStore),
  openSeriesModal: withDialogsFlush(openPlannerSeriesModalStore),
  closeSeriesModal: withDialogsFlush(closePlannerSeriesModalStore),
  openEventModal: withDialogsFlush(openPlannerEventModalStore),
  closeEventModal: withDialogsFlush(closePlannerEventModalStore),
  openRecurrencePopover: withDialogsFlush(openPlannerRecurrencePopoverStore),
};
