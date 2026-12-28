import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { dailyReviewStoreBridge } from '../../store/dailyReviewStore';
import { definePart } from './controller';
import { runSummaryAgent } from './summaryAgent';
import { parseSuggestions, suggestionsToText, summaryToText } from './summaryAnswer';
import { describeOpenTodos, describePreviousSummaries, describeWorkstreams } from './summaryContext';
import { buildSystemInstruction } from './summaryPrompts';
import { drWin, _stripHtml } from './shared';
import type {
  DailyReviewNoteItem,
  DailyReviewParsedNote,
  DailyReviewSettingsShape,
  StorageAPIShape,
  LLMServiceShape,
  AIChatControllerShape,
} from './types';
import { changeNote } from '../../store/domain/notesStore';

declare const manifest: DailyReviewNoteItem[];
declare const currentNote: DailyReviewNoteItem | null | undefined;
declare const settings: DailyReviewSettingsShape | undefined;
declare const StorageAPI: StorageAPIShape;
declare const LLMService: LLMServiceShape;
declare const AIChatController: AIChatControllerShape | undefined;
declare const turndownService: { turndown: (html: string) => string } | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function parseNoteHTML(html: string): DailyReviewParsedNote;
declare function getAppLanguage(): string;
declare function normalizeLanguageCode(code: string): string;
declare function mdToPreviewHTML(md: string): string;
declare function getColleagueManagerChain(id: string): string[];
declare function getColleagueLabelById(id: string, fallback?: string): string;

/** Writing the summary of the day with AI. */
export const aiSummaryPart = definePart({
  async generateNoteSummaries(signal?: AbortSignal): Promise<void> {
    const isAIEnabled = typeof LLMService !== 'undefined' && LLMService.isEnabled();
    if (!isAIEnabled) return;

    if (!this.todayNotes || this.todayNotes.length === 0) {
      this.todayNotes = this.collectTodayNotes();
    }

    // First, sync any existing summaries from the HTML files into todayNotes.
    for (const n of this.todayNotes) {
      if (signal && signal.aborted) return;
      const summaryPlaintext = _stripHtml(n.summary).trim();
      const summaryIsEmpty = !summaryPlaintext || n.summary === '<p></p>' || n.summary === '<p><br></p>';
      if (summaryIsEmpty) {
        try {
          const html = await StorageAPI.readNoteContent(n.path);
          const parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(html) : null;
          if (parsed && parsed.summary) {
            const parsedPlain = _stripHtml(parsed.summary).trim();
            if (parsedPlain) {
              changeNote(n, { summary: parsed.summary });
              const mfIdx = (typeof manifest !== 'undefined' ? manifest : []).findIndex(item => item.path === n.path);
              if (mfIdx !== -1) changeNote(manifest[mfIdx], { summary: parsed.summary });
            }
          }
        } catch (e) {
          console.warn('Failed to pre-check summary for note', n.path, e);
        }
      }
    }

    const notesToSummarize = this.todayNotes.filter(n => !n.summary || n.summary.trim() === '' || n.summary === '<p></p>' || n.summary === '<p><br></p>');

    if (notesToSummarize.length > 0) {
      if (typeof AIChatController !== 'undefined' && typeof AIChatController.generateNoteSummaries === 'function') {
        await AIChatController.generateNoteSummaries(notesToSummarize, (n, completed, total) => {
          const progressMsg = (typeof t === 'function' ? t('dailyreview.generatingForNote', { title: n.title, current: completed + 1, total: total }) : '')
            || `Génération pour "${n.title}" (${completed + 1} / ${total})...`;
          this.setView({ aiLoadingDetails: progressMsg });
        }, signal);
      }
    }

    // Only after AI summarization, fall back to mainHTML excerpt for any remaining notes that still have no summary
    for (const n of this.todayNotes) {
      if (!n.summary || !_stripHtml(n.summary).trim()) {
        try {
          const html = await StorageAPI.readNoteContent(n.path);
          const parsed = (typeof parseNoteHTML === 'function') ? parseNoteHTML(html) : null;
          if (parsed && parsed.mainHTML) {
            const plain = _stripHtml(parsed.mainHTML).trim();
            if (plain) {
              changeNote(n, { summary: `<p>${plain.slice(0, 500)}</p>` });
            }
          }
        } catch (_err) {}
      }
    }
  },

  async renderAISummaryStep(): Promise<void> {
    const isAIEnabled = typeof LLMService !== 'undefined' && LLMService.isEnabled();

    // Ensure today's notes are resolved
    const reviewDateStr = this.getReviewDateValue();
    if (!this.todayNotes || this.todayNotes.length === 0) {
      this.todayNotes = this.collectTodayNotes(reviewDateStr);
    }

    this.syncReviewContext();

    // Check if we have an existing daily summary note
    const summaryPath = `notes/daily-summary-${reviewDateStr}.html`;
    const existingNote = (typeof manifest !== 'undefined' ? manifest : []).find(n => n.path === summaryPath || n.id === `summary-${reviewDateStr}`);

    const drBridge5 = dailyReviewStoreBridge;
    drBridge5?.setRegenVisibility?.(isAIEnabled && (Boolean(existingNote) || Boolean(this.summaryJustGenerated)), isAIEnabled);

    this.setView({ suggestionsPanelVisible: isAIEnabled });

    // If AI is enabled and we do not have an existing daily summary compiled, run the compiler flow here
    // Also skip if generation just completed (summaryJustGenerated flag) to avoid re-entry from loadStep(5)
    if (isAIEnabled && !existingNote && !this.isGeneratingSummaries && !this.summaryJustGenerated) {
      this.isGeneratingSummaries = true;

      // Mount Step 5 Note Editor immediately so currentNote is switched to the daily summary note
      await this.mountStep5NoteEditor();

      drBridge5?.setButtonsDisabled?.(true, true);
      drBridge5?.setRegenVisibility?.(false, isAIEnabled);

      this.setView({
        aiLoadingVisible: true,
        aiLoadingPercent: 0,
        aiLoadingDetails: '',
        aiEditorVisible: false,
        suggestionsPanelVisible: false
      });

      const proceed = async () => {
        try {
          this.aiAbortController = new AbortController();
          const signal = this.aiAbortController.signal;

          this.setView({
            aiLoadingTitle: t('dailyreview.aiGeneratingNoteSummaries') || "Génération des résumés des réunions...",
            aiLoadingPercent: 20
          });

          await this.generateNoteSummaries(signal);

          if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

          this.setView({
            aiLoadingPercent: 60,
            aiLoadingTitle: t('dailyreview.aiGeneratingDailySummary') || "Génération du résumé de la journée par l'IA...",
            aiLoadingDetails: t('dailyreview.aiAnalyzingAndPrioritizing')
              || "Synthèse des activités, priorisation des demandes des managers et structuration des recommandations..."
          });

          await this.generateAISummary({ force: true, signal: signal });

          if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

          this.setView({ aiLoadingPercent: 100 });
          this.isGeneratingSummaries = false;
          this.summaryJustGenerated = true; // prevent double-generation if renderAISummaryStep is re-entered

          // Reveal the editor directly — generateAISummary already wrote all content to the DOM.
          // Calling loadStep(5) here would wipe the editor content before existingNote is in manifest.

          // Set title before saving (autosaveAISummaryNote guards on empty title)
          if (!this.aiSummaryTitle.trim()) {
            this.aiSummaryTitle = this.getDefaultDailySummaryTitle();
            this.setView({ aiSummaryTitle: this.aiSummaryTitle });
          }

          this.setView({
            aiLoadingVisible: false,
            aiEditorVisible: true,
            aiEditorDimmed: false,
            suggestionsPanelVisible: true
          });
          drBridge5?.setRegenVisibility?.(true, isAIEnabled);

          // Mount Note Editor in Step 5 and refresh meeting summaries list
          await this.mountStep5NoteEditor();
          await this.refreshStep5SummariesList();
          this.updateStep5SyncBanner();
        } catch (e) {
          this.isGeneratingSummaries = false;
          if ((e as { name?: string })?.name === 'AbortError') {
            console.log("Daily Review Step 5 AI compilation cancelled by user.");
            toast(t('dailyreview.compilationCancelled') || "Génération annulée.");
          } else {
            console.error("Error during Daily Review Step 5 AI compilation:", e);
            toast(t('dailyreview.aiSummaryFailed', { message: e instanceof Error ? e.message : String(e) }), true);
          }
          this.setView({ aiLoadingVisible: false, aiEditorVisible: true, aiEditorDimmed: false });
          await this.mountStep5NoteEditor();
          await this.refreshStep5SummariesList();
        } finally {
          this.aiAbortController = null;
          drBridge5?.setButtonsDisabled?.(false, false);
        }
      };

      setTimeout(proceed, 50);
      return;
    }

    // Default view setup when compilation is finished/disabled.
    // The workstreams tab and the left panel's width follow the review context's aiEnabled.
    this.setView({
      aiLoadingVisible: false,
      aiEditorVisible: true,
      aiEditorDimmed: false,
      suggestionsPanelVisible: isAIEnabled
    });
    if (!isAIEnabled && this.step5ActiveTab === 'workstreams') {
      this.switchStep5Tab('note');
    }

    // Mount Note Editor in Step 5 and refresh meeting summaries list
    await this.mountStep5NoteEditor();
    await this.refreshStep5SummariesList();
    this.updateStep5SyncBanner();
    
    if (isAIEnabled) {
      // If AI is enabled, auto-generate if content is currently empty,
      // but skip if generation was just completed by proceed() to avoid a double-call.
      const justGenerated = this.summaryJustGenerated;
      this.summaryJustGenerated = false; // consume the flag
      if (!justGenerated && !this.getAISummaryText()) {
        await this.generateAISummary({ force: true });
      } else {
        // Render prompt to regenerate suggestions
        if (!this.currentSuggestions || this.currentSuggestions.length === 0) {
          this._syncStep5SuggestionsToReact('regenerate-prompt');
        }
      }
    }
  },

  async generateAISummary(options: { force?: boolean; signal?: AbortSignal; context?: string; suggestWorkstreams?: boolean } = {}): Promise<void> {
    const isAIEnabled = typeof LLMService !== 'undefined' && LLMService.isEnabled();
    if (!isAIEnabled) return;
    
    this.setView({ aiLoadingVisible: true, aiEditorDimmed: true });
    
    try {
      const suggestWorkstreams = options.suggestWorkstreams !== undefined
        ? !!options.suggestWorkstreams
        : (drWin().settings?.ai?.suggestWorkstreams !== false);

      this.setView({ suggestWorkstreamsChecked: suggestWorkstreams });
      if (typeof window !== 'undefined') {
        dailyReviewStoreBridge?.setRegenSuggestWorkstreams?.(suggestWorkstreams);
      }

      const reviewDateStr = this.getReviewDateValue();
      const reviewDateDisplay = this.getReviewDateDisplay();

      if (!this.todayNotes || this.todayNotes.length === 0) {
        this.todayNotes = this.collectTodayNotes(reviewDateStr);
      }
      
      // Get managers list for boss priority logic
      const managerChainIds = (typeof getColleagueManagerChain === 'function') ? getColleagueManagerChain('me') : [];
      const managersList = managerChainIds.map(id => (typeof getColleagueLabelById === 'function' ? getColleagueLabelById(id, id) : id)).join(', ');
      
      // Resolve output language: honour the AI language setting if explicitly set,
      // otherwise fall back to the app UI language.
      const aiLangSetting = (typeof settings !== 'undefined' && settings?.ai?.language && settings.ai.language !== 'auto')
        ? settings.ai.language
        : null;
      const activeLang = aiLangSetting
        ? (typeof normalizeLanguageCode === 'function' ? normalizeLanguageCode(aiLangSetting) : aiLangSetting)
        : ((typeof getAppLanguage === 'function') ? getAppLanguage() : 'en');

      let existingSummaryText = '';
      if (options.context) {
        existingSummaryText = (typeof turndownService !== 'undefined')
          ? turndownService.turndown(this.aiSummaryHtml || '').trim()
          : this.getAISummaryText();
      }

      const { result, draft } = await runSummaryAgent(this, {
        lang: activeLang,
        reviewDateStr,
        reviewDateDisplay,
        workstreamCatalogContext: await describeWorkstreams(),
        existingTodosContext: describeOpenTodos(),
        prevSummariesContext: await describePreviousSummaries(reviewDateStr),
        systemInstruction: buildSystemInstruction(activeLang, suggestWorkstreams, managersList),
        existingSummaryText,
        userInstructions: options.context,
        signal: options.signal,
      });

      // The AI may also send a text instead of a list
      this.extractedWorkstreamUpdates = [result.workstream_updates, draft.workstreamUpdates].find(Array.isArray) || [];
      this.suggestedWorkstreams = (suggestWorkstreams && [result.suggested_workstreams, draft.suggestedWorkstreams].find(Array.isArray)) || [];

      let reply = summaryToText(result.summary, draft.draftSummary);

      if (draft.scratchpad && typeof LLMService !== 'undefined' && typeof LLMService.renderThinkingAccordionHTML === 'function') {
        const thinkingAccordion = LLMService.renderThinkingAccordionHTML(draft.scratchpad, { title: (typeof t === 'function' ? t('chat.thinkingProcess') : null) || 'Thought process' });
        if (thinkingAccordion) {
          reply = thinkingAccordion + '\n\n' + reply;
        }
      }

      const cleanSuggestions = suggestionsToText(result.suggestions);
      if (cleanSuggestions) {
        if (!cleanSuggestions.includes('[SUGGESTIONS]')) {
          reply += `\n\n[SUGGESTIONS]\n${cleanSuggestions}\n[/SUGGESTIONS]`;
        } else {
          reply += `\n\n${cleanSuggestions}`;
        }
      }

      if (reply) {
        // Extract suggestions block
        const suggestionsMatch = reply.match(/\[SUGGESTIONS\]([\s\S]*?)\[\/SUGGESTIONS\]/);
        this.currentSuggestions = [];
        
        if (suggestionsMatch) {
          reply = reply.replace(/\[SUGGESTIONS\][\s\S]*?\[\/SUGGESTIONS\]/, '').trim();
          this.currentSuggestions = parseSuggestions(suggestionsMatch[1]);
        }

        const contentHTML = (typeof mdToPreviewHTML === 'function') ? mdToPreviewHTML(reply) : `<p>${reply.replace(/\n/g, '<br>')}</p>`;
        this.setAISummaryContent(contentHTML);
        const editArea = getMainEditorElement();
        if (editArea) {
          editArea.innerHTML = contentHTML;
        }
        if (typeof currentNote !== 'undefined' && currentNote &&
            (currentNote.id === `summary-${reviewDateStr}` || currentNote.path === `notes/daily-summary-${reviewDateStr}.html`)) {
          changeNote(currentNote, { mainHTML: contentHTML });
        }
        
        // Render suggestion cards
        const isWsSuggestEnabled = (drWin().settings?.ai?.suggestWorkstreams !== false);
        this.setView({ suggestWorkstreamsChecked: isWsSuggestEnabled });

        this._syncStep5SuggestionsToReact('list');
      }
    } catch (e) {
      console.error('Failed to generate daily summary AI', e);
      toast(t('dailyreview.aiSummaryFailed', { message: e instanceof Error ? e.message : String(e) }), true);
    } finally {
      this.setView({ aiLoadingVisible: false, aiEditorDimmed: false });
      await this.autosaveAISummaryNote();
      await this.mountStep5NoteEditor();
      await this.refreshStep5SummariesList();
      this.processWorkstreamUpdatesInBackground(this.extractedWorkstreamUpdates || []);
    }
  },

  // ── FINAL STEP AGENT ALIASES ──
  // Ensures that calls to finalStep, finalstep, finalizeStep, or finalizeSummary
  // are always defined functions on DailyReviewController and route to the final agent.
  async finalStep(options: { force?: boolean; signal?: AbortSignal; context?: string; suggestWorkstreams?: boolean } = {}): Promise<void> {
    return this.generateAISummary(options);
  },

  async finalstep(options: { force?: boolean; signal?: AbortSignal; context?: string; suggestWorkstreams?: boolean } = {}): Promise<void> {
    return this.generateAISummary(options);
  },

  async finalizeStep(options: { force?: boolean; signal?: AbortSignal; context?: string; suggestWorkstreams?: boolean } = {}): Promise<void> {
    return this.generateAISummary(options);
  },

  async finalizeSummary(options: { force?: boolean; signal?: AbortSignal; context?: string; suggestWorkstreams?: boolean } = {}): Promise<void> {
    return this.generateAISummary(options);
  },

  handleRegenerateClick(): void {
    const editArea = getMainEditorElement();
    const hasSummary = (editArea && (editArea.textContent || '').trim().length > 0) || this.getAISummaryText().length > 0;
    
    const drBridgeRegen = dailyReviewStoreBridge;
    if (hasSummary) {
      const suggestWs = drWin().settings?.ai?.suggestWorkstreams !== false;
      drBridgeRegen?.setRegenSuggestWorkstreams?.(suggestWs);
      drBridgeRegen?.setRegenPopoverOpen?.(true, true);
    } else {
      this.generateAISummary({ force: true });
    }
  },
  
  hideRegeneratePopover(): void {
    const drBridgeRegen = dailyReviewStoreBridge;
    drBridgeRegen?.setRegenPopoverOpen?.(false);
  },
  
  async submitRegenerateWithContext(): Promise<void> {
    this.cancelWorkstreamUpdates();
    const drBridgeRegen = dailyReviewStoreBridge;
    const context = drBridgeRegen ? drBridgeRegen.getRegenContext() : '';
    const suggestWs = drBridgeRegen
      ? drBridgeRegen.getRegenSuggestWorkstreams()
      : (drWin().settings?.ai?.suggestWorkstreams !== false);
    this.hideRegeneratePopover();
    await this.generateAISummary({ force: true, context: context, suggestWorkstreams: suggestWs });
  },

  cancelAISummaryGeneration(): void {
    this.cancelWorkstreamUpdates();
    if (this.aiAbortController) {
      this.aiAbortController.abort();
    }
  },
});
