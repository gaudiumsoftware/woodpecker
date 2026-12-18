import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, ref } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import { requiredInject } from '~/compositions/useInjectProvide';
import type { Pipeline, PipelineConfig, Repo, RepoPermissions } from '~/lib/api/types';

import DeployDialog from '../components/pipeline/DeployDialog.vue';
import { blockedPipeline, failedPipeline, finishedPipeline, runningPipeline } from '../lib/fixtures';
import gaudiumEn from '../locales/en.json';
import PipelineWrapper from './PipelineWrapper.vue';

const current = ref<Pipeline>();
const loadPipeline = vi.fn<(repoId: number, number: number) => Promise<void>>();
const getPipelineConfig = vi.fn<(repoId: number, number: number) => Promise<PipelineConfig[]>>();
const cancelPipeline = vi.fn<(repoId: number, number: number) => Promise<void>>();
const restartPipeline = vi.fn<(repoId: number, number: string, opts: object) => Promise<Pipeline>>();
const restartFailedWorkflows = vi.fn<(repoId: number, number: string, opts: object) => Promise<Pipeline>>();
const push = vi.fn();
const notify = vi.fn();
const updateStatus = vi.fn();

vi.mock('vue-router', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
vi.mock('~/store/pipelines', () => ({
  usePipelineStore: () => ({ getPipeline: () => computed(() => current.value), loadPipeline }),
}));
vi.mock('~/compositions/useApiClient', () => ({
  default: () => ({ getPipelineConfig, cancelPipeline, restartPipeline, restartFailedWorkflows }),
}));
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify, notifyError: vi.fn() }) }));
vi.mock('~/compositions/useFavicon', () => ({ useFavicon: () => ({ updateStatus }) }));

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

// Stands in for the tab the route renders: it reads what the upstream tabs read.
const Tab = defineComponent({
  setup() {
    const pipeline = requiredInject('pipeline');
    const configs = requiredInject('pipeline-configs');
    return () => h('p', { 'data-tab': '' }, `#${pipeline.value.number} ${configs.value?.length ?? 0} configs`);
  },
});

function mountWrapper(options: { push?: boolean; allowDeploy?: boolean; pipelineId?: string } = {}) {
  return mount(PipelineWrapper, {
    props: { repoId: '7', pipelineId: options.pipelineId ?? `${current.value?.number}` },
    global: {
      plugins: [i18n],
      provide: {
        repo: ref({ id: 7, org_id: 3, owner: 'acme', name: 'app', allow_deploy: options.allowDeploy ?? true } as Repo),
        'repo-permissions': ref({ pull: true, push: options.push ?? true, admin: false } as RepoPermissions),
      },
      stubs: { RouterLink: RouterLinkStub, RouterView: Tab, DeployPipelinePopup: true },
    },
  });
}

type Wrapper = ReturnType<typeof mountWrapper>;
// The arrow of the restart menu has only an icon, so it is named by its aria-label.
const buttons = (wrapper: Wrapper) =>
  wrapper.findAll('.g-phead__actions button').map((b) => b.text() || b.attributes('aria-label'));
const button = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('.g-phead__actions button').find((b) => b.text() === text)!;
const tabs = (wrapper: Wrapper) =>
  wrapper
    .findAllComponents(RouterLinkStub)
    .filter((link) => link.classes('g-ptabs__link'))
    .map((link) => (link.props('to') as { name: string }).name);

enableAutoUnmount(afterEach);

beforeEach(() => {
  current.value = finishedPipeline();
  for (const fn of [
    loadPipeline,
    getPipelineConfig,
    cancelPipeline,
    restartPipeline,
    restartFailedWorkflows,
    push,
    notify,
    updateStatus,
  ]) {
    fn.mockReset();
  }
  loadPipeline.mockResolvedValue(undefined);
  getPipelineConfig.mockResolvedValue([{ hash: 'a', name: 'build', data: '' }]);
});

describe('pipelineWrapper', () => {
  it('provides the pipeline and its configs to the tab the route renders', async () => {
    const wrapper = mountWrapper();
    await flushPromises();

    expect(wrapper.get('[data-tab]').text()).toBe('#42 1 configs');
  });

  it('loads the pipeline and its config on mount and again for another pipeline', async () => {
    const wrapper = mountWrapper();
    await flushPromises();
    expect(loadPipeline).toHaveBeenCalledWith(7, 42);
    expect(getPipelineConfig).toHaveBeenCalledWith(7, 42);

    current.value = failedPipeline();
    await wrapper.setProps({ pipelineId: '41' });
    await flushPromises();

    expect(loadPipeline).toHaveBeenLastCalledWith(7, 41);
    expect(getPipelineConfig).toHaveBeenLastCalledWith(7, 41);
  });

  it('heads the page with the status, number, commit title, author and branch', () => {
    const wrapper = mountWrapper();

    expect(wrapper.get('[data-head="status"]').text()).toBe('success');
    expect(wrapper.text()).toContain('Pipeline #42');
    expect(wrapper.get('[data-head="title"]').text()).not.toBe('');
    expect(wrapper.get('[data-head="ref"]').text()).toBe(current.value!.branch);
    expect(wrapper.text()).toContain(current.value!.author);
    expect(wrapper.text()).toContain('Push');
    expect(updateStatus).toHaveBeenCalledWith('success');
  });

  it('cancels a running pipeline', async () => {
    current.value = runningPipeline();
    cancelPipeline.mockResolvedValue(undefined);
    const wrapper = mountWrapper();

    await button(wrapper, 'Cancel').trigger('click');
    await flushPromises();

    expect(cancelPipeline).toHaveBeenCalledWith(7, 43);
    expect(notify).toHaveBeenCalledWith({ title: 'Pipeline canceled', type: 'success' });
  });

  it('restarts as a new pipeline and goes to it', async () => {
    restartPipeline.mockResolvedValue({ ...finishedPipeline(), number: 50 });
    const wrapper = mountWrapper();

    await button(wrapper, 'Restart').trigger('click');
    await flushPromises();

    expect(restartPipeline).toHaveBeenCalledWith(7, '42', { fork: true });
    expect(push).toHaveBeenCalledWith({ name: 'repo-pipeline', params: { pipelineId: 50 } });
  });

  it('offers the actions under the same conditions as the upstream page', () => {
    expect(buttons(mountWrapper())).toEqual(['Restart', 'Deploy']);
    expect(buttons(mountWrapper({ allowDeploy: false }))).toEqual(['Restart']);
    expect(buttons(mountWrapper({ push: false }))).toEqual([]);

    current.value = failedPipeline();
    expect(buttons(mountWrapper())).toEqual(['Restart', 'More restart options']);

    current.value = blockedPipeline();
    expect(buttons(mountWrapper())).toEqual([]);
  });

  it('offers restarting only the failed workflows once a pipeline finished with failures', () => {
    const hasMenu = () => mountWrapper().find('[aria-haspopup="menu"]').exists();

    current.value = failedPipeline();
    expect(hasMenu()).toBe(true);

    current.value = { ...finishedPipeline(), status: 'killed' };
    expect(hasMenu()).toBe(true);

    current.value = finishedPipeline();
    expect(hasMenu()).toBe(false);

    current.value = runningPipeline();
    expect(hasMenu()).toBe(false);
  });

  it('restarts only the failed workflows as a new pipeline and goes to it', async () => {
    current.value = failedPipeline();
    restartFailedWorkflows.mockResolvedValue({ ...failedPipeline(), number: 51, parent: 41, partial_restart: true });
    const wrapper = mountWrapper();

    await wrapper.get('[aria-haspopup="menu"]').trigger('click');
    await wrapper.get('[role="menuitem"]').trigger('click');
    await flushPromises();

    expect(restartFailedWorkflows).toHaveBeenCalledWith(7, '41', { fork: true });
    expect(restartPipeline).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith({ title: 'Pipeline restarted', type: 'success' });
    expect(push).toHaveBeenCalledWith({ name: 'repo-pipeline', params: { pipelineId: 51 } });
  });

  it('links a restart to the pipeline it came from', () => {
    current.value = { ...finishedPipeline(), parent: 41, partial_restart: true };
    let link = mountWrapper().get('[data-head="parent"]').getComponent(RouterLinkStub);
    expect(link.text()).toBe('Restart of the failed workflows of #41');
    expect(link.props('to')).toEqual({ name: 'repo-pipeline', params: { pipelineId: '41', stepId: '' } });

    current.value = { ...finishedPipeline(), parent: 41, partial_restart: false };
    link = mountWrapper().get('[data-head="parent"]').getComponent(RouterLinkStub);
    expect(link.text()).toBe('Restart of #41');

    current.value = finishedPipeline();
    expect(mountWrapper().find('[data-head="parent"]').exists()).toBe(false);
  });

  it('shows the tabs under the same conditions as the upstream page', () => {
    expect(tabs(mountWrapper())).toEqual(['repo-pipeline', 'repo-pipeline-config', 'repo-pipeline-debug']);
    expect(tabs(mountWrapper({ push: false }))).toEqual(['repo-pipeline', 'repo-pipeline-config']);

    current.value = {
      ...blockedPipeline(),
      errors: [{ type: 'linter', message: 'bad', is_warning: false, data: {} }],
    };
    expect(tabs(mountWrapper())).toEqual([
      'repo-pipeline',
      'repo-pipeline-errors',
      'repo-pipeline-config',
      'repo-pipeline-changed-files',
      'repo-pipeline-debug',
    ]);
  });

  it('links a pipeline cancelled by a newer one to that pipeline', () => {
    current.value = {
      ...finishedPipeline(),
      status: 'killed',
      cancel_info: { canceled_by_user: '', canceled_by_step: '', superseded_by: 47 },
    };
    const link = mountWrapper().get('[data-head="cancel"]').getComponent(RouterLinkStub);

    expect(link.text()).toBe('Superseded by #47');
    expect(link.props('to')).toEqual({ name: 'repo-pipeline', params: { pipelineId: '47', stepId: '' } });
  });

  it('says who or which step cancelled a pipeline', () => {
    const killed = (user: string, step: string): Pipeline => ({
      ...finishedPipeline(),
      status: 'killed',
      cancel_info: { canceled_by_user: user, canceled_by_step: step, superseded_by: 0 },
    });

    current.value = killed('alice', '');
    expect(mountWrapper().get('[data-head="cancel"]').text()).toBe('Canceled by alice');

    current.value = killed('', 'lint');
    expect(mountWrapper().get('[data-head="cancel"]').text()).toBe('Canceled due to lint');
  });

  it('opens the deploy dialog for this pipeline from the Deploy button', async () => {
    const wrapper = mountWrapper();
    const dialog = wrapper.getComponent(DeployDialog);
    expect(dialog.props('open')).toBe(false);

    await button(wrapper, 'Deploy').trigger('click');

    expect(dialog.props('open')).toBe(true);
    expect(dialog.props('pipelineNumber')).toBe('42');
    expect(document.querySelector('[role="dialog"] h2')?.textContent).toBe(
      'Trigger a deployment for current pipeline #42',
    );
  });

  it('leaves the repository and the back link to the breadcrumbs of the shell', () => {
    const wrapper = mountWrapper();

    expect(wrapper.find('h1').attributes('data-head')).toBe('title');
    expect(
      wrapper.findAllComponents(RouterLinkStub).filter((link) => {
        const name = (link.props('to') as { name?: string }).name;
        return name === 'repo' || name === 'org';
      }),
    ).toHaveLength(0);
  });
});
