import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';

import type { Pipeline, PipelineStatus } from '~/lib/api/types';
import { WebhookEvents } from '~/lib/api/types/webhook';

import { buildPipeline } from '../lib/fixtures';
import { usePipelineHistory } from './usePipelineHistory';

const get = vi.fn<(path: string, opts?: { silent?: boolean }) => Promise<unknown>>();

vi.mock('~/compositions/useApiClient', () => ({
  default: () => ({ _get: get }),
}));

let repoId = 100;

function summary(number: number, status: PipelineStatus = 'success'): Pipeline {
  return buildPipeline({ number, status }, []);
}

// Each history pipeline ran build/test for `number` seconds.
function full(number: number): Pipeline {
  return buildPipeline({ number }, [
    { name: 'build', steps: [{ name: 'test', started: 1000, finished: 1000 + number }] },
  ]);
}

const listCalls = () => get.mock.calls.filter(([path]) => path.includes('/pipelines?'));
const pipelineCalls = () => get.mock.calls.filter(([path]) => /\/pipelines\/\d+$/.test(path));
const fetchedNumbers = () => pipelineCalls().map(([path]) => Number(path.split('/').at(-1)));

function serve(list: Pipeline[]) {
  get.mockImplementation(async (path) => {
    if (path.includes('/pipelines?')) return list;
    return full(Number(path.split('/').at(-1)));
  });
}

function mountHistory(pipeline: Pipeline, repo = repoId) {
  let history!: ReturnType<typeof usePipelineHistory>;
  const current = ref<Pipeline | undefined>(pipeline);
  const wrapper = mount(
    defineComponent({
      setup() {
        history = usePipelineHistory(ref(repo), current);
        return () => h('div');
      },
    }),
  );
  return { wrapper, history, current };
}

beforeEach(() => {
  repoId++;
  get.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('usePipelineHistory', () => {
  it('asks for the same branch and event, quietly', async () => {
    serve([summary(41)]);
    const { history } = mountHistory(buildPipeline({ number: 42 }, []));

    await vi.waitFor(() => expect(history.stats.value).toBeDefined());
    expect(listCalls()[0][0]).toBe(`/api/repos/${repoId}/pipelines?branch=main&events=push&perPage=50`);
    expect(get.mock.calls.every(([, opts]) => opts?.silent === true)).toBe(true);
  });

  it('asks by ref for a pull request', async () => {
    serve([]);
    const pr = buildPipeline({ number: 42, event: WebhookEvents.PullRequest, ref: 'refs/pull/7/head' }, []);
    const { history } = mountHistory(pr);

    await vi.waitFor(() => expect(history.stats.value).toBeDefined());
    expect(listCalls()[0][0]).toBe(
      `/api/repos/${repoId}/pipelines?events=pull_request&perPage=50&ref=refs%2Fpull%2F7%2Fhead`,
    );
  });

  it('keeps the 20 newest finished pipelines older than the current one', async () => {
    const finished = Array.from({ length: 30 }, (_, i) => summary(68 - i, i % 2 === 0 ? 'success' : 'failure'));
    // 70 and 69 are older than the current pipeline but have not finished yet.
    serve([
      summary(80),
      summary(75, 'running'),
      summary(74, 'pending'),
      summary(71, 'killed'),
      summary(70, 'running'),
      summary(69, 'pending'),
      ...finished,
    ]);
    const { history } = mountHistory(buildPipeline({ number: 72 }, []));

    await vi.waitFor(() => expect(history.stats.value).toBeDefined());
    expect(fetchedNumbers().sort((a, b) => b - a)).toEqual([71, ...Array.from({ length: 19 }, (_, i) => 68 - i)]);
    expect(history.stats.value?.get('build/test')?.runs).toBe(20);
  });

  it('never has more than 4 pipeline requests in flight', async () => {
    let inFlight = 0;
    let peak = 0;
    get.mockImplementation(async (path) => {
      if (path.includes('/pipelines?')) return Array.from({ length: 12 }, (_, i) => summary(40 - i));
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight--;
      return full(1);
    });
    const { history } = mountHistory(buildPipeline({ number: 42 }, []));

    await vi.waitFor(() => expect(history.stats.value).toBeDefined());
    expect(pipelineCalls()).toHaveLength(12);
    expect(peak).toBe(4);
  });

  it('does not call the API again for the same pipeline', async () => {
    serve([summary(41), summary(40)]);
    const first = mountHistory(buildPipeline({ number: 42 }, []));
    await vi.waitFor(() => expect(first.history.stats.value).toBeDefined());
    first.wrapper.unmount();
    const calls = get.mock.calls.length;

    const second = mountHistory(buildPipeline({ number: 42 }, []));
    await vi.waitFor(() => expect(second.history.stats.value).toBeDefined());

    expect(get.mock.calls.length).toBe(calls);
    expect(second.history.stats.value?.get('build/test')?.median).toBe(40.5);
  });

  it('leaves the stats undefined when the list fails', async () => {
    get.mockRejectedValue(new Error('boom'));
    const { history } = mountHistory(buildPipeline({ number: 42 }, []));

    await vi.waitFor(() => expect(history.loading.value).toBe(false));
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
    expect(history.stats.value).toBeUndefined();
  });

  it('leaves the stats undefined when one pipeline fails, and tries again next time', async () => {
    get.mockImplementation(async (path) => {
      if (path.includes('/pipelines?')) return [summary(41), summary(40)];
      if (path.endsWith('/40')) throw new Error('boom');
      return full(41);
    });
    const first = mountHistory(buildPipeline({ number: 42 }, []));
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
    expect(first.history.stats.value).toBeUndefined();
    expect(first.history.loading.value).toBe(false);
    first.wrapper.unmount();

    serve([summary(41), summary(40)]);
    const second = mountHistory(buildPipeline({ number: 42 }, []));
    await vi.waitFor(() => expect(second.history.stats.value).toBeDefined());
  });

  it('starts only after the component is mounted and drawn', async () => {
    serve([summary(41)]);
    const { history } = mountHistory(buildPipeline({ number: 42 }, []));

    expect(get).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(history.stats.value).toBeDefined());
  });

  it('loads again when the pipeline number changes, not on a status update', async () => {
    serve([summary(41), summary(40)]);
    const { history, current } = mountHistory(buildPipeline({ number: 42 }, []));
    await vi.waitFor(() => expect(history.stats.value).toBeDefined());

    current.value = buildPipeline({ number: 42, status: 'failure' }, []);
    await flushPromises();
    expect(listCalls()).toHaveLength(1);

    current.value = buildPipeline({ number: 43 }, []);
    await vi.waitFor(() => expect(listCalls()).toHaveLength(2));
  });
});
