import { dailyReviewStoreBridge, getDrElement } from '../../store/dailyReviewStore';
import { getPlannerPanelElement, setPlannerEmbeddedInDailyReview } from '../../store/plannerStore';
import { definePart } from './controller';
import { drWin } from './shared';
import type { DailyReviewNoteItem, DailyReviewPlannerEvent } from './types';

declare const currentNote: DailyReviewNoteItem | null | undefined;
declare let relatedNotesOpen: boolean | null | undefined;
declare let plannerViewMode: string | undefined;
declare let currentPlannerWeekStart: Date | null | undefined;
declare let plannerDisplayDateOverride: string | null | undefined;
declare let plannerInitialFocusDate: string | null | undefined;
declare const activeTab: string | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function formatLocalDateValue(value: Date | string): string;
declare function parseLocalDateValue(value: unknown): Date | null;
declare function isDateCoveredByOoo(dateStr: string): boolean;
declare function getCoveringOooEvent(dateStr: string): DailyReviewPlannerEvent | null;
declare function switchTab(tab: string): Promise<void> | void;
declare function showConfirmDialog(msg: string, opts?: Record<string, unknown>): Promise<boolean>;
declare function setPlannerViewMode(mode: string): void;
declare function renderPlanner(): void;
declare function updateUrlHash(): void;
declare function loadManifest(): Promise<void>;
declare function autoSaveNote(opts?: { silent?: boolean }): void | Promise<unknown>;
declare function hasUnsavedNoteOverlayChanges(): boolean;

/** Starting, pausing, resuming and closing the review. */
export const sessionPart = definePart({
  /**
   * Start the Daily Review wizard
   */
  async start(reviewDateValue: string | Date | null = null, targetStep = 0): Promise<void> {
    const targetDateStr = reviewDateValue
      ? (typeof formatLocalDateValue === 'function' ? formatLocalDateValue(reviewDateValue) : String(reviewDateValue).slice(0, 10))
      : (typeof formatLocalDateValue === 'function' ? formatLocalDateValue(new Date()) : new Date().toISOString().slice(0, 10));

    if (typeof isDateCoveredByOoo === 'function' && isDateCoveredByOoo(targetDateStr)) {
      const oooEv = typeof getCoveringOooEvent === 'function' ? getCoveringOooEvent(targetDateStr) : null;
      const oooTitle = oooEv?.title || (typeof t === 'function' ? t('planner.ooo') : null) || 'Out of Office';
      const msg = typeof t === 'function'
        ? t('dailyreview.oooDayAutoReviewed', { title: oooTitle })
        : `${oooTitle}: This day is marked as Out of Office and is already automatically reviewed.`;
      if (typeof toast === 'function') toast(msg);
      return;
    }

    const isNewDate = reviewDateValue && reviewDateValue !== this.reviewDateValue;

    if (this.currentStep > 0 && !isNewDate) {
      if (targetStep > 0 && targetStep !== this.currentStep) {
        this.currentStep = targetStep;
      }
      await switchTab('daily-review');
      return;
    }

    const overlay = getDrElement('overlay');
    if (!overlay) return;

    this.originalTab = (typeof activeTab === 'string' && activeTab !== 'daily-review')
      ? activeTab
      : (this.originalTab && this.originalTab !== 'daily-review' ? this.originalTab : 'retro');
    this.reviewSessionStartTime = Date.now();

    // Save original planner DOM parent if not saved yet
    const planner = getPlannerPanelElement();
    if (planner && !this.plannerOriginalParent) {
      this.plannerOriginalParent = planner.parentElement;
    }
    
    // Save original planner view mode and start date
    this.originalPlannerViewMode = typeof plannerViewMode !== 'undefined' ? plannerViewMode : 'week';
    this.originalPlannerWeekStart = typeof currentPlannerWeekStart !== 'undefined' ? currentPlannerWeekStart : null;

    // Set layout & state
    this.currentStep = targetStep || 1;
    this.activeRoutingStashId = null;
    this.activeNotePath = null;
    this.reviewDate = null;
    this.reviewDateValue = null;
    this.plannerQASignature = null;
    this.plannerQADoneSignature = null;
    this.step3PlannerVisible = true;
    this.plannerReviewDefaultApplied = false;
    this.step3NotePaneVisible = true;
    this.step3NotePaneWidth = this.loadStep3NotePaneWidth();
    this.originalRelatedNotesOpen = typeof relatedNotesOpen !== 'undefined' ? relatedNotesOpen : null;
    this.ignoredBlockIds = new Set();
    this.currentSuggestions = [];
    this.suggestedWorkstreams = [];
    this.summaryJustGenerated = false;
    this.isGeneratingSummaries = false;
    this.todayNotes = [];

    if (typeof window !== 'undefined') {
      dailyReviewStoreBridge?.syncStep5Suggestions?.(null);
    }
    this.resetAISummaryBuffers();

    const defaultReviewDate = new Date();
    this.setReviewDate(reviewDateValue || defaultReviewDate, { rerender: false });
    
    // Hide main edit overlay if open
    this.setNoteEditOverlayVisible(false);

    this.initOpenNotesListener();
    this.setOverlayOpen(true);

    if (this.currentStep === 5) {
      this.todayNotes = this.collectTodayNotes();
    }

    await switchTab('daily-review');
    await this.loadStep(this.currentStep);

    // Auto-trigger guided tour if first time entering Daily Review
    setTimeout(() => {
      try {
        if (localStorage.getItem('secretary_daily_review_guided_seen') !== 'true') {
          this.startGuidedTour();
        }
      } catch (e) {}
    }, 400);
  },

  /**
   * Interactive 4-step guided tour for Daily Review
   */
  startGuidedTour(): void {
    const steps = [
      {
        title: (typeof t === 'function' && t('tutorial.dailyReviewGuide.step1Title')) || '1/4 Inbox & Stash Triage',
        text: (typeof t === 'function' && t('tutorial.dailyReviewGuide.step1Text')) || 'Passez en revue les notes rapides du stash. Transformez-les en tâches, notes de réunion ou classez-les.',
      },
      {
        title: (typeof t === 'function' && t('tutorial.dailyReviewGuide.step2Title')) || '2/4 Planner & Calendar Audit',
        text: (typeof t === 'function' && t('tutorial.dailyReviewGuide.step2Text')) || 'Ajustez l\'emploi du temps d\'aujourd\'hui selon la réalité. Validez les réunions effectuées et planifiez demain.',
      },
      {
        title: (typeof t === 'function' && t('tutorial.dailyReviewGuide.step3Title')) || '3/4 AI Notes & Decisions Extraction',
        text: (typeof t === 'function' && t('tutorial.dailyReviewGuide.step3Text')) || 'Générez des résumés IA pour vos notes du jour et extrayez automatiquement les décisions stratégiques.',
      },
      {
        title: (typeof t === 'function' && t('tutorial.dailyReviewGuide.step4Title')) || '4/4 Day Wrap-Up & Clear Slate',
        text: (typeof t === 'function' && t('tutorial.dailyReviewGuide.step4Text')) || 'Confirmez vos priorités pour demain et terminez votre journée avec une boîte de réception vide et l\'esprit serein.',
      }
    ];

    const bridge = dailyReviewStoreBridge;
    bridge?.openGuidedTour?.(steps, () => {
      try {
        localStorage.setItem('secretary_daily_review_guided_seen', 'true');
      } catch (e) {}
    });
  },

  /**
   * Quit the wizard with confirmation
   */
  async confirmQuit(): Promise<void> {
    const confirmed = await showConfirmDialog(t('dailyreview.quitConfirm'), {
      title: t('dailyreview.quitTitle'),
      confirmLabel: t('dailyreview.quitBtn'),
      isDanger: true
    });
    if (confirmed) {
      await this.close();
    }
  },

  /**
   * Pause the wizard and restore DOM state
   */
  pause(): void {
    this.setOverlayOpen(false);
    this.cancelBatchPerfectNotes();
    this.switchToRawEditor();
    this.restoreStep3NoteEditor();

    if (typeof relatedNotesOpen !== 'undefined' && this.originalRelatedNotesOpen !== null) {
      relatedNotesOpen = this.originalRelatedNotesOpen;
    }

    // Restore planner to its original parent
    setPlannerEmbeddedInDailyReview(false);
    const planner = getPlannerPanelElement();
    if (planner && this.plannerOriginalParent) {
      this.plannerOriginalParent.appendChild(planner);
      
      const currentTab = typeof activeTab !== 'undefined' ? activeTab : 'notes';
      planner.style.display = (currentTab === 'planner') ? 'flex' : 'none';
      
      // Restore planner view mode & week start date
      if (typeof setPlannerViewMode === 'function' && this.originalPlannerViewMode) {
        setPlannerViewMode(this.originalPlannerViewMode);
      }
      if (typeof currentPlannerWeekStart !== 'undefined') {
        currentPlannerWeekStart = this.originalPlannerWeekStart;
      }
      if (typeof renderPlanner === 'function') {
        renderPlanner();
      }
    }

    // Unhook interceptors
    this.unhookInterceptors();
  },

  /**
   * Close the wizard, reset state and restore DOM
   */
  async close(): Promise<void> {
    this.pause();

    // switchTab (js/app-shell.js) hides #daily-review-overlay when it leaves the tab below
    this.endStep3Resize();
    this.plannerReviewDefaultApplied = false;

    plannerDisplayDateOverride = null;
    plannerInitialFocusDate = null;
    if (typeof window !== 'undefined') drWin()._plannerInitialScrollDone = false;

    // Reset state
    this.currentStep = 0;
    this.activeRoutingStashId = null;
    this.activeNotePath = null;
    this.todayNotes = [];
    this.isClosingDay = false;

    const todayReviewValue = formatLocalDateValue(new Date());
    this.reviewDate = parseLocalDateValue(todayReviewValue) || new Date();
    this.reviewDateValue = todayReviewValue;
    this.syncReviewDateUI();

    if (typeof renderPlanner === 'function') {
      try { renderPlanner(); } catch (_e) {}
    }

    this.currentStep = 0;
    this.activeRoutingStashId = null;
    this.activeNotePath = null;
    this.todayNotes = [];

    const returnTab = (this.originalTab && this.originalTab !== 'daily-review') ? this.originalTab : 'retro';
    this.originalTab = null;

    if (typeof updateUrlHash === 'function') updateUrlHash();
    if (typeof switchTab === 'function') {
      await switchTab(returnTab);
    }
    const win = drWin();
    if (typeof win.updateRetroFlashAndHoverState === 'function') {
      win.updateRetroFlashAndHoverState();
    }
  },

  /**
   * Resume the wizard
   */
  // Called by switchTab (js/app-shell.js), which has already shown #daily-review-overlay
  async resume(): Promise<void> {
    try {
      if (typeof loadManifest === 'function') await loadManifest();
    } catch (e) {}

    this.setOverlayOpen(true);

    if (this.currentStep === 0) {
      this.currentStep = 1;
    }
    this.syncReviewDateUI();
    this.hookInterceptors();
    await this.loadStep(this.currentStep);
  },

  /**
   * Saves what was just typed in the embedded editor. Its overlay counts as closed, so
   * openNoteOverlay and switchTab do not save it, and they cancel the pending auto-save.
   * Not a final save: that one renames the file after the note's id, and the review looks up
   * the daily summary by its path.
   */
  async saveOpenNote(): Promise<void> {
    if (typeof currentNote === 'undefined' || !currentNote) return;
    if (typeof hasUnsavedNoteOverlayChanges !== 'function' || !hasUnsavedNoteOverlayChanges()) return;
    try {
      if (typeof autoSaveNote === 'function') await autoSaveNote({ silent: true });
    } catch (e) {
      console.warn('Could not save the open note', e);
    }
  },
});
