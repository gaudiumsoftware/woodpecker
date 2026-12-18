import { encode } from 'js-base64';
import { describe, expect, it } from 'vitest';

import { StepType } from '~/lib/api/types';

import { criticalPath } from './critical-path';
import {
  blockedPipeline,
  buildPipeline,
  errorPipeline,
  failedPipeline,
  finishedPipeline,
  runningPipeline,
} from './fixtures';
import type { CriticalPath, HistoryStats } from './model';
import { indexStepBlocks } from './yaml-block';

const steps = (path: CriticalPath | undefined) =>
  path?.segments.filter((s) => s.kind === 'step').map((s) => `${s.workflow}/${s.label}`);

function median(entries: Record<string, number>): HistoryStats {
  return new Map(
    Object.entries(entries).map(([key, value]) => [
      key,
      { durations: [value], median: value, states: [], failures: 0, runs: 1 },
    ]),
  );
}

describe('criticalPath', () => {
  it('walks back from the last step through the latest dependencies and workflows', () => {
    expect(steps(criticalPath(finishedPipeline()))).toEqual([
      'build/clone',
      'build/install',
      'build/compile',
      'test/run',
      'integration/clone',
      'integration/install',
      'integration/int-13',
      'integration/report',
    ]);
  });

  it('follows the matrix variant that finished last', () => {
    const run = criticalPath(finishedPipeline())?.segments.find((s) => s.workflow === 'test');
    const pipeline = finishedPipeline();
    const shard5 = pipeline.workflows?.find((w) => w.environ?.SHARD === '5')?.children?.[0];

    expect(run?.pid).toBe(shard5?.pid);
    expect([run?.start, run?.end]).toEqual([1103, 1260]);
  });

  it('starts with the queue and covers the pipeline from creation to finish', () => {
    const path = criticalPath(finishedPipeline());
    const segments = path?.segments ?? [];

    expect(segments[0]).toMatchObject({ kind: 'queue', start: 1000, end: 1010 });
    expect([path?.start, path?.end]).toEqual([1000, 1400]);
    expect(segments.reduce((sum, s) => sum + (s.end - s.start), 0)).toBe(400);
    segments.slice(1).forEach((s, i) => expect(s.start).toBe(segments[i].end));
  });

  it('turns a gap longer than 1 s into a wait segment', () => {
    const waits = criticalPath(finishedPipeline())?.segments.filter((s) => s.kind === 'wait');

    expect(waits?.map((s) => [s.start, s.end])).toEqual([
      [1100, 1103],
      [1260, 1265],
    ]);
  });

  it('absorbs a gap of 1 s into the next step', () => {
    const pipeline = buildPipeline({ created: 1000, finished: 1031 }, [
      {
        name: 'w',
        steps: [
          { name: 'a', started: 1010, finished: 1020 },
          { name: 'b', started: 1021, finished: 1031 },
        ],
      },
    ]);
    const segments = criticalPath(pipeline)?.segments;

    expect(segments?.map((s) => s.kind)).toEqual(['queue', 'step', 'step']);
    expect(segments?.[2]).toMatchObject({ label: 'b', start: 1020, end: 1031 });
  });

  it('marks a step that took more than 1.4 times its median with the ratio', () => {
    const pipeline = buildPipeline({ created: 1000, finished: 1071 }, [
      {
        name: 'w',
        steps: [
          { name: 'a', started: 1000, finished: 1035 },
          { name: 'b', started: 1035, finished: 1071 },
        ],
      },
    ]);
    const path = criticalPath(pipeline, { stats: median({ 'w/a': 25, 'w/b': 25 }) });
    const [a, b] = path?.segments.filter((s) => s.kind === 'step') ?? [];

    expect(a.ratio).toBeUndefined();
    expect(b.ratio).toBeCloseTo(1.44);
  });

  it('has no ratio without history', () => {
    expect(criticalPath(finishedPipeline())?.segments.some((s) => s.ratio !== undefined)).toBe(false);
  });

  it('leaves services and detached steps out', () => {
    const pipeline = buildPipeline({ created: 1000, finished: 1100 }, [
      {
        name: 'w',
        steps: [
          { name: 'clone', started: 1000, finished: 1005 },
          { name: 'db', type: StepType.Service, started: 1001, finished: 1100 },
          { name: 'server', started: 1005, finished: 1099 },
          { name: 'test', started: 1006, finished: 1050 },
        ],
      },
    ]);
    const yaml = indexStepBlocks([
      { hash: 'h', name: 'w', data: encode('steps:\n  server:\n    detach: true\n  test:\n    image: alpine\n') },
    ]);

    expect(steps(criticalPath(pipeline, { yaml }))).toEqual(['w/clone', 'w/test']);
  });

  it('follows a failed pipeline up to the step that finished last', () => {
    const path = criticalPath(failedPipeline());

    expect(steps(path)?.at(-1)).toBe('test/run');
    expect(path?.end).toBe(1260);
  });

  it('is undefined for a pipeline that has not finished or has no steps', () => {
    expect(criticalPath(runningPipeline())).toBeUndefined();
    expect(criticalPath(blockedPipeline())).toBeUndefined();
    expect(criticalPath(errorPipeline())).toBeUndefined();
  });

  it('goes by the status, not by the finish time, to tell a pipeline still runs', () => {
    expect(criticalPath({ ...finishedPipeline(), status: 'running' })).toBeUndefined();
  });
});
