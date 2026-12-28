import { getMainEditorElement } from '../../store/noteEditorHostStore';
import { dailyReviewStoreBridge } from '../../store/dailyReviewStore';
import { getLanguageName } from '../../services/constants';
import { definePart } from './controller';
import { drWin, _stripHtml } from './shared';
import type {
  DailyReviewNoteItem,
  DailyReviewPlannerEvent,
  DailyReviewTodoItem,
  DailyReviewParsedNote,
  DailyReviewWorkstreamUpdateStatus,
  DailyReviewSuggestedWorkstreamItem,
  DailyReviewSettingsShape,
  StorageAPIShape,
  LLMServiceShape,
  WorkstreamMemoryEngineShape,
  AIChatControllerShape,
} from './types';

declare let manifest: DailyReviewNoteItem[];
declare let currentNote: DailyReviewNoteItem | null | undefined;
declare let plannerEvents: DailyReviewPlannerEvent[];
declare let todosManifest: DailyReviewTodoItem[];
declare const settings: DailyReviewSettingsShape | undefined;
declare const StorageAPI: StorageAPIShape;
declare const LLMService: LLMServiceShape;
declare const WorkstreamMemoryEngine: WorkstreamMemoryEngineShape | undefined;
declare const AIChatController: AIChatControllerShape | undefined;
declare const turndownService: { turndown: (html: string) => string } | undefined;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function toast(msg: string, isError?: boolean): void;
declare function parseNoteHTML(html: string): DailyReviewParsedNote;
declare function getAppLanguage(): string;
declare function normalizeLanguageCode(code: string): string;
declare function mdToPreviewHTML(md: string): string;
declare function getNoteWorkstreams(note: DailyReviewNoteItem): string[];
declare function getKnownWorkstreamsList(manifestList: DailyReviewNoteItem[]): string[];
declare function getNoteById(id: string): DailyReviewNoteItem | null | undefined;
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
              n.summary = parsed.summary;
              const mfIdx = (typeof manifest !== 'undefined' ? manifest : []).findIndex(item => item.path === n.path);
              if (mfIdx !== -1) manifest[mfIdx].summary = parsed.summary;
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
              n.summary = `<p>${plain.slice(0, 500)}</p>`;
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

      let workstreamCatalogContext = '';
      try {
        let knownWsNames: string[] = [];
        if (typeof WorkstreamMemoryEngine !== 'undefined' && typeof WorkstreamMemoryEngine.getTopicMemoriesCatalog === 'function') {
          const catalog = await WorkstreamMemoryEngine.getTopicMemoriesCatalog({ includeArchived: false });
          knownWsNames = (catalog || []).map(topic => topic.topicName || topic.key || '').filter(Boolean);
        }
        if (!knownWsNames.length && typeof getKnownWorkstreamsList === 'function') {
          knownWsNames = getKnownWorkstreamsList(typeof manifest !== 'undefined' ? manifest : []);
        }

        const wsScopeDetails: string[] = [];
        for (const wsName of knownWsNames) {
          let mem: { oneSentenceSummary?: string; summary?: string } | null = null;
          if (typeof WorkstreamMemoryEngine !== 'undefined' && typeof WorkstreamMemoryEngine.getMajorTopicMemory === 'function') {
            mem = await WorkstreamMemoryEngine.getMajorTopicMemory(wsName, { skipAutoArchive: true });
          }
          const oneSentence = mem?.oneSentenceSummary || '';
          const summaryHTML = mem?.summary || '';
          const cleanSummary = summaryHTML ? summaryHTML.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
          wsScopeDetails.push(`- Workstream "${wsName}": Objective/Scope: ${oneSentence || cleanSummary || 'Active workstream'}`);
        }

        if (wsScopeDetails.length > 0) {
          workstreamCatalogContext = `Known Active Workstreams & Scopes:\n${wsScopeDetails.join('\n')}\n`;
        }
      } catch (wsErr) {
        console.warn('Failed to build workstream scope context', wsErr);
      }

      // Fetch open/active todos from manifest to avoid duplicates, allow task edits, priority boosting & dependencies
      let existingTodosContext = '';
      try {
        const openTodos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest))
          ? todosManifest.filter(todoItem => todoItem && todoItem.priority !== 'Done')
          : [];
        if (openTodos.length > 0) {
          const todosListStr = openTodos.map(todoItem => {
            const p = todoItem.priority || 'Medium';
            const q = todoItem.eisenhowerQuadrant || '';
            const ws = todoItem.workstream || '';
            const owner = todoItem.owner || 'me';
            const deps = Array.isArray(todoItem.depends_on) && todoItem.depends_on.length > 0 ? todoItem.depends_on.join(', ') : 'none';
            return `- [ID: ${todoItem.id}] "${todoItem.title}" (Priority: ${p}${q ? `, Quadrant: ${q}` : ''}${ws ? `, Workstream: "${ws}"` : ''}, Owner: @${owner}, Dependencies: [${deps}])`;
          }).join('\n');
          existingTodosContext = `Existing Active Tasks / Todos in Board:\n${todosListStr}\n`;
        }
      } catch (tdErr) {
        console.warn('Failed to build existing todos context', tdErr);
      }

      // Fetch recent previous daily summaries (up to 3 previous summaries) for tracking project progress and pending items
      let prevSummariesContext = '';
      try {
        const allNotesList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];
        const prevSummaryNotes = allNotesList
          .filter(n => {
            if (!n || !n.date || n.date >= reviewDateStr) return false;
            const isDailySummary = (n.major_topic_tags || []).includes("Daily Summary") ||
                                   (n.group_tags || []).includes("Summary") ||
                                   /^notes\/daily-summary-\d{4}-\d{2}-\d{2}\.html$/.test(n.path || '') ||
                                   (typeof n.id === 'string' && n.id.startsWith('summary-'));
            return isDailySummary;
          })
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
          .slice(0, 3);

        if (prevSummaryNotes.length > 0) {
          const summariesSnippets: string[] = [];
          for (const sn of prevSummaryNotes) {
            let summaryText = '';
            if (sn.path && typeof StorageAPI !== 'undefined' && typeof StorageAPI.readNoteContent === 'function') {
              try {
                const rawHtml = await StorageAPI.readNoteContent(sn.path);
                if (rawHtml) {
                  if (typeof parseNoteHTML === 'function') {
                    const parsed = parseNoteHTML(rawHtml);
                    summaryText = (typeof turndownService !== 'undefined')
                      ? turndownService.turndown(parsed.mainHTML || '').trim()
                      : (parsed.mainHTML || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                  } else {
                    summaryText = rawHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                  }
                }
              } catch (e) {
                console.warn('Could not read previous summary note content', sn.path, e);
              }
            }
            if (!summaryText) {
              summaryText = (sn.summary || sn.preview || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            }
            if (summaryText) {
              const truncated = summaryText.length > 1500 ? summaryText.slice(0, 1500) + '...' : summaryText;
              summariesSnippets.push(`[${sn.date}] "${sn.title || 'Daily Summary'}":\n${truncated}`);
            }
          }
          if (summariesSnippets.length > 0) {
            prevSummariesContext = summariesSnippets.join('\n\n');
          }
        }
      } catch (sumErr) {
        console.warn('Failed to build previous summaries context', sumErr);
      }

      // ── SYSTEM INSTRUCTIONS ──
      let systemInstruction = "";
      if (activeLang === 'de') {
        systemInstruction = `Du bist ein hochentwickelter KI-Synthese-Agent. Deine Aufgabe ist es, eine tägliche Zusammenfassung der beruflichen Aktivitäten des Benutzers zu verfassen.
Du arbeitest mit einem internen Scratchpad (Notizblock). Nutze das Scratchpad, um:
1. Notizen zu machen über das, was du bereits weißt und was noch unbekannt/unklar ist.
2. Den Entwurf der Zusammenfassung ("draft_summary") und die Aufgabenempfehlungen ("draft_suggestions") Schritt für Schritt zu aktualisieren.

Richtlinien zur Struktur der Zusammenfassung:
Die endgültige Zusammenfassung MUSS die folgende Struktur in Markdown verwenden, ohne Haupttitel oder Datumsüberschrift am Anfang (kein H1, kein Datum):

### Zusammenfassung des Tages
[Fließtext-Zusammenfassung der heutigen Aktivitäten]

### Fortschritt nach Projekt
[Fortschritt aufgeteilt nach Projekt. Konsultiere die im Prompt bereitgestellten Zusammenfassungen der Vortage, um den Projektstatus zu verfolgen, zu prüfen, was ausstehend ("pending") war, und den Fortschritt zu beschreiben]

### Offene/Neue Themen anzugehen
- [Liste offene oder neue Themen auf, die in Zukunft angegangen werden müssen]

Zeit-Schwerpunkt:
- Der Prompt enthält einen Abschnitt "Aufgewendete Zeit pro Thema / Arbeitsblöcke" aus dem Planer. Wenn ein erheblicher Teil des Tages auf ein Thema entfiel (ein großer Zeitblock), MUSST du dies deutlich in "### Zusammenfassung des Tages" erwähnen und unter "### Fortschritt nach Projekt" widerspiegeln.

Bestehende Aufgaben / Deduplizierung & Prioritätsanpassung:
- Der Prompt enthält unter "Existing Active Tasks / Todos in Board" die Liste der bereits existierenden offenen Aufgaben.
- Prüfe neue Aufgaben gegen diese Liste:
  * Erstelle KEINE doppelten neuen Aufgaben, wenn ein Thema bereits in der Liste existiert.
  * Wenn eine bestehende Aufgabe heute als besonders kritisch oder dringlich hervorgehoben wurde, kannst du vorschlagen, ihre Wichtigkeit/Priorität zu erhöhen (z.B. auf "High" oder Q1).
  * Wenn die bestehende Aufgabe bereits erfasst ist und unverändert weiterläuft, schlage sie nicht erneut vor.

Workstream-Aktualisierungen & Scope-Matching:
- Analysiere alle Notizen des Tages (sowohl mit als auch OHNE Workstream-Tag).
- Vergleiche den Inhalt der Notizen mit den im Prompt angegebenen aktiven Workstream-Scopes.
- Wenn eine Notiz relevante Entscheidungen, Fortschritte oder Fakten für einen aktiven Workstream enthält (selbst wenn die Notiz NICHT mit einem Workstream-Tag versehen ist), extrahiere ein Aktualisierungselement für diesen Workstream in "workstream_updates".

${suggestWorkstreams ? `Vorschlag neuer Workstreams bei wachsenden Themen:
- Wenn du feststellst, dass ein Thema an Dynamik gewinnt oder immer größer wird (mehrere Notizen, intensive Diskussionen, wiederkehrende Aufgaben oder viel Zeitaufwand) und noch KEINEM bestehenden aktiven Workstream entspricht, schlage die Erstellung eines neuen Workstreams in "suggested_workstreams" vor.
- Gib für jeden Vorschlag an:
  * topic_name: Prägnanter Name des Themenfelds
  * scope: Vorgeschlagener Umfang, Hauptziele und Kontext
  * reason: Warum dieses Thema größer wird und ein eigener Workstream empfohlen wird
  * tags: Vorgeschlagene Tags {"group": "...", "major": "...", "topic": "..."} für die Tag-Auswahl.` : `Vorschlag neuer Workstreams bei wachsenden Themen:
- Workstreams vorschlagen ist DEAKTIVIERT. Schlage KEINE neuen Workstreams vor (lasse "suggested_workstreams" und "draft_suggested_workstreams" als leeres Array []). Konzentriere dich nur auf Aufgaben und Planungsblöcke.`}

Bestehende Aufgaben / Deduplizierung, Aufgaben-Updates & Abhängigkeiten:
- Der Prompt enthält den Abschnitt "Existing Active Tasks / Todos in Board" mit bereits offenen Aufgaben auf dem Board.
- Gleiche neue Aufgaben mit dieser Liste ab:
  * Erstelle KEINE Duplikate von Aufgaben, die bereits existieren.
  * Wenn eine bestehende Aufgabe heute als besonders wichtig hervorgehoben wurde oder eine Abhängigkeit zu einer anderen Aufgabe benötigt, schlage eine AKTUALISIERUNG vor (Priorität "High", Abhängigkeit hinzufügen):
    - [UPDATE: <todo_id>] [Titel der Aufgabe] (Priorität: High, Abhängig von: <prerequisite_todo_id>, Grund: <grund>)
  * Wenn eine bestehende Aufgabe bereits korrekt erfasst ist und keine Änderung nötig ist, schlage sie nicht erneut vor.

Vorgehensweise:
- Du kannst in jedem Schritt entweder weitere Details zu einer Notiz anfordern ("read_note_detail"), dein Scratchpad aktualisieren ("update_scratchpad") oder die Zusammenfassung finalisieren ("finalize_summary").
- Versuche, so effizient wie möglich zu sein. Wenn die bereitgestellten Meeting-Zusammenfassungen bereits ausreichen, kannst du direkt finalisieren.

Aufgaben (Suggestions) Format:
Jede vorgeschlagene Aktion muss eines dieser Formate aufweisen:
- Für NEUE Aufgaben:
  - [Beschreibung der Aufgabe] (Dauer: [Dauer in Minuten] min, Priorität: [High|Medium|Low], Abhängig von: <prerequisite_todo_id>)
- Für AKTUALISIERUNGEN bestehender Aufgaben:
  - [UPDATE: <todo_id>] [Titel der Aufgabe] (Dauer: [Dauer in Minuten] min, Priorität: High, Abhängig von: <prerequisite_todo_id>, Grund: <grund>)

Prioritätsrichtlinien für Aufgaben:
- Der Benutzer hat die folgenden Vorgesetzten in seiner Berichtslinie: ${managersList || 'Keine Vorgesetzten angegeben'}.
- Aufgaben von Vorgesetzten erhalten Priorität "High" oder "Medium". Andere Kollegen "Medium" oder "Low".`;
      } else if (activeLang !== 'fr') {
        systemInstruction = `You are an advanced AI Daily Review Synthesis Agent. Your goal is to construct a daily review summary.
You work with an internal scratchpad. Use the scratchpad to:
1. Take notes of what you already know and what is still unknown/unclear.
2. Progressively update the draft summary ("draft_summary") and suggested actions ("draft_suggestions").

Summary Structure Guidelines:
The final summary MUST use the following exact structure in Markdown, without any main title or date header at the top (no H1, no date):

### Summary of the Day
[Fluid narrative summary of today's activities and achievements]

### Progress by Project
[Progress detailed by project. Consult the previous days' summaries provided in the prompt to track project status, check what was pending, and report on progress]

### Pending/New Topics to Tackle
- [List pending or new topics that need to be tackled in the future]

Time Emphasis:
- The prompt includes a "Time spent per topic / work blocks" section derived from the day's planner. If a significant amount of time was spent on one topic (a large time block, e.g. a long work slot on a release review), you MUST mention it prominently in "### Summary of the Day" and reflect it under "### Progress by Project".

Existing Tasks / Deduplication, Task Updates & Dependencies:
- The prompt includes an "Existing Active Tasks / Todos in Board" section listing open tasks already present in the workspace.
- Cross-check all action items against this list:
  * Do NOT generate duplicate new tasks if an item is already tracked in the existing tasks list.
  * If an existing task was highlighted today as particularly critical or reinforced in importance, or if it requires a dependency on another task, suggest an UPDATE to the existing task instead of creating a new one:
    - [UPDATE: <todo_id>] [Task title] (Priority: High, Depends on: <prerequisite_todo_id>, Reason: <explanation>)
  * If an existing task is already appropriately tracked with no change in urgency, importance, or dependencies, do not re-suggest it.

Workstream Updates & Scope Matching:
- Analyze all notes of the day (both WITH and WITHOUT workstream tags).
- Compare note content against the active workstream scopes listed in the prompt.
- If a note contains relevant decisions, progress, or facts for an active workstream (even if not explicitly tagged), extract an update item for that workstream in "workstream_updates".

${suggestWorkstreams ? `New Workstream Suggestions for Expanding Topics:
- If you notice a topic or theme that is growing significantly or getting larger and larger (multiple notes, substantial discussions, recurring tasks, or heavy time spent) that is NOT yet covered by any existing active workstream, suggest creating a new workstream in "suggested_workstreams".
- For each suggestion provide:
  * topic_name: Clear, concise workstream name
  * scope: Proposed initial scope, objective, and context
  * reason: Explanation of why this topic is expanding and warrants its own dedicated workstream
  * tags: Suggested tag dictionary {"group": "...", "major": "...", "topic": "..."} to configure the label selector.` : `New Workstream Suggestions for Expanding Topics:
- Workstream suggestions are DISABLED. Do NOT suggest new workstreams (leave "suggested_workstreams" and "draft_suggested_workstreams" as an empty array []). Focus only on tasks and planner blocks.`}

Instructions:
- In each turn, you can either request full text of a note ("read_note_detail"), update your scratchpad and drafts ("update_scratchpad"), or declare completion and finalize ("finalize_summary").
- Be efficient. If the meeting summaries provided are sufficient, you can finalize directly.

Suggestions Format:
Each suggested action must have one of these exact formats:
- For NEW tasks:
  - [Description of task] (Duration: [duration in minutes] min, Priority: [High|Medium|Low], Depends on: <prerequisite_todo_id>)
- For UPDATING an existing task:
  - [UPDATE: <todo_id>] [Task title] (Duration: [duration in minutes] min, Priority: High, Depends on: <prerequisite_todo_id>, Reason: <reason>)

Priority Guidelines:
- Direct managers: ${managersList || 'None specified'}. Action items from managers must be "High" or "Medium". Other colleagues: "Medium" or "Low".`;
      } else {
        systemInstruction = `Tu es un agent IA de synthèse. Ton but est de rédiger le résumé quotidien de l'utilisateur.
Tu disposes d'un scratchpad (brouillon/bloc-notes) interne. Utilise le scratchpad pour :
1. Noter ce que tu sais déjà et ce qui reste inconnu ou à clarifier.
2. Mettre à jour au fur et à mesure le brouillon du résumé ("draft_summary") et des suggestions d'actions ("draft_suggestions").

Directives de structure du résumé :
Le résumé final DOIT obligatoirement utiliser la structure suivante en Markdown, sans titre principal ni date en en-tête (pas de H1, pas de date) :

### Résumé de la journée
[Rédige ici un résumé fluide des activités et événements de la journée]

### Progrès par projet
[Détaille ici l'avancement par projet. Consulte les résumés des jours précédents fournis dans le prompt pour suivre les projets et voir ce qui était en attente ("pending") et comment cela a progressé]

### Sujets en attente/nouveaux à aborder
- [Indique ici les sujets en attente ou nouveaux à aborder identifiés dans la journée]

Mise en avant du temps :
- Le prompt inclut une section "Temps passé par sujet / blocs de travail" issue du planificateur. Si une part importante de la journée a été consacrée à un sujet (un bloc de temps important, p. ex. une longue plage de travail sur une revue de release), tu DOIS le mentionner clairement dans "### Résumé de la journée" et le refléter dans "### Progrès par projet".

Tâches existantes / Déduplication, Mises à jour & Dépendances :
- Le prompt contient une section "Tâches actives existantes sur le Board" listant les tâches déjà ouvertes.
- Vérifie les nouvelles actions par rapport à cette liste :
  * Ne crée PAS de tâche en doublon si une tâche identique ou similaire existe déjà.
  * Si une tâche existante a été soulignée aujourd'hui comme particulièrement critique ou urgente, ou si elle dépend d'une autre tâche, suggère une MISE À JOUR de la tâche existante plutôt que de créer un doublon :
    - [UPDATE: <todo_id>] [Titre de la tâche] (Priorité : High, Dépend de : <prerequisite_todo_id>, Raison : <explication>)
  * Si la tâche existante est déjà suivie avec la bonne priorité et sans nouvelles dépendances, ne la re-suggère pas.

Mises à jour des Workstreams & Correspondance de périmètre :
- Analyse toutes les notes de la journée (avec ou SANS étiquette de workstream).
- Compare le contenu des notes avec les périmètres des workstreams actifs indiqués dans le prompt.
- Si une note contient des décisions, progrès ou faits pertinents pour un workstream actif (même non étiqueté), extrais un élément de mise à jour pour ce workstream dans "workstream_updates".

${suggestWorkstreams ? `Suggestions de nouveaux axes de travail (Workstreams) pour les sujets en expansion :
- Si tu constates qu'un sujet ou une thématique prend de plus en plus d'ampleur (plusieurs notes, discussions substantielles, tâches récurrentes ou temps passé important) et n'est PAS encore couvert par un axe de travail actif, suggère la création d'un nouvel axe de travail dans "suggested_workstreams".
- Fournis pour chaque suggestion :
  * topic_name : Nom clair et concis de l'axe de travail
  * scope : Périmètre initial, objectifs et contexte proposés
  * reason : Explication de pourquoi ce sujet prend de l'ampleur et justifie un axe dédié
  * tags : Dictionnaire d'étiquettes suggérées {"group": "...", "major": "...", "topic": "..."} pour configurer le sélecteur de labels.` : `Suggestions de nouveaux axes de travail (Workstreams) pour les sujets en expansion :
- Les suggestions de création de nouveaux axes de travail sont DÉSACTIVÉES. Ne propose AUCUN nouvel axe de travail (laisse "suggested_workstreams" et "draft_suggested_workstreams" sous forme de tableau vide []). Concentre-toi uniquement sur les tâches et blocs de planification.`}

Directives :
- À chaque tour, tu peux soit demander le contenu complet d'une note ("read_note_detail"), soit mettre à jour le scratchpad et tes brouillons ("update_scratchpad"), soit finaliser la synthèse ("finalize_summary").
- Sois efficace. Si les résumés des réunions fournis suffisent, tu peux finaliser directement.

Format des suggestions :
Chaque action suggérée doit respecter l'un de ces formats :
- Pour une NOUVELLE tâche :
  - [Description de la tâche] (Durée : [durée en minutes] min, Priorité : [High|Medium|Low], Dépend de : <prerequisite_todo_id>)
- Pour METTRE À JOUR une tâche existante :
  - [UPDATE: <todo_id>] [Titre de la tâche] (Durée : [durée en minutes] min, Priorité : High, Dépend de : <prerequisite_todo_id>, Raison : <explication>)

Directives de priorité :
- Managers directs : ${managersList || 'Aucun'}. Les tâches venant des managers doivent être prioritaires "High" ou "Medium". Autres collègues : "Medium" ou "Low".`;
      }
      if (!['de', 'en', 'fr'].includes(activeLang)) {
        // These languages use the English instructions, but the user reads the result.
        systemInstruction += `\n\nMANDATORY LANGUAGE DIRECTIVE:
Write the summary, its headings and all task titles in ${getLanguageName(activeLang)}. Keep the JSON keys and the format words "UPDATE", "Duration", "Priority", "Depends on", "Reason", "High", "Medium" and "Low" in English.`;
      }

      let scratchpad = "Initial scratchpad: Starting daily review synthesis. Analyze notes to extract tasks and daily achievements.";
      let draftSummary = "";
      let draftSuggestions = "";
      let draftWorkstreamUpdates: DailyReviewWorkstreamUpdateStatus[] = [];
      let draftSuggestedWorkstreams: DailyReviewSuggestedWorkstreamItem[] = [];
      let iteration = 0;
      const maxResearchIterations = 4; // research turns (read/update)
      let completed = false;
      const activeNoteDetails: Record<number, string> = {};
      let finalResult: {
        summary?: unknown;
        suggestions?: unknown;
        workstream_updates?: DailyReviewWorkstreamUpdateStatus[];
        suggested_workstreams?: DailyReviewSuggestedWorkstreamItem[];
      } | null = null;

      while (iteration < maxResearchIterations && !completed) {
        iteration++;
        const isLastResearchTurn = (iteration === maxResearchIterations);
        
        // Check abort signal
        if (options.signal && options.signal.aborted) throw new DOMException('Aborted', 'AbortError');

        // Show progress details
        this.setView({ aiLoadingDetails: t('dailyreview.aiUpdatingScratchpad', { step: iteration, total: maxResearchIterations + 1 }) });

        // Build history / user prompt
        let userContent = "";

        // ── TIME SPENT PER TOPIC (from planner blocs) ──
        const _parseHM = (s: string | undefined): number | null => {
          const m = /^(\d{1,2}):(\d{2})/.exec(String(s || ''));
          return m ? (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) : null;
        };
        const _blocMinutes = (ev: DailyReviewPlannerEvent): number => {
          const a = _parseHM(ev.startTime), b = _parseHM(ev.endTime);
          if (a != null && b != null && b >= a) return b - a;
          const d = Number(ev.duration);
          return Number.isFinite(d) && d > 0 ? d : 0;
        };
        const _fmtDur = (mins: number): string => {
          const h = Math.floor(mins / 60), m = mins % 60;
          return h > 0 ? (m > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`) : `${m}min`;
        };
        const _evToday = (Array.isArray(plannerEvents) ? plannerEvents : [])
          .filter(ev => ev && ev.date === reviewDateStr && ev.type !== 'ooo');
        const minutesByNoteId = new Map<string, number>();
        for (const ev of _evToday) {
          if (!ev.noteId) continue;
          minutesByNoteId.set(ev.noteId, (minutesByNoteId.get(ev.noteId) || 0) + _blocMinutes(ev));
        }
        const timeRows: Array<{ label: string; mins: number }> = [];
        for (const [noteId, mins] of minutesByNoteId.entries()) {
          if (mins <= 0) continue;
          const note = this.todayNotes.find(n => n.id === noteId);
          const label = note ? (note.title || noteId) : ((typeof getNoteById === 'function' && getNoteById(noteId)?.title) || noteId);
          timeRows.push({ label, mins });
        }
        const _unassocByTitle = new Map<string, number>();
        for (const ev of _evToday) {
          if (ev.noteId || ev.type === 'custom') continue;
          const key = String(ev.title || ev.type || 'Untitled block').trim();
          _unassocByTitle.set(key, (_unassocByTitle.get(key) || 0) + _blocMinutes(ev));
        }
        for (const [label, mins] of _unassocByTitle.entries()) {
          if (mins > 0) timeRows.push({ label, mins });
        }
        timeRows.sort((a, b) => b.mins - a.mins);
        const totalBookedMins = timeRows.reduce((s, r) => s + r.mins, 0);
        const BIG_SLOT_MIN = 90; // ~1.5h counts as a large, worth-mentioning block
        const bigSlotFlag = activeLang === 'de' ? ' (großer Zeitblock)'
          : activeLang !== 'fr' ? ' (large time block)'
          : ' (bloc de temps important)';
        const timeBlocksFormatted = timeRows
          .map(r => `- ${r.label}: ${_fmtDur(r.mins)}${r.mins >= BIG_SLOT_MIN ? bigSlotFlag : ''}`)
          .join('\n');
        const timeBlocksLabel = activeLang === 'de' ? 'Aufgewendete Zeit pro Thema / Arbeitsblöcke'
          : activeLang !== 'fr' ? 'Time spent per topic / work blocks'
          : 'Temps passé par sujet / blocs de travail';
        const timeBlocksSection = timeBlocksFormatted
          ? `\n${timeBlocksLabel} (${_fmtDur(totalBookedMins)} total):\n${timeBlocksFormatted}\n`
          : '';

        const meetingsListFormatted = this.todayNotes.map((n, idx) => {
          const mins = n.id ? (minutesByNoteId.get(n.id) || 0) : 0;
          const timeTag = mins > 0 ? `  ⏱ ${_fmtDur(mins)} booked` : '';
          const noteWsList = (typeof getNoteWorkstreams === 'function') ? getNoteWorkstreams(n) : (n.workstream ? [n.workstream] : []);
          const wsTagStr = noteWsList.join(', ');
          const wsTagInfo = wsTagStr ? ` [Workstream: "${wsTagStr}"]` : ' [Untagged Workstream]';
          return `[${idx}] Titel/Title: "${n.title}"${wsTagInfo}${timeTag}\n    Preview/Summary: ${_stripHtml(n.summary || n.preview || 'No summary.').trim()}`;
        }).join('\n\n');

        const calendarEventsFormatted = _evToday.map(ev => {
          const typeStr = (ev.type || 'block').toUpperCase();
          const titleStr = ev.title || 'Untitled Session';
          const timeStr = (ev.startTime && ev.endTime) ? ` (${ev.startTime} - ${ev.endTime})` : '';
          const contextStr = ev.context ? ` | Context/Purpose: "${ev.context}"` : '';
          const collabsStr = (Array.isArray(ev.collaborators) && ev.collaborators.length) ? ` | With: ${ev.collaborators.join(', ')}` : '';
          return `- [${typeStr}] "${titleStr}"${timeStr}${collabsStr}${contextStr}`;
        }).join('\n');

        const eventsSectionLabel = activeLang === 'de' ? 'Geplante Kalenderblöcke & Anrufkontexte'
          : activeLang !== 'fr' ? 'Scheduled Calendar Blocks & Call/Meeting Contexts'
          : 'Blocs de calendrier programmés & Contextes d\'appel/réunion';
        const calendarEventsSection = calendarEventsFormatted
          ? `\n${eventsSectionLabel}:\n${calendarEventsFormatted}\n`
          : '';

        const promptCopyByLang: Record<string, {
          header: string;
          prevSummaries: string;
          scratchpad: string;
          draftSummary: string;
          noDraft: string;
          draftSuggestions: string;
          noSuggestions: string;
          noteDetails: string;
          noNotes: string;
          existingCtx: (s: string, ctx: string) => string;
          lastTurn: string;
          formatsHeader: string;
          readStep: string;
          readIndex: string;
          updateStep: string;
          finalizeStep: string;
          finalIntro: string;
          finalScratchpad: string;
          finalDraftSummary: string;
          finalNoDraft: string;
          finalDraftSuggestions: string;
          finalNoSuggestions: string;
          finalMandatory: string;
          finalOnly: string;
          scratchpadVal: string;
          draftSumVal: string;
          draftSugVal: string;
          wsName: string;
          facts: string;
          topicName: string;
          why: string;
          finalSumVal: string;
          finalSugVal: string;
          completeSumVal: string;
          allSugVal: string;
        }> = {
          de: {
            header: `Tageszusammenfassung für den: ${reviewDateDisplay}\nHier ist die Liste der Besprechungen heute:\n${meetingsListFormatted || 'Keine Besprechungen heute.'}`,
            prevSummaries: 'Zusammenfassungen der Vortage (zur Verfolgung des Projektfortschritts und offener Themen):',
            scratchpad: 'Bisheriges Scratchpad:',
            draftSummary: 'Aktueller Entwurf der Zusammenfassung:',
            noDraft: 'Noch kein Entwurf.',
            draftSuggestions: 'Aktueller Entwurf der Aufgaben (Suggestions):',
            noSuggestions: 'Noch keine Entwürfe.',
            noteDetails: 'Zusätzliche Detaildaten gelesener Notizen:',
            noNotes: 'Keine zusätzlichen Notizen eingelesen.',
            existingCtx: (s, ctx) => `\n\nBestehende Zusammenfassung: ${s}\nBenutzeranweisungen: ${ctx}`,
            lastTurn: '\n\n⚠️ WICHTIG: Dies ist dein LETZTER Erkundungsschritt. Im nächsten Schritt wirst du zwingend gebeten, die Zusammenfassung zu finalisieren. Nutze diesen Schritt, um dein Scratchpad und deine Entwürfe final zu konsolidieren.',
            formatsHeader: 'Antworte mit einem einzigen JSON-Objekt in einem der folgenden Formate:',
            readStep: '1. Um mehr Details zu einer Notiz zu lesen:',
            readIndex: 'Index',
            updateStep: '2. Um dein Scratchpad und deine Entwürfe zu aktualisieren:',
            finalizeStep: '3. Um die Zusammenfassung abzuschließen:',
            finalIntro: 'Du hast alle Erkundungsschritte abgeschlossen.',
            finalScratchpad: 'Letzter Stand deines Scratchpads:',
            finalDraftSummary: 'Letzter Entwurf der Zusammenfassung:',
            finalNoDraft: 'Kein Entwurf vorhanden.',
            finalDraftSuggestions: 'Letzter Entwurf der Suggestions:',
            finalNoSuggestions: 'Keine Suggestions vorhanden.',
            finalMandatory: '🚨 OBLIGATORISCH: Dies ist dein LETZTER Schritt. Du MUSST jetzt die Zusammenfassung abschließen. Andere Aktionen sind nicht mehr erlaubt.',
            finalOnly: 'Antworte NUR mit:',
            scratchpadVal: 'Deine Notizen',
            draftSumVal: 'Entwurf Zusammenfassung',
            draftSugVal: 'Entwurf Suggestions',
            wsName: 'Workstream-Name',
            facts: 'Extrahierte Fakten...',
            topicName: 'Name',
            why: 'Warum...',
            finalSumVal: 'Endgültige Zusammenfassung (in Markdown)',
            finalSugVal: 'Endgültige Suggestions',
            completeSumVal: 'Vollständige Zusammenfassung in Markdown',
            allSugVal: 'Alle vorgeschlagenen Aufgaben',
          },
          en: {
            header: `Daily summary for date: ${reviewDateDisplay}\nMeetings list:\n${meetingsListFormatted || 'No meetings today.'}`,
            prevSummaries: 'Previous daily summaries (for tracking project progress and pending items):',
            scratchpad: 'Current Scratchpad:',
            draftSummary: 'Current Draft Summary:',
            noDraft: 'None.',
            draftSuggestions: 'Current Draft Suggestions:',
            noSuggestions: 'None.',
            noteDetails: 'Additional note texts read:',
            noNotes: 'No additional note content loaded.',
            existingCtx: (s, ctx) => `\n\nExisting summary: ${s}\nUser instructions: ${ctx}`,
            lastTurn: '\n\n⚠️ IMPORTANT: This is your LAST research step. On the next step, you will be required to finalize the summary. Use this step to consolidate your draft into its final form.',
            formatsHeader: 'Respond with a single JSON object using one of these formats:',
            readStep: '1. To read full text of a note:',
            readIndex: 'index',
            updateStep: '2. To update scratchpad and drafts:',
            finalizeStep: '3. To finalize summary:',
            finalIntro: 'You have completed all research steps.',
            finalScratchpad: 'Final scratchpad state:',
            finalDraftSummary: 'Final draft summary:',
            finalNoDraft: 'No draft available.',
            finalDraftSuggestions: 'Final draft suggestions:',
            finalNoSuggestions: 'No suggestions yet.',
            finalMandatory: '🚨 MANDATORY: This is your LAST step. You MUST now finalize the summary. No other actions are permitted.',
            finalOnly: 'Respond ONLY with:',
            scratchpadVal: 'Your notes',
            draftSumVal: 'Draft summary',
            draftSugVal: 'Draft suggestions',
            wsName: 'Workstream Name',
            facts: 'Extracted facts...',
            topicName: 'Name',
            why: 'Why...',
            finalSumVal: 'Final daily summary (in Markdown)',
            finalSugVal: 'Final suggestions',
            completeSumVal: 'Complete summary in Markdown',
            allSugVal: 'All suggested tasks',
          },
          fr: {
            header: `Résumé quotidien de la journée : ${reviewDateDisplay}\nListe des réunions de la journée :\n${meetingsListFormatted || 'Aucune réunion aujourd\'hui.'}`,
            prevSummaries: 'Résumés quotidiens des jours précédents (pour suivre le progrès des projets et les sujets en attente) :',
            scratchpad: 'Scratchpad actuel :',
            draftSummary: 'Brouillon du résumé actuel :',
            noDraft: 'Aucun.',
            draftSuggestions: 'Brouillon des suggestions actuel :',
            noSuggestions: 'Aucun.',
            noteDetails: 'Contenus détaillés des notes lues :',
            noNotes: 'Aucun contenu additionnel lu.',
            existingCtx: (s, ctx) => `\n\nRésumé existant : ${s}\nInstructions de l'utilisateur : ${ctx}`,
            lastTurn: '\n\n⚠️ IMPORTANT : Ceci est ton DERNIER tour d\'exploration. Au prochain tour, tu devras obligatoirement finaliser le résumé. Profite de ce tour pour consolider tes brouillons dans leur forme finale.',
            formatsHeader: 'Réponds avec un unique objet JSON dans l\'un de ces formats :',
            readStep: '1. Pour lire le texte complet d\'une note :',
            readIndex: 'index',
            updateStep: '2. Pour mettre à jour le scratchpad et les brouillons :',
            finalizeStep: '3. Pour finaliser le résumé :',
            finalIntro: 'Tu as terminé tous les tours d\'exploration.',
            finalScratchpad: 'État final de ton scratchpad :',
            finalDraftSummary: 'Brouillon final du résumé :',
            finalNoDraft: 'Aucun brouillon disponible.',
            finalDraftSuggestions: 'Brouillon final des suggestions :',
            finalNoSuggestions: 'Aucune suggestion encore.',
            finalMandatory: '🚨 OBLIGATOIRE : Ceci est ton DERNIER tour. Tu DOIS maintenant finaliser le résumé. Aucune autre action n\'est autorisée.',
            finalOnly: 'Réponds UNIQUEMENT avec :',
            scratchpadVal: 'Vos notes',
            draftSumVal: 'Brouillon du résumé',
            draftSugVal: 'Brouillon des suggestions',
            wsName: 'Nom Workstream',
            facts: 'Faits extraits...',
            topicName: 'Nom',
            why: 'Pourquoi...',
            finalSumVal: 'Résumé final en Markdown',
            finalSugVal: 'Suggestions finales',
            completeSumVal: 'Résumé complet en Markdown',
            allSugVal: 'Toutes les suggestions de tâches',
          },
        };
        const pc = promptCopyByLang[activeLang] || promptCopyByLang.en;
        const buildWsSchema = (sumKey: string, sugKey: string, sumVal: string, sugVal: string, wsUpdatesKey: string, sugWsKey: string) =>
          `"${sumKey}": "${sumVal}", "${sugKey}": "${sugVal}", "${wsUpdatesKey}": [{"workstream": "${pc.wsName}", "updates": "${pc.facts}", "is_untagged_source": boolean}], "${sugWsKey}": [{"topic_name": "${pc.topicName}", "scope": "Périmètre...", "reason": "${pc.why}", "tags": {"group": "...", "major": "...", "topic": "..."}}]`;

        const noteDetailsText = Object.keys(activeNoteDetails).length > 0
          ? Object.entries(activeNoteDetails).map(([idx, text]) => `Note [${idx}] Details:\n${text}`).join('\n\n')
          : pc.noNotes;

        userContent = `${pc.header}
${calendarEventsSection}
${timeBlocksSection}
${workstreamCatalogContext}
${existingTodosContext ? `${existingTodosContext}\n` : ''}
${prevSummariesContext ? `${pc.prevSummaries}\n${prevSummariesContext}\n` : ''}

${pc.scratchpad}
${scratchpad}

${pc.draftSummary}
${draftSummary || pc.noDraft}

${pc.draftSuggestions}
${draftSuggestions || pc.noSuggestions}

${pc.noteDetails}
${noteDetailsText}`;

        if (options.context) {
          userContent += pc.existingCtx(existingSummaryText, options.context);
        }
        if (isLastResearchTurn) {
          userContent += pc.lastTurn;
        }

        userContent += `\n\n${pc.formatsHeader}
${pc.readStep}
{"action": "read_note_detail", "properties": {"note_index": ${pc.readIndex}}}

${pc.updateStep}
{"action": "update_scratchpad", "properties": {"scratchpad_content": "${pc.scratchpadVal}", ${buildWsSchema('draft_summary', 'draft_suggestions', pc.draftSumVal, pc.draftSugVal, 'draft_workstream_updates', 'draft_suggested_workstreams')}}}

${pc.finalizeStep}
{"action": "finalize_summary", "properties": {${buildWsSchema('final_summary', 'final_suggestions', pc.finalSumVal, pc.finalSugVal, 'workstream_updates', 'suggested_workstreams')}}}`;

        const messages = [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userContent }
        ];

        const response = await LLMService.chat(messages, {
          temperature: 0.3,
          reasoningEffort: 'low',
          signal: options.signal
        });

        if (options.signal && options.signal.aborted) throw new DOMException('Aborted', 'AbortError');

        let parsed = response.parsed;
        if (!parsed && response.reply) {
          const extracted = LLMService.extractJsonPayloadFromText(response.reply);
          parsed = extracted.parsed;
        }

        if (!parsed) {
          console.warn("Agent returned invalid JSON, skipping iteration", response.reply);
          continue;
        }

        const action = String(parsed.action || parsed.type || parsed.command || '').toLowerCase().trim();
        const props = (parsed.properties || parsed.args || parsed.parameters || parsed || {}) as Record<string, unknown>;

        if (action === 'read_note_detail' || action === 'read_note' || action === 'read') {
          const rawIdx = props.note_index !== undefined ? props.note_index : (props.index !== undefined ? props.index : props.idx);
          const idx = parseInt(String(rawIdx), 10);
          if (Number.isInteger(idx) && idx >= 0 && idx < this.todayNotes.length) {
            const note = this.todayNotes[idx];
            this.setView({ aiLoadingDetails: t('dailyreview.aiReadingNote', { title: note.title }) });
            try {
              const html = await StorageAPI.readNoteContent(note.path);
              const parsedHtml = (typeof parseNoteHTML === 'function') ? parseNoteHTML(html) : { mainHTML: html };
              const mainH = parsedHtml?.mainHTML || html || '';
              const noteText = (typeof DOMParser !== 'undefined')
                ? (new DOMParser().parseFromString('<div>' + mainH + '</div>', 'text/html').body?.textContent || '')
                : String(mainH).replace(/<[^>]*>/g, ' ');
              activeNoteDetails[idx] = noteText.slice(0, 3000);
              scratchpad += `\n- Read full note [${idx}] "${note.title}".`;
            } catch (err) {
              activeNoteDetails[idx] = `Error reading note: ${err instanceof Error ? err.message : String(err)}`;
            }
          } else {
            console.warn("Invalid note_index requested by agent", props.note_index);
          }
        } else if (action === 'update_scratchpad' || action === 'scratchpad' || action === 'update') {
          scratchpad = typeof props.scratchpad_content === 'string' ? props.scratchpad_content : (typeof props.scratchpad === 'string' ? props.scratchpad : scratchpad);
          draftSummary = typeof props.draft_summary === 'string' ? props.draft_summary : (typeof props.summary === 'string' ? props.summary : draftSummary);
          draftSuggestions = typeof props.draft_suggestions === 'string' ? props.draft_suggestions : (Array.isArray(props.draft_suggestions) ? props.draft_suggestions.join('\n') : draftSuggestions);
          if (Array.isArray(props.draft_workstream_updates) || Array.isArray(props.workstream_updates)) {
            draftWorkstreamUpdates = (props.draft_workstream_updates || props.workstream_updates) as DailyReviewWorkstreamUpdateStatus[];
          }
          if (Array.isArray(props.draft_suggested_workstreams) || Array.isArray(props.suggested_workstreams)) {
            draftSuggestedWorkstreams = (props.draft_suggested_workstreams || props.suggested_workstreams) as DailyReviewSuggestedWorkstreamItem[];
          }
        } else if (action === 'finalize_summary' || action === 'finalize' || action === 'final_step' || action === 'finalstep' || action === 'finish' || action === 'finish_summary' || action === 'complete_summary') {
          finalResult = {
            summary: props.final_summary || props.summary || draftSummary,
            suggestions: props.final_suggestions !== undefined ? props.final_suggestions : (props.suggestions !== undefined ? props.suggestions : draftSuggestions),
            workstream_updates: (props.workstream_updates || props.draft_workstream_updates || draftWorkstreamUpdates || []) as DailyReviewWorkstreamUpdateStatus[],
            suggested_workstreams: (props.suggested_workstreams || props.draft_suggested_workstreams || draftSuggestedWorkstreams || []) as DailyReviewSuggestedWorkstreamItem[]
          };
          completed = true;
        }
      }

      // ── MANDATORY FINALIZATION TURN ──
      // If the agent hasn't finalized yet after all research turns, force a last call
      if (!completed) {
        if (options.signal && options.signal.aborted) throw new DOMException('Aborted', 'AbortError');

        const lastStep = maxResearchIterations + 1;
        this.setView({ aiLoadingDetails: t('dailyreview.aiFinalizingSummary', { step: lastStep, total: lastStep }) });

        // Build a forced finalization prompt
        const finalLangMap: Record<string, {
          intro: string;
          scratchpad: string;
          draftSummary: string;
          noDraft: string;
          draftSuggestions: string;
          noSuggestions: string;
          mandatory: string;
          only: string;
          sumVal: string;
          sugVal: string;
          wsName: string;
          facts: string;
          topicName: string;
          why: string;
        }> = {
          de: {
            intro: 'Du hast alle Erkundungsschritte abgeschlossen.',
            scratchpad: 'Letzter Stand deines Scratchpads:',
            draftSummary: 'Letzter Entwurf der Zusammenfassung:',
            noDraft: 'Kein Entwurf vorhanden.',
            draftSuggestions: 'Letzter Entwurf der Suggestions:',
            noSuggestions: 'Keine Suggestions vorhanden.',
            mandatory: '🚨 OBLIGATORISCH: Dies ist dein LETZTER Schritt. Du MUSST jetzt die Zusammenfassung abschließen. Andere Aktionen sind nicht mehr erlaubt.',
            only: 'Antworte NUR mit:',
            sumVal: 'Vollständige Zusammenfassung in Markdown',
            sugVal: 'Alle vorgeschlagenen Aufgaben',
            wsName: 'Workstream-Name',
            facts: 'Fakten...',
            topicName: 'Name',
            why: 'Warum...',
          },
          en: {
            intro: 'You have completed all research steps.',
            scratchpad: 'Final scratchpad state:',
            draftSummary: 'Final draft summary:',
            noDraft: 'No draft available.',
            draftSuggestions: 'Final draft suggestions:',
            noSuggestions: 'No suggestions yet.',
            mandatory: '🚨 MANDATORY: This is your LAST step. You MUST now finalize the summary. No other actions are permitted.',
            only: 'Respond ONLY with:',
            sumVal: 'Complete summary in Markdown',
            sugVal: 'All suggested tasks',
            wsName: 'Workstream Name',
            facts: 'Facts...',
            topicName: 'Name',
            why: 'Why...',
          },
          fr: {
            intro: 'Tu as terminé tous les tours d\'exploration.',
            scratchpad: 'État final de ton scratchpad :',
            draftSummary: 'Brouillon final du résumé :',
            noDraft: 'Aucun brouillon disponible.',
            draftSuggestions: 'Brouillon final des suggestions :',
            noSuggestions: 'Aucune suggestion encore.',
            mandatory: '🚨 OBLIGATOIRE : Ceci est ton DERNIER tour. Tu DOIS maintenant finaliser le résumé. Aucune autre action n\'est autorisée.',
            only: 'Réponds UNIQUEMENT avec :',
            sumVal: 'Résumé complet en Markdown',
            sugVal: 'Toutes les suggestions de tâches',
            wsName: 'Nom Workstream',
            facts: 'Faits...',
            topicName: 'Nom',
            why: 'Pourquoi...',
          },
        };
        const pcFinal = finalLangMap[activeLang] || finalLangMap.en;
        const finalUserContent = `${pcFinal.intro}

${pcFinal.scratchpad}
${scratchpad}

${pcFinal.draftSummary}
${draftSummary || pcFinal.noDraft}

${pcFinal.draftSuggestions}
${draftSuggestions || pcFinal.noSuggestions}

${pcFinal.mandatory}

${pcFinal.only}
{"action": "finalize_summary", "properties": {"final_summary": "${pcFinal.sumVal}", "final_suggestions": "${pcFinal.sugVal}", "workstream_updates": [{"workstream": "${pcFinal.wsName}", "updates": "${pcFinal.facts}", "is_untagged_source": boolean}], "suggested_workstreams": [{"topic_name": "${pcFinal.topicName}", "scope": "Périmètre...", "reason": "${pcFinal.why}", "tags": {"group": "...", "major": "...", "topic": "..."}}]}}`;

        const finalResponse = await LLMService.chat(
          [{ role: 'system', content: systemInstruction }, { role: 'user', content: finalUserContent }],
          { temperature: 0.3, reasoningEffort: 'low', signal: options.signal }
        );

        if (options.signal && options.signal.aborted) throw new DOMException('Aborted', 'AbortError');

        let finalParsed = finalResponse.parsed;
        if (!finalParsed && finalResponse.reply) {
          const extracted = LLMService.extractJsonPayloadFromText(finalResponse.reply);
          finalParsed = extracted.parsed;
        }

        const actionName = String(finalParsed?.action || finalParsed?.type || finalParsed?.command || '').toLowerCase().trim();
        const isFinalAction = !finalParsed?.action ||
          actionName === 'finalize_summary' ||
          actionName === 'final_step' ||
          actionName === 'finalstep' ||
          actionName === 'finalize' ||
          actionName === 'finish_summary' ||
          actionName === 'finish' ||
          actionName === 'complete_summary' ||
          actionName === 'complete';

        if (finalParsed && isFinalAction) {
          const fp = (finalParsed.properties || finalParsed.args || finalParsed.parameters || finalParsed || {}) as Record<string, unknown>;
          finalResult = {
            summary: fp.final_summary || fp.summary || fp.draft_summary || draftSummary,
            suggestions: fp.final_suggestions !== undefined ? fp.final_suggestions : (fp.suggestions !== undefined ? fp.suggestions : (fp.draft_suggestions !== undefined ? fp.draft_suggestions : draftSuggestions)),
            workstream_updates: (fp.workstream_updates || fp.draft_workstream_updates || draftWorkstreamUpdates || []) as DailyReviewWorkstreamUpdateStatus[],
            suggested_workstreams: (fp.suggested_workstreams || fp.draft_suggested_workstreams || draftSuggestedWorkstreams || []) as DailyReviewSuggestedWorkstreamItem[]
          };
        }
      }

      if (!finalResult) {
        finalResult = {
          summary: draftSummary || "Daily review synthesis incomplete.",
          suggestions: draftSuggestions || "",
          workstream_updates: draftWorkstreamUpdates || [],
          suggested_workstreams: draftSuggestedWorkstreams || []
        };
      }

      this.extractedWorkstreamUpdates = Array.isArray(finalResult.workstream_updates)
        ? finalResult.workstream_updates
        : (Array.isArray(draftWorkstreamUpdates) ? draftWorkstreamUpdates : []);
      this.suggestedWorkstreams = suggestWorkstreams
        ? (Array.isArray(finalResult.suggested_workstreams) ? finalResult.suggested_workstreams : (Array.isArray(draftSuggestedWorkstreams) ? draftSuggestedWorkstreams : []))
        : [];

      // Normalize summary to a safe string without throwing .trim is not a function
      const rawSummary = finalResult.summary;
      let reply = '';
      if (typeof rawSummary === 'string') {
        reply = rawSummary.trim();
      } else if (rawSummary && typeof rawSummary === 'object') {
        if (Array.isArray(rawSummary)) {
          reply = rawSummary.map(s => typeof s === 'string' ? s : JSON.stringify(s)).join('\n\n').trim();
        } else {
          const sumObj = rawSummary as Record<string, unknown>;
          reply = String(sumObj.summary || sumObj.final_summary || sumObj.text ||
            Object.values(sumObj).map(v => typeof v === 'string' ? v : JSON.stringify(v)).join('\n\n')
          ).trim();
        }
      } else {
        reply = String(rawSummary || draftSummary || '').trim();
      }

      if (scratchpad && typeof LLMService !== 'undefined' && typeof LLMService.renderThinkingAccordionHTML === 'function') {
        const thinkingAccordion = LLMService.renderThinkingAccordionHTML(scratchpad, { title: (typeof t === 'function' ? t('chat.thinkingProcess') : null) || 'Thought process' });
        if (thinkingAccordion) {
          reply = thinkingAccordion + '\n\n' + reply;
        }
      }

      // Normalize suggestions to a safe string without throwing .trim is not a function
      const rawSuggestions = finalResult.suggestions;
      let cleanSuggestions = '';
      if (typeof rawSuggestions === 'string') {
        cleanSuggestions = rawSuggestions.trim();
      } else if (Array.isArray(rawSuggestions)) {
        cleanSuggestions = rawSuggestions.map(item => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>;
            const taskTitle = obj.title || obj.task || obj.description || '';
            const taskDur = obj.duration ? ` (Duration: ${obj.duration} min)` : '';
            const taskPrio = obj.priority ? ` (Priority: ${obj.priority})` : '';
            const taskDep = obj.dependsOn ? ` (Depends on: ${obj.dependsOn})` : '';
            return `- ${taskTitle}${taskDur}${taskPrio}${taskDep}`;
          }
          return String(item || '');
        }).filter(Boolean).join('\n').trim();
      } else if (rawSuggestions && typeof rawSuggestions === 'object') {
        cleanSuggestions = Object.values(rawSuggestions)
          .map(v => typeof v === 'string' ? v : (Array.isArray(v) ? v.join('\n') : JSON.stringify(v)))
          .join('\n').trim();
      } else if (rawSuggestions != null) {
        cleanSuggestions = String(rawSuggestions).trim();
      }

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
        let suggestionsText = '';
        this.currentSuggestions = [];
        
        if (suggestionsMatch) {
          suggestionsText = suggestionsMatch[1];
          reply = reply.replace(/\[SUGGESTIONS\][\s\S]*?\[\/SUGGESTIONS\]/, '').trim();
          
          // Parse lines in suggestions
          const lines = suggestionsText.split('\n');
          lines.forEach(line => {
            const cleaned = line.replace(/^[\s*\-\+\d\.)\]]*/, '').trim();
            if (cleaned) {
              // Check for [UPDATE: <todo_id>] or [UPDATE: todo-xxx]
              let isUpdate = false;
              let targetTodoId: string | null = null;
              const updateMatch = cleaned.match(/\[UPDATE:\s*([^\]]+)\]/i);
              if (updateMatch) {
                isUpdate = true;
                targetTodoId = updateMatch[1].trim();
              }

              // Extract duration
              let duration = 30; // default
              const durationMatch = cleaned.match(/\((?:durée\s*estimée|durée|duration|time|estimé|est)\s*:\s*(\d+)\s*(?:min|minutes|m)?\)/i)
                || cleaned.match(/(\d+)\s*(?:min|minutes|m)\b/i);
              if (durationMatch) {
                duration = parseInt(durationMatch[1], 10);
              }
              
              // Extract priority
              let priority = "Medium";
              const priorityMatch = cleaned.match(/\b(High|Medium|Low|Haute|Moyenne|Basse)\b/i);
              if (priorityMatch) {
                const pStr = priorityMatch[1].toLowerCase();
                if (pStr === 'high' || pStr === 'haute') priority = 'High';
                else if (pStr === 'low' || pStr === 'basse') priority = 'Low';
              }

              // Extract dependencies: Depends on: <id> / Dépend de: <id> / Abhängig von: <id>
              let dependsOn: string | null = null;
              const depMatch = cleaned.match(/(?:depends\s*on|dépend\s*de|abhängig\s*von)\s*:\s*([a-zA-Z0-9_\-]+)/i);
              if (depMatch) {
                dependsOn = depMatch[1].trim();
              }

              // Extract reason if present
              let reason = '';
              const reasonMatch = cleaned.match(/(?:reason|raison|grund)\s*:\s*([^)]+)/i);
              if (reasonMatch) {
                reason = reasonMatch[1].trim();
              }
              
              // Strip metadata patterns to construct clean title
              const cleanTitle = cleaned
                .replace(/\[UPDATE:\s*[^\]]+\]/gi, '')
                .replace(/\((?:durée\s*estimée|durée|duration|time|estimé|est)\s*:\s*\d+\s*(?:min|minutes|m)?.*?\)/i, '')
                .replace(/\b\d+\s*(?:min|minutes|m)\b/gi, '')
                .replace(/\b(High|Medium|Low|Haute|Moyenne|Basse)\b/gi, '')
                .replace(/(?:depends\s*on|dépend\s*de|abhängig\s*von)\s*:\s*[a-zA-Z0-9_\-]+/gi, '')
                .replace(/(?:reason|raison|grund)\s*:\s*[^,)]+/gi, '')
                .replace(/,\s*priorité\s*:\s*/i, '')
                .replace(/,\s*priorité\s*/i, '')
                .replace(/\bPriorité\s*:\s*/gi, '')
                .replace(/\bPriority\s*:\s*/gi, '')
                .replace(/[()]/g, '')
                .replace(/^[\s,;\-:]+|[\s,;\-:]+$/g, '')
                .trim();

              // If not already marked as update, check if an existing open todo matches the title
              const manifestList = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : [];
              if (!isUpdate && cleanTitle) {
                const cleanLow = cleanTitle.toLowerCase();
                const matchedExisting = manifestList.find(todoItem => todoItem && todoItem.priority !== 'Done' && todoItem.title && todoItem.title.trim().toLowerCase() === cleanLow);
                if (matchedExisting) {
                  isUpdate = true;
                  targetTodoId = matchedExisting.id;
                  priority = 'High';
                }
              }
                
              if (cleanTitle) {
                this.currentSuggestions.push({
                  title: cleanTitle,
                  duration: duration,
                  priority: priority,
                  isUpdate: isUpdate,
                  targetTodoId: targetTodoId,
                  dependsOn: dependsOn,
                  reason: reason
                });
              }
            }
          });
        }
        
        const contentHTML = (typeof mdToPreviewHTML === 'function') ? mdToPreviewHTML(reply) : `<p>${reply.replace(/\n/g, '<br>')}</p>`;
        this.setAISummaryContent(contentHTML);
        const editArea = getMainEditorElement();
        if (editArea) {
          editArea.innerHTML = contentHTML;
        }
        if (typeof currentNote !== 'undefined' && currentNote &&
            (currentNote.id === `summary-${reviewDateStr}` || currentNote.path === `notes/daily-summary-${reviewDateStr}.html`)) {
          currentNote.mainHTML = contentHTML;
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
