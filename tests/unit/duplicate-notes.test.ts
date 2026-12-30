import { describe, it, expect } from 'vitest';
import { duplicateKey, isDuplicateNote, redirectNoteLinks } from '../../src/services/duplicateNotes';

const note = (mainHTML: string, more = {}) => ({ title: 'Kick-off', mainHTML, ...more });

describe('isDuplicateNote', () => {
  it('ignores only formatting and white space', () => {
    expect(isDuplicateNote(note('<p>Budget is <b>fixed</b>.</p>\n<p>Next: May</p>'), note('<div>Budget is fixed.</div><p>Next:  May</p>'))).toBe(true);
    expect(duplicateKey(' Kick-off ', '2026-05-04')).toBe(duplicateKey('Kick-off', '2026-05-04'));
  });

  it.each([
    ['one more word', '<p>Budget is fixed now</p>', '<p>Budget is fixed</p>'],
    ['words that run together', '<p>a</p><p>b</p>', '<p>ab</p>'],
    ['another image', '<p>Plan</p><img src="_assets/a.webp">', '<p>Plan</p><img src="_assets/b.webp">'],
    ['another link', '<a href="https://a.example">Plan</a>', '<a href="https://b.example">Plan</a>'],
    ['a checkmark', '<input type="checkbox" checked>Call', '<input type="checkbox">Call'],
    ['no text at all', '<p></p>', '<p></p>'],
  ])('keeps a note with %s', (_, local, vault) => {
    expect(isDuplicateNote(note(local), note(vault))).toBe(false);
  });

  it('keeps a note with another title, or with a summary or label that the vault does not have', () => {
    const vault = note('<p>x</p>', { topic_tags: ['budget', 'plan'], workstream: 'Apollo' });
    expect(isDuplicateNote(note('<p>x</p>', { title: 'Other' }), vault)).toBe(false);
    expect(isDuplicateNote(note('<p>x</p>', { summary: 'Mine' }), vault)).toBe(false);
    expect(isDuplicateNote(note('<p>x</p>', { topic_tags: ['mine'] }), vault)).toBe(false);
    expect(isDuplicateNote(note('<p>x</p>', { group_tags: ['budget'] }), vault)).toBe(false);
    expect(isDuplicateNote(note('<p>x</p>', { topic_tags: ['plan'], workstream: 'Apollo' }), vault)).toBe(true);
  });
});

describe('redirectNoteLinks', () => {
  const replacements = new Map([['copy', { id: 'original', path: 'notes/original.html' }], ['a & b', { id: 'ab', path: 'notes/ab.html' }]]);

  it('changes ids and paths of notes, but no other text', () => {
    const data = {
      id: 'copy', title: 'copy', noteId: 'copy', notePath: 'notes/copy.html', linkedNoteIds: ['copy', 'original', 'x'],
      associatedNotes: [{ id: 'copy', title: 'copy' }], description: 'notes/copy.html and notes/copy-2.html, a copy',
    };
    expect(redirectNoteLinks(data, replacements)).toEqual({
      id: 'copy', title: 'copy', noteId: 'original', notePath: 'notes/original.html', linkedNoteIds: ['original', 'x'],
      associatedNotes: [{ id: 'original', title: 'copy' }], description: 'notes/original.html and notes/copy-2.html, a copy',
    });
    expect(data.noteId).toBe('copy');
  });

  it('changes links in the HTML of a note', () => {
    expect(redirectNoteLinks('<a data-note-id="copy" data-note-path="notes/copy.html">copy</a><a data-note-id="a &amp; b">x</a>', replacements))
      .toBe('<a data-note-id="original" data-note-path="notes/original.html">copy</a><a data-note-id="ab">x</a>');
  });
});
