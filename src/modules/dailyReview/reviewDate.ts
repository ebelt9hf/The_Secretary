import { dailyReviewStoreBridge } from '../../store/dailyReviewStore';
import { definePart } from './controller';
import { drWin } from './shared';
import type { LLMServiceShape } from './types';

declare let currentPlannerWeekStart: Date | null | undefined;
declare let plannerDisplayDateOverride: string | null | undefined;
declare let plannerInitialFocusDate: string | null | undefined;
declare const LLMService: LLMServiceShape;
declare function formatLocalDateValue(value: Date | string): string;
declare function parseLocalDateValue(value: unknown): Date | null;
declare function updateUrlHash(): void;
declare function getAppLocale(): string;

/** The day that is reviewed. */
export const reviewDatePart = definePart({
  getReviewDateValue(): string {
    if (this.reviewDateValue) return this.reviewDateValue;
    if (typeof this.reviewDate === 'string' && this.reviewDate) return this.reviewDate;
    if (this.reviewDate instanceof Date) return formatLocalDateValue(this.reviewDate);
    return formatLocalDateValue(new Date());
  },

  getReviewDate(): Date {
    const parsed = parseLocalDateValue(this.getReviewDateValue());
    const fallback = new Date();
    const date = parsed || fallback;
    date.setHours(0, 0, 0, 0);
    return date;
  },

  getReviewDateDisplay(): string {
    const date = this.getReviewDate();
    return new Intl.DateTimeFormat(getAppLocale(), {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }).format(date);
  },

  loadIgnoredBlocks(): void {
    const reviewDateStr = this.getReviewDateValue();
    try {
      const stored = localStorage.getItem(`secretary_ignored_blocks_${reviewDateStr}`);
      if (stored) {
        this.ignoredBlockIds = new Set(JSON.parse(stored) as string[]);
      } else {
        this.ignoredBlockIds = new Set();
      }
    } catch (e) {
      console.warn('Failed to load ignored blocks from localStorage', e);
      this.ignoredBlockIds = new Set();
    }
  },

  saveIgnoredBlocks(): void {
    const reviewDateStr = this.getReviewDateValue();
    try {
      localStorage.setItem(`secretary_ignored_blocks_${reviewDateStr}`, JSON.stringify([...this.ignoredBlockIds]));
    } catch (e) {
      console.warn('Failed to save ignored blocks to localStorage', e);
    }
  },

  getPlannerReviewDates(daysCount = 3): string[] {
    const base = this.getReviewDate();
    const dates: string[] = [];
    for (let i = 0; i < daysCount; i++) {
      const date = new Date(base);
      date.setDate(base.getDate() + i);
      dates.push(formatLocalDateValue(date));
    }
    return dates.filter(Boolean);
  },

  // React shows the date input's value from the review context
  syncReviewDateUI(): void {
    this.syncReviewContext();
  },

  // React words the review header and Step 5 from this, so it follows language changes by itself
  syncReviewContext(): void {
    if (typeof window === 'undefined') return;
    dailyReviewStoreBridge?.syncReviewContext?.({
      aiEnabled: typeof LLMService !== 'undefined' && LLMService.isEnabled(),
      reviewDateValue: this.getReviewDateValue()
    });
  },

  updateDailyReviewButtonBadge(): void {
    // Safe no-op hook for button state/badge sync
  },

  syncPlannerForReviewDate(): void {
    plannerDisplayDateOverride = null;
    plannerInitialFocusDate = this.getReviewDateValue();
    if (typeof window !== 'undefined') drWin()._plannerInitialScrollDone = false;

    if (typeof currentPlannerWeekStart !== 'undefined') {
      const reviewDate = this.getReviewDate();
      currentPlannerWeekStart = new Date(reviewDate);
    }
  },

  async setReviewDate(reviewDateValue: string | Date | null, { rerender = true }: { rerender?: boolean } = {}): Promise<void> {
    const parsed = parseLocalDateValue(reviewDateValue) || new Date();
    parsed.setHours(0, 0, 0, 0);
    const normalizedValue = formatLocalDateValue(parsed);
    const changed = normalizedValue !== this.reviewDateValue;

    this.reviewDate = parsed;
    this.reviewDateValue = normalizedValue;
    this.loadIgnoredBlocks();
    this.syncReviewDateUI();

    if (changed) {
      this.plannerQADoneSignature = null;
      this.activeNotePath = null;
      this.todayNotes = [];
      this.currentSuggestions = [];
      this.suggestedWorkstreams = [];
      this.summaryJustGenerated = false;
      this.isGeneratingSummaries = false;

      const bridgeReset = dailyReviewStoreBridge;
      bridgeReset?.syncStep5Suggestions?.(null);
      this.resetAISummaryBuffers();
    }

    if (rerender && this.currentStep) {
      await this.loadStep(this.currentStep);
    }

    if (typeof updateUrlHash === 'function') updateUrlHash();
  },
});
