import { useSyncExternalStore } from 'react';
import type {
  ChatAttachmentChip,
  ChatHistoryItemSnapshot,
  ChatPanelState,
} from '../types/secretary';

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
let agentGuideOpen = false;
let historyItems: ChatHistoryItemSnapshot[] | null = null;
let attachmentChips: ChatAttachmentChip[] | null = null;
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

export function toggleAgentGuideStore(): void {
  agentGuideOpen = !agentGuideOpen;
  notify();
}

export function setAgentGuideOpenStore(open: boolean): void {
  if (agentGuideOpen === open) return;
  agentGuideOpen = open;
  notify();
}

export function syncChatHistoryListStore(items: ChatHistoryItemSnapshot[]): void {
  historyItems = Array.isArray(items) ? items : [];
  notify();
}

export function syncChatAttachmentsStore(chips: ChatAttachmentChip[]): void {
  attachmentChips = Array.isArray(chips) ? chips : [];
  notify();
}

export function resetChatPanelStore(): void {
  state = { ...DEFAULT_STATE };
  agentGuideOpen = false;
  historyItems = null;
  attachmentChips = null;
  notify();
}

export function useChatHistoryItems(): ChatHistoryItemSnapshot[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => historyItems,
    () => historyItems,
  );
}

export function useChatAttachments(): ChatAttachmentChip[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => attachmentChips,
    () => attachmentChips,
  );
}

export function useAgentGuideOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => agentGuideOpen,
    () => agentGuideOpen,
  );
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
