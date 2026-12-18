// Gaudium's test for the reused workflows on the classic pipeline page (G-005, port of upstream
// #7354). The page is on when the user turns the Gaudium page off (G-004).
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import type { Ref } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import { failedPipeline, partialRestartPipeline } from '~/gaudium/lib/fixtures';
import type { Pipeline, PipelineWorkflow, Repo, RepoPermissions } from '~/lib/api/types';
import PipelinePage from '~/views/repo/pipeline/Pipeline.vue';

const getPipeline = vi.fn<(repoId: number, number: number) => Promise<Pipeline>>();

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'repo-pipeline', params: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getPipeline }) }));
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify: vi.fn(), notifyError: vi.fn() }) }));

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: upstreamEn } });

function mountPage(pipeline: Ref<Pipeline>) {
  return mount(PipelinePage, {
    global: {
      plugins: [i18n],
      provide: {
        pipeline,
        repo: ref({ id: 7, full_name: 'acme/app' } as Repo),
        'repo-permissions': ref({ pull: true, push: true, admin: false } as RepoPermissions),
        'pipeline-configs': ref([]),
      },
      stubs: { RouterLink: RouterLinkStub, PipelineLog: true },
    },
  });
}

const links = (page: ReturnType<typeof mountPage>, test: string) =>
  page.findAllComponents(RouterLinkStub).filter((link) => link.attributes('data-test') === test);

describe('classic pipeline page of a partial restart', () => {
  it('lists the workflows that passed in #41 under "Passed in #41", each linked to its log there', async () => {
    // #43 reruns `unit`, `test` SHARD=3 and `integration` of #41; the rest passed in #41.
    const original = failedPipeline();
    getPipeline.mockResolvedValue(original);
    const page = mountPage(ref(partialRestartPipeline()));
    await flushPromises();

    expect(getPipeline).toHaveBeenCalledWith(7, 41);

    const headers = links(page, 'reused-workflows-header');
    expect(headers.map((header) => header.text())).toEqual(['Passed in #41']);
    expect(headers[0].props('to')).toEqual({ name: 'repo-pipeline', params: { pipelineId: 41 } });

    const rerun = (workflow: PipelineWorkflow) =>
      workflow.name === 'unit' ||
      workflow.name === 'integration' ||
      (workflow.name === 'test' && workflow.environ?.SHARD === '3');
    const passed = original.workflows!.filter((workflow) => !rerun(workflow));
    expect(passed.every((workflow) => workflow.state === 'success')).toBe(true);
    const firstStep = (workflow: PipelineWorkflow) => Math.min(...workflow.children!.map((step) => step.pid));
    const byStep = (a: { params: { stepId: number } }, b: { params: { stepId: number } }) =>
      a.params.stepId - b.params.stepId;

    const routes = links(page, 'reused-workflow').map((row) => row.props('to') as { params: { stepId: number } });
    expect(passed).toHaveLength(10);
    expect(routes.sort(byStep)).toEqual(
      passed
        .map((workflow) => ({ name: 'repo-pipeline', params: { pipelineId: 41, stepId: firstStep(workflow) } }))
        .sort(byStep),
    );
  });

  // After "restart failed" the router opens #43 and the page can stay mounted.
  it('lists the reused workflows of the restart it switches to', async () => {
    getPipeline.mockResolvedValue(failedPipeline());
    const pipeline = ref(failedPipeline());
    const page = mountPage(pipeline);
    await flushPromises();
    expect(links(page, 'reused-workflows-header')).toHaveLength(0);

    pipeline.value = partialRestartPipeline();
    await flushPromises();

    expect(getPipeline).toHaveBeenCalledWith(7, 41);
    expect(links(page, 'reused-workflows-header').map((header) => header.text())).toEqual(['Passed in #41']);
  });
});
