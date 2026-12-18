import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import RepoAddView from './RepoAddView.vue';

const getRepoList = vi.fn<(opts?: { all?: boolean }) => Promise<Repo[]>>();
const refreshRepoList = vi.fn<() => Promise<unknown>>();
const activateRepo = vi.fn<(forgeRemoteId: string) => Promise<Repo>>();
vi.mock('~/compositions/useApiClient', () => ({
  default: () => ({ getRepoList, refreshRepoList, activateRepo }),
}));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/repos', name: 'repos', component: view },
    { path: '/repos/add', name: 'repo-add', component: view },
    { path: '/repos/:repoId', name: 'repo', component: view },
    { path: '/repos/:repoId/settings/actions', name: 'repo-settings-actions', component: view },
  ],
});

function forgeRepo(remoteId: string, name: string, extra: Partial<Repo> = {}): Repo {
  return {
    id: 0,
    forge_remote_id: remoteId,
    owner: 'acme',
    name,
    full_name: `acme/${name}`,
    active: false,
    ...extra,
  } as Repo;
}

const REPOS = [
  forgeRepo('11', 'website'),
  forgeRepo('12', 'billing', { id: 3, active: true }),
  forgeRepo('13', 'legacy', { id: 4, active: true, has_no_forge_repo: true }),
  forgeRepo('14', 'terraform', { id: 5 }),
  forgeRepo('15', 'docs', { id: 6, has_forge_name_conflict: true }),
];

async function mountAdd() {
  const wrapper = mount(RepoAddView, { global: { plugins: [router, testI18n] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountAdd>>;
const row = (wrapper: Wrapper, name: string) =>
  wrapper.findAll('.g-add__row').find((r) => r.find('.g-add__name').text() === name)!;
const button = (wrapper: Wrapper, text: string) => wrapper.findAll('button').find((b) => b.text() === text)!;

enableAutoUnmount(afterEach);

beforeEach(async () => {
  vi.clearAllMocks();
  getRepoList.mockResolvedValue(REPOS);
  refreshRepoList.mockResolvedValue(undefined);
  await router.push('/repos/add');
});

describe('repoAddView', () => {
  it('lists every forge repository of the user, sorted by owner and name', async () => {
    const wrapper = await mountAdd();

    expect(getRepoList).toHaveBeenCalledWith({ all: true });
    expect(wrapper.findAll('.g-add__name').map((n) => n.text())).toEqual([
      'billing',
      'docs',
      'legacy',
      'terraform',
      'website',
    ]);
  });

  it('filters the list by the search', async () => {
    const wrapper = await mountAdd();

    await wrapper.get('input[type="search"]').setValue('terraform');

    expect(wrapper.findAll('.g-add__name').map((n) => n.text())).toEqual(['terraform']);
  });

  it('enables a repository, says so and opens it', async () => {
    activateRepo.mockResolvedValue({ ...REPOS[0], id: 9, active: true });
    const wrapper = await mountAdd();

    await row(wrapper, 'website').get('button').trigger('click');
    await flushPromises();

    expect(activateRepo).toHaveBeenCalledWith('11');
    expect(notify).toHaveBeenCalledWith({ title: 'Repository enabled', type: 'success' });
    expect(router.currentRoute.value.name).toBe('repo');
    expect(router.currentRoute.value.params.repoId).toBe('9');
  });

  it('shows an enabled repository as already enabled, linking to it', async () => {
    const wrapper = await mountAdd();

    const billing = row(wrapper, 'billing');
    const link = billing.findAll('a').find((a) => a.text() === 'Already enabled');
    expect(link?.attributes('href')).toBe('/repos/3');
    expect(billing.find('button').exists()).toBe(false);
  });

  it('marks a repository that was enabled before as disabled, with the enable action', async () => {
    const wrapper = await mountAdd();

    const terraform = row(wrapper, 'terraform');
    expect(terraform.get('.g-badge').text()).toBe('Disabled');
    expect(terraform.get('button').text()).toBe('Enable');
    expect(terraform.get('a.g-add__name').attributes('href')).toBe('/repos/5');
  });

  it('says when the forge repository is missing', async () => {
    const wrapper = await mountAdd();

    const legacy = row(wrapper, 'legacy');
    expect(legacy.get('.g-add__state').text()).toBe('Forge repo is missing!');
    expect(legacy.find('button').exists()).toBe(false);
  });

  it('shows a name conflict with the disabled Conflict button and the Actions of the old repository', async () => {
    const wrapper = await mountAdd();

    const docs = row(wrapper, 'docs');
    const conflict = docs.findAll('button').find((b) => b.text() === 'Conflict');
    expect(conflict?.attributes('disabled')).toBeDefined();
    expect(docs.text()).toContain('This repository was recreated on the forge with a new ID');
    expect(docs.text()).toContain('new repo on forge · outdated Woodpecker repo');
    const actions = docs.findAll('a').find((a) => a.text() === 'Actions');
    expect(actions?.attributes('href')).toBe('/repos/6/settings/actions');
  });

  it('refreshes the list from the forge with the upstream call', async () => {
    const wrapper = await mountAdd();

    await button(wrapper, 'Refresh from forge').trigger('click');
    await flushPromises();

    expect(refreshRepoList).toHaveBeenCalledTimes(1);
    expect(getRepoList).toHaveBeenCalledTimes(2);
  });

  it('goes back to the home', async () => {
    const wrapper = await mountAdd();

    await button(wrapper, 'Back').trigger('click');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('repos');
  });
});
