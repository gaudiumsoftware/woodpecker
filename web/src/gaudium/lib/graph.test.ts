import { encode } from 'js-base64';
import { describe, expect, it } from 'vitest';

import type { PipelineWorkflow } from '~/lib/api/types';
import { StepType } from '~/lib/api/types';
import { reusedWorkflows } from '~/lib/pipeline';

import {
  buildPipeline,
  errorPipeline,
  failedPipeline,
  finishedPipeline,
  partialRestartPipeline,
  runningPipeline,
} from './fixtures';
import { buildStepGraph, buildWorkflowGraph } from './graph';
import type { Graph } from './model';
import { workflowKey } from './model';
import { indexStepBlocks } from './yaml-block';

const edgeSet = (graph: Graph) => graph.edges.map((e) => `${e.from}->${e.to}`).sort();

function workflow(pipeline: ReturnType<typeof finishedPipeline>, name: string): PipelineWorkflow {
  const found = pipeline.workflows?.find((w) => w.name === name);
  if (!found) throw new Error(`no workflow ${name}`);
  return found;
}

describe('buildWorkflowGraph', () => {
  it('turns the 9 workflows into 9 nodes, in pid order, with the depends_on edges', () => {
    const graph = buildWorkflowGraph(finishedPipeline());

    expect(graph.nodes.map((n) => n.id)).toEqual([
      'lint',
      'build',
      'audit',
      'unit',
      'test',
      'docs',
      'typecheck',
      'integration',
      'package',
    ]);
    expect(edgeSet(graph)).toEqual(
      [
        'build->unit',
        'build->test',
        'build->docs',
        'build->typecheck',
        'unit->integration',
        'test->integration',
        'lint->package',
        'typecheck->package',
      ].sort(),
    );
  });

  it('groups a matrix of 5 into one node with 5 variants', () => {
    const test = buildWorkflowGraph(finishedPipeline()).nodes.find((n) => n.id === 'test');

    expect(test?.variants).toHaveLength(5);
    expect(test?.variants?.map((v) => v.environ?.SHARD)).toEqual(['1', '2', '3', '4', '5']);
    expect(test?.status).toBe('success');
    expect(test?.started).toBe(1102);
    expect(test?.finished).toBe(1260);
  });

  it('aggregates the matrix status from its variants', () => {
    const failed = buildWorkflowGraph(failedPipeline()).nodes.find((n) => n.id === 'test');
    const running = buildWorkflowGraph(runningPipeline()).nodes.find((n) => n.id === 'test');

    expect(failed?.status).toBe('failure');
    expect(running?.status).toBe('running');
    expect(running?.finished).toBeUndefined();
  });

  it('leaves variants out of plain workflows', () => {
    const build = buildWorkflowGraph(finishedPipeline()).nodes.find((n) => n.id === 'build');

    expect(build?.variants).toBeUndefined();
    expect(build?.ref).toMatchObject({ name: 'build', pid: 4 });
  });

  it('keeps a skipped workflow skipped', () => {
    const integration = buildWorkflowGraph(failedPipeline()).nodes.find((n) => n.id === 'integration');

    expect(integration?.status).toBe('skipped');
  });

  it('drops a depends_on name that is not in the pipeline', () => {
    const pipeline = buildPipeline({}, [
      { name: 'build', steps: [] },
      { name: 'deploy', depends_on: ['build', 'ghost'], steps: [] },
    ]);
    const graph = buildWorkflowGraph(pipeline);

    expect(edgeSet(graph)).toEqual(['build->deploy']);
    expect(graph.nodes.map((n) => n.id)).toEqual(['build', 'deploy']);
  });

  it('returns an empty graph for a pipeline without workflows', () => {
    expect(buildWorkflowGraph(errorPipeline())).toEqual({ nodes: [], edges: [] });
  });
});

describe('buildWorkflowGraph with a partial restart', () => {
  const pipeline = partialRestartPipeline();
  const reused = reusedWorkflows(pipeline, [failedPipeline()]);
  const graph = buildWorkflowGraph(pipeline, reused);
  const node = (id: string) => graph.nodes.find((n) => n.id === id);

  it('adds each reused workflow as a block marked as passed in #41, with the edges to its dependents', () => {
    expect(graph.nodes.map((n) => n.id).sort()).toEqual(
      ['lint', 'build', 'audit', 'unit', 'test', 'docs', 'typecheck', 'integration', 'package'].sort(),
    );
    expect(node('build')).toMatchObject({ reusedFrom: 41, status: 'success' });
    expect(node('package')?.reusedFrom).toBe(41);
    expect(node('unit')?.reusedFrom).toBeUndefined();
    expect(node('integration')?.reusedFrom).toBeUndefined();
    expect(edgeSet(graph)).toEqual(
      [
        'build->unit',
        'build->test',
        'build->docs',
        'build->typecheck',
        'unit->integration',
        'test->integration',
        'lint->package',
        'typecheck->package',
      ].sort(),
    );
  });

  it('keeps the rerun variant and the reused variants of a matrix in one block, timed by the run', () => {
    const test = node('test');

    expect(test?.reusedFrom).toBeUndefined();
    expect(test?.variants?.map((v) => [v.environ?.SHARD, v.reusedFrom])).toEqual([
      ['3', undefined],
      ['1', 41],
      ['2', 41],
      ['4', 41],
      ['5', 41],
    ]);
    expect(test?.started).toBe(2010);
    expect(test?.finished).toBe(2040);
  });

  it('times a block that only has reused variants by the run it passed in', () => {
    expect(node('build')).toMatchObject({ started: 1010, finished: 1100 });
  });

  it('tells a reused workflow from a rerun one with the same pid', () => {
    const lint = reused.find((r) => r.workflow.name === 'lint')!;
    const unit = pipeline.workflows![0];

    expect(lint.workflow.pid).toBe(unit.pid);
    expect(workflowKey({ ...lint.workflow, reusedFrom: lint.pipelineNumber })).not.toBe(workflowKey(unit));
  });
});

describe('buildStepGraph', () => {
  it('chains steps by pid when no step declares depends_on', () => {
    const graph = buildStepGraph(workflow(finishedPipeline(), 'build'));

    expect(graph.nodes.map((n) => n.id)).toEqual(['clone', 'install', 'compile']);
    expect(edgeSet(graph)).toEqual(['clone->install', 'install->compile']);
    expect(graph.groups).toEqual([]);
    expect(graph.detached).toEqual([]);
  });

  it('uses the declared edges and groups the 13 steps that share their dependencies', () => {
    const graph = buildStepGraph(workflow(finishedPipeline(), 'integration'));
    const ints = Array.from({ length: 13 }, (_, i) => `int-${i + 1}`);

    expect(edgeSet(graph)).toEqual(
      ['clone->install', ...ints.map((s) => `install->${s}`), ...ints.map((s) => `${s}->report`)].sort(),
    );
    expect(graph.groups).toEqual([{ deps: ['install'], members: ints }]);
  });

  it('keeps services out of the nodes and edges', () => {
    const graph = buildStepGraph(workflow(finishedPipeline(), 'integration'));

    expect(graph.detached.map((n) => n.id)).toEqual(['postgres']);
    expect(graph.nodes.map((n) => n.id)).not.toContain('postgres');
    expect(graph.edges.some((e) => e.from === 'postgres' || e.to === 'postgres')).toBe(false);
  });

  it('keeps a `detach: true` step out of the chain', () => {
    const pipeline = buildPipeline({}, [
      { name: 'e2e', steps: [{ name: 'clone' }, { name: 'server' }, { name: 'cypress' }] },
    ]);
    const yaml = indexStepBlocks([
      {
        hash: 'h',
        name: 'e2e',
        data: encode('steps:\n  server:\n    image: nginx\n    detach: true\n  cypress:\n    image: cypress\n'),
      },
    ]);
    const graph = buildStepGraph(workflow(pipeline, 'e2e'), yaml);

    expect(graph.detached.map((n) => n.id)).toEqual(['server']);
    expect(edgeSet(graph)).toEqual(['clone->cypress']);
  });

  it('treats every step as part of the chain without the YAML', () => {
    const pipeline = buildPipeline({}, [
      { name: 'e2e', steps: [{ name: 'clone' }, { name: 'server' }, { name: 'cypress' }] },
    ]);
    const graph = buildStepGraph(workflow(pipeline, 'e2e'));

    expect(graph.detached).toEqual([]);
    expect(edgeSet(graph)).toEqual(['clone->server', 'server->cypress']);
  });

  it('drops a depends_on name that does not exist and an edge from a service', () => {
    const pipeline = buildPipeline({}, [
      {
        name: 'app',
        steps: [
          { name: 'clone' },
          { name: 'redis', type: StepType.Service },
          { name: 'build', depends_on: ['clone'] },
          { name: 'test', depends_on: ['build', 'ghost', 'redis'] },
        ],
      },
    ]);
    const graph = buildStepGraph(workflow(pipeline, 'app'));

    expect(edgeSet(graph)).toEqual(['build->test', 'clone->build']);
    expect(graph.nodes.map((n) => n.id)).toEqual(['clone', 'build', 'test']);
  });

  it('starts a step without dependencies after the clone when other steps declare them', () => {
    const pipeline = buildPipeline({}, [
      {
        name: 'app',
        steps: [{ name: 'clone' }, { name: 'lint' }, { name: 'vet' }, { name: 'report', depends_on: ['lint', 'vet'] }],
      },
    ]);
    const graph = buildStepGraph(workflow(pipeline, 'app'));

    expect(edgeSet(graph)).toEqual(['clone->lint', 'clone->vet', 'lint->report', 'vet->report']);
    expect(graph.groups).toEqual([{ deps: ['clone'], members: ['lint', 'vet'] }]);
  });

  it('keeps each step status, skipped included', () => {
    const failed = failedPipeline();
    const unit = buildStepGraph(workflow(failed, 'unit'));
    const integration = buildStepGraph(workflow(failed, 'integration'));

    expect(unit.nodes.map((n) => [n.id, n.status])).toEqual([
      ['clone', 'success'],
      ['install', 'success'],
      ['unit', 'failure'],
    ]);
    expect(new Set(integration.nodes.map((n) => n.status))).toEqual(new Set(['skipped']));
  });
});
