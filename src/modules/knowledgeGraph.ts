/**
 * Interactive Knowledge Graph Viewer (ES module migrated from `js/app-graph-view.js`).
 */

import { parseLocalDateValue } from './utils';
import {
  closeKnowledgeGraph,
  openKnowledgeGraph,
} from '../store/knowledgeGraphStore';

export interface GraphNoteInput {
  readonly path: string;
  readonly title?: string;
  readonly group_tags?: readonly string[];
  readonly workstream?: string;
  readonly major_topic_tags?: readonly string[];
  readonly topic_tags?: readonly string[];
  readonly date?: string;
  readonly created?: string;
  readonly modified?: string;
  readonly updatedAt?: number;
}

export interface GraphNode {
  id: string;
  title: string;
  group: string;
  workstream: string;
  /** All workstreams of the note; `workstream` is the first */
  workstreams?: string[];
  /** The day of the note, or `null` when it has no date */
  time?: number | null;
  degree: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface GraphLink {
  source: string;
  target: string;
  /** Set when the notes do not link to each other but share this topic */
  topic?: string;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
  workstreams?: string[];
}

interface QuadtreeCell {
  x: number;
  y: number;
  size: number;
  mass: number;
  cx: number;
  cy: number;
  body: GraphNode | null;
  children: QuadtreeCell[] | null;
}

interface GraphGlobals {
  manifest?: GraphNoteInput[];
  noteGraphIndex?: {
    forwardLinks?: Map<string, Iterable<string>> | Record<string, Iterable<string>>;
  };
  getNoteWorkstreamName?: (note: GraphNoteInput) => string;
  getKnownWorkstreamsList?: (notes?: GraphNoteInput[]) => string[];
}

function getNoteTime(note: GraphNoteInput): number | null {
  for (const value of [note.date, note.created, note.modified, note.updatedAt]) {
    const day = parseLocalDateValue(typeof value === 'number' ? new Date(value) : value);
    if (day) return day.getTime();
  }
  return null;
}

/**
 * Every topic is a thread through time: each of its notes is linked to the next one.
 * Linking all notes of a topic with each other would hide everything else.
 */
function buildTopicLinks(notes: GraphNoteInput[], nodeMap: Map<string, GraphNode>, linked: Set<string>): GraphLink[] {
  const byTopic = new Map<string, { topic: string; nodes: GraphNode[] }>();
  for (const note of notes) {
    const node = note?.path ? nodeMap.get(note.path) : undefined;
    if (!node) continue;
    const own = new Set((node.workstreams || []).map((ws) => ws.toLowerCase()));
    for (const tag of [...(note.major_topic_tags || []), ...(note.topic_tags || [])]) {
      const topic = String(tag || '').trim();
      const key = topic.toLowerCase();
      if (!key || own.has(key)) continue; // the workstream is the colour already
      own.add(key);
      if (!byTopic.has(key)) byTopic.set(key, { topic, nodes: [] });
      byTopic.get(key)!.nodes.push(node);
    }
  }
  const links: GraphLink[] = [];
  for (const { topic, nodes } of byTopic.values()) {
    nodes.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
    for (let i = 1; i < nodes.length; i++) {
      const [source, target] = [nodes[i - 1].id, nodes[i].id];
      if (linked.has(`${source}->${target}`) || linked.has(`${target}->${source}`)) continue;
      linked.add(`${source}->${target}`);
      links.push({ source, target, topic });
    }
  }
  return links;
}

function getGraphGlobals(): GraphGlobals {
  return (typeof window !== 'undefined' ? window : globalThis) as unknown as GraphGlobals;
}

export const KnowledgeGraphViewer = {
  workstreamColors: [
    '#6366f1',
    '#10b981',
    '#f59e0b',
    '#ec4899',
    '#8b5cf6',
    '#3b82f6',
    '#14b8a6',
    '#f97316',
    '#06b6d4',
    '#84cc16',
  ],

  buildGraphData(
    notesList: GraphNoteInput[] = [],
    graphIndex: GraphGlobals['noteGraphIndex'] | null = null,
  ): GraphData {
    const g = getGraphGlobals();
    const notes =
      Array.isArray(notesList) && notesList.length > 0
        ? notesList
        : Array.isArray(g.manifest)
          ? g.manifest
          : [];
    const idx = graphIndex || g.noteGraphIndex || { forwardLinks: {} };
    const forwardLinks = idx.forwardLinks || {};

    const known = typeof g.getKnownWorkstreamsList === 'function' ? g.getKnownWorkstreamsList(notes) : [];
    const spelling = new Map(known.map((ws) => [ws.toLowerCase(), ws]));
    const used = new Set<string>();

    const nodeMap = new Map<string, GraphNode>();
    notes.forEach((note) => {
      if (!note || !note.path) return;
      const name =
        typeof g.getNoteWorkstreamName === 'function'
          ? g.getNoteWorkstreamName(note)
          : note.workstream || '';
      // A note in several workstreams has them in one text, with commas
      const noteWorkstreams = String(name || '')
        .split(',')
        .map((ws) => ws.trim())
        .filter(Boolean)
        .map((ws) => {
          if (!spelling.has(ws.toLowerCase())) spelling.set(ws.toLowerCase(), ws);
          return spelling.get(ws.toLowerCase())!;
        });
      noteWorkstreams.forEach((ws) => used.add(ws));

      nodeMap.set(note.path, {
        id: note.path,
        title: note.title || note.path.split('/').pop() || 'Untitled',
        group:
          Array.isArray(note.group_tags) && note.group_tags[0] ? note.group_tags[0] : 'General',
        workstream: noteWorkstreams[0] || '',
        workstreams: noteWorkstreams,
        time: getNoteTime(note),
        degree: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 6,
      });
    });

    const links: GraphLink[] = [];
    const linkSet = new Set<string>();

    const entries =
      forwardLinks instanceof Map ? forwardLinks.entries() : Object.entries(forwardLinks);

    for (const [sourcePath, targets] of entries) {
      if (!targets) continue;
      for (const targetPath of targets) {
        if (nodeMap.has(sourcePath) && nodeMap.has(targetPath) && sourcePath !== targetPath) {
          const key = `${sourcePath}->${targetPath}`;
          if (!linkSet.has(key)) {
            linkSet.add(key);
            links.push({ source: sourcePath, target: targetPath });

            const sNode = nodeMap.get(sourcePath)!;
            const tNode = nodeMap.get(targetPath)!;
            sNode.degree = (sNode.degree || 0) + 1;
            tNode.degree = (tNode.degree || 0) + 1;
          }
        }
      }
    }

    const nodes = Array.from(nodeMap.values());
    nodes.forEach((n) => {
      n.radius = Math.min(18, Math.max(5, 5 + n.degree * 2));
    });

    links.push(...buildTopicLinks(notes, nodeMap, linkSet));

    const workstreams = [
      ...known.filter((ws) => used.has(ws)),
      ...[...used].filter((ws) => !known.includes(ws)).sort(),
    ];
    this._seedPositions(nodes, workstreams);
    return { nodes, links, workstreams };
  },

  /** Notes start in one round group per workstream, always at the same place. */
  _seedPositions(nodes: GraphNode[], workstreams: string[]): void {
    const counts = new Map<string, number>();
    const centers = this._getClusterCenters(nodes, 800, 600);
    for (const n of nodes) {
      const i = counts.get(n.workstream) || 0;
      counts.set(n.workstream, i + 1);
      const center = centers.get(n.workstream)!;
      const angle = i * 2.39996 + Math.max(0, workstreams.indexOf(n.workstream));
      n.x = center.x + Math.sqrt(i + 0.5) * 24 * Math.cos(angle);
      n.y = center.y + Math.sqrt(i + 0.5) * 24 * Math.sin(angle);
    }
  },

  /** The middle of each workstream, on an ellipse that has room for all groups. */
  _getClusterCenters(nodes: GraphNode[], width: number, height: number): Map<string, { x: number; y: number }> {
    const names = [...new Set(nodes.map((n) => n.workstream || ''))].sort();
    const ring = names.length > 1 ? 30 + Math.sqrt(nodes.length) * 24 : 0;
    return new Map(
      names.map((name, i) => {
        const angle = (i / names.length) * Math.PI * 2;
        return [name, { x: width / 2 + ring * 1.3 * Math.cos(angle), y: height / 2 + ring * 0.8 * Math.sin(angle) }];
      }),
    );
  },

  filterGraph(graphData: GraphData | null, workstream = 'all'): GraphData {
    if (!graphData) return { nodes: [], links: [] };
    if (!workstream || workstream === 'all') {
      return {
        nodes: [...graphData.nodes],
        links: [...graphData.links],
      };
    }

    const wanted = workstream.toLowerCase();
    const filteredNodes = graphData.nodes.filter((n) =>
      (n.workstreams || [n.workstream || '']).some((ws) => ws.toLowerCase() === wanted),
    );
    const nodeIds = new Set(filteredNodes.map((n) => n.id));
    const filteredLinks = graphData.links.filter(
      (l) => nodeIds.has(l.source) && nodeIds.has(l.target),
    );

    return {
      nodes: filteredNodes,
      links: filteredLinks,
    };
  },

  _buildQuadtree(nodes: GraphNode[]): QuadtreeCell {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x > maxX) maxX = n.x;
      if (n.y > maxY) maxY = n.y;
    }
    const size = Math.max(maxX - minX, maxY - minY, 1) + 2;
    const root: QuadtreeCell = {
      x: minX - 1,
      y: minY - 1,
      size,
      mass: 0,
      cx: 0,
      cy: 0,
      body: null,
      children: null,
    };

    const insert = (cell: QuadtreeCell, node: GraphNode, depth: number): void => {
      if (cell.mass === 0 && !cell.children) {
        cell.body = node;
        cell.mass = 1;
        cell.cx = node.x;
        cell.cy = node.y;
        return;
      }

      if (!cell.children) {
        if (depth >= 12) {
          const total = cell.mass + 1;
          cell.cx = (cell.cx * cell.mass + node.x) / total;
          cell.cy = (cell.cy * cell.mass + node.y) / total;
          cell.mass = total;
          cell.body = null;
          return;
        }
        const half = cell.size / 2;
        cell.children = [
          { x: cell.x, y: cell.y, size: half, mass: 0, cx: 0, cy: 0, body: null, children: null },
          {
            x: cell.x + half,
            y: cell.y,
            size: half,
            mass: 0,
            cx: 0,
            cy: 0,
            body: null,
            children: null,
          },
          {
            x: cell.x,
            y: cell.y + half,
            size: half,
            mass: 0,
            cx: 0,
            cy: 0,
            body: null,
            children: null,
          },
          {
            x: cell.x + half,
            y: cell.y + half,
            size: half,
            mass: 0,
            cx: 0,
            cy: 0,
            body: null,
            children: null,
          },
        ];
        const prev = cell.body;
        cell.body = null;
        if (prev) {
          const qIdx = (prev.y >= cell.y + half ? 2 : 0) + (prev.x >= cell.x + half ? 1 : 0);
          insert(cell.children[qIdx], prev, depth + 1);
        }
      }

      const total = cell.mass + 1;
      cell.cx = (cell.cx * cell.mass + node.x) / total;
      cell.cy = (cell.cy * cell.mass + node.y) / total;
      cell.mass = total;

      const half = cell.size / 2;
      const qIdx = (node.y >= cell.y + half ? 2 : 0) + (node.x >= cell.x + half ? 1 : 0);
      insert(cell.children[qIdx], node, depth + 1);
    };

    for (let i = 0; i < nodes.length; i++) {
      insert(root, nodes[i], 0);
    }
    return root;
  },

  stepSimulation(graphData: GraphData | null, width = 800, height = 600, alpha = 0.05): void {
    if (!graphData || !Array.isArray(graphData.nodes) || graphData.nodes.length === 0) return;
    const { nodes, links } = graphData;
    // Pull to the group and push between notes balance at about 26px from note to note
    const kRep = 22;
    const kCenter = 0.1;
    const kAtt = 0.2;
    const targetDist = 50;
    const centers = this._getClusterCenters(nodes, width, height);

    if (nodes.length <= 80) {
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy;
          const dist = Math.sqrt(distSq) || 1;

          const force = (kRep / Math.max(dist, 8)) * alpha;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;

          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }
    } else {
      const root = this._buildQuadtree(nodes);
      const theta = 0.75;
      const applyTreeRepulsion = (cell: QuadtreeCell | null, node: GraphNode): void => {
        if (!cell || cell.mass === 0) return;
        if (cell.body === node && !cell.children) return;

        const dx = cell.cx - node.x;
        const dy = cell.cy - node.y;
        const distSq = dx * dx + dy * dy;

        if (!cell.children || cell.size / (Math.sqrt(distSq) || 1) < theta) {
          const dist = Math.sqrt(distSq) || 1;
          const force = ((kRep * cell.mass) / Math.max(dist, 8)) * alpha;
          node.vx -= (dx / dist) * force;
          node.vy -= (dy / dist) * force;
          return;
        }

        for (let q = 0; q < 4; q++) {
          applyTreeRepulsion(cell.children[q], node);
        }
      };

      for (let i = 0; i < nodes.length; i++) {
        applyTreeRepulsion(root, nodes[i]);
      }
    }

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    // A note with many links must not pull all of them into one spot
    const linkCounts = new Map<string, number>();
    for (const { source, target } of links) {
      linkCounts.set(source, (linkCounts.get(source) || 0) + 1);
      linkCounts.set(target, (linkCounts.get(target) || 0) + 1);
    }
    for (let i = 0; i < links.length; i++) {
      const link = links[i];
      const a = nodeMap.get(link.source);
      const b = nodeMap.get(link.target);
      if (!a || !b) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const strength =
        (link.topic === undefined ? kAtt : kAtt / 8) / Math.max(linkCounts.get(a.id)!, linkCounts.get(b.id)!);
      const force = (dist - targetDist) * strength * alpha;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;

      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const center = centers.get(node.workstream || '')!;
      node.vx = (node.vx + (center.x - node.x) * kCenter * alpha) * 0.88;
      node.vy = (node.vy + (center.y - node.y) * kCenter * alpha) * 0.88;
      node.x += node.vx;
      node.y += node.vy;
    }
  },

  getNodeColor(workstream: string, workstreamsList: string[] = []): string {
    if (!workstream) return '#64748b';
    const idx = workstreamsList.indexOf(workstream);
    if (idx >= 0) return this.workstreamColors[idx % this.workstreamColors.length];
    return '#6366f1';
  },

  openGraphModal(): void {
    openKnowledgeGraph();
  },

  closeGraphModal(): void {
    closeKnowledgeGraph();
  },
};

export function installKnowledgeGraphViewer(): void {
  if (typeof window !== 'undefined') {
    (window as unknown as { KnowledgeGraphViewer: typeof KnowledgeGraphViewer }).KnowledgeGraphViewer =
      KnowledgeGraphViewer;
  }
}
