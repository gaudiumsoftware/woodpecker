import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import type { Pipeline, Repo, RepoPermissions } from '~/lib/api/types';
import { RepoRequireApproval } from '~/lib/api/types';

import {
  blockedPipeline,
  errorPipeline,
  failedPipeline,
  finishedPipeline,
  runningPipeline,
  supersededPipeline,
} from '../lib/fixtures';
import gaudiumEn from '../locales/en.json';
import SpecialStates from './SpecialStates.vue';

const approvePipeline = vi.fn<(repoId: number, number: string) => Promise<unknown>>();
const declinePipeline = vi.fn<(repoId: number, number: string) => Promise<unknown>>();
const notify = vi.fn();

vi.mock('~/compositions/useApiClient', () => ({
  default: () => ({ approvePipeline, declinePipeline }),
}));
vi.mock('~/compositions/useNotifications', () => ({
  default: () => ({ notify, notifyError: vi.fn() }),
}));

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

function mountStates(pipeline: Pipeline, push = true) {
  const repo = { id: 7, full_name: 'acme/app', require_approval: RepoRequireApproval.Forks } as Repo;
  return mount(SpecialStates, {
    props: { pipeline },
    global: {
      plugins: [i18n],
      provide: {
        repo: ref(repo),
        'repo-permissions': ref({ pull: true, push, admin: false } as RepoPermissions),
        pipeline: ref(pipeline),
      },
      stubs: { RouterLink: RouterLinkStub },
    },
  });
}

type Wrapper = ReturnType<typeof mountStates>;
const button = (wrapper: Wrapper, text: string) => wrapper.findAll('button').find((b) => b.text() === text)!;

beforeEach(() => {
  approvePipeline.mockReset();
  declinePipeline.mockReset();
  notify.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('specialStates', () => {
  it('shows the approval card with the reason, the changed files and both actions', () => {
    const wrapper = mountStates(blockedPipeline());

    expect(wrapper.text()).toContain('This pipeline is awaiting approval from a maintainer!');
    expect(wrapper.text()).toContain('Approval required for: Pull request from forked repository');
    expect(wrapper.getComponent(RouterLinkStub).text()).toBe('3 changed files');
    expect(wrapper.getComponent(RouterLinkStub).props('to')).toEqual({ name: 'repo-pipeline-changed-files' });
    expect(button(wrapper, 'Approve').exists()).toBe(true);
    expect(button(wrapper, 'Decline').exists()).toBe(true);
  });

  it('approves and declines through the API with the repo and the pipeline number', async () => {
    approvePipeline.mockResolvedValue(undefined);
    declinePipeline.mockResolvedValue(undefined);
    const wrapper = mountStates(blockedPipeline());

    await button(wrapper, 'Approve').trigger('click');
    await flushPromises();
    await button(wrapper, 'Decline').trigger('click');
    await flushPromises();

    expect(approvePipeline).toHaveBeenCalledWith(7, '44');
    expect(declinePipeline).toHaveBeenCalledWith(7, '44');
    expect(notify.mock.calls.map(([n]) => (n as { title: string }).title)).toEqual([
      'Pipeline approved',
      'Pipeline declined',
    ]);
  });

  it('does not report success when the approval fails, and lets the user try again', async () => {
    approvePipeline.mockRejectedValueOnce(new Error('forbidden')).mockResolvedValueOnce(undefined);
    const wrapper = mountStates(blockedPipeline());

    await button(wrapper, 'Approve').trigger('click');
    await flushPromises();
    expect(notify).not.toHaveBeenCalled();

    await button(wrapper, 'Approve').trigger('click');
    await flushPromises();
    expect(approvePipeline).toHaveBeenCalledTimes(2);
  });

  it('hides the actions from someone who cannot push', () => {
    const wrapper = mountStates(blockedPipeline(), false);

    expect(wrapper.findAll('button')).toHaveLength(0);
  });

  it('counts a single changed file in the singular', () => {
    const wrapper = mountStates({ ...blockedPipeline(), changed_files: ['go.mod'] });

    expect(wrapper.getComponent(RouterLinkStub).text()).toBe('1 changed file');
  });

  it('leaves out the changed files link when the event changed no file', () => {
    const wrapper = mountStates({ ...blockedPipeline(), changed_files: [] });

    expect(wrapper.findComponent(RouterLinkStub).exists()).toBe(false);
  });

  it('shows the pipeline errors when it failed before any workflow', () => {
    expect(mountStates(errorPipeline()).text()).toContain('steps.build: image is required');
  });

  it('names and links the pipeline that superseded this one', () => {
    const link = mountStates(supersededPipeline()).getComponent(RouterLinkStub);

    expect(link.text()).toBe('Superseded by #47');
    expect(link.props('to')).toEqual({ name: 'repo-pipeline', params: { pipelineId: '47', stepId: '' } });
  });

  it('shows the declined message', () => {
    expect(mountStates({ ...blockedPipeline(), status: 'declined' }).text()).toContain(
      'This pipeline has been declined!',
    );
  });

  it('renders nothing for any other pipeline', () => {
    for (const pipeline of [
      finishedPipeline(),
      failedPipeline(),
      runningPipeline(),
      { ...failedPipeline(), status: 'error' as const },
      { ...supersededPipeline(), cancel_info: { canceled_by_user: 'alice', canceled_by_step: '', superseded_by: 0 } },
    ]) {
      expect(mountStates(pipeline).find('section').exists()).toBe(false);
    }
  });
});
