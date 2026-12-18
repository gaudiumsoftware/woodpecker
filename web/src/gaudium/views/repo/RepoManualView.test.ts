import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Pipeline, Repo, RepoPermissions, WorkflowInfo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import RepoManualView from './RepoManualView.vue';

const getRepoBranches = vi.fn<(repoId: number, opts: { page: number }) => Promise<string[]>>();
const getRepoWorkflows = vi.fn<(repoId: number, branch: string) => Promise<WorkflowInfo[]>>();
const createPipeline = vi.fn<(repoId: number, options: Record<string, unknown>) => Promise<Pipeline | string>>();
vi.mock('~/compositions/useApiClient', () => ({
  default: () => ({ getRepoBranches, getRepoWorkflows, createPipeline }),
}));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'home', component: view },
    { path: '/repos/:repoId', name: 'repo', component: view },
    { path: '/repos/:repoId/manual', name: 'repo-manual', component: view },
    { path: '/repos/:repoId/pipeline/:pipelineId/:stepId?', name: 'repo-pipeline', component: view },
  ],
});

const REPO = { id: 7, full_name: 'acme/app', default_branch: 'main' } as Repo;
const PUSH: RepoPermissions = { pull: true, push: true, admin: false, synced: 0 };

async function mountManual(permissions: RepoPermissions = PUSH) {
  const wrapper = mount(RepoManualView, {
    global: { plugins: [router, testI18n], provide: { repo: ref(REPO), 'repo-permissions': ref(permissions) } },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountManual>>;
const options = (wrapper: Wrapper, field: string) =>
  wrapper.findAll(`select[data-field="${field}"] option`).map((o) => o.text());
const select = (wrapper: Wrapper, field: string) => wrapper.find<HTMLSelectElement>(`select[data-field="${field}"]`);

enableAutoUnmount(afterEach);

beforeEach(async () => {
  vi.clearAllMocks();
  getRepoBranches.mockImplementation(async (_id, { page }) =>
    page === 1 ? ['main', ...Array.from({ length: 49 }, (_, i) => `branch-${i}`)] : ['feature/x'],
  );
  getRepoWorkflows.mockResolvedValue([{ name: 'build' }, { name: 'test' }] as WorkflowInfo[]);
  await router.push('/repos/7/manual');
});

describe('repoManualView', () => {
  it('offers every branch of every page, the default branch selected', async () => {
    const wrapper = await mountManual();

    expect(getRepoBranches).toHaveBeenCalledWith(7, { page: 1 });
    expect(getRepoBranches).toHaveBeenCalledWith(7, { page: 2 });
    expect(options(wrapper, 'branch')).toHaveLength(51);
    expect(options(wrapper, 'branch')).toContain('feature/x');
    expect(select(wrapper, 'branch').element.value).toBe('main');
  });

  it('offers all workflows or one of the selected branch, reloaded when the branch changes', async () => {
    const wrapper = await mountManual();

    expect(getRepoWorkflows).toHaveBeenCalledWith(7, 'main');
    expect(options(wrapper, 'workflow')).toEqual(['All workflows', 'build', 'test']);

    await select(wrapper, 'workflow').setValue('test');
    getRepoWorkflows.mockResolvedValue([{ name: 'deploy' }] as WorkflowInfo[]);
    await select(wrapper, 'branch').setValue('feature/x');
    await flushPromises();

    expect(getRepoWorkflows).toHaveBeenLastCalledWith(7, 'feature/x');
    expect(options(wrapper, 'workflow')).toEqual(['All workflows', 'deploy']);
    expect(select(wrapper, 'workflow').element.value).toBe('');
  });

  it('warns when the workflows cannot be loaded or none runs on the manual event', async () => {
    getRepoWorkflows.mockRejectedValueOnce(new Error('bad config'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const wrapper = await mountManual();

    expect(wrapper.find('.g-manual__warning').text()).toContain('Could not load the workflows of this branch');

    getRepoWorkflows.mockResolvedValue([]);
    await select(wrapper, 'branch').setValue('feature/x');
    await flushPromises();
    expect(wrapper.find('.g-manual__warning').text()).toContain('No matching workflows found');
  });

  it('sends the message, branch, workflow and variables, and opens the new pipeline', async () => {
    createPipeline.mockResolvedValue({ number: 112 } as Pipeline);
    const wrapper = await mountManual();

    await wrapper.find('input[placeholder="Message"]').setValue('after the deploy');
    await select(wrapper, 'workflow').setValue('test');
    const [key, value] = wrapper.findAll('.g-kv__row input');
    await key.setValue('SUITE');
    await value.setValue('e2e');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(createPipeline).toHaveBeenCalledWith(7, {
      message: 'after the deploy',
      branch: 'main',
      workflow: 'test',
      variables: { SUITE: 'e2e' },
    });
    expect(router.currentRoute.value.name).toBe('repo-pipeline');
    expect(router.currentRoute.value.params.pipelineId).toBe('112');
  });

  it('goes back to the list with a warning when no workflow runs on the manual event', async () => {
    createPipeline.mockResolvedValue('');
    const wrapper = await mountManual();

    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('repo');
    expect(notify).toHaveBeenCalledWith({
      type: 'warn',
      title: 'No matching workflows found. Make sure at least one workflow runs on the manual event.',
    });
  });

  it('keeps the form when the server refuses, the error shown by the global handler', async () => {
    createPipeline.mockRejectedValue(new Error('config error'));
    const wrapper = await mountManual();

    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('repo-manual');
    expect(wrapper.find('form').exists()).toBe(true);
  });

  it('cannot be sent with an invalid variable', async () => {
    const wrapper = await mountManual();
    const submit = () => wrapper.find<HTMLButtonElement>('[data-field="submit"]');
    expect(submit().element.disabled).toBe(false);

    const [key, value] = wrapper.findAll('.g-kv__row input');
    await value.setValue('orphan');
    await key.setValue('A');
    const [, , key2] = wrapper.findAll('.g-kv__row input');
    await key2.setValue('A');

    expect(submit().element.disabled).toBe(true);
  });

  it('sends a user without push permission home with the upstream error', async () => {
    await mountManual({ ...PUSH, push: false });

    expect(notify).toHaveBeenCalledWith({
      type: 'error',
      title: 'You are not allowed to access the settings of this repository',
    });
    expect(router.currentRoute.value.name).toBe('home');
    expect(getRepoBranches).not.toHaveBeenCalled();
    expect(getRepoWorkflows).not.toHaveBeenCalled();
  });

  it('titles the tab with the action and the repository', async () => {
    await mountManual();

    expect(document.title).toBe('Run pipeline · acme/app · Woodpecker');
  });
});
