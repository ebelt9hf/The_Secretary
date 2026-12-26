import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { installNotesModule } from '../../src/modules/notes';
import { installCollabModule } from '../../src/modules/collab';

/**
 * 1. Protected Behavior: decision entries carry their note's topic tags, so a decision that belongs to a workstream
 *    only through a topic tag is listed in that workstream's register.
 * 2. Regression Target: `rebuildMetadataDecisionIndexes()` building entries without `topic_tags`.
 * 3. Coverage Overlap / Redundancy: no other test covers the metadata decision index.
 * 4. Production Code Footprint: None.
 */
describe('Decision index topic tags', () => {
  beforeEach(() => {
    installNotesModule();
    installCollabModule();
  });

  afterEach(() => {
    globalThis.metadataBuffer = [];
    window.rebuildMetadataDecisionIndexes();
  });

  it('matches a decision to a workstream through a topic tag only', () => {
    globalThis.metadataBuffer = [{
      id: 'n1',
      path: 'notes/n1.html',
      title: 'Pricing review',
      major_topic_tags: ['Sales'],
      topic_tags: ['pricing'],
      decisionsReady: true,
      decisions: [{ text: 'Raise the base price', status: 'active' }]
    }];
    window.rebuildMetadataDecisionIndexes();

    const [entry] = window.getAllMetadataDecisionEntries();
    expect(entry.topic_tags).toEqual(['pricing']);
    expect(window.doesItemMatchWorkstream(entry, 'Growth', { mappedTags: { topic_tags: ['pricing'] } })).toBe(true);
    expect(window.doesItemMatchWorkstream(entry, 'Growth', { mappedTags: { topic_tags: ['hiring'] } })).toBe(false);
  });
});
