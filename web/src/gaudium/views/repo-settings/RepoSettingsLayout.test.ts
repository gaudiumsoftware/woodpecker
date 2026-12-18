import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, inject, ref } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

import type { Repo, RepoPermissions } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import RepoSettingsLayout from './RepoSettingsLayout.vue';
import { RELOAD_SETTINGS_COUNTS } from './settings-counts';

const getSecretList = vi.fn();
const getCronList = vi.fn();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getSecretList, getCronList }) }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

// A section that asks for a recount, as the secrets and crons sections do after a change.
let reloadCounts: (() => void) | undefined;
const section = defineComponent({
  setup() {
    reloadCounts = inject(RELOAD_SETTINGS_COUNTS);
    return () => h('p', { class: 'section' }, 'section');
  },
});
const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'home', component: view },
    { path: '/repos/:repoId', name: 'repo', component: view },
    {
      path: '/repos/:repoId/settings',
      component: defineComponent({ setup: () => () => h(RepoSettingsLayout) }),
      children: [
        { path: '', name: 'repo-settings', component: section },
        { path: 'secrets', name: 'repo-settings-secrets', component: section },
        { path: 'registries', name: 'repo-settings-registries', component: section },
        { path: 'crons', name: 'repo-settings-crons', component: section },
        { path: 'badge', name: 'repo-settings-badge', component: section },
        { path: 'actions', name: 'repo-settings-actions', component: section },
        { path: 'extensions', name: 'repo-settings-extensions', component: section },
      ],
    },
  ],
});

const REPO = { id: 7, name: 'app', full_name: 'acme/app', org_id: 3 } as Repo;
const ADMIN: RepoPermissions = { pull: true, push: true, admin: true, synced: 0 };

async function mountSettings(permissions: RepoPermissions = ADMIN) {
  await router.push('/repos/7/settings/secrets');
  const wrapper = mount(
    { render: () => h(RouterView) },
    {
      global: { plugins: [router, testI18n], provide: { repo: ref(REPO), 'repo-permissions': ref(permissions) } },
      attachTo: document.body,
    },
  );
  await flushPromises();
  return wrapper;
}

const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i }));

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  reloadCounts = undefined;
  getSecretList.mockResolvedValue(many(3));
  getCronList.mockImplementation(async (_id: number, { page }: { page: number }) => (page === 1 ? many(50) : many(2)));
});

describe('repoSettingsLayout', () => {
  it('lists the seven sections in the upstream order, with the section shown beside', async () => {
    const wrapper = await mountSettings();
    const links = wrapper.findAll('.g-snl__item');

    expect(links.map((a) => a.find('.g-snl__label').text())).toEqual([
      'Project',
      'Secrets',
      'Registries',
      'Crons',
      'Badge',
      'Extensions',
      'Actions',
    ]);
    expect(links.map((a) => a.attributes('href'))).toEqual([
      '/repos/7/settings',
      '/repos/7/settings/secrets',
      '/repos/7/settings/registries',
      '/repos/7/settings/crons',
      '/repos/7/settings/badge',
      '/repos/7/settings/extensions',
      '/repos/7/settings/actions',
    ]);
    expect(links[1].attributes('aria-current')).toBe('page');
    expect(wrapper.find('.section').exists()).toBe(true);
    expect(wrapper.find('.g-snl__back').attributes('href')).toBe('/repos/7');
    expect(wrapper.find('.g-snl__back').text()).toBe('app');
  });

  it('counts the repository secrets and every page of crons', async () => {
    const wrapper = await mountSettings();
    const count = (index: number) => wrapper.findAll('.g-snl__item')[index].find('.g-snl__count');

    expect(getSecretList).toHaveBeenCalledWith(7, { page: 1 });
    expect(getCronList).toHaveBeenCalledWith(7, { page: 2 });
    expect(count(1).text()).toBe('3');
    expect(count(3).text()).toBe('52');
    expect(count(0).exists()).toBe(false);
    expect(count(2).exists()).toBe(false);
  });

  it('counts again when a section asks', async () => {
    const wrapper = await mountSettings();
    getSecretList.mockResolvedValue(many(4));

    reloadCounts?.();
    await flushPromises();

    expect(wrapper.findAll('.g-snl__item')[1].find('.g-snl__count').text()).toBe('4');
  });

  it('sends a user without admin permission home with the upstream error', async () => {
    const wrapper = await mountSettings({ ...ADMIN, admin: false });

    expect(notify).toHaveBeenCalledWith({
      type: 'error',
      title: 'You are not allowed to access the settings of this repository',
    });
    expect(router.currentRoute.value.name).toBe('home');
    expect(getSecretList).not.toHaveBeenCalled();
    expect(wrapper.find('.g-snl').exists()).toBe(false);
  });
});
