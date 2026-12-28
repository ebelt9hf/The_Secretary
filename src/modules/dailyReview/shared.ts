import type { DailyReviewWindowShape } from './types';

declare function stripHtmlTags(html: unknown): string;

export function drWin(): DailyReviewWindowShape {
  return (typeof window !== 'undefined' ? window : globalThis) as unknown as DailyReviewWindowShape;
}

export function _stripHtml(html: unknown): string {
  if (typeof stripHtmlTags === 'function') return stripHtmlTags(html);
  if (!html || typeof html !== 'string') return '';
  let str = html;
  let prev: string;
  do {
    prev = str;
    str = str.replace(/<[^>]*>/g, '');
  } while (str !== prev);
  return str.replace(/[<>]/g, '');
}

/** Text without tags, and with `&amp;` as `&`: the caller escapes it again when writing HTML. */
export function _plainText(html: unknown): string {
  const decoder = document.createElement('textarea');
  decoder.innerHTML = _stripHtml(html);
  return decoder.value;
}
