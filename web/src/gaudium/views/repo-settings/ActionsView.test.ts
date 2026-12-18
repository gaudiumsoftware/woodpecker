import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import ActionsView from './ActionsView.vue';

const api = { repairRepo: vi.fn(), activateRepo: vi.fn(), deleteRepo: vi.fn() };
vi.mock('~/compositions/useApiClient', () => ({ default: () => api }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const loadRepo = vi.fn();
vi.mock('~/store/repos', () => ({ useRepoStore: () => ({ loadRepo }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: view },
    { path: '/repos', name: 'repos', component: view },
    { path: '/repos/:repoId/settings/actions', name: 'repo-settings-actions', component: view },
  ],
});

const REPO = { id: 7, full_name: 'acme/app', active: true, forge_remote_id: '4242' } as Repo;

async function mountActions(repo: Repo = REPO) {
  const wrapper = mount(ActionsView, {
    global: { plugins: [router, testI18n], provide: { repo: ref(repo) } },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

const dialog = () => document.querySelector('[role="dialog"]');
const confirmButton = () => document.querySelector<HTMLButtonElement>('[data-confirm="ok"]')!;

enableAutoUnmount(afterEach);

beforeEach(async () => {
  vi.clearAllMocks();
  for (const fn of Object.values(api)) fn.mockResolvedValue(undefined);
  loadRepo.mockResolvedValue(undefined);
  await router.push('/repos/7/settings/actions');
});

describe('actionsView', () => {
  it('repairs the repository with the upstream toast', async () => {
    const wrapper = await mountActions();

    await wrapper.find('[data-action="repair"]').trigger('click');
    await flushPromises();

    expect(api.repairRepo).toHaveBeenCalledWith(7);
    expect(notify).toHaveBeenCalledWith({ title: 'Repository repaired', type: 'success' });
  });

  it('disables an active repository after the confirmation and goes to the repository list', async () => {
    const wrapper = await mountActions();

    expect(wrapper.find('[data-action="enable"]').exists()).toBe(false);
    await wrapper.find('[data-action="disable"]').trigger('click');
    await flushPromises();
    expect(dialog()?.textContent).toContain('Disable acme/app?');
    expect(api.deleteRepo).not.toHaveBeenCalled();

    confirmButton().click();
    await flushPromises();

    expect(api.deleteRepo).toHaveBeenCalledWith(7, false);
    expect(notify).toHaveBeenCalledWith({ title: 'Repository disabled', type: 'success' });
    expect(router.currentRoute.value.name).toBe('repos');
  });

  it('enables an inactive repository by its forge id and reloads it', async () => {
    const wrapper = await mountActions({ ...REPO, active: false });

    expect(wrapper.find('[data-action="disable"]').exists()).toBe(false);
    await wrapper.find('[data-action="enable"]').trigger('click');
    await flushPromises();

    expect(api.activateRepo).toHaveBeenCalledWith('4242');
    expect(notify).toHaveBeenCalledWith({ title: 'Repository enabled', type: 'success' });
    expect(loadRepo).toHaveBeenCalledWith(7);
    expect(router.currentRoute.value.name).toBe('repo-settings-actions');
  });

  it('deletes the repository only after the upstream warning and the typed name, then goes to the list', async () => {
    const wrapper = await mountActions();

    await wrapper.find('[data-action="delete"]').trigger('click');
    await flushPromises();
    expect(dialog()?.textContent).toContain('All data will be lost after this action!');
    expect(dialog()?.textContent).toContain('Do you really want to proceed?');
    expect(confirmButton().disabled).toBe(true);

    const name = document.querySelector<HTMLInputElement>('[data-field="confirm-name"]')!;
    name.value = 'acme/ap';
    name.dispatchEvent(new Event('input'));
    await flushPromises();
    expect(confirmButton().disabled).toBe(true);

    name.value = 'acme/app';
    name.dispatchEvent(new Event('input'));
    await flushPromises();
    confirmButton().click();
    await flushPromises();

    expect(api.deleteRepo).toHaveBeenCalledWith(7);
    expect(notify).toHaveBeenCalledWith({ title: 'Repository deleted', type: 'success' });
    expect(router.currentRoute.value.name).toBe('repos');
  });

  it('does nothing when a confirmation is cancelled', async () => {
    const wrapper = await mountActions();

    await wrapper.find('[data-action="delete"]').trigger('click');
    await flushPromises();
    document.querySelector<HTMLButtonElement>('[data-confirm="cancel"]')!.click();
    await flushPromises();

    expect(dialog()).toBeNull();
    expect(api.deleteRepo).not.toHaveBeenCalled();
  });

  it('stays on the page without a success toast when the server refuses', async () => {
    api.deleteRepo.mockRejectedValue(new Error('Forbidden'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const wrapper = await mountActions();

    await wrapper.find('[data-action="disable"]').trigger('click');
    await flushPromises();
    confirmButton().click();
    await flushPromises();

    expect(notify).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe('repo-settings-actions');
  });
});
