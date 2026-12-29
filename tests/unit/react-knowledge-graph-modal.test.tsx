import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { KnowledgeGraphModal } from '../../src/components/KnowledgeGraphModal';
import type { KnowledgeGraphData, KnowledgeGraphNode } from '../../src/types/secretary';
import {
  closeKnowledgeGraph,
  openKnowledgeGraph,
  resetKnowledgeGraphStore,
} from '../../src/store/knowledgeGraphStore';

/**
 * Unit Tests: React Knowledge Graph Modal (KnowledgeGraphModal & knowledgeGraphStore)
 *
 * 4-Point Audit:
 * 1. Protected Behavior:
 *    - Portals into #modal-knowledge-graph, renders workstream filter pills from KnowledgeGraphViewer.buildGraphData,
 *      and filters graph data when a workstream pill is clicked.
 *    - Closes via Close button and Escape key, cancelling any scheduled requestAnimationFrame.
 *    - Ignores stale async rebuildNoteGraphIndex resolutions if the modal was closed before completion.
 * 2. Regression Target:
 *    - Fails if workstream pills disappear or fail to filter, if animation frames leak on close,
 *      or if stale disk-hydration updates mutate a closed modal.
 * 3. Coverage Overlap & Redundancy:
 *    - Tests React modal UI, lifecycle, and async cancellation (distinct from pure physics/math tests in app-knowledge-graph.test.js).
 * 4. Production Code Footprint:
 *    - Zero test-only production flags; resets store and mocks cleanly in afterEach.
 */
describe('React Knowledge Graph Modal (src/components/KnowledgeGraphModal.tsx)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetKnowledgeGraphStore();
    localStorage.removeItem('secretaryGraphLayout');

    window.t = (key: string, vars?: Record<string, string | number> | string) => {
      if (typeof vars === 'object' && vars && typeof vars.fallback === 'string') return vars.fallback;
      if (typeof vars === 'string') return vars;
      return key;
    };

    const sampleData = {
      nodes: [
        { id: 'notes/a.html', title: 'Alpha', workstream: 'Eng', degree: 1, x: 100, y: 100, vx: 0, vy: 0, radius: 7 },
        { id: 'notes/b.html', title: 'Beta', workstream: 'Design', degree: 1, x: 200, y: 200, vx: 0, vy: 0, radius: 7 },
      ],
      links: [{ source: 'notes/a.html', target: 'notes/b.html' }],
      workstreams: ['Design', 'Eng'],
    };

    window.KnowledgeGraphViewer = {
      workstreamColors: ['#6366f1', '#10b981'],
      buildGraphData: vi.fn().mockReturnValue(sampleData),
      filterGraph: vi.fn((data: KnowledgeGraphData, ws = 'all') => {
        if (ws === 'all') return { nodes: data.nodes, links: data.links };
        const nodes = data.nodes.filter((n: KnowledgeGraphNode) => n.workstream === ws);
        return { nodes, links: [] };
      }),
      stepSimulation: vi.fn(),
      getNodeColor: vi.fn().mockReturnValue('#6366f1'),
      openGraphModal: vi.fn(),
      closeGraphModal: vi.fn(),
    };

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      save: vi.fn(),
      restore: vi.fn(),
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillText: vi.fn(),
      quadraticCurveTo: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => {
    cleanup();
    resetKnowledgeGraphStore();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete window.KnowledgeGraphViewer;
    delete window.noteGraphIndex;
    delete window.rebuildNoteGraphIndex;
    delete window.t;
    document.body.innerHTML = '';
  });

  it('opens modal, renders workstream pills, and filters graph on pill click', () => {
    render(<KnowledgeGraphModal />);

    act(() => {
      openKnowledgeGraph();
    });

    const overlay = document.getElementById('modal-knowledge-graph')!;
    expect(overlay.classList.contains('active')).toBe(true);
    expect(overlay.style.display).toBe('flex');

    const pillsContainer = document.getElementById('knowledge-graph-ws-pills')!;
    expect(pillsContainer.querySelectorAll('button').length).toBe(3);

    const engBtn = screen.getByRole('button', { name: 'Eng' });
    expect(engBtn.classList.contains('btn-secondary')).toBe(true);

    fireEvent.click(engBtn);

    expect(engBtn.classList.contains('btn-primary')).toBe(true);
    expect(window.KnowledgeGraphViewer?.filterGraph).toHaveBeenCalledWith(expect.anything(), 'Eng');
  });

  it('starts with the timeline when there are many notes, and remembers the choice of the user', () => {
    delete window.t; // the fallback texts, with their numbers
    const many = Array.from({ length: 81 }, (_, i) => ({
      id: `n${i}`, title: `N${i}`, group: '', workstream: 'Eng', time: i * 86_400_000, degree: 0, x: 0, y: 0, vx: 0, vy: 0, radius: 6,
    }));
    vi.mocked(window.KnowledgeGraphViewer!.buildGraphData).mockReturnValue({ nodes: many, links: [], workstreams: ['Eng'] });
    render(<KnowledgeGraphModal />);
    act(() => openKnowledgeGraph());
    const isTimeline = () => screen.getByRole('button', { name: 'Timeline' }).getAttribute('aria-pressed') === 'true';
    expect(isTimeline()).toBe(true);
    expect(document.getElementById('knowledge-graph-footer')!.textContent).toContain('Notes: 81 · Links: 0');

    fireEvent.click(screen.getByRole('button', { name: 'Network' }));
    act(() => closeKnowledgeGraph());
    act(() => openKnowledgeGraph());
    expect(isTimeline()).toBe(false);
  });

  it('closes via Close button and Escape key while cancelling animation frames', () => {
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 42);

    render(<KnowledgeGraphModal />);

    act(() => {
      openKnowledgeGraph();
    });

    const closeBtn = screen.getByRole('button', { name: 'Close dialog' });
    fireEvent.click(closeBtn);

    const overlay = document.getElementById('modal-knowledge-graph')!;
    expect(overlay.classList.contains('active')).toBe(false);
    expect(cancelSpy).toHaveBeenCalledWith(42);

    act(() => {
      openKnowledgeGraph();
    });
    expect(overlay.classList.contains('active')).toBe(true);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(overlay.classList.contains('active')).toBe(false);
  });

  it('opens a clicked note and closes the graph, but not after dragging or on empty space', () => {
    const openNoteOverlay = vi.fn();
    vi.stubGlobal('openNoteOverlay', openNoteOverlay);
    render(<KnowledgeGraphModal />);
    act(() => {
      openKnowledgeGraph();
    });
    const overlay = document.getElementById('modal-knowledge-graph')!;
    const canvas = overlay.querySelector('canvas')!;

    fireEvent.click(canvas, { clientX: 400, clientY: 400 });
    fireEvent.mouseDown(canvas, { clientX: 90, clientY: 100 });
    fireEvent.mouseMove(canvas, { clientX: 100, clientY: 100 });
    fireEvent.mouseUp(canvas);
    fireEvent.click(canvas, { clientX: 110, clientY: 100 });
    expect(openNoteOverlay).not.toHaveBeenCalled();
    expect(overlay.classList.contains('active')).toBe(true);

    fireEvent.click(canvas, { clientX: 110, clientY: 100 });
    expect(openNoteOverlay).toHaveBeenCalledExactlyOnceWith('notes/a.html');
    expect(overlay.classList.contains('active')).toBe(false);
  });

  it('ignores stale async rebuildNoteGraphIndex resolution after modal closes', async () => {
    let resolveHydration!: () => void;
    window.noteGraphIndex = { isHydrated: false, includesDiskScan: false };
    window.rebuildNoteGraphIndex = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveHydration = resolve;
        }),
    );

    render(<KnowledgeGraphModal />);

    act(() => {
      openKnowledgeGraph();
    });

    expect(window.rebuildNoteGraphIndex).toHaveBeenCalledWith({ fetchDisk: true });
    const callsBeforeClose = vi.mocked(window.KnowledgeGraphViewer!.buildGraphData).mock.calls.length;

    fireEvent.keyDown(window, { key: 'Escape' });

    await act(async () => {
      resolveHydration();
      await Promise.resolve();
    });

    expect(vi.mocked(window.KnowledgeGraphViewer!.buildGraphData).mock.calls.length).toBe(callsBeforeClose);
  });
});
