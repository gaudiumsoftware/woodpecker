import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

import type { Forge } from '~/lib/api/types';

import { testI18n } from '../../../ui/test-i18n';
import AdminForgeCreateView from './AdminForgeCreateView.vue';
import AdminForgesView from './AdminForgesView.vue';
import AdminForgeView from './AdminForgeView.vue';

const api = {
  getForges: vi.fn(),
  getForge: vi.fn(),
  createForge: vi.fn(),
  updateForge: vi.fn(),
  deleteForge: vi.fn(),
};
vi.mock('~/compositions/useApiClient', () => ({ default: () => api }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const github: Forge = { id: 1, type: 'github', url: 'https://github.com', client: 'gh-client' };
const gitea: Forge = { id: 2, type: 'gitea', url: 'https://git.acme.test', name: 'Acme Git', client: 'gt-client' };

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/admin/forges',
        component: { render: () => h(RouterView) },
        children: [
          {
            path: '',
            name: 'admin-settings-forges',
            component: defineComponent({ setup: () => () => h(AdminForgesView) }),
          },
          {
            path: 'create',
            name: 'admin-settings-forge-create',
            component: defineComponent({ setup: () => () => h(AdminForgeCreateView) }),
          },
          {
            path: ':forgeId',
            name: 'admin-settings-forge',
            component: defineComponent({ setup: () => () => h(AdminForgeView) }),
          },
        ],
      },
    ],
  });
}

let router: ReturnType<typeof makeRouter>;

async function mountAt(path: string) {
  router = makeRouter();
  await router.push(path);
  const wrapper = mount(
    { render: () => h(RouterView) },
    { global: { plugins: [router, testI18n] }, attachTo: document.body },
  );
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountAt>>;
const rows = (wrapper: Wrapper) => wrapper.findAll('tbody tr').filter((r) => !r.find('.g-table__empty').exists());

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  api.getForges.mockResolvedValue([github, gitea]);
  api.getForge.mockImplementation(async (id: number) => (id === 1 ? github : gitea));
  api.createForge.mockImplementation(async (forge: Partial<Forge>) => ({ ...forge, id: 9 }));
  api.updateForge.mockResolvedValue(undefined);
  api.deleteForge.mockResolvedValue(undefined);
});

describe('adminForgesView', () => {
  it('lists the forges with the upstream call: name, type and URL', async () => {
    const wrapper = await mountAt('/admin/forges');

    expect(api.getForges).toHaveBeenCalledWith({ page: 1 });
    const [first, second] = rows(wrapper);
    expect(first.find('[data-cell="name"]').text()).toBe('github.com');
    expect(first.find('[data-badge="type"]').text()).toBe('github');
    expect(first.find('[data-badge="primary"]').exists()).toBe(true);
    expect(first.find('[data-cell="url"]').text()).toBe('https://github.com');
    expect(second.find('[data-cell="name"]').text()).toBe('Acme Git');
    expect(second.find('[data-badge="primary"]').exists()).toBe(false);
    expect(second.find('[data-action="edit"]').attributes('href')).toBe('/admin/forges/2');
    expect(wrapper.find('[data-action="add"]').attributes('href')).toBe('/admin/forges/create');
  });

  it('deletes a forge only after the confirmation, the primary one included as upstream allows', async () => {
    const wrapper = await mountAt('/admin/forges');

    await rows(wrapper)[0].find('[data-action="delete"]').trigger('click');
    expect(api.deleteForge).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'Do you really want to delete this forge?',
    );

    document.querySelector<HTMLButtonElement>('[data-confirm="ok"]')!.click();
    await flushPromises();

    expect(api.deleteForge).toHaveBeenCalledWith(github);
    expect(notify).toHaveBeenCalledWith({ title: 'Forge deleted', type: 'success' });
    expect(api.getForges).toHaveBeenCalledTimes(2);
  });

  it('shows the empty state', async () => {
    api.getForges.mockResolvedValue([]);
    const wrapper = await mountAt('/admin/forges');

    expect(wrapper.text()).toContain('There are no forges yet.');
  });
});

describe('adminForgeView', () => {
  it('loads the forge, saves it with the upstream call and loads it again', async () => {
    const wrapper = await mountAt('/admin/forges/2');

    expect(api.getForge).toHaveBeenCalledWith(2);
    expect(wrapper.find<HTMLInputElement>('[data-field="url"]').element.value).toBe('https://git.acme.test');
    expect(wrapper.find('[data-note="primary"]').exists()).toBe(false);
    expect(wrapper.find('[data-action="back"]').attributes('href')).toBe('/admin/forges');

    await wrapper.find('[data-field="client"]').setValue('new-client');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(api.updateForge).toHaveBeenCalledWith(expect.objectContaining({ id: 2, client: 'new-client' }));
    expect(notify).toHaveBeenCalledWith({ title: 'Forge saved', type: 'success' });
    expect(api.getForge).toHaveBeenCalledTimes(2);
    expect(router.currentRoute.value.name).toBe('admin-settings-forge');
  });

  it('warns on the primary forge', async () => {
    const wrapper = await mountAt('/admin/forges/1');

    expect(wrapper.find('[data-note="primary"]').exists()).toBe(true);
  });
});

describe('adminForgeCreateView', () => {
  it('creates the forge with the upstream call and opens its page', async () => {
    const wrapper = await mountAt('/admin/forges/create');

    await wrapper.find('[data-field="url"]').setValue('git.acme.test');
    await wrapper.find('[data-field="client"]').setValue('client-id');
    await wrapper.find('[data-field="client_secret"]').setValue('client-secret');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(api.createForge).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'github',
        url: 'https://git.acme.test',
        client: 'client-id',
        oauth_client_secret: 'client-secret',
      }),
    );
    expect(notify).toHaveBeenCalledWith({ title: 'Forge created', type: 'success' });
    expect(router.currentRoute.value.fullPath).toBe('/admin/forges/9');
  });
});
