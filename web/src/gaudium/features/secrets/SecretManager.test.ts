import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { WebhookEvents } from '~/lib/api/types';
import type { Secret } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import type { Scope } from '../levels';
import SecretManager from './SecretManager.vue';

const api = {
  getSecretList: vi.fn(),
  createSecret: vi.fn(),
  updateSecret: vi.fn(),
  deleteSecret: vi.fn(),
  getOrgSecretList: vi.fn(),
  createOrgSecret: vi.fn(),
  updateOrgSecret: vi.fn(),
  deleteOrgSecret: vi.fn(),
  getGlobalSecretList: vi.fn(),
  createGlobalSecret: vi.fn(),
  updateGlobalSecret: vi.fn(),
  deleteGlobalSecret: vi.fn(),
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
    { path: '/orgs/:orgId/settings/secrets', name: 'org-settings-secrets', component: view },
    { path: '/admin/secrets', name: 'admin-settings-secrets', component: view },
  ],
});

function secret(name: string, repo_id: number, org_id: number, extra: Partial<Secret> = {}): Secret {
  return {
    id: `${repo_id}-${org_id}-${name}`,
    name,
    repo_id,
    org_id,
    value: '',
    events: ['push'],
    images: [],
    note: '',
    ...extra,
  } as Secret;
}

async function mountManager(props: { scope: Scope; repoId?: number; orgId?: number; warning?: string }) {
  const wrapper = mount(SecretManager, {
    props: { description: 'Secrets of this place', ...props },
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
  const field = inDialog<HTMLInputElement | HTMLTextAreaElement>(selector)!;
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
  auth.user = { admin: false };
  for (const fn of Object.values(api)) fn.mockResolvedValue(undefined);
  api.getSecretList.mockResolvedValue([]);
  api.getOrgSecretList.mockResolvedValue([]);
  api.getGlobalSecretList.mockResolvedValue([]);
});

// Each scope with the calls of its upstream view.
const SCOPES = [
  {
    scope: 'repo' as const,
    props: { scope: 'repo' as const, repoId: 7, orgId: 3 },
    list: () => api.getSecretList,
    listArgs: [7, { page: 1 }],
    own: secret('token', 7, 0),
    create: () => api.createSecret,
    update: () => api.updateSecret,
    remove: () => api.deleteSecret,
    target: [7],
  },
  {
    scope: 'org' as const,
    props: { scope: 'org' as const, orgId: 3 },
    list: () => api.getOrgSecretList,
    listArgs: [3, { page: 1 }],
    own: secret('token', 0, 3),
    create: () => api.createOrgSecret,
    update: () => api.updateOrgSecret,
    remove: () => api.deleteOrgSecret,
    target: [3],
  },
  {
    scope: 'user' as const,
    props: { scope: 'user' as const, orgId: 11 },
    list: () => api.getOrgSecretList,
    listArgs: [11, { page: 1 }],
    own: secret('token', 0, 11),
    create: () => api.createOrgSecret,
    update: () => api.updateOrgSecret,
    remove: () => api.deleteOrgSecret,
    target: [11],
  },
  {
    scope: 'global' as const,
    props: { scope: 'global' as const },
    list: () => api.getGlobalSecretList,
    listArgs: [{ page: 1 }],
    own: secret('token', 0, 0),
    create: () => api.createGlobalSecret,
    update: () => api.updateGlobalSecret,
    remove: () => api.deleteGlobalSecret,
    target: [],
  },
];

describe.each(SCOPES)('secretManager on the $scope scope', (s) => {
  it('lists the secrets of its scope', async () => {
    s.list().mockResolvedValue([s.own]);
    const wrapper = await mountManager(s.props);

    expect(s.list()).toHaveBeenCalledWith(...s.listArgs);
    expect(rows(wrapper)).toHaveLength(1);
    expect(rows(wrapper)[0].text()).toContain('token');
    expect(rows(wrapper)[0].find('[data-action="edit"]').exists()).toBe(true);
  });

  it('creates a secret with the default event and a success toast', async () => {
    const wrapper = await mountManager(s.props);

    await wrapper.find('[data-action="add"]').trigger('click');
    await flushPromises();
    await type('[data-field="name"]', 'ghcr_token');
    await type('[data-field="value"]', 's3cret');
    await submitForm();

    expect(s.create()).toHaveBeenCalledWith(...s.target, {
      name: 'ghcr_token',
      value: 's3cret',
      images: [],
      events: ['push'],
    });
    expect(notify).toHaveBeenCalledWith({ title: 'Secret created', type: 'success' });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(wrapper.emitted('changed')).toHaveLength(1);
  });

  it('saves an edited secret with a success toast', async () => {
    s.list().mockResolvedValue([s.own]);
    const wrapper = await mountManager(s.props);

    await rows(wrapper)[0].find('[data-action="edit"]').trigger('click');
    await flushPromises();
    await type('[data-field="note"]', 'for the registry');
    await submitForm();

    expect(s.update()).toHaveBeenCalledWith(...s.target, { ...s.own, note: 'for the registry' });
    expect(notify).toHaveBeenCalledWith({ title: 'Secret saved', type: 'success' });
  });

  it('deletes a secret only after the confirmation', async () => {
    s.list().mockResolvedValue([s.own]);
    const wrapper = await mountManager(s.props);

    await rows(wrapper)[0].find('[data-action="delete"]').trigger('click');
    await flushPromises();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'Do you really want to delete this secret?',
    );
    expect(s.remove()).not.toHaveBeenCalled();

    document.querySelector<HTMLButtonElement>('[data-confirm="ok"]')!.click();
    await flushPromises();

    expect(s.remove()).toHaveBeenCalledWith(...s.target, 'token');
    expect(notify).toHaveBeenCalledWith({ title: 'Secret deleted', type: 'success' });
  });
});

describe('secretManager', () => {
  it('shows the organization and global secrets on the repository scope, read-only and hidden by a repository one', async () => {
    api.getSecretList.mockResolvedValue([secret('token', 7, 0)]);
    api.getOrgSecretList.mockResolvedValue([secret('token', 0, 3), secret('npm', 0, 3)]);
    api.getGlobalSecretList.mockResolvedValue([secret('aws', 0, 0)]);
    const wrapper = await mountManager({ scope: 'repo', repoId: 7, orgId: 3 });

    expect(api.getOrgSecretList).toHaveBeenCalledWith(3, { page: 1 });
    expect(api.getGlobalSecretList).toHaveBeenCalledWith({ page: 1 });
    const list = rows(wrapper);
    expect(list.map((r) => r.find('.g-mgr__mono').text())).toEqual(['token', 'npm', 'aws']);
    expect(list[0].find('[data-badge="inherited"]').exists()).toBe(false);
    expect(list[1].find('[data-badge="inherited"]').text()).toBe('organization secret');
    expect(list[2].find('[data-badge="inherited"]').text()).toBe('global secret');
    expect(list[1].find('[data-action="edit"]').exists()).toBe(false);
    expect(list[1].find('[data-action="delete"]').exists()).toBe(false);
    expect(list[1].find('a[data-action="source"]').attributes('href')).toBe('/orgs/3/settings/secrets');
    // Global secrets are edited in the admin area, so only server admins get the link.
    expect(list[2].find('[data-action="source"]').exists()).toBe(false);
  });

  it('links the global secrets to the admin area for server admins', async () => {
    auth.user = { admin: true };
    api.getGlobalSecretList.mockResolvedValue([secret('aws', 0, 0)]);
    const wrapper = await mountManager({ scope: 'repo', repoId: 7, orgId: 3 });

    expect(rows(wrapper)[0].find('a[data-action="source"]').attributes('href')).toBe('/admin/secrets');
  });

  it('shows the events, the plugin images and the note of each secret', async () => {
    api.getOrgSecretList.mockResolvedValue([
      secret('docker', 0, 3, {
        events: [WebhookEvents.Push, WebhookEvents.Tag],
        images: ['plugins/docker'],
        note: 'push images',
      }),
      secret('npm', 0, 3),
    ]);
    const wrapper = await mountManager({ scope: 'org', orgId: 3 });
    const [docker, npm] = rows(wrapper);

    expect(docker.findAll('.g-mgr__chip').map((c) => c.text())).toEqual(['push', 'tag']);
    expect(docker.find('.g-mgr__images').text()).toBe('plugins/docker');
    expect(docker.find('.g-mgr__sub').text()).toBe('push images');
    expect(docker.find('.g-mgr__mono').attributes('title')).toBe('push images');
    expect(npm.text()).toContain('All plugins and steps');
  });

  it('warns about own secrets that reach pull requests', async () => {
    api.getOrgSecretList.mockResolvedValue([
      secret('deploy_key', 0, 3, { events: [WebhookEvents.Push, WebhookEvents.PullRequest] }),
      secret('npm', 0, 3),
    ]);
    const wrapper = await mountManager({ scope: 'org', orgId: 3 });

    expect(wrapper.find('[data-note="pull-requests"]').text()).toContain('deploy_key');
    expect(wrapper.find('[data-note="pull-requests"]').text()).not.toContain('npm');
    expect(wrapper.find('.g-mgr__chip--warn').text()).toBe('pull_request');
  });

  it('shows the warning of the host', async () => {
    const wrapper = await mountManager({ scope: 'global', warning: 'These secrets are available to all users.' });

    expect(wrapper.find('.g-note').text()).toBe('These secrets are available to all users.');
  });

  it('offers to add the first secret when there is none', async () => {
    const wrapper = await mountManager({ scope: 'org', orgId: 3 });

    expect(wrapper.find('.g-empty').text()).toContain('There are no secrets yet.');
    await wrapper.find('[data-action="add-first"]').trigger('click');
    await flushPromises();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Add secret');
  });

  it('has the fields of the upstream form, the name locked and the value optional when editing', async () => {
    api.getOrgSecretList.mockResolvedValue([secret('token', 0, 3)]);
    const wrapper = await mountManager({ scope: 'org', orgId: 3 });

    await wrapper.find('[data-action="add"]').trigger('click');
    await flushPromises();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Available only for the following plugins');
    expect(dialog.textContent).toContain('Available at the following events');
    expect(dialog.textContent).toContain('Exposing secrets to pull requests');
    expect(inDialog('[data-field="name"]')?.hasAttribute('required')).toBe(true);
    expect(inDialog('[data-field="value"]')?.hasAttribute('required')).toBe(true);
    expect(inDialog<HTMLTextAreaElement>('[data-field="value"]')?.rows).toBe(5);
    expect(inDialog<HTMLTextAreaElement>('[data-field="note"]')?.rows).toBe(3);
    const checked = [...dialog.querySelectorAll<HTMLInputElement>('[data-option] input')].map((i) => i.checked);
    expect(checked).toEqual([true, false, false, false, false, false, false]);
    expect(dialog.querySelector('[data-action="submit"]')?.textContent).toContain('Add secret');

    document.querySelector<HTMLButtonElement>('[data-action="cancel"]')!.click();
    await flushPromises();
    await rows(wrapper)[0].find('[data-action="edit"]').trigger('click');
    await flushPromises();
    expect(inDialog('[data-field="name"]')?.hasAttribute('disabled')).toBe(true);
    expect(inDialog('[data-field="value"]')?.hasAttribute('required')).toBe(false);
    expect(document.querySelector('[data-action="submit"]')?.textContent).toContain('Save secret');
  });

  it('saves the events picked and a plugin image typed but not added', async () => {
    const wrapper = await mountManager({ scope: 'org', orgId: 3 });

    await wrapper.find('[data-action="add"]').trigger('click');
    await flushPromises();
    await type('[data-field="name"]', 'docker');
    await type('[data-field="value"]', 'x');
    inDialog<HTMLInputElement>('[data-option="tag"] input')!.click();
    await type('.g-list input:not([readonly])', 'plugins/docker');
    await submitForm();

    expect(api.createOrgSecret).toHaveBeenCalledWith(3, {
      name: 'docker',
      value: 'x',
      images: ['plugins/docker'],
      events: ['push', 'tag'],
    });
  });

  it('keeps the form open when the server refuses the secret', async () => {
    api.createOrgSecret.mockRejectedValue(new Error('Bad Request: name is invalid'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const wrapper = await mountManager({ scope: 'org', orgId: 3 });

    await wrapper.find('[data-action="add"]').trigger('click');
    await flushPromises();
    await type('[data-field="name"]', 'bad name');
    await submitForm();

    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(notify).not.toHaveBeenCalled();
  });
});
