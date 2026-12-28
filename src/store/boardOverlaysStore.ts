import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
import type {
  BoardContextMenuState,
  BreadcrumbDropdownState,
  LabelManagerState,
} from '../types/secretary';

export interface LabelManagerFormValues {
  renameTarget: string;
  mergeTarget: string;
  promoteType: string;
  promoteLabel: string;
  splitMappings: Record<string, string>;
}

export interface LabelManagerHandlers {
  readFormValues: () => LabelManagerFormValues;
  focusPrimaryInput: () => void;
  pickSuggestion: (label: string, inputId?: string) => void;
  closeDropdown: () => void;
}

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
const openBreadcrumbTriggers = new Set<HTMLElement>();

export function registerOpenBreadcrumbTrigger(el: HTMLElement | null): void {
  if (!el) return;
  el.setAttribute('data-dropdown-open', 'true');
  openBreadcrumbTriggers.add(el);
}

export function setTagSuggestDropdownOpen(open: boolean): void {
  tagSuggestDropdownOpen = open;
}

export function isTagSuggestDropdownOpen(): boolean {
  return tagSuggestDropdownOpen;
}

let labelManagerHandlers: LabelManagerHandlers | null = null;

export function registerLabelManagerHandlers(handlers: LabelManagerHandlers | null): void {
  labelManagerHandlers = handlers;
}

export function getLabelManagerFormValues(): LabelManagerFormValues | null {
  return labelManagerHandlers ? labelManagerHandlers.readFormValues() : null;
}

export function focusLabelManagerPrimaryInputStore(): void {
  labelManagerHandlers?.focusPrimaryInput();
}

export function pickLabelManagerSuggestionStore(label: string, inputId?: string): void {
  labelManagerHandlers?.pickSuggestion(label, inputId);
}

export function closeLabelManagerDropdownStore(): void {
  labelManagerHandlers?.closeDropdown();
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
  labelManagerHandlers = null;
  clearBreadcrumbTriggerAttrs();
  store.setState({
    contextMenu: null,
    breadcrumbDropdown: null,
    labelManager: null,
  });
}

export function clearBreadcrumbTriggerAttrs(): void {
  for (const el of openBreadcrumbTriggers) {
    el.removeAttribute('data-dropdown-open');
  }
  openBreadcrumbTriggers.clear();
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
