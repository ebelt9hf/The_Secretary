import { dailyReviewStoreBridge } from '../../store/dailyReviewStore';
import type { DailyReviewStepDomId } from '../../store/dailyReviewStore';
import { definePart } from './controller';
import type { DailyReviewNoteItem, DailyReviewPlannerEvent, StashServiceShape, LLMServiceShape } from './types';

declare const manifest: DailyReviewNoteItem[];
declare const plannerEvents: DailyReviewPlannerEvent[];
declare const StashService: StashServiceShape;
declare const LLMService: LLMServiceShape;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function isDateCoveredByOoo(dateStr: string): boolean;
declare function getCoveringOooEvent(dateStr: string): DailyReviewPlannerEvent | null;

/** Moving between the steps, and choosing the day. */
export const navigationPart = definePart({
  /**
   * Move between steps with validation
   */
  async navigateStep(dir: number): Promise<void> {
    if (this.isGeneratingSummaries) {
      return;
    }
    const totalSteps = 5;
    if (this.currentStep === 5 && dir === 1) {
      if (this.isClosingDay) return;
      this.isClosingDay = true;
      const drBridge = dailyReviewStoreBridge;
      drBridge?.setButtonsDisabled?.(true, true);

      try {
        // If workstreams are still syncing in the background, wait for them to finish (with a safety timeout)
        const isSyncing = Array.isArray(this.workstreamUpdateStatuses) && this.workstreamUpdateStatuses.some(u => u.status === 'syncing');
        if (isSyncing && this.workstreamSyncPromise) {
          drBridge?.setNextMode?.('waiting');
          await Promise.race([
            this.workstreamSyncPromise,
            new Promise(resolve => setTimeout(resolve, 20000))
          ]);
        }

        drBridge?.setNextMode?.('closing');

        // Step 5 -> Finish: save daily summary and commit
        const saved = await this.saveAISummaryNote();
        if (!saved) {
          this.isClosingDay = false;
          drBridge?.setButtonsDisabled?.(false, false);
          drBridge?.setNextMode?.('commit');
          return; // Stop navigation if saving failed
        }
        await this.commitFinal();
      } catch (err) {
        console.error('Error closing daily review:', err);
        toast(err instanceof Error ? err.message : String(err), true);
        this.isClosingDay = false;
        drBridge?.setButtonsDisabled?.(false, false);
        drBridge?.setNextMode?.('commit');
      }
      return; // Close overlay and finish review
    }
    const targetStep = this.currentStep + dir;
    if (targetStep < 1 || targetStep > totalSteps) return;

    // Step 2 -> Step 3 transition validation: stash must be empty
    if (this.currentStep === 2 && dir === 1) {
      this.stashItems = await StashService.list();
      if (this.stashItems.length > 0) {
        toast(t('dailyreview.emptyStashWarning'), true);
        return;
      }
    }

    // Step 3 -> Step 4 transition: mark planner QA complete
    if (this.currentStep === 3 && dir === 1) {
      this.markPlannerQAComplete();
    }

    // Step 4 -> Step 5 transition: notes review and summaries generation
    if (this.currentStep === 4 && dir === 1) {
      const pending = this.todayNotes.filter(note => {
        const found = (typeof manifest !== 'undefined' ? manifest : []).find(n => n.path === note.path);
        return !(found && found.reviewed);
      });
      if (pending.length > 0) {
        toast(t('dailyreview.notesReviewedWarning'), true);
        return;
      }

      // Validate unassociated blocks are either associated or ignored
      const reviewDateStr = this.getReviewDateValue();
      const unassociatedEvents = (Array.isArray(plannerEvents) ? plannerEvents : [])
        .filter(ev => ev && ev.date === reviewDateStr && !ev.noteId && ev.type !== 'custom' && ev.type !== 'ooo');
      const unresolvedBlock = unassociatedEvents.find(ev => !this.ignoredBlockIds.has(ev.id));
      if (unresolvedBlock) {
        toast(t('dailyreview.unresolvedBlocksWarning') || 'Veuillez associer, créer ou ignorer une note pour tous les blocs horaires.', true);
        return;
      }

      await this.loadStep(5);
      return;
    }

    await this.loadStep(targetStep);
  },

  getStepMapping(stepNum: number): { domId: DailyReviewStepDomId; render: () => Promise<void> | void; descKey: string } | null {
    const mapping: Record<number, { domId: DailyReviewStepDomId; render: () => Promise<void> | void; descKey: string }> = {
      1: { domId: 'dr-step-date-select', render: () => this.renderDateSelectStep(), descKey: 'dailyreview.step1Desc' },
      2: { domId: 'dr-step-1', render: () => this.renderStep1(), descKey: 'dailyreview.step2Desc' },
      3: { domId: 'dr-step-2', render: () => this.renderStep2(), descKey: 'dailyreview.step3Desc' },
      4: { domId: 'dr-step-3', render: () => this.renderStep3(), descKey: 'dailyreview.step4Desc' },
      5: { domId: 'dr-step-ai', render: () => this.renderAISummaryStep(), descKey: 'dailyreview.stepAIDesc' }
    };
    return mapping[stepNum] || null;
  },

  /**
   * Load and render a specific step
   */
  async loadStep(stepNum: number): Promise<void> {
    await this.saveOpenNote();
    if (stepNum === 2) {
      this.stashItems = await StashService.list();
      if (this.stashItems.length === 0) {
        const nextStep = (this.currentStep <= 2) ? 3 : 1;
        return this.loadStep(nextStep);
      }
    }

    if (stepNum !== 4 && stepNum !== 5) {
      this.restoreStep3NoteEditor();
    }
    this.currentStep = stepNum;
    this.setStepTitle(stepNum);

    const stepInfo = this.getStepMapping(stepNum);

    // Step description in the header, and which step container is shown
    if (stepInfo) {
      let headerDesc = '';
      if (stepInfo.descKey === 'dailyreview.stepAIDesc') {
        const isAIEnabled = typeof LLMService !== 'undefined' && LLMService.isEnabled();
        headerDesc = isAIEnabled ? (t('dailyreview.stepAIDesc') || 'Review and edit the summary of your day\'s notes and activities.') : (t('dailyreview.stepManualSummaryDesc') || 'Write a summary of your day\'s notes and activities.');
      } else {
        headerDesc = t(stepInfo.descKey) || '';
      }
      this.setView({ headerDesc, activeStepId: stepInfo.domId });
    }

    const drBridge = dailyReviewStoreBridge;
    if (drBridge) {
      drBridge.setStep(stepNum);
      if (stepNum === 5) {
        const isSyncing = Array.isArray(this.workstreamUpdateStatuses) && this.workstreamUpdateStatuses.some(u => u.status === 'syncing');
        drBridge.setNextMode(isSyncing ? 'syncing' : 'commit');
      } else if (stepNum === 4) {
        drBridge.setNextMode('confirmNext');
        drBridge.setRegenVisibility(false);
      } else {
        drBridge.setNextMode('next');
        drBridge.setRegenVisibility(false);
      }
    }

    // Run step specific render action
    if (stepInfo) {
      await stepInfo.render();
    }
  },

  // The date input calls setReviewDate itself when the user picks a day
  async renderDateSelectStep(): Promise<void> {
    this.syncReviewDateUI();
  },

  async startForSelectedDate(): Promise<void> {
    const selectedDate = this.getReviewDateValue();
    if (typeof isDateCoveredByOoo === 'function' && isDateCoveredByOoo(selectedDate)) {
      const oooEv = typeof getCoveringOooEvent === 'function' ? getCoveringOooEvent(selectedDate) : null;
      const oooTitle = oooEv?.title || (typeof t === 'function' ? t('planner.ooo') : null) || 'Out of Office';
      const msg = typeof t === 'function'
        ? t('dailyreview.oooDayAutoReviewed', { title: oooTitle })
        : `${oooTitle}: This day is marked as Out of Office and is already automatically reviewed.`;
      if (typeof toast === 'function') toast(msg);
      return;
    }
    await this.setReviewDate(selectedDate);
    await this.loadStep(2);
  },
});
