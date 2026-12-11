import { useSyncExternalStore } from 'react';
import type { ChatPanelState } from '../types/secretary';

const DEFAULT_STATE: ChatPanelState = {
  mode: 'onboarding',
  convTitle: 'New Conversation',
  currentConversationId: '',
  leftCollapsed: false,
  rightCollapsed: false,
  leftWidth: 260,
  rightWidth: 240,
  historySearchQuery: '',
};

let state: ChatPanelState = { ...DEFAULT_STATE };
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function syncChatPanelStore(next: ChatPanelState): void {
  state = { ...next };
  notify();
}

export function setChatHistorySearchStore(historySearchQuery: string): void {
  if (state.historySearchQuery === historySearchQuery) return;
  state = { ...state, historySearchQuery };
  notify();
}

export function resetChatPanelStore(): void {
  state = { ...DEFAULT_STATE };
  notify();
}

export function useChatPanelState(): ChatPanelState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}
