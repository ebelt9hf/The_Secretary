import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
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

const store = createExternalStore<BoardOverlaysStoreState>({
  contextMenu: null,
  breadcrumbDropdown: null,
  labelManager: null,
});

let tagSuggestDropdownOpen = false;

export function setTagSuggestDropdownOpen(open: boolean): void {
  tagSuggestDropdownOpen = open;
}

export function isTagSuggestDropdownOpen(): boolean {
  return tagSuggestDropdownOpen;
}

export function openBoardContextMenuStore(next: BoardContextMenuState): void {
  store.patchState({ contextMenu: next });
}

export function closeBoardContextMenuStore(): void {
  if (!store.getState().contextMenu) return;
  store.patchState({ contextMenu: null });
}

export function openBreadcrumbDropdownStore(next: BreadcrumbDropdownState): void {
  store.patchState({ breadcrumbDropdown: next });
}

export function closeBreadcrumbDropdownStore(): void {
  if (!store.getState().breadcrumbDropdown) return;
  store.patchState({ breadcrumbDropdown: null });
}

export function getOpenBreadcrumbLevelSnapshot(): string | null {
  const bd = store.getState().breadcrumbDropdown;
  return bd ? bd.levelType : null;
}

export function syncLabelManagerStore(next: LabelManagerState | null): void {
  store.patchState({ labelManager: next });
}

export function resetBoardOverlaysStore(): void {
  store.setState({
    contextMenu: null,
    breadcrumbDropdown: null,
    labelManager: null,
  });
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

export const useBoardOverlaysState = store.useStore;
