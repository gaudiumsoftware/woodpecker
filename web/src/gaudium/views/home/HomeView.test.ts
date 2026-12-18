import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Pipeline, Repo } from '~/lib/api/types';

import type { RepoRecent } from '../../lib/gaudium-api';
import { testI18n } from '../../ui/test-i18n';
import HomeView from './HomeView.vue';

const getRepoList = vi.fn<() => Promise<Repo[]>>();
const refreshRepoList = vi.fn<() => Promise<unknown>>();
const _get = vi.fn<(path: string) => Promise<unknown>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getRepoList, refreshRepoList, _get }) }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/repos', name: 'repos', component: view },
    { path: '/repos/add', name: 'repo-add', component: view },
    { path: '/repos/:repoId', name: 'repo', component: view },
  ],
});

const now = Math.floor(Date.now() / 1000);

function repo(id: number, name: string, status?: Pipeline['status'], age = id): Repo {
  return {
    id,
    owner: 'acme',
    name,
    full_name: `acme/${name}`,
    last_pipeline: status ? ({ number: id, status, event: 'push', created: now - age * 60 } as Pipeline) : undefined,
  } as Repo;
}

function recentOf(repos: Repo[]): RepoRecent[] {
  return repos.map((r) => ({
    repo_id: r.id,
    pipelines: r.last_pipeline
      ? [
          {
            number: r.last_pipeline.number,
            status: r.last_pipeline.status,
            event: 'push',
            created: r.last_pipeline.created,
            started: 0,
            finished: 0,
          },
          { number: r.last_pipeline.number - 1, status: 'success', event: 'push', created: 0, started: 0, finished: 0 },
        ]
      : [],
    median_success_duration: r.last_pipeline ? 75 : null,
  }));
}

// Newest pipeline first: gateway (1 min), billing (2), frontend (3), payments (4), search (5), docs (none).
const REPOS = [
  repo(2, 'billing', 'failure', 2),
  repo(3, 'frontend', 'running', 3),
  repo(1, 'gateway', 'success', 1),
  repo(4, 'payments', 'error', 4),
  repo(5, 'search', 'success', 5),
  repo(6, 'docs'),
];

function serve(repos: Repo[], recent: () => Promise<unknown> = async () => recentOf(repos)) {
  getRepoList.mockResolvedValue(repos);
  _get.mockImplementation(async (path) => {
    if (path.startsWith('/api/gaudium/user/repos/recent')) return recent();
    throw new Error(`unexpected ${path}`);
  });
}

async function mountHome() {
  const wrapper = mount(HomeView, {
    global: { plugins: [router, testI18n], stubs: { PipelineStatusIcon: true } },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountHome>>;
const names = (wrapper: Wrapper) => wrapper.findAll('tbody .g-home__name').map((n) => n.text());
const filterButton = (wrapper: Wrapper, label: string) =>
  wrapper.findAll('.g-seg__option').find((b) => b.text().startsWith(label))!;

enableAutoUnmount(afterEach);

beforeEach(async () => {
  setActivePinia(createPinia());
  localStorage.clear();
  vi.clearAllMocks();
  refreshRepoList.mockResolvedValue(undefined);
  await router.push('/repos');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('homeView', () => {
  it('loads 108 repositories with at most 3 data requests, the statuses of all in one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const many = Array.from({ length: 108 }, (_, i) => repo(i + 1, `service-${i + 1}`, 'success', i + 1));
    serve(many);

    const wrapper = await mountHome();
    await vi.advanceTimersByTimeAsync(5000);
    await flushPromises();

    const recentCalls = _get.mock.calls.filter(([path]) => path.startsWith('/api/gaudium/user/repos/recent'));
    expect(getRepoList).toHaveBeenCalledTimes(1);
    expect(recentCalls[0][0]).toBe('/api/gaudium/user/repos/recent?n=10');
    expect(getRepoList.mock.calls.length + _get.mock.calls.length).toBeLessThanOrEqual(3);
    expect(wrapper.findAll('tbody tr')).toHaveLength(108);
    expect(wrapper.findAll('tbody [role="list"]')).toHaveLength(108);
  });

  it('lists every repository sorted by the last pipeline, with its columns', async () => {
    serve(REPOS);
    const wrapper = await mountHome();

    expect(names(wrapper)).toEqual(['gateway', 'billing', 'frontend', 'payments', 'search', 'docs']);
    const headers = wrapper.findAll('thead th').map((th) => th.text());
    expect(headers).toEqual(['Status', 'Repository', 'Last pipeline', 'Last 10', 'Median', 'When']);

    const billing = wrapper.findAll('tbody tr')[1];
    const cells = billing.findAll('td');
    expect(cells[1].text()).toBe('billingacme');
    expect(cells[2].text()).toBe('#2 · Push');
    expect(cells[3].findAll('[role="listitem"]').map((i) => i.attributes('title'))).toEqual([
      '#1 · success',
      '#2 · failure',
    ]);
    expect(cells[4].text()).toBe('1m 15s');
    expect(cells[5].text()).toBe('2 minutes ago');
  });

  it('shows the empty-state words and "—" for a repository without pipelines', async () => {
    serve(REPOS);
    const wrapper = await mountHome();

    const docs = wrapper.findAll('tbody tr')[5].findAll('td');
    expect(docs[2].text()).toBe('No pipelines have been started yet.');
    expect(docs[4].text()).toBe('—');
    expect(docs[5].text()).toBe('—');
  });

  it('filters by Failing and Running, with the count of each', async () => {
    serve(REPOS);
    const wrapper = await mountHome();

    expect(wrapper.findAll('.g-seg__option').map((b) => b.text())).toEqual(['All 6', 'Failing 2', 'Running 1']);

    await filterButton(wrapper, 'Failing').trigger('click');
    expect(names(wrapper)).toEqual(['billing', 'payments']);

    await filterButton(wrapper, 'Running').trigger('click');
    expect(names(wrapper)).toEqual(['frontend']);

    await filterButton(wrapper, 'All').trigger('click');
    expect(names(wrapper)).toHaveLength(6);
  });

  it('searches by repository name and says when nothing matches', async () => {
    serve(REPOS);
    const wrapper = await mountHome();

    await wrapper.get('input[type="search"]').setValue('payments');
    expect(names(wrapper)).toEqual(['payments']);

    await wrapper.get('input[type="search"]').setValue('zzzzzz');
    expect(names(wrapper)).toEqual([]);
    expect(wrapper.get('tbody').text()).toBe('No results found');
  });

  it('opens the repository when a row is clicked', async () => {
    serve(REPOS);
    const wrapper = await mountHome();

    await wrapper.findAll('tbody tr')[0].trigger('click');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('repo');
    expect(router.currentRoute.value.params.repoId).toBe('1');
  });

  it('shows the recently visited repositories as cards, most recent access first', async () => {
    localStorage.setItem(
      'woodpecker:repo-last-access',
      JSON.stringify([
        [4, 100],
        [2, 300],
      ]),
    );
    serve(REPOS);
    const wrapper = await mountHome();

    const cards = wrapper.findAll('.g-repo-card__name').map((n) => n.text());
    expect(wrapper.text()).toContain('Recently visited');
    expect(cards).toEqual(['billing', 'payments']);
  });

  it('leaves out the recently visited section when nothing was visited', async () => {
    serve(REPOS);
    const wrapper = await mountHome();

    expect(wrapper.text()).not.toContain('Recently visited');
    expect(wrapper.find('.g-repo-card').exists()).toBe(false);
  });

  it('shows the empty state with "Add repository" when the user has no repositories', async () => {
    serve([]);
    const wrapper = await mountHome();

    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.text()).toContain('No active repositories yet');
    const add = wrapper.findAll('.g-empty a').find((a) => a.text() === 'Add repository');
    expect(add?.attributes('href')).toBe('/repos/add');
  });

  it('renders the list without strips or medians, and no toast, when the aggregate endpoint fails', async () => {
    serve(REPOS, async () => {
      throw new Error('boom');
    });
    const wrapper = await mountHome();

    expect(names(wrapper)).toHaveLength(6);
    expect(wrapper.find('tbody [role="list"]').exists()).toBe(false);
    expect(wrapper.findAll('tbody tr')[0].findAll('td')[4].text()).toBe('—');
    expect(notify).not.toHaveBeenCalled();
  });

  it('refreshes from the forge with the upstream call, then reloads the list and the statuses', async () => {
    serve(REPOS);
    const wrapper = await mountHome();
    const refresh = wrapper.findAll('button').find((b) => b.text() === 'Refresh from forge')!;

    await refresh.trigger('click');
    await flushPromises();

    expect(refreshRepoList).toHaveBeenCalledTimes(1);
    expect(getRepoList).toHaveBeenCalledTimes(2);
    expect(_get.mock.calls.filter(([path]) => path.startsWith('/api/gaudium/user/repos/recent'))).toHaveLength(2);
  });

  it('links "Add repository" in the header to the add screen', async () => {
    serve(REPOS);
    const wrapper = await mountHome();

    const add = wrapper.findAll('.g-phd a').find((a) => a.text() === 'Add repository');
    expect(add?.attributes('href')).toBe('/repos/add');
  });
});
