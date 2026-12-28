import { sanitizeUntrustedHtml } from '../../services/htmlSanitizer';
import { noteEditorStoreBridge } from '../../store/noteEditorHostStore';
import { dailyReviewStoreBridge } from '../../store/dailyReviewStore';
import type { DailyReviewIntegratedTab, DailyReviewStep5Tab, DailyReviewViewState } from '../../store/dailyReviewStore';
import { overlaysRepository } from '../../store/ui/overlaysRepository';
import { definePart } from './controller';
import { _stripHtml } from './shared';
import type {
  DailyReviewNoteItem,
  DailyReviewStashEntry,
  DailyReviewWorkstreamUpdateStatus,
  DailyReviewSuggestedWorkstreamItem,
  DailyReviewSuggestionEntry,
  DailyReviewNoteProposal,
} from './types';

/** What the review remembers while it is open, and the view it hands to React. */
export const statePart = definePart({
  currentStep: 0,
  stashItems: [] as DailyReviewStashEntry[],
  todayNotes: [] as DailyReviewNoteItem[],
  activeNotePath: null as string | null,
  activeRoutingStashId: null as string | null,
  activeRoutingModalId: null as string | null, // dialog the stash item was sent to (the planner dialog holds the id itself)
  reviewDate: null as Date | string | null,
  reviewDateValue: null as string | null,
  plannerQASignature: null as string | null,
  plannerQADoneSignature: null as string | null,
  originalTab: null as string | null,
  step3PlannerVisible: true,
  plannerReviewDefaultApplied: false,
  step3NotePaneVisible: true,
  step3NotePaneWidth: null as number | null,
  isGeneratingSummaries: false,
  noteProposals: {} as Record<string, DailyReviewNoteProposal>,
  batchState: {
    active: false,
    cancelled: false,
    currentIndex: 0,
    totalCount: 0,
    abortController: null as AbortController | null,
  },
  integratedActiveTab: 'A' as DailyReviewIntegratedTab | null,
  viewingIntegratedProposal: false,
  // Hidden buffers of the Step 5 summary; React shows them from the view state
  aiSummaryTitle: '',
  aiSummaryHtml: '',
  step5ActiveTab: 'note' as DailyReviewStep5Tab,
  integratedFeedbackOpen: false,
  lockedNoteWindow: null as { noteId: string | null; notePath: string } | null,
  reviewSessionStartTime: null as number | null,
  isClosingDay: false,
  ignoredBlockIds: new Set<string>(),
  currentSuggestions: [] as DailyReviewSuggestionEntry[],
  suggestedWorkstreams: [] as DailyReviewSuggestedWorkstreamItem[],
  summaryJustGenerated: false,
  extractedWorkstreamUpdates: [] as DailyReviewWorkstreamUpdateStatus[],
  workstreamUpdateStatuses: [] as DailyReviewWorkstreamUpdateStatus[],
  workstreamUpdatesAbortController: null as AbortController | null,
  workstreamSyncPromise: null as Promise<void> | null,
  aiAbortController: null as AbortController | null,
  _openNotesListenerBound: false,
  _finalizingNotePath: null as string | null,
  _pendingStashDeletes: null as Set<string> | null,
  _step3Resize: null as { startX: number; startWidth: number } | null,
  _step3ResizeBound: false,
  _autosaveSummaryTimer: null as ReturnType<typeof setTimeout> | null,

  // Keep track of original planner parent to restore on quit/finish
  plannerOriginalParent: null as HTMLElement | null,
  originalPlannerViewMode: null as string | null,
  originalPlannerWeekStart: null as Date | null,
  originalRelatedNotesOpen: null as boolean | null,

  // Store original globals to restore when review finishes
  originalCreateNewTodo: null as ((...args: unknown[]) => unknown) | null,
  originalCreateNewNote: null as ((...args: unknown[]) => unknown) | null,
  originalOpenPlannerModal: null as ((...args: unknown[]) => unknown) | null,
  interceptorsHooked: false,

  /**
   * Hand what the wizard shows to React (src/store/dailyReviewStore.ts). No-op without React.
   */
  setView(patch: Partial<DailyReviewViewState>): void {
    if (typeof window === 'undefined') return;
    dailyReviewStoreBridge?.patchView?.(patch);
  },

  getView(): DailyReviewViewState | null {
    if (typeof window === 'undefined') return null;
    return dailyReviewStoreBridge?.getView?.() || null;
  },

  /** Marks the overlay open or closed for other modules (`overlaysRepository`). */
  setOverlayOpen(open: boolean): void {
    overlaysRepository.set('dailyReview', !!open);
  },

  /** Shows or hides the note editor's overlay dialog, and renders it before returning. */
  setNoteEditOverlayVisible(isVisible: boolean): void {
    overlaysRepository.set('noteEdit', !!isVisible);
    if (typeof window !== 'undefined') noteEditorStoreBridge?.flush?.();
  },

  setAISummaryTitle(title: unknown): void {
    this.aiSummaryTitle = typeof title === 'string' ? title : '';
    this.setView({ aiSummaryTitle: this.aiSummaryTitle });
    this.scheduleAutosaveAISummaryNote();
  },

  setAISummaryContent(html: unknown): void {
    this.aiSummaryHtml = sanitizeUntrustedHtml(html);
    this.setView({ aiSummaryHtml: this.aiSummaryHtml });
  },

  resetAISummaryBuffers(): void {
    this.aiSummaryTitle = '';
    this.aiSummaryHtml = '';
    this.setView({ aiSummaryTitle: '', aiSummaryHtml: '' });
  },

  getAISummaryText(): string {
    return _stripHtml(this.aiSummaryHtml || '').trim();
  },
});
