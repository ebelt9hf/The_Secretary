import { describe, it, expect } from 'vitest';
import {
  filterDecisionsByQueryAndStatus,
  getColleagueDirects,
  getColleagueManagerChain,
  getColleaguePeers,
  getNoteWorkstreamNames,
  looksLikeSyntheticColleagueToken,
  normalizeColleagueLabel,
  pickPreferredColleagueLabel,
  toColleagueSlug,
  type ColleagueDomainRecord,
} from '../../src/services/collabService';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `collabService` normalizes colleague labels, prefers human-readable labels over synthetic
 *      tokens, traverses org hierarchies safely (including cycles), extracts workstream names,
 *      and filters decisions by query/status/workstream.
 * 2. Regression Target:
 *    - Fails if synthetic tokens beat real names, manager cycles cause infinite loops, or decision
 *      filtering drops matching entries.
 * 3. Coverage Overlap & Redundancy:
 *    - Directly tests the pure TypeScript `collabService` module.
 * 4. Production Code Footprint:
 *    - Zero DOM dependencies or test-only flags.
 */
describe('collabService (Step 3.6c)', () => {
  it('normalizes colleague labels and prefers human names over synthetic IDs', () => {
    expect(normalizeColleagueLabel('  Alice   Smith  ')).toBe('Alice Smith');
    expect(toColleagueSlug('Alice Smith')).toBe('alice-smith');
    expect(looksLikeSyntheticColleagueToken('col-alice-12ab')).toBe(true);
    expect(looksLikeSyntheticColleagueToken('Alice Smith')).toBe(false);
    expect(pickPreferredColleagueLabel('col-alice-12ab', 'Alice Smith')).toBe('Alice Smith');
  });

  it('traverses manager chains, directs, and peers safely even with cycles', () => {
    const byId = new Map<string, ColleagueDomainRecord>([
      ['ceo', { id: 'ceo', label: 'CEO', managerId: null }],
      ['vp', { id: 'vp', label: 'VP', managerId: 'ceo' }],
      ['alice', { id: 'alice', label: 'Alice', managerId: 'vp' }],
      ['bob', { id: 'bob', label: 'Bob', managerId: 'vp' }],
    ]);

    expect(getColleagueManagerChain(byId, 'alice').map((c) => c.id)).toEqual(['vp', 'ceo']);
    expect(getColleagueDirects(byId, 'vp').map((c) => c.id)).toEqual(['alice', 'bob']);
    expect(getColleaguePeers(byId, 'alice').map((c) => c.id)).toEqual(['bob']);

    // Cycle safety
    byId.get('ceo')!.managerId = 'alice';
    expect(getColleagueManagerChain(byId, 'alice').map((c) => c.id)).toEqual(['vp', 'ceo']);
  });

  it('extracts deduplicated workstreams and filters decisions cleanly', () => {
    expect(
      getNoteWorkstreamNames({ workstream: 'Platform, Growth', workstreams: ['platform', 'AI'] }),
    ).toEqual(['platform', 'AI', 'Growth']);

    const decisions = [
      { text: 'Use TypeScript', status: 'active', major_topic_tags: ['Platform'] },
      { text: 'Legacy API', status: 'superseded', major_topic_tags: ['Platform'] },
    ];
    expect(
      filterDecisionsByQueryAndStatus(decisions, {
        query: 'type',
        status: 'active',
        workstream: 'platform',
      }),
    ).toHaveLength(1);
  });
});
