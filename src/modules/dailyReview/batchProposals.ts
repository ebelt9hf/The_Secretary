import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { definePart } from './controller';
import type {
  DailyReviewNoteItem,
  DailyReviewProposalActions,
  DailyReviewSettingsShape,
  StorageAPIShape,
  LLMServiceShape,
} from './types';

declare const currentNote: DailyReviewNoteItem | null | undefined;
declare const settings: DailyReviewSettingsShape | undefined;
declare const StorageAPI: StorageAPIShape;
declare const LLMService: LLMServiceShape;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function htmlToPlainText(html: string): string;
declare function getDefaultMeLabel(): string;
declare function cleanProposalHtml(html: string): string;
declare function restoreOriginalImagesToProposal(origHtml: string, proposalHtml: string): string;
declare function cleanMeetingSummaryHtml(html: string, userName: string): string;
declare function extractProposedActionsFromProposal(
  html: string,
  extra?: Record<string, unknown>,
): DailyReviewProposalActions;

/** Step 3: improving all notes with AI in one go. */
export const batchProposalsPart = definePart({
  /* ── 🌟 Batch Perfect Notes & Integrated Proposal Review ── */
  async startBatchPerfectNotes(): Promise<void> {
    if (this.batchState && this.batchState.active) {
      toast((typeof t === 'function' && t('dailyreview.statusProcessing')) || 'Batch conversion is already running.');
      return;
    }

    if (!Array.isArray(this.todayNotes) || this.todayNotes.length === 0) {
      toast((typeof t === 'function' && t('dailyreview.noNotesToReview')) || 'No notes to review.');
      return;
    }

    // Filter out notes that are already reviewed
    const unreviewedNotes = this.todayNotes.filter(n => !this.isNoteReviewed(n));
    if (unreviewedNotes.length === 0) {
      toast((typeof t === 'function' && t('dailyreview.allNotesAlreadyReviewed')) || 'All notes have already been reviewed.');
      return;
    }

    if (this.batchState && this.batchState.abortController) {
      try { this.batchState.abortController.abort(); } catch (_e) {}
    }

    this.batchState = {
      active: true,
      cancelled: false,
      currentIndex: 0,
      totalCount: unreviewedNotes.length,
      abortController: new AbortController()
    };

    // Mark all uncompleted unreviewed notes as queued
    unreviewedNotes.forEach(n => {
      if (!this.noteProposals[n.path] || this.noteProposals[n.path].status !== 'ready') {
        this.noteProposals[n.path] = { status: 'queued', note: n };
      }
    });

    this.setView({ batchProgressVisible: true, batchRunning: true });

    this.renderStep3ListBadges();

    const total = unreviewedNotes.length;
    this.updateBatchProgress(0, total, 0, '');

    for (let i = 0; i < total; i++) {
      if (this.batchState.cancelled) break;
      const note = unreviewedNotes[i];
      if (!note || !note.path) continue;

      if (this.isNoteReviewed(note)) continue;

      if (this.noteProposals[note.path]?.status === 'ready') {
        continue;
      }

      this.batchState.currentIndex = i;
      this.noteProposals[note.path] = { ...(this.noteProposals[note.path] || {}), status: 'processing', note };
      this.renderStep3ListBadges();

      const noteTitle = note.title || (typeof t === 'function' ? t('common.untitledNote') : 'Untitled Note') || 'Untitled Note';
      this.updateBatchProgress(i, total, 10, `${(typeof t === 'function' && t('dailyreview.statusProcessing')) || 'Processing'}: "${noteTitle}"`);

      try {
        let noteHtml = '';
        if (this.activeNotePath === note.path) {
          const editor = getMainEditorElement();
          noteHtml = editor?.innerHTML || (typeof currentNote !== 'undefined' ? currentNote?.mainHTML : '') || '';
        }
        if (!noteHtml && typeof StorageAPI !== 'undefined' && typeof StorageAPI.readNoteContent === 'function') {
          try {
            noteHtml = await StorageAPI.readNoteContent(note.path);
          } catch (e) {
            console.warn('Failed reading note content for batch refactor', e);
          }
        }
        if (!noteHtml && note.content) {
          noteHtml = note.content;
        }

        const noteContent = typeof htmlToPlainText === 'function' ? htmlToPlainText(noteHtml) : (noteHtml || '').replace(/<[^>]*>/g, ' ');

        const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');

        const result = await LLMService.runRefactorAgentLoop(note, noteContent, {
          noteHtml: noteHtml,
          controller: this.batchState.abortController,
          onProgress: (pct: number, msg: string) => {
            this.updateBatchProgress(i, total, pct, `${noteTitle}: ${msg}`);
          }
        });

        if (this.batchState.cancelled) break;

        const rawA = cleanProposalHtml(result.proposalA);
        const rawB = cleanProposalHtml(result.proposalB);
        const hasImagesA = (noteHtml && (noteHtml.includes('<img') || noteHtml.includes('NIMGTK') || noteHtml.includes('!['))) || /\[\s*IMAGE[_\s]\d+/i.test(rawA);
        const hasImagesB = (noteHtml && (noteHtml.includes('<img') || noteHtml.includes('NIMGTK') || noteHtml.includes('!['))) || /\[\s*IMAGE[_\s]\d+/i.test(rawB);

        const propA = hasImagesA ? restoreOriginalImagesToProposal(noteHtml, rawA) : rawA;
        const propB = hasImagesB ? restoreOriginalImagesToProposal(noteHtml, rawB) : rawB;

        this.noteProposals[note.path] = {
          status: 'ready',
          note: note,
          originalHtml: noteHtml,
          originalHtmlSnapshot: noteHtml,
          proposalA: propA,
          proposalB: propB,
          proposalC: '',
          proposalActionsA: extractProposedActionsFromProposal(propA, { proposed_decisions: result.proposedDecisionsA, proposed_todos: result.proposedTodosA, proposed_colleague_links: result.proposedColleaguesA, proposed_note_links: result.proposedNotesA }),
          proposalActionsB: extractProposedActionsFromProposal(propB, { proposed_decisions: result.proposedDecisionsB, proposed_todos: result.proposedTodosB, proposed_colleague_links: result.proposedColleaguesB, proposed_note_links: result.proposedNotesB }),
          proposalActionsC: null,
          meetingSummary: cleanMeetingSummaryHtml(result.meetingSummary || '', currentUserName),
          meetingSummaryA: cleanMeetingSummaryHtml(result.meetingSummaryA || result.meetingSummary || '', currentUserName),
          meetingSummaryB: cleanMeetingSummaryHtml(result.meetingSummaryB || result.meetingSummary || '', currentUserName),
          meetingSummaryC: '',
          scratchpad: result.scratchpad,
          scratchpadLog: result.scratchpadLog,
          topicMemories: result.topicMemories,
          proposedWorkstreams: result.proposedWorkstreams || [],
          proposedGroup: result.proposedGroup || null,
          proposedTopic: result.proposedTopic || null,
          tagChangeReason: result.tagChangeReason || '',
          acceptedTagChanges: false,
          questions: result.questions || [],
          activeTab: 'A'
        };

        this.renderStep3ListBadges();

        // If this note is currently selected on screen, immediately show integrated proposal
        if (this.activeNotePath === note.path) {
          await this.renderIntegratedProposalView(note.path);
        }
      } catch (err) {
        if (err && (err as { name?: string }).name === 'AbortError') break;
        console.error('Batch refactor failed for note', note.path, err);
        if (this.noteProposals[note.path]) {
          this.noteProposals[note.path].status = 'error';
        }
        this.renderStep3ListBadges();
      }
    }

    this.batchState.active = false;
    this.setView({ batchRunning: false });

    if (!this.batchState.cancelled) {
      this.updateBatchProgress(total, total, 100, (typeof t === 'function' && t('dailyreview.batchCompleteToast')) || 'All notes converted!');
      toast((typeof t === 'function' && t('dailyreview.batchCompleteToast')) || 'All notes converted to Perfect Notes! You can now review them note-by-note.');
      setTimeout(() => {
        if (!this.batchState.active) {
          this.setView({ batchProgressVisible: false });
        }
      }, 4000);
    }
  },

  cancelBatchPerfectNotes(): void {
    if (this.batchState && this.batchState.abortController) {
      try { this.batchState.abortController.abort(); } catch (_e) {}
    }
    this.batchState.active = false;
    this.batchState.cancelled = true;

    // Reset any still queued or processing notes
    Object.keys(this.noteProposals).forEach(p => {
      if (this.noteProposals[p].status === 'queued' || this.noteProposals[p].status === 'processing') {
        delete this.noteProposals[p];
      }
    });

    this.setView({ batchProgressVisible: false, batchRunning: false });

    this.renderStep3ListBadges();
    toast((typeof t === 'function' && t('dailyreview.cancelBatch')) || 'Batch conversion cancelled.');
  },

  updateBatchProgress(currentIndex: number, totalCount: number, stepPct: number, statusText: string): void {
    const total = Math.max(1, totalCount || 1);
    const overallPct = Math.min(100, Math.round(((currentIndex + (Math.max(0, Math.min(100, stepPct || 0)) / 100)) / total) * 100));
    const current = Math.min(currentIndex + 1, total);
    const countStr = (typeof t === 'function' && t('dailyreview.batchProgress', { current, total }))
      || `Converting notes to Perfect Notes... (${current}/${total})`;
    this.setView({
      batchProgressPercent: overallPct,
      batchProgressStatus: statusText ? `${countStr} — ${statusText}` : countStr
    });
  },

  renderStep3ListBadges(): void {
    this._syncStep3NotesListToReact();
  },
});
