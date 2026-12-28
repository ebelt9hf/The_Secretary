import { beforeEach, describe, expect, it, vi } from 'vitest';
import { changeNote, getNotes, setNotes, subscribeToNotes } from '../../src/store/domain/notesStore';
import { getCurrentNote, selectionRepository, setCurrentNote } from '../../src/store/selectionStore';

const g = globalThis as unknown as { manifest: unknown; currentNote: unknown };

describe('the one place that changes notes', () => {
  beforeEach(() => {
    setNotes([{ id: 'a', path: 'a.html', title: 'A' }, { id: 'b', path: 'b.html' }]);
    setCurrentNote(null);
  });

  it('replaces the list, which everyone sees, and tells the listeners', () => {
    const before = getNotes();
    const listener = vi.fn();
    const stop = subscribeToNotes(listener);
    setNotes(before.filter((note) => note.id !== 'a'));
    expect(getNotes().map((note) => note.id)).toEqual(['b']);
    expect(g.manifest).toBe(getNotes());
    expect(before).toHaveLength(2); // a list that someone is still going through does not change
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it('changes a note with values or a function, keeps the object, and tells the listeners once', () => {
    const note = getNotes()[0];
    const listener = vi.fn();
    const stop = subscribeToNotes(listener);
    changeNote(note, { title: 'New', reviewed: true });
    expect(listener).toHaveBeenCalledTimes(1);
    changeNote(note, (draft) => {
      delete draft.reviewed;
    });
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getNotes()[0]).toBe(note);
    expect(note).toEqual({ id: 'a', path: 'a.html', title: 'New' });
    stop();
  });

  it('opens and closes the note of the editor, which stays the same object while it is edited', () => {
    const listener = vi.fn();
    const stop = selectionRepository.subscribe(listener);
    const note = { id: 'a', path: 'a.html', title: 'A' };
    setCurrentNote(note);
    expect(g.currentNote).toBe(note);
    expect(listener).toHaveBeenCalledTimes(1);
    changeNote(note, { title: 'Typing' });
    expect(getCurrentNote()).toBe(note);
    expect(note.title).toBe('Typing');
    expect(listener).toHaveBeenCalledTimes(1); // the editor is not drawn again while someone types
    setCurrentNote(null);
    expect(g.currentNote).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });
});
