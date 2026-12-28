import { describe, it, expect } from 'vitest';
import {
  buildMetaTitlePreview,
  hasNoteSnapshotChanged,
  normalizeNoteTitleForSave,
} from '../../src/services/noteEditorService';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `noteEditorService` builds collapsed metadata title previews, normalizes empty titles,
 *      and detects unsaved changes across metadata tags, title/date, and HTML bodies.
 * 2. Regression Target:
 *    - Fails if date-only or tag-only edits are ignored by dirty checking, or if title previews
 *      drop date/workstream segments.
 * 3. Coverage Overlap & Redundancy:
 *    - Directly tests the pure TypeScript `noteEditorService` module (Step 3.6f).
 * 4. Production Code Footprint:
 *    - Zero DOM dependencies or test-only flags.
 */
describe('noteEditorService (Step 3.6f)', () => {
  it('builds metadata title previews and normalizes blank titles', () => {
    expect(normalizeNoteTitleForSave('  ', 'Untitled')).toBe('Untitled');
    expect(
      buildMetaTitlePreview({
        title: 'Weekly Sync',
        date: '2026-12-22',
        workstream: 'Platform',
      }),
    ).toBe('Weekly Sync · 2026-12-22 · Platform');
  });

  it('detects changes in date, tags, or body content', () => {
    const base = {
      title: 'Sync',
      date: '2026-12-22',
      groupTags: ['Calls'],
      majorTags: ['Platform'],
      topicTags: ['API'],
      extraTags: [],
      mainHtml: '<p>Hello</p>',
      summaryHtml: '<p>Summary</p>',
    };

    expect(hasNoteSnapshotChanged(base, { ...base })).toBe(false);
    expect(hasNoteSnapshotChanged(base, { ...base, date: '2026-12-23' })).toBe(true);
    expect(hasNoteSnapshotChanged(base, { ...base, topicTags: ['API', 'V2'] })).toBe(true);
    expect(hasNoteSnapshotChanged(base, { ...base, mainHtml: '<p>Updated</p>' })).toBe(true);
  });
});
