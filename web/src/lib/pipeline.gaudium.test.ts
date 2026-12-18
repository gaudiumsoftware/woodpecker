// Gaudium's tests for the reused workflows of a chain of partial restarts (G-005, port of
// upstream #7354). They sit beside the PR's own test file, which stays as the PR has it.
import { describe, expect, it } from 'vitest';

import type { Pipeline, PipelineStatus, PipelineWorkflow } from './api/types';
import { reusedWorkflows } from './pipeline';

function workflow(id: number, name: string, state: PipelineStatus): PipelineWorkflow {
  return { id, pipeline_id: 0, pid: id, name, state };
}

function partialRestart(number: number, workflows: PipelineWorkflow[]): Pipeline {
  return { number, parent: number - 1, partial_restart: true, workflows } as Pipeline;
}

const reusedFrom = (pipeline: Pipeline, ancestors: Pipeline[]) =>
  reusedWorkflows(pipeline, ancestors).map((r) => `${r.workflow.name}@${r.pipelineNumber}`);

describe('reusedWorkflows along a chain of partial restarts', () => {
  // #41 is the full run. #42 reruns `test` and, after a config change, `check`; #43 reruns
  // `test` again and no longer has `check` in its config.
  const full = {
    number: 41,
    workflows: [workflow(1, 'build', 'success'), workflow(2, 'check', 'success'), workflow(3, 'test', 'failure')],
  } as Pipeline;

  it('does not take a workflow from further up when its closer run did not pass', () => {
    const middle = partialRestart(42, [workflow(10, 'test', 'failure'), workflow(11, 'check', 'failure')]);
    const last = partialRestart(43, [workflow(20, 'test', 'success')]);

    expect(reusedFrom(last, [middle, full])).toEqual(['build@41']);
  });

  it('takes a workflow that passed again in a closer run once, from that run', () => {
    const middle = partialRestart(42, [workflow(10, 'test', 'failure'), workflow(11, 'check', 'success')]);
    const last = partialRestart(43, [workflow(20, 'test', 'success')]);

    expect(reusedFrom(last, [middle, full])).toEqual(['check@42', 'build@41']);
  });
});
