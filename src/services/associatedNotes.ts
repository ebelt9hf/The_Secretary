// Whether a note was added to a workstream by hand. A workstream can have hundreds of notes and the
// boards ask this for every note, so each list is only gone through once.

interface AssociatedNote {
  path?: string;
  id?: string;
  title?: string;
}

const keysOfLists = new WeakMap<object, { count: number; keys: Set<string> }>();

export function isAssociatedNote(
  associatedNotes: unknown,
  note: { path?: string; id?: string; title?: string } | null | undefined,
): boolean {
  if (!note || !Array.isArray(associatedNotes) || associatedNotes.length === 0) return false;
  let known = keysOfLists.get(associatedNotes);
  if (!known || known.count !== associatedNotes.length) {
    const keys = new Set<string>();
    for (const entry of associatedNotes as Array<string | AssociatedNote | null>) {
      if (!entry) continue;
      const key = typeof entry === 'string' ? entry : entry.path || entry.id;
      if (!key) continue;
      keys.add(key);
      if (typeof entry === 'object' && entry.title) keys.add(entry.title);
    }
    known = { count: associatedNotes.length, keys };
    keysOfLists.set(associatedNotes, known);
  }
  return [note.path, note.id, note.title].some((key) => Boolean(key) && known.keys.has(key!));
}
