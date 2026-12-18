import { describe, expect, it } from 'vitest';

import type { Pipeline } from '~/lib/api/types';

import { branchPipelines, isPullRequestEvent, pullRequestIndex, pullRequestPipelines } from './refs';

const p = (number: number, event: string, branch: string, ref: string) =>
  ({ number, event, branch, ref }) as unknown as Pipeline;

const PIPELINES = [
  p(6, 'pull_request', 'main', 'refs/pull/12/head'),
  p(5, 'pull_request_closed', 'main', 'refs/merge-requests/12/head'),
  p(4, 'pull_request', 'main', 'refs/pull/120/head'),
  p(3, 'push', 'feature/login', 'refs/heads/feature/login'),
  p(2, 'cron', 'main', 'refs/heads/main'),
  p(1, 'push', 'main', 'refs/heads/main'),
];

describe('refs', () => {
  it('tells the pull request events apart', () => {
    expect(
      ['pull_request', 'pull_request_closed', 'pull_request_metadata', 'push'].map((e) =>
        isPullRequestEvent(e as Pipeline['event']),
      ),
    ).toEqual([true, true, true, false]);
  });

  it('reads the pull request number of each forge ref', () => {
    expect(pullRequestIndex('refs/pull/12/head')).toBe('12');
    expect(pullRequestIndex('refs/pull/12/merge')).toBe('12');
    expect(pullRequestIndex('refs/merge-requests/7/head')).toBe('7');
    expect(pullRequestIndex('refs/pull-requests/3/from')).toBe('3');
  });

  it('keeps the push, cron and deploy pipelines of a branch, never its pull requests', () => {
    expect(branchPipelines(PIPELINES, 'main').map((x) => x.number)).toEqual([2, 1]);
    expect(branchPipelines(PIPELINES, 'feature/login').map((x) => x.number)).toEqual([3]);
  });

  it('keeps the pipelines of exactly one pull request', () => {
    expect(pullRequestPipelines(PIPELINES, '12').map((x) => x.number)).toEqual([6, 5]);
  });
});
