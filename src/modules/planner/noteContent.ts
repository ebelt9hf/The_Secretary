// What a new note for an event starts with, including the last session of its series.
import { getPlannerEventLinkedNoteIds } from './links';
import type { PlannerEventItem, PlannerNoteItem } from './types';

declare const plannerEvents: PlannerEventItem[];
declare const manifest: PlannerNoteItem[];
declare const NOTE_TRANSLATIONS: Record<string, Record<string, string>>;
declare function t(key: string, params?: Record<string, unknown>): string;
declare function getWorkingLanguage(): string;
declare function getNoteLanguage(sampleText?: string): string;
declare function getNoteById(id: string): PlannerNoteItem | null | undefined;

export async function getPreviousSessionInfo(currentEvent: PlannerEventItem | null | undefined): Promise<{ lastEvent: PlannerEventItem; prevNote: PlannerNoteItem | null } | null> {
  if (!currentEvent || !currentEvent.recurrenceId) return null;

  // Sort all events in the same series chronologically
  const sameSeries = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).filter(e => e.recurrenceId === currentEvent.recurrenceId && e.id !== currentEvent.id);

  const getEventDateTime = (e: PlannerEventItem): string => {
    const d = e.date || '1970-01-01';
    const t = e.startTime || '00:00';
    return `${d}T${t}`;
  };

  const currentKey = getEventDateTime(currentEvent);
  const pastEvents = sameSeries.filter(e => getEventDateTime(e) < currentKey);
  if (pastEvents.length === 0) return null;

  // Sort descending (most recent first)
  pastEvents.sort((a, b) => getEventDateTime(b).localeCompare(getEventDateTime(a)));

  const lastEvent = pastEvents[0];

  // Find the most recent past event that has a note
  let prevNote: PlannerNoteItem | null = null;
  for (const pe of pastEvents) {
    const noteIds = (typeof getPlannerEventLinkedNoteIds === 'function')
      ? getPlannerEventLinkedNoteIds(pe)
      : (pe.noteId ? [pe.noteId] : []);
    for (const nid of noteIds) {
      if (nid) {
        const found = (typeof getNoteById === 'function') ? getNoteById(nid) : (typeof manifest !== 'undefined' ? manifest : []).find(n => n && n.id === nid);
        if (found) {
          prevNote = found;
          break;
        }
      }
    }
    if (prevNote) break;
  }

  return {
    lastEvent,
    prevNote
  };
}

export function extractTodosFromMarkdown(md: string): Array<{ text: string; priority: string; id?: string; status?: string; type: 'token' | 'markdown' }> {
  const todos: Array<{ text: string; priority: string; id?: string; status?: string; type: 'token' | 'markdown' }> = [];
  const lines = String(md || '').split('\n');
  for (let line of lines) {
    line = line.trim();
    if (!line) continue;
    // Check for tokenized todo first: {todo:Priority:ID:Status|Text}
    const todoTokenMatch = line.match(/\{todo:([^:]+):([^:]+)(?::([^|]+))?\|([^}]+)\}/i);
    if (todoTokenMatch) {
      const priority = todoTokenMatch[1];
      const id = todoTokenMatch[2];
      const status = todoTokenMatch[3] || '';
      const text = todoTokenMatch[4];
      todos.push({ text, priority, id, status, type: 'token' });
      continue;
    }
    // Check for standard markdown checkbox: - [ ] or - [x]
    const checkboxMatch = line.match(/^[\s*\-\+]*\[([ xX])\]\s*(.*)$/);
    if (checkboxMatch) {
      const isDone = checkboxMatch[1].toLowerCase() === 'x';
      const text = checkboxMatch[2].trim();
      todos.push({ text, priority: isDone ? 'Done' : 'Pending', type: 'markdown' });
    }
  }
  return todos;
}

export async function generateEventNoteMarkdown(event: PlannerEventItem | null | undefined, type?: string | null, options: { lang?: string; context?: string; ignoreModal?: boolean } = {}): Promise<string> {
  type = type || event?.type || '';
  const lang = options?.lang || (typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en'));
  const strings = (typeof NOTE_TRANSLATIONS !== 'undefined' && NOTE_TRANSLATIONS[lang]) ? NOTE_TRANSLATIONS[lang] : (typeof NOTE_TRANSLATIONS !== 'undefined' ? NOTE_TRANSLATIONS.en : {
    goal: "Goal",
    syncGoal: "Sync Up Goal",
    callGoal: "Call Goal",
    meetingGoal: "Meeting Goal",
    notes: "Notes",
    meetingNotes: "Meeting Notes"
  });

  const sections: string[] = [];

  const goalTitle = type === 'sync'
    ? (strings.syncGoal || strings.goal || 'Goal')
    : (type === 'call' ? (strings.callGoal || strings.goal || 'Goal') : (type === 'meeting' ? (strings.meetingGoal || strings.goal || 'Goal') : (strings.goal || 'Goal')));

  const meetingContextText = (event?.context || options?.context || event?.description || '').trim();

  if (meetingContextText) {
    sections.push(`# ${goalTitle}\n\n${meetingContextText}`);
  } else {
    sections.push(`# ${goalTitle}\n`);
  }

  sections.push(`# ${strings.notes || strings.meetingNotes || 'Notes'}\n`);

  return sections.join('\n\n');
}
