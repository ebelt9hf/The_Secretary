import type { DailyReview } from './controller';
import { actionOf, parseAnswer } from './summaryAnswer';
import { describeDay } from './summaryContext';
import { buildFinalPrompt, buildResearchPrompt, type ResearchPromptInput, type SummaryDraft } from './summaryPrompts';
import type {
  DailyReviewParsedNote,
  DailyReviewSuggestedWorkstreamItem,
  DailyReviewWorkstreamUpdateStatus,
  LLMServiceShape,
  StorageAPIShape,
} from './types';

declare const StorageAPI: StorageAPIShape;
declare const LLMService: LLMServiceShape;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function parseNoteHTML(html: string): DailyReviewParsedNote;

const MAX_RESEARCH_TURNS = 4; // in which the AI may read notes and update its draft; one more to finish

/** What stays the same in all turns. */
export interface SummaryTask extends Pick<ResearchPromptInput,
  'lang' | 'reviewDateDisplay' | 'workstreamCatalogContext' | 'existingTodosContext' | 'prevSummariesContext' |
  'existingSummaryText' | 'userInstructions'> {
  reviewDateStr: string;
  systemInstruction: string;
  signal: AbortSignal | undefined;
}

export interface SummaryResult {
  summary?: unknown;
  suggestions?: unknown;
  workstream_updates?: DailyReviewWorkstreamUpdateStatus[];
  suggested_workstreams?: DailyReviewSuggestedWorkstreamItem[];
}

export interface AgentDraft extends SummaryDraft {
  workstreamUpdates: DailyReviewWorkstreamUpdateStatus[];
  suggestedWorkstreams: DailyReviewSuggestedWorkstreamItem[];
}

const propertiesOf = (parsed: Record<string, unknown>): Record<string, unknown> =>
  (parsed.properties || parsed.args || parsed.parameters || parsed) as Record<string, unknown>;

function stopIfAborted(signal: AbortSignal | undefined): void {
  if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
}

async function ask(task: SummaryTask, content: string): Promise<{ parsed: Record<string, unknown> | null | undefined; reply?: string }> {
  const answer = await LLMService.chat(
    [{ role: 'system', content: task.systemInstruction }, { role: 'user', content }],
    { temperature: 0.3, reasoningEffort: 'low', signal: task.signal },
  );
  stopIfAborted(task.signal);
  return { parsed: parseAnswer(answer), reply: answer.reply };
}

/** Reads a note for the AI. It sees the text from the next turn on. */
async function readNoteDetail(
  review: DailyReview,
  props: Record<string, unknown>,
  activeNoteDetails: Record<number, string>,
  draft: AgentDraft,
): Promise<void> {
  const rawIdx = props.note_index !== undefined ? props.note_index : (props.index !== undefined ? props.index : props.idx);
  const idx = parseInt(String(rawIdx), 10);
  if (!Number.isInteger(idx) || idx < 0 || idx >= review.todayNotes.length) {
    console.warn('Invalid note_index requested by agent', props.note_index);
    return;
  }
  const note = review.todayNotes[idx];
  review.setView({ aiLoadingDetails: t('dailyreview.aiReadingNote', { title: note.title }) });
  try {
    const html = await StorageAPI.readNoteContent(note.path);
    const parsedHtml = (typeof parseNoteHTML === 'function') ? parseNoteHTML(html) : { mainHTML: html };
    const mainH = parsedHtml?.mainHTML || html || '';
    const noteText = (typeof DOMParser !== 'undefined')
      ? (new DOMParser().parseFromString('<div>' + mainH + '</div>', 'text/html').body?.textContent || '')
      : String(mainH).replace(/<[^>]*>/g, ' ');
    activeNoteDetails[idx] = noteText.slice(0, 3000);
    draft.scratchpad += `\n- Read full note [${idx}] "${note.title}".`;
  } catch (err) {
    activeNoteDetails[idx] = `Error reading note: ${err instanceof Error ? err.message : String(err)}`;
  }
}

function updateDraft(draft: AgentDraft, props: Record<string, unknown>): void {
  draft.scratchpad = typeof props.scratchpad_content === 'string' ? props.scratchpad_content : (typeof props.scratchpad === 'string' ? props.scratchpad : draft.scratchpad);
  draft.draftSummary = typeof props.draft_summary === 'string' ? props.draft_summary : (typeof props.summary === 'string' ? props.summary : draft.draftSummary);
  draft.draftSuggestions = typeof props.draft_suggestions === 'string' ? props.draft_suggestions : (Array.isArray(props.draft_suggestions) ? props.draft_suggestions.join('\n') : draft.draftSuggestions);
  if (Array.isArray(props.draft_workstream_updates) || Array.isArray(props.workstream_updates)) {
    draft.workstreamUpdates = (props.draft_workstream_updates || props.workstream_updates) as DailyReviewWorkstreamUpdateStatus[];
  }
  if (Array.isArray(props.draft_suggested_workstreams) || Array.isArray(props.suggested_workstreams)) {
    draft.suggestedWorkstreams = (props.draft_suggested_workstreams || props.suggested_workstreams) as DailyReviewSuggestedWorkstreamItem[];
  }
}

const finalWorkstreams = (props: Record<string, unknown>, draft: AgentDraft): Pick<SummaryResult, 'workstream_updates' | 'suggested_workstreams'> => ({
  workstream_updates: (props.workstream_updates || props.draft_workstream_updates || draft.workstreamUpdates) as DailyReviewWorkstreamUpdateStatus[],
  suggested_workstreams: (props.suggested_workstreams || props.draft_suggested_workstreams || draft.suggestedWorkstreams) as DailyReviewSuggestedWorkstreamItem[],
});

/**
 * Lets the AI work on the summary in turns: it reads notes and improves its draft until it finishes, or until it must.
 */
export async function runSummaryAgent(review: DailyReview, task: SummaryTask): Promise<{ result: SummaryResult; draft: AgentDraft }> {
  const draft: AgentDraft = {
    scratchpad: 'Initial scratchpad: Starting daily review synthesis. Analyze notes to extract tasks and daily achievements.',
    draftSummary: '',
    draftSuggestions: '',
    workstreamUpdates: [],
    suggestedWorkstreams: [],
  };
  const activeNoteDetails: Record<number, string> = {};

  for (let turn = 1; turn <= MAX_RESEARCH_TURNS; turn++) {
    stopIfAborted(task.signal);
    review.setView({ aiLoadingDetails: t('dailyreview.aiUpdatingScratchpad', { step: turn, total: MAX_RESEARCH_TURNS + 1 }) });

    const { parsed, reply } = await ask(task, buildResearchPrompt({
      ...task,
      ...draft,
      ...describeDay(review.todayNotes, task.reviewDateStr, task.lang),
      activeNoteDetails,
      isLastResearchTurn: turn === MAX_RESEARCH_TURNS,
    }));
    if (!parsed) {
      console.warn('Agent returned invalid JSON, skipping iteration', reply);
      continue;
    }

    const props = propertiesOf(parsed);
    switch (actionOf(parsed)) {
      case 'read_note_detail': case 'read_note': case 'read':
        await readNoteDetail(review, props, activeNoteDetails, draft);
        break;
      case 'update_scratchpad': case 'scratchpad': case 'update':
        updateDraft(draft, props);
        break;
      case 'finalize_summary': case 'finalize': case 'final_step': case 'finalstep': case 'finish': case 'finish_summary': case 'complete_summary':
        return {
          result: {
            summary: props.final_summary || props.summary || draft.draftSummary,
            suggestions: props.final_suggestions !== undefined ? props.final_suggestions : (props.suggestions !== undefined ? props.suggestions : draft.draftSuggestions),
            ...finalWorkstreams(props, draft),
          },
          draft,
        };
    }
  }
  return { result: await finishSummary(review, task, draft), draft };
}

/** The last turn, for an AI that has not finished by itself. */
async function finishSummary(review: DailyReview, task: SummaryTask, draft: AgentDraft): Promise<SummaryResult> {
  stopIfAborted(task.signal);
  const lastStep = MAX_RESEARCH_TURNS + 1;
  review.setView({ aiLoadingDetails: t('dailyreview.aiFinalizingSummary', { step: lastStep, total: lastStep }) });

  const { parsed } = await ask(task, buildFinalPrompt(task.lang, draft));
  const isFinalAction = !parsed?.action || [
    'finalize_summary', 'final_step', 'finalstep', 'finalize', 'finish_summary', 'finish', 'complete_summary', 'complete',
  ].includes(actionOf(parsed));
  if (parsed && isFinalAction) {
    const props = propertiesOf(parsed);
    return {
      summary: props.final_summary || props.summary || props.draft_summary || draft.draftSummary,
      suggestions: props.final_suggestions !== undefined ? props.final_suggestions : (props.suggestions !== undefined ? props.suggestions : (props.draft_suggestions !== undefined ? props.draft_suggestions : draft.draftSuggestions)),
      ...finalWorkstreams(props, draft),
    };
  }
  return {
    summary: draft.draftSummary || 'Daily review synthesis incomplete.',
    suggestions: draft.draftSuggestions,
    workstream_updates: draft.workstreamUpdates,
    suggested_workstreams: draft.suggestedWorkstreams,
  };
}
