import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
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

interface ChatStoreSnapshot {
  panel: ChatPanelState;
  agentGuideOpen: boolean;
  historyItems: ChatHistoryItemSnapshot[] | null;
  attachmentChips: ChatAttachmentChip[] | null;
  autocomplete: ChatAutocompleteState;
  questionsPopup: ChatQuestionsPopupState;
  messages: ChatMessagesState | null;
}

const store = createExternalStore<ChatStoreSnapshot>({
  panel: { ...DEFAULT_STATE },
  agentGuideOpen: false,
  historyItems: null,
  attachmentChips: null,
  autocomplete: { ...DEFAULT_AUTOCOMPLETE_STATE },
  questionsPopup: { ...DEFAULT_QUESTIONS_POPUP_STATE },
  messages: null,
});

export function syncChatPanelStore(next: ChatPanelState): void {
  store.patchState({ panel: { ...next } });
}

export function setChatHistorySearchStore(historySearchQuery: string): void {
  const prev = store.getState().panel;
  if (prev.historySearchQuery === historySearchQuery) return;
  store.patchState({ panel: { ...prev, historySearchQuery } });
}

export function toggleAgentGuideStore(): void {
  store.patchState({ agentGuideOpen: !store.getState().agentGuideOpen });
}

export function setAgentGuideOpenStore(open: boolean): void {
  if (store.getState().agentGuideOpen === open) return;
  store.patchState({ agentGuideOpen: open });
}

export function syncChatHistoryListStore(items: ChatHistoryItemSnapshot[]): void {
  store.patchState({ historyItems: Array.isArray(items) ? items : [] });
}

export function syncChatAttachmentsStore(chips: ChatAttachmentChip[]): void {
  store.patchState({ attachmentChips: Array.isArray(chips) ? chips : [] });
}

export function syncChatAutocompleteStore(next: ChatAutocompleteState): void {
  store.patchState({
    autocomplete: {
      open: Boolean(next?.open),
      items: Array.isArray(next?.items) ? next.items : [],
      activeIndex: typeof next?.activeIndex === 'number' ? next.activeIndex : 0,
    },
  });
}

export function syncChatQuestionsPopupStore(next: ChatQuestionsPopupState): void {
  store.patchState({
    questionsPopup: {
      open: Boolean(next?.open),
      msgIdx: typeof next?.msgIdx === 'number' ? next.msgIdx : -1,
      actIdx: typeof next?.actIdx === 'number' ? next.actIdx : -1,
      questions: Array.isArray(next?.questions) ? next.questions : [],
      answers: Array.isArray(next?.answers) ? [...next.answers] : [],
    },
  });
}

export function syncChatMessagesStore(next: ChatMessagesState): void {
  store.patchState({
    messages: {
      empty: Boolean(next?.empty),
      items: Array.isArray(next?.items) ? next.items : [],
      isThinking: Boolean(next?.isThinking),
      thinkingMessage: String(next?.thinkingMessage || ''),
    },
  });
}

export function updateChatQuestionAnswerStore(qIdx: number, value: string): void {
  const prev = store.getState().questionsPopup;
  const nextAnswers = [...prev.answers];
  nextAnswers[qIdx] = value;
  store.patchState({
    questionsPopup: {
      ...prev,
      answers: nextAnswers,
    },
  });
}

export function resetChatPanelStore(): void {
  store.setState({
    panel: { ...DEFAULT_STATE },
    agentGuideOpen: false,
    historyItems: null,
    attachmentChips: null,
    autocomplete: { ...DEFAULT_AUTOCOMPLETE_STATE },
    questionsPopup: { ...DEFAULT_QUESTIONS_POPUP_STATE },
    messages: null,
  });
}

export const useChatMessagesState = (): ChatMessagesState | null => store.useSelector((s) => s.messages);
export const useChatAutocompleteState = (): ChatAutocompleteState => store.useSelector((s) => s.autocomplete);
export const useChatQuestionsPopupState = (): ChatQuestionsPopupState => store.useSelector((s) => s.questionsPopup);
export const useChatHistoryItems = (): ChatHistoryItemSnapshot[] | null => store.useSelector((s) => s.historyItems);
export const useChatAttachments = (): ChatAttachmentChip[] | null => store.useSelector((s) => s.attachmentChips);
export const useAgentGuideOpen = (): boolean => store.useSelector((s) => s.agentGuideOpen);
export const useChatPanelState = (): ChatPanelState => store.useSelector((s) => s.panel);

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
