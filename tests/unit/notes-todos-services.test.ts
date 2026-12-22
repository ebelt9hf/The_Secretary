import { describe, it, expect } from 'vitest';
import {
  htmlToPlainText,
  manifestEntryScore,
  manifestEntryToMetadata,
  mergeManifestEntries,
  normalizeManifestEntries,
  normalizeMetadataDecisions,
  normalizeMetadataDecisionText,
  normalizeMetadataEntry,
} from '../../src/services/notesService';
import {
  applyTodoPriorityChange,
  applyTodoStatusChange,
  createTodoEntry,
  isTodoInWorkstream,
  mergeTodoEntries,
  removeTodoFromWorkstream,
  renameTodoWorkstream,
  type TodoDomainEntry,
} from '../../src/services/todosService';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - `notesService` strips HTML to plain text, deduplicates/normalizes decisions, scores and
 *      merges manifest entries, and normalizes metadata entries with zero DOM dependencies.
 *    - `todosService` creates normalized todo entries from explicit DTOs, manages workstream
 *      membership/renames/removals, and applies status and priority reorderings purely.
 * 2. Regression Target:
 *    - Fails if decision normalization drops rationale/status, manifest merging loses tags,
 *      `createTodoEntry` miscomputes Eisenhower quadrants, or `applyTodoPriorityChange` loses
 *      `originalPriority` when moving to/from `Done`.
 * 3. Coverage Overlap & Redundancy:
 *    - Directly tests the extracted TypeScript `notesService` and `todosService` modules.
 * 4. Production Code Footprint:
 *    - Zero test-only production helpers or DOM mocks required.
 */
describe('notesService & todosService (Step 3.6a)', () => {
  it('strips HTML tags cleanly and normalizes decision text and duplicates', () => {
    expect(htmlToPlainText('<p>Hello <strong>World</strong></p><br/><div>Next</div>')).toBe(
      'Hello World Next',
    );
    expect(normalizeMetadataDecisionText('1. **Ship API v2** (reference: "old")')).toBe('Ship API v2');

    const decisions = normalizeMetadataDecisions([
      { text: '- **Ship API v2**', status: 'ACTIVE', rationale: 'Needed for mobile' },
      { text: 'Ship API v2', status: 'active' },
      { text: '---', status: 'active' },
    ]);
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({
      text: 'Ship API v2',
      status: 'active',
      rationale: 'Needed for mobile',
    });
  });

  it('merges and normalizes note manifest and metadata entries without losing tags', () => {
    const low = { id: 'n1', path: 'notes/a.html', title: 'Draft', group_tags: ['Ops'] };
    const high = {
      id: 'n1',
      path: 'notes/a.html',
      title: 'Final',
      major_topic_tags: ['Platform'],
      topic_tags: ['API'],
      decisions: [{ text: 'Adopt TypeScript', status: 'active' }],
      decisionsReady: true,
    };
    expect(manifestEntryScore(high)).toBeGreaterThan(manifestEntryScore(low));

    const merged = mergeManifestEntries(low, high);
    expect(merged.title).toBe('Final');
    expect(merged.group_tags).toEqual(['Ops']);
    expect(merged.major_topic_tags).toEqual(['Platform']);
    expect(merged.stats?.decisions).toBe(1);

    const normalizedList = normalizeManifestEntries([low, high]);
    expect(normalizedList).toHaveLength(1);

    const meta = manifestEntryToMetadata(normalizedList[0]);
    expect(meta?.decisionsReady).toBe(true);
    expect(normalizeMetadataEntry({ path: '' })).toBeNull();
  });

  it('creates todo entries from DTOs and manages workstream membership', () => {
    const todo = createTodoEntry({
      id: 't1',
      title: 'Review PR',
      text: 'Check edge cases',
      priority: 'Q1',
      workstream: 'Platform',
      ownerId: 'alice',
      nowDate: '2026-12-22',
    });
    expect(todo).toMatchObject({
      id: 't1',
      priority: 'High',
      eisenhowerQuadrant: 'Q1',
      isHighPriority: true,
      assignmentStatus: 'pending_communication',
      workstream: 'Platform',
      major_topic_tags: ['Platform'],
      created: '2026-12-22',
    });

    const merged = mergeTodoEntries(todo, { context: 'Repo #3' });
    expect(merged.context).toBe('Repo #3');
    expect(isTodoInWorkstream(merged, 'platform')).toBe(true);

    renameTodoWorkstream(merged, 'Platform', 'Core');
    expect(merged.workstream).toBe('Core');

    merged.noteId = 'note-9';
    removeTodoFromWorkstream(merged, 'Core');
    expect(merged.workstream).toBe('');
    expect(merged.workstreamClearedForNote).toBe('note-9');
  });

  it('applies todo status and priority transitions while preserving originalPriority', () => {
    const todos: TodoDomainEntry[] = [
      { id: 't1', priority: 'High' },
      { id: 't2', priority: 'Medium' },
      { id: 't3', priority: 'Done', originalPriority: 'Low' },
    ];
    const getEff = (t: { priority: string; originalPriority?: string }) =>
      t.originalPriority || t.priority;

    expect(applyTodoStatusChange(todos[0], 'WIP', getEff, '2026-12-22')).toBe(true);
    expect(todos[0].status).toBe('WIP');

    const movedToDone = applyTodoPriorityChange(
      todos,
      't1',
      'Done',
      undefined,
      () => true,
      getEff,
      '2026-12-22',
    );
    const doneT1 = movedToDone.find((t) => t.id === 't1')!;
    expect(doneT1.priority).toBe('Done');
    expect(doneT1.originalPriority).toBe('High');

    const reopened = applyTodoPriorityChange(
      movedToDone,
      't1',
      'Medium',
      0,
      () => true,
      getEff,
      '2026-12-22',
    );
    expect(reopened[0].id).toBe('t1');
    expect(reopened[0].priority).toBe('Medium');
    expect(reopened[0].originalPriority).toBeUndefined();
  });
});
