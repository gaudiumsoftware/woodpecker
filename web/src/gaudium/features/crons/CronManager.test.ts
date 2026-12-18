import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { ApiRequestError } from '~/lib/api/client';
import type { Cron, Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import CronManager from './CronManager.vue';

const api = {
  getCronList: vi.fn(),
  createCron: vi.fn(),
  updateCron: vi.fn(),
  deleteCron: vi.fn(),
  runCron: vi.fn(),
};
vi.mock('~/compositions/useApiClient', () => ({ default: () => api }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: view },
    { path: '/repos/:repoId/pipeline/:pipelineId/:stepId?', name: 'repo-pipeline', component: view },
  ],
});

const REPO = { id: 7, full_name: 'acme/app', default_branch: 'main' } as Repo;

function cron(id: number, name: string, extra: Partial<Cron> = {}): Cron {
  return {
    id,
    name,
    branch: '',
    schedule: '0 3 * * *',
    timezone: 'UTC',
    enabled: true,
    next_exec: 0,
    variables: {},
    ...extra,
  };
}

async function mountManager() {
  const wrapper = mount(CronManager, {
    props: { repo: REPO },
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

beforeEach(async () => {
  vi.clearAllMocks();
  api.getCronList.mockResolvedValue([]);
  for (const fn of [api.createCron, api.updateCron, api.deleteCron]) fn.mockResolvedValue(undefined);
  await router.push('/');
});

describe('cronManager', () => {
  it('lists the crons with schedule, branch and next execution', async () => {
    const next = Date.UTC(2026, 11, 19, 3) / 1000;
    api.getCronList.mockResolvedValue([
      cron(1, 'nightly', { next_exec: next, branch: 'release', timezone: 'America/Sao_Paulo' }),
      cron(2, 'weekly'),
      cron(3, 'paused', { enabled: false }),
    ]);
    const wrapper = await mountManager();

    expect(api.getCronList).toHaveBeenCalledWith(7, { page: 1 });
    const [nightly, weekly, paused] = rows(wrapper);
    expect(nightly.text()).toContain('0 3 * * *');
    expect(nightly.text()).toContain('America/Sao_Paulo');
    expect(nightly.text()).toContain('release');
    expect(nightly.find('[data-field="next"]').text()).toMatch(/^Next execution: /);
    expect(nightly.find('[data-field="next"]').attributes('title')).toBe("In your browser's timezone.");
    expect(weekly.text()).toContain('default (main)');
    expect(weekly.find('[data-field="next"]').text()).toBe('Not executed yet');
    expect(paused.find('[data-field="next"]').text()).toBe('Disabled');
    expect(paused.find('[data-badge="disabled"]').exists()).toBe(true);
  });

  it('runs a cron now and opens the new pipeline', async () => {
    api.getCronList.mockResolvedValue([cron(4, 'nightly')]);
    api.runCron.mockResolvedValue({ number: 112 });
    const wrapper = await mountManager();

    await rows(wrapper)[0].find('[data-action="run"]').trigger('click');
    await flushPromises();

    expect(api.runCron).toHaveBeenCalledWith(7, 4);
    expect(router.currentRoute.value.name).toBe('repo-pipeline');
    expect(router.currentRoute.value.params).toMatchObject({ repoId: '7', pipelineId: '112' });
  });

  it('creates a cron in UTC, enabled, with the fields typed and a success toast', async () => {
    const wrapper = await mountManager();

    await wrapper.find('[data-action="add"]').trigger('click');
    await flushPromises();
    expect(inDialog<HTMLSelectElement>('[data-field="timezone"]')?.value).toBe('UTC');
    expect(inDialog<HTMLInputElement>('[data-field="enabled"] input')?.checked).toBe(true);
    await type('[data-field="name"]', 'nightly');
    await type('[data-field="branch"]', 'main');
    await type('[data-field="schedule"]', '@daily');
    const [key, value] = [...document.querySelectorAll<HTMLInputElement>('.g-kv__row input')];
    key.value = 'SUITE';
    key.dispatchEvent(new Event('input'));
    value.value = 'e2e';
    value.dispatchEvent(new Event('input'));
    await submitForm();

    expect(api.createCron).toHaveBeenCalledWith(7, {
      name: 'nightly',
      branch: 'main',
      schedule: '@daily',
      timezone: 'UTC',
      enabled: true,
      variables: { SUITE: 'e2e' },
    });
    expect(notify).toHaveBeenCalledWith({ title: 'Cron created', type: 'success' });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(wrapper.emitted('changed')).toHaveLength(1);
  });

  it('edits a cron, shows its next execution and saves with a success toast', async () => {
    const next = Date.UTC(2026, 11, 19, 3) / 1000;
    const nightly = cron(4, 'nightly', { next_exec: next, timezone: 'Europe/Lisbon' });
    api.getCronList.mockResolvedValue([nightly]);
    const wrapper = await mountManager();

    await rows(wrapper)[0].find('[data-action="edit"]').trigger('click');
    await flushPromises();
    expect(inDialog('[data-field="next"]')?.textContent).toContain('Europe/Lisbon');
    expect(inDialog('[data-field="next"]')?.textContent).toMatch(/Next execution: .+ \(.+ Europe\/Lisbon\)/);
    expect(inDialog('[data-action="submit"]')?.textContent).toContain('Save cron');

    inDialog<HTMLInputElement>('[data-field="enabled"] input')!.click();
    await flushPromises();
    expect(inDialog('[data-field="next"]')).toBeNull();
    await submitForm();

    expect(api.updateCron).toHaveBeenCalledWith(7, { ...nightly, enabled: false });
    expect(notify).toHaveBeenCalledWith({ title: 'Cron saved', type: 'success' });
  });

  it('says a cron being edited has not run yet when it has no next execution', async () => {
    api.getCronList.mockResolvedValue([cron(4, 'nightly')]);
    const wrapper = await mountManager();

    await rows(wrapper)[0].find('[data-action="edit"]').trigger('click');
    await flushPromises();

    expect(inDialog('[data-field="next"]')?.textContent?.trim()).toBe('Not executed yet');
  });

  it('shows the server error for an invalid schedule and keeps the form open', async () => {
    api.createCron.mockRejectedValue(new ApiRequestError('Bad Request: invalid cron expression', 400));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const wrapper = await mountManager();

    await wrapper.find('[data-action="add"]').trigger('click');
    await flushPromises();
    await type('[data-field="name"]', 'nightly');
    await type('[data-field="schedule"]', 'every day');
    await submitForm();

    expect(inDialog('[data-field="error"]')?.textContent).toBe('Bad Request: invalid cron expression');
    expect(notify).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('cannot save while a variable key is repeated', async () => {
    const wrapper = await mountManager();

    await wrapper.find('[data-action="add"]').trigger('click');
    await flushPromises();
    const typeKey = async (index: number, value: string) => {
      const input = document.querySelectorAll<HTMLInputElement>('.g-kv__row input')[index];
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await flushPromises();
    };
    await typeKey(0, 'SUITE');
    await typeKey(2, 'SUITE');

    expect(inDialog<HTMLButtonElement>('[data-action="submit"]')?.disabled).toBe(true);
  });

  it('deletes a cron after the confirmation, with a success toast', async () => {
    api.getCronList.mockResolvedValue([cron(4, 'nightly')]);
    const wrapper = await mountManager();

    await rows(wrapper)[0].find('[data-action="delete"]').trigger('click');
    await flushPromises();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Delete the cron nightly?');
    expect(api.deleteCron).not.toHaveBeenCalled();

    document.querySelector<HTMLButtonElement>('[data-confirm="ok"]')!.click();
    await flushPromises();

    expect(api.deleteCron).toHaveBeenCalledWith(7, 4);
    expect(notify).toHaveBeenCalledWith({ title: 'Cron deleted', type: 'success' });
  });

  it('offers to add the first cron when there is none', async () => {
    const wrapper = await mountManager();

    expect(wrapper.find('.g-empty').text()).toContain('There are no crons yet.');
    await wrapper.find('[data-action="add-first"]').trigger('click');
    await flushPromises();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Add cron');
  });

  it('labels the schedule with a link to the expression format', async () => {
    const wrapper = await mountManager();

    await wrapper.find('[data-action="add"]').trigger('click');
    await flushPromises();

    expect(inDialog('a[href="https://pkg.go.dev/github.com/gdgvda/cron#hdr-CRON_Expression_Format"]')).not.toBeNull();
    expect(inDialog<HTMLInputElement>('[data-field="name"]')?.placeholder).toBe('Name of the cron job');
    expect(inDialog<HTMLInputElement>('[data-field="branch"]')?.placeholder).toBe(
      'Branch (uses default branch if empty)',
    );
  });
});
