// Gaudium's tests for loading the restart chain (G-005, port of upstream #7354).
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import type { EffectScope } from 'vue';

import useReusedWorkflows from '~/compositions/useReusedWorkflows';
import { buildPipeline } from '~/gaudium/lib/fixtures';
import type { Pipeline, PipelineStatus } from '~/lib/api/types';

const getPipeline = vi.fn<(repoId: number, number: number) => Promise<Pipeline>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getPipeline }) }));

const workflow = (name: string, state: PipelineStatus = 'success') => ({ name, state, steps: [{ name }] });

// #41 ran in full; #42 reran b and c, and c failed again; #43 reran only c.
const p41 = () =>
  buildPipeline({ number: 41, status: 'failure' }, [workflow('a'), workflow('b', 'failure'), workflow('c', 'failure')]);
const p42 = () =>
  buildPipeline({ number: 42, parent: 41, partial_restart: true, status: 'failure' }, [
    workflow('b'),
    workflow('c', 'failure'),
  ]);
const p43 = () => buildPipeline({ number: 43, parent: 42, partial_restart: true, status: 'success' }, [workflow('c')]);

let scope: EffectScope;
function load(pipeline: Pipeline) {
  scope = effectScope();
  const reused = scope.run(() => useReusedWorkflows(ref(7), ref(pipeline)))!;
  return () => reused.value.map(({ workflow: w, pipelineNumber }) => `${w.name}@${pipelineNumber}`);
}

beforeEach(() => {
  getPipeline.mockReset();
});

afterEach(() => {
  scope.stop();
});

describe('useReusedWorkflows', () => {
  it('follows a chain of partial restarts up to the pipeline that ran in full', async () => {
    getPipeline.mockImplementation(async (_repoId, number) => ({ 42: p42(), 41: p41() })[number]!);
    const reused = load(p43());
    await flushPromises();

    expect(getPipeline.mock.calls).toEqual([
      [7, 42],
      [7, 41],
    ]);
    expect(reused()).toEqual(['b@42', 'a@41']);
  });

  it('keeps the pipelines it loaded when one further up cannot be loaded', async () => {
    getPipeline.mockImplementation(async (_repoId, number) => {
      if (number === 42) return p42();
      throw new Error('gone');
    });
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reused = load(p43());
    await flushPromises();
    errorLog.mockRestore();

    expect(reused()).toEqual(['b@42']);
  });

  // The page stays mounted when it moves to another pipeline, e.g. to the one a restart created.
  it('loads the chain of the pipeline it switches to', async () => {
    getPipeline.mockImplementation(async (_repoId, number) => ({ 42: p42(), 41: p41() })[number]!);
    const pipeline = ref(p41());
    scope = effectScope();
    const reused = scope.run(() => useReusedWorkflows(ref(7), pipeline))!;
    await flushPromises();
    expect(reused.value).toEqual([]);

    pipeline.value = p43();
    await flushPromises();

    expect(getPipeline.mock.calls).toEqual([
      [7, 42],
      [7, 41],
    ]);
    expect(reused.value.map(({ workflow: w, pipelineNumber }) => `${w.name}@${pipelineNumber}`)).toEqual([
      'b@42',
      'a@41',
    ]);
  });

  it('loads nothing for a pipeline that ran in full', async () => {
    const reused = load(p41());
    await flushPromises();

    expect(getPipeline).not.toHaveBeenCalled();
    expect(reused()).toEqual([]);
  });
});
