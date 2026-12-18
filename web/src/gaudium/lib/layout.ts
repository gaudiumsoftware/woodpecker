import type { Graph, GraphEdge, Layout, LayoutPosition, StepGraph } from './model';

export const NODE_WIDTH = 208;
export const NODE_HEIGHT = 40;
export const COL_GAP = 56;
export const ROW_GAP = 10;
// Room above a parallel group for its label, and below it before the next block.
export const GROUP_LABEL = 22;
export const GROUP_GAP = 10;

const DEFAULT_MAX_ROWS = 15;
const COLLAPSE_ABOVE_STEPS = 60;
const CACHE_SIZE = 50;

const cache = new Map<string, Layout>();

function hash(text: string): string {
  let h = 2166136261; // FNV-1a offset basis
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619); // FNV-1a prime
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// A block or a group label: the vertical stretch of a column a connector must not cross.
type Span = [top: number, bottom: number];
// How far a lane stays from the edge of a block, so the line does not touch its border.
const CLEARANCE = 2;

/*
 * A connector between neighbouring columns is one curve. One that skips columns would run behind
 * the blocks in between, so it takes a lane free in all of them: its own row, else the target's
 * row, else the gap nearest to halfway (the upper one on a tie), which includes the room below
 * the last block.
 */
function edgePath(
  from: LayoutPosition,
  to: LayoutPosition,
  occupied: Map<number, Span[]>,
): { path: string; lane?: number } {
  const x1 = from.x + NODE_WIDTH;
  const y1 = from.y + NODE_HEIGHT / 2;
  const x2 = to.x;
  const y2 = to.y + NODE_HEIGHT / 2;
  if (to.col - from.col <= 1) {
    const mx = (x1 + x2) / 2;
    return { path: `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}` };
  }

  const spans: Span[] = [];
  for (let col = from.col + 1; col < to.col; col++) spans.push(...(occupied.get(col) ?? []));
  const free = (y: number) => spans.every(([top, bottom]) => y < top - CLEARANCE || y > bottom + CLEARANCE);
  const halfway = (y1 + y2) / 2;
  // Every gap has a block or a label above it, so the room under each one covers them all.
  const gaps = spans
    .map(([, bottom]) => bottom + ROW_GAP / 2)
    .filter(free)
    .sort((a, b) => Math.abs(a - halfway) - Math.abs(b - halfway) || a - b);
  const lane = [y1, y2].find(free) ?? gaps[0] ?? y1;

  const xa = x1 + COL_GAP;
  const xb = x2 - COL_GAP;
  const m1 = x1 + COL_GAP / 2;
  const m2 = xb + COL_GAP / 2;
  return {
    path: `M${x1} ${y1} C${m1} ${y1} ${m1} ${lane} ${xa} ${lane} H${xb} C${m2} ${lane} ${m2} ${y2} ${x2} ${y2}`,
    lane,
  };
}

// Longest path from the roots. Nodes caught in a cycle are placed in pid order, after the
// dependencies already placed.
function depths(graph: Graph, edges: GraphEdge[]): Map<string, number> {
  const indegree = new Map(graph.nodes.map((n) => [n.id, 0]));
  const next = new Map<string, string[]>();
  const previous = new Map<string, string[]>();
  for (const { from, to } of edges) {
    indegree.set(to, (indegree.get(to) ?? 0) + 1);
    next.set(from, [...(next.get(from) ?? []), to]);
    previous.set(to, [...(previous.get(to) ?? []), from]);
  }

  const depth = new Map<string, number>();
  const queue = graph.nodes.filter((n) => indegree.get(n.id) === 0).map((n) => n.id);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    const d = depth.get(id) ?? 0;
    depth.set(id, d);
    for (const to of next.get(id) ?? []) {
      depth.set(to, Math.max(depth.get(to) ?? 0, d + 1));
      indegree.set(to, (indegree.get(to) ?? 0) - 1);
      if (indegree.get(to) === 0) queue.push(to);
    }
  }

  const placed = new Set(queue);
  for (const { id } of [...graph.nodes].sort((a, b) => a.pid - b.pid)) {
    if (placed.has(id)) continue;
    const after = (previous.get(id) ?? []).filter((p) => placed.has(p)).map((p) => (depth.get(p) ?? 0) + 1);
    depth.set(id, Math.max(0, ...after));
    placed.add(id);
  }
  return depth;
}

/*
 * Columns by dependency depth, rows by pid with parallel groups kept together. The layout reads
 * only the structure (ids, pids, edges, groups), never status or time, so a stream update returns
 * the same object and no block moves.
 */
export function layoutGraph(graph: Graph, opts: { maxRows?: number } = {}): Layout {
  const groups = 'groups' in graph ? (graph as StepGraph).groups : [];
  const steps = graph.nodes.length + ('detached' in graph ? (graph as StepGraph).detached.length : 0);
  const maxRows = steps > COLLAPSE_ABOVE_STEPS ? (opts.maxRows ?? DEFAULT_MAX_ROWS) : Infinity;

  const structure = JSON.stringify([
    graph.nodes.map((n) => [n.id, n.pid]),
    graph.edges.map((e) => [e.from, e.to]),
    groups.map((g) => g.members),
    Number.isFinite(maxRows) ? maxRows : 0,
  ]);
  const cached = cache.get(structure);
  if (cached) return cached;

  const ids = new Set(graph.nodes.map((n) => n.id));
  const edges = graph.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
  const depth = depths(graph, edges);

  const pid = new Map(graph.nodes.map((n) => [n.id, n.pid]));
  const groupOf = new Map<string, number>();
  const anchor = new Map<string, number>();
  groups.forEach((g, i) => {
    const first = Math.min(...g.members.map((m) => pid.get(m) ?? Infinity));
    for (const m of g.members) {
      groupOf.set(m, i);
      anchor.set(m, first);
    }
  });
  const order = (id: string) => [anchor.get(id) ?? pid.get(id) ?? 0, pid.get(id) ?? 0];

  const all: string[][] = [];
  for (const n of graph.nodes) {
    const d = depth.get(n.id) ?? 0;
    (all[d] ??= []).push(n.id);
  }
  const sorted = all
    .filter((c) => c.length > 0)
    .map((c) =>
      c.sort((a, b) => {
        const [ga, pa] = order(a);
        const [gb, pb] = order(b);
        return ga - gb || pa - pb;
      }),
    );

  const collapsed = new Map<number, number>();
  const columns = sorted.map((c, col) => {
    if (c.length <= maxRows) return c;
    collapsed.set(col, c.length - maxRows);
    return c.slice(0, maxRows);
  });

  const positions = new Map<string, LayoutPosition>();
  const occupied = new Map<number, Span[]>();
  let height = 0;
  columns.forEach((column, col) => {
    const x = col * (NODE_WIDTH + COL_GAP);
    const spans: Span[] = [];
    occupied.set(col, spans);
    let y = 0;
    let previous: number | undefined;
    column.forEach((id, row) => {
      const group = groupOf.get(id);
      if (group !== previous) y += group !== undefined ? GROUP_LABEL : GROUP_GAP;
      if (group !== undefined && group !== previous) spans.push([y - GROUP_LABEL, y]);
      spans.push([y, y + NODE_HEIGHT]);
      positions.set(id, { col, row, x, y });
      height = Math.max(height, y + NODE_HEIGHT + (group !== undefined ? GROUP_GAP : 0));
      y += NODE_HEIGHT + ROW_GAP;
      previous = group;
    });
  });

  const routed = edges.flatMap((e) => {
    const from = positions.get(e.from);
    const to = positions.get(e.to);
    if (!from || !to) return [];
    const { path, lane } = edgePath(from, to, occupied);
    // A lane under the last block needs room inside the drawing.
    if (lane !== undefined) height = Math.max(height, lane + ROW_GAP / 2);
    return [{ ...e, path }];
  });

  const layout: Layout = {
    key: hash(structure),
    columns,
    positions,
    edges: routed,
    collapsed,
    width: columns.length > 0 ? columns.length * NODE_WIDTH + (columns.length - 1) * COL_GAP : 0,
    height,
  };

  cache.set(structure, layout);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return layout;
}
