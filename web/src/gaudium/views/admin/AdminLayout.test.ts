import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, inject } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

import { testI18n } from '../../ui/test-i18n';
import { RELOAD_ADMIN_COUNTS, SET_ADMIN_QUEUE_COUNT } from './admin-counts';
import AdminLayout from './AdminLayout.vue';

const api = {
  getAllRepos: vi.fn(),
  getUsers: vi.fn(),
  getAgents: vi.fn(),
  getQueueInfo: vi.fn(),
};
vi.mock('~/compositions/useApiClient', () => ({ default: () => api }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const auth = vi.hoisted(() => ({ user: { admin: true } }));
vi.mock('~/compositions/useAuthentication', () => ({ default: () => auth }));
vi.mock('~/compositions/useConfig', () => ({ default: () => ({ version: '3.21.0-g1' }) }));

let reloadCounts: (() => void) | undefined;
let setQueueCount: ((count: number) => void) | undefined;
const section = defineComponent({
  setup() {
    reloadCounts = inject(RELOAD_ADMIN_COUNTS);
    setQueueCount = inject(SET_ADMIN_QUEUE_COUNT);
    return () => h('p', { class: 'section' }, 'section');
  },
});
const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'home', component: view },
    {
      path: '/admin',
      component: defineComponent({ setup: () => () => h(AdminLayout) }),
      children: [
        { path: '', name: 'admin-settings', component: section },
        { path: 'secrets', name: 'admin-settings-secrets', component: section },
        { path: 'registries', name: 'admin-settings-registries', component: section },
        { path: 'repos', name: 'admin-settings-repos', component: section },
        { path: 'users', name: 'admin-settings-users', component: section },
        { path: 'orgs', name: 'admin-settings-orgs', component: section },
        { path: 'agents', name: 'admin-settings-agents', component: section },
        { path: 'queue', name: 'admin-settings-queue', component: section },
        {
          path: 'forges',
          component: { render: () => h(RouterView) },
          children: [
            { path: '', name: 'admin-settings-forges', component: section },
            { path: ':forgeId', name: 'admin-settings-forge', component: section },
          ],
        },
      ],
    },
  ],
});

async function mountAdmin(path = '/admin/users') {
  await router.push(path);
  const wrapper = mount({ render: () => h(RouterView) }, { global: { plugins: [router, testI18n] } });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountAdmin>>;
const count = (wrapper: Wrapper, index: number) => wrapper.findAll('.g-snl__item')[index].find('.g-snl__count');
const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i }));

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = { admin: true };
  reloadCounts = undefined;
  api.getAllRepos.mockImplementation(async ({ page }: { page: number }) => (page === 1 ? many(50) : many(7)));
  api.getUsers.mockResolvedValue(many(4));
  api.getAgents.mockResolvedValue(many(3));
  api.getQueueInfo.mockResolvedValue({
    running: many(1),
    pending: many(2),
    waiting_on_deps: many(6),
    stats: {},
    paused: false,
  });
});

describe('adminLayout', () => {
  it('lists the nine sections in the upstream order, with the section shown beside', async () => {
    const wrapper = await mountAdmin();
    const links = wrapper.findAll('.g-snl__item');

    expect(links.map((a) => a.find('.g-snl__label').text())).toEqual([
      'Info',
      'Secrets',
      'Registries',
      'Repositories',
      'Users',
      'Organizations',
      'Agents',
      'Queue',
      'Forges',
    ]);
    expect(links.map((a) => a.attributes('href'))).toEqual([
      '/admin',
      '/admin/secrets',
      '/admin/registries',
      '/admin/repos',
      '/admin/users',
      '/admin/orgs',
      '/admin/agents',
      '/admin/queue',
      '/admin/forges',
    ]);
    expect(links[4].attributes('aria-current')).toBe('page');
    expect(wrapper.find('.section').exists()).toBe(true);
    expect(wrapper.find('.g-snl__title').text()).toBe('Administration');
    expect(wrapper.find('.g-snl__subtitle').text()).toContain('3.21.0-g1');
  });

  it('counts repositories, users and agents across pages, and every task in the queue', async () => {
    const wrapper = await mountAdmin();

    expect(api.getAllRepos).toHaveBeenCalledWith({ page: 2 });
    expect(api.getUsers).toHaveBeenCalledWith({ page: 1 });
    expect(api.getAgents).toHaveBeenCalledWith({ page: 1 });
    expect(api.getQueueInfo).toHaveBeenCalledTimes(1);
    expect(count(wrapper, 3).text()).toBe('57');
    expect(count(wrapper, 4).text()).toBe('4');
    expect(count(wrapper, 6).text()).toBe('3');
    expect(count(wrapper, 7).text()).toBe('9');
    for (const index of [0, 1, 2, 5, 8]) expect(count(wrapper, index).exists()).toBe(false);
  });

  it('goes without a count whose request fails', async () => {
    api.getQueueInfo.mockRejectedValue(new Error('down'));
    const wrapper = await mountAdmin();

    expect(count(wrapper, 7).exists()).toBe(false);
    expect(count(wrapper, 4).text()).toBe('4');
  });

  it('counts again when a section asks', async () => {
    const wrapper = await mountAdmin();
    api.getUsers.mockResolvedValue(many(5));

    reloadCounts?.();
    await flushPromises();

    expect(count(wrapper, 4).text()).toBe('5');
  });

  it('takes the queue count the queue section hands over, without asking the server again', async () => {
    const wrapper = await mountAdmin();

    setQueueCount?.(2);
    await flushPromises();

    expect(count(wrapper, 7).text()).toBe('2');
    expect(api.getQueueInfo).toHaveBeenCalledTimes(1);
  });

  it('marks Forges as current on a forge page', async () => {
    const wrapper = await mountAdmin('/admin/forges/2');

    expect(wrapper.findAll('.g-snl__item')[8].attributes('aria-current')).toBe('page');
  });

  it('sends a user who is not a server admin home with the upstream error', async () => {
    auth.user = { admin: false };
    const wrapper = await mountAdmin();

    expect(notify).toHaveBeenCalledWith({ type: 'error', title: 'You are not allowed to access server settings' });
    expect(router.currentRoute.value.name).toBe('home');
    expect(api.getAllRepos).not.toHaveBeenCalled();
    expect(wrapper.find('.g-snl').exists()).toBe(false);
  });
});
