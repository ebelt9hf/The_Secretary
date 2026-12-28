import { _stripHtml } from './shared';
import type {
  DailyReviewNoteItem,
  DailyReviewPlannerEvent,
  DailyReviewTodoItem,
  DailyReviewParsedNote,
  StorageAPIShape,
  WorkstreamMemoryEngineShape,
} from './types';

declare const manifest: DailyReviewNoteItem[];
declare const plannerEvents: DailyReviewPlannerEvent[];
declare const todosManifest: DailyReviewTodoItem[];
declare const StorageAPI: StorageAPIShape;
declare const WorkstreamMemoryEngine: WorkstreamMemoryEngineShape | undefined;
declare const turndownService: { turndown: (html: string) => string } | undefined;
declare function parseNoteHTML(html: string): DailyReviewParsedNote;
declare function getNoteWorkstreams(note: DailyReviewNoteItem): string[];
declare function getKnownWorkstreamsList(manifestList: DailyReviewNoteItem[]): string[];
declare function getNoteById(id: string): DailyReviewNoteItem | null | undefined;

/** The active workstreams and what each is about, for the prompt. */
export async function describeWorkstreams(): Promise<string> {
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
  return workstreamCatalogContext;
}

/** The open todos, so that the AI suggests changes to them instead of the same ones again. */
export function describeOpenTodos(): string {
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
  return existingTodosContext;
}

/** The last three daily summaries before this day, to follow the progress of projects. */
export async function describePreviousSummaries(reviewDateStr: string): Promise<string> {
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
  return prevSummariesContext;
}

export interface DayDescription {
  timeBlocksSection: string;
  meetingsListFormatted: string;
  calendarEventsSection: string;
}

/** What is in the calendar and the notes of the day, and how much time each topic took. */
export function describeDay(todayNotes: DailyReviewNoteItem[], reviewDateStr: string, activeLang: string): DayDescription {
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
    const note = todayNotes.find(n => n.id === noteId);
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

  const meetingsListFormatted = todayNotes.map((n, idx) => {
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

  return { timeBlocksSection, meetingsListFormatted, calendarEventsSection };
}
