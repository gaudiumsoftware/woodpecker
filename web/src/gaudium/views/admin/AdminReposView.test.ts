import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shallowRef } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Repo } from '~/lib/api/types';

import type { RepoRecent } from '../../lib/gaudium-api';
import GTable from '../../ui/GTable.vue';
import { testI18n } from '../../ui/test-i18n';
import AdminReposView from './AdminReposView.vue';

const api = { getAllRepos: vi.fn(), repairAllRepos: vi.fn() };
vi.mock('~/compositions/useApiClient', () => ({ default: () => api }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const recent: { statuses: unknown } = vi.hoisted(() => ({ statuses: null }));
vi.mock('../../composables/useGaudiumData', () => ({ useRepoStatuses: () => recent }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: view },
    { path: '/repos/:repoId', name: 'repo', component: view },
    { path: '/repos/:repoId/settings', name: 'repo-settings', component: view },
  ],
});

function repo(id: number, fullName: string, active = true): Repo {
  return { id, full_name: fullName, active } as Repo;
}

const page = (start: number, n: number) =>
  Array.from({ length: n }, (_, i) => repo(start + i, `acme/repo-${start + i}`));

async function mountRepos() {
  const wrapper = mount(AdminReposView, { global: { plugins: [router, testI18n] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountRepos>>;
const rows = (wrapper: Wrapper) => wrapper.findAll('tbody tr').filter((r) => !r.find('.g-table__empty').exists());
const button = (selector: string) => document.querySelector<HTMLButtonElement>(`[role="dialog"] ${selector}`);

enableAutoUnmount(afterEach);

beforeEach(async () => {
  vi.clearAllMocks();
  recent.statuses = shallowRef(null);
  api.getAllRepos.mockResolvedValue([repo(1, 'acme/app'), repo(2, 'acme/old', false)]);
  api.repairAllRepos.mockResolvedValue(undefined);
  await router.push('/');
});

describe('adminReposView', () => {
  it('shows the title, the description and one row per repository with its links', async () => {
    const wrapper = await mountRepos();
    const [app, old] = rows(wrapper);

    expect(wrapper.find('h1').text()).toBe('Repositories');
    expect(wrapper.text()).toContain('Repositories that are or were activated on this server.');
    expect(wrapper.findAll('th').map((th) => th.text())).toEqual(['Repository', 'Last pipeline', 'Last 10', '']);
    expect(api.getAllRepos).toHaveBeenCalledWith({ page: 1 });
    expect(app.find('a').text()).toBe('acme/app');
    expect(app.find('[data-badge="disabled"]').exists()).toBe(false);
    expect(old.find('[data-badge="disabled"]').text()).toBe('Disabled');
    expect(app.find('[data-action="view"]').attributes()).toMatchObject({
      href: '/repos/1',
      'aria-label': 'View repository',
    });
    expect(app.find('[data-action="settings"]').attributes()).toMatchObject({
      href: '/repos/1/settings',
      'aria-label': 'Repository settings',
    });
  });

  it('shows the last pipeline and the last 10 where the aggregate knows the repository', async () => {
    const pipelines = [
      { number: 12, status: 'failure', event: 'push', created: 1, started: 1, finished: 2 },
      { number: 11, status: 'success', event: 'push', created: 0, started: 0, finished: 1 },
    ];
    recent.statuses = shallowRef(
      new Map<number, RepoRecent>([[1, { repo_id: 1, pipelines, median_success_duration: null } as RepoRecent]]),
    );
    const wrapper = await mountRepos();
    const [app, old] = rows(wrapper);

    expect(app.findAll('td')[1].text()).toMatch(/^#12 · /);
    expect(
      app
        .findAll('td')[2]
        .findAll('[role="listitem"]')
        .map((i) => i.attributes('title')),
    ).toEqual(['#11 · success', '#12 · failure']);
    expect(old.findAll('td')[1].text()).toBe('—');
    expect(old.findAll('td')[2].text()).toBe('');
  });

  it('loads the next page when the end of the list is reached', async () => {
    api.getAllRepos.mockImplementation(async ({ page: n }: { page: number }) => (n === 1 ? page(1, 50) : page(51, 3)));
    const wrapper = await mountRepos();

    expect(rows(wrapper)).toHaveLength(50);
    (wrapper.findComponent(GTable).vm as unknown as { $emit: (event: 'loadMore') => void }).$emit('loadMore');
    await flushPromises();

    expect(api.getAllRepos).toHaveBeenCalledWith({ page: 2 });
    expect(rows(wrapper)).toHaveLength(53);
  });

  it('filters by name, loading the remaining pages so no repository is missed', async () => {
    api.getAllRepos.mockImplementation(async ({ page: n }: { page: number }) =>
      n === 1 ? page(1, 50) : [repo(99, 'acme/billing')],
    );
    const wrapper = await mountRepos();

    await wrapper.find('input[type="search"]').setValue('BILL');
    await flushPromises();

    expect(api.getAllRepos).toHaveBeenCalledWith({ page: 2 });
    expect(rows(wrapper).map((r) => r.find('a').text())).toEqual(['acme/billing']);

    await wrapper.find('input[type="search"]').setValue('nothing');
    expect(wrapper.find('.g-table__empty').text()).toBe('No repository matches “nothing”.');
  });

  it('says when the server has no repositories', async () => {
    api.getAllRepos.mockResolvedValue([]);
    const wrapper = await mountRepos();

    expect(wrapper.find('.g-table__empty').text()).toBe('There are no repositories yet.');
  });

  it('repairs every repository after confirming, with the upstream toast', async () => {
    const wrapper = await mountRepos();

    await wrapper.find('[data-action="repair"]').trigger('click');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Repair all repositories?');
    button('[data-confirm="ok"]')!.click();
    await flushPromises();

    expect(api.repairAllRepos).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith({ title: 'Repositories repaired', type: 'success' });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('does not repair when the confirmation is cancelled', async () => {
    const wrapper = await mountRepos();

    await wrapper.find('[data-action="repair"]').trigger('click');
    button('[data-confirm="cancel"]')!.click();
    await flushPromises();

    expect(api.repairAllRepos).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
