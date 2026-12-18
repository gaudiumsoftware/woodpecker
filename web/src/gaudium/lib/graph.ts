import type { Pipeline, PipelineWorkflow } from '~/lib/api/types';
import { StepType } from '~/lib/api/types';
import type { ReusedWorkflow } from '~/lib/pipeline';

import type {
  GraphEdge,
  GraphNode,
  GStep,
  GWorkflow,
  ParallelGroup,
  StepGraph,
  StepYamlIndex,
  WorkflowGraph,
} from './model';
import { aggregateStatus, isStarted, stepDeps } from './model';
import { stepBlock } from './yaml-block';

const byPid = <T extends { pid: number }>(a: T, b: T) => a.pid - b.pid;

function edgesFrom(deps: Map<string, string[]>, known: Set<string>): GraphEdge[] {
  const edges: GraphEdge[] = [];
  for (const [to, names] of deps) {
    for (const from of new Set(names)) {
      if (known.has(from) && from !== to) edges.push({ from, to });
    }
  }
  return edges;
}

function workflowNode(variants: GWorkflow[]): GraphNode {
  const [first] = variants;
  // Times from another pipeline would stretch the block, so a block that ran is timed by its run.
  const ran = variants.filter((w) => w.reusedFrom === undefined);
  const timed = ran.length > 0 ? ran : variants;
  const started = timed.filter(isStarted).map((w) => w.started ?? 0);
  const finished = timed.map((w) => w.finished ?? 0);
  return {
    id: first.name,
    label: first.name,
    status: aggregateStatus(variants.map((w) => w.state)),
    started: started.length > 0 ? Math.min(...started) : undefined,
    finished: finished.every((f) => f > 0) ? Math.max(...finished) : undefined,
    pid: first.pid,
    variants: variants.length > 1 || Object.keys(first.environ ?? {}).length > 0 ? variants : undefined,
    ref: first,
    ...(ran.length === 0 ? { reusedFrom: first.reusedFrom } : {}),
  };
}

/*
 * One node per workflow; the variants of a matrix (same name, non-empty environ) share one node.
 * A partial restart only holds the workflows it ran again: the ones it reused join after them,
 * so the edges to them show.
 */
export function buildWorkflowGraph(pipeline: Pipeline, reused: ReusedWorkflow[] = []): WorkflowGraph {
  const taken: GWorkflow[] = reused.map(({ workflow, pipelineNumber }) => ({
    ...workflow,
    reusedFrom: pipelineNumber,
  }));
  const groups = new Map<string, GWorkflow[]>();
  for (const workflow of [...[...(pipeline.workflows ?? [])].sort(byPid), ...taken]) {
    groups.set(workflow.name, [...(groups.get(workflow.name) ?? []), workflow]);
  }

  const nodes = [...groups.values()].map(workflowNode);
  const deps = new Map([...groups].map(([name, variants]) => [name, variants.flatMap((w) => w.depends_on ?? [])]));
  return { nodes, edges: edgesFrom(deps, new Set(groups.keys())) };
}

export function stepNode(step: GStep): GraphNode {
  return {
    id: step.name,
    label: step.name,
    status: step.state,
    started: step.started,
    finished: step.finished,
    pid: step.pid,
    ref: step,
  };
}

function isDetached(workflow: PipelineWorkflow, step: GStep, yaml?: StepYamlIndex): boolean {
  if (step.type === StepType.Service) return true;
  return yaml ? (stepBlock(yaml, workflow.name, step.name)?.detached ?? false) : false;
}

/*
 * Same order as the compiler (pipeline/frontend/yaml/compiler): the clone steps run first, then
 * the steps. When any step declares depends_on, the steps follow the declared edges and a step
 * without one starts right after the clone; otherwise each step waits for the one before it.
 */
export function buildStepGraph(workflow: PipelineWorkflow, yaml?: StepYamlIndex): StepGraph {
  const steps = [...(workflow.children ?? [])].sort(byPid) as GStep[];
  const detached = steps.filter((s) => isDetached(workflow, s, yaml));
  const main = steps.filter((s) => !detached.includes(s));
  const known = new Set(main.map((s) => s.name));
  const dag = main.some((s) => (stepDeps(s) ?? []).length > 0);

  const deps = new Map<string, string[]>();
  let lastClone: string | undefined;
  main.forEach((step, i) => {
    if (!dag) {
      deps.set(step.name, i > 0 ? [main[i - 1].name] : []);
      return;
    }
    if (step.type === StepType.Clone) {
      deps.set(step.name, lastClone !== undefined ? [lastClone] : []);
      lastClone = step.name;
      return;
    }
    const declared = (stepDeps(step) ?? []).filter((name) => known.has(name) && name !== step.name);
    deps.set(step.name, declared.length > 0 ? declared : lastClone !== undefined ? [lastClone] : []);
  });

  const byDeps = new Map<string, ParallelGroup>();
  for (const step of main) {
    const stepDepsSorted = [...new Set(deps.get(step.name))].sort();
    const key = stepDepsSorted.join('\n');
    const group = byDeps.get(key) ?? { deps: stepDepsSorted, members: [] };
    group.members.push(step.name);
    byDeps.set(key, group);
  }

  return {
    nodes: main.map(stepNode),
    edges: edgesFrom(deps, known),
    groups: [...byDeps.values()].filter((g) => g.members.length > 1),
    detached: detached.map(stepNode),
  };
}
