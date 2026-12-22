import { createExternalStore } from './createExternalStore';
import type {
  RefactorModalBridgeApi,
  RefactorQuestionItem,
  RefactorScratchpadSnapshot,
  RefactorTagsBannerSnapshot,
  RefactorTopicSplitItem,
} from '../types/secretary';

interface RefactorModalState {
  clarificationQuestions: RefactorQuestionItem[] | null;
  topicMemoryNames: string | null;
  topicSplits: RefactorTopicSplitItem[] | null;
  tagsBanner: RefactorTagsBannerSnapshot | null;
  scratchpad: RefactorScratchpadSnapshot | null;
}

const DEFAULT_STATE: RefactorModalState = {
  clarificationQuestions: null,
  topicMemoryNames: null,
  topicSplits: null,
  tagsBanner: null,
  scratchpad: null,
};

const store = createExternalStore<RefactorModalState>({ ...DEFAULT_STATE });

let refactorPreviewPaneElement: HTMLDivElement | null = null;
let refactorProposalHtmlElement: HTMLDivElement | null = null;

export function registerRefactorPreviewPaneElement(el: HTMLDivElement | null): void {
  refactorPreviewPaneElement = el;
}

export function getRefactorPreviewPaneElement(): HTMLDivElement | null {
  return refactorPreviewPaneElement;
}

export function registerRefactorProposalHtmlElement(el: HTMLDivElement | null): void {
  refactorProposalHtmlElement = el;
}

export function getRefactorProposalHtmlElement(): HTMLDivElement | null {
  return refactorProposalHtmlElement;
}

export function syncRefactorClarificationQuestionsStore(
  next: RefactorQuestionItem[] | null,
): void {
  store.patchState({ clarificationQuestions: Array.isArray(next) ? [...next] : null });
}

export function syncRefactorTopicMemoryNamesStore(names: string | null): void {
  store.patchState({ topicMemoryNames: names ? String(names) : null });
}

export function syncRefactorTopicSplitsStore(next: RefactorTopicSplitItem[] | null): void {
  store.patchState({ topicSplits: Array.isArray(next) ? [...next] : null });
}

export function syncRefactorTagsBannerStore(next: RefactorTagsBannerSnapshot | null): void {
  store.patchState({
    tagsBanner: next
      ? {
          currentWorkstreams: [...(next.currentWorkstreams || [])],
          currentGroup: String(next.currentGroup || ''),
          currentTopic: String(next.currentTopic || ''),
          proposedWorkstreams: [...(next.proposedWorkstreams || [])],
          proposedGroup: next.proposedGroup || null,
          proposedTopic: next.proposedTopic || null,
          tagChangeReason: String(next.tagChangeReason || ''),
          accepted: Boolean(next.accepted),
        }
      : null,
  });
}

export function setRefactorTagsAcceptedStore(accepted: boolean): void {
  const prev = store.getState().tagsBanner;
  if (!prev || prev.accepted === Boolean(accepted)) return;
  store.patchState({
    tagsBanner: {
      ...prev,
      accepted: Boolean(accepted),
    },
  });
}

export function syncRefactorScratchpadStore(next: RefactorScratchpadSnapshot | null): void {
  store.patchState({
    scratchpad: next
      ? {
          thinkingHtml: String(next.thinkingHtml || ''),
          topicMemories: Array.isArray(next.topicMemories) ? [...next.topicMemories] : [],
          logs: Array.isArray(next.logs) ? [...next.logs] : [],
          rawScratchpad: String(next.rawScratchpad || ''),
        }
      : null,
  });
}

export function resetRefactorModalStore(): void {
  refactorPreviewPaneElement = null;
  refactorProposalHtmlElement = null;
  store.setState({ ...DEFAULT_STATE });
}

export const useRefactorClarificationQuestions = (): RefactorQuestionItem[] | null =>
  store.useSelector((s) => s.clarificationQuestions);

export const useRefactorTopicMemoryNames = (): string | null =>
  store.useSelector((s) => s.topicMemoryNames);

export const useRefactorTopicSplits = (): RefactorTopicSplitItem[] | null =>
  store.useSelector((s) => s.topicSplits);

export const useRefactorTagsBanner = (): RefactorTagsBannerSnapshot | null =>
  store.useSelector((s) => s.tagsBanner);

export const useRefactorScratchpad = (): RefactorScratchpadSnapshot | null =>
  store.useSelector((s) => s.scratchpad);

export const refactorModalStoreBridge: RefactorModalBridgeApi = {
  syncClarificationQuestions: syncRefactorClarificationQuestionsStore,
  syncTopicMemoryNames: syncRefactorTopicMemoryNamesStore,
  syncTopicSplits: syncRefactorTopicSplitsStore,
  syncTagsBanner: syncRefactorTagsBannerStore,
  setTagsAccepted: setRefactorTagsAcceptedStore,
  syncScratchpad: syncRefactorScratchpadStore,
};
