import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';

import WoodpeckerClient from '~/lib/api';
import type { Pipeline } from '~/lib/api/types';
import { usePipelineStore } from '~/store/pipelines';

import type { RepoInsights, RepoRecent } from '../lib/gaudium-api';
import { REFRESH_DEBOUNCE_MS, useRepoInsights, useRepoStatuses } from './useGaudiumData';

// A real client, so a failed request goes through the same path as in the app: the global
// error handler is what shows the error toast.
const client = new WoodpeckerClient('', null, null);
const errorToast = vi.fn();
client.setErrorHandler(errorToast);

vi.mock('~/compositions/useApiClient', () => ({ default: () => client }));

// The composables must not open an event stream of their own: the upstream one already feeds the
// stores. Any construction is counted so the tests can say so.
const streamsOpened = vi.fn();
class CountingEventSource {
  constructor(url: string) {
    streamsOpened(url);
  }

  close() {}
}

// What the upstream stream does with an event: push the pipeline into the store.
function streamUpdate(repoId: number, number: number, status: string) {
  usePipelineStore().setPipeline(repoId, { number, status } as Pipeline);
}

async function afterDebounce() {
  await vi.advanceTimersByTimeAsync(REFRESH_DEBOUNCE_MS);
  await flushPromises();
}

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
  setActivePinia(createPinia());
  streamsOpened.mockClear();
  vi.stubGlobal('EventSource', CountingEventSource);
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
  vi.useRealTimers();
  vi.restoreAllMocks();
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
    const { result } = withSetup(() => useRepoStatuses());
    await flushPromises();
    expect(result.statuses.value?.size).toBe(3);

    respond = () => ({ status: 500, body: 'boom' });
    await result.reload();
    await flushPromises();

    expect(result.statuses.value).toBeNull();
    expect(errorToast).not.toHaveBeenCalled();
  });

  it('reloads once, after the debounce, when the store receives a pipeline update', async () => {
    vi.useFakeTimers();
    withSetup(() => useRepoStatuses());
    await flushPromises();

    streamUpdate(7, 1, 'running');
    await vi.advanceTimersByTimeAsync(REFRESH_DEBOUNCE_MS - 1);
    expect(calls('/recent')).toHaveLength(1);

    await afterDebounce();
    expect(calls('/recent')).toHaveLength(2);
  });

  it('turns a burst of updates into a single reload', async () => {
    vi.useFakeTimers();
    withSetup(() => useRepoStatuses());
    await flushPromises();

    streamUpdate(1, 4, 'running');
    streamUpdate(2, 9, 'pending');
    streamUpdate(1, 4, 'success');
    await afterDebounce();

    expect(calls('/recent')).toHaveLength(2);
  });

  it('does not reload for an update that leaves the status as it was', async () => {
    vi.useFakeTimers();
    streamUpdate(1, 4, 'running');
    withSetup(() => useRepoStatuses());
    await flushPromises();

    streamUpdate(1, 4, 'running');
    await afterDebounce();

    expect(calls('/recent')).toHaveLength(1);
  });

  it('reloads when the browser comes back online', async () => {
    vi.useFakeTimers();
    withSetup(() => useRepoStatuses());
    await flushPromises();

    window.dispatchEvent(new Event('online'));
    await afterDebounce();

    expect(calls('/recent')).toHaveLength(2);
  });

  it('reloads when the page becomes visible again after being hidden', async () => {
    vi.useFakeTimers();
    let visibility: DocumentVisibilityState = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    withSetup(() => useRepoStatuses());
    await flushPromises();

    visibility = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    await afterDebounce();
    expect(calls('/recent')).toHaveLength(1);

    visibility = 'visible';
    document.dispatchEvent(new Event('visibilitychange'));
    await afterDebounce();
    expect(calls('/recent')).toHaveLength(2);
  });

  it('never opens an event stream of its own', async () => {
    vi.useFakeTimers();
    withSetup(() => useRepoStatuses());
    withSetup(() => useRepoInsights(5));
    streamUpdate(5, 1, 'running');
    await afterDebounce();

    expect(streamsOpened).not.toHaveBeenCalled();
  });

  it('stops listening when the screen goes away', async () => {
    vi.useFakeTimers();
    const { wrapper } = withSetup(() => useRepoStatuses());
    await flushPromises();
    wrapper.unmount();

    streamUpdate(1, 4, 'running');
    window.dispatchEvent(new Event('online'));
    await afterDebounce();

    expect(calls('/recent')).toHaveLength(1);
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

  it('reloads after the debounce for an update of its repository only', async () => {
    vi.useFakeTimers();
    withSetup(() => useRepoInsights(5));
    await flushPromises();

    streamUpdate(6, 1, 'success');
    await afterDebounce();
    expect(calls('/insights')).toHaveLength(1);

    streamUpdate(5, 1, 'success');
    await afterDebounce();
    expect(calls('/insights').map(([url]) => url)).toEqual([
      '/api/gaudium/repos/5/insights',
      '/api/gaudium/repos/5/insights',
    ]);
  });
});
