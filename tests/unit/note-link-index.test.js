import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

/** The links between notes, for the knowledge graph and the backlinks of a note. */
describe('note link index (rebuildNoteGraphIndex)', () => {
  let files;

  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-utils.js', 'js/app-fs.js', 'js/app-state.js', 'js/app-storage.js', 'js/app-notes.js',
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
    htmlLRUCache.clear();
  });

  const linksOf = async (id) => {
    const index = await rebuildNoteGraphIndex({ fetchDisk: true });
    return [...index.forwardLinks.get(`notes/${id}.html`)];
  };

  it('finds the links that the editor writes, by id when the note has moved', async () => {
    files['notes/a.html'] =
      '<p><a href="#" class="note-link wiki-link" data-note-id="b" data-note-path="notes/before.html" title="Open: x > y">Note B</a>' +
      '<a href="#" class="note-link wiki-link" data-note-id="" data-note-path="notes/c.html">Note C</a></p>';
    expect(await linksOf('a')).toEqual(['notes/b.html', 'notes/c.html']);
    expect([...noteGraphIndex.backlinks.get('notes/b.html')]).toEqual(['notes/a.html']);
  });

  it('finds [[Title]], but nothing in code', async () => {
    files['notes/a.html'] = '<p>[[note b]]</p><pre>[[Note C]]</pre><code>[[Note C]]</code>';
    expect(await linksOf('a')).toEqual(['notes/b.html']);
  });

  it('does not lose links after a search, whose text has no tags', async () => {
    files['notes/a.html'] = '<a data-note-id="b" data-note-path="notes/b.html">Note B</a>';
    htmlLRUCache.set('notes/a.html', { text: 'Note B' });
    expect(await linksOf('a')).toEqual(['notes/b.html']);
  });

  it('reads a note again only after a change', async () => {
    files['notes/a.html'] = '<a data-note-id="b">Note B</a>';
    files['notes/b.html'] = files['notes/c.html'] = '<p>text</p>';
    await linksOf('a');
    expect(StorageAPI.readNoteContent).toHaveBeenCalledTimes(3);

    files['notes/a.html'] = '<a data-note-id="c">Note C</a>';
    globalThis.manifest[0].modified = 'later';
    expect(await linksOf('a')).toEqual(['notes/c.html']);
    expect(StorageAPI.readNoteContent).toHaveBeenCalledTimes(4);
  });
});
