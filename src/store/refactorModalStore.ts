import { useSyncExternalStore } from 'react';
import type {
  RefactorModalBridgeApi,
  RefactorQuestionItem,
  RefactorScratchpadSnapshot,
  RefactorTagsBannerSnapshot,
  RefactorTopicSplitItem,
} from '../types/secretary';

let clarificationQuestions: RefactorQuestionItem[] | null = null;
let topicMemoryNames: string | null = null;
let topicSplits: RefactorTopicSplitItem[] | null = null;
let tagsBanner: RefactorTagsBannerSnapshot | null = null;
let scratchpad: RefactorScratchpadSnapshot | null = null;

const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function syncRefactorClarificationQuestionsStore(
  next: RefactorQuestionItem[] | null,
): void {
  clarificationQuestions = Array.isArray(next) ? [...next] : null;
  notify();
}

export function syncRefactorTopicMemoryNamesStore(names: string | null): void {
  topicMemoryNames = names ? String(names) : null;
  notify();
}

export function syncRefactorTopicSplitsStore(next: RefactorTopicSplitItem[] | null): void {
  topicSplits = Array.isArray(next) ? [...next] : null;
  notify();
}

export function syncRefactorTagsBannerStore(next: RefactorTagsBannerSnapshot | null): void {
  tagsBanner = next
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
    : null;
  notify();
}

export function setRefactorTagsAcceptedStore(accepted: boolean): void {
  if (!tagsBanner) return;
  if (tagsBanner.accepted === Boolean(accepted)) return;
  tagsBanner = {
    ...tagsBanner,
    accepted: Boolean(accepted),
  };
  notify();
}

export function syncRefactorScratchpadStore(next: RefactorScratchpadSnapshot | null): void {
  scratchpad = next
    ? {
        thinkingHtml: String(next.thinkingHtml || ''),
        topicMemories: Array.isArray(next.topicMemories) ? [...next.topicMemories] : [],
        logs: Array.isArray(next.logs) ? [...next.logs] : [],
        rawScratchpad: String(next.rawScratchpad || ''),
      }
    : null;
  notify();
}

export function resetRefactorModalStore(): void {
  clarificationQuestions = null;
  topicMemoryNames = null;
  topicSplits = null;
  tagsBanner = null;
  scratchpad = null;
  notify();
}

export function useRefactorClarificationQuestions(): RefactorQuestionItem[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => clarificationQuestions,
    () => clarificationQuestions,
  );
}

export function useRefactorTopicMemoryNames(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => topicMemoryNames,
    () => topicMemoryNames,
  );
}

export function useRefactorTopicSplits(): RefactorTopicSplitItem[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => topicSplits,
    () => topicSplits,
  );
}

export function useRefactorTagsBanner(): RefactorTagsBannerSnapshot | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => tagsBanner,
    () => tagsBanner,
  );
}

export function useRefactorScratchpad(): RefactorScratchpadSnapshot | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => scratchpad,
    () => scratchpad,
  );
}

export const refactorModalStoreBridge: RefactorModalBridgeApi = {
  syncClarificationQuestions: syncRefactorClarificationQuestionsStore,
  syncTopicMemoryNames: syncRefactorTopicMemoryNamesStore,
  syncTopicSplits: syncRefactorTopicSplitsStore,
  syncTagsBanner: syncRefactorTagsBannerStore,
  setTagsAccepted: setRefactorTagsAcceptedStore,
  syncScratchpad: syncRefactorScratchpadStore,
};
