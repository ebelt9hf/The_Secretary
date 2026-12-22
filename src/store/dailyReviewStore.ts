import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type {
  DailyReviewBridgeApi,
  DailyReviewIntegratedActionsState,
  DailyReviewIntegratedQuestion,
  DailyReviewMeetingSummaryItem,
  DailyReviewNextMode,
  DailyReviewStashItem,
  DailyReviewStep3NotesState,
  DailyReviewStep5SuggestionsState,
  DailyReviewTourStep,
  DailyReviewWorkstreamUpdateItem,
} from '../types/secretary';

export interface DailyReviewFooterState {
  stepNum: number;
  prevDisabled: boolean;
  nextDisabled: boolean;
  nextMode: DailyReviewNextMode;
  regenWrapVisible: boolean;
  regenBtnVisible: boolean;
  regenPopoverOpen: boolean;
  regenContext: string;
  regenSuggestWorkstreams: boolean;
}

export interface DailyReviewGuidedTourState {
  open: boolean;
  stepIndex: number;
  steps: DailyReviewTourStep[];
  onFinish?: () => void;
}

const DEFAULT_STATE: DailyReviewFooterState = {
  stepNum: 1,
  prevDisabled: true,
  nextDisabled: false,
  nextMode: 'next',
  regenWrapVisible: false,
  regenBtnVisible: true,
  regenPopoverOpen: false,
  regenContext: '',
  regenSuggestWorkstreams: true,
};

/** What the controller knows and React needs to word the review header and Step 5. */
export interface DailyReviewContextState {
  aiEnabled: boolean;
  /** Reviewed day as `YYYY-MM-DD`; empty until a review has been opened. */
  reviewDateValue: string;
}

const DEFAULT_REVIEW_CONTEXT: DailyReviewContextState = {
  aiEnabled: true,
  reviewDateValue: '',
};

const DEFAULT_GUIDED_TOUR_STATE: DailyReviewGuidedTourState = {
  open: false,
  stepIndex: 0,
  steps: [],
};

export type DailyReviewStepDomId =
  | 'dr-step-date-select'
  | 'dr-step-1'
  | 'dr-step-2'
  | 'dr-step-3'
  | 'dr-step-ai';

export type DailyReviewStep5Tab = 'note' | 'list' | 'workstreams';

export type DailyReviewIntegratedTab = 'A' | 'B' | 'C' | 'original' | 'scratchpad';

/** Word count and reading time shown after a proposal tab's description. */
export interface DailyReviewProposalMetrics {
  words: number;
  diffPercent: number;
  readMin: number;
}

/** A note that is open in its own window: the review locks its embedded editor. */
export interface DailyReviewNoteLock {
  host: 'step3' | 'step5';
  noteId: string | null;
  notePath: string;
}

/**
 * Everything the wizard shows that `DailyReviewController` (js/app-dailyreview.js) decides:
 * the controller patches it through `__secretaryDailyReviewBridge.patchView`, React renders it.
 * Empty texts fall back to the default wording in the component.
 */
export interface DailyReviewViewState {
  activeStepId: DailyReviewStepDomId;
  stepTitle: string;
  headerDesc: string;
  // Step 3 (notes review)
  step3NotePaneVisible: boolean;
  step3NotePaneWidth: number | null;
  step3ResizeDragging: boolean;
  step3EmptyMessageVisible: boolean;
  batchProgressVisible: boolean;
  batchProgressPercent: number;
  batchProgressStatus: string;
  batchRunning: boolean;
  noteLock: DailyReviewNoteLock | null;
  integratedProposalVisible: boolean;
  integratedTagsBannerVisible: boolean;
  proposalReadyBannerVisible: boolean;
  integratedTab: DailyReviewIntegratedTab;
  proposalCVisible: boolean;
  integratedTabDesc: string;
  integratedTabMetrics: DailyReviewProposalMetrics | null;
  integratedScratchpadHtml: string;
  feedbackDrawerOpen: boolean;
  feedbackText: string;
  generatingOptionC: boolean;
  // Step 5 (daily summary)
  step5Tab: DailyReviewStep5Tab;
  aiLoadingVisible: boolean;
  aiLoadingTitle: string;
  aiLoadingDetails: string;
  aiLoadingPercent: number;
  aiEditorVisible: boolean;
  aiEditorDimmed: boolean;
  aiSummaryTitle: string;
  aiSummaryHtml: string;
  suggestionsPanelVisible: boolean;
  suggestWorkstreamsChecked: boolean;
  wsSyncVisible: boolean;
  wsSyncComplete: boolean;
  wsSyncPercent: number;
  wsSyncText: string;
}

export const DEFAULT_DR_VIEW_STATE: DailyReviewViewState = {
  activeStepId: 'dr-step-date-select',
  stepTitle: '',
  headerDesc: '',
  step3NotePaneVisible: true,
  step3NotePaneWidth: null,
  step3ResizeDragging: false,
  step3EmptyMessageVisible: false,
  batchProgressVisible: false,
  batchProgressPercent: 0,
  batchProgressStatus: '',
  batchRunning: false,
  noteLock: null,
  integratedProposalVisible: false,
  integratedTagsBannerVisible: false,
  proposalReadyBannerVisible: false,
  integratedTab: 'A',
  proposalCVisible: false,
  integratedTabDesc: '',
  integratedTabMetrics: null,
  integratedScratchpadHtml: '',
  feedbackDrawerOpen: false,
  feedbackText: '',
  generatingOptionC: false,
  step5Tab: 'note',
  aiLoadingVisible: false,
  aiLoadingTitle: '',
  aiLoadingDetails: '',
  aiLoadingPercent: 0,
  aiEditorVisible: true,
  aiEditorDimmed: false,
  aiSummaryTitle: '',
  aiSummaryHtml: '',
  suggestionsPanelVisible: true,
  suggestWorkstreamsChecked: true,
  wsSyncVisible: false,
  wsSyncComplete: false,
  wsSyncPercent: 0,
  wsSyncText: '',
};

/** What the controller can call on `__secretaryDailyReviewBridge` for the view state. */
export interface DailyReviewViewBridgeApi {
  patchView: (patch: Partial<DailyReviewViewState>) => void;
  getView: () => DailyReviewViewState;
}

let viewState: DailyReviewViewState = { ...DEFAULT_DR_VIEW_STATE };

let state: DailyReviewFooterState = { ...DEFAULT_STATE };
let guidedTourState: DailyReviewGuidedTourState = { ...DEFAULT_GUIDED_TOUR_STATE };
let reviewContext: DailyReviewContextState = { ...DEFAULT_REVIEW_CONTEXT };
let step5WorkstreamUpdates: DailyReviewWorkstreamUpdateItem[] | null = null;
let step5MeetingSummaries: DailyReviewMeetingSummaryItem[] | null = null;
let step1StashItems: DailyReviewStashItem[] | null = null;
let step5Suggestions: DailyReviewStep5SuggestionsState | null = null;
let step3NotesList: DailyReviewStep3NotesState | null = null;
let step3IntegratedQuestions: DailyReviewIntegratedQuestion[] | null = null;
let step3IntegratedActions: DailyReviewIntegratedActionsState | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

/** Replaces the given view fields; unchanged values do not re-render. */
export function patchDrViewStore(patch: Partial<DailyReviewViewState>): void {
  if (!patch) return;
  let changed = false;
  for (const key of Object.keys(patch) as Array<keyof DailyReviewViewState>) {
    if (!Object.is(viewState[key], patch[key])) {
      changed = true;
      break;
    }
  }
  if (!changed) return;
  viewState = { ...viewState, ...patch };
  notify();
}

export function getDrViewState(): DailyReviewViewState {
  return viewState;
}

export function setDrStepStore(stepNum: number): void {
  state = {
    ...state,
    stepNum,
    prevDisabled: stepNum === 1,
    nextDisabled: false,
    regenWrapVisible: stepNum === 5 ? state.regenWrapVisible : false,
    regenPopoverOpen: stepNum === 5 ? state.regenPopoverOpen : false,
  };
  notify();
}

export function syncDrReviewContextStore(next: DailyReviewContextState): void {
  if (
    reviewContext.aiEnabled === next.aiEnabled &&
    reviewContext.reviewDateValue === next.reviewDateValue
  ) {
    return;
  }
  reviewContext = { aiEnabled: next.aiEnabled, reviewDateValue: next.reviewDateValue };
  notify();
}

export function setDrButtonsDisabledStore(prevDisabled: boolean, nextDisabled: boolean): void {
  if (state.prevDisabled === prevDisabled && state.nextDisabled === nextDisabled) return;
  state = { ...state, prevDisabled, nextDisabled };
  notify();
}

export function setDrNextModeStore(nextMode: DailyReviewNextMode): void {
  if (state.nextMode === nextMode) return;
  state = { ...state, nextMode };
  notify();
}

export function setDrRegenVisibilityStore(
  regenWrapVisible: boolean,
  regenBtnVisible?: boolean,
): void {
  state = {
    ...state,
    regenWrapVisible,
    regenBtnVisible: regenBtnVisible === undefined ? state.regenBtnVisible : regenBtnVisible,
    regenPopoverOpen: regenWrapVisible ? state.regenPopoverOpen : false,
  };
  notify();
}

export function setDrRegenPopoverOpenStore(regenPopoverOpen: boolean, clearContext = false): void {
  state = {
    ...state,
    regenPopoverOpen,
    regenContext: clearContext ? '' : state.regenContext,
  };
  notify();
}

export function setDrRegenContextStore(regenContext: string): void {
  if (state.regenContext === regenContext) return;
  state = { ...state, regenContext };
  notify();
}

export function setDrRegenSuggestWorkstreamsStore(regenSuggestWorkstreams: boolean): void {
  if (state.regenSuggestWorkstreams === regenSuggestWorkstreams) return;
  state = { ...state, regenSuggestWorkstreams };
  notify();
}

export function getDrRegenContextValue(): string {
  return state.regenContext.trim();
}

export function getDrRegenSuggestWorkstreamsValue(): boolean {
  return state.regenSuggestWorkstreams;
}

export function openDrGuidedTourStore(
  steps: DailyReviewTourStep[],
  onFinish?: () => void,
): void {
  guidedTourState = {
    open: Array.isArray(steps) && steps.length > 0,
    stepIndex: 0,
    steps: Array.isArray(steps) ? [...steps] : [],
    onFinish,
  };
  notify();
}

export function setDrGuidedTourStepStore(stepIndex: number): void {
  if (!guidedTourState.open || guidedTourState.steps.length === 0) return;
  const clamped = Math.max(0, Math.min(guidedTourState.steps.length - 1, stepIndex));
  if (guidedTourState.stepIndex === clamped) return;
  guidedTourState = {
    ...guidedTourState,
    stepIndex: clamped,
  };
  notify();
}

export function closeDrGuidedTourStore(): void {
  if (!guidedTourState.open) return;
  guidedTourState = { ...DEFAULT_GUIDED_TOUR_STATE };
  notify();
}

export function syncDrStep5WorkstreamUpdatesStore(
  items: DailyReviewWorkstreamUpdateItem[],
): void {
  step5WorkstreamUpdates = Array.isArray(items) ? [...items] : [];
  notify();
}

export function syncDrStep5MeetingSummariesStore(
  items: DailyReviewMeetingSummaryItem[],
): void {
  step5MeetingSummaries = Array.isArray(items) ? [...items] : [];
  notify();
}

export function syncDrStep1StashItemsStore(items: DailyReviewStashItem[]): void {
  step1StashItems = Array.isArray(items) ? [...items] : [];
  notify();
}

export function syncDrStep5SuggestionsStore(
  next: DailyReviewStep5SuggestionsState | null,
): void {
  step5Suggestions = next
    ? {
        mode: next.mode,
        showWorkstreams: Boolean(next.showWorkstreams),
        suggestedWorkstreams: Array.isArray(next.suggestedWorkstreams)
          ? [...next.suggestedWorkstreams]
          : [],
        suggestions: Array.isArray(next.suggestions) ? [...next.suggestions] : [],
      }
    : null;
  notify();
}

export function syncDrStep3NotesListStore(
  next: DailyReviewStep3NotesState | null,
): void {
  step3NotesList = next
    ? {
        emptyAll: Boolean(next.emptyAll),
        emptyNotesMessage: Boolean(next.emptyNotesMessage),
        notes: Array.isArray(next.notes) ? [...next.notes] : [],
        unassociatedEvents: Array.isArray(next.unassociatedEvents)
          ? [...next.unassociatedEvents]
          : [],
      }
    : null;
  notify();
}

export function syncDrStep3IntegratedQuestionsStore(
  questions: DailyReviewIntegratedQuestion[] | null,
): void {
  step3IntegratedQuestions = Array.isArray(questions) ? [...questions] : null;
  notify();
}

export function syncDrStep3IntegratedActionsStore(
  actions: DailyReviewIntegratedActionsState | null,
): void {
  step3IntegratedActions = actions
    ? {
        tabKey: actions.tabKey,
        decisions: Array.isArray(actions.decisions) ? [...actions.decisions] : [],
        todos: Array.isArray(actions.todos) ? [...actions.todos] : [],
      }
    : null;
  notify();
}

export function resetDailyReviewStore(): void {
  state = { ...DEFAULT_STATE };
  guidedTourState = { ...DEFAULT_GUIDED_TOUR_STATE };
  reviewContext = { ...DEFAULT_REVIEW_CONTEXT };
  viewState = { ...DEFAULT_DR_VIEW_STATE };
  step5WorkstreamUpdates = null;
  step5MeetingSummaries = null;
  step1StashItems = null;
  step5Suggestions = null;
  step3NotesList = null;
  step3IntegratedQuestions = null;
  step3IntegratedActions = null;
  notify();
}

export function useDailyReviewFooterState(): DailyReviewFooterState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

export function useDrReviewContext(): DailyReviewContextState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => reviewContext,
    () => reviewContext,
  );
}

export function useDailyReviewGuidedTourState(): DailyReviewGuidedTourState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => guidedTourState,
    () => guidedTourState,
  );
}

export function useDrStep5WorkstreamUpdates(): DailyReviewWorkstreamUpdateItem[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step5WorkstreamUpdates,
    () => step5WorkstreamUpdates,
  );
}

export function useDrStep5MeetingSummaries(): DailyReviewMeetingSummaryItem[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step5MeetingSummaries,
    () => step5MeetingSummaries,
  );
}

export function useDrStep1StashItems(): DailyReviewStashItem[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step1StashItems,
    () => step1StashItems,
  );
}

export function useDrStep5Suggestions(): DailyReviewStep5SuggestionsState | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step5Suggestions,
    () => step5Suggestions,
  );
}

export function useDrStep3NotesList(): DailyReviewStep3NotesState | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step3NotesList,
    () => step3NotesList,
  );
}

export function useDrStep3IntegratedQuestions(): DailyReviewIntegratedQuestion[] | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step3IntegratedQuestions,
    () => step3IntegratedQuestions,
  );
}

export function useDrStep3IntegratedActions(): DailyReviewIntegratedActionsState | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => step3IntegratedActions,
    () => step3IntegratedActions,
  );
}

export function useDrViewState(): DailyReviewViewState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => viewState,
    () => viewState,
  );
}

export const dailyReviewStoreBridge: DailyReviewBridgeApi & DailyReviewViewBridgeApi = {
  setStep: setDrStepStore,
  setButtonsDisabled: setDrButtonsDisabledStore,
  setNextMode: setDrNextModeStore,
  setRegenVisibility: setDrRegenVisibilityStore,
  setRegenPopoverOpen: setDrRegenPopoverOpenStore,
  setRegenSuggestWorkstreams: setDrRegenSuggestWorkstreamsStore,
  getRegenContext: getDrRegenContextValue,
  getRegenSuggestWorkstreams: getDrRegenSuggestWorkstreamsValue,
  openGuidedTour: openDrGuidedTourStore,
  closeGuidedTour: closeDrGuidedTourStore,
  syncStep5WorkstreamUpdates: syncDrStep5WorkstreamUpdatesStore,
  syncStep5MeetingSummaries: syncDrStep5MeetingSummariesStore,
  syncStep1StashItems: syncDrStep1StashItemsStore,
  syncStep5Suggestions: syncDrStep5SuggestionsStore,
  syncStep3NotesList: syncDrStep3NotesListStore,
  syncStep3IntegratedQuestions: syncDrStep3IntegratedQuestionsStore,
  syncStep3IntegratedActions: syncDrStep3IntegratedActionsStore,
  syncReviewContext: syncDrReviewContextStore,
  // Rendered at once: the controller measures and fills these elements right after a patch
  patchView: (patch) => {
    try {
      flushSync(() => patchDrViewStore(patch));
    } catch {
      patchDrViewStore(patch);
    }
  },
  getView: getDrViewState,
};
