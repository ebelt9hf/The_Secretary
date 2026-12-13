import { useSyncExternalStore } from 'react';
import type {
  PlannerDeleteConfirmResult,
  PlannerProgressPayload,
  PlannerProgressUpdatePayload,
  PlannerScopeChoice,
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
}

const DEFAULT_PROGRESS: PlannerProgressState = {
  visible: false,
  title: '',
  message: '',
  detail: '',
  percentage: 0,
};

const DEFAULT_SNAPSHOT: PlannerDialogsSnapshot = {
  progress: { ...DEFAULT_PROGRESS },
  scopePrompt: null,
  deleteConfirm: null,
  shortcutsOpen: false,
};

let nextRequestId = 1;
let snapshot: PlannerDialogsSnapshot = {
  progress: { ...DEFAULT_PROGRESS },
  scopePrompt: null,
  deleteConfirm: null,
  shortcutsOpen: false,
};

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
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
  };
  emit();
}

export function usePlannerDialogsState(): PlannerDialogsSnapshot {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
    () => snapshot,
  );
}
