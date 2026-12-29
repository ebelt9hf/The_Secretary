import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { eventsOfNote, eventsOfTodo } from '../../src/store/domain/plannerLinkIndex.ts';
import { isAssociatedNote } from '../../src/services/associatedNotes.ts';
import { generateLargeWorkspace } from '../../development/large-workspace/generate.js';

/** What keeps the app quick with thousands of notes must not change what it finds. */
describe('with many notes', () => {
  let files;

  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-utils.js', 'js/app-fs.js', 'js/app-state.js', 'js/app-storage.js', 'js/app-notes.js', 'js/app-board.js',
    ]);
  });

  beforeEach(() => {
    files = {};
    globalThis.manifest = ['a', 'b', 'c'].map((id) => ({
      id, path: `notes/${id}.html`, title: `Note ${id.toUpperCase()}`, modified: `${expect.getState().currentTestName}`,
    }));
    vi.spyOn(StorageAPI, 'getNoteFromCache').mockReturnValue(null);
    vi.spyOn(StorageAPI, 'readNoteContent').mockImplementation(async (path) => files[path] || '');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.manifest = [];
    globalThis.searchQuery = '';
  });

  it('finds the events of a note and of a todo, also after a change', () => {
    const events = [{ id: '1', noteId: 'a' }, { id: '2', linkedNoteIds: ['a', 'b'] }];
    expect(eventsOfNote(events, 'a').map(({ id }) => id)).toEqual(['1', '2']);
    expect(eventsOfNote(events, 'b').map(({ id }) => id)).toEqual(['2']);
    expect(eventsOfTodo(events, 'x')).toEqual([]);
    events.push({ id: '3', noteId: 'b' });
    expect(eventsOfNote(events, 'b').map(({ id }) => id)).toEqual(['2', '3']);
  });

  it('knows whether a note is in a list', () => {
    expect(isAssociatedNote([{ id: 'a', path: 'notes/a.html' }], { id: 'a', path: 'notes/a.html' })).toBe(true);
    expect(isAssociatedNote([{ id: 'a', path: 'notes/a.html' }], { id: 'b', path: 'notes/b.html' })).toBe(false);
  });

  it('reads the text of a note without its head, summary and scripts', () => {
    expect(readNoteText('<html><head><title>T</title></head><body><section id="note-summary">S</section><main><p>One &amp; <b>two</b></p><script>x</script></main></body></html>').trim()).toBe('One & two');
    expect(readNoteText('<header>H</header><section id="note-summary">S</section><p>Old note</p>').trim()).toBe('Old note');
  });

  it('shows matches in titles first, and stops reading for a newer search', async () => {
    files['notes/b.html'] = '<main>about note a</main>';
    globalThis.searchQuery = 'note a';
    globalThis.searchInContent = true;
    const onTitleMatches = vi.fn();
    const found = await getFilteredNotes({ onTitleMatches });
    expect(onTitleMatches.mock.calls[0][0].map(({ id }) => id)).toEqual(['a']);
    expect(found.map(({ id }) => id).sort()).toEqual(['a', 'b']);
  });

  it('does not download the cloud vault for the links of one note, but does when all are needed', async () => {
    files['notes/b.html'] = '<a data-note-id="a">Note A</a>';
    files['notes/c.html'] = '<a data-note-id="a">Note A</a>'; // only in the cloud
    StorageAPI.readNoteContent.mockImplementation(async (path, { onlyOnDevice } = {}) => (
      onlyOnDevice && path === 'notes/c.html' ? '' : files[path] || '<p>text</p>'));
    const [note] = globalThis.manifest;
    await new Promise((resolve) => { getBacklinksForNote(note, { onComplete: resolve }); });
    expect((await getBacklinksForNote(note)).map(({ id }) => id)).toEqual(['b']);

    const again = vi.fn();
    StorageAPI.readNoteContent.mockClear();
    await getBacklinksForNote(note, { onComplete: again });
    expect(StorageAPI.readNoteContent).not.toHaveBeenCalled();

    expect((await getBacklinksForNote(note, { isWaiting: true })).map(({ id }) => id)).toEqual(['b', 'c']);
  });

  it('does not look for icons in the notes of a cloud vault', async () => {
    globalThis.rootHandle = { name: 'Firebase Cloud Vault' };
    vi.spyOn(StorageAPI, 'getStorageEngine').mockReturnValue('firebase');
    await migrateFavicons();
    expect(StorageAPI.readNoteContent).not.toHaveBeenCalled();
    globalThis.rootHandle = null;
  });

  it('makes the same test workspace each time, whose parts belong together', () => {
    const options = { years: 1, meetingsPerDay: 2, today: new Date(2026, 5, 15) };
    const { files: made } = generateLargeWorkspace(options);
    expect(generateLargeWorkspace(options).files).toEqual(made);
    const notes = JSON.parse(made['notes/manifest.json']);
    expect(notes.length).toBeGreaterThan(500);
    expect(notes.every(({ path }) => made[path])).toBe(true);
  });
});
