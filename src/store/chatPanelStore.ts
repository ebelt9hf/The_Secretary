import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type {
  ChatAttachmentChip,
  ChatAutocompleteState,
  ChatHistoryItemSnapshot,
  ChatMessagesState,
  ChatPanelBridgeApi,
  ChatPanelState,
  ChatQuestionsPopupState,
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

const DEFAULT_AUTOCOMPLETE_STATE: ChatAutocompleteState = {
  open: false,
  items: [],
  activeIndex: 0,
};

const DEFAULT_QUESTIONS_POPUP_STATE: ChatQuestionsPopupState = {
  open: false,
  msgIdx: -1,
  actIdx: -1,
  questions: [],
  answers: [],
};

let state: ChatPanelState = { ...DEFAULT_STATE };
let agentGuideOpen = false;
let historyItems: ChatHistoryItemSnapshot[] | null = null;
let attachmentChips: ChatAttachmentChip[] | null = null;
let autocompleteState: ChatAutocompleteState = { ...DEFAULT_AUTOCOMPLETE_STATE };
let questionsPopupState: ChatQuestionsPopupState = { ...DEFAULT_QUESTIONS_POPUP_STATE };
let messagesState: ChatMessagesState | null = null;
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

export function syncChatAutocompleteStore(next: ChatAutocompleteState): void {
  autocompleteState = {
    open: Boolean(next?.open),
    items: Array.isArray(next?.items) ? next.items : [],
    activeIndex: typeof next?.activeIndex === 'number' ? next.activeIndex : 0,
  };
  notify();
}

export function syncChatQuestionsPopupStore(next: ChatQuestionsPopupState): void {
  questionsPopupState = {
    open: Boolean(next?.open),
    msgIdx: typeof next?.msgIdx === 'number' ? next.msgIdx : -1,
    actIdx: typeof next?.actIdx === 'number' ? next.actIdx : -1,
    questions: Array.isArray(next?.questions) ? next.questions : [],
    answers: Array.isArray(next?.answers) ? [...next.answers] : [],
  };
  notify();
}

export function syncChatMessagesStore(next: ChatMessagesState): void {
  messagesState = {
    empty: Boolean(next?.empty),
    items: Array.isArray(next?.items) ? next.items : [],
    isThinking: Boolean(next?.isThinking),
    thinkingMessage: String(next?.thinkingMessage || ''),
  };
  notify();
}

export function updateChatQuestionAnswerStore(qIdx: number, value: string): void {
  const nextAnswers = [...questionsPopupState.answers];
  nextAnswers[qIdx] = value;
  questionsPopupState = {
    ...questionsPopupState,
    answers: nextAnswers,
  };
  notify();
}

export function resetChatPanelStore(): void {
  state = { ...DEFAULT_STATE };
  agentGuideOpen = false;
  historyItems = null;
  attachmentChips = null;
  autocompleteState = { ...DEFAULT_AUTOCOMPLETE_STATE };
  questionsPopupState = { ...DEFAULT_QUESTIONS_POPUP_STATE };
  messagesState = null;
  notify();
}

export function useChatMessagesState(): ChatMessagesState | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => messagesState,
    () => messagesState,
  );
}

export function useChatAutocompleteState(): ChatAutocompleteState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => autocompleteState,
    () => autocompleteState,
  );
}

export function useChatQuestionsPopupState(): ChatQuestionsPopupState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => questionsPopupState,
    () => questionsPopupState,
  );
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

export const chatPanelStoreBridge: ChatPanelBridgeApi = {
  syncPanel: (next: ChatPanelState) => {
    try {
      flushSync(() => {
        syncChatPanelStore(next);
      });
    } catch {
      syncChatPanelStore(next);
    }
  },
  setHistorySearchQuery: setChatHistorySearchStore,
  toggleAgentGuide: toggleAgentGuideStore,
  syncHistoryList: syncChatHistoryListStore,
  syncAttachments: syncChatAttachmentsStore,
  syncAutocomplete: syncChatAutocompleteStore,
  syncQuestionsPopup: syncChatQuestionsPopupStore,
  syncMessages: syncChatMessagesStore,
};
