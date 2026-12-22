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
  ChatThinkingControlsState,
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

const DEFAULT_THINKING_CONTROLS_STATE: ChatThinkingControlsState = {
  synced: false,
  supportsEffort: true,
  scopeKey: 'chat:global',
  effortValue: 'high',
  options: [],
  isThinking: false,
};

interface ChatStoreSnapshot {
  panel: ChatPanelState;
  agentGuideOpen: boolean;
  historyItems: ChatHistoryItemSnapshot[] | null;
  attachmentChips: ChatAttachmentChip[] | null;
  autocomplete: ChatAutocompleteState;
  questionsPopup: ChatQuestionsPopupState;
  messages: ChatMessagesState | null;
  thinkingControls: ChatThinkingControlsState;
}

const store = createExternalStore<ChatStoreSnapshot>({
  panel: { ...DEFAULT_STATE },
  agentGuideOpen: false,
  historyItems: null,
  attachmentChips: null,
  autocomplete: { ...DEFAULT_AUTOCOMPLETE_STATE },
  questionsPopup: { ...DEFAULT_QUESTIONS_POPUP_STATE },
  messages: null,
  thinkingControls: { ...DEFAULT_THINKING_CONTROLS_STATE },
});

export interface FloatingChatRefs {
  windowEl: HTMLDivElement | null;
  headerEl: HTMLDivElement | null;
  bodyEl: HTMLDivElement | null;
}

export interface ChatPanelRefs {
  mounted: boolean;
  bodyEl: HTMLElement | null;
  leftSidebarEl: HTMLDivElement | null;
  rightSidebarEl: HTMLDivElement | null;
  leftHandleEl: HTMLDivElement | null;
  rightHandleEl: HTMLDivElement | null;
  textareaEl: HTMLTextAreaElement | null;
}

let floatingChatRefs: FloatingChatRefs = {
  windowEl: null,
  headerEl: null,
  bodyEl: null,
};

let chatPanelRefs: ChatPanelRefs = {
  mounted: false,
  bodyEl: null,
  leftSidebarEl: null,
  rightSidebarEl: null,
  leftHandleEl: null,
  rightHandleEl: null,
  textareaEl: null,
};

export function registerFloatingChatRefs(next: FloatingChatRefs): void {
  floatingChatRefs = { ...next };
}

export function getFloatingChatWindowEl(): HTMLDivElement | null {
  return floatingChatRefs.windowEl;
}

export function getFloatingChatHeaderEl(): HTMLDivElement | null {
  return floatingChatRefs.headerEl;
}

export function getFloatingChatBodyEl(): HTMLDivElement | null {
  return floatingChatRefs.bodyEl || (chatPanelRefs.bodyEl as HTMLDivElement | null);
}

export function registerChatPanelRefs(next: ChatPanelRefs): void {
  chatPanelRefs = { ...next };
}

export function isChatPanelMounted(): boolean {
  return Boolean(chatPanelRefs.mounted);
}

export function getChatBodyElement(): HTMLElement | null {
  return floatingChatRefs.bodyEl || chatPanelRefs.bodyEl || null;
}

export function getChatInputElement(): HTMLTextAreaElement | null {
  return chatPanelRefs.textareaEl;
}

export function getChatLeftSidebarEl(): HTMLDivElement | null {
  return chatPanelRefs.leftSidebarEl;
}

export function getChatRightSidebarEl(): HTMLDivElement | null {
  return chatPanelRefs.rightSidebarEl;
}

export function getChatLeftHandleEl(): HTMLDivElement | null {
  return chatPanelRefs.leftHandleEl;
}

export function getChatRightHandleEl(): HTMLDivElement | null {
  return chatPanelRefs.rightHandleEl;
}

export function syncChatPanelStore(next: ChatPanelState): void {
  store.patchState({ panel: { ...next } });
}

export function setChatConvTitleStore(convTitle: string): void {
  const prev = store.getState().panel;
  if (prev.convTitle === convTitle) return;
  store.patchState({ panel: { ...prev, convTitle } });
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

export function syncChatThinkingControlsStore(next: ChatThinkingControlsState): void {
  store.patchState({
    thinkingControls: {
      synced: Boolean(next?.synced),
      supportsEffort: Boolean(next?.supportsEffort),
      scopeKey: String(next?.scopeKey || 'chat:global'),
      effortValue: String(next?.effortValue || 'high'),
      options: Array.isArray(next?.options) ? [...next.options] : [],
      isThinking: Boolean(next?.isThinking),
    },
  });
}

export function setChatThinkingEffortStore(effortValue: string): void {
  const prev = store.getState().thinkingControls;
  if (prev.effortValue === effortValue) return;
  store.patchState({
    thinkingControls: {
      ...prev,
      effortValue,
    },
  });
}

export function getChatThinkingEffortValue(): string {
  const tc = store.getState().thinkingControls;
  return tc.synced ? tc.effortValue : '';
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
  floatingChatRefs = {
    windowEl: null,
    headerEl: null,
    bodyEl: null,
  };
  chatPanelRefs = {
    mounted: false,
    bodyEl: null,
    leftSidebarEl: null,
    rightSidebarEl: null,
    leftHandleEl: null,
    rightHandleEl: null,
    textareaEl: null,
  };
  store.setState({
    panel: { ...DEFAULT_STATE },
    agentGuideOpen: false,
    historyItems: null,
    attachmentChips: null,
    autocomplete: { ...DEFAULT_AUTOCOMPLETE_STATE },
    questionsPopup: { ...DEFAULT_QUESTIONS_POPUP_STATE },
    messages: null,
    thinkingControls: { ...DEFAULT_THINKING_CONTROLS_STATE },
  });
}

export const useChatMessagesState = (): ChatMessagesState | null => store.useSelector((s) => s.messages);
export const useChatThinkingControls = (): ChatThinkingControlsState => store.useSelector((s) => s.thinkingControls);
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
  setConvTitle: (convTitle: string) => {
    try {
      flushSync(() => {
        setChatConvTitleStore(convTitle);
      });
    } catch {
      setChatConvTitleStore(convTitle);
    }
  },
  setHistorySearchQuery: setChatHistorySearchStore,
  toggleAgentGuide: toggleAgentGuideStore,
  syncHistoryList: syncChatHistoryListStore,
  syncAttachments: syncChatAttachmentsStore,
  syncAutocomplete: syncChatAutocompleteStore,
  syncQuestionsPopup: syncChatQuestionsPopupStore,
  syncMessages: syncChatMessagesStore,
  syncThinkingControls: syncChatThinkingControlsStore,
};
