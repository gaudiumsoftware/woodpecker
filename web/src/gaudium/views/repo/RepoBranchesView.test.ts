import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { WebhookEvents } from '~/lib/api/types';
import type { Pipeline, Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import RepoBranchesView from './RepoBranchesView.vue';
import RepoBranchView from './RepoBranchView.vue';

const getRepoBranches = vi.fn<(repoId: number, opts: { page: number }) => Promise<string[]>>();
const getPipelineList = vi.fn<(repoId: number, opts: { page?: number; perPage?: number }) => Promise<Pipeline[]>>();
const _get = vi.fn<(path: string, opts?: { silent?: boolean }) => Promise<unknown>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getRepoBranches, getPipelineList, _get }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/repos/:repoId', name: 'repo', component: view },
    { path: '/repos/:repoId/branches', name: 'repo-branches', component: view },
    { path: '/repos/:repoId/branches/:branch', name: 'repo-branch', component: view },
    { path: '/repos/:repoId/pipeline/:pipelineId/:stepId?', name: 'repo-pipeline', component: view },
  ],
});

const REPO = { id: 7, full_name: 'acme/app', default_branch: 'main' } as Repo;
const now = Math.floor(Date.now() / 1000);

function pipeline(number: number, branch: string, event = WebhookEvents.Push, ref = `refs/heads/${branch}`): Pipeline {
  return {
    id: number,
    number,
    status: 'failure',
    event,
    branch,
    ref,
    commit: 'abcdef0123',
    message: `change ${number}`,
    author: 'alice',
    created: now - 7200,
  } as Pipeline;
}

// Newest first, as the store gives them.
const PIPELINES = [
  pipeline(5, 'main', WebhookEvents.PullRequest, 'refs/pull/12/head'),
  pipeline(4, 'feat/ä #1'),
  pipeline(3, 'main', WebhookEvents.Cron),
  pipeline(2, 'feature/x'),
  pipeline(1, 'main'),
];

const global = (pipelines = PIPELINES) => ({
  plugins: [router, testI18n],
  provide: { repo: ref(REPO), pipelines: ref(pipelines) },
  stubs: { PipelineStatusIcon: { props: ['status'], template: '<i :data-status="status" />' } },
});

enableAutoUnmount(afterEach);

beforeEach(async () => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  await router.push('/repos/7/branches');
});

describe('repoBranchesView', () => {
  async function mountList(pages: string[][]) {
    pages.forEach((page) => getRepoBranches.mockResolvedValueOnce(page));
    const wrapper = mount(RepoBranchesView, { global: global() });
    await flushPromises();
    return wrapper;
  }

  it('lists the branches, default branch first with its badge, each with its last pipeline', async () => {
    const wrapper = await mountList([['feature/x', 'main', 'stale']]);
    const rows = wrapper.findAll('.g-refs__row');

    expect(getRepoBranches).toHaveBeenCalledWith(7, { page: 1 });
    expect(rows.map((r) => r.find('[data-field="branch"]').text())).toEqual(['main', 'feature/x', 'stale']);
    expect(rows[0].find('[data-field="default"]').text()).toBe('default');
    expect(rows[1].find('[data-field="default"]').exists()).toBe(false);
    expect(rows[0].find('[data-field="last"]').text()).toBe('#3 · 2 hours ago');
    expect(rows[0].find('[data-status]').attributes('data-status')).toBe('failure');
    expect(rows[2].find('[data-field="last"]').text()).toBe('—');
    expect(rows[2].find('[data-status]').exists()).toBe(false);
  });

  it('loads the next page of branches', async () => {
    const first = Array.from({ length: 50 }, (_, i) => `branch-${i}`);
    const wrapper = await mountList([first, ['branch-50']]);

    await wrapper.find('.g-more button').trigger('click');
    await flushPromises();

    expect(getRepoBranches).toHaveBeenLastCalledWith(7, { page: 2 });
    expect(wrapper.findAll('.g-refs__row')).toHaveLength(51);
    expect(wrapper.find('.g-more').exists()).toBe(false);
  });

  it('opens the pipelines of a branch, special characters included', async () => {
    const wrapper = await mountList([['main', 'feat/ä #1']]);
    const link = wrapper.findAll('.g-refs__row')[1];

    expect(link.attributes('href')).toBe('/repos/7/branches/feat%2F%C3%A4%20%231');
    await link.trigger('click');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('repo-branch');
    expect(router.currentRoute.value.params.branch).toBe('feat/ä #1');
  });

  it('shows the empty state of a repository without branches', async () => {
    const wrapper = await mountList([[]]);

    expect(wrapper.find('.g-empty__title').text()).toBe('No Branches found!');
  });
});

describe('repoBranchView', () => {
  function mountBranch(branch: string) {
    return mount(RepoBranchView, { props: { branch }, global: global() });
  }

  it('lists the pipelines of the branch, its pull requests left out', () => {
    const wrapper = mountBranch('main');

    expect(wrapper.find('h2').text()).toBe('Pipelines for branch "main"');
    expect(wrapper.findAll('[data-field="number"]').map((n) => n.text())).toEqual(['#3', '#1']);
    expect(wrapper.find('.g-refs-head__back').attributes('href')).toBe('/repos/7/branches');
  });

  it('draws the workflow strip of the branch pipelines from one request', async () => {
    _get.mockResolvedValue({ '3': [{ name: 'build', state: 'failure' }] });
    const wrapper = mountBranch('main');
    await flushPromises();

    expect(_get).toHaveBeenCalledTimes(1);
    expect(_get).toHaveBeenCalledWith('/api/gaudium/repos/7/pipelines/workflow-states?numbers=3,1', { silent: true });
    expect(wrapper.find('.g-strip__item').attributes('title')).toBe('build: failure');
  });

  it('filters by a branch with special characters in its name', () => {
    const wrapper = mountBranch('feat/ä #1');

    expect(wrapper.find('h2').text()).toBe('Pipelines for branch "feat/ä #1"');
    expect(wrapper.findAll('[data-field="number"]').map((n) => n.text())).toEqual(['#4']);
  });

  it('shows the empty state for a branch without pipelines', () => {
    const wrapper = mountBranch('gone');

    expect(wrapper.find('.g-empty__title').text()).toBe('No pipelines have been started yet.');
  });

  it('titles the tab with the branch and the repository', () => {
    mountBranch('main');

    expect(document.title).toBe('Activity · main · acme/app · Woodpecker');
  });
});
