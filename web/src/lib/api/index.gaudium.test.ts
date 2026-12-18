// Gaudium's test for the client call that restarts only the failed workflows (G-005, port of
// upstream #7354). The pages that use it mock the call, so the URL is checked here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import WoodpeckerClient from '~/lib/api';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ number: 51, parent: 41, partial_restart: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('restartFailedWorkflows', () => {
  it('posts to the restart-failed endpoint of the pipeline and returns the new pipeline', async () => {
    const client = new WoodpeckerClient('', null, 'csrf');

    const pipeline = await client.restartFailedWorkflows(7, '41', { fork: true });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/repos/7/pipelines/41/restart-failed?fork=true');
    expect(init?.method).toBe('POST');
    expect(pipeline).toEqual({ number: 51, parent: 41, partial_restart: true });
  });
});
