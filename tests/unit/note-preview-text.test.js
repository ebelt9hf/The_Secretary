import { beforeAll, describe, expect, it } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';

describe('Preview text of a note card', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/translations.js', 'js/app-i18n.js', 'js/app-state.js', 'js/app-utils.js', 'js/app-fs.js', 'js/app-idb.js',
      'js/app-storage.js', 'js/app-notes.js',
    ]);
  });

  it('keeps headings, paragraphs and list items apart', () => {
    const { text } = extractNotePreviewData('<h1>Encryption</h1><p>Every note.</p><ul><li>One</li><li>Two</li></ul>a<br>b');
    expect(text).toBe('Encryption Every note. One Two a b');
  });

  it('does not split words that are only formatted', () => {
    expect(extractNotePreviewData('<p>un<strong>break</strong>able</p>').text).toBe('unbreakable');
  });
});
