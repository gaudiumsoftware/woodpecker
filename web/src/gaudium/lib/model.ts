import type { PipelineStatus, PipelineStep, PipelineWorkflow } from '~/lib/api/types';

// The server sends `depends_on` for steps (server/model/step.go), but the upstream type does not declare it.
export type GStep = PipelineStep & { depends_on?: string[] };

// A workflow of a partial restart that did not run again: it comes from the pipeline that passed it.
export type GWorkflow = PipelineWorkflow & { reusedFrom?: number };

export interface GraphNode {
  id: string;
  label: string;
  status: PipelineStatus;
  started?: number;
  finished?: number;
  pid: number;
  variants?: GWorkflow[];
  ref: GWorkflow | GStep;
  // Set when every variant of the node was reused: the number of the pipeline it passed in.
  reusedFrom?: number;
}

// Pids restart at 1 in every pipeline, so a reused workflow is told apart by its pipeline too.
export function workflowKey(workflow: GWorkflow): string {
  return workflow.reusedFrom === undefined ? `${workflow.pid}` : `${workflow.reusedFrom}:${workflow.pid}`;
}

export interface GraphEdge {
  from: string;
  to: string;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ParallelGroup {
  deps: string[];
  members: string[];
}

export interface StepGraph extends Graph {
  groups: ParallelGroup[];
  detached: GraphNode[];
}

export type WorkflowGraph = Graph;

export interface LayoutPosition {
  col: number;
  row: number;
  x: number;
  y: number;
}

export interface Layout {
  key: string;
  columns: string[][];
  positions: Map<string, LayoutPosition>;
  edges: Array<GraphEdge & { path: string }>;
  collapsed: Map<number, number>;
  width: number;
  height: number;
}

export interface CriticalSegment {
  kind: 'queue' | 'wait' | 'step';
  label: string;
  start: number;
  end: number;
  ratio?: number;
  // Only on step segments: the workflow name and the step pid, to link to the drawer.
  workflow?: string;
  pid?: number;
}

export interface CriticalPath {
  start: number;
  end: number;
  segments: CriticalSegment[];
}

export interface StepHistory {
  durations: number[];
  median?: number;
  states: PipelineStatus[];
  failures: number;
  runs: number;
}

export type HistoryStats = Map<string, StepHistory>;

export interface StepYaml {
  text: string;
  anchor?: string;
  detached: boolean;
}

export type StepYamlIndex = Map<string, Map<string, StepYaml>>;

export function stepDeps(step: PipelineStep): string[] | undefined {
  return (step as GStep).depends_on;
}

const PRECEDENCE: PipelineStatus[] = [
  'running',
  'pending',
  'blocked',
  'error',
  'failure',
  'killed',
  'canceled',
  'declined',
  'success',
  'skipped',
];

export function aggregateStatus(states: PipelineStatus[]): PipelineStatus {
  const normalized: PipelineStatus[] = states.map((state) => (state === 'started' ? 'running' : state));
  return PRECEDENCE.find((state) => normalized.includes(state)) ?? 'pending';
}

export function isStarted(item: { started?: number }): boolean {
  return (item.started ?? 0) > 0;
}

export function historyKey(workflow: Pick<PipelineWorkflow, 'name' | 'environ'>, step: { name: string }): string {
  const environ = Object.entries(workflow.environ ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join(',');
  return `${workflow.name}${environ ? `[${environ}]` : ''}/${step.name}`;
}
