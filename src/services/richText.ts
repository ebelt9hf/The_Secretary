export function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Sanitize user- or AI-written HTML with the app's shared policy before rendering it.
 * Shows the markup as plain text if the sanitizer is missing, rather than trusting it.
 */
export function sanitizeHtml(raw: string): string {
  if (!raw) return '';
  return typeof window.sanitizeHTML === 'function' ? window.sanitizeHTML(raw) : escapeHtml(raw);
}

/** Render Markdown to sanitized HTML, or escaped text with line breaks without a parser. */
export function markdownToHtml(markdown: string): string {
  if (typeof window.marked?.parse === 'function') {
    return sanitizeHtml(String(window.marked.parse(markdown)));
  }
  return escapeHtml(markdown).replace(/\n/g, '<br>');
}

/** Render Markdown (with optional LaTeX preprocessing) to HTML using `marked.parse` if loaded. */
export function renderMarkdownWithLatex(markdown: string): string {
  const raw = String(markdown || '');
  const w = typeof window !== 'undefined'
    ? (window as unknown as { preprocessLatexMath?: (s: string) => string })
    : undefined;
  const pre = typeof w?.preprocessLatexMath === 'function' ? w.preprocessLatexMath(raw) : raw;
  if (typeof window !== 'undefined' && typeof window.marked?.parse === 'function') {
    return String(window.marked.parse(pre));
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
