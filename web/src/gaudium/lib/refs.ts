import type { Pipeline } from '~/lib/api/types';

const PULL_REQUEST_EVENTS = new Set<string>(['pull_request', 'pull_request_closed', 'pull_request_metadata']);

export function isPullRequestEvent(event: Pipeline['event']): boolean {
  return PULL_REQUEST_EVENTS.has(event);
}

// The number of the pull request a ref points to, as the upstream RepoPullRequest view reads it
// (`refs/pull/12/head`, `refs/merge-requests/12/head`, `refs/pull-requests/12/from`).
export function pullRequestIndex(ref: string): string {
  return ref
    .replaceAll('refs/pull/', '')
    .replaceAll('refs/merge-requests/', '')
    .replaceAll('refs/pull-requests/', '')
    .replaceAll('/from', '')
    .replaceAll('/merge', '')
    .replaceAll('/head', '');
}

// The pipelines of one branch, pull requests left out (upstream RepoBranch).
export function branchPipelines(pipelines: Pipeline[], branch: string): Pipeline[] {
  return pipelines.filter((p) => p.branch === branch && !isPullRequestEvent(p.event));
}

// The pipelines of one pull request (upstream RepoPullRequest).
export function pullRequestPipelines(pipelines: Pipeline[], index: string): Pipeline[] {
  return pipelines.filter((p) => isPullRequestEvent(p.event) && pullRequestIndex(p.ref) === index);
}
