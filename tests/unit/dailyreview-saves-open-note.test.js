import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mountDailyReviewForTest } from '../helpers/mount-dailyreview.tsx';
import { installDailyReviewModule } from '../../src/modules/dailyReview';

/**
 * 4-Point Audit:
 * 1. Protected Behavior: text just typed in the Daily Review editor is saved before another step or note replaces it.
 * 2. Regression Target: the last seconds of typing were lost, because the pending auto-save was cancelled.
 * 3. Coverage Overlap & Redundancy: the overlay tests cover closing a note, not the editor embedded in the review.
 * 4. Production Code Footprint: none.
 */
describe('Daily Review saves the open note before it is replaced', () => {
  let unmount;
  let order;

  beforeEach(() => {
    order = [];
    global.t = window.t = (key) => key;
    ({ unmount } = mountDailyReviewForTest());
    installDailyReviewModule();
    global.currentNote = window.currentNote = { path: 'notes/a.html' };
    global.hasUnsavedNoteOverlayChanges = window.hasUnsavedNoteOverlayChanges = () => true;
    global.autoSaveNote = window.autoSaveNote = vi.fn(async () => {
      await Promise.resolve();
      order.push('saved');
    });
    global.openNoteOverlay = window.openNoteOverlay = vi.fn(async () => { order.push('opened'); });
  });
  afterEach(() => {
    unmount();
    for (const name of ['currentNote', 'hasUnsavedNoteOverlayChanges', 'autoSaveNote', 'openNoteOverlay']) {
      delete global[name];
      delete window[name];
    }
  });

  it('saves before another note is opened', async () => {
    await window.DailyReviewController.openStandaloneNoteReader('notes/b.html').catch(() => {});
    expect(order.slice(0, 2)).toEqual(['saved', 'opened']);
    expect(window.autoSaveNote).toHaveBeenCalledWith({ silent: true });
  });

  it('saves before another note is selected, but not when the same one is selected again', async () => {
    await window.DailyReviewController.selectNoteForReview('notes/a.html').catch(() => {});
    expect(order).not.toContain('saved');
    await window.DailyReviewController.selectNoteForReview('notes/b.html').catch(() => {});
    expect(order).toContain('saved');
  });

  it('saves before the step changes, and does nothing without changes', async () => {
    await window.DailyReviewController.loadStep(1).catch(() => {});
    expect(window.autoSaveNote).toHaveBeenCalledTimes(1);
    global.hasUnsavedNoteOverlayChanges = window.hasUnsavedNoteOverlayChanges = () => false;
    await window.DailyReviewController.loadStep(1).catch(() => {});
    expect(window.autoSaveNote).toHaveBeenCalledTimes(1);
  });
});
