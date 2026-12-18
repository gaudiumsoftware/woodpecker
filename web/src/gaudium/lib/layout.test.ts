import { describe, expect, it } from 'vitest';

import { finishedPipeline, runningPipeline } from './fixtures';
import { buildStepGraph, buildWorkflowGraph } from './graph';
import { layoutGraph, NODE_WIDTH } from './layout';
import type { Graph, GraphNode, GStep, StepGraph } from './model';

function node(id: string, pid: number): GraphNode {
  return { id, label: id, status: 'success', pid, ref: { name: id, pid } as GStep };
}

function graph(ids: string[], edges: Array<[string, string]>): Graph {
  return { nodes: ids.map((id, i) => node(id, i + 1)), edges: edges.map(([from, to]) => ({ from, to })) };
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
});
