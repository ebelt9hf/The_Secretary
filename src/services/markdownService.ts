import type { TurndownServiceInstance } from '../types/secretary';

/**
 * Configures global `marked` parser options and initializes the shared `window.turndownService`
 * instance with GFM support, `<mark>` preservation, and inline/block LaTeX math rules.
 */
export function initMarkdownService(): TurndownServiceInstance | null {
  if (typeof window === 'undefined') return null;

  try {
    if (typeof window.marked?.setOptions === 'function') {
      window.marked.setOptions({
        gfm: true,
        breaks: false,
        headerIds: false,
        mangle: false,
        smartLists: true,
      });
    }
  } catch (err) {
    console.warn('Could not set marked options', err);
  }

  if (typeof window.TurndownService !== 'function') {
    return window.turndownService ?? null;
  }

  const service = new window.TurndownService({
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
  } catch (err) {
    console.warn('Could not add turndown math rules', err);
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
