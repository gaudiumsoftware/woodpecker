// Gaudium's tests for the restart menu of the classic pipeline page (G-005, port of upstream
// #7354). The page is on when the user turns the Gaudium page off (G-004).
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h, ref } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import { failedPipeline, finishedPipeline } from '~/gaudium/lib/fixtures';
import type { Pipeline, Repo, RepoPermissions } from '~/lib/api/types';
import PipelineWrapper from '~/views/repo/pipeline/PipelineWrapper.vue';

const current = ref<Pipeline>();
const restartPipeline = vi.fn<(repoId: number, number: string, opts: object) => Promise<Pipeline>>();
const restartFailedWorkflows = vi.fn<(repoId: number, number: string, opts: object) => Promise<Pipeline>>();
const push = vi.fn();
const notify = vi.fn();

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'repo-pipeline', params: {} }),
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
}));
vi.mock('~/store/pipelines', () => ({
  usePipelineStore: () => ({
    getPipeline: () => computed(() => current.value),
    loadPipeline: vi.fn(async () => Promise.resolve()),
  }),
}));
vi.mock('~/compositions/useApiClient', () => ({
  default: () => ({
    getPipelineConfig: vi.fn(async () => Promise.resolve([])),
    cancelPipeline: vi.fn(),
    restartPipeline,
    restartFailedWorkflows,
  }),
}));
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify, notifyError: vi.fn() }) }));
vi.mock('~/compositions/useFavicon', () => ({ useFavicon: () => ({ updateStatus: vi.fn() }) }));

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: upstreamEn } });

// Renders the slots the page fills, without the tabs the real scaffold sets up.
const Scaffold = defineComponent({
  setup(_, { slots }) {
    return () => h('div', [slots.title?.(), slots.headerActions?.(), slots.tabActions?.(), slots.default?.()]);
  },
});

function mountPage() {
  return mount(PipelineWrapper, {
    props: { repoId: '7', pipelineId: `${current.value!.number}` },
    global: {
      plugins: [i18n],
      provide: {
        repo: ref({ id: 7, org_id: 3, owner: 'acme', name: 'app', allow_deploy: false } as Repo),
        'repo-permissions': ref({ pull: true, push: true, admin: false } as RepoPermissions),
      },
      stubs: { Scaffold, Tab: true, RouterLink: RouterLinkStub, RouterView: true, DeployPipelinePopup: true },
    },
  });
}

type Page = ReturnType<typeof mountPage>;
const restartButton = (page: Page) => page.find('[data-test="pipeline-restart"]');
const menuButton = (page: Page) => page.find('[data-test="pipeline-restart-options"]');

enableAutoUnmount(afterEach);

beforeEach(() => {
  for (const fn of [restartPipeline, restartFailedWorkflows, push, notify]) {
    fn.mockReset();
  }
});

describe('restart menu on the classic pipeline page', () => {
  it.each<[string, () => Pipeline]>([
    ['a failed workflow', failedPipeline],
    ['a canceled pipeline', () => ({ ...finishedPipeline(), status: 'canceled' })],
  ])('offers to restart only the failed workflows for %s', async (_, pipeline) => {
    current.value = pipeline();
    const page = mountPage();
    await flushPromises();

    expect(restartButton(page).exists()).toBe(true);
    await menuButton(page).trigger('click');

    expect(page.get('[role="menu"] [data-test="pipeline-restart-failed"]').text()).toContain('Restart failed');
  });

  it('renders the restart button without the menu when every workflow passed', async () => {
    current.value = finishedPipeline();
    const page = mountPage();
    await flushPromises();

    expect(restartButton(page).exists()).toBe(true);
    expect(menuButton(page).exists()).toBe(false);
  });

  it('renders the restart button without the menu while the pipeline runs, even with a failed workflow', async () => {
    current.value = { ...failedPipeline(), status: 'running', finished: 0 };
    const page = mountPage();
    await flushPromises();

    expect(restartButton(page).exists()).toBe(true);
    expect(menuButton(page).exists()).toBe(false);
  });

  it('restarts only the failed workflows and opens the new pipeline', async () => {
    current.value = failedPipeline();
    restartFailedWorkflows.mockResolvedValue({ ...failedPipeline(), number: 51, parent: 41, partial_restart: true });
    const page = mountPage();
    await flushPromises();

    await menuButton(page).trigger('click');
    await page.get('[data-test="pipeline-restart-failed"]').trigger('click');
    await flushPromises();

    expect(restartFailedWorkflows).toHaveBeenCalledWith(7, '41', { fork: true });
    expect(restartPipeline).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith({ title: 'Pipeline restarted', type: 'success' });
    expect(push).toHaveBeenCalledWith({ name: 'repo-pipeline', params: { pipelineId: 51 } });
  });
});
