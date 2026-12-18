import { describe, expect, it } from 'vitest';

import { estimateFinish } from './estimate';
import { buildPipeline, failedPipeline, finishedPipeline, RUNNING_NOW, runningPipeline } from './fixtures';
import type { HistoryStats } from './model';

function medians(entries: Record<string, number>): HistoryStats {
  return new Map(
    Object.entries(entries).map(([key, value]) => [
      key,
      { durations: [value], median: value, states: [], failures: 0, runs: 1 },
    ]),
  );
}

// Medians for every step of runningPipeline() that has not finished.
function runningMedians(): Record<string, number> {
  const ints = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`integration/int-${i + 1}`, 25 + 5 * i]));
  return {
    'unit/unit': 50,
    'test[SHARD=5]/run': 157,
    'integration/clone': 5,
    'integration/install': 30,
    ...ints,
    'integration/report': 15,
  };
}

describe('estimateFinish', () => {
  it('predicts the latest finish along the dependency graph', () => {
    // integration waits for test SHARD=5 (1103 + 157 = 1260), then clone 5, install 30,
    // int-13 85 and report 15: 1260 + 135 = 1395.
    expect(estimateFinish(runningPipeline(), medians(runningMedians()), RUNNING_NOW)).toBe(1395);
  });

  it('pushes a step running past its median to after now', () => {
    const pipeline = buildPipeline({ status: 'running', finished: 0 }, [
      {
        name: 'w',
        state: 'running',
        steps: [
          { name: 'a', state: 'running', started: 1000 },
          { name: 'b', state: 'pending' },
        ],
      },
    ]);

    expect(estimateFinish(pipeline, medians({ 'w/a': 10 }), 1100)).toBeUndefined();
    expect(estimateFinish(pipeline, medians({ 'w/a': 10, 'w/b': 20 }), 1100)).toBe(1121);
  });

  it('starts a pending step at now when its dependencies finished before', () => {
    const pipeline = buildPipeline({ status: 'running', finished: 0 }, [
      { name: 'done', steps: [{ name: 'a', started: 1000, finished: 1010 }] },
      { name: 'next', state: 'pending', depends_on: ['done'], steps: [{ name: 'b', state: 'pending' }] },
    ]);

    expect(estimateFinish(pipeline, medians({ 'next/b': 20 }), 1100)).toBe(1120);
  });

  it('waits for the upstream workflow that finishes last', () => {
    const pipeline = buildPipeline({ status: 'running', finished: 0 }, [
      { name: 'fast', state: 'running', steps: [{ name: 'a', state: 'running', started: 1000 }] },
      { name: 'slow', state: 'running', steps: [{ name: 'a', state: 'running', started: 1000 }] },
      { name: 'last', state: 'pending', depends_on: ['fast', 'slow'], steps: [{ name: 'b', state: 'pending' }] },
    ]);
    const stats = medians({ 'fast/a': 20, 'slow/a': 200, 'last/b': 10 });

    expect(estimateFinish(pipeline, stats, 1010)).toBe(1210);
  });

  it('is undefined when a step still to run has no median', () => {
    const stats = medians(runningMedians());
    stats.delete('integration/report');

    expect(estimateFinish(runningPipeline(), stats, RUNNING_NOW)).toBeUndefined();
  });

  it('is undefined for a finished pipeline', () => {
    expect(estimateFinish(finishedPipeline(), medians({}), 2000)).toBeUndefined();
    expect(estimateFinish(failedPipeline(), medians({}), 2000)).toBeUndefined();
  });

  it('needs no median for services or for steps that already finished', () => {
    const pipeline = runningPipeline();

    expect(estimateFinish(pipeline, medians(runningMedians()), RUNNING_NOW)).toBeDefined();
    expect(runningMedians()).not.toHaveProperty('integration/postgres');
    expect(runningMedians()).not.toHaveProperty('build/compile');
  });
});
