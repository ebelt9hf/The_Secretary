import type { aiSummaryPart } from './aiSummary';
import type { batchProposalsPart } from './batchProposals';
import type { calendarStepPart } from './calendarStep';
import type { finishPart } from './finish';
import type { navigationPart } from './navigation';
import type { noteEditorPart } from './noteEditor';
import type { noteProposalPart } from './noteProposal';
import type { notesLayoutPart } from './notesLayout';
import type { notesStepPart } from './notesStep';
import type { reviewDatePart } from './reviewDate';
import type { sessionPart } from './session';
import type { stashStepPart } from './stashStep';
import type { statePart } from './state';
import type { suggestionsPart } from './suggestions';
import type { summaryNotePart } from './summaryNote';
import type { workstreamUpdatesPart } from './workstreamUpdates';

/** The whole daily review, as its parts see it through `this`. */
export interface DailyReview extends
  Part<typeof statePart>,
  Part<typeof sessionPart>,
  Part<typeof navigationPart>,
  Part<typeof reviewDatePart>,
  Part<typeof stashStepPart>,
  Part<typeof calendarStepPart>,
  Part<typeof noteEditorPart>,
  Part<typeof notesLayoutPart>,
  Part<typeof notesStepPart>,
  Part<typeof batchProposalsPart>,
  Part<typeof noteProposalPart>,
  Part<typeof summaryNotePart>,
  Part<typeof workstreamUpdatesPart>,
  Part<typeof aiSummaryPart>,
  Part<typeof suggestionsPart>,
  Part<typeof finishPart> {}

type Part<T> = { [K in keyof T]: T[K] };

/** Marks an object as a part of the daily review: `this` in its functions is the whole review, not only the part. */
export function definePart<T extends object>(part: T & ThisType<DailyReview>): T {
  return part;
}
