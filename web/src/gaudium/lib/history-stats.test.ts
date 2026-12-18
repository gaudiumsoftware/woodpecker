import { describe, expect, it } from 'vitest';

import type { Pipeline, PipelineStatus } from '~/lib/api/types';

import { buildPipeline } from './fixtures';
import { buildStats, classifyFailure, progress } from './history-stats';

interface Run {
  state: PipelineStatus;
  duration?: number;
  number?: number;
}

// One pipeline per run of `build/test`, numbered from newest (100) to oldest.
function history(runs: Run[]): Pipeline[] {
  return runs.map((run, i) => {
    const started = run.state === 'skipped' ? 0 : 2000;
    return buildPipeline({ number: run.number ?? 100 - i }, [
      {
        name: 'build',
        steps: [
          {
            name: 'test',
            state: run.state,
            started,
            finished: started > 0 ? started + (run.duration ?? 60) : 0,
          },
        ],
      },
    ]);
  });
}

const failures = (failed: number, total: number): Run[] =>
  Array.from({ length: total }, (_, i) => ({ state: i < failed ? 'failure' : 'success' }));

describe('buildStats', () => {
  it('takes the middle duration for an odd number of runs', () => {
    const stats = buildStats(
      history([
        { state: 'success', duration: 10 },
        { state: 'success', duration: 30 },
        { state: 'success', duration: 20 },
      ]),
    );

    expect(stats.get('build/test')?.median).toBe(20);
  });

  it('averages the two middle durations for an even number of runs', () => {
    const runs = [40, 10, 30, 20].map((duration): Run => ({ state: 'success', duration }));

    expect(buildStats(history(runs)).get('build/test')?.median).toBe(25);
  });

  it('uses only successful runs for the durations and the median', () => {
    const stats = buildStats(
      history([
        { state: 'failure', duration: 5 },
        { state: 'success', duration: 60 },
        { state: 'killed', duration: 900 },
        { state: 'success', duration: 80 },
      ]),
    );

    expect(stats.get('build/test')?.durations).toEqual([60, 80]);
    expect(stats.get('build/test')?.median).toBe(70);
  });

  it('has no median when no run succeeded', () => {
    const stats = buildStats(history([{ state: 'failure' }, { state: 'error' }]));

    expect(stats.get('build/test')?.median).toBeUndefined();
    expect(stats.get('build/test')?.durations).toEqual([]);
  });

  it('lists the states from the newest run to the oldest', () => {
    const runs: Run[] = [
      { state: 'success', number: 7 },
      { state: 'failure', number: 9 },
      { state: 'skipped', number: 8 },
    ];

    expect(buildStats(history(runs)).get('build/test')?.states).toEqual(['failure', 'skipped', 'success']);
  });

  it('counts failures and runs, leaving skipped runs out of the runs', () => {
    const stats = buildStats(
      history([{ state: 'failure' }, { state: 'error' }, { state: 'success' }, { state: 'skipped' }]),
    ).get('build/test');

    expect(stats?.failures).toBe(2);
    expect(stats?.runs).toBe(3);
  });

  it('keeps one entry per matrix variant', () => {
    const pipeline = buildPipeline({}, [
      { name: 'test', environ: { SHARD: '1' }, steps: [{ name: 'run', started: 10, finished: 20 }] },
      { name: 'test', environ: { SHARD: '2' }, steps: [{ name: 'run', started: 10, finished: 50 }] },
    ]);
    const stats = buildStats([pipeline]);

    expect(stats.get('test[SHARD=1]/run')?.median).toBe(10);
    expect(stats.get('test[SHARD=2]/run')?.median).toBe(40);
  });

  it('returns no entries for an empty history', () => {
    expect(buildStats([]).size).toBe(0);
  });
});

describe('classifyFailure', () => {
  it.each([
    [9, 'unstable'],
    [5, 'unstable'],
    [4, 'regression'],
    [0, 'regression'],
  ] as const)('%i failures in 20 runs is %s', (failed, expected) => {
    const stats = buildStats(history(failures(failed, 20)));

    expect(classifyFailure(stats, 'build/test')).toBe(expected);
  });

  it('is undefined without runs', () => {
    const stats = buildStats(history([{ state: 'skipped' }]));

    expect(classifyFailure(stats, 'build/test')).toBeUndefined();
    expect(classifyFailure(stats, 'build/missing')).toBeUndefined();
  });
});

describe('progress', () => {
  const stats = buildStats(history([{ state: 'success', duration: 100 }]));
  const median = stats.get('build/test');

  it('is the elapsed time over the median while running', () => {
    expect(progress({ state: 'running', started: 1000 }, median, 1050)).toBe(0.5);
  });

  it('stops at 0.99 while running past the median', () => {
    expect(progress({ state: 'running', started: 1000 }, median, 1300)).toBe(0.99);
  });

  it('is undefined without a median, before the start and after the end', () => {
    expect(progress({ state: 'running', started: 1000 }, undefined, 1050)).toBeUndefined();
    expect(progress({ state: 'running', started: 0 }, median, 1050)).toBeUndefined();
    expect(progress({ state: 'success', started: 1000 }, median, 1050)).toBeUndefined();
  });
});
