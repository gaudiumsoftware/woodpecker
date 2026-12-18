import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import { RepoRequireApproval, RepoVisibility, WebhookEvents } from '~/lib/api/types';
import type { Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import ProjectView from './ProjectView.vue';

const updateRepo = vi.fn();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ updateRepo }) }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const auth = vi.hoisted(() => ({ user: { admin: false } }));
vi.mock('~/compositions/useAuthentication', () => ({ default: () => auth }));

vi.mock('~/compositions/useConfig', () => ({
  default: () => ({ defaultConfigPaths: ['.woodpecker/*.{yaml,yml}', '.woodpecker.yaml', '.woodpecker.yml'] }),
}));

const loadRepo = vi.fn();
vi.mock('~/store/repos', () => ({ useRepoStore: () => ({ loadRepo }) }));

function makeRepo(): Repo {
  return {
    id: 7,
    full_name: 'acme/app',
    config_file: '.ci/',
    timeout: 60,
    visibility: RepoVisibility.Internal,
    visibility_sync: true,
    require_approval: RepoRequireApproval.Forks,
    trusted: { network: true, volumes: false, security: false },
    approval_allowed_users: ['alice'],
    allow_pr: true,
    allow_deploy: false,
    cancel_previous_pipeline_events: [WebhookEvents.Push],
    netrc_trusted: ['acme/clone'],
  } as Repo;
}

const repo = ref<Repo>(makeRepo());

async function mountView() {
  const wrapper = mount(ProjectView, {
    global: { plugins: [testI18n], provide: { repo } },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountView>>;
const checkbox = (wrapper: Wrapper, field: string) =>
  wrapper.find<HTMLInputElement>(`[data-field="${field}"] input`).element;
const radios = (wrapper: Wrapper, field: string) =>
  wrapper.findAll<HTMLInputElement>(`[data-field="${field}"] input[type="radio"]`).map((r) => r.element);
const listItems = (wrapper: Wrapper, field: string) =>
  wrapper.findAll<HTMLInputElement>(`[data-field="${field}"] input[readonly]`).map((i) => i.element.value);

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = { admin: false };
  repo.value = makeRepo();
  updateRepo.mockResolvedValue(undefined);
  loadRepo.mockResolvedValue(undefined);
});

describe('projectView', () => {
  it('fills every field from the repository', async () => {
    const wrapper = await mountView();

    expect(wrapper.find('h1').text()).toBe('Project settings');
    expect(checkbox(wrapper, 'allow_pr').checked).toBe(true);
    expect(checkbox(wrapper, 'allow_deploy').checked).toBe(false);
    expect(radios(wrapper, 'require_approval').map((r) => r.checked)).toEqual([false, true, false, false]);
    expect(listItems(wrapper, 'approval_allowed_users')).toEqual(['alice']);
    expect(listItems(wrapper, 'netrc_trusted')).toEqual(['acme/clone']);
    expect(checkbox(wrapper, 'visibility_sync').checked).toBe(true);
    expect(radios(wrapper, 'visibility').map((r) => r.checked)).toEqual([false, true, false]);
    expect(radios(wrapper, 'visibility').every((r) => r.disabled)).toBe(true);
    expect(wrapper.find<HTMLInputElement>('[data-field="timeout"] input').element.value).toBe('60');
    expect(wrapper.find<HTMLInputElement>('input[data-field="config_file"]').element.value).toBe('.ci/');
    expect(
      wrapper
        .findAll<HTMLInputElement>('[data-field="cancel_previous_pipeline_events"] input')
        .map((i) => i.element.checked),
    ).toEqual([true, false, false, false]);
  });

  it('has the labels, options and help texts of the upstream screen', async () => {
    const wrapper = await mountView();
    const text = wrapper.text();

    for (const expected of [
      'Allow Pull Requests',
      'Allow the execution of pipelines on pull requests.',
      'Allow Deployments',
      'Custom trusted clone plugins',
      'Plugins that get access to netrc credentials',
      'Approval requirements',
      'Prevent malicious pipelines from exposing secrets',
      'Every event triggers pipelines, including pull requests.',
      'Pull request from forked repository',
      'All pull requests',
      'All events from forge',
      'Pipelines created by the listed users never require approval.',
      'Sync visibility with forge',
      'Only authenticated users of the Woodpecker instance can see this project.',
      'minutes',
      'Path to your pipeline config (for example my/path/). Folders should end with a /.',
      'Selected event triggers cancel pending and running pipelines',
    ]) {
      expect(text).toContain(expected);
    }
    expect(wrapper.find<HTMLInputElement>('input[data-field="config_file"]').element.placeholder).toBe(
      'By default: .woodpecker/*.{yaml,yml} ➔ .woodpecker.yaml ➔ .woodpecker.yml',
    );
    expect(
      wrapper.findAll('[data-field="cancel_previous_pipeline_events"] [data-option]').map((o) => o.text()),
    ).toEqual(['Push', 'Tag', 'Pull Request', 'Deploy']);
  });

  it('shows the container privileges only to server admins', async () => {
    const user = await mountView();
    expect(user.find('[data-field="trusted"]').exists()).toBe(false);
    user.unmount();

    auth.user = { admin: true };
    const admin = await mountView();
    const trusted = admin.findAll<HTMLInputElement>('[data-field="trusted"] input').map((i) => i.element.checked);
    expect(trusted).toEqual([true, false, false]);
    expect(admin.find('[data-field="trusted"]').text()).toContain('Network');
  });

  it('hides the allowed users when no approval is required, and the visibility follows the sync box', async () => {
    const wrapper = await mountView();

    await wrapper.findAll('[data-field="require_approval"] input')[0].setValue(true);
    expect(wrapper.find('[data-field="approval_allowed_users"]').exists()).toBe(false);

    await wrapper.find('[data-field="visibility_sync"] input').setValue(false);
    expect(radios(wrapper, 'visibility').some((r) => r.disabled)).toBe(false);
  });

  it('saves every field in one PATCH, with the entries typed but not added, then reloads the repository', async () => {
    auth.user = { admin: true };
    const wrapper = await mountView();

    await wrapper.find('[data-field="allow_deploy"] input').setValue(true);
    await wrapper.findAll('[data-field="trusted"] input')[2].setValue(true);
    await wrapper.find('[data-field="netrc_trusted"] input:not([readonly])').setValue('acme/push');
    await wrapper.find('[data-field="approval_allowed_users"] input:not([readonly])').setValue('bob');
    await wrapper.findAll('[data-field="require_approval"] input')[3].setValue(true);
    await wrapper.find('[data-field="visibility_sync"] input').setValue(false);
    await wrapper.findAll('[data-field="visibility"] input')[2].setValue(true);
    await wrapper.find('[data-field="timeout"] input').setValue('90');
    await wrapper.find('input[data-field="config_file"]').setValue('.woodpecker/');
    await wrapper
      .find('[data-field="cancel_previous_pipeline_events"] [data-option="pull_request"] input')
      .setValue(true);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(updateRepo).toHaveBeenCalledWith(7, {
      config_file: '.woodpecker/',
      timeout: 90,
      visibility: RepoVisibility.Private,
      visibility_sync: false,
      require_approval: RepoRequireApproval.AllEvents,
      trusted: { network: true, volumes: false, security: true },
      approval_allowed_users: ['alice', 'bob'],
      allow_pr: true,
      allow_deploy: true,
      cancel_previous_pipeline_events: [WebhookEvents.Push, WebhookEvents.PullRequest],
      netrc_trusted: ['acme/clone', 'acme/push'],
    });
    expect(loadRepo).toHaveBeenCalledWith(7);
    expect(notify).toHaveBeenCalledWith({ title: 'Project settings updated', type: 'success' });
  });

  it('marks unsaved changes and discards them', async () => {
    const wrapper = await mountView();
    expect(wrapper.find('.g-rs__unsaved').exists()).toBe(false);

    await wrapper.find('[data-field="allow_pr"] input').setValue(false);
    expect(wrapper.find('.g-rs__unsaved').text()).toBe('Unsaved changes');

    await wrapper.find('[data-action="discard"]').trigger('click');
    expect(checkbox(wrapper, 'allow_pr').checked).toBe(true);
    expect(wrapper.find('.g-rs__unsaved').exists()).toBe(false);
  });

  it('keeps the changes and shows no success toast when the save fails', async () => {
    updateRepo.mockRejectedValue(new Error('Forbidden'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const wrapper = await mountView();

    await wrapper.find('[data-field="allow_pr"] input').setValue(false);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(notify).not.toHaveBeenCalled();
    expect(loadRepo).not.toHaveBeenCalled();
    expect(wrapper.find('.g-rs__unsaved').exists()).toBe(true);
  });
});
