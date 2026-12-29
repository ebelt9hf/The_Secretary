import { describe, expect, it } from 'vitest';
import { filterByPeriod, fitView, layoutTimeline, timeTicks } from '../../src/modules/graphCanvas';
import type { GraphNode } from '../../src/modules/knowledgeGraph';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();
const note = (id: string, time: number | null, workstream = ''): GraphNode => ({
  id, title: id, group: '', workstream, time, degree: 0, x: 0, y: 0, vx: 0, vy: 0, radius: 6,
});

describe('knowledge graph over time (src/modules/graphCanvas.ts)', () => {
  it('places notes from left to right by date, each in the lane of its workstream', () => {
    const nodes = [note('new', day(2026, 12, 1), 'A'), note('old', day(2026, 1, 1), 'B'), note('mid', day(2026, 6, 1), 'A')];
    const timeline = layoutTimeline(nodes, ['A', 'B', 'Unused'], 900, 500);
    const at = (id: string) => timeline.nodes.find((n) => n.id === id)!;

    expect(at('old').x).toBe(0);
    expect(at('mid').x).toBeGreaterThan(at('old').x);
    expect(at('new').x).toBe(timeline.width);
    expect(timeline.lanes.map((l) => l.workstream)).toEqual(['A', 'B']);
    for (const n of timeline.nodes) {
      const lane = timeline.lanes.find((l) => l.workstream === n.workstream)!;
      expect(n.y).toBeGreaterThan(lane.top);
      expect(n.y).toBeLessThan(lane.bottom);
    }
    expect(nodes[0].x).toBe(0); // the network keeps its own places
  });

  it('stacks notes of the same day, and puts notes without a date before the timeline', () => {
    const timeline = layoutTimeline([note('a', day(2026, 1, 1)), note('b', day(2026, 1, 1)), note('c', null)], [], 900, 500);
    const [a, b, c] = ['a', 'b', 'c'].map((id) => timeline.nodes.find((n) => n.id === id)!);
    expect(a.x).toBe(b.x);
    expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(12);
    expect(c.x).toBeLessThan(0);
  });

  it('shows all of a big timeline and a big network in the window', () => {
    const nodes = Array.from({ length: 900 }, (_, i) => ({ ...note(`${i}`, day(2026, 1, 1 + (i % 300)), `W${i % 5}`), x: i * 3, y: i }));
    const timeline = layoutTimeline(nodes, ['W0', 'W1', 'W2', 'W3', 'W4'], 900, 500);
    for (const scene of [{ nodes: timeline.nodes, timeline }, { nodes, timeline: null }]) {
      const { zoom, panX, panY } = fitView({ ...scene, viewWidth: 900, viewHeight: 500 });
      for (const n of scene.nodes) {
        expect(n.x * zoom + panX).toBeGreaterThanOrEqual(0);
        expect(n.x * zoom + panX).toBeLessThanOrEqual(900);
        expect(n.y * zoom + panY).toBeGreaterThanOrEqual(0);
        expect(n.y * zoom + panY).toBeLessThanOrEqual(500);
      }
    }
  });

  it('labels the axis in days, months or years, depending on the space', () => {
    expect(timeTicks(day(2026, 1, 1), day(2026, 1, 8), 900, 'en').map((t) => t.label).slice(0, 2)).toEqual(['Jan 1, 2026', 'Jan 2']);
    expect(timeTicks(day(2025, 11, 15), day(2026, 3, 15), 400, 'en').map((t) => t.label)).toEqual(['Dec 2025', 'Jan 2026', 'Feb', 'Mar']);
    const long = timeTicks(day(1990, 1, 1), day(2026, 1, 1), 500, 'en');
    expect(long.length).toBeLessThan(10);
    expect(timeTicks(day(2026, 1, 1), day(2026, 1, 1), 500)).toEqual([]);
  });

  it('keeps only recent notes and the links between them', () => {
    const now = day(2026, 12, 29);
    const graph = {
      nodes: [note('a', day(2026, 12, 20)), note('b', day(2026, 12, 1)), note('old', day(2026, 1, 1)), note('none', null)],
      links: [{ source: 'a', target: 'b' }, { source: 'a', target: 'old' }],
    };
    expect(filterByPeriod(graph, null, now)).toBe(graph);
    const recent = filterByPeriod(graph, 30, now);
    expect(recent.nodes.map((n) => n.id)).toEqual(['a', 'b']);
    expect(recent.links).toEqual([{ source: 'a', target: 'b' }]);
  });
});
