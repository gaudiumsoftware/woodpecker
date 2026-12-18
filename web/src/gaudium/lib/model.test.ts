import { describe, expect, it } from 'vitest';

import type { PipelineStatus } from '~/lib/api/types';

import { finishedPipeline } from './fixtures';
import { aggregateStatus, historyKey, isStarted, stepDeps } from './model';

describe('aggregateStatus', () => {
  it.each<[PipelineStatus[], PipelineStatus]>([
    [['success', 'failure', 'running'], 'running'],
    [['success', 'started'], 'running'],
    [['failure', 'pending'], 'pending'],
    [['error', 'blocked'], 'blocked'],
    [['failure', 'error'], 'error'],
    [['killed', 'failure'], 'failure'],
    [['canceled', 'killed'], 'killed'],
    [['declined', 'canceled'], 'canceled'],
    [['success', 'declined'], 'declined'],
    [['skipped', 'success'], 'success'],
    [['skipped', 'skipped'], 'skipped'],
  ])('%j aggregates to %s', (states, expected) => {
    expect(aggregateStatus(states)).toBe(expected);
  });
});

describe('isStarted', () => {
  it('treats started 0 or missing as not started', () => {
    expect(isStarted({ started: 0 })).toBe(false);
    expect(isStarted({})).toBe(false);
    expect(isStarted({ started: 1010 })).toBe(true);
  });
});

describe('historyKey', () => {
  it('tells matrix variants apart by their environ', () => {
    const one = historyKey({ name: 'test', environ: { SHARD: '1', OS: 'linux' } }, { name: 'run' });
    const two = historyKey({ name: 'test', environ: { SHARD: '2', OS: 'linux' } }, { name: 'run' });
    const reordered = historyKey({ name: 'test', environ: { OS: 'linux', SHARD: '1' } }, { name: 'run' });

    expect(one).not.toBe(two);
    expect(reordered).toBe(one);
  });

  it('keeps steps of different workflows apart', () => {
    expect(historyKey({ name: 'build' }, { name: 'clone' })).not.toBe(historyKey({ name: 'lint' }, { name: 'clone' }));
  });
});

describe('stepDeps', () => {
  it('reads the depends_on the server sends for a step', () => {
    const integration = finishedPipeline().workflows!.find((w) => w.name === 'integration')!;
    const step = (name: string) => integration.children!.find((s) => s.name === name)!;

    expect(stepDeps(step('install'))).toEqual(['clone']);
    expect(stepDeps(step('clone'))).toBeUndefined();
  });
});

describe('fixtures', () => {
  it('describe a pipeline with 9 workflows, a matrix of 5, 35 steps and 13 parallel steps', () => {
    const workflows = finishedPipeline().workflows!;
    const steps = workflows.flatMap((w) => w.children ?? []);
    const integration = workflows.find((w) => w.name === 'integration')!;

    expect(new Set(workflows.map((w) => w.name)).size).toBe(9);
    expect(workflows.filter((w) => w.name === 'test')).toHaveLength(5);
    expect(steps).toHaveLength(35);
    expect(integration.children!.filter((s) => stepDeps(s)?.join() === 'install')).toHaveLength(13);
  });
});
