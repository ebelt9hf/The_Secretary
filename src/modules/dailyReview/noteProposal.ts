import { getClipboard } from '../../services/dialogWindows';
import { sanitizeAiHtml } from '../../services/htmlSanitizer';
import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { dailyReviewStoreBridge, getDrElement } from '../../store/dailyReviewStore';
import type { DailyReviewIntegratedTab } from '../../store/dailyReviewStore';
import { definePart } from './controller';
import type {
  DailyReviewNoteItem,
  DailyReviewParsedNote,
  DailyReviewProposalActions,
  DailyReviewNoteProposal,
  DailyReviewSettingsShape,
  StorageAPIShape,
  LLMServiceShape,
  RefactorModalControllerShape,
} from './types';
import { changeNote } from '../../store/domain/notesStore';

declare const manifest: DailyReviewNoteItem[];
declare const currentNote: DailyReviewNoteItem | null | undefined;
declare const settings: DailyReviewSettingsShape | undefined;
declare const StorageAPI: StorageAPIShape;
declare const LLMService: LLMServiceShape;
declare const RefactorModalController: RefactorModalControllerShape | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function escH(s: string | null | undefined): string;
declare function parseNoteHTML(html: string): DailyReviewParsedNote;
declare function applyNoteEdits(html: string, changes: Record<string, unknown>): string;
declare function htmlToPlainText(html: string): string;
declare function getDefaultMeLabel(): string;
declare function cleanProposalHtml(html: string): string;
declare function cleanMeetingSummaryHtml(html: string, userName: string): string;
declare function extractProposedActionsFromProposal(
  html: string,
  extra?: Record<string, unknown>,
): DailyReviewProposalActions;
declare function attachRichTextShortcutsAndToolbar(el: HTMLElement): void;
declare function formatRichTextInEditor(el: HTMLElement, cmd: string): void;
declare function formatRichText(cmd: string): void;
declare function resolveNoteImagesSync(html: string): string;
declare function resolveNoteImages(html: string): Promise<string>;
declare function setupUncertaintyHoverCards(el: HTMLElement | null): void;
declare function writeSummaryMetadataHTML(html: string): void;
declare function autoSaveNote(opts?: { silent?: boolean }): void | Promise<unknown>;
declare function saveCurrentNote(): void;
declare function syncPreview(): void;

/** Step 3: comparing the AI versions of a note and applying one. */
export const noteProposalPart = definePart({
  async renderIntegratedProposalView(notePath: string | null = null): Promise<void> {
    if (notePath) this.activeNotePath = notePath;
    const proposal = this.activeNotePath ? (this.noteProposals && this.noteProposals[this.activeNotePath]) : null;
    if (!proposal || proposal.status !== 'ready') {
      this.switchToRawEditor();
      return;
    }

    this.viewingIntegratedProposal = true;
    this.setView({ integratedProposalVisible: true, proposalReadyBannerVisible: false });

    // Workstream & Tags recommendation banner
    const tagsContainer = getDrElement('integratedTagsContainer');
    if (tagsContainer) {
      if (typeof RefactorModalController !== 'undefined' && typeof RefactorModalController.renderTagsBanner === 'function') {
        const activeNoteObj = (typeof currentNote !== 'undefined' && currentNote && currentNote.path === this.activeNotePath)
          ? currentNote
          : (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest.find(n => n.path === this.activeNotePath) : null);
        RefactorModalController.renderTagsBanner(tagsContainer, {
          note: activeNoteObj,
          proposal,
          accepted: proposal.acceptedTagChanges,
          onToggle: 'DailyReviewController.toggleIntegratedAcceptTags'
        });
      }
    }

    // Clarification Questions banner (if agent raised questions)
    const bridgeQ = dailyReviewStoreBridge;
    bridgeQ?.syncStep3IntegratedQuestions?.(
      Array.isArray(proposal.questions) && proposal.questions.length > 0
        ? proposal.questions.map(q => ({
            question: q.question || '',
            context: q.context || '',
          }))
        : [],
    );

    const previewPane = getDrElement('integratedPreviewPane');
    if (previewPane && typeof attachRichTextShortcutsAndToolbar === 'function') {
      attachRichTextShortcutsAndToolbar(previewPane);
    }

    this.setView({ proposalCVisible: Boolean(proposal.proposalC) });

    this.toggleIntegratedFeedbackDrawer(false);
    this.integratedActiveTab = null;
    this.switchIntegratedTab(proposal.activeTab || 'A');
  },

  toggleIntegratedAcceptTags(btn: HTMLElement | null | undefined): void {
    const proposal = this.activeNotePath ? (this.noteProposals && this.noteProposals[this.activeNotePath]) : null;
    if (!proposal) return;
    proposal.acceptedTagChanges = !proposal.acceptedTagChanges;
    if (btn) {
      btn.textContent = proposal.acceptedTagChanges
        ? '✓ ' + ((typeof t === 'function' && t('common.accepted')) || 'Accepted')
        : '+ ' + ((typeof t === 'function' && t('dailyreview.acceptTagSuggestions')) || 'Accept Suggestions');
      btn.classList.toggle('btn-primary', proposal.acceptedTagChanges);
      btn.classList.toggle('btn-secondary', !proposal.acceptedTagChanges);
    }
    if (proposal.acceptedTagChanges) {
      toast((typeof t === 'function' && t('dailyreview.tagsAcceptedToast')) || 'Workstream & tag suggestions selected');
    }
  },

  formatProposal(cmd: string): void {
    const previewPane = getDrElement('integratedPreviewPane');
    if (!previewPane) return;
    previewPane.focus();
    if (typeof formatRichTextInEditor === 'function') {
      formatRichTextInEditor(previewPane, cmd);
    } else if (typeof formatRichText === 'function') {
      formatRichText(cmd);
    }
  },

  switchIntegratedTab(tabKey: DailyReviewIntegratedTab): void {
    const proposal = this.activeNotePath ? (this.noteProposals && this.noteProposals[this.activeNotePath]) : null;
    if (!proposal) return;

    // Save any inline edits from previous tab if switching away
    const currentContainer = getDrElement('integratedProposalHtml');
    if (currentContainer && this.integratedActiveTab && this.integratedActiveTab !== 'scratchpad' && this.integratedActiveTab !== tabKey) {
      if (this.integratedActiveTab === 'A') proposal.proposalA = currentContainer.innerHTML;
      else if (this.integratedActiveTab === 'B') proposal.proposalB = currentContainer.innerHTML;
      else if (this.integratedActiveTab === 'C') proposal.proposalC = currentContainer.innerHTML;
      else if (this.integratedActiveTab === 'original') proposal.originalHtml = currentContainer.innerHTML;
    }

    proposal.activeTab = tabKey;
    this.integratedActiveTab = tabKey;

    const previewPane = getDrElement('integratedPreviewPane');

    if (tabKey === 'scratchpad') {
      this.setView({
        integratedTab: 'scratchpad',
        integratedTabDesc: (typeof t === 'function' && t('refactor.scratchpadDesc')) || 'Internal agent research log, retrieved topic context, and structuring rationale.',
        integratedTabMetrics: null
      });
      this.renderIntegratedScratchpadView(proposal);
    } else {
      let html = '';
      let descText = '';
      if (tabKey === 'A') {
        html = proposal.proposalA || '';
        descText = (typeof t === 'function' && t('refactor.proposalADesc')) || 'Action-oriented structure with clear headings, bold takeaways, and bulleted decisions.';
      } else if (tabKey === 'B') {
        html = proposal.proposalB || '';
        descText = (typeof t === 'function' && t('refactor.proposalBDesc')) || 'Comprehensive discussion flow preserving all context, nuance, and thematic details.';
      } else if (tabKey === 'C') {
        html = proposal.proposalC || '';
        descText = (typeof t === 'function' && t('refactor.proposalCDesc')) || 'Custom synthesized version incorporating your specific feedback and instructions.';
      } else if (tabKey === 'original') {
        html = proposal.originalHtml || '';
        descText = (typeof t === 'function' && t('refactor.originalDesc')) || 'Original raw note before AI refactoring.';
      }

      // Compute word count & read metrics
      const rawWords = (typeof htmlToPlainText === 'function' ? htmlToPlainText(proposal.originalHtml || '') : (proposal.originalHtml || '').replace(/<[^>]*>/g, ' ')).trim().split(/\s+/).filter(Boolean).length;
      const strippedProposal = (html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      const proposalWords = strippedProposal ? strippedProposal.split(' ').filter(Boolean).length : 0;
      const diffPercent = rawWords > 0 ? Math.round(((proposalWords - rawWords) / rawWords) * 100) : 0;
      const readMin = Math.max(1, Math.round(proposalWords / 200));

      this.setView({
        integratedTab: tabKey,
        integratedTabDesc: descText,
        integratedTabMetrics: { words: proposalWords, diffPercent, readMin }
      });

      const htmlContainer = getDrElement('integratedProposalHtml');
      if (htmlContainer) {
        html = sanitizeAiHtml(html, proposal.originalHtml);
        const syncResolved = (typeof resolveNoteImagesSync === 'function') ? resolveNoteImagesSync(html) : html;
        htmlContainer.innerHTML = syncResolved;

        if (typeof resolveNoteImages === 'function' && html.includes('_assets/')) {
          resolveNoteImages(html).then(resolved => {
            if (htmlContainer && this.integratedActiveTab === tabKey) {
              htmlContainer.innerHTML = resolved;
              if (typeof setupUncertaintyHoverCards === 'function') {
                setupUncertaintyHoverCards(previewPane || htmlContainer);
              }
            }
          });
        }
      }

      // Attach uncertainty hover card popovers
      if (typeof setupUncertaintyHoverCards === 'function') {
        setupUncertaintyHoverCards(previewPane || htmlContainer);
      }

      this.renderIntegratedActionsReviewPanel(proposal, tabKey);
    }
  },

  renderIntegratedScratchpadView(proposal: DailyReviewNoteProposal | null | undefined): void {
    if (!proposal) return;

    let markup = '';
    if (proposal.scratchpad && typeof LLMService !== 'undefined' && typeof LLMService.renderThinkingAccordionHTML === 'function') {
      markup += LLMService.renderThinkingAccordionHTML(proposal.scratchpad, { isOpen: true, title: (typeof t === 'function' && t('chat.thinkingProcess')) || 'Thought Process' });
    }

    if (Array.isArray(proposal.scratchpadLog) && proposal.scratchpadLog.length > 0) {
      proposal.scratchpadLog.forEach(log => {
        if (!log) return;
        markup += `
          <div class="scratchpad-log-entry" style="margin-bottom:8px; padding:8px; border:1px solid var(--card-border); border-radius:var(--radius-sm); background:var(--card-bg);">
            <div style="font-weight:600; font-size:var(--font-size-small); color:var(--accent);">Step ${log.step}: ${escH(log.title || '')}</div>
            <div style="color:var(--text); font-size:var(--font-size-small); white-space:pre-wrap;">${escH(typeof log.content === 'string' ? log.content : JSON.stringify(log.content, null, 2))}</div>
          </div>
        `;
      });
    }

    this.setView({
      integratedScratchpadHtml: markup || `<div style="color:var(--text-muted); font-size:var(--font-size-ui);">${t('dailyreview.noScratchpad')}</div>`
    });
  },

  renderIntegratedActionsReviewPanel(proposal: DailyReviewNoteProposal, tabKey: DailyReviewIntegratedTab): void {
    const bridge = dailyReviewStoreBridge;
    if (!bridge || typeof bridge.syncStep3IntegratedActions !== 'function') return;

    if (tabKey === 'original') {
      bridge.syncStep3IntegratedActions(null);
      return;
    }

    let actions: DailyReviewProposalActions | null | undefined = null;
    if (tabKey === 'A') actions = proposal.proposalActionsA;
    else if (tabKey === 'B') actions = proposal.proposalActionsB;
    else if (tabKey === 'C') actions = proposal.proposalActionsC;

    if (!actions) {
      const html = (tabKey === 'A' ? proposal.proposalA : (tabKey === 'B' ? proposal.proposalB : proposal.proposalC)) || '';
      actions = extractProposedActionsFromProposal(html);
      if (tabKey === 'A') proposal.proposalActionsA = actions;
      else if (tabKey === 'B') proposal.proposalActionsB = actions;
      else if (tabKey === 'C') proposal.proposalActionsC = actions;
    }

    const { decisions = [], todos = [] } = actions || {};

    if (decisions.length === 0 && todos.length === 0) {
      bridge.syncStep3IntegratedActions(null);
    } else {
      bridge.syncStep3IntegratedActions({
        tabKey,
        decisions: decisions.map(d => ({ text: d.text || '' })),
        todos: todos.map(todo => ({ title: todo.title || '' })),
      });
    }
  },

  switchToRawEditor(): void {
    this.viewingIntegratedProposal = false;
    // When a proposal is ready, a banner at the top of the raw editor offers to go back to it
    const proposal = this.activeNotePath ? (this.noteProposals && this.noteProposals[this.activeNotePath]) : null;
    this.setView({
      integratedProposalVisible: false,
      proposalReadyBannerVisible: Boolean(proposal && proposal.status === 'ready')
    });
  },

  showActiveNoteProposal(): Promise<void> {
    return this.renderIntegratedProposalView(this.activeNotePath);
  },

  async applyIntegratedProposal(): Promise<void> {
    const notePath = this.activeNotePath;
    if (!notePath) return;
    const proposal = this.noteProposals && this.noteProposals[notePath];
    if (!proposal) return;

    let chosenHtml = '';
    const currentContainer = getDrElement('integratedProposalHtml');
    if (currentContainer && currentContainer.innerHTML) {
      chosenHtml = currentContainer.innerHTML;
    } else {
      chosenHtml = (proposal.activeTab === 'B' ? proposal.proposalB : (proposal.activeTab === 'C' ? proposal.proposalC : (proposal.activeTab === 'original' ? proposal.originalHtml : proposal.proposalA))) || '';
    }

    // Auto-save snapshot
    if (notePath && typeof StorageAPI !== 'undefined' && typeof StorageAPI.saveSnapshot === 'function') {
      try {
        const pre = proposal.originalHtmlSnapshot || '';
        if (pre) await StorageAPI.saveSnapshot(notePath, pre, 'pre-ai-refactor');
      } catch (_e) {}
    }

    // Apply workstream & tags if accepted
    if (typeof RefactorModalController !== 'undefined' && typeof RefactorModalController.commitWorkstreamAndTagChanges === 'function') {
      const activeNoteObj = (typeof currentNote !== 'undefined' && currentNote && currentNote.path === notePath)
        ? currentNote
        : (typeof manifest !== 'undefined' && Array.isArray(manifest) ? manifest.find(n => n.path === notePath) : null);
      await RefactorModalController.commitWorkstreamAndTagChanges(activeNoteObj, proposal);
    }

    // Unroll any lingering uncertainty spans before saving so note stays clean
    chosenHtml = chosenHtml.replace(/<span class="inline-uncertain-text"[^>]*>(.*?)<\/span>/gi, '$1');
    chosenHtml = sanitizeAiHtml(chosenHtml, proposal.originalHtml);

    const chosenSummary = (proposal.activeTab === 'A' ? proposal.meetingSummaryA : proposal.activeTab === 'B' ? proposal.meetingSummaryB : proposal.activeTab === 'C' ? proposal.meetingSummaryC : proposal.meetingSummary) || proposal.meetingSummary;

    // Update active in-memory currentNote if open
    const editor = getMainEditorElement();
    if (typeof currentNote !== 'undefined' && currentNote && currentNote.path === notePath) {
      changeNote(currentNote, { mainHTML: chosenHtml });
      if (chosenSummary) {
        changeNote(currentNote, { summary: chosenSummary });
        if (typeof writeSummaryMetadataHTML === 'function') writeSummaryMetadataHTML(chosenSummary);
        this.updateNoteSummaryBadge(notePath, chosenSummary);
      }
      if (editor) {
        editor.innerHTML = chosenHtml;
        editor.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (typeof autoSaveNote === 'function') autoSaveNote({ silent: false });
      else if (typeof saveCurrentNote === 'function') saveCurrentNote();
      if (typeof syncPreview === 'function') syncPreview();
    } else if (typeof StorageAPI !== 'undefined' && typeof StorageAPI.writeNoteContent === 'function') {
      try {
        const rawContent = await StorageAPI.readNoteContent(notePath);
        const parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(rawContent) : null;
        const changes = {
          title: parsed?.title ?? '',
          date: parsed?.date ?? '',
          group_tags: parsed?.group_tags ?? [],
          major_topic_tags: parsed?.major_topic_tags ?? [],
          topic_tags: parsed?.topic_tags ?? [],
          extra_tags: parsed?.extra_tags ?? [],
          mainHTML: chosenHtml,
          summary: chosenSummary || parsed?.summary || '',
          reviewed: true
        };
        const updatedHTML = (typeof applyNoteEdits === 'function') ? applyNoteEdits(rawContent, changes) : chosenHtml;
        await StorageAPI.writeNoteContent(notePath, updatedHTML);
      } catch (e) {
        await StorageAPI.writeNoteContent(notePath, chosenHtml);
      }
    }

    // Mark note as reviewed
    await this.toggleNoteReviewed(notePath, true);

    // Remove the proposal entry and update badges so "Ready" tag is removed
    if (this.noteProposals) {
      delete this.noteProposals[notePath];
    }
    this.renderStep3ListBadges();

    toast(`${(typeof t === 'function' ? t('refactor.successToast') : null) || 'Note successfully refactored!'}`);

    // Advance to next note
    this.advanceToNextNote();
  },

  async keepOriginalNote(): Promise<void> {
    const notePath = this.activeNotePath;
    // Remove the proposal entry and update badges so "Ready" tag is removed
    if (this.noteProposals && notePath) {
      delete this.noteProposals[notePath];
    }
    this.renderStep3ListBadges();

    if (notePath) {
      await this.toggleNoteReviewed(notePath, true);
    }
    toast((typeof t === 'function' && t('refactor.keptOriginal')) || 'Kept original note.');
    this.advanceToNextNote();
  },

  async advanceToNextNote(): Promise<void> {
    if (!Array.isArray(this.todayNotes) || this.todayNotes.length === 0) return;
    const currentIndex = this.todayNotes.findIndex(n => n.path === this.activeNotePath);
    let nextNote: DailyReviewNoteItem | null = null;

    // Search forward from currentIndex + 1
    for (let i = currentIndex + 1; i < this.todayNotes.length; i++) {
      const n = this.todayNotes[i];
      const found = (typeof manifest !== 'undefined' ? manifest : []).find(m => m.path === n.path);
      if (!found || !found.reviewed) {
        nextNote = n;
        break;
      }
    }

    // If not found forward, search from start
    if (!nextNote && currentIndex > 0) {
      for (let i = 0; i < currentIndex; i++) {
        const n = this.todayNotes[i];
        const found = (typeof manifest !== 'undefined' ? manifest : []).find(m => m.path === n.path);
        if (!found || !found.reviewed) {
          nextNote = n;
          break;
        }
      }
    }

    if (nextNote) {
      await this.selectNoteForReview(nextNote.path);
    } else {
      // All notes reviewed: switch to raw editor view and update reviewed button
      this.switchToRawEditor();
      this.updateMarkReviewedButtonState();
    }
  },

  toggleIntegratedFeedbackDrawer(show?: boolean): void {
    this.integratedFeedbackOpen = show === undefined ? !this.integratedFeedbackOpen : !!show;
    this.setView({ feedbackDrawerOpen: this.integratedFeedbackOpen });
  },

  async generateIntegratedOptionC(): Promise<void> {
    const feedback = ((this.getView() || {}).feedbackText || '').trim();
    if (!feedback) {
      toast((typeof t === 'function' && t('refactor.enterFeedbackPrompt')) || 'Please enter instructions for Option C.', true);
      return;
    }

    const proposal = this.activeNotePath ? (this.noteProposals && this.noteProposals[this.activeNotePath]) : null;
    if (!proposal) return;

    this.setView({ generatingOptionC: true });

    try {
      const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');
      const baseHtml = proposal.proposalA || proposal.originalHtml || '';
      const result = await LLMService.refineAmendedProposal(
        proposal.note,
        proposal.originalHtml,
        baseHtml,
        feedback
      );

      proposal.proposalC = cleanProposalHtml(result.proposalC);
      proposal.meetingSummaryC = cleanMeetingSummaryHtml(result.meetingSummary || proposal.meetingSummary || '', currentUserName);
      proposal.proposalActionsC = extractProposedActionsFromProposal(proposal.proposalC, { proposed_decisions: result.proposedDecisions, proposed_todos: result.proposedTodos, proposed_colleague_links: result.proposedColleagues, proposed_note_links: result.proposedNotes });

      this.setView({ proposalCVisible: true });

      this.toggleIntegratedFeedbackDrawer(false);
      this.switchIntegratedTab('C');
      toast((typeof t === 'function' && t('refactor.reperfectReady')) || 'Option C generated!');
    } catch (err) {
      console.error('Failed generating Option C in integrated review', err);
      toast(`${t('common.error')}: ${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      this.setView({ generatingOptionC: false });
    }
  },

  copyIntegratedProposal(): void {
    const htmlContainer = getDrElement('integratedProposalHtml');
    const html = htmlContainer ? htmlContainer.innerHTML : '';
    if (!html) return;
    if (getClipboard()?.writeText) {
      getClipboard().writeText(html).then(() => {
        toast((typeof t === 'function' && t('common.copied')) || 'Proposal copied to clipboard!');
      });
    }
  },
});
