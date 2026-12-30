/**
 * Where the notes of the knowledge graph are placed over time, and how both views are drawn.
 */
import { KnowledgeGraphViewer, type GraphLink, type GraphNode } from './knowledgeGraph';

export type GraphLayout = 'network' | 'timeline';

export interface GraphView {
  zoom: number;
  panX: number;
  panY: number;
  viewWidth: number;
  viewHeight: number;
}

export interface TimelineLane {
  workstream: string;
  top: number;
  bottom: number;
}

export interface Timeline {
  nodes: GraphNode[];
  lanes: TimelineLane[];
  start: number;
  end: number;
  width: number;
  height: number;
}

export interface GraphScene extends GraphView {
  nodes: GraphNode[];
  links: GraphLink[];
  workstreams: string[];
  hoveredNodeId: string | null;
  /** Set in the timeline view only */
  timeline?: Timeline | null;
  locale?: string;
  noDateLabel?: string;
  noWorkstreamLabel?: string;
}

const DAY = 86_400_000;
const ROW_HEIGHT = 20;
const LANE_PADDING = 24;
const UNDATED_X = -60;
const SQUARE = 40;
const MANY_LINKS = 1500;
export const AXIS_HEIGHT = 28;

/** Notes from the last `days` days, and the links between them. `null` keeps everything. */
export function filterByPeriod(
  graph: { nodes: GraphNode[]; links: GraphLink[] },
  days: number | null,
  now = Date.now(),
): { nodes: GraphNode[]; links: GraphLink[] } {
  if (days === null) return graph;
  const since = now - days * DAY;
  const nodes = graph.nodes.filter((n) => n.time != null && n.time >= since);
  const ids = new Set(nodes.map((n) => n.id));
  return { nodes, links: graph.links.filter((l) => ids.has(l.source) && ids.has(l.target)) };
}

/** Time runs from left to right, with one lane per workstream. Notes of the same days are stacked. */
export function layoutTimeline(
  nodes: GraphNode[],
  workstreams: string[],
  viewWidth: number,
  viewHeight: number,
): Timeline {
  const times = nodes.flatMap((n) => (n.time == null ? [] : [n.time]));
  let start = times.reduce((a, b) => Math.min(a, b), Infinity);
  let end = times.reduce((a, b) => Math.max(a, b), -Infinity);
  if (!times.length) start = end = Date.now();
  if (end - start < 7 * DAY) {
    const middle = (start + end) / 2;
    start = middle - 3.5 * DAY;
    end = middle + 3.5 * DAY;
  }

  const byLane = new Map<string, GraphNode[]>(workstreams.map((ws) => [ws, []]));
  byLane.set('', []);
  for (const n of [...nodes].sort((a, b) => (a.time ?? 0) - (b.time ?? 0))) {
    (byLane.get(n.workstream) || byLane.get('')!).push(n);
  }

  const place = (width: number, extra = 0): Timeline => {
    const placed: GraphNode[] = [];
    const lanes: TimelineLane[] = [];
    let top = 0;
    for (const [workstream, laneNodes] of byLane) {
      if (!laneNodes.length) continue;
      const rowEnds: number[] = [];
      for (const note of laneNodes) {
        const n = { ...note, radius: Math.min(9, note.radius) };
        const x = n.time == null ? UNDATED_X : ((n.time - start) / (end - start)) * width;
        let row = rowEnds.findIndex((rowEnd) => x - n.radius >= rowEnd + 2);
        if (row < 0) row = rowEnds.length;
        rowEnds[row] = x + n.radius;
        placed.push({ ...n, x, y: top + extra / 2 + LANE_PADDING + (row + 0.5) * ROW_HEIGHT });
      }
      const bottom = top + LANE_PADDING + rowEnds.length * ROW_HEIGHT + 8 + extra;
      lanes.push({ workstream, top, bottom });
      top = bottom;
    }
    return { nodes: placed, lanes, start, end, width, height: top };
  };

  // A wider timeline needs fewer rows: widen it until it has the shape of the window
  let result = place(Math.max(400, viewWidth - 60));
  for (let i = 0; i < 8 && result.height / result.width > (viewHeight - AXIS_HEIGHT) / viewWidth; i++) {
    result = place(result.width * 1.3);
  }

  // Few notes: the lanes share the height that is left
  const spare = (result.width * (viewHeight - AXIS_HEIGHT)) / viewWidth - result.height;
  if (spare > 0 && result.lanes.length) result = place(result.width, spare / result.lanes.length);
  return result;
}

/** Pan and zoom that show everything. Leaves the view at 100% when all notes are visible anyway. */
export function fitView(scene: Pick<GraphScene, 'nodes' | 'timeline' | 'viewWidth' | 'viewHeight'>): Pick<GraphView, 'zoom' | 'panX' | 'panY'> {
  const { nodes, timeline, viewWidth, viewHeight } = scene;
  if (!nodes.length) return { zoom: 1, panX: 0, panY: 0 };
  if (timeline) {
    const left = nodes.some((n) => n.time == null) ? UNDATED_X - 30 : -20;
    const width = timeline.width + 20 - left;
    const height = viewHeight - AXIS_HEIGHT;
    const zoom = Math.min(viewWidth / width, height / timeline.height, 1.5);
    return { zoom, panX: (viewWidth - width * zoom) / 2 - left * zoom, panY: Math.max(0, (height - timeline.height * zoom) / 2) };
  }
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x);
    maxY = Math.max(maxY, n.y);
  }
  const margin = 40;
  if (minX >= margin && minY >= margin && maxX <= viewWidth - margin && maxY <= viewHeight - margin) {
    return { zoom: 1, panX: 0, panY: 0 };
  }
  const zoom = Math.min((viewWidth - 2 * margin) / Math.max(1, maxX - minX), (viewHeight - 2 * margin) / Math.max(1, maxY - minY), 1);
  return {
    zoom,
    panX: viewWidth / 2 - ((minX + maxX) / 2) * zoom,
    panY: viewHeight / 2 - ((minY + maxY) / 2) * zoom,
  };
}

type TickUnit = 'day' | 'week' | 'month' | 'quarter' | 'year';
const TICK_UNITS: Array<[TickUnit, number]> = [
  ['day', DAY],
  ['week', 7 * DAY],
  ['month', 30 * DAY],
  ['quarter', 91 * DAY],
  ['year', 365 * DAY],
];

/** Dates for the axis between two moments, in the smallest unit that leaves room for the labels. */
export function timeTicks(from: number, to: number, widthPx: number, locale?: string): Array<{ time: number; label: string }> {
  if (!(to > from) || !(widthPx > 0)) return [];
  const pxPerMs = widthPx / (to - from);
  const unit = (TICK_UNITS.find(([, ms]) => ms * pxPerMs >= 64) || TICK_UNITS[TICK_UNITS.length - 1])[0];
  // With many years, only every second, fifth… year gets a label
  const yearStep = Math.max(1, Math.ceil(64 / (365 * DAY * pxPerMs)));

  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  if (unit === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (unit === 'month') d.setDate(1);
  if (unit === 'quarter') d.setMonth(d.getMonth() - (d.getMonth() % 3), 1);
  if (unit === 'year') d.setFullYear(d.getFullYear() - (d.getFullYear() % yearStep), 0, 1);

  const ticks: Array<{ time: number; label: string }> = [];
  let labelledYear: number | null = null;
  while (d.getTime() <= to) {
    if (d.getTime() >= from) {
      const year = d.getFullYear();
      const withYear = year !== labelledYear;
      labelledYear = year;
      ticks.push({
        time: d.getTime(),
        label: d.toLocaleDateString(locale || undefined, {
          ...(unit === 'day' || unit === 'week' ? { day: 'numeric' } : {}),
          ...(unit === 'year' ? {} : { month: 'short' }),
          ...(withYear || unit === 'year' ? { year: 'numeric' } : {}),
        }),
      });
    }
    if (unit === 'day') d.setDate(d.getDate() + 1);
    else if (unit === 'week') d.setDate(d.getDate() + 7);
    else if (unit === 'month') d.setMonth(d.getMonth() + 1);
    else if (unit === 'quarter') d.setMonth(d.getMonth() + 3);
    else d.setFullYear(d.getFullYear() + yearStep);
  }
  return ticks;
}

/** A canvas does not know CSS variables */
function cssColor(name: string, fallback: string): string {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

type GraphCanvas = Pick<HTMLCanvasElement, 'width' | 'height' | 'getContext'>;

function drawLinks(
  ctx: CanvasRenderingContext2D,
  { links: allLinks, timeline, zoom, panX, panY, viewWidth, viewHeight, hoveredNodeId }: GraphScene,
  links: GraphLink[],
  nodeMap: Map<string, GraphNode>,
  isFocusing: boolean,
): void {
  const plotBottom = timeline ? viewHeight - AXIS_HEIGHT : viewHeight;
  // The more lines, the paler, so that the notes stay readable
  const linkAlpha = Math.min(0.7, Math.max(0.15, 60 / Math.max(1, allLinks.length)));
  for (const l of links) {
    const a = nodeMap.get(l.source);
    const b = nodeMap.get(l.target);
    if (!a || !b) continue;
    const [ax, ay, bx, by] = [a.x * zoom + panX, a.y * zoom + panY, b.x * zoom + panX, b.y * zoom + panY];
    if ((ax < 0 && bx < 0) || (ax > viewWidth && bx > viewWidth) || (ay < 0 && by < 0) || (ay > plotBottom && by > plotBottom)) continue;
    const isFocused = l.source === hoveredNodeId || l.target === hoveredNodeId;
    const isTopic = l.topic !== undefined;
    ctx.strokeStyle = isFocused ? '#6366f1' : '#94a3b8';
    ctx.lineWidth = isTopic ? 1 : 1.6;
    ctx.globalAlpha = isFocused ? (isTopic ? 0.6 : 1) : (isFocusing ? 0.06 : isTopic ? linkAlpha / 2 : linkAlpha);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    // Curved in the timeline, so that a line does not hide behind the notes of its row
    if (timeline) ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - Math.min(40, Math.abs(bx - ax) * 0.2), bx, by);
    else ctx.lineTo(bx, by);
    ctx.stroke();
  }
}

/** Draws some of the lines that `drawGraph` left out on a canvas of their own, see `putBehind`. */
export function drawMoreLinks(canvas: GraphCanvas, scene: GraphScene, links: GraphLink[], nodeMap: Map<string, GraphNode>): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.beginPath();
  ctx.rect(0, 0, scene.viewWidth, scene.timeline ? scene.viewHeight - AXIS_HEIGHT : scene.viewHeight);
  ctx.clip();
  drawLinks(ctx, scene, links, nodeMap, scene.hoveredNodeId !== null && nodeMap.has(scene.hoveredNodeId));
  ctx.restore();
}

/** All lines in one step: drawing each of them behind the notes is slow. */
export function putBehind(canvas: GraphCanvas, lines: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(lines, 0, 0);
  ctx.restore();
}

/** With `canLeaveLinks`, the pale lines of a big graph are left out and returned, for `drawMoreLinks`. */
export function drawGraph(canvas: GraphCanvas, scene: GraphScene, canLeaveLinks = false): GraphLink[] {
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  const { nodes, links, timeline, zoom, panX, panY, viewWidth, viewHeight, hoveredNodeId } = scene;
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const textColor = cssColor('--text', '#333333');
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const toX = (x: number) => x * zoom + panX;
  const toY = (y: number) => y * zoom + panY;
  // Small dots stay visible when a big graph is zoomed out
  const radiusOf = (n: GraphNode) => Math.max(2.5, n.radius * zoom);

  const focused = hoveredNodeId !== null && nodeMap.has(hoveredNodeId) ? new Set([hoveredNodeId]) : null;
  if (focused) {
    for (const l of links) {
      if (l.source === hoveredNodeId) focused.add(l.target);
      if (l.target === hoveredNodeId) focused.add(l.source);
    }
  }

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, viewWidth, viewHeight);
  ctx.font = '11px sans-serif';
  ctx.lineWidth = 1;

  const plotBottom = timeline ? viewHeight - AXIS_HEIGHT : viewHeight;
  if (timeline) {
    const { start, end, width, lanes } = timeline;
    const timeAt = (sx: number) => start + ((sx - panX) / zoom / width) * (end - start);
    const from = Math.max(timeAt(0), start - DAY);
    const to = Math.min(timeAt(viewWidth), end + DAY);
    const timeToX = (time: number) => toX(((time - start) / (end - start)) * width);
    ctx.textAlign = 'center';
    for (const tick of timeTicks(from, to, timeToX(to) - timeToX(from), scene.locale)) {
      const x = timeToX(tick.time);
      ctx.globalAlpha = 0.1;
      ctx.strokeStyle = textColor;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, plotBottom);
      ctx.stroke();
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = textColor;
      const half = tick.label.length * 3 + 6;
      ctx.fillText(tick.label, Math.min(viewWidth - half, Math.max(half, x)), plotBottom + 18);
    }
    if (nodes.some((n) => n.time == null) && scene.noDateLabel) {
      ctx.fillText(scene.noDateLabel, Math.max(28, toX(UNDATED_X)), plotBottom + 18);
    }
    ctx.globalAlpha = 0.25;
    for (const y of [...lanes.slice(1).map((lane) => toY(lane.top)), plotBottom]) {
      if (y > plotBottom) continue;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(viewWidth, y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.rect(0, 0, viewWidth, plotBottom);
    ctx.clip();
  }

  const later: GraphLink[] = [];
  let now = links;
  if (canLeaveLinks && links.length > MANY_LINKS) {
    const canWait = links.filter((l) => l.topic === undefined).length > MANY_LINKS ? () => true : (l: GraphLink) => l.topic !== undefined;
    now = links.filter((l) => l.source === hoveredNodeId || l.target === hoveredNodeId || !canWait(l) || !later.push(l));
  }
  drawLinks(ctx, scene, now, nodeMap, focused !== null);

  // Recent notes are strong, old notes are pale. The timeline has its axis for that.
  const times = nodes.flatMap((n) => (n.time == null ? [] : [n.time]));
  const oldest = times.reduce((a, b) => Math.min(a, b), Infinity);
  const span = times.reduce((a, b) => Math.max(a, b), -Infinity) - oldest;
  const strength = (n: GraphNode) =>
    timeline || !(span > 0) ? 1 : 0.3 + 0.7 * (n.time == null ? 0 : (n.time - oldest) / span);

  const visible: GraphNode[] = [];
  const colors = new Map<string, string>();
  for (const n of nodes) {
    const [x, y, r] = [toX(n.x), toY(n.y), radiusOf(n)];
    if (x < -r || x > viewWidth + r || y < -r || y > plotBottom + r) continue;
    visible.push(n);
    ctx.globalAlpha = focused ? (focused.has(n.id) ? 1 : 0.12) : strength(n);
    let color = colors.get(n.workstream);
    if (!color) colors.set(n.workstream, color = KnowledgeGraphViewer.getNodeColor(n.workstream, scene.workstreams));
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (n.id === hoveredNodeId) {
      ctx.strokeStyle = textColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // Labels: the most linked and then the newest notes first, and only where there is room
  const taken: Array<[number, number, number]> = [];
  const label = (text: string, x: number, y: number, halfWidth: number): boolean => {
    if (taken.some(([tx, ty, tw]) => Math.abs(tx - x) < tw + halfWidth + 4 && Math.abs(ty - y) < 13)) return false;
    taken.push([x, y, halfWidth]);
    ctx.fillText(text, x, y);
    return true;
  };
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  if (timeline) {
    ctx.font = 'bold 11px sans-serif';
    ctx.globalAlpha = 0.8;
    ctx.textAlign = 'left';
    for (const lane of timeline.lanes) {
      const name = lane.workstream || scene.noWorkstreamLabel || '';
      taken.push([10 + name.length * 3.3, toY(lane.top) + 14, name.length * 3.3]);
      ctx.fillText(name, 10, toY(lane.top) + 14);
    }
    ctx.textAlign = 'center';
    ctx.font = '11px sans-serif';
  }
  const candidates = visible
    .filter((n) => !focused || focused.has(n.id))
    .sort(
      (a, b) =>
        Number(b.id === hoveredNodeId) - Number(a.id === hoveredNodeId) ||
        (b.degree || 0) - (a.degree || 0) ||
        (b.time ?? 0) - (a.time ?? 0),
    );
  ctx.globalAlpha = 0.9;
  const isBig = candidates.length > 80;
  // The notes by the square of the window they are in, to look only at those near a label
  const squares = new Map<string, GraphNode[]>();
  let biggest = 0;
  if (isBig) {
    for (const n of candidates) {
      biggest = Math.max(biggest, radiusOf(n));
      const key = `${Math.floor(toX(n.x) / SQUARE)},${Math.floor(toY(n.y) / SQUARE)}`;
      const square = squares.get(key);
      if (square) square.push(n);
      else squares.set(key, [n]);
    }
  }
  const isNoteAt = (label: GraphNode, x: number, y: number, half: number): boolean => {
    const [reachX, reachY] = [half + biggest, 5 + biggest];
    for (let row = Math.floor((y - reachY) / SQUARE); row <= Math.floor((y + reachY) / SQUARE); row++) {
      for (let column = Math.floor((x - reachX) / SQUARE); column <= Math.floor((x + reachX) / SQUARE); column++) {
        for (const other of squares.get(`${column},${row}`) || []) {
          const r = radiusOf(other);
          if (other !== label && Math.abs(toX(other.x) - x) < half + r && Math.abs(toY(other.y) - y) < 5 + r) return true;
        }
      }
    }
    return false;
  };
  let count = 0;
  for (const n of candidates.slice(0, 400)) {
    if (count >= 100) break;
    const text = n.title.length > 24 ? `${n.title.slice(0, 22)}…` : n.title;
    const half = text.length * 3;
    const x = Math.min(viewWidth - half - 4, Math.max(half + 4, toX(n.x)));
    const y = toY(n.y) + radiusOf(n) + 12;
    // In a big graph a label must not hide other notes
    if (!(isBig && isNoteAt(n, x, y - 4, half)) && label(text, x, y, half)) count++;
  }
  ctx.restore();
  return later;
}
