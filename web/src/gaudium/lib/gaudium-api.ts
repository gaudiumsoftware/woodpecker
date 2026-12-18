import type WoodpeckerClient from '~/lib/api';
import type { PipelineStatus } from '~/lib/api/types';

// Types of the Gaudium aggregation endpoints (server/model/gaudium.go).

export interface RecentPipeline {
  number: number;
  status: PipelineStatus;
  event: string;
  created: number;
  started: number;
  finished: number;
}

export interface RepoRecent {
  repo_id: number;
  pipelines: RecentPipeline[];
  median_success_duration: number | null;
}

export interface StepFailures {
  name: string;
  failures: number;
  runs: number;
}

export interface RepoInsights {
  sample: number;
  success_rate: number | null;
  failed_count: number;
  median_success_duration: number | null;
  sample_success: number;
  median_queue_wait: number | null;
  failing_steps: StepFailures[];
  unstable_step: StepFailures | null;
}

type Client = Pick<WoodpeckerClient, '_get'>;

// The metrics are an extra on top of the screens, so the calls are silent: a failure reaches the
// caller, never the global error toast.

export async function getRecentRepoStatuses(client: Client, n = 10): Promise<RepoRecent[]> {
  return (await client._get(`/api/gaudium/user/repos/recent?n=${n}`, { silent: true })) as RepoRecent[];
}

export async function getRepoInsights(client: Client, repoId: number): Promise<RepoInsights> {
  return (await client._get(`/api/gaudium/repos/${repoId}/insights`, { silent: true })) as RepoInsights;
}

export interface WorkflowState {
  name: string;
  state: PipelineStatus;
}

// Workflows of the given pipelines of a repository, by pipeline number (as a JSON key), ordered by
// pid; numbers without a pipeline are left out. At most 50 numbers per call.
export async function getWorkflowStates(
  client: Client,
  repoId: number,
  numbers: number[],
): Promise<Record<string, WorkflowState[]>> {
  return (await client._get(`/api/gaudium/repos/${repoId}/pipelines/workflow-states?numbers=${numbers.join(',')}`, {
    silent: true,
  })) as Record<string, WorkflowState[]>;
}
