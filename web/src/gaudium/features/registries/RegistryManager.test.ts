import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Registry } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import type { Scope } from '../levels';
import RegistryManager from './RegistryManager.vue';

const api = {
  getRegistryList: vi.fn(),
  createRegistry: vi.fn(),
  updateRegistry: vi.fn(),
  deleteRegistry: vi.fn(),
  getOrgRegistryList: vi.fn(),
  createOrgRegistry: vi.fn(),
  updateOrgRegistry: vi.fn(),
  deleteOrgRegistry: vi.fn(),
  getGlobalRegistryList: vi.fn(),
  createGlobalRegistry: vi.fn(),
  updateGlobalRegistry: vi.fn(),
  deleteGlobalRegistry: vi.fn(),
};
vi.mock('~/compositions/useApiClient', () => ({ default: () => api }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const auth = vi.hoisted(() => ({ user: { admin: false } }));
vi.mock('~/compositions/useAuthentication', () => ({ default: () => auth }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: view },
    { path: '/orgs/:orgId/settings/registries', name: 'org-settings-registries', component: view },
    { path: '/admin/registries', name: 'admin-settings-registries', component: view },
  ],
});

function registry(address: string, repo_id: number, org_id: number, extra: Partial<Registry> = {}): Registry {
  return {
    id: `${repo_id}-${org_id}-${address}`,
    address,
    repo_id,
    org_id,
    username: 'alice',
    password: '',
    readonly: false,
    ...extra,
  };
}

async function mountManager(props: { scope: Scope; repoId?: number; orgId?: number; title?: string }) {
  const wrapper = mount(RegistryManager, {
    props: { description: 'Registries of this place', ...props },
    global: { plugins: [router, testI18n] },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountManager>>;
const rows = (wrapper: Wrapper) => wrapper.findAll('tbody tr').filter((r) => !r.find('.g-table__empty').exists());
const inDialog = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector('[role="dialog"]')?.querySelector<T>(selector) ?? null;

async function type(selector: string, value: string) {
  const field = inDialog<HTMLInputElement>(selector)!;
  field.value = value;
  field.dispatchEvent(new Event('input'));
  await flushPromises();
}

async function submitForm() {
  inDialog<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  await flushPromises();
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  for (const fn of Object.values(api)) fn.mockResolvedValue(undefined);
  api.getRegistryList.mockResolvedValue([]);
  api.getOrgRegistryList.mockResolvedValue([]);
  api.getGlobalRegistryList.mockResolvedValue([]);
  auth.user = { admin: false };
});

const SCOPES = [
  {
    scope: 'repo' as const,
    props: { scope: 'repo' as const, repoId: 7, orgId: 3 },
    list: () => api.getRegistryList,
    listArgs: [7, { page: 1 }],
    own: registry('ghcr.io/acme', 7, 0),
    create: () => api.createRegistry,
    update: () => api.updateRegistry,
    remove: () => api.deleteRegistry,
    target: [7],
    // The repository screen encodes the address; the others pass it as is.
    deleted: 'ghcr.io%2Facme',
  },
  {
    scope: 'org' as const,
    props: { scope: 'org' as const, orgId: 3 },
    list: () => api.getOrgRegistryList,
    listArgs: [3, { page: 1 }],
    own: registry('ghcr.io/acme', 0, 3),
    create: () => api.createOrgRegistry,
    update: () => api.updateOrgRegistry,
    remove: () => api.deleteOrgRegistry,
    target: [3],
    deleted: 'ghcr.io/acme',
  },
  {
    scope: 'user' as const,
    props: { scope: 'user' as const, orgId: 11 },
    list: () => api.getOrgRegistryList,
    listArgs: [11, { page: 1 }],
    own: registry('ghcr.io/acme', 0, 11),
    create: () => api.createOrgRegistry,
    update: () => api.updateOrgRegistry,
    remove: () => api.deleteOrgRegistry,
    target: [11],
    deleted: 'ghcr.io/acme',
  },
  {
    scope: 'global' as const,
    props: { scope: 'global' as const },
    list: () => api.getGlobalRegistryList,
    listArgs: [{ page: 1 }],
    own: registry('ghcr.io/acme', 0, 0),
    create: () => api.createGlobalRegistry,
    update: () => api.updateGlobalRegistry,
    remove: () => api.deleteGlobalRegistry,
    target: [],
    deleted: 'ghcr.io/acme',
  },
];

describe.each(SCOPES)('registryManager on the $scope scope', (s) => {
  it('lists the registries of its scope', async () => {
    s.list().mockResolvedValue([s.own]);
    const wrapper = await mountManager(s.props);

    expect(s.list()).toHaveBeenCalledWith(...s.listArgs);
    expect(rows(wrapper)).toHaveLength(1);
    expect(rows(wrapper)[0].text()).toContain('ghcr.io/acme');
    expect(rows(wrapper)[0].text()).toContain('alice');
  });

  it('creates a registry with a success toast', async () => {
    const wrapper = await mountManager(s.props);

    await wrapper.find('[data-action="add"]').trigger('click');
    await flushPromises();
    await type('[data-field="address"]', 'docker.io');
    await type('[data-field="username"]', 'alice');
    await type('[data-field="password"]', 'p4ss');
    await submitForm();

    expect(s.create()).toHaveBeenCalledWith(...s.target, { address: 'docker.io', username: 'alice', password: 'p4ss' });
    expect(notify).toHaveBeenCalledWith({ title: 'Registry credentials created', type: 'success' });
    expect(wrapper.emitted('changed')).toHaveLength(1);
  });

  it('saves an edited registry with a success toast', async () => {
    s.list().mockResolvedValue([s.own]);
    const wrapper = await mountManager(s.props);

    await rows(wrapper)[0].find('[data-action="edit"]').trigger('click');
    await flushPromises();
    await type('[data-field="username"]', 'bob');
    await submitForm();

    expect(s.update()).toHaveBeenCalledWith(...s.target, { ...s.own, username: 'bob' });
    expect(notify).toHaveBeenCalledWith({ title: 'Registry credentials saved', type: 'success' });
  });

  it('deletes a registry by address only after the confirmation', async () => {
    s.list().mockResolvedValue([s.own]);
    const wrapper = await mountManager(s.props);

    await rows(wrapper)[0].find('[data-action="delete"]').trigger('click');
    await flushPromises();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'Do you really want to delete this registry?',
    );
    expect(s.remove()).not.toHaveBeenCalled();

    document.querySelector<HTMLButtonElement>('[data-confirm="ok"]')!.click();
    await flushPromises();

    expect(s.remove()).toHaveBeenCalledWith(...s.target, s.deleted);
    expect(notify).toHaveBeenCalledWith({ title: 'Registry credentials deleted', type: 'success' });
  });
});

describe('registryManager', () => {
  it('merges repository, organization and global registries by address on the repository scope', async () => {
    api.getRegistryList.mockResolvedValue([registry('docker.io', 7, 0)]);
    api.getOrgRegistryList.mockResolvedValue([registry('docker.io', 0, 3), registry('quay.io', 0, 3)]);
    api.getGlobalRegistryList.mockResolvedValue([registry('ghcr.io', 0, 0)]);
    const wrapper = await mountManager({ scope: 'repo', repoId: 7, orgId: 3 });

    expect(api.getOrgRegistryList).toHaveBeenCalledWith(3, { page: 1 });
    expect(api.getGlobalRegistryList).toHaveBeenCalledWith({ page: 1 });
    const list = rows(wrapper);
    expect(list.map((r) => r.find('.g-mgr__mono').text())).toEqual(['docker.io', 'quay.io', 'ghcr.io']);
    expect(list[0].find('[data-badge="inherited"]').exists()).toBe(false);
    expect(list[1].find('[data-badge="inherited"]').text()).toBe('organization registry');
    expect(list[2].find('[data-badge="inherited"]').text()).toBe('global registry');
    expect(list[1].find('button').exists()).toBe(false);
    expect(list[2].find('button').exists()).toBe(false);
    expect(list[1].find('a[data-action="source"]').attributes('href')).toBe('/orgs/3/settings/registries');
    // Global registries are edited in the admin area, so only server admins get the link.
    expect(list[2].find('[data-action="source"]').exists()).toBe(false);
  });

  it('links the global registries to the admin area for server admins', async () => {
    auth.user = { admin: true };
    api.getGlobalRegistryList.mockResolvedValue([registry('ghcr.io', 0, 0)]);
    const wrapper = await mountManager({ scope: 'repo', repoId: 7, orgId: 3 });

    expect(rows(wrapper)[0].find('a[data-action="source"]').attributes('href')).toBe('/admin/registries');
  });

  it('shows the global registries read-only on the organization scope', async () => {
    api.getOrgRegistryList.mockResolvedValue([registry('quay.io', 0, 3)]);
    api.getGlobalRegistryList.mockResolvedValue([registry('docker.io', 0, 0), registry('quay.io', 0, 0)]);
    const wrapper = await mountManager({ scope: 'org', orgId: 3 });

    const list = rows(wrapper);
    expect(list.map((r) => r.find('.g-mgr__mono').text())).toEqual(['quay.io', 'docker.io']);
    expect(list[0].find('[data-action="edit"]').exists()).toBe(true);
    expect(list[1].find('[data-badge="inherited"]').text()).toBe('global registry');
    expect(list[1].find('button').exists()).toBe(false);
  });

  it('only shows a registry of the server configuration, without delete', async () => {
    api.getOrgRegistryList.mockResolvedValue([registry('docker.io', 0, 3, { readonly: true })]);
    const wrapper = await mountManager({ scope: 'user', orgId: 3 });
    const [row] = rows(wrapper);

    expect(row.find('[data-badge="readonly"]').text()).toBe('from the server');
    expect(row.find('[data-action="delete"]').exists()).toBe(false);
    expect(row.find('[data-action="view"]').attributes('aria-label')).toBe('View registry');

    await row.find('[data-action="view"]').trigger('click');
    await flushPromises();
    expect(inDialog('[data-field="address"]')?.hasAttribute('disabled')).toBe(true);
    expect(inDialog('[data-field="username"]')?.hasAttribute('disabled')).toBe(true);
    expect(inDialog('[data-field="password"]')).toBeNull();
    expect(inDialog('[data-action="submit"]')).toBeNull();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('server configuration');
  });

  it('has the fields of the upstream form, the address locked and the password optional when editing', async () => {
    api.getOrgRegistryList.mockResolvedValue([registry('docker.io', 0, 3)]);
    const wrapper = await mountManager({ scope: 'org', orgId: 3 });

    await wrapper.find('[data-action="add"]').trigger('click');
    await flushPromises();
    expect(inDialog<HTMLInputElement>('[data-field="address"]')?.placeholder).toBe('Registry Address (e.g. docker.io)');
    expect(inDialog('[data-field="address"]')?.hasAttribute('required')).toBe(true);
    expect(inDialog('[data-field="username"]')?.hasAttribute('required')).toBe(true);
    expect(inDialog('[data-field="password"]')?.hasAttribute('required')).toBe(true);
    expect(inDialog('[data-action="submit"]')?.textContent).toContain('Add registry');

    document.querySelector<HTMLButtonElement>('[data-action="cancel"]')!.click();
    await flushPromises();
    await rows(wrapper)[0].find('[data-action="edit"]').trigger('click');
    await flushPromises();
    expect(inDialog('[data-field="address"]')?.hasAttribute('disabled')).toBe(true);
    expect(inDialog('[data-field="password"]')?.hasAttribute('required')).toBe(false);
    expect(document.querySelector('[data-action="submit"]')?.textContent).toContain('Save registry');
  });

  it('uses the title of the host', async () => {
    const wrapper = await mountManager({ scope: 'repo', repoId: 7, orgId: 3, title: 'Registry credentials' });

    expect(wrapper.find('h1').text()).toBe('Registry credentials');
  });

  it('offers to add the first registry when there is none', async () => {
    const wrapper = await mountManager({ scope: 'global' });

    expect(wrapper.find('.g-empty').text()).toContain('There are no registry credentials yet.');
    await wrapper.find('[data-action="add-first"]').trigger('click');
    await flushPromises();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Add registry');
  });
});
