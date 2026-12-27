import { describe, it, expect, beforeAll } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

/** Notes written by agents or imported from elsewhere do not always follow Secretary's own layout. */
describe('Editing a note file that has no <main>', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal(['js/app-state.js', 'js/app-i18n.js', 'js/app-utils.js', 'js/app-storage.js', 'js/app-notes.js']);
  });

  const plain = '<!DOCTYPE html><html><head></head><body><h1>Trip</h1><p>Old text</p></body></html>';
  const edit = (html, changes) => {
    const parsed = parseNoteHTML(html);
    return applyNoteEdits(html, { ...parsed, ...changes });
  };

  it('keeps the edited body', () => {
    const saved = parseNoteHTML(edit(plain, { mainHTML: '<h1>Trip</h1><p>New text</p>' }));
    expect(saved.mainHTML).toBe('<h1>Trip</h1><p>New text</p>');
  });

  it('does not leave the old body behind', () => {
    const html = edit(plain, { mainHTML: '<p>New text</p>' });
    expect(html).not.toContain('Old text');
    expect(html.match(/<main/g)).toHaveLength(1);
  });

  it('keeps the header, summary and styles', () => {
    const html = edit(
      '<html><head><title>A</title></head><body><header><h1>A</h1></header><p>Old</p><section id="note-summary">Sum</section></body></html>',
      { mainHTML: '<p>New</p>' },
    );
    const saved = parseNoteHTML(html);
    expect(saved.summary).toBe('Sum');
    expect(saved.mainHTML).toBe('<p>New</p>');
    expect(html).toContain('<header>');
  });

  it('leaves the body alone when only other fields change', () => {
    const html = applyNoteEdits(plain, { title: 'Trip', group_tags: ['Private'] });
    expect(parseNoteHTML(html).mainHTML).toContain('Old text');
  });

  it('stores a new title when the file has no <title>', () => {
    const html = edit('<html><body><p>Text</p></body></html>', { title: 'Holiday' });
    expect(parseNoteHTML(html).title).toBe('Holiday');
  });

  it('stores a new date, also when the date is in a <meta>', () => {
    expect(parseNoteHTML(edit(plain, { date: '2026-05-04' })).date).toBe('2026-05-04');
    const withMeta = '<html><head><meta name="date" content="2026-01-01"></head><body><main><p>x</p></main></body></html>';
    expect(parseNoteHTML(edit(withMeta, { date: '2026-05-04' })).date).toBe('2026-05-04');
  });
});
