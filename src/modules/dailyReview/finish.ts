import { definePart } from './controller';
import { drWin } from './shared';
import type { DailyReviewNoteItem } from './types';

declare const manifest: DailyReviewNoteItem[];
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function markDailyReviewDateReviewed(dateStr: string): void;
declare function getNoteWorkstreams(note: DailyReviewNoteItem): string[];
declare function saveMajorTopicMemory(ws: string, payload: Record<string, unknown>): Promise<void>;

/** Finishing the review. */
export const finishPart = definePart({
  /**
   * Render Step 4: Final commit screen
   */
  renderStep4(): void {
    // Nothing special to render dynamically for step 4, button action handles final commit.
  },

  /**
   * Final commit button click
   */
  async commitFinal(): Promise<void> {
    markDailyReviewDateReviewed(this.getReviewDateValue());
    // Auto-update Workstream Memories for all notes reviewed on this day
    try {
      const dayNotes = (typeof manifest !== 'undefined' ? manifest : []).filter(n => n && n.date === this.getReviewDateValue());
      for (const n of dayNotes) {
        const noteWsList = (typeof getNoteWorkstreams === 'function') ? getNoteWorkstreams(n) : (n.workstream ? [n.workstream] : []);
        for (const ws of noteWsList) {
          if (typeof saveMajorTopicMemory === 'function' && ws) {
            await saveMajorTopicMemory(ws, {
              status: 'active',
              lastNoteId: n.id || '',
              lastNoteTitle: n.title || ''
            });
          }
        }
      }
    } catch (_e) {}
    if (this.reviewSessionStartTime) {
      try {
        const durationMs = Date.now() - this.reviewSessionStartTime;
        const durationMinutes = durationMs / (60 * 1000);
        const dayNotes = (typeof manifest !== 'undefined' ? manifest : []).filter(n => n && n.date === this.getReviewDateValue());
        const timeTracker = drWin().DailyReviewTimeTracker;
        if (timeTracker && typeof timeTracker.recordSession === 'function') {
          timeTracker.recordSession(this.getReviewDateValue(), durationMinutes, dayNotes.length);
        }
      } catch (_eTrack) {
        console.warn('Failed to record Daily Review duration', _eTrack);
      }
    }
    toast(t('dailyreview.dayClosedToast'));
    await this.close();
  },
});
