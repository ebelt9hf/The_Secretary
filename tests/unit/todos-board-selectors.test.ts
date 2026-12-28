import { afterEach, describe, it, expect } from 'vitest';
import {
  calculateGanttTimeBounds,
  clusterScatterItems,
  computeDependencyVectors,
  computeGanttMetricsAndGroups,
  filterActiveTodos,
  filterGanttTasks,
  getDefaultCoordsForQuadrant,
  groupTodosByPriorityLane,
  groupTodosByQuadrant,
  resolveTodoQuadrant,
  type TodoSelectorEntry,
} from '../../src/services/todosBoardSelectors';

/**
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Pure selectors in `todosBoardSelectors.ts` filter active/delegated/workstream/search todos,
 *      bucket todos into Eisenhower quadrants (`Q1`–`Q4`) and Kanban lanes (`High`/`Medium`/`Low`/
 *      `WIP`/`Done`), cluster nearby scatter dots with radial fanout positions, compute Bezier
 *      dependency vectors with critical-path highlighting, and compute Delegated Gantt bounds,
 *      KPI counts, and bar/flag percentages with zero DOM dependencies.
 * 2. Regression Target:
 *    - Fails if Done or delegated filtering breaks, workstream `Other`/`Autre` matching breaks,
 *      quadrant assignment or clustering coordinates drift, Bezier vector paths omit critical flags,
 *      or Gantt timeline bounds/overdue counts miscalculate.
 * 3. Coverage Overlap & Redundancy:
 *    - Sole pure TypeScript unit suite for `src/services/todosBoardSelectors.ts`; complements
 *      React UI rendering tests in `react-todos-board-and-overlays.test.tsx`.
 * 4. Production Code Footprint:
 *    - Zero test-only branches or DOM mocks needed; pure functions tested with static fixtures.
 */
describe('todosBoardSelectors pure domain helpers (1.1a)', () => {
  const sampleTodos: TodoSelectorEntry[] = [
    {
      id: 't1',
      title: 'Fix prod auth',
      priority: 'High',
      eisenhowerQuadrant: 'Q1',
      eisenhowerX: 20,
      eisenhowerY: 20,
      workstream: 'Security',
    },
    {
      id: 't2',
      title: 'Quarterly roadmap',
      priority: 'Medium',
      eisenhowerQuadrant: 'Q2',
      eisenhowerX: 72,
      eisenhowerY: 25,
      depends_on: ['t1'],
    },
    {
      id: 't3',
      title: 'Delegate vendor check',
      priority: 'Low',
      isDelegated: true,
      owner: 'Bob',
      delegatedDate: '2026-12-01',
      dueDate: '2026-12-10',
      workstream: 'Ops',
      updates: [{ date: '2026-12-05', type: 'awaiting_feedback', text: 'Waiting on Bob' }],
    },
    {
      id: 't4',
      title: 'Completed task',
      priority: 'Done',
      originalPriority: 'High',
    },
  ];

  it('filters active todos by delegated flag, workstream (including Other), and query, sorted by Y then X', () => {
    const ownActive = filterActiveTodos(sampleTodos, { showDelegated: false });
    expect(ownActive.map((t) => t.id)).toEqual(['t1', 't2']);

    const otherWs = filterActiveTodos(sampleTodos, {
      showDelegated: true,
      workstreamFilter: 'Other',
    });
    expect(otherWs.map((t) => t.id)).toEqual(['t2']);

    const searched = filterActiveTodos(sampleTodos, {
      showDelegated: true,
      searchQuery: 'bob',
    });
    expect(searched.map((t) => t.id)).toEqual(['t3']);
  });

  it('groups todos into Eisenhower quadrants and priority Kanban lanes accurately', () => {
    expect(resolveTodoQuadrant(sampleTodos[0])).toBe('Q1');
    const quads = groupTodosByQuadrant(sampleTodos.slice(0, 3));
    expect(quads.Q1.map((t) => t.id)).toEqual(['t1']);
    expect(quads.Q2.map((t) => t.id)).toEqual(['t2']);
    expect(quads.Q3.map((t) => t.id)).toEqual(['t3']);
    expect(quads.Q4).toEqual([]);

    const lanes = groupTodosByPriorityLane([
      ...sampleTodos,
      { id: 't5', title: 'Active WIP', priority: 'Medium', status: 'WIP' },
    ]);
    expect(lanes.High.map((t) => t.id)).toEqual(['t1']);
    expect(lanes.Medium.map((t) => t.id)).toEqual(['t2']);
    expect(lanes.Low.map((t) => t.id)).toEqual(['t3']);
    expect(lanes.WIP.map((t) => t.id)).toEqual(['t5']);
    expect(lanes.Done.map((t) => t.id)).toEqual(['t4']);
  });

  it('clusters adjacent scatter dots with deterministic radial fanout and computes critical dependency vectors', () => {
    const defA = getDefaultCoordsForQuadrant('Q1', 'alpha');
    const defB = getDefaultCoordsForQuadrant('Q1', 'alpha');
    expect(defA).toEqual(defB);

    const clusters = clusterScatterItems(
      [
        { todo: sampleTodos[0], x: 20, y: 20 },
        { todo: sampleTodos[1], x: 21, y: 21 },
        { todo: sampleTodos[2], x: 80, y: 80 },
      ],
      4.2,
    );
    expect(clusters).toHaveLength(2);
    expect(clusters[0].items).toHaveLength(2);
    expect(clusters[0].radialPositions).toHaveLength(2);
    expect(clusters[0].fanoutRadius).toBeGreaterThanOrEqual(80);
    expect(clusters[1].items).toHaveLength(1);
    expect(clusters[1].radialPositions).toHaveLength(0);

    const coordsMap = new Map([
      ['t1', { x: 20, y: 20 }],
      ['t2', { x: 72, y: 25 }],
    ]);
    const vectors = computeDependencyVectors(sampleTodos, coordsMap, new Set(['t1', 't2']));
    expect(vectors).toHaveLength(1);
    expect(vectors[0]).toMatchObject({
      fromId: 't1',
      toId: 't2',
      isCritical: true,
    });
    expect(vectors[0].pathD).toContain('M 20.00% 20.00%');
    expect(vectors[0].pathD).toContain('72.00% 25.00%');
  });

  it('computes Delegated Gantt bounds, KPI counts, workstream groups, and milestone flags', () => {
    const baseNow = new Date('2026-12-15T12:00:00Z');
    const ganttTasks = filterGanttTasks(sampleTodos, { scope: 'delegated' });
    expect(ganttTasks.map((t) => t.id)).toEqual(['t3']);

    const bounds = calculateGanttTimeBounds(ganttTasks, '4w', baseNow);
    expect(bounds.numWeeks).toBeGreaterThanOrEqual(4);
    expect(bounds.todayStr).toBe('2026-12-15');
    expect(bounds.weeks.some((w) => w.isCurrentWeek)).toBe(true);

    const { metrics, groups } = computeGanttMetricsAndGroups(ganttTasks, bounds, 'General');
    expect(metrics).toEqual({
      totalCount: 1,
      overdueCount: 1,
      inProgressCount: 0,
      awaitingFeedbackCount: 1,
    });
    expect(groups).toHaveLength(1);
    expect(groups[0].workstream).toBe('Ops');
    expect(groups[0].rows[0]).toMatchObject({
      isBounded: true,
      isOverdue: true,
      durationDays: 9,
      latestUpdateText: '2026-12-05: Waiting on Bob',
    });
    expect(groups[0].rows[0].milestoneFlags).toHaveLength(1);
  });
});

describe('Weeks of the delegated timeline', () => {
  const { process } = globalThis as unknown as { process: { env: Record<string, string | undefined> } };
  const timeZone = process.env.TZ;
  afterEach(() => {
    if (timeZone === undefined) delete process.env.TZ;
    else process.env.TZ = timeZone;
  });

  it.each(['Europe/Paris', 'America/New_York', 'UTC'])('are different weeks from Monday to Sunday in %s', (zone) => {
    process.env.TZ = zone;
    // More than a year, with clock changes in spring and autumn
    const { weeks, todayStr } = calculateGanttTimeBounds([{ id: 'a', title: 'A', priority: 'High', delegatedDate: '2025-06-04', dueDate: '2027-02-10' }], 'fit', new Date(2026, 11, 21, 0, 30));
    expect(todayStr).toBe('2026-12-21');
    expect(new Set(weeks.map((week) => week.startDateStr)).size).toBe(weeks.length);
    const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
    expect(weeks.filter((week) => weekday(week.startDateStr) !== 1 || weekday(week.endDateStr) !== 0)).toEqual([]);
    const current = weeks.filter((week) => week.isCurrentWeek);
    expect(current.map((week) => [week.startDateStr, week.key])).toEqual([['2026-12-21', 'W52']]);
    const numbers = Object.fromEntries(weeks.map((week) => [week.startDateStr, week.weekNum]));
    expect(numbers).toMatchObject({ '2025-12-22': 52, '2025-12-29': 1, '2026-10-26': 44, '2026-12-28': 53, '2027-01-04': 1 });
  });
});
