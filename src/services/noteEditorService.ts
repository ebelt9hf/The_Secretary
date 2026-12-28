/**
 * Pure domain service for Note Editor metadata preview, dirty-checking, and save
 * normalization (Step 3.6f). Zero DOM or UI dependencies.
 */

export interface NoteEditorSnapshot {
  title: string;
  date: string;
  groupTags: string[];
  majorTags: string[];
  topicTags: string[];
  extraTags: string[];
  mainHtml: string;
  summaryHtml: string;
}

export function normalizeNoteTitleForSave(
  title: string | null | undefined,
  fallback = 'Untitled Note',
): string {
  const clean = String(title || '').trim();
  return clean || fallback;
}

export function buildMetaTitlePreview(options: {
  title?: string;
  date?: string;
  workstream?: string;
  groupTags?: string[];
  untitledLabel?: string;
}): string {
  const title = normalizeNoteTitleForSave(options.title, options.untitledLabel || 'Untitled Note');
  const parts = [title];
  if (options.date) parts.push(options.date);
  const ws = options.workstream || options.groupTags?.[0] || '';
  if (ws) parts.push(ws);
  return parts.join(' · ');
}

function sameStringArray(a: readonly string[] = [], b: readonly string[] = []): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function hasNoteSnapshotChanged(
  baseline: NoteEditorSnapshot,
  current: NoteEditorSnapshot,
): boolean {
  return (
    baseline.title.trim() !== current.title.trim() ||
    baseline.date.trim() !== current.date.trim() ||
    !sameStringArray(baseline.groupTags, current.groupTags) ||
    !sameStringArray(baseline.majorTags, current.majorTags) ||
    !sameStringArray(baseline.topicTags, current.topicTags) ||
    !sameStringArray(baseline.extraTags, current.extraTags) ||
    baseline.mainHtml !== current.mainHtml ||
    baseline.summaryHtml !== current.summaryHtml
  );
}
