import type { DailyReviewStep5Tab } from '../store/dailyReviewStore';
import type { DailyReview } from './dailyReview/controller';
import { aiSummaryPart } from './dailyReview/aiSummary';
import { batchProposalsPart } from './dailyReview/batchProposals';
import { calendarStepPart } from './dailyReview/calendarStep';
import { finishPart } from './dailyReview/finish';
import { navigationPart } from './dailyReview/navigation';
import { noteEditorPart } from './dailyReview/noteEditor';
import { noteProposalPart } from './dailyReview/noteProposal';
import { notesLayoutPart } from './dailyReview/notesLayout';
import { notesStepPart } from './dailyReview/notesStep';
import { reviewDatePart } from './dailyReview/reviewDate';
import { sessionPart } from './dailyReview/session';
import { stashStepPart } from './dailyReview/stashStep';
import { statePart } from './dailyReview/state';
import { suggestionsPart } from './dailyReview/suggestions';
import { summaryNotePart } from './dailyReview/summaryNote';
import { workstreamUpdatesPart } from './dailyReview/workstreamUpdates';
import { drWin, _stripHtml } from './dailyReview/shared';

/**
 * The daily review: a guided walk through the stash, the calendar and the notes of a day, ending with its summary.
 *
 * The code is in `dailyReview/`, one file per subject. The parts form one object and call each other through `this`, so a
 * name may exist in one part only.
 */
const DailyReviewController: DailyReview = {
  ...statePart,
  ...sessionPart,
  ...navigationPart,
  ...reviewDatePart,
  ...stashStepPart,
  ...calendarStepPart,
  ...noteEditorPart,
  ...notesLayoutPart,
  ...notesStepPart,
  ...batchProposalsPart,
  ...noteProposalPart,
  ...summaryNotePart,
  ...workstreamUpdatesPart,
  ...aiSummaryPart,
  ...suggestionsPart,
  ...finishPart,
};

// Expose functions globally for app.html event handlers
const _drGlobal = drWin();
_drGlobal.startDailyReview = (reviewDateValue = null, targetStep = 0) => DailyReviewController.start(reviewDateValue, targetStep);
_drGlobal.startDailyReviewForSelectedDate = () => DailyReviewController.startForSelectedDate();
_drGlobal.confirmQuitDailyReview = () => DailyReviewController.confirmQuit();
_drGlobal.navigateDailyReviewStep = (dir: number) => DailyReviewController.navigateStep(dir);
_drGlobal.commitDailyReviewFinal = () => DailyReviewController.commitFinal();
_drGlobal.switchStep5Tab = (tabName: DailyReviewStep5Tab) => DailyReviewController.switchStep5Tab(tabName);
_drGlobal.refreshStep5SummariesList = () => DailyReviewController.refreshStep5SummariesList();
_drGlobal.openStandaloneNoteReader = (path: string) => DailyReviewController.openStandaloneNoteReader(path);
_drGlobal.DailyReviewController = DailyReviewController;
_drGlobal.toggleSuggestWorkstreams = (enabled: boolean) => DailyReviewController.toggleSuggestWorkstreams(enabled);
_drGlobal.finalStep = (options) => DailyReviewController.finalStep(options);
_drGlobal.finalstep = (options) => DailyReviewController.finalstep(options);
_drGlobal.finalizeStep = (options) => DailyReviewController.finalizeStep(options);
_drGlobal.finalizeSummary = (options) => DailyReviewController.finalizeSummary(options);

export function installDailyReviewModule(): void {
  const g: Record<string, unknown> = typeof window !== "undefined" ? (window as unknown as Record<string, unknown>) : (globalThis as unknown as Record<string, unknown>);
  const exportsObj: Record<string, unknown> = {
    _stripHtml,
    DailyReviewController
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== "undefined") {
      g[k] = v;
      if (typeof globalThis !== "undefined") {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
