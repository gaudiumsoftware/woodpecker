import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import useUserConfig from '~/compositions/useUserConfig';
import type { Pipeline, PipelineFeed, Repo } from '~/lib/api/types';
import { usePipelineStore } from '~/store/pipelines';

import { testI18n } from '../ui/test-i18n';
import FeedPanel from './FeedPanel.vue';
import RunningIndicator from './RunningIndicator.vue';

const getRepoList = vi.fn<() => Promise<Repo[]>>();
const getPipelineFeed = vi.fn<() => Promise<PipelineFeed[]>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getRepoList, getPipelineFeed }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/repos', name: 'repos', component: view },
    { path: '/repos/:repoId', name: 'repo', component: view },
    { path: '/repos/:repoId/pipeline/:pipelineId', name: 'repo-pipeline', component: view },
  ],
});

const now = Math.floor(Date.now() / 1000);

function feedItem(
  repoId: number,
  number: number,
  status: Pipeline['status'],
  message = `change ${number}`,
): PipelineFeed {
  return {
    id: repoId * 1000 + number,
    repo_id: repoId,
    number,
    status,
    event: 'push',
    message,
    branch: 'main',
    created: now - 1000 + number,
    started: now - 1000 + number,
    finished: status === 'running' ? 0 : now,
  } as PipelineFeed;
}

const repos = [
  { id: 7, org_id: 1, owner: 'acme', name: 'app', full_name: 'acme/app' },
  { id: 8, org_id: 1, owner: 'acme', name: 'api', full_name: 'acme/api' },
] as Repo[];

const Shell = defineComponent({
  setup: () => () => [h('header', [h(RunningIndicator)]), h('main', { id: 'outside' }, 'page'), h(FeedPanel)],
});

async function mountShell() {
  const wrapper = mount(Shell, { global: { plugins: [router, testI18n] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountShell>>;
const indicator = (wrapper: Wrapper) => wrapper.get('button.g-running');
const panel = (wrapper: Wrapper) => wrapper.find('aside.g-feed');
const titles = (wrapper: Wrapper) => wrapper.findAll('.g-feed-item__title').map((a) => a.text());

enableAutoUnmount(afterEach);

beforeEach(async () => {
  setActivePinia(createPinia());
  window.WOODPECKER_USER = { id: 1, login: 'alice', admin: false } as typeof window.WOODPECKER_USER;
  useUserConfig().setUserConfig('isPipelineFeedOpen', false);
  getRepoList.mockResolvedValue(repos);
  getPipelineFeed.mockResolvedValue([
    feedItem(7, 42, 'running'),
    feedItem(8, 5, 'pending'),
    feedItem(7, 41, 'success'),
  ]);
  await router.push('/repos');
});

afterEach(() => {
  window.WOODPECKER_USER = undefined;
});

describe('runningIndicator', () => {
  it('counts the pending and running pipelines of the feed', async () => {
    const wrapper = await mountShell();

    expect(getPipelineFeed).toHaveBeenCalledTimes(1);
    expect(indicator(wrapper).find('.g-running__count').text()).toBe('2');
    expect(indicator(wrapper).text()).toContain('running');
    expect(indicator(wrapper).attributes('aria-label')).toBe('Pipeline feed (2)');
  });

  it('follows the feed as the event stream updates the store', async () => {
    const wrapper = await mountShell();

    usePipelineStore().setPipeline(7, feedItem(7, 42, 'success'));
    await flushPromises();
    expect(indicator(wrapper).find('.g-running__count').text()).toBe('1');

    usePipelineStore().setPipeline(8, feedItem(8, 6, 'running'));
    usePipelineStore().setPipeline(7, feedItem(7, 43, 'running'));
    await flushPromises();
    expect(indicator(wrapper).find('.g-running__count').text()).toBe('3');
  });

  it('shows zero without the running animation when nothing runs', async () => {
    getPipelineFeed.mockResolvedValue([feedItem(7, 41, 'success')]);
    const wrapper = await mountShell();

    expect(indicator(wrapper).find('.g-running__count').text()).toBe('0');
    expect(indicator(wrapper).find('.g-running__spin').exists()).toBe(false);
    expect(indicator(wrapper).attributes('aria-label')).toBe('Pipeline feed');
  });

  it('opens and closes the feed', async () => {
    const wrapper = await mountShell();
    expect(panel(wrapper).exists()).toBe(false);
    expect(indicator(wrapper).attributes('aria-expanded')).toBe('false');

    await indicator(wrapper).trigger('click');
    expect(panel(wrapper).exists()).toBe(true);
    expect(indicator(wrapper).attributes('aria-expanded')).toBe('true');

    await indicator(wrapper).trigger('click');
    expect(panel(wrapper).exists()).toBe(false);
  });
});

describe('feedPanel', () => {
  async function openFeed() {
    const wrapper = await mountShell();
    await indicator(wrapper).trigger('click');
    return wrapper;
  }

  it('lists the recent pipelines, running first, with status, repository, number, event and age', async () => {
    const wrapper = await openFeed();

    expect(titles(wrapper)).toEqual(['change 42', 'change 5', 'change 41']);
    const first = wrapper.get('.g-feed-item');
    expect(first.get('.g-feed-item__repo').text()).toBe('acme / app');
    expect(first.get('.g-feed-item__meta').text()).toContain('#42');
    expect(first.get('.g-feed-item__meta').text()).toContain('Push');
    expect(first.get('.g-feed-item__meta').text()).toMatch(/ago/);
    expect(first.find('[title="Status: running"]').exists()).toBe(true);
    expect(wrapper.get('aside.g-feed').attributes('aria-label')).toBe('Pipeline feed');
  });

  it('shows only the first line of the message, the whole message as the tooltip', async () => {
    getPipelineFeed.mockResolvedValue([feedItem(7, 42, 'running', 'fix: login\n\nlong body')]);
    const wrapper = await openFeed();

    expect(titles(wrapper)).toEqual(['fix: login']);
    expect(wrapper.get('.g-feed-item__title').attributes('title')).toBe('fix: login\n\nlong body');
  });

  it('renders the message as inline Markdown with emoji, like the upstream feed', async () => {
    getPipelineFeed.mockResolvedValue([feedItem(7, 42, 'running', '**fix** login :tada:')]);
    const wrapper = await openFeed();

    expect(wrapper.get('.g-feed-item__title strong').text()).toBe('fix');
    expect(titles(wrapper)[0]).toContain('🎉');
  });

  it('shows the empty state when there are no pipelines', async () => {
    getPipelineFeed.mockResolvedValue([]);
    const wrapper = await openFeed();

    expect(wrapper.findAll('.g-feed-item')).toHaveLength(0);
    expect(panel(wrapper).text()).toContain('No pipelines have been started yet.');
  });

  it('an item opens its pipeline; the repository name opens the repository', async () => {
    const wrapper = await openFeed();
    const first = wrapper.get('.g-feed-item');
    expect(first.get('.g-feed-item__repo').attributes('href')).toBe('/repos/7');

    await first.get('.g-feed-item__title').trigger('click');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('repo-pipeline');
    expect(router.currentRoute.value.params).toEqual({ repoId: '7', pipelineId: '42' });
  });

  it('a new pipeline from the event stream shows up in the open list', async () => {
    const wrapper = await openFeed();

    usePipelineStore().setPipeline(8, feedItem(8, 9, 'running', 'new work'));
    await flushPromises();

    expect(titles(wrapper)).toContain('new work');
    expect(titles(wrapper).indexOf('new work')).toBeLessThan(titles(wrapper).indexOf('change 41'));
  });

  it('closes with its button, with Esc and with a click outside, and stays closed after a reload', async () => {
    const wrapper = await openFeed();
    await wrapper.get('aside.g-feed button[aria-label="Close"]').trigger('click');
    expect(panel(wrapper).exists()).toBe(false);
    expect(useUserConfig().userConfig.value.isPipelineFeedOpen).toBe(false);

    await indicator(wrapper).trigger('click');
    await panel(wrapper).trigger('keydown', { key: 'Escape' });
    expect(panel(wrapper).exists()).toBe(false);

    await indicator(wrapper).trigger('click');
    // The click-outside helper skips clicks in the same task as the one that opened the panel.
    await new Promise((resolve) => setTimeout(resolve, 0));
    document.getElementById('outside')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    document.getElementById('outside')!.dispatchEvent(new PointerEvent('click', { bubbles: true }));
    await flushPromises();
    expect(panel(wrapper).exists()).toBe(false);
  });

  it('remembers that it is open, as the upstream feed does', async () => {
    useUserConfig().setUserConfig('isPipelineFeedOpen', true);
    const wrapper = await mountShell();
    expect(panel(wrapper).exists()).toBe(true);
  });
});
