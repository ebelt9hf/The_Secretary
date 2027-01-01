import { marked } from 'marked';
import type { TurndownServiceInstance } from '../types/secretary';

/**
 * Configures global `marked` parser options and initializes the shared `window.turndownService`
 * instance with GFM support, `<mark>` preservation, and inline/block LaTeX math rules.
 */
export function initMarkdownService(): TurndownServiceInstance | null {
  if (typeof window === 'undefined') return null;
  // Part of the app, not a file of its own: if that did not load, notes were created with raw `#` signs
  window.marked ??= marked;

  try {
    if (typeof window.marked?.setOptions === 'function') {
      window.marked.setOptions({ gfm: true, breaks: false });
    }
  } catch (err) {
    console.warn('Could not set marked options', err);
  }

  if (typeof window.TurndownService !== 'function') {
    return window.turndownService ?? null;
  }

  const service = new window.TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
  });

  try {
    if (window.turndownPluginGfm?.gfm) {
      service.use(window.turndownPluginGfm.gfm);
    }
  } catch (err) {
    console.warn('Could not load turndown GFM plugin', err);
  }

  try {
    service.keep(['mark']);
  } catch (err) {
    console.warn('Could not keep mark tags', err);
  }

  try {
    service.addRule('mathInline', {
      filter: (node: HTMLElement) =>
        node.nodeName === 'SPAN' &&
        (node.classList.contains('note-math') || node.hasAttribute('data-latex')),
      replacement: (content: string, node: HTMLElement) => {
        const latex = node.getAttribute('data-latex') || content || '';
        return `$${latex}$`;
      },
    });
    service.addRule('mathBlock', {
      filter: (node: HTMLElement) =>
        (node.nodeName === 'DIV' || node.nodeName === 'P' || node.nodeName === 'SPAN') &&
        (node.classList.contains('note-math-block') ||
          (node.classList.contains('note-math') && node.getAttribute('data-math-mode') === 'block')),
      replacement: (content: string, node: HTMLElement) => {
        const latex = node.getAttribute('data-latex') || content || '';
        return `\n\n$$\n${latex}\n$$\n\n`;
      },
    });
    // Without these rules, the cells of a table would run into each other
    service.addRule('table', {
      filter: (node: HTMLElement) => node.nodeName === 'TABLE',
      replacement: (_content: string, node: HTMLElement) => {
        // An even number of backslashes before a | would end the cell, which happens in code
        const rows = Array.from((node as HTMLTableElement).rows).map(row => Array.from(row.cells).map(cell =>
          service.turndown(cell).trim().replace(/(\\*)\|/g, (_, slashes: string) => `${slashes}${slashes.length % 2 ? '\\\\' : '\\'}|`).replace(/\s*\n+\s*/g, '<br>')));
        const width = Math.max(0, ...rows.map(row => row.length));
        if (!width) return '';
        const line = (cells: string[]): string => `| ${Array.from({ length: width }, (_, i) => cells[i] || '').join(' | ')} |`;
        return `\n\n${[line(rows[0]), line(Array(width).fill('---')), ...rows.slice(1).map(line)].join('\n')}\n\n`;
      },
    });
    service.addRule('checkbox', {
      filter: (node: HTMLElement) => node.nodeName === 'INPUT' && node.getAttribute('type') === 'checkbox',
      replacement: (_content: string, node: HTMLElement) => ((node as HTMLInputElement).checked || node.hasAttribute('checked') ? '[x] ' : '[ ] '),
    });
    service.addRule('strikethrough', {
      filter: (node: HTMLElement) => /^(S|STRIKE|DEL)$/.test(node.nodeName),
      replacement: (content: string) => (content.trim() ? `~~${content}~~` : content),
    });
  } catch (err) {
    console.warn('Could not add turndown rules', err);
  }

  window.turndownService = service;
  return service;
}

/**
 * Returns the shared `window.turndownService` instance, initializing it lazily if needed.
 */
export function getTurndownService(): TurndownServiceInstance | null {
  if (typeof window !== 'undefined' && window.turndownService) {
    return window.turndownService;
  }
  return initMarkdownService();
}
