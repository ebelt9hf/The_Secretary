import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type {
  BoardContextMenuState,
  BreadcrumbDropdownState,
  LabelManagerState,
} from '../types/secretary';

export interface BoardOverlaysStoreState {
  contextMenu: BoardContextMenuState | null;
  breadcrumbDropdown: BreadcrumbDropdownState | null;
  labelManager: LabelManagerState | null;
}

let state: BoardOverlaysStoreState = {
  contextMenu: null,
  breadcrumbDropdown: null,
  labelManager: null,
};

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function openBoardContextMenuStore(next: BoardContextMenuState): void {
  state = {
    ...state,
    contextMenu: next,
  };
  notify();
}

export function closeBoardContextMenuStore(): void {
  if (!state.contextMenu) return;
  state = {
    ...state,
    contextMenu: null,
  };
  notify();
}

export function openBreadcrumbDropdownStore(next: BreadcrumbDropdownState): void {
  state = {
    ...state,
    breadcrumbDropdown: next,
  };
  notify();
}

export function closeBreadcrumbDropdownStore(): void {
  if (!state.breadcrumbDropdown) return;
  state = {
    ...state,
    breadcrumbDropdown: null,
  };
  notify();
}

export function getOpenBreadcrumbLevelSnapshot(): string | null {
  return state.breadcrumbDropdown ? state.breadcrumbDropdown.levelType : null;
}

export function syncLabelManagerStore(next: LabelManagerState | null): void {
  state = {
    ...state,
    labelManager: next,
  };
  notify();
}

export function resetBoardOverlaysStore(): void {
  state = {
    contextMenu: null,
    breadcrumbDropdown: null,
    labelManager: null,
  };
  notify();
}

export function clearBreadcrumbTriggerAttrs(): void {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('[data-dropdown-open="true"]').forEach((el) => {
    el.removeAttribute('data-dropdown-open');
  });
}

export function closeBreadcrumbDropdownWithAttrs(): void {
  clearBreadcrumbTriggerAttrs();
  closeBreadcrumbDropdownStore();
}

export function syncLabelManagerWithFlush(next: LabelManagerState | null): void {
  try {
    flushSync(() => {
      syncLabelManagerStore(next);
    });
  } catch {
    syncLabelManagerStore(next);
  }
}

export function useBoardOverlaysState(): BoardOverlaysStoreState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}
