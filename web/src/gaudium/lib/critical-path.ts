import type { Pipeline, PipelineStatus, PipelineWorkflow } from '~/lib/api/types';

import { buildStepGraph } from './graph';
import type { CriticalPath, CriticalSegment, GStep, HistoryStats, StepGraph, StepYamlIndex } from './model';
import { historyKey, isStarted } from './model';

const NOT_FINISHED: PipelineStatus[] = ['pending', 'running', 'started', 'blocked'];
const WAIT_THRESHOLD = 1;
const SLOW_RATIO = 1.4;

interface Run {
  workflow: PipelineWorkflow;
  graph: StepGraph;
}

interface Hop {
  run: Run;
  step: GStep;
}

const ran = (step: GStep) => isStarted(step) && (step.finished ?? 0) > 0;
const finishedAt = (step: GStep) => step.finished ?? 0;

function latest(hops: Hop[]): Hop | undefined {
  return hops.reduce<Hop | undefined>(
    (best, hop) => (!best || finishedAt(hop.step) > finishedAt(best.step) ? hop : best),
    undefined,
  );
}

function stepsOf(run: Run): Hop[] {
  return run.graph.nodes.map((n) => ({ run, step: n.ref as GStep })).filter((hop) => ran(hop.step));
}

/*
 * Where the time went, for a finished pipeline: from the step that finished last, walk back to the
 * dependency that finished last; at the first step of a workflow, continue in the workflow it
 * depends on that finished last. Services and detached steps are not part of the chain.
 */
export function criticalPath(
  pipeline: Pipeline,
  options: { stats?: HistoryStats; yaml?: StepYamlIndex } = {},
): CriticalPath | undefined {
  if (NOT_FINISHED.includes(pipeline.status) || !(pipeline.finished > 0)) return undefined;

  const runs: Run[] = (pipeline.workflows ?? []).map((workflow) => ({
    workflow,
    graph: buildStepGraph(workflow, options.yaml),
  }));
  let hop = latest(runs.flatMap(stepsOf));
  if (!hop) return undefined;

  const chain: Hop[] = [];
  const seen = new Set<number>();
  while (hop && !seen.has(hop.step.pid)) {
    seen.add(hop.step.pid);
    chain.unshift(hop);
    const { run, step } = hop;
    const deps = run.graph.edges.filter((e) => e.to === step.name).map((e) => e.from);
    const inWorkflow = stepsOf(run).filter((h) => deps.includes(h.step.name));
    if (inWorkflow.length > 0) {
      hop = latest(inWorkflow);
      continue;
    }
    const upstream = runs.filter((r) => (run.workflow.depends_on ?? []).includes(r.workflow.name));
    hop = latest(upstream.flatMap(stepsOf));
  }

  const segments: CriticalSegment[] = [];
  let at = pipeline.created;
  const push = (segment: CriticalSegment) => {
    segments.push(segment);
    at = segment.end;
  };

  push({ kind: 'queue', label: '', start: at, end: Math.max(at, chain[0].step.started ?? at) });
  for (const { run, step } of chain) {
    const started = step.started ?? at;
    if (started - at > WAIT_THRESHOLD) push({ kind: 'wait', label: '', start: at, end: started });

    const duration = finishedAt(step) - started;
    const median = options.stats?.get(historyKey(run.workflow, step))?.median;
    const ratio = median !== undefined && median > 0 && duration > SLOW_RATIO * median ? duration / median : undefined;
    push({
      kind: 'step',
      label: step.name,
      start: at,
      end: Math.max(at, finishedAt(step)),
      workflow: run.workflow.name,
      pid: step.pid,
      ...(ratio !== undefined ? { ratio } : {}),
    });
  }

  const end = Math.max(at, pipeline.finished);
  if (end - at > WAIT_THRESHOLD) push({ kind: 'wait', label: '', start: at, end });
  else segments[segments.length - 1].end = end;

  return { start: pipeline.created, end, segments };
}
