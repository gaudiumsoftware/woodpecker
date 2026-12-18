import { describe, expect, it } from 'vitest';

import { finishedPipeline, runningPipeline } from './fixtures';
import { buildStepGraph, buildWorkflowGraph } from './graph';
import { GROUP_LABEL, layoutGraph, NODE_HEIGHT, NODE_WIDTH, ROW_GAP } from './layout';
import type { Graph, GraphNode, GStep, StepGraph } from './model';

function node(id: string, pid: number): GraphNode {
  return { id, label: id, status: 'success', pid, ref: { name: id, pid } as GStep };
}

function graph(ids: string[], edges: Array<[string, string]>): Graph {
  return { nodes: ids.map((id, i) => node(id, i + 1)), edges: edges.map(([from, to]) => ({ from, to })) };
}

// The height at which a connector that skips columns crosses them.
function laneOf(path: string | undefined): number {
  const match = / (\d+(?:\.\d+)?) H/.exec(path ?? '');
  if (!match) throw new Error(`no lane in ${path}`);
  return Number(match[1]);
}

// a → p1..p20, then a chain of `chain` steps after p1.
function wide(chain: number): Graph {
  const ps = Array.from({ length: 20 }, (_, i) => `p${i + 1}`);
  const cs = Array.from({ length: chain }, (_, i) => `c${i + 1}`);
  return graph(
    ['a', ...ps, ...cs],
    [
      ...ps.map((p): [string, string] => ['a', p]),
      ...cs.map((c, i): [string, string] => [i === 0 ? 'p1' : cs[i - 1], c]),
    ],
  );
}

describe('layoutGraph', () => {
  it('lays the 9 workflows out in 3 columns, each node at its longest depth', () => {
    const layout = layoutGraph(buildWorkflowGraph(finishedPipeline()));

    expect(layout.columns).toEqual([
      ['lint', 'build', 'audit'],
      ['unit', 'test', 'docs', 'typecheck'],
      ['integration', 'package'],
    ]);
  });

  it('places columns left to right and rows top to bottom', () => {
    const layout = layoutGraph(buildWorkflowGraph(finishedPipeline()));
    const pos = (id: string) => layout.positions.get(id);

    expect(pos('lint')).toMatchObject({ col: 0, row: 0 });
    expect(pos('package')).toMatchObject({ col: 2, row: 1 });
    expect(pos('lint')?.x).toBe(pos('audit')?.x);
    expect(pos('build')!.y).toBeGreaterThan(pos('lint')!.y);
    expect(pos('unit')!.x).toBeGreaterThan(pos('lint')!.x);
    expect(pos('integration')!.x).toBeGreaterThan(pos('unit')!.x);
    expect(layout.width).toBeGreaterThan(pos('integration')!.x);
    expect(layout.height).toBeGreaterThan(pos('typecheck')!.y);
  });

  it('gives every edge between drawn nodes an SVG path from source to target', () => {
    const layout = layoutGraph(buildWorkflowGraph(finishedPipeline()));
    const edge = layout.edges.find((e) => e.from === 'build' && e.to === 'unit');
    const build = layout.positions.get('build')!;

    expect(layout.edges).toHaveLength(8);
    expect(edge?.path.startsWith(`M${build.x + NODE_WIDTH} `)).toBe(true);
  });

  it('returns the same layout when only statuses and times change', () => {
    const finished = layoutGraph(buildWorkflowGraph(finishedPipeline()));
    const running = layoutGraph(buildWorkflowGraph(runningPipeline()));

    expect(running.key).toBe(finished.key);
    expect(running).toBe(finished);
  });

  it('returns a different layout when the structure changes', () => {
    const before = layoutGraph(graph(['a', 'b'], [['a', 'b']]));
    const after = layoutGraph(graph(['a', 'b'], []));

    expect(after.key).not.toBe(before.key);
    expect(after.columns).toEqual([['a', 'b']]);
  });

  it('keeps the members of a parallel group next to each other', () => {
    const base = graph(
      ['clone', 'lint', 'other', 'vet', 'setup'],
      [
        ['clone', 'lint'],
        ['setup', 'other'],
        ['clone', 'vet'],
      ],
    );
    const steps: StepGraph = { ...base, groups: [{ deps: ['clone'], members: ['lint', 'vet'] }], detached: [] };

    expect(layoutGraph(steps).columns[1]).toEqual(['lint', 'vet', 'other']);
  });

  it('puts 13 parallel steps in one column', () => {
    const layout = layoutGraph(buildStepGraph(finishedPipeline().workflows!.find((w) => w.name === 'integration')!));

    expect(layout.columns.map((c) => c.length)).toEqual([1, 1, 13, 1]);
    expect(layout.collapsed.size).toBe(0);
  });

  it('hides the rows past 15 of a column when the workflow has more than 60 steps', () => {
    const layout = layoutGraph(wide(40));

    expect(layout.collapsed).toEqual(new Map([[1, 5]]));
    expect(layout.columns[1]).toHaveLength(15);
    expect(layout.positions.has('p16')).toBe(false);
    expect(layout.edges.some((e) => e.to === 'p16')).toBe(false);
  });

  it('hides nothing with 60 steps or when asked to show all', () => {
    expect(layoutGraph(wide(39)).collapsed.size).toBe(0);
    expect(layoutGraph(wide(40), { maxRows: Infinity }).collapsed.size).toBe(0);
    expect(layoutGraph(wide(40), { maxRows: Infinity }).columns[1]).toHaveLength(20);
  });

  it('survives a cycle', () => {
    const cyclic = graph(
      ['a', 'b', 'c'],
      [
        ['a', 'b'],
        ['b', 'c'],
        ['c', 'b'],
      ],
    );
    const layout = layoutGraph(cyclic);

    expect(layout.columns.flat().sort()).toEqual(['a', 'b', 'c']);
    expect(layout.columns[0]).toEqual(['a']);
  });

  it('ignores an edge from a node that is not in the graph', () => {
    const layout = layoutGraph(
      graph(
        ['a', 'b'],
        [
          ['ghost', 'a'],
          ['a', 'b'],
        ],
      ),
    );

    expect(layout.columns).toEqual([['a'], ['b']]);
    expect(layout.edges.map((e) => `${e.from}->${e.to}`)).toEqual(['a->b']);
  });

  it('keeps the depth when a missing dependency sits before a node with a higher pid', () => {
    const layout = layoutGraph(
      graph(
        ['b', 'a'],
        [
          ['a', 'b'],
          ['ghost', 'a'],
        ],
      ),
    );

    expect(layout.columns).toEqual([['a'], ['b']]);
  });

  it('returns an empty layout for an empty graph', () => {
    const layout = layoutGraph({ nodes: [], edges: [] });

    expect(layout.columns).toEqual([]);
    expect(layout.positions.size).toBe(0);
  });
  it('runs a connector that skips a column through a gap between the blocks of that column', () => {
    const layout = layoutGraph(buildWorkflowGraph(finishedPipeline()));
    const lane = laneOf(layout.edges.find((e) => e.from === 'lint' && e.to === 'package')?.path);

    for (const id of layout.columns[1]) {
      const { y } = layout.positions.get(id)!;
      expect(lane < y || lane > y + NODE_HEIGHT).toBe(true);
    }
    expect(lane).toBeGreaterThan(layout.positions.get('lint')!.y + NODE_HEIGHT / 2);
    expect(lane).toBeLessThan(layout.positions.get('package')!.y + NODE_HEIGHT / 2);
  });

  it('keeps a skipping connector on its own row when that row is free in the columns between', () => {
    const layout = layoutGraph(
      graph(
        ['r1', 'r2', 'm', 'e'],
        [
          ['r1', 'm'],
          ['m', 'e'],
          ['r2', 'e'],
        ],
      ),
    );
    const r2 = layout.positions.get('r2')!;

    expect(laneOf(layout.edges.find((e) => e.from === 'r2')?.path)).toBe(r2.y + NODE_HEIGHT / 2);
  });

  it('takes the row of the target when only that one is free', () => {
    const layout = layoutGraph(
      graph(
        ['r1', 'm', 'e0', 'e'],
        [
          ['r1', 'm'],
          ['m', 'e0'],
          ['m', 'e'],
          ['r1', 'e'],
        ],
      ),
    );
    const e = layout.positions.get('e')!;

    expect(e.row).toBe(1);
    expect(laneOf(layout.edges.find((x) => x.from === 'r1' && x.to === 'e')?.path)).toBe(e.y + NODE_HEIGHT / 2);
  });

  it('makes room below the blocks when the lane runs under the last one', () => {
    const layout = layoutGraph(
      graph(
        ['a', 'b', 'c'],
        [
          ['a', 'b'],
          ['b', 'c'],
          ['a', 'c'],
        ],
      ),
    );
    const lane = laneOf(layout.edges.find((e) => e.from === 'a' && e.to === 'c')?.path);

    expect(lane).toBeGreaterThan(layout.positions.get('b')!.y + NODE_HEIGHT);
    expect(layout.height).toBeGreaterThan(lane);
  });

  it('leaves its own block straight when the source row is free', () => {
    const layout = layoutGraph(
      graph(
        ['a', 'b', 'm', 'p', 'q', 't'],
        [
          ['a', 'm'],
          ['m', 'p'],
          ['m', 'q'],
          ['m', 't'],
          ['b', 't'],
        ],
      ),
    );
    const b = layout.positions.get('b')!;
    const t = layout.positions.get('t')!;

    expect(t.row).not.toBe(b.row);
    expect(laneOf(layout.edges.find((e) => e.from === 'b' && e.to === 't')?.path)).toBe(b.y + NODE_HEIGHT / 2);
  });

  it('takes the gap nearest to halfway when both rows are taken', () => {
    const layout = layoutGraph(
      graph(
        ['s', 'm1', 'm2', 'm3', 'm4', 't1', 't2', 't3', 'e'],
        [
          ['s', 'm1'],
          ['s', 'm2'],
          ['s', 'm3'],
          ['s', 'm4'],
          ['m1', 't1'],
          ['m1', 't2'],
          ['m1', 't3'],
          ['m1', 'e'],
          ['s', 'e'],
        ],
      ),
    );
    const m2 = layout.positions.get('m2')!;

    expect(layout.positions.get('e')!.row).toBe(3);
    expect(laneOf(layout.edges.find((x) => x.from === 's' && x.to === 'e')?.path)).toBe(
      m2.y + NODE_HEIGHT + ROW_GAP / 2,
    );
  });

  it('takes the upper of two gaps equally near to halfway', () => {
    const layout = layoutGraph(
      graph(
        ['s', 'm1', 'm2', 'm3', 't1', 't2', 'e'],
        [
          ['s', 'm1'],
          ['s', 'm2'],
          ['s', 'm3'],
          ['m1', 't1'],
          ['m1', 't2'],
          ['m1', 'e'],
          ['s', 'e'],
        ],
      ),
    );
    const m1 = layout.positions.get('m1')!;

    expect(layout.positions.get('e')!.row).toBe(2);
    expect(laneOf(layout.edges.find((x) => x.from === 's' && x.to === 'e')?.path)).toBe(
      m1.y + NODE_HEIGHT + ROW_GAP / 2,
    );
  });

  it('keeps a lane off the border of a block it passes', () => {
    const base = graph(
      ['g1', 'g2', 'm', 'z'],
      [
        ['g1', 'm'],
        ['m', 'z'],
        ['g1', 'z'],
      ],
    );
    const withGroup: StepGraph = { ...base, groups: [{ deps: [], members: ['g1', 'g2'] }], detached: [] };
    const layout = layoutGraph(withGroup);
    const m = layout.positions.get('m')!;
    const lane = laneOf(layout.edges.find((e) => e.from === 'g1' && e.to === 'z')?.path);

    // The row of g1 passes just under m: close enough to graze its border.
    expect(layout.positions.get('g1')!.y + NODE_HEIGHT / 2 - (m.y + NODE_HEIGHT)).toBeLessThanOrEqual(2);
    expect(lane).toBe(m.y + NODE_HEIGHT + ROW_GAP / 2);
  });

  it('passes a parallel group through the gap under its first block', () => {
    const base = graph(
      ['a', 'g1', 'g2', 'z'],
      [
        ['a', 'g1'],
        ['a', 'g2'],
        ['g1', 'z'],
        ['g2', 'z'],
        ['a', 'z'],
      ],
    );
    const withGroup: StepGraph = { ...base, groups: [{ deps: ['a'], members: ['g1', 'g2'] }], detached: [] };
    const layout = layoutGraph(withGroup);
    const lane = laneOf(layout.edges.find((e) => e.from === 'a' && e.to === 'z')?.path);
    const g1 = layout.positions.get('g1')!;

    expect(lane).toBe(g1.y + NODE_HEIGHT + ROW_GAP / 2);
  });

  it('keeps a skipping connector off the label of a parallel group', () => {
    // Column 1 holds group a, then b on its own, then group c, whose label sits on the row of s4.
    const base = graph(
      ['s1', 's2', 's3', 's4', 'a1', 'a2', 'b', 'c1', 'c2', 't'],
      [
        ['s1', 'a1'],
        ['s1', 'a2'],
        ['s2', 'b'],
        ['s3', 'c1'],
        ['s3', 'c2'],
        ['a1', 't'],
        ['s4', 't'],
      ],
    );
    const withGroups: StepGraph = {
      ...base,
      groups: [
        { deps: [], members: ['s1', 's2', 's3', 's4'] },
        { deps: ['s1'], members: ['a1', 'a2'] },
        { deps: ['s3'], members: ['c1', 'c2'] },
      ],
      detached: [],
    };
    const layout = layoutGraph(withGroups);
    const row = layout.positions.get('s4')!.y + NODE_HEIGHT / 2;
    const c1 = layout.positions.get('c1')!;
    const lane = laneOf(layout.edges.find((e) => e.from === 's4' && e.to === 't')?.path);

    expect(row).toBeGreaterThan(c1.y - GROUP_LABEL);
    expect(row).toBeLessThan(c1.y);
    expect(lane).not.toBe(row);
    expect(lane < c1.y - GROUP_LABEL || lane > c1.y + NODE_HEIGHT).toBe(true);
  });

  it('keeps clear of the blocks in every column it skips', () => {
    const layout = layoutGraph(
      graph(
        ['a', 'b', 'm1', 'm2', 'm3', 't'],
        [
          ['a', 'm1'],
          ['m1', 'm2'],
          ['m1', 'm3'],
          ['m2', 't'],
          ['b', 't'],
        ],
      ),
    );
    const b = layout.positions.get('b')!;
    const m3 = layout.positions.get('m3')!;
    const lane = laneOf(layout.edges.find((e) => e.from === 'b' && e.to === 't')?.path);

    // The row of b is free in the first column skipped, not in the second.
    expect(m3.row).toBe(b.row);
    expect(lane < m3.y || lane > m3.y + NODE_HEIGHT).toBe(true);
  });
});
