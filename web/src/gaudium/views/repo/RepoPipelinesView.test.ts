import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Pipeline, Repo } from '~/lib/api/types';
import { usePipelineStore } from '~/store/pipelines';

import type { RepoInsights } from '../../lib/gaudium-api';
import { testI18n } from '../../ui/test-i18n';
import RepoPipelinesView from './RepoPipelinesView.vue';

const _get = vi.fn<(path: string, opts?: { silent?: boolean }) => Promise<unknown>>();
const getPipelineList = vi.fn<(repoId: number, opts: { page?: number; perPage?: number }) => Promise<Pipeline[]>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ _get, getPipelineList }) }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));
vi.mock('@kyvg/vue3-notification', () => ({ notify, useNotification: () => ({ notify }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/repos/:repoId', name: 'repo', component: view },
    { path: '/repos/:repoId/pipeline/:pipelineId/:stepId?', name: 'repo-pipeline', component: view },
  ],
});

const REPO = { id: 7, full_name: 'acme/app', name: 'app', owner: 'acme' } as Repo;

const INSIGHTS: RepoInsights = {
  sample: 50,
  success_rate: 0.9,
  failed_count: 5,
  median_success_duration: 600,
  sample_success: 45,
  median_queue_wait: 11,
  failing_steps: [{ name: 'e2e', failures: 4, runs: 20 }],
  unstable_step: { name: 'e2e', failures: 4, runs: 20 },
};

function pipeline(number: number): Pipeline {
  return {
    id: number,
    number,
    status: 'success',
    event: 'push',
    branch: 'main',
    ref: 'refs/heads/main',
    commit: 'abcdef0123456789',
    message: `change ${number}`,
    author: 'alice',
    created: number,
  } as Pipeline;
}

// The repository wrapper puts the pipelines into the store and provides them; the test does the same.
async function mountView(pipelines: Pipeline[], insights: () => Promise<unknown> = async () => INSIGHTS) {
  _get.mockImplementation(async (path) => {
    if (path === '/api/gaudium/repos/7/insights') return insights();
    if (path.startsWith('/api/gaudium/repos/7/pipelines/workflow-states?'))
      return { '2': [{ name: 'build', state: 'success' }] };
    throw new Error(`unexpected ${path}`);
  });
  const store = usePipelineStore();
  pipelines.forEach((p) => store.setPipeline(7, p));
  store.hasMore = pipelines.length >= 50;
  const wrapper = mount(RepoPipelinesView, {
    global: {
      plugins: [router, testI18n],
      provide: { repo: ref(REPO), pipelines: store.getRepoPipelines(computed(() => 7)) },
      stubs: { PipelineStatusIcon: true },
    },
  });
  await flushPromises();
  return wrapper;
}

enableAutoUnmount(afterEach);

beforeEach(async () => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  await router.push('/repos/7');
});

describe('repoPipelinesView', () => {
  // Two data requests besides the list: the metrics with the failing steps, and the workflow
  // states of the listed page.
  it('gets the metrics and the failing steps in one request, beside the list', async () => {
    const wrapper = await mountView([pipeline(2), pipeline(1)]);

    expect(_get).toHaveBeenCalledTimes(2);
    expect(_get).toHaveBeenCalledWith('/api/gaudium/repos/7/insights', { silent: true });
    expect(_get).toHaveBeenCalledWith('/api/gaudium/repos/7/pipelines/workflow-states?numbers=2,1', { silent: true });
    expect(wrapper.findAll('.g-prow')[0].find('.g-strip__item').attributes('title')).toBe('build: success');
    expect(wrapper.find('[data-metric="success"] .g-metric__value').text()).toBe('90%');
    expect(wrapper.find('.g-insights__step-name').text()).toBe('e2e');
    expect(wrapper.findAll('.g-prow').map((r) => r.find('[data-field="number"]').text())).toEqual(['#2', '#1']);
  });

  it('renders the list without the panel and without a toast when the endpoint fails', async () => {
    const wrapper = await mountView([pipeline(1)], async () => {
      throw new Error('500');
    });

    expect(wrapper.find('.g-insights__metrics').exists()).toBe(false);
    expect(wrapper.find('.g-insights__failing').exists()).toBe(false);
    expect(wrapper.findAll('.g-prow')).toHaveLength(1);
    expect(notify).not.toHaveBeenCalled();
  });

  it('shows the empty state and dashes for a repository without pipelines', async () => {
    const wrapper = await mountView([], async () => ({
      ...INSIGHTS,
      sample: 0,
      success_rate: null,
      failed_count: 0,
      median_success_duration: null,
      sample_success: 0,
      median_queue_wait: null,
      failing_steps: [],
      unstable_step: null,
    }));

    expect(wrapper.find('.g-empty__title').text()).toBe('No pipelines have been started yet.');
    expect(wrapper.findAll('.g-metric__value').map((v) => v.text())).toEqual(['—', '—', '—', '—']);
  });

  it('loads the next page of pipelines into the store, as the upstream list does', async () => {
    const page = Array.from({ length: 50 }, (_, i) => pipeline(100 - i));
    const wrapper = await mountView(page);
    getPipelineList.mockResolvedValue([pipeline(50), pipeline(49)]);

    await wrapper.find('.g-more button').trigger('click');
    await flushPromises();

    expect(getPipelineList).toHaveBeenCalledWith(7, { page: 2, perPage: 50 });
    expect(wrapper.findAll('.g-prow')).toHaveLength(52);
    expect(wrapper.find('.g-more').exists()).toBe(false);
  });

  it('shows a pipeline that arrives from the event stream', async () => {
    const wrapper = await mountView([pipeline(1)]);

    usePipelineStore().setPipeline(7, { ...pipeline(2), status: 'running' });
    await flushPromises();

    expect(wrapper.findAll('.g-prow').map((r) => r.find('[data-field="number"]').text())).toEqual(['#2', '#1']);
  });

  it('titles the tab with the repository name', async () => {
    await mountView([pipeline(1)]);

    expect(document.title).toBe('Activity · acme/app · Woodpecker');
  });
});
