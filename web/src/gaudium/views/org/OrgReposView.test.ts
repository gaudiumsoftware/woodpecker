import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Org, OrgPermissions, Pipeline, Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import OrgReposView from './OrgReposView.vue';

const getRepoList = vi.fn<() => Promise<Repo[]>>();
const getAllRepos = vi.fn<() => Promise<Repo[]>>();
const _get = vi.fn<(path: string) => Promise<unknown>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getRepoList, getAllRepos, _get }) }));

interface AuthUser {
  id: number;
  admin: boolean;
}
const auth = vi.hoisted((): { user?: AuthUser } => ({ user: { id: 1, admin: false } }));
vi.mock('~/compositions/useAuthentication', () => ({ default: () => auth }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'home', component: view },
    { path: '/orgs/:orgId', name: 'org', component: view },
    { path: '/orgs/:orgId/settings/secrets', name: 'org-settings-secrets', component: view },
    { path: '/user', name: 'user', component: view },
    { path: '/repos/add', name: 'repo-add', component: view },
    { path: '/repos/:repoId', name: 'repo', component: view },
  ],
});

const now = Math.floor(Date.now() / 1000);

function repo(id: number, owner: string, name: string, orgId: number, status?: Pipeline['status'], age = id): Repo {
  return {
    id,
    owner,
    name,
    org_id: orgId,
    full_name: `${owner}/${name}`,
    last_pipeline: status ? ({ number: id, status, event: 'push', created: now - age * 60 } as Pipeline) : undefined,
  } as Repo;
}

// Organization 7 is acme; 8 is another one the user also follows.
const REPOS = [
  repo(1, 'acme', 'gateway', 7, 'success', 3),
  repo(2, 'acme', 'billing', 7, 'failure', 1),
  repo(3, 'acme', 'docs', 7),
  repo(4, 'globex', 'portal', 8, 'running', 2),
];

const ACME = { id: 7, name: 'acme', is_user: false } as Org;

async function mountOrg(org: Org = ACME, permissions: OrgPermissions = { member: true, admin: true }) {
  await router.push(`/orgs/${org.id}`);
  const wrapper = mount(OrgReposView, {
    global: {
      plugins: [router, testI18n],
      stubs: { PipelineStatusIcon: true },
      provide: { org: ref(org), 'org-permissions': ref(permissions) },
    },
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountOrg>>;
const names = (wrapper: Wrapper) => wrapper.findAll('tbody .g-org__name').map((n) => n.text());

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  auth.user = { id: 1, admin: false };
  getRepoList.mockResolvedValue(REPOS);
  getAllRepos.mockResolvedValue([]);
  _get.mockResolvedValue([]);
});

describe('orgReposView', () => {
  it('titles the page with the organization and lists only its repositories, by last pipeline', async () => {
    const wrapper = await mountOrg();

    expect(wrapper.get('h1').text()).toBe('acme');
    expect(getRepoList).toHaveBeenCalledTimes(1);
    expect(names(wrapper)).toEqual(['billing', 'gateway', 'docs']);
  });

  it('searches the repositories of the organization as the user types', async () => {
    const wrapper = await mountOrg();

    await wrapper.get('input[type="search"]').setValue('gate');
    expect(names(wrapper)).toEqual(['gateway']);

    await wrapper.get('input[type="search"]').setValue('portal');
    expect(names(wrapper)).toEqual([]);
    expect(wrapper.get('tbody').text()).toBe('No results found');
  });

  it('opens a repository from its row', async () => {
    const wrapper = await mountOrg();

    await wrapper.findAll('tbody tr')[0].trigger('click');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('repo');
    expect(router.currentRoute.value.params.repoId).toBe('2');
  });

  it('shows the upstream empty text when the organization has no repositories', async () => {
    const wrapper = await mountOrg({ id: 9, name: 'initech', is_user: false } as Org);

    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.text()).toContain('This organization/user has no projects yet');
  });

  it('offers the settings to an organization admin, leading to the organization secrets', async () => {
    const wrapper = await mountOrg();

    const settings = wrapper.get('[data-action="settings"]');
    expect(settings.text()).toBe('Settings');
    expect(settings.attributes('href')).toBe('/orgs/7/settings/secrets');
  });

  it('leads the settings of a personal namespace to the account settings', async () => {
    const wrapper = await mountOrg({ id: 5, name: 'alice', is_user: true } as Org);

    expect(wrapper.get('[data-action="settings"]').attributes('href')).toBe('/user');
  });

  it('hides the settings from a member who is not an organization admin', async () => {
    const wrapper = await mountOrg(ACME, { member: true, admin: false });

    expect(wrapper.find('[data-action="settings"]').exists()).toBe(false);
  });

  it('hides the add action from a guest', async () => {
    auth.user = undefined;
    const wrapper = await mountOrg(ACME, { member: false, admin: false });

    expect(wrapper.find('[data-action="add"]').exists()).toBe(false);
    expect(names(wrapper)).toEqual(['billing', 'gateway', 'docs']);
  });
});
