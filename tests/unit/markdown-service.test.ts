import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { loadScriptsIntoGlobal } from '../helpers/load-globals.js';
import { initMarkdownService, getTurndownService } from '../../src/services/markdownService';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `initMarkdownService()` configures `window.marked.setOptions` with safe GFM/smartLists flags
 *      (never `sanitize: false`) and creates `window.turndownService` with GFM plugin support,
 *      `<mark>` preservation, and `mathInline` / `mathBlock` conversion rules.
 *    - `getTurndownService()` returns the shared `window.turndownService` instance and lazily
 *      initializes it when missing.
 * 2. Regression Target:
 *    - Fails if `marked` options drift or headings get ids, if `<mark>` tags
 *      are stripped, if inline `$...$` or block `$$\n...\n$$` math rules fail to extract `data-latex`,
 *      or if `window.turndownService` is not assigned.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole unit suite covering `src/services/markdownService.ts` and the vendor markdown/turndown
 *      configuration migrated from `templates/vendor-scripts.html`.
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; loads authentic vendor scripts (
 *      `turndown.js`, `turndown-plugin-gfm.js`) and restores `window.turndownService` and spies
 *      in `beforeEach` / `afterEach`.
 */
describe('markdownService', () => {
  beforeAll(() => {
    loadScriptsIntoGlobal([
      'js/vendor/turndown.js',
      'js/vendor/turndown-plugin-gfm.js',
    ]);
  });

  beforeEach(() => {
    delete window.turndownService;
  });

  afterEach(() => {
    delete window.turndownService;
    vi.restoreAllMocks();
  });

  it('configures marked.setOptions with secure GFM defaults and assigns window.turndownService', () => {
    initMarkdownService();
    const setOptionsSpy = vi.fn(window.marked!.setOptions);
    window.marked = { ...window.marked!, setOptions: setOptionsSpy }; // the library's own object cannot be changed

    const service = initMarkdownService();

    expect(setOptionsSpy).toHaveBeenCalledTimes(1);
    expect(setOptionsSpy).toHaveBeenCalledWith({ gfm: true, breaks: false });
    expect(window.marked.parse('# Plan')).toBe('<h1>Plan</h1>\n');
    expect(service).not.toBeNull();
    expect(window.turndownService).toBe(service);
    expect(getTurndownService()).toBe(service);
  });

  it('brings its own Markdown library, so that a new note never shows raw # signs', () => {
    delete window.marked;
    initMarkdownService();
    expect(window.marked!.parse('## Call Goal\n\n\n## Notes\n')).toBe('<h2>Call Goal</h2>\n<h2>Notes</h2>\n');
  });

  it('keeps the cells of a table apart, whatever signs they hold', () => {
    const service = getTurndownService()!;
    for (const cell of ['a|b', 'a\\|b', 'a\\\\|b', '<code>a|b</code>', '<code>a\\|b</code>', '<code>a\\\\|b</code>', 'end\\']) {
      const markdown = service.turndown(`<table><tbody><tr><th>x</th><th>y</th></tr><tr><td>${cell}</td><td>last</td></tr></tbody></table>`);
      const holder = document.createElement('div');
      holder.innerHTML = window.marked!.parse(markdown) as string;
      const cells = Array.from(holder.querySelectorAll('td'), (td) => td.textContent);
      expect(cells, cell).toHaveLength(2);
      expect(cells[1], cell).toBe('last');
      if (!cell.includes('<code>')) expect(cells[0]).toBe(cell);
    }
  });

  it('preserves <mark> tags and converts GFM tables, mathInline, and mathBlock nodes accurately', () => {
    const service = getTurndownService()!;
    expect(service).not.toBeNull();

    expect(service.turndown('<p>Hello <mark>important</mark> world</p>')).toBe(
      'Hello <mark>important</mark> world',
    );

    expect(
      service.turndown('<p>Energy is <span class="note-math" data-latex="E=mc^2">E=mc^2</span>.</p>'),
    ).toBe('Energy is $E=mc^2$.');

    expect(
      service.turndown(
        '<div class="note-math-block" data-latex="\\int_0^1 x^2 dx">rendered</div>',
      ),
    ).toBe('$$\n\\int_0^1 x^2 dx\n$$');

    expect(
      service.turndown(
        '<span class="note-math" data-math-mode="block" data-latex="a^2 + b^2 = c^2">rendered</span>',
      ),
    ).toBe('$$\na^2 + b^2 = c^2\n$$');

    const gfmTableMd = service.turndown(
      '<table><thead><tr><th>Col A</th><th>Col B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>',
    );
    expect(gfmTableMd).toContain('| Col A | Col B |');
    expect(gfmTableMd).toContain('| 1 | 2 |');
  });
});
