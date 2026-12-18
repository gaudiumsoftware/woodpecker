import { describe, expect, it, vi } from 'vitest';

import { ApiRequestError } from '~/lib/api/client';

import { getRecentRepoStatuses, getRepoInsights, getWorkflowStates } from './gaudium-api';
import type { RepoInsights, RepoRecent } from './gaudium-api';

function client(result: () => Promise<unknown>) {
  const _get = vi.fn<(path: string, opts?: { silent?: boolean }) => Promise<unknown>>(result);
  return { _get };
}

const recent: RepoRecent[] = [
  {
    repo_id: 7,
    pipelines: [{ number: 3, status: 'success', event: 'push', created: 10, started: 12, finished: 40 }],
    median_success_duration: 28,
  },
  { repo_id: 8, pipelines: [], median_success_duration: null },
];

const insights: RepoInsights = {
  sample: 50,
  success_rate: 0.9,
  failed_count: 5,
  median_success_duration: 120,
  sample_success: 45,
  median_queue_wait: 4,
  failing_steps: [{ name: 'test', failures: 3, runs: 20 }],
  unstable_step: { name: 'test', failures: 3, runs: 20 },
};

describe('getRecentRepoStatuses', () => {
  it('asks the recent endpoint for the last 10 pipelines by default, quietly', async () => {
    const api = client(async () => recent);

    const result = await getRecentRepoStatuses(api);

    expect(api._get).toHaveBeenCalledWith('/api/gaudium/user/repos/recent?n=10', { silent: true });
    expect(result).toEqual(recent);
  });

  it('passes the requested number of pipelines', async () => {
    const api = client(async () => []);

    await getRecentRepoStatuses(api, 20);

    expect(api._get).toHaveBeenCalledWith('/api/gaudium/user/repos/recent?n=20', { silent: true });
  });

  it('propagates the client error', async () => {
    const api = client(async () => {
      throw new ApiRequestError('Bad Request', 400);
    });

    await expect(getRecentRepoStatuses(api)).rejects.toMatchObject({ status: 400 });
  });
});

describe('getRepoInsights', () => {
  it('asks the insights endpoint of the repository, quietly', async () => {
    const api = client(async () => insights);

    const result = await getRepoInsights(api, 42);

    expect(api._get).toHaveBeenCalledWith('/api/gaudium/repos/42/insights', { silent: true });
    expect(result).toEqual(insights);
  });

  it('propagates the client error', async () => {
    const api = client(async () => {
      throw new ApiRequestError('Not Found', 404);
    });

    await expect(getRepoInsights(api, 42)).rejects.toMatchObject({ status: 404 });
  });
});

describe('getWorkflowStates', () => {
  it('asks the workflow states of the given pipeline numbers in one call, quietly', async () => {
    const states = { '12': [{ name: 'build', state: 'success' }] };
    const api = client(async () => states);

    const result = await getWorkflowStates(api, 42, [12, 11, 10]);

    expect(api._get).toHaveBeenCalledTimes(1);
    expect(api._get).toHaveBeenCalledWith('/api/gaudium/repos/42/pipelines/workflow-states?numbers=12,11,10', {
      silent: true,
    });
    expect(result).toEqual(states);
  });

  it('propagates the client error', async () => {
    const api = client(async () => {
      throw new ApiRequestError('Bad Request', 400);
    });

    await expect(getWorkflowStates(api, 42, [1])).rejects.toMatchObject({ status: 400 });
  });
});
