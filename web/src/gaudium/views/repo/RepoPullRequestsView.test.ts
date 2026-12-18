import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { WebhookEvents } from '~/lib/api/types';
import type { Pipeline, PullRequest, Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import RepoPullRequestsView from './RepoPullRequestsView.vue';
import RepoPullRequestView from './RepoPullRequestView.vue';

const getRepoPullRequests = vi.fn<(repoId: number, opts: { page: number }) => Promise<PullRequest[]>>();
const getPipelineList = vi.fn<(repoId: number, opts: { page?: number; perPage?: number }) => Promise<Pipeline[]>>();
const _get = vi.fn<(path: string, opts?: { silent?: boolean }) => Promise<unknown>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getRepoPullRequests, getPipelineList, _get }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/repos/:repoId/pull-requests', name: 'repo-pull-requests', component: view },
    { path: '/repos/:repoId/pull-requests/:pullRequest', name: 'repo-pull-request', component: view },
    { path: '/repos/:repoId/pipeline/:pipelineId/:stepId?', name: 'repo-pipeline', component: view },
  ],
});

const REPO = { id: 7, full_name: 'acme/app', pr_enabled: true, allow_pr: true } as Repo;
const now = Math.floor(Date.now() / 1000);

function pipeline(number: number, event: WebhookEvents, ref: string): Pipeline {
  return {
    id: number,
    number,
    status: 'success',
    event,
    branch: 'main',
    ref,
    commit: 'abcdef0123',
    message: `change ${number}`,
    author: 'alice',
    created: now - 7200,
  } as Pipeline;
}

// Newest first, as the store gives them.
const PIPELINES = [
  pipeline(4, WebhookEvents.PullRequest, 'refs/pull/120/head'),
  pipeline(3, WebhookEvents.PullRequestClosed, 'refs/pull/12/head'),
  pipeline(2, WebhookEvents.Push, 'refs/heads/main'),
  pipeline(1, WebhookEvents.PullRequest, 'refs/pull/12/head'),
];

const global = () => ({
  plugins: [router, testI18n],
  provide: { repo: ref(REPO), pipelines: ref(PIPELINES) },
  stubs: { PipelineStatusIcon: { props: ['status'], template: '<i :data-status="status" />' } },
});

enableAutoUnmount(afterEach);

beforeEach(async () => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  await router.push('/repos/7/pull-requests');
});

describe('repoPullRequestsView', () => {
  async function mountList(pages: PullRequest[][]) {
    pages.forEach((page) => getRepoPullRequests.mockResolvedValueOnce(page));
    const wrapper = mount(RepoPullRequestsView, { global: global() });
    await flushPromises();
    return wrapper;
  }

  it('lists the pull requests with number, title and last pipeline', async () => {
    const wrapper = await mountList([
      [
        { index: '12', title: 'feat: add login' },
        { index: '13', title: 'docs: readme' },
      ],
    ]);
    const rows = wrapper.findAll('.g-refs__row');

    expect(getRepoPullRequests).toHaveBeenCalledWith(7, { page: 1 });
    expect(rows.map((r) => [r.find('[data-field="index"]').text(), r.find('[data-field="title"]').text()])).toEqual([
      ['#12', 'feat: add login'],
      ['#13', 'docs: readme'],
    ]);
    expect(rows[0].find('[data-field="last"]').text()).toBe('#3 · 2 hours ago');
    expect(rows[1].find('[data-field="last"]').text()).toBe('—');
  });

  it('opens the pipelines of a pull request', async () => {
    const wrapper = await mountList([[{ index: '12', title: 'feat: add login' }]]);
    const link = wrapper.find('.g-refs__row');

    expect(link.attributes('href')).toBe('/repos/7/pull-requests/12');
    await link.trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('repo-pull-request');
  });

  it('loads the next page of pull requests', async () => {
    const first = Array.from({ length: 50 }, (_, i) => ({ index: String(i + 1), title: `change ${i + 1}` }));
    const wrapper = await mountList([first, [{ index: '51', title: 'last' }]]);

    await wrapper.find('.g-more button').trigger('click');
    await flushPromises();

    expect(getRepoPullRequests).toHaveBeenLastCalledWith(7, { page: 2 });
    expect(wrapper.findAll('.g-refs__row')).toHaveLength(51);
  });

  it('shows the empty state without open pull requests', async () => {
    const wrapper = await mountList([[]]);

    expect(wrapper.find('.g-empty__title').text()).toBe('No Pull requests found!');
  });
});

describe('repoPullRequestView', () => {
  it('lists the pipelines of exactly that pull request', () => {
    const wrapper = mount(RepoPullRequestView, { props: { pullRequest: '12' }, global: global() });

    expect(wrapper.find('h2').text()).toBe('Pipelines for pull request #12');
    expect(wrapper.findAll('[data-field="number"]').map((n) => n.text())).toEqual(['#3', '#1']);
    expect(wrapper.find('.g-refs-head__back').attributes('href')).toBe('/repos/7/pull-requests');
    expect(document.title).toBe('Activity · 12 · acme/app · Woodpecker');
  });

  it('draws the workflow strip of the pull request pipelines from one request', async () => {
    _get.mockResolvedValue({ '1': [{ name: 'test', state: 'success' }] });
    const wrapper = mount(RepoPullRequestView, { props: { pullRequest: '12' }, global: global() });
    await flushPromises();

    expect(_get).toHaveBeenCalledTimes(1);
    expect(_get).toHaveBeenCalledWith('/api/gaudium/repos/7/pipelines/workflow-states?numbers=3,1', { silent: true });
    expect(wrapper.findAll('.g-prow')[1].find('.g-strip__item').attributes('title')).toBe('test: success');
  });

  it('shows the empty state for a pull request without pipelines', () => {
    const wrapper = mount(RepoPullRequestView, { props: { pullRequest: '99' }, global: global() });

    expect(wrapper.find('.g-empty__title').text()).toBe('No pipelines have been started yet.');
  });
});
