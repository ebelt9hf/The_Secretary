import { getLanguageName } from '../../services/constants';
import type { DayDescription } from './summaryContext';

declare function t(key: string, params?: Record<string, unknown>): string;

// The prompts exist in English, German and French. Other languages use the English ones.

/** The task of the AI. It gets it once, before the turns. */
export function buildSystemInstruction(activeLang: string, suggestWorkstreams: boolean, managersList: string): string {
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
  return systemInstruction;
}

/** What the AI has worked out so far. */
export interface SummaryDraft {
  scratchpad: string;
  draftSummary: string;
  draftSuggestions: string;
}

const RESEARCH_TEXTS: Record<string, {
  header: (date: string, meetings: string) => string;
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
  scratchpadVal: string;
  draftSumVal: string;
  draftSugVal: string;
  wsName: string;
  facts: string;
  topicName: string;
  why: string;
  finalSumVal: string;
  finalSugVal: string;
}> = {
  de: {
    header: (date, meetings) => `Tageszusammenfassung für den: ${date}\nHier ist die Liste der Besprechungen heute:\n${meetings || 'Keine Besprechungen heute.'}`,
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
    scratchpadVal: 'Deine Notizen',
    draftSumVal: 'Entwurf Zusammenfassung',
    draftSugVal: 'Entwurf Suggestions',
    wsName: 'Workstream-Name',
    facts: 'Extrahierte Fakten...',
    topicName: 'Name',
    why: 'Warum...',
    finalSumVal: 'Endgültige Zusammenfassung (in Markdown)',
    finalSugVal: 'Endgültige Suggestions',
  },
  en: {
    header: (date, meetings) => `Daily summary for date: ${date}\nMeetings list:\n${meetings || 'No meetings today.'}`,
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
    scratchpadVal: 'Your notes',
    draftSumVal: 'Draft summary',
    draftSugVal: 'Draft suggestions',
    wsName: 'Workstream Name',
    facts: 'Extracted facts...',
    topicName: 'Name',
    why: 'Why...',
    finalSumVal: 'Final daily summary (in Markdown)',
    finalSugVal: 'Final suggestions',
  },
  fr: {
    header: (date, meetings) => `Résumé quotidien de la journée : ${date}\nListe des réunions de la journée :\n${meetings || 'Aucune réunion aujourd\'hui.'}`,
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
    scratchpadVal: 'Vos notes',
    draftSumVal: 'Brouillon du résumé',
    draftSugVal: 'Brouillon des suggestions',
    wsName: 'Nom Workstream',
    facts: 'Faits extraits...',
    topicName: 'Nom',
    why: 'Pourquoi...',
    finalSumVal: 'Résumé final en Markdown',
    finalSugVal: 'Suggestions finales',
  },
};

export interface ResearchPromptInput extends SummaryDraft, DayDescription {
  lang: string;
  reviewDateDisplay: string;
  workstreamCatalogContext: string;
  existingTodosContext: string;
  prevSummariesContext: string;
  activeNoteDetails: Record<number, string>;
  existingSummaryText: string;
  userInstructions: string | undefined;
  isLastResearchTurn: boolean;
}

/** The prompt of a turn in which the AI may read notes, update its draft or finish. */
export function buildResearchPrompt({
  lang, reviewDateDisplay, workstreamCatalogContext, existingTodosContext, prevSummariesContext, activeNoteDetails,
  existingSummaryText, userInstructions, isLastResearchTurn, scratchpad, draftSummary, draftSuggestions,
  timeBlocksSection, meetingsListFormatted, calendarEventsSection,
}: ResearchPromptInput): string {
  const pc = RESEARCH_TEXTS[lang] || RESEARCH_TEXTS.en;
  const buildWsSchema = (sumKey: string, sugKey: string, sumVal: string, sugVal: string, wsUpdatesKey: string, sugWsKey: string) =>
    `"${sumKey}": "${sumVal}", "${sugKey}": "${sugVal}", "${wsUpdatesKey}": [{"workstream": "${pc.wsName}", "updates": "${pc.facts}", "is_untagged_source": boolean}], "${sugWsKey}": [{"topic_name": "${pc.topicName}", "scope": "Périmètre...", "reason": "${pc.why}", "tags": {"group": "...", "major": "...", "topic": "..."}}]`;

  const noteDetailsText = Object.keys(activeNoteDetails).length > 0
    ? Object.entries(activeNoteDetails).map(([idx, text]) => `Note [${idx}] Details:\n${text}`).join('\n\n')
    : pc.noNotes;

  let userContent = `${pc.header(reviewDateDisplay, meetingsListFormatted)}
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

  if (userInstructions) {
    userContent += pc.existingCtx(existingSummaryText, userInstructions);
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
  return userContent;
}

const FINAL_TEXTS: Record<string, {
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

/** The prompt of the last turn, in which the AI must finish. */
export function buildFinalPrompt(lang: string, { scratchpad, draftSummary, draftSuggestions }: SummaryDraft): string {
  const pcFinal = FINAL_TEXTS[lang] || FINAL_TEXTS.en;
  return `${pcFinal.intro}

${pcFinal.scratchpad}
${scratchpad}

${pcFinal.draftSummary}
${draftSummary || pcFinal.noDraft}

${pcFinal.draftSuggestions}
${draftSuggestions || pcFinal.noSuggestions}

${pcFinal.mandatory}

${pcFinal.only}
{"action": "finalize_summary", "properties": {"final_summary": "${pcFinal.sumVal}", "final_suggestions": "${pcFinal.sugVal}", "workstream_updates": [{"workstream": "${pcFinal.wsName}", "updates": "${pcFinal.facts}", "is_untagged_source": boolean}], "suggested_workstreams": [{"topic_name": "${pcFinal.topicName}", "scope": "Périmètre...", "reason": "${pcFinal.why}", "tags": {"group": "...", "major": "...", "topic": "..."}}]}}`;
}
