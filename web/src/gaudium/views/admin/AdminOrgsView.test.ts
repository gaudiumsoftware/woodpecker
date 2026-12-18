import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Org } from '~/lib/api/types';

import GTable from '../../ui/GTable.vue';
import { testI18n } from '../../ui/test-i18n';
import { RELOAD_ADMIN_COUNTS } from './admin-counts';
import AdminOrgsView from './AdminOrgsView.vue';

const api = { getOrgs: vi.fn(), deleteOrg: vi.fn() };
vi.mock('~/compositions/useApiClient', () => ({ default: () => api }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: view },
    { path: '/orgs/:orgId', name: 'org', component: view },
    { path: '/orgs/:orgId/settings', name: 'org-settings', component: view },
  ],
});

const org = (id: number, name: string, isUser = false): Org => ({
  id,
  name,
  is_user: isUser,
  require_org_agents: false,
});
const reloadCounts = vi.fn();

async function mountOrgs() {
  const wrapper = mount(AdminOrgsView, {
    global: { plugins: [router, testI18n], provide: { [RELOAD_ADMIN_COUNTS as symbol]: reloadCounts } },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountOrgs>>;
const rows = (wrapper: Wrapper) => wrapper.findAll('tbody tr').filter((r) => !r.find('.g-table__empty').exists());
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const confirmButton = (which: 'ok' | 'cancel') =>
  document.querySelector<HTMLButtonElement>(`[role="dialog"] [data-confirm="${which}"]`)!;

enableAutoUnmount(afterEach);

beforeEach(async () => {
  vi.clearAllMocks();
  api.getOrgs.mockResolvedValue([org(3, 'acme'), org(4, 'alice', true)]);
  api.deleteOrg.mockResolvedValue(undefined);
  await router.push('/');
});

describe('adminOrgsView', () => {
  it('lists each organization with links to it and its settings, marking personal accounts', async () => {
    const wrapper = await mountOrgs();
    const [acme, alice] = rows(wrapper);

    expect(wrapper.find('h1').text()).toBe('Organizations');
    expect(wrapper.text()).toContain('Organizations owning repositories on this server.');
    expect(wrapper.find('[data-action="add"]').exists()).toBe(false);
    expect(wrapper.findAll('th').map((th) => th.text())).toEqual(['Organization', '']);
    expect(api.getOrgs).toHaveBeenCalledWith({ page: 1 });

    expect(acme.text()).toContain('acme');
    expect(acme.find('[data-badge="personal"]').exists()).toBe(false);
    expect(alice.find('[data-badge="personal"]').text()).toBe('personal account');
    expect(acme.find('[data-action="view"]').attributes()).toMatchObject({
      href: '/orgs/3',
      'aria-label': 'View organization',
    });
    expect(acme.find('[data-action="settings"]').attributes()).toMatchObject({
      href: '/orgs/3/settings',
      'aria-label': 'Organization settings',
    });
    expect(acme.find('[data-action="delete"]').attributes('aria-label')).toBe('Delete organization');
  });

  it('says when there are no organizations', async () => {
    api.getOrgs.mockResolvedValue([]);
    const wrapper = await mountOrgs();

    expect(wrapper.find('.g-table__empty').text()).toBe('There are no organizations yet.');
  });

  it('loads the next page at the end of the list', async () => {
    api.getOrgs.mockImplementation(async ({ page }: { page: number }) =>
      Array.from({ length: page === 1 ? 50 : 1 }, (_, i) => org(page * 100 + i, `org-${page}-${i}`)),
    );
    const wrapper = await mountOrgs();

    (wrapper.findComponent(GTable).vm as unknown as { $emit: (event: 'loadMore') => void }).$emit('loadMore');
    await flushPromises();

    expect(api.getOrgs).toHaveBeenCalledWith({ page: 2 });
    expect(rows(wrapper)).toHaveLength(51);
  });

  it('deletes an organization after confirming, with the upstream warning and toast', async () => {
    const wrapper = await mountOrgs();

    await rows(wrapper)[0].find('[data-action="delete"]').trigger('click');
    expect(dialog()?.textContent).toContain('Delete acme?');
    expect(dialog()?.textContent).toContain('This will also delete all repositories owned by this organization.');
    confirmButton('ok').click();
    await flushPromises();

    expect(api.deleteOrg).toHaveBeenCalledWith(org(3, 'acme'));
    expect(notify).toHaveBeenCalledWith({ title: 'Organization deleted', type: 'success' });
    expect(api.getOrgs).toHaveBeenCalledTimes(2);
    expect(reloadCounts).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
  });

  it('does not delete when the confirmation is cancelled', async () => {
    const wrapper = await mountOrgs();

    await rows(wrapper)[0].find('[data-action="delete"]').trigger('click');
    confirmButton('cancel').click();
    await flushPromises();

    expect(api.deleteOrg).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });
});
