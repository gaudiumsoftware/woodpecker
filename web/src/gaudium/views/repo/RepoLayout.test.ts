import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { requiredInject } from '~/compositions/useInjectProvide';
import type { Forge, Pipeline, Repo, RepoPermissions, User } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import RepoLayout from './RepoLayout.vue';

const getRepoPermissions = vi.fn<(id: number) => Promise<RepoPermissions>>();
const getRepo = vi.fn<(id: number) => Promise<Repo>>();
const getPipelineList = vi.fn<() => Promise<Pipeline[]>>();
const getForge = vi.fn<(id: number) => Promise<Forge>>();
vi.mock('~/compositions/useApiClient', () => ({
  default: () => ({ getRepoPermissions, getRepo, getPipelineList, getForge }),
}));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

// A page under the layout: shows what the layout provides, as the upstream pages inject it.
const Child = defineComponent({
  setup() {
    const repo = requiredInject('repo');
    const permissions = requiredInject('repo-permissions');
    const pipelines = requiredInject('pipelines');
    return () =>
      h(
        'p',
        { class: 'child' },
        `${repo.value.full_name} push=${permissions.value.push} pipelines=${pipelines.value.length}`,
      );
  },
});
const view = { template: '<div />' };

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: view },
      { path: '/login', name: 'login', component: view },
      { path: '/orgs/:orgId', name: 'org', component: view },
      {
        path: '/repos/:repoId',
        // The layout sits in the route tree, as in router.ts, so its <router-view> renders the page.
        // eslint-disable-next-line ts/no-unsafe-assignment -- the type-aware lint types a .vue import as an error
        component: RepoLayout,
        props: true,
        children: [
          { path: '', name: 'repo', component: Child, meta: { repoHeader: true } },
          {
            path: 'branches',
            meta: { repoHeader: true },
            children: [
              { path: '', name: 'repo-branches', component: Child },
              { path: ':branch', name: 'repo-branch', component: Child },
            ],
          },
          { path: 'pull-requests', name: 'repo-pull-requests', component: Child, meta: { repoHeader: true } },
          { path: 'pipeline/:pipelineId', name: 'repo-pipeline', component: Child },
          { path: 'settings', name: 'repo-settings', component: Child },
          { path: 'manual', name: 'repo-manual', component: Child, meta: { repoHeader: true } },
        ],
      },
    ],
  });
}

const REPO = {
  id: 7,
  forge_id: 1,
  org_id: 3,
  owner: 'acme',
  name: 'app',
  full_name: 'acme/app',
  forge_url: 'https://forge.example.com/acme/app',
  default_branch: 'main',
  visibility: 'private',
  pr_enabled: true,
  allow_pr: true,
} as Repo;

const ALL: RepoPermissions = { pull: true, push: true, admin: true, synced: Date.now() / 1000 };
const READ_ONLY: RepoPermissions = { pull: true, push: false, admin: false, synced: Date.now() / 1000 };
const ALICE = { id: 1, login: 'alice', admin: false, forge_id: 1 } as User;

let router: ReturnType<typeof makeRouter>;

async function mountAt(
  path: string,
  { repo = REPO, permissions = ALL }: { repo?: Repo; permissions?: RepoPermissions } = {},
) {
  getRepoPermissions.mockResolvedValue(permissions);
  getRepo.mockResolvedValue(repo);
  getPipelineList.mockResolvedValue([{ id: 70, number: 70, status: 'success', created: 1 } as Pipeline]);
  getForge.mockResolvedValue({ id: 1, type: 'github' } as Forge);
  router = makeRouter();
  await router.push(path);
  const wrapper = mount({ template: '<router-view />' }, { global: { plugins: [router, testI18n] } });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountAt>>;
const part = (wrapper: Wrapper, name: string) => wrapper.find(`[data-repo="${name}"]`);
const tabs = (wrapper: Wrapper) => wrapper.findAll('.g-tabs a').map((a) => [a.text(), a.attributes('href')]);

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  localStorage.clear();
  window.WOODPECKER_USER = ALICE;
});

afterEach(() => {
  window.WOODPECKER_USER = undefined;
});

describe('repoLayout', () => {
  it('loads the permissions, the repository and its first page of pipelines, and provides them to the page', async () => {
    const wrapper = await mountAt('/repos/7');

    expect(getRepoPermissions).toHaveBeenCalledWith(7);
    expect(getRepo).toHaveBeenCalledWith(7);
    expect(getPipelineList).toHaveBeenCalledWith(7, { page: undefined, perPage: 50 });
    expect(wrapper.find('.child').text()).toBe('acme/app push=true pipelines=1');
  });

  it('records the visit for the recently visited repositories of the home', async () => {
    await mountAt('/repos/7');

    expect(localStorage.getItem('woodpecker:repo-last-access')).toContain('7');
  });

  it('shows the name, owner, default branch, visibility, badge and a link to the forge', async () => {
    const wrapper = await mountAt('/repos/7');

    expect(wrapper.find('h1').text()).toBe('app');
    expect(part(wrapper, 'owner').attributes('href')).toBe('/orgs/3');
    expect(part(wrapper, 'owner').text()).toBe('acme');
    expect(wrapper.find('.g-repo__chip').text()).toBe('main');
    expect(part(wrapper, 'visibility').text()).toBe('Private');
    expect(wrapper.find('.g-repo__badge img').attributes('src')).toBe('/api/badges/7/status.svg');
    expect(wrapper.find('.g-repo__badge').attributes('href')).toBe('/api/badges/7/status.svg');
    expect(part(wrapper, 'forge').attributes()).toMatchObject({
      href: 'https://forge.example.com/acme/app',
      title: 'Open repository in forge',
      target: '_blank',
    });
    expect(part(wrapper, 'forge').text()).toBe('GitHub');
  });

  it('has the Pipelines, Branches and Pull requests tabs by route name', async () => {
    const wrapper = await mountAt('/repos/7/branches/feature%2Fx');

    expect(tabs(wrapper)).toEqual([
      ['Pipelines', '/repos/7'],
      ['Branches', '/repos/7/branches'],
      ['Pull requests', '/repos/7/pull-requests'],
    ]);
    expect(wrapper.find('.g-tabs a[aria-current="page"]').text()).toBe('Branches');
  });

  it('leaves out the Pull requests tab when the forge or the repository has them off', async () => {
    const wrapper = await mountAt('/repos/7', { repo: { ...REPO, allow_pr: false } });

    expect(tabs(wrapper).map(([label]) => label)).toEqual(['Pipelines', 'Branches']);
  });

  it('offers settings to an admin and "Run pipeline" to a user with push', async () => {
    const wrapper = await mountAt('/repos/7');

    expect(part(wrapper, 'settings').attributes('href')).toBe('/repos/7/settings');
    expect(part(wrapper, 'run').attributes('href')).toBe('/repos/7/manual');
    expect(part(wrapper, 'run').text()).toBe('Run pipeline');
  });

  it('swaps "Run pipeline" for "Show pipelines" on the manual pipeline page', async () => {
    const wrapper = await mountAt('/repos/7/manual');

    expect(part(wrapper, 'run').exists()).toBe(false);
    expect(part(wrapper, 'show-pipelines').attributes('href')).toBe('/repos/7');
  });

  it('hides "Run pipeline" and settings without push and admin permission', async () => {
    const wrapper = await mountAt('/repos/7', { permissions: READ_ONLY });

    expect(part(wrapper, 'run').exists()).toBe(false);
    expect(part(wrapper, 'show-pipelines').exists()).toBe(false);
    expect(part(wrapper, 'settings').exists()).toBe(false);
    expect(part(wrapper, 'forge').exists()).toBe(true);
  });

  it('renders a public repository read-only for a guest', async () => {
    window.WOODPECKER_USER = undefined;
    const wrapper = await mountAt('/repos/7', {
      repo: { ...REPO, visibility: 'public' } as Repo,
      permissions: READ_ONLY,
    });

    expect(wrapper.find('h1').text()).toBe('app');
    expect(part(wrapper, 'visibility').text()).toBe('Public');
    expect(wrapper.findAll('[data-repo="run"], [data-repo="settings"]')).toHaveLength(0);
    expect(wrapper.find('.child').exists()).toBe(true);
  });

  it('sends a guest without access to the login, back to this page afterwards', async () => {
    window.WOODPECKER_USER = undefined;
    const wrapper = await mountAt('/repos/7/branches', { permissions: { ...READ_ONLY, pull: false } });

    expect(notify).toHaveBeenCalledWith({ type: 'error', title: 'You are not allowed to access this repository' });
    expect(router.currentRoute.value.name).toBe('login');
    expect(router.currentRoute.value.query).toEqual({ url: '/repos/7/branches' });
    expect(getRepo).not.toHaveBeenCalled();
    expect(wrapper.find('.g-repo').exists()).toBe(false);
  });

  it('sends a signed-in user without access home', async () => {
    await mountAt('/repos/7', { permissions: { ...READ_ONLY, pull: false } });

    expect(notify).toHaveBeenCalledWith({ type: 'error', title: 'You are not allowed to access this repository' });
    expect(router.currentRoute.value.name).toBe('home');
  });

  it('leaves a missing repository to the global API error handler and renders nothing', async () => {
    getRepoPermissions.mockReset();
    router = makeRouter();
    await router.push('/repos/404');
    getRepoPermissions.mockRejectedValue(new Error('not found'));
    const wrapper = mount({ template: '<router-view />' }, { global: { plugins: [router, testI18n] } });
    await flushPromises();

    expect(getRepoPermissions).toHaveBeenCalledWith(404);
    expect(getRepo).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
    expect(wrapper.find('.g-repo').exists()).toBe(false);
    expect(wrapper.find('.child').exists()).toBe(false);
    expect(router.currentRoute.value.path).toBe('/repos/404');
  });

  it('draws no header on pages that have their own, and still provides the repository', async () => {
    const wrapper = await mountAt('/repos/7/pipeline/70');

    expect(wrapper.find('.g-repo').exists()).toBe(false);
    expect(wrapper.find('.child').text()).toBe('acme/app push=true pipelines=1');
  });

  it('warns that the access is read-only when the permission sync with the forge failed', async () => {
    const wrapper = await mountAt('/repos/7', { permissions: { ...READ_ONLY, synced: 0 } });

    expect(wrapper.find('.g-repo__warning').text()).toContain('could not be synced with the forge');
  });

  it('loads the other repository when the id changes', async () => {
    await mountAt('/repos/7');
    getRepo.mockResolvedValue({ ...REPO, id: 8, full_name: 'acme/api' });

    await router.push('/repos/8');
    await flushPromises();

    expect(getRepoPermissions).toHaveBeenLastCalledWith(8);
    expect(getRepo).toHaveBeenLastCalledWith(8);
  });
});
