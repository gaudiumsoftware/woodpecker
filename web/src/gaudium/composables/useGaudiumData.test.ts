import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';

import WoodpeckerClient from '~/lib/api';

import type { RepoInsights, RepoRecent } from '../lib/gaudium-api';
import { useRepoInsights, useRepoStatuses } from './useGaudiumData';

// A real client, so a failed request goes through the same path as in the app: the global
// error handler is what shows the error toast.
const client = new WoodpeckerClient('', null, null);
const errorToast = vi.fn();
client.setErrorHandler(errorToast);

vi.mock('~/compositions/useApiClient', () => ({ default: () => client }));

// Fake event stream: tests open and reopen it by hand.
class FakeEventSource {
  static instances: FakeEventSource[] = [];
  onopen: (() => void) | null = null;
  onmessage: unknown = null;
  onerror: unknown = null;
  closed = false;
  constructor(public url: string) {
    FakeEventSource.instances.push(this);
  }

  close() {
    this.closed = true;
  }
}
const live = () => FakeEventSource.instances.filter((s) => !s.closed);

type Responder = (url: string) => { status: number; body: unknown };
let respond: Responder;
const fetchMock = vi.fn(async (url: string) => {
  const { status, body } = respond(url);
  return new Response(JSON.stringify(body), {
    status,
    statusText: status === 200 ? 'OK' : 'Internal Server Error',
    headers: { 'Content-Type': 'application/json' },
  });
});
const calls = (part: string) => fetchMock.mock.calls.filter(([url]) => url.includes(part));

function repo(id: number): RepoRecent {
  return {
    repo_id: id,
    pipelines: [{ number: id, status: 'success', event: 'push', created: 1, started: 2, finished: 3 }],
    median_success_duration: id * 10,
  };
}

function insightsFor(id: number): RepoInsights {
  return {
    sample: id,
    success_rate: 1,
    failed_count: 0,
    median_success_duration: 30,
    sample_success: id,
    median_queue_wait: 2,
    failing_steps: [],
    unstable_step: null,
  };
}

function withSetup<T>(composable: () => T) {
  let result!: T;
  const wrapper = mount(
    defineComponent({
      setup() {
        result = composable();
        return () => h('div');
      },
    }),
  );
  return { result, wrapper };
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockClear();
  errorToast.mockClear();
  respond = (url) => {
    if (url.includes('/recent')) return { status: 200, body: [repo(1), repo(2), repo(3)] };
    const id = Number(/repos\/(\d+)\/insights/.exec(url)?.[1]);
    return { status: 200, body: insightsFor(id) };
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useRepoStatuses', () => {
  it('loads the statuses of every repository in a single request, keyed by repository id', async () => {
    const { result } = withSetup(() => useRepoStatuses());
    await flushPromises();

    expect(calls('/api/gaudium/user/repos/recent')).toHaveLength(1);
    expect(calls('/api/gaudium/user/repos/recent')[0][0]).toBe('/api/gaudium/user/repos/recent?n=10');
    expect([...(result.statuses.value?.keys() ?? [])]).toEqual([1, 2, 3]);
    expect(result.statuses.value?.get(2)).toEqual(repo(2));
  });

  it('becomes null without an error toast when the endpoint fails', async () => {
    respond = () => ({ status: 500, body: 'boom' });
    const { result } = withSetup(() => useRepoStatuses());
    await flushPromises();

    expect(result.statuses.value).toBeNull();
    expect(errorToast).not.toHaveBeenCalled();
  });

  it('reloads when the event stream reconnects, not on the first connection', async () => {
    withSetup(() => useRepoStatuses());
    await flushPromises();
    const [stream] = live();

    stream.onopen?.();
    await flushPromises();
    expect(calls('/recent')).toHaveLength(1);

    stream.onopen?.();
    await flushPromises();
    expect(calls('/recent')).toHaveLength(2);
  });

  it('closes the stream when the last screen using it goes away', async () => {
    const first = withSetup(() => useRepoStatuses());
    const second = withSetup(() => useRepoInsights(5));
    await flushPromises();
    expect(live()).toHaveLength(1);

    first.wrapper.unmount();
    expect(live()).toHaveLength(1);
    second.wrapper.unmount();
    expect(live()).toHaveLength(0);
  });
});

describe('useRepoInsights', () => {
  it('loads the insights of the repository', async () => {
    const { result } = withSetup(() => useRepoInsights(5));
    await flushPromises();

    expect(calls('/insights').map(([url]) => url)).toEqual(['/api/gaudium/repos/5/insights']);
    expect(result.insights.value).toEqual(insightsFor(5));
  });

  it('asks again when the repository id changes and keeps the answer of the new one', async () => {
    const repoId = ref<number | undefined>(5);
    const { result } = withSetup(() => useRepoInsights(repoId));
    await flushPromises();

    repoId.value = 6;
    await flushPromises();

    expect(calls('/insights').map(([url]) => url)).toEqual([
      '/api/gaudium/repos/5/insights',
      '/api/gaudium/repos/6/insights',
    ]);
    expect(result.insights.value).toEqual(insightsFor(6));
  });

  it('keeps the answer of the latest repository when an older answer arrives late', async () => {
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    fetchMock.mockImplementationOnce(async (url: string) => {
      await firstGate;
      return new Response(JSON.stringify(insightsFor(Number(/repos\/(\d+)/.exec(url)?.[1]))), {
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const repoId = ref<number | undefined>(5);
    const { result } = withSetup(() => useRepoInsights(repoId));

    repoId.value = 6;
    await flushPromises();
    releaseFirst();
    await flushPromises();

    expect(result.insights.value).toEqual(insightsFor(6));
  });

  it('is null without a repository and without a request', async () => {
    const { result } = withSetup(() => useRepoInsights(undefined));
    await flushPromises();

    expect(result.insights.value).toBeNull();
    expect(calls('/insights')).toHaveLength(0);
  });

  it('becomes null without an error toast when the endpoint fails', async () => {
    respond = () => ({ status: 500, body: 'boom' });
    const { result } = withSetup(() => useRepoInsights(5));
    await flushPromises();

    expect(result.insights.value).toBeNull();
    expect(errorToast).not.toHaveBeenCalled();
  });
});
