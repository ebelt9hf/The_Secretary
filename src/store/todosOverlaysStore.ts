import { useSyncExternalStore } from 'react';
import type {
  TodoContextMenuState,
  TodoQuadrantOverlayState,
  TodoQuickUpdatePopoverState,
} from '../types/secretary';

export interface TodosOverlaysStoreState {
  contextMenu: TodoContextMenuState | null;
  quickUpdate: TodoQuickUpdatePopoverState | null;
  quadrantOverlay: TodoQuadrantOverlayState | null;
}

let state: TodosOverlaysStoreState = {
  contextMenu: null,
  quickUpdate: null,
  quadrantOverlay: null,
};

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function openTodoContextMenuStore(next: TodoContextMenuState): void {
  state = {
    ...state,
    contextMenu: next,
  };
  notify();
}

export function closeTodoContextMenuStore(): void {
  if (!state.contextMenu) return;
  state = {
    ...state,
    contextMenu: null,
  };
  notify();
}

export function openTodoQuickUpdateStore(next: TodoQuickUpdatePopoverState): void {
  state = {
    ...state,
    quickUpdate: next,
  };
  notify();
}

export function closeTodoQuickUpdateStore(): void {
  if (!state.quickUpdate) return;
  state = {
    ...state,
    quickUpdate: null,
  };
  notify();
}

export function openTodoQuadrantOverlayStore(next: TodoQuadrantOverlayState): void {
  state = {
    ...state,
    quadrantOverlay: next,
  };
  notify();
}

export function closeTodoQuadrantOverlayStore(): void {
  if (!state.quadrantOverlay) return;
  state = {
    ...state,
    quadrantOverlay: null,
  };
  notify();
}

export function resetTodosOverlaysStore(): void {
  state = {
    contextMenu: null,
    quickUpdate: null,
    quadrantOverlay: null,
  };
  notify();
}

export function useTodosOverlaysState(): TodosOverlaysStoreState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}
