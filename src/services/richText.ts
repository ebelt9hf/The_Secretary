import { sanitizeAiHtml, sanitizeUntrustedHtml } from './htmlSanitizer';

export function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Sanitize user- or AI-written HTML with the app's shared policy before rendering it. */
export function sanitizeHtml(raw: string): string {
  return sanitizeUntrustedHtml(raw);
}

/** Render Markdown from an AI to sanitized HTML, or escaped text with line breaks without a parser. */
export function markdownToHtml(markdown: string): string {
  if (typeof window.marked?.parse === 'function') {
    return sanitizeAiHtml(String(window.marked.parse(markdown)));
  }
  return escapeHtml(markdown).replace(/\n/g, '<br>');
}

/** Render an AI answer (Markdown with optional LaTeX) to sanitized HTML using `marked.parse` if loaded. */
export function renderMarkdownWithLatex(markdown: string): string {
  const raw = String(markdown || '');
  const w = typeof window !== 'undefined'
    ? (window as unknown as { preprocessLatexMath?: (s: string) => string })
    : undefined;
  const pre = typeof w?.preprocessLatexMath === 'function' ? w.preprocessLatexMath(raw) : raw;
  if (typeof window !== 'undefined' && typeof window.marked?.parse === 'function') {
    return sanitizeAiHtml(String(window.marked.parse(pre)));
  }
  return escapeHtml(pre).replace(/\n/g, '<br>');
}

/**
 * Sanitized HTML for a stored value that may be HTML, Markdown or one plain sentence.
 * A plain sentence stays unwrapped so it round-trips unchanged through an editable field.
 */
export function storedTextToHtml(raw: string): string {
  const text = raw.trim();
  if (/<\/?[a-z][^>]*>/i.test(text)) return sanitizeHtml(text);
  return /[\n*#-]/.test(text) ? markdownToHtml(text) : escapeHtml(text);
}
