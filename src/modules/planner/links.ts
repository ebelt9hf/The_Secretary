// The notes and tasks that belong to an event.
import { eventsOfNote } from '../../store/domain/plannerLinkIndex';
import { changePlannerEvent } from '../../store/domain/plannerDataStore';
import { withNoteWindow } from '../../services/noteWindowReservation';
import { renderPlanner } from './render';
import { plWin } from './shared';
import type { PlannerEventItem, PlannerNoteItem, PlannerTodoItem } from './types';
import { changeNote } from '../../store/domain/notesStore';

declare const plannerEvents: PlannerEventItem[];
declare const manifest: PlannerNoteItem[];
declare function t(key: string, params?: Record<string, unknown>): string;
declare function formatLocalDateValue(date: Date): string;
declare function parseLocalDateValue(dateStr: string): Date | null;
declare function getNoteById(id: string): PlannerNoteItem | null | undefined;
declare function saveManifest(opts?: Record<string, unknown>): Promise<void>;
declare function openNoteOverlay(path: string, ...args: unknown[]): Promise<void> | void;
declare function getTodoById(id: string): PlannerTodoItem | null | undefined;
declare function knownTagsForType(type: string): string[];
declare function savePlanner(): Promise<void>;
declare function syncTagsBetweenBlocAndNote(evt: PlannerEventItem, note: PlannerNoteItem): Promise<void>;

export async function openPlannerLinkedNote(noteId: string) {
  const note = manifest.find(n => n.id === noteId);
  if (note && typeof openNoteOverlay === 'function') {
    const linkedEvent = (Array.isArray(plannerEvents) ? plannerEvents : []).find(e => e && (String(e.noteId || '').trim() === String(noteId).trim() || (Array.isArray(e.linkedNoteIds) && e.linkedNoteIds.includes(noteId))));
    await withNoteWindow(async () => {
      if (linkedEvent && typeof syncTagsBetweenBlocAndNote === 'function') {
        await syncTagsBetweenBlocAndNote(linkedEvent, note);
      }
      openNoteOverlay(note.path, null, null, false, null, { collapseMetadata: true, fromBloc: true, sourceEvent: linkedEvent || null });
    });
  }
}
plWin().openPlannerLinkedNote = openPlannerLinkedNote;

export function plannerEventSupportsNoteAction(event: PlannerEventItem | null | undefined): boolean {
  return !!event && event.type !== 'custom' && event.type !== 'ooo';
}

export function getPlannerEventEffectiveNoteId(event: PlannerEventItem | null | undefined): string | null {
  if (!event) return null;
  if (event.noteId) return event.noteId;
  if (Array.isArray(event.linkedNoteIds) && event.linkedNoteIds.length > 0) return event.linkedNoteIds[0];
  if (event.notePath) return event.notePath;
  if (event.type === 'prep' && event.prepForEventId) {
    const mainEv = (typeof plannerEvents !== 'undefined' ? plannerEvents : []).find(e => e.id === event.prepForEventId);
    if (mainEv) {
      if (mainEv.noteId) return mainEv.noteId;
      if (Array.isArray(mainEv.linkedNoteIds) && mainEv.linkedNoteIds.length > 0) return mainEv.linkedNoteIds[0];
      if (mainEv.notePath) return mainEv.notePath;
    }
  }
  if (event.type === 'todo' && event.todoId && typeof getTodoById === 'function') {
    const todo = getTodoById(event.todoId);
    if (todo) {
      if (todo.noteId) return todo.noteId;
      if (Array.isArray(todo.linkedNoteIds) && todo.linkedNoteIds.length > 0) return todo.linkedNoteIds[0];
    }
  }
  return null;
}

export function getPlannerEventNoteActionLabel(event: PlannerEventItem | null | undefined): string {
  if (!event) return t('planner.openNote');
  const effectiveNoteId = getPlannerEventEffectiveNoteId(event);
  if (effectiveNoteId && (typeof getNoteById !== 'function' || getNoteById(effectiveNoteId))) {
    return t('planner.openNote');
  }
  return t('planner.generateNewNote') || 'Generate new note';
}

// Find notes sharing the same tags prioritised by hierarchical overlap, then sorted by date (excluding active note)
export function getRelatedNotesForTags(tags: string[], excludeNoteId: string | null | undefined, limit = 6): PlannerNoteItem[] {
  if (!tags || !tags.length) return [];

  // Find source note if possible to extract exact tag fields
  const sourceNote = manifest.find(n => n.id === excludeNoteId || n.path === excludeNoteId);

  let sourceGroups: string[] = [];
  let sourceMajors: string[] = [];
  let sourceTopics: string[] = [];

  if (sourceNote) {
    sourceGroups = (sourceNote.group_tags || []).map((t: string) => String(t).toLowerCase());
    sourceMajors = (sourceNote.major_topic_tags || []).map((t: string) => String(t).toLowerCase());
    sourceTopics = (sourceNote.topic_tags || []).map((t: string) => String(t).toLowerCase());
  } else {
    // Fallback classification
    const knownGroups = new Set(knownTagsForType('group').map((t: string) => String(t).toLowerCase()));
    const knownMajors = new Set(knownTagsForType('major').map((t: string) => String(t).toLowerCase()));
    const knownTopics = new Set(knownTagsForType('topic').map((t: string) => String(t).toLowerCase()));

    tags.forEach((t: string) => {
      const lower = String(t).toLowerCase();
      if (knownGroups.has(lower)) sourceGroups.push(lower);
      if (knownMajors.has(lower)) sourceMajors.push(lower);
      if (knownTopics.has(lower)) sourceTopics.push(lower);
    });
  }

  function noteHasTag(noteList: readonly string[] | undefined, sourceList: string[]): boolean {
    const tagContainsFn = plWin().tagArrayContains;
    if (typeof tagContainsFn === 'function') {
      return (sourceList || []).some((srcTag: string) => tagContainsFn(noteList, srcTag));
    }
    return (noteList || []).some((t: string) => (sourceList || []).includes(String(t).toLowerCase()));
  }

  const scoredNotes: Array<{ note: PlannerNoteItem; score: number }> = [];
  for (const n of manifest) {
    if (excludeNoteId && (n.id === excludeNoteId || n.path === excludeNoteId)) continue;

    const hasSameGroup = noteHasTag(n.group_tags, sourceGroups);
    const hasSameMajor = noteHasTag(n.major_topic_tags, sourceMajors);
    const hasSameTopic = noteHasTag(n.topic_tags, sourceTopics);

    let score = 0;
    if (hasSameGroup && hasSameMajor && hasSameTopic) {
      score = 4;
    } else if (hasSameTopic) {
      score = 3;
    } else if (hasSameMajor) {
      score = 2;
    } else if (hasSameGroup) {
      score = 1;
    }

    if (score > 0) {
      scoredNotes.push({ note: n, score });
    }
  }

  // Sort by score descending, then by date descending (newest first)
  scoredNotes.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const dateA = a.note.date || '';
    const dateB = b.note.date || '';
    if (dateB !== dateA) {
      return dateB > dateA ? 1 : -1;
    }
    return 0;
  });

  return scoredNotes.map(x => x.note).slice(0, limit);
}

export function normalizePlannerLinkedNoteIds(noteIds: unknown, primaryNoteId = ''): string[] {
  const primary = String(primaryNoteId || '').trim();
  const cleaned = Array.from(new Set((Array.isArray(noteIds) ? noteIds : [])
    .map(v => String(v || '').trim())
    .filter(Boolean)));
  if (primary && !cleaned.includes(primary)) cleaned.unshift(primary);
  return cleaned;
}

export function getPlannerEventLinkedNoteIds(event: PlannerEventItem | null | undefined, options: { includePrimary?: boolean } = {}): string[] {
  const includePrimary = options.includePrimary !== false;
  if (!event) return [];
  const primary = String(event.noteId || '').trim();
  const linked = Array.isArray(event.linkedNoteIds) ? event.linkedNoteIds : [];
  if (includePrimary) return normalizePlannerLinkedNoteIds([primary, ...linked], primary);
  return normalizePlannerLinkedNoteIds(linked).filter(id => id !== primary);
}

export function normalizePlannerLinkedTodoIds(todoIds: unknown, primaryTodoId = ''): string[] {
  const primary = String(primaryTodoId || '').trim();
  const cleaned = Array.from(new Set((Array.isArray(todoIds) ? todoIds : [])
    .map(v => String(v || '').trim())
    .filter(Boolean)));
  if (primary && !cleaned.includes(primary)) cleaned.unshift(primary);
  return cleaned;
}

export function getPlannerEventLinkedTodoIds(event: PlannerEventItem | null | undefined, options: { includePrimary?: boolean } = {}): string[] {
  const includePrimary = options.includePrimary !== false;
  if (!event) return [];
  const primary = String(event.todoId || '').trim();
  const linked = Array.isArray(event.linkedTodoIds) ? event.linkedTodoIds : [];
  if (includePrimary) return normalizePlannerLinkedTodoIds([primary, ...linked], primary);
  return normalizePlannerLinkedTodoIds(linked).filter(id => id !== primary);
}

export async function setPlannerEventAssociatedNote(eventId: string, noteId: string, shouldLink = true): Promise<boolean> {
  const targetEventId = String(eventId || '').trim();
  const targetNoteId = String(noteId || '').trim();
  if (!targetEventId || !targetNoteId) return false;

  const event = (plannerEvents || []).find(e => String(e?.id || '').trim() === targetEventId);
  if (!event) return false;

  const type = String(event.type || '').toLowerCase();
  if (type === 'ooo' || type === 'custom') return false;

  const primary = String(event.noteId || '').trim();
  if (shouldLink && primary && primary === targetNoteId) return false;

  const before = normalizePlannerLinkedNoteIds(event.linkedNoteIds || []);
  const next = shouldLink
    ? normalizePlannerLinkedNoteIds([...before, targetNoteId], primary).filter(id => id !== primary)
    : normalizePlannerLinkedNoteIds(before.filter(id => id !== targetNoteId), primary).filter(id => id !== primary);

  if (JSON.stringify(before) === JSON.stringify(next)) return false;
  changePlannerEvent(event, { linkedNoteIds: next });

  if (type === 'call' || type === 'sync') {
    (plannerEvents || []).forEach(pe => {
      if (pe.type === 'prep' && pe.prepForEventId === event.id) {
        changePlannerEvent(pe, { linkedNoteIds: normalizePlannerLinkedNoteIds(next, pe.noteId || '').filter(id => id !== String(pe.noteId || '').trim()) });
      }
    });
  }

  await savePlanner();
  if (typeof renderPlanner === 'function') renderPlanner();
  return true;
}

export async function syncPlannerAssociationsFromNote(noteId: string, { addedNoteId = '', addedTodoId = '' }: { addedNoteId?: string; addedTodoId?: string } = {}): Promise<boolean> {
  const sourceNoteId = String(noteId || '').trim();
  const nextNoteId = String(addedNoteId || '').trim();
  const nextTodoId = String(addedTodoId || '').trim();
  if (!sourceNoteId) return false;

  let changed = false;
  plannerEvents.forEach(event => {
    if (!event || String(event.noteId || '').trim() !== sourceNoteId) return;
    const type = String(event.type || '').toLowerCase();

    if (nextNoteId && nextNoteId !== sourceNoteId && type !== 'ooo' && type !== 'custom') {
      const nextLinkedNotes = normalizePlannerLinkedNoteIds([...(Array.isArray(event.linkedNoteIds) ? event.linkedNoteIds : []), nextNoteId], sourceNoteId);
      if (JSON.stringify(nextLinkedNotes) !== JSON.stringify(event.linkedNoteIds || [])) {
        changePlannerEvent(event, { linkedNoteIds: nextLinkedNotes });
        changed = true;
      }
    }

    if (!nextTodoId) return;
    if (type === 'todo') {
      if (!event.todoId) {
        changePlannerEvent(event, { todoId: nextTodoId });
        changed = true;
      }
      return;
    }
    if (type === 'call' || type === 'sync' || type === 'prep') {
      const nextLinkedTodos = normalizePlannerLinkedTodoIds([...(Array.isArray(event.linkedTodoIds) ? event.linkedTodoIds : []), nextTodoId]);
      if (JSON.stringify(nextLinkedTodos) !== JSON.stringify(event.linkedTodoIds || [])) {
        changePlannerEvent(event, { linkedTodoIds: nextLinkedTodos });
        changed = true;
      }
    }
  });

  if (!changed) return false;
  await savePlanner();
  if (typeof renderPlanner === 'function') renderPlanner();
  return true;
}

export function getIntrinsicAssociatedNotesForPlannerEvent(event: PlannerEventItem | null | undefined, limit = 6): PlannerNoteItem[] {
  if (!event || !Array.isArray(plannerEvents)) return [];

  const sourceNoteId = event.noteId || '';
  const sourceDate = event.date || '';
  type IntrinsicPseudoOrEvent = { id?: string; noteId?: string; date?: string; startTime?: string };
  const byNoteId = new Map<string, IntrinsicPseudoOrEvent>();

  const explicitLinked = getPlannerEventLinkedNoteIds(event, { includePrimary: false });
  explicitLinked.forEach(id => {
    if (id === sourceNoteId) return;
    const pseudoEvent: IntrinsicPseudoOrEvent = {
      id: `linked-${id}`,
      noteId: id,
      date: sourceDate,
      startTime: event.startTime || ''
    };
    byNoteId.set(id, pseudoEvent);
  });

  if (!event.recurrenceId) {
    return Array.from(byNoteId.values())
      .map(e => (e.noteId ? getNoteById(e.noteId) : null))
      .filter((n): n is PlannerNoteItem => Boolean(n))
      .slice(0, Math.max(0, limit));
  }

  plannerEvents
    .filter(e => e && e.recurrenceId === event.recurrenceId && e.type !== 'prep' && e.noteId && e.noteId !== sourceNoteId)
    .forEach(e => {
      const noteIdKey = e.noteId!;
      const existing = byNoteId.get(noteIdKey);
      if (!existing) {
        byNoteId.set(noteIdKey, e);
        return;
      }
      const existingDelta = Math.abs(new Date(existing.date || 0).getTime() - new Date(sourceDate || 0).getTime());
      const nextDelta = Math.abs(new Date(e.date || 0).getTime() - new Date(sourceDate || 0).getTime());
      if (nextDelta < existingDelta || (nextDelta === existingDelta && (e.startTime || '') < (existing.startTime || ''))) {
        byNoteId.set(noteIdKey, e);
      }

      const linkedIds = getPlannerEventLinkedNoteIds(e, { includePrimary: false });
      linkedIds.forEach(id => {
        if (!id || id === sourceNoteId) return;
        if (!byNoteId.has(id)) {
          byNoteId.set(id, {
            id: `linked-${id}`,
            noteId: id,
            date: e.date || sourceDate,
            startTime: e.startTime || ''
          });
        }
      });
    });

  const noteEntries = Array.from(byNoteId.values())
    .map(e => ({ event: e, note: e.noteId ? getNoteById(e.noteId) : null }))
    .filter((entry): entry is { event: IntrinsicPseudoOrEvent; note: PlannerNoteItem } => !!entry.note)
    .sort((a, b) => {
      const aDate = a.event?.date || '';
      const bDate = b.event?.date || '';
      const dateCmp = bDate.localeCompare(aDate);
      if (dateCmp !== 0) return dateCmp;
      return (a.event?.startTime || '').localeCompare(b.event?.startTime || '');
    })
    .slice(0, Math.max(0, limit));

  return noteEntries.map(entry => entry.note);
}

// Synchronize event tags to linked note in manifest
export function syncPlannerEventTagsToLinkedNote(event: PlannerEventItem | null | undefined): void {
  const mf = (typeof window !== 'undefined' && Array.isArray(plWin().manifest))
    ? plWin().manifest
    : ((typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : null);
  if (!event || !event.noteId || !mf) return;
  const linkedNote = mf.find(n => n && (n.id === event.noteId || n.path === event.noteId));
  if (linkedNote) {
    changeNote(linkedNote, {
      group_tags: Array.isArray(event.group_tags) ? [...event.group_tags] : [],
      major_topic_tags: Array.isArray(event.major_topic_tags) ? [...event.major_topic_tags] : [],
      topic_tags: Array.isArray(event.topic_tags) ? [...event.topic_tags] : [],
    });
    const saveFn = (typeof saveManifest === 'function')
      ? saveManifest
      : ((typeof window !== 'undefined' && typeof plWin().saveManifest === 'function') ? plWin().saveManifest : null);
    if (saveFn) {
      try {
        saveFn({ force: true });
      } catch (err) {
        console.warn('Error saving manifest after tag sync:', err);
      }
    }
  }
}
plWin().syncPlannerEventTagsToLinkedNote = syncPlannerEventTagsToLinkedNote;

// Find all planner events linked to a note by noteId
export function getPlannerEventsForNote(noteId: string): PlannerEventItem[] {
  if (!noteId || !plannerEvents) return [];
  const events = eventsOfNote(plannerEvents, noteId);
  if (events.length === 0) return [];

  const note = getNoteById(noteId);
  const noteDate = note?.date || '';
  const byRecurrence = new Map<string, PlannerEventItem[]>();
  const selected: PlannerEventItem[] = [];

  const toDateObj = (dateStr?: string): Date | null => {
    const d = parseLocalDateValue(dateStr || '');
    return !d || Number.isNaN(d.getTime()) ? null : d;
  };

  const getWeekStartKey = (dateStr?: string): string => {
    const d = toDateObj(dateStr);
    if (!d) return '';
    const day = d.getDay();
    const diff = day === 0 ? -6 : (1 - day);
    d.setDate(d.getDate() + diff);
    return formatLocalDateValue(d);
  };

  const pickPrimaryRecurringEvent = (groupEvents: PlannerEventItem[]): PlannerEventItem | null => {
    const mains = (groupEvents || [])
      .filter(e => e && e.type !== 'prep')
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.startTime || '').localeCompare(b.startTime || ''));
    if (mains.length === 0) {
      return (groupEvents || [])[0] || null;
    }

    if (!noteDate) return mains[0];

    const sameDay = mains.find(e => e.date === noteDate);
    if (sameDay) return sameDay;

    const noteWeekKey = getWeekStartKey(noteDate);
    if (noteWeekKey) {
      const sameWeek = mains.find(e => getWeekStartKey(e.date) === noteWeekKey);
      if (sameWeek) return sameWeek;
    }

    const noteDateObj = toDateObj(noteDate);
    if (!noteDateObj) return mains[0];

    const nearest = mains.slice().sort((a, b) => {
      const aObj = toDateObj(a.date);
      const bObj = toDateObj(b.date);
      const aDiff = aObj ? Math.abs(aObj.getTime() - noteDateObj.getTime()) : Number.POSITIVE_INFINITY;
      const bDiff = bObj ? Math.abs(bObj.getTime() - noteDateObj.getTime()) : Number.POSITIVE_INFINITY;
      if (aDiff !== bDiff) return aDiff - bDiff;
      return (a.startTime || '').localeCompare(b.startTime || '');
    })[0];

    return nearest || mains[0];
  };

  events.forEach(ev => {
    if (!ev) return;
    if (!ev.recurrenceId) {
      selected.push(ev);
      return;
    }
    if (!byRecurrence.has(ev.recurrenceId)) byRecurrence.set(ev.recurrenceId, []);
    byRecurrence.get(ev.recurrenceId)!.push(ev);
  });

  byRecurrence.forEach(group => {
    const primary = pickPrimaryRecurringEvent(group);
    if (!primary) return;
    selected.push(primary);

    const prepEvents = group.filter(e => e && e.type === 'prep' && e.prepForEventId === primary.id);
    selected.push(...prepEvents);
  });

  const deduped: PlannerEventItem[] = [];
  const seen = new Set<string>();
  selected.forEach(ev => {
    if (!ev || seen.has(ev.id)) return;
    seen.add(ev.id);
    deduped.push(ev);
  });

  // Filter out prep events whose parent event is also linked to the same note
  const eventIds = new Set(deduped.map(e => e.id));
  return deduped.filter(e => {
    if (e.type === 'prep' && e.prepForEventId && eventIds.has(e.prepForEventId)) {
      return false;
    }
    return true;
  });
}
