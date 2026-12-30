import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ModalCloseButton } from './ui/ModalPrimitives';
import { useOverlayLifecycle } from '../hooks/useOverlayLifecycle';
import { registerModalElement } from '../store/modalStore';
import { useI18n } from '../bridge/useI18n';
import type {
  KnowledgeGraphData,
  KnowledgeGraphFilteredData,
  KnowledgeGraphNode,
} from '../types/secretary';
import {
  drawGraph,
  drawMoreLinks,
  filterByPeriod,
  fitView,
  layoutTimeline,
  putBehind,
  type GraphLayout,
  type GraphScene,
} from '../modules/graphCanvas';
import {
  closeKnowledgeGraph,
  useKnowledgeGraphState,
} from '../store/knowledgeGraphStore';

interface GraphSimState extends GraphScene {
  simAlpha: number;
  /** After the user moved or zoomed, the view stays where it is */
  isViewMoved: boolean;
  isDragging: boolean;
  dragMoved: boolean;
  dragStartX: number;
  dragStartY: number;
  panStartX: number;
  panStartY: number;
  animFrameId: number | null;
  /** The pale lines of a big graph are drawn once it rests */
  linksTimer: number;
  linksFrameId: number;
  /** The notes and links after the filters. The network moves these notes, the timeline has copies. */
  network: KnowledgeGraphFilteredData;
}

const EMPTY_GRAPH: KnowledgeGraphData = { nodes: [], links: [], workstreams: [] };
const LAYOUT_KEY = 'secretaryGraphLayout';
/** From this number of notes on, the timeline is easier to read than the network */
const MANY_NOTES = 80;
const TOOL_STYLE = { fontSize: 'var(--font-size-small)', padding: '3px 8px' } as const;
const PERIODS = [30, 90, 365] as const;

function savedLayout(noteCount: number): GraphLayout {
  try {
    const saved = localStorage.getItem(LAYOUT_KEY);
    if (saved === 'network' || saved === 'timeline') return saved;
  } catch {
    // no storage: the default is fine
  }
  return noteCount > MANY_NOTES ? 'timeline' : 'network';
}

function findHitNode(sim: GraphSimState, sx: number, sy: number): KnowledgeGraphNode | null {
  const nodes = sim.nodes;
    const wx = (sx - sim.panX) / sim.zoom;
  const wy = (sy - sim.panY) / sim.zoom;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    const dx = n.x - wx;
    const dy = n.y - wy;
    const r = Math.max(2.5 / sim.zoom, n.radius) + 4 / sim.zoom;
    if (dx * dx + dy * dy <= r * r) return n;
  }
  return null;
}

const LINKS_PER_FRAME = 3000;

function stopLinks(sim: GraphSimState): void {
  window.clearTimeout(sim.linksTimer);
  cancelAnimationFrame(sim.linksFrameId);
}

/** Thousands of lines take too long for one frame: the notes come first, the pale lines follow behind them. */
function draw(canvas: HTMLCanvasElement, sim: GraphSimState): void {
  stopLinks(sim);
  const links = drawGraph(canvas, sim, true);
  if (!links.length) return;
  sim.linksTimer = window.setTimeout(() => {
    const nodeMap = new Map(sim.nodes.map((n) => [n.id, n]));
    const lines = document.createElement('canvas');
    lines.width = canvas.width;
    lines.height = canvas.height;
    let next = 0;
    const drawSome = () => {
      drawMoreLinks(lines, sim, links.slice(next, next += LINKS_PER_FRAME), nodeMap);
      if (next < links.length) sim.linksFrameId = requestAnimationFrame(drawSome);
      else putBehind(canvas, lines);
    };
    sim.linksFrameId = requestAnimationFrame(drawSome);
  }, 120);
}

/** The same notes and links, so nothing has to be drawn again */
function isSameGraph(a: KnowledgeGraphData, b: KnowledgeGraphData): boolean {
  return a.nodes.length === b.nodes.length && a.links.length === b.links.length
    && a.workstreams.join('\n') === b.workstreams.join('\n')
    && a.nodes.every((n, i) => {
      const other = b.nodes[i];
      return n.id === other.id && n.title === other.title && n.time === other.time && n.workstream === other.workstream
        && n.workstreams?.join() === other.workstreams?.join();
    })
    && a.links.every((l, i) => l.source === b.links[i].source && l.target === b.links[i].target && l.topic === b.links[i].topic);
}

/**
 * React Interactive Knowledge Graph Modal portaled into #modal-knowledge-graph.
 * Delegates pure graph construction, filtering, and force simulation math to
 * `window.KnowledgeGraphViewer` while managing lifecycle, canvas loop, and pills declaratively.
 */
export function KnowledgeGraphModal(): React.ReactPortal | null {
  const { isOpen, openCount } = useKnowledgeGraphState();
  const { t } = useI18n();
  const locale = window.getAppLocale?.() || undefined;
  const [graphData, setGraphData] = useState<KnowledgeGraphData>(EMPTY_GRAPH);
  const [activeWorkstream, setActiveWorkstream] = useState<string>('all');
  const [layout, setLayout] = useState<GraphLayout>('network');
  const [periodDays, setPeriodDays] = useState<number | null>(null);
  const [showTopics, setShowTopics] = useState(true);
  const [counts, setCounts] = useState({ notes: 0, links: 0 });
  const [isLoading, setIsLoading] = useState(false);
  const [hovered, setHovered] = useState<{ node: KnowledgeGraphNode; left: number; top: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const simRef = useRef<GraphSimState>({
    zoom: 1,
    panX: 0,
    panY: 0,
    viewWidth: 800,
    viewHeight: 600,
    nodes: [],
    links: [],
    workstreams: [],
    network: { nodes: [], links: [] },
    timeline: null,
    hoveredNodeId: null,
    simAlpha: 0.35,
    isViewMoved: false,
    isDragging: false,
    dragMoved: false,
    dragStartX: 0,
    dragStartY: 0,
    panStartX: 0,
    panStartY: 0,
    animFrameId: null,
    linksTimer: 0,
    linksFrameId: 0,
  });

  const stopAnimation = useCallback(() => {
    stopLinks(simRef.current);
    if (simRef.current.animFrameId !== null) {
      cancelAnimationFrame(simRef.current.animFrameId);
      simRef.current.animFrameId = null;
    }
  }, []);

  const ensureLoopRunning = useCallback(() => {
    const canvas = canvasRef.current;
    const sim = simRef.current;
    if (sim.animFrameId !== null || !canvas || !isOpen) return;

    const tick = () => {
      const activeCanvas = canvasRef.current;
      if (!activeCanvas || !isOpen) {
        sim.animFrameId = null;
        return;
      }

      const isMoving = !sim.timeline && sim.simAlpha >= 0.004 && sim.nodes.length > 0;
      if (isMoving) {
        window.KnowledgeGraphViewer?.stepSimulation(sim.network, sim.viewWidth, sim.viewHeight, sim.simAlpha);
        sim.simAlpha *= 0.985;
        if (!sim.isViewMoved) Object.assign(sim, fitView(sim));
      }
      draw(activeCanvas, sim);
      sim.animFrameId = isMoving ? requestAnimationFrame(tick) : null;
    };

    sim.animFrameId = requestAnimationFrame(tick);
  }, [isOpen]);

  const handleClose = useCallback(() => {
    stopAnimation();
    closeKnowledgeGraph();
  }, [stopAnimation]);

  useOverlayLifecycle('modal-knowledge-graph', isOpen, handleClose);

  useEffect(() => {
    if (!isOpen) {
      stopAnimation();
      return;
    }

    let isCancelled = false;
    const viewer = window.KnowledgeGraphViewer;
    const built = viewer?.buildGraphData() ?? EMPTY_GRAPH;

    setActiveWorkstream('all');
    setPeriodDays(null);
    setHovered(null);
    setLayout(savedLayout(built.nodes.length));
    setGraphData(built);

    // Always, because notes change between two visits. Only notes with changes are read again.
    if (typeof window.rebuildNoteGraphIndex === 'function') {
      setIsLoading(true);
      Promise.resolve(window.rebuildNoteGraphIndex({ fetchDisk: true }))
        .then(() => {
          if (isCancelled) return;
          const refreshed = viewer?.buildGraphData() ?? EMPTY_GRAPH;
          if (isSameGraph(built, refreshed)) return;
          // Notes stay where they are on the screen, only the lines are new
          const before = new Map(built.nodes.map((n) => [n.id, n]));
          for (const node of refreshed.nodes) {
            const old = before.get(node.id);
            if (old) Object.assign(node, { x: old.x, y: old.y });
          }
          setGraphData(refreshed);
        })
        .catch(() => {
          // Non-fatal hydration failure; keep partial graph visible
        })
        .finally(() => {
          if (!isCancelled) setIsLoading(false);
        });
    }

    return () => {
      isCancelled = true;
      setIsLoading(false);
      stopAnimation();
    };
  }, [isOpen, openCount, stopAnimation]);

  /** Places the notes in the window, for the current layout and size. */
  const arrange = useCallback(
    (sim: GraphSimState) => {
      sim.timeline =
        layout === 'timeline'
          ? layoutTimeline(sim.network.nodes, sim.workstreams, sim.viewWidth, sim.viewHeight)
          : null;
      sim.nodes = sim.timeline ? sim.timeline.nodes : sim.network.nodes;
      sim.links = sim.network.links;
      if (!sim.isViewMoved) Object.assign(sim, fitView(sim));
    },
    [layout],
  );

  useEffect(() => {
    if (!isOpen) return;
    const sim = simRef.current;
    const inWorkstream = window.KnowledgeGraphViewer?.filterGraph(graphData, activeWorkstream) ?? graphData;
    const { nodes, links } = filterByPeriod(inWorkstream, periodDays);
    sim.network = { nodes, links: showTopics ? links : links.filter((l) => l.topic === undefined) };
    sim.workstreams = graphData.workstreams;
    sim.locale = locale;
    sim.noDateLabel = t('graph.noDate', 'No date');
    sim.noWorkstreamLabel = t('graph.noWorkstream', 'No workstream');
    sim.hoveredNodeId = null;
    sim.isViewMoved = false;
    sim.simAlpha = 0.35;
    setHovered(null);
    setCounts({ notes: nodes.length, links: links.filter((l) => l.topic === undefined).length });
    arrange(sim);
    ensureLoopRunning();
  }, [isOpen, graphData, activeWorkstream, periodDays, showTopics, locale, t, arrange, ensureLoopRunning]);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sim = simRef.current;

    const measureCanvas = () => {
      const rect = canvas.parentElement
        ? canvas.parentElement.getBoundingClientRect()
        : { width: 800, height: 600 };
      const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1;
      sim.viewWidth = Math.max(100, rect.width || 800);
      sim.viewHeight = Math.max(100, rect.height || 600);
      canvas.width = Math.round(sim.viewWidth * dpr);
      canvas.height = Math.round(sim.viewHeight * dpr);
    };

    measureCanvas();

    arrange(sim);

    const zoomAt = (clientX: number, clientY: number, factor: number) => {
      const cRect = canvas.getBoundingClientRect();
      const sx = clientX - cRect.left;
      const sy = clientY - cRect.top;
      const nextZoom = Math.min(6, Math.max(0.05, sim.zoom * factor));
      if (nextZoom === sim.zoom) return;
      const wx = (sx - sim.panX) / sim.zoom;
      const wy = (sy - sim.panY) / sim.zoom;
      sim.zoom = nextZoom;
      sim.panX = sx - wx * sim.zoom;
      sim.panY = sy - wy * sim.zoom;
      sim.isViewMoved = true;
      setHovered(null);
      draw(canvas, sim);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 0.89);
    };

    // One finger moves the graph, two fingers zoom
    let pinchDistance = 0;
    const onTouchStart = (e: TouchEvent) => {
      pinchDistance = 0;
      const { clientX, clientY } = e.touches[0];
      const isFirstFinger = e.touches.length === 1;
      const wasMoved = sim.dragMoved;
      startDrag(clientX, clientY);
      if (!isFirstFinger) sim.dragMoved = wasMoved;
    };
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      if (!b) {
        moveDrag(a.clientX, a.clientY);
        return;
      }
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (pinchDistance) zoomAt((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, distance / pinchDistance);
      pinchDistance = distance;
      sim.dragMoved = true;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length) {
        onTouchStart(e); // the other finger goes on
        return;
      }
      sim.isDragging = false;
      if (sim.dragMoved) {
        sim.dragMoved = false;
        e.preventDefault(); // no click on what is under the finger now
      }
    };

    const startDrag = (clientX: number, clientY: number) => {
      sim.isDragging = true;
      sim.dragMoved = false;
      sim.dragStartX = clientX;
      sim.dragStartY = clientY;
      sim.panStartX = sim.panX;
      sim.panStartY = sim.panY;
    };

    const onMouseDown = (e: MouseEvent) => startDrag(e.clientX, e.clientY);

    const moveDrag = (clientX: number, clientY: number) => {
      const dx = clientX - sim.dragStartX;
      const dy = clientY - sim.dragStartY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        sim.dragMoved = true;
        sim.panX = sim.panStartX + dx;
        sim.panY = sim.panStartY + dy;
        sim.isViewMoved = true;
        setHovered(null);
        draw(canvas, sim);
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (sim.isDragging) {
        moveDrag(e.clientX, e.clientY);
        return;
      }

      const cRect = canvas.getBoundingClientRect();
      const hit = findHitNode(sim, e.clientX - cRect.left, e.clientY - cRect.top);
      const nextHover = hit ? hit.id : null;
      if (nextHover !== sim.hoveredNodeId) {
        sim.hoveredNodeId = nextHover;
        canvas.style.cursor = hit ? 'pointer' : 'grab';
        setHovered(
          hit && { node: hit, left: hit.x * sim.zoom + sim.panX, top: hit.y * sim.zoom + sim.panY },
        );
        draw(canvas, sim);
      }
    };

    const onMouseUp = () => {
      sim.isDragging = false;
    };

    const onMouseLeave = () => {
      sim.isDragging = false;
      if (sim.hoveredNodeId !== null) {
        sim.hoveredNodeId = null;
        setHovered(null);
        draw(canvas, sim);
      }
    };

    const onClick = (e: MouseEvent) => {
      if (sim.dragMoved) {
        sim.dragMoved = false;
        return;
      }
      const cRect = canvas.getBoundingClientRect();
      const hit = findHitNode(sim, e.clientX - cRect.left, e.clientY - cRect.top);
      if (hit) {
        if (typeof window !== 'undefined' && typeof window.openNoteOverlay === 'function') {
          handleClose();
          window.openNoteOverlay(hit.id);
        }
      }
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('mouseleave', onMouseLeave);
    canvas.addEventListener('click', onClick);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function' && canvas.parentElement) {
      observer = new ResizeObserver(() => {
        measureCanvas();
        arrange(sim);
        draw(canvas, sim);
      });
      observer.observe(canvas.parentElement);
    }

    ensureLoopRunning();

    return () => {
      stopAnimation();
      if (observer) observer.disconnect();
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('mousedown', onMouseDown);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('mouseleave', onMouseLeave);
      canvas.removeEventListener('click', onClick);
    };
  }, [isOpen, openCount, arrange, handleClose, ensureLoopRunning, stopAnimation]);

  const chooseLayout = (next: GraphLayout) => {
    setLayout(next);
    try {
      localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      // no storage: the choice is for this time only
    }
  };

  const showAll = () => {
    const sim = simRef.current;
    sim.isViewMoved = false;
    Object.assign(sim, fitView(sim));
    if (canvasRef.current) draw(canvasRef.current, sim);
  };

  const hoveredInfo = hovered && [
    hovered.node.time == null
      ? t('graph.noDate', 'No date')
      : new Date(hovered.node.time).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }),
    hovered.node.workstreams?.join(', ') || hovered.node.workstream,
    t('graph.linkCount', 'Links: {count}', { count: hovered.node.degree }),
  ].filter(Boolean).join(' · ');

  const workstreamPills = ['all', ...graphData.workstreams];

  const initOverlayHost = useCallback((el: HTMLDivElement | null) => {
    registerModalElement('modal-knowledge-graph', el);
    if (el && !el.dataset.reactModalOverlayInit) {
      el.dataset.reactModalOverlayInit = '1';
      el.className = 'modal-overlay';
    }
  }, []);

  if (typeof document === 'undefined' || !document.body) {
    return null;
  }

  return createPortal(
    <div id="modal-knowledge-graph" ref={initOverlayHost}>
      <div
        className="modal"
        style={{
          maxWidth: '1400px',
          width: '94%',
          height: '90vh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid var(--card-border)',
            paddingBottom: '10px',
            marginBottom: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <svg
                className="app-icon"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
              <span>{t('graph.modalTitle', 'Knowledge Graph')}</span>
            </h2>
            <div id="knowledge-graph-tools" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
              {(['timeline', 'network'] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  data-graph-layout={name}
                  aria-pressed={layout === name}
                  className={`btn btn-sm ${layout === name ? 'btn-primary' : 'btn-secondary'}`}
                  style={TOOL_STYLE}
                  title={
                    name === 'timeline'
                      ? t('graph.viewTimelineTooltip', 'Place the notes by date, with one lane per workstream')
                      : t('graph.viewNetworkTooltip', 'Place linked notes close to each other; older notes are paler')
                  }
                  onClick={() => chooseLayout(name)}
                >
                  {name === 'timeline' ? t('team.viewTimeline', 'Timeline') : t('graph.viewNetwork', 'Network')}
                </button>
              ))}
              <select
                id="knowledge-graph-period"
                name="knowledge-graph-period"
                value={periodDays ?? ''}
                title={t('graph.periodTooltip', 'Show only the notes from this period')}
                aria-label={t('graph.periodTooltip', 'Show only the notes from this period')}
                style={{
                  ...TOOL_STYLE,
                  width: 'auto',
                  height: '36px',
                  border: '1px solid var(--card-border)',
                  borderRadius: 'var(--radius-md)',
                }}
                onChange={(e) => setPeriodDays(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">{t('graph.periodAll', 'All dates')}</option>
                {PERIODS.map((days) => (
                  <option key={days} value={days}>
                    {t('graph.periodDays', 'Last {days} days', { days })}
                  </option>
                ))}
              </select>
              <button
                type="button"
                id="knowledge-graph-topics"
                aria-pressed={showTopics}
                className={`btn btn-sm ${showTopics ? 'btn-primary' : 'btn-secondary'}`}
                style={TOOL_STYLE}
                title={t('graph.sharedTopicsTooltip', 'Show or hide the thin lines between consecutive notes on the same topic')}
                onClick={() => setShowTopics(!showTopics)}
              >
                {t('graph.sharedTopics', 'Shared topics')}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                style={TOOL_STYLE}
                title={t('graph.fitTooltip', 'Reset the zoom so that all notes are visible')}
                onClick={showAll}
              >
                {t('todo.ganttScaleFit', 'Fit')}
              </button>
            </div>
          </div>
          <ModalCloseButton onClick={handleClose} title={t('common.closeTooltip', 'Close dialog')} />
        </div>

        <div
          id="knowledge-graph-ws-pills"
          style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', maxHeight: '72px', overflowY: 'auto', flexShrink: 0, marginBottom: '10px' }}
        >
          {workstreamPills.map((ws) => (
            <button
              key={ws}
              type="button"
              className={`btn btn-sm ${activeWorkstream === ws ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: 'var(--font-size-small)', padding: '3px 8px' }}
              title={t('graph.filterByWsTooltip', 'Filter graph by workstream')}
              onClick={() => setActiveWorkstream(ws)}
            >
              {ws === 'all' ? t('common.all', 'All') : ws}
            </button>
          ))}
        </div>

        <div
          style={{
            flex: 1,
            position: 'relative',
            overflow: 'hidden',
            borderRadius: 'var(--radius-md)',
            background: 'var(--card-bg-alt)',
            border: '1px solid var(--card-border)',
          }}
        >
          <canvas
            ref={canvasRef}
            id="knowledge-graph-canvas"
            style={{ width: '100%', height: '100%', display: 'block', cursor: 'pointer' }}
          />
          {hovered && (
            <div
              id="knowledge-graph-tooltip"
              style={{
                position: 'absolute',
                left: `clamp(8px, ${hovered.left + 14}px, calc(100% - 268px))`,
                ...(hovered.top > 90
                  ? { bottom: `calc(100% - ${hovered.top - 14}px)` }
                  : { top: `${hovered.top + 28}px` }),
                maxWidth: '260px',
                pointerEvents: 'none',
                padding: '8px 10px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--surface-raised)',
                border: '1px solid var(--card-border)',
                boxShadow: 'var(--shadow-md)',
                fontSize: 'var(--font-size-caption)',
              }}
            >
              <strong style={{ display: 'block', fontSize: 'var(--font-size-small)' }}>{hovered.node.title}</strong>
              <span style={{ color: 'var(--text-muted)' }}>{hoveredInfo}</span>
            </div>
          )}
        </div>
        <div
          id="knowledge-graph-footer"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '4px 16px',
            alignItems: 'center',
            paddingTop: '8px',
            fontSize: 'var(--font-size-caption)',
            color: 'var(--text-muted)',
          }}
        >
          <span>{t('graph.counts', 'Notes: {notes} · Links: {links}', counts)}</span>
          <span>
            {isLoading
              ? t('common.loading', 'Loading…')
              : counts.links > 0
                ? t('graph.hint', 'Click any note to open it directly')
                : t('graph.noLinks', 'No links here yet. Type /note in a note to link it to another note.')}
          </span>
          {layout === 'network' && (
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: 'auto' }}>
              {t('graph.older', 'Older')}
              <span
                aria-hidden="true"
                style={{
                  width: '60px',
                  height: '8px',
                  borderRadius: 'var(--radius-full)',
                  background: 'linear-gradient(to right, color-mix(in srgb, var(--text) 25%, transparent), var(--text))',
                }}
              />
              {t('graph.newer', 'Newer')}
            </span>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
