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
  closeKnowledgeGraph,
  openKnowledgeGraph,
  useKnowledgeGraphState,
} from '../store/knowledgeGraphStore';

interface GraphSimState {
  zoom: number;
  panX: number;
  panY: number;
  simAlpha: number;
  viewWidth: number;
  viewHeight: number;
  hoveredNodeId: string | null;
  selectedNodeId: string | null;
  isDragging: boolean;
  dragMoved: boolean;
  dragStartX: number;
  dragStartY: number;
  panStartX: number;
  panStartY: number;
  animFrameId: number | null;
  filteredData: KnowledgeGraphFilteredData | null;
  workstreams: string[];
}

const EMPTY_GRAPH: KnowledgeGraphData = { nodes: [], links: [], workstreams: [] };

function getResolvedTextColor(): string {
  if (typeof getComputedStyle === 'function' && typeof document !== 'undefined' && document.documentElement) {
    const val = getComputedStyle(document.documentElement).getPropertyValue('--text').trim();
    if (val) return val;
  }
  return '#333333';
}

function drawGraphCanvas(canvas: HTMLCanvasElement, sim: GraphSimState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || !sim.filteredData) return;

  const { nodes, links } = sim.filteredData;
  const wsList = sim.workstreams;
  const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1;
  const vw = sim.viewWidth || canvas.width || 800;
  const vh = sim.viewHeight || canvas.height || 600;
  const textColor = getResolvedTextColor();

  ctx.save();
  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  ctx.translate(sim.panX, sim.panY);
  ctx.scale(sim.zoom, sim.zoom);

  const minX = -sim.panX / sim.zoom - 40;
  const maxX = (vw - sim.panX) / sim.zoom + 40;
  const minY = -sim.panY / sim.zoom - 40;
  const maxY = (vh - sim.panY) / sim.zoom + 40;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const hoveredId = sim.hoveredNodeId;

  ctx.lineWidth = 1.2 / Math.max(0.5, sim.zoom);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';

  for (let i = 0; i < links.length; i++) {
    const l = links[i];
    const a = nodeMap.get(l.source);
    const b = nodeMap.get(l.target);
    if (!a || !b) continue;
    if (
      (a.x < minX && b.x < minX) ||
      (a.x > maxX && b.x > maxX) ||
      (a.y < minY && b.y < minY) ||
      (a.y > maxY && b.y > maxY)
    ) {
      continue;
    }

    const isHighlighted = hoveredId !== null && (a.id === hoveredId || b.id === hoveredId);
    if (isHighlighted) {
      ctx.save();
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.85)';
      ctx.lineWidth = 2 / Math.max(0.5, sim.zoom);
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (isHighlighted) {
      ctx.restore();
    }
  }

  const drawAllLabels = nodes.length <= 80 || sim.zoom >= 1.25;
  let labelThresholdDegree = 0;
  if (!drawAllLabels) {
    const sortedDegrees = nodes.map((n) => n.degree || 0).sort((a, b) => b - a);
    labelThresholdDegree = Math.max(2, sortedDegrees[Math.min(39, sortedDegrees.length - 1)] || 2);
  }

  ctx.lineWidth = 1.5 / Math.max(0.5, sim.zoom);
  ctx.font = `${Math.round(11 / Math.min(1, Math.max(0.6, sim.zoom)))}px sans-serif`;
  ctx.textAlign = 'center';

  let labelsDrawn = 0;
  const maxLabels = 120;
  const viewer = typeof window !== 'undefined' ? window.KnowledgeGraphViewer : undefined;

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.x < minX || n.x > maxX || n.y < minY || n.y > maxY) continue;

    const color = viewer?.getNodeColor ? viewer.getNodeColor(n.workstream, wsList) : '#6366f1';
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    ctx.strokeStyle = n.id === hoveredId ? '#facc15' : '#ffffff';
    ctx.stroke();

    const isFocusNode = n.id === hoveredId || n.id === sim.selectedNodeId;
    const shouldDrawLabel =
      isFocusNode || (labelsDrawn < maxLabels && (drawAllLabels || (n.degree || 0) >= labelThresholdDegree));

    if (shouldDrawLabel) {
      ctx.fillStyle = textColor;
      const label = n.title.length > 20 ? `${n.title.slice(0, 18)}…` : n.title;
      ctx.fillText(label, n.x, n.y + n.radius + 12);
      labelsDrawn++;
    }
  }

  ctx.restore();
}

function findHitNode(sim: GraphSimState, sx: number, sy: number): KnowledgeGraphNode | null {
  const nodes = sim.filteredData?.nodes;
  if (!nodes || nodes.length === 0) return null;
  const wx = (sx - sim.panX) / sim.zoom;
  const wy = (sy - sim.panY) / sim.zoom;
  const pad = 4 / Math.max(0.5, sim.zoom);
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    const dx = n.x - wx;
    const dy = n.y - wy;
    const r = n.radius + pad;
    if (dx * dx + dy * dy <= r * r) return n;
  }
  return null;
}

/**
 * React Interactive Knowledge Graph Modal portaled into #modal-knowledge-graph.
 * Delegates pure graph construction, filtering, and force simulation math to
 * `window.KnowledgeGraphViewer` while managing lifecycle, canvas loop, and pills declaratively.
 */
export function KnowledgeGraphModal(): React.ReactPortal | null {
  const { isOpen, openCount } = useKnowledgeGraphState();
  const { t } = useI18n();
  const [graphData, setGraphData] = useState<KnowledgeGraphData>(EMPTY_GRAPH);
  const [activeWorkstream, setActiveWorkstream] = useState<string>('all');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const simRef = useRef<GraphSimState>({
    zoom: 1,
    panX: 0,
    panY: 0,
    simAlpha: 0.35,
    viewWidth: 800,
    viewHeight: 600,
    hoveredNodeId: null,
    selectedNodeId: null,
    isDragging: false,
    dragMoved: false,
    dragStartX: 0,
    dragStartY: 0,
    panStartX: 0,
    panStartY: 0,
    animFrameId: null,
    filteredData: null,
    workstreams: [],
  });

  const stopAnimation = useCallback(() => {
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

      const viewer = typeof window !== 'undefined' ? window.KnowledgeGraphViewer : undefined;
      if (sim.simAlpha >= 0.004 && sim.filteredData) {
        if (viewer?.stepSimulation) {
          viewer.stepSimulation(sim.filteredData, sim.viewWidth, sim.viewHeight, sim.simAlpha);
        }
        sim.simAlpha *= 0.985;
        drawGraphCanvas(activeCanvas, sim);
        sim.animFrameId = requestAnimationFrame(tick);
      } else {
        drawGraphCanvas(activeCanvas, sim);
        sim.animFrameId = null;
      }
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
    const viewer = typeof window !== 'undefined' ? window.KnowledgeGraphViewer : undefined;
    const built = viewer?.buildGraphData ? viewer.buildGraphData() : EMPTY_GRAPH;

    const sim = simRef.current;
    sim.zoom = 1;
    sim.panX = 0;
    sim.panY = 0;
    sim.hoveredNodeId = null;
    sim.simAlpha = 0.35;
    sim.workstreams = built.workstreams;
    sim.filteredData = viewer?.filterGraph
      ? viewer.filterGraph(built, 'all')
      : { nodes: [...built.nodes], links: [...built.links] };

    setActiveWorkstream('all');
    setGraphData(built);

    const needsHydration =
      typeof window !== 'undefined' &&
      window.noteGraphIndex &&
      (!window.noteGraphIndex.isHydrated || !window.noteGraphIndex.includesDiskScan);

    if (needsHydration && typeof window.rebuildNoteGraphIndex === 'function') {
      Promise.resolve(window.rebuildNoteGraphIndex({ fetchDisk: true }))
        .then(() => {
          if (isCancelled) return;
          const refreshed = viewer?.buildGraphData ? viewer.buildGraphData() : EMPTY_GRAPH;
          setGraphData(refreshed);
          sim.workstreams = refreshed.workstreams;
          sim.simAlpha = Math.max(sim.simAlpha, 0.35);
          ensureLoopRunning();
        })
        .catch(() => {
          // Non-fatal hydration failure; keep partial graph visible
        });
    }

    return () => {
      isCancelled = true;
      stopAnimation();
    };
  }, [isOpen, openCount, stopAnimation, ensureLoopRunning]);

  useEffect(() => {
    if (!isOpen) return;
    const viewer = typeof window !== 'undefined' ? window.KnowledgeGraphViewer : undefined;
    const sim = simRef.current;
    sim.workstreams = graphData.workstreams;
    sim.filteredData = viewer?.filterGraph
      ? viewer.filterGraph(graphData, activeWorkstream)
      : { nodes: [...graphData.nodes], links: [...graphData.links] };
    sim.simAlpha = Math.max(sim.simAlpha, 0.25);
    ensureLoopRunning();
  }, [isOpen, graphData, activeWorkstream, ensureLoopRunning]);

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

    const nodesCount = sim.filteredData?.nodes?.length || 0;
    const viewer = typeof window !== 'undefined' ? window.KnowledgeGraphViewer : undefined;
    if (nodesCount > 80 && sim.filteredData && viewer?._getWorldBounds) {
      const { worldWidth, worldHeight } = viewer._getWorldBounds(
        sim.filteredData.nodes,
        sim.viewWidth,
        sim.viewHeight,
      );
      const fitScale = Math.min(sim.viewWidth / worldWidth, sim.viewHeight / worldHeight, 1);
      sim.zoom = Math.max(0.35, fitScale);
      sim.panX = (sim.viewWidth - worldWidth * sim.zoom) / 2;
      sim.panY = (sim.viewHeight - worldHeight * sim.zoom) / 2;
    }

    const zoomAt = (clientX: number, clientY: number, factor: number) => {
      const cRect = canvas.getBoundingClientRect();
      const sx = clientX - cRect.left;
      const sy = clientY - cRect.top;
      const nextZoom = Math.min(4, Math.max(0.2, sim.zoom * factor));
      if (nextZoom === sim.zoom) return;
      const wx = (sx - sim.panX) / sim.zoom;
      const wy = (sy - sim.panY) / sim.zoom;
      sim.zoom = nextZoom;
      sim.panX = sx - wx * sim.zoom;
      sim.panY = sy - wy * sim.zoom;
      drawGraphCanvas(canvas, sim);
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
        drawGraphCanvas(canvas, sim);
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
        drawGraphCanvas(canvas, sim);
      }
    };

    const onMouseUp = () => {
      sim.isDragging = false;
    };

    const onMouseLeave = () => {
      sim.isDragging = false;
      if (sim.hoveredNodeId !== null) {
        sim.hoveredNodeId = null;
        drawGraphCanvas(canvas, sim);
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
        sim.selectedNodeId = hit.id;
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
        drawGraphCanvas(canvas, sim);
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
  }, [isOpen, openCount, handleClose, ensureLoopRunning, stopAnimation]);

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
          maxWidth: '960px',
          width: '94%',
          height: '85vh',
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
            <div
              id="knowledge-graph-ws-pills"
              style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}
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
          </div>
          <ModalCloseButton onClick={handleClose} title={t('common.closeTooltip', 'Close dialog')} />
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
          <div
            style={{
              position: 'absolute',
              bottom: '12px',
              left: '14px',
              fontSize: 'var(--font-size-caption)',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
              background: 'rgba(0,0,0,0.4)',
              padding: '4px 8px',
              borderRadius: 'var(--radius-xs)',
            }}
          >
            {t('graph.hint', 'Click any note to open it directly')}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
