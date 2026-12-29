import type { RetroPlannerEvent } from '../../types/secretary';
import { plannerDataRepository } from './plannerDataStore';

// Which events belong to a note or a task. The boards ask this for every card, so going through all
// events each time takes seconds after a few years of meetings.

interface LinkIndex {
  events: readonly unknown[];
  count: number;
  version: number;
  byNote: Map<string, unknown[]>;
  byTodo: Map<string, unknown[]>;
}

let index: LinkIndex | null = null;

function addLinks(map: Map<string, unknown[]>, event: RetroPlannerEvent, primary: unknown, linked: unknown): void {
  const ids = new Set([primary, ...(Array.isArray(linked) ? linked : [])].map((id) => String(id || '').trim()));
  for (const id of ids) {
    if (!id) continue;
    const found = map.get(id);
    if (found) found.push(event);
    else map.set(id, [event]);
  }
}

function getIndex(events: readonly unknown[]): LinkIndex {
  const version = plannerDataRepository.getVersion?.() ?? 0;
  if (index && index.events === events && index.count === events.length && index.version === version) return index;
  const byNote = new Map<string, unknown[]>();
  const byTodo = new Map<string, unknown[]>();
  for (const entry of events) {
    if (!entry) continue;
    const event = entry as RetroPlannerEvent & Record<string, unknown>;
    addLinks(byNote, event, event.noteId, event.linkedNoteIds);
    addLinks(byTodo, event, event.todoId, event.linkedTodoIds);
  }
  index = { events, count: events.length, version, byNote, byTodo };
  return index;
}

/** The events whose own or linked notes include this one, in the order of the list. */
export function eventsOfNote<T>(events: readonly T[], noteId: string): T[] {
  return (getIndex(events).byNote.get(String(noteId).trim()) || []) as T[];
}

/** The events whose own or linked tasks include this one, in the order of the list. */
export function eventsOfTodo<T>(events: readonly T[], todoId: string): T[] {
  return (getIndex(events).byTodo.get(String(todoId).trim()) || []) as T[];
}
