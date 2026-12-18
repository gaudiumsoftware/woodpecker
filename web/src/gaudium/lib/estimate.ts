import type { Pipeline, PipelineStatus, PipelineWorkflow } from '~/lib/api/types';

import { buildStepGraph } from './graph';
import type { GStep, HistoryStats, StepGraph, StepYamlIndex } from './model';
import { historyKey, isStarted } from './model';

const RUNNING: PipelineStatus[] = ['running', 'started', 'pending'];
const WAITING: PipelineStatus[] = ['pending', 'blocked'];

class NoMedian extends Error {}

/*
 * When the pipeline should finish, from the step medians along the dependency graph: a step still
 * to run ends at max(its dependencies' finish, now) + median, a running step at
 * max(started + median, now + 1), and a workflow starts after the workflows it depends on. Agent
 * queue time is not counted, because the API does not give it. Any step still to run without a
 * median means no estimate.
 */
export function estimateFinish(
  pipeline: Pipeline,
  stats: HistoryStats,
  now: number,
  yaml?: StepYamlIndex,
): number | undefined {
  const workflows = pipeline.workflows ?? [];
  if (!RUNNING.includes(pipeline.status) || workflows.length === 0) return undefined;
  const graphs = new Map(workflows.map((w) => [w.pid, buildStepGraph(w, yaml)]));
  const workflowEnd = new Map<number, number>();
  const visiting = new Set<number>();

  const medianOf = (workflow: PipelineWorkflow, step: GStep) => {
    const median = stats.get(historyKey(workflow, step))?.median;
    if (median === undefined) throw new NoMedian();
    return median;
  };

  const finishOfWorkflow = (workflow: PipelineWorkflow): number => {
    const known = workflowEnd.get(workflow.pid);
    if (known !== undefined) return known;
    if (visiting.has(workflow.pid)) return now;
    visiting.add(workflow.pid);

    const upstream = workflows.filter((w) => (workflow.depends_on ?? []).includes(w.name));
    const start = Math.max(now, ...upstream.map(finishOfWorkflow));
    const graph = graphs.get(workflow.pid) as StepGraph;
    const stepEnd = new Map<string, number>();

    const finishOfStep = (step: GStep): number => {
      const done = stepEnd.get(step.name);
      if (done !== undefined) return done;
      const active = step.state === 'running' || step.state === 'started';
      let end: number;
      if (!active && !WAITING.includes(step.state)) {
        end = step.finished ?? 0;
      } else if (active && isStarted(step)) {
        end = Math.max((step.started ?? 0) + medianOf(workflow, step), now + 1);
      } else {
        const deps = graph.edges.filter((e) => e.to === step.name).map((e) => e.from);
        const ready = deps.map((name) => {
          const dep = graph.nodes.find((n) => n.id === name);
          return dep ? finishOfStep(dep.ref as GStep) : start;
        });
        end = Math.max(start, ...ready) + medianOf(workflow, step);
      }
      stepEnd.set(step.name, end);
      return end;
    };

    const end = Math.max(workflow.finished ?? 0, ...graph.nodes.map((n) => finishOfStep(n.ref as GStep)));
    workflowEnd.set(workflow.pid, end);
    return end;
  };

  try {
    return Math.max(...workflows.map(finishOfWorkflow));
  } catch (error) {
    if (error instanceof NoMedian) return undefined;
    throw error;
  }
}
