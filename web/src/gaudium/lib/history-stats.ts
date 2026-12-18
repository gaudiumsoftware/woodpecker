import type { Pipeline, PipelineStatus } from '~/lib/api/types';

import type { HistoryStats, StepHistory } from './model';
import { historyKey, isStarted } from './model';

const RAN: PipelineStatus[] = ['success', 'failure', 'error', 'killed'];
const FAILED: PipelineStatus[] = ['failure', 'error'];
const UNSTABLE_RATIO = 0.25;
const MAX_PROGRESS = 0.99;

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// Per step (by historyKey): durations of the successful runs, their median, the states from the
// newest run to the oldest, and how many runs failed.
export function buildStats(history: Pipeline[]): HistoryStats {
  const stats: HistoryStats = new Map();
  const newestFirst = [...history].sort((a, b) => b.number - a.number);

  for (const pipeline of newestFirst) {
    for (const workflow of pipeline.workflows ?? []) {
      for (const step of workflow.children ?? []) {
        const key = historyKey(workflow, step);
        const entry: StepHistory = stats.get(key) ?? { durations: [], states: [], failures: 0, runs: 0 };
        entry.states.push(step.state);
        if (RAN.includes(step.state)) entry.runs++;
        if (FAILED.includes(step.state)) entry.failures++;
        if (step.state === 'success' && isStarted(step) && (step.finished ?? 0) >= (step.started ?? 0)) {
          entry.durations.push((step.finished ?? 0) - (step.started ?? 0));
        }
        stats.set(key, entry);
      }
    }
  }

  for (const entry of stats.values()) entry.median = median(entry.durations);
  return stats;
}

// At least 25% of the runs failed: unstable. Below that: probable regression.
export function classifyFailure(stats: HistoryStats, key: string): 'unstable' | 'regression' | undefined {
  const entry = stats.get(key);
  if (!entry || entry.runs === 0) return undefined;
  return entry.failures / entry.runs >= UNSTABLE_RATIO ? 'unstable' : 'regression';
}

// Elapsed time over the median while the step runs, held below 1 until it finishes.
export function progress(
  step: { state: PipelineStatus; started?: number },
  history: StepHistory | undefined,
  now: number,
): number | undefined {
  const running = step.state === 'running' || step.state === 'started';
  if (!running || !isStarted(step) || history?.median === undefined || history.median <= 0) return undefined;
  return Math.min(MAX_PROGRESS, Math.max(0, (now - (step.started ?? 0)) / history.median));
}
