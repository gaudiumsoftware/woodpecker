// Gaudium's test for the reused workflows on the classic pipeline page (G-005, port of upstream
// #7354). The page is on when the user turns the Gaudium page off (G-004).
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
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

describe('classic pipeline page of a partial restart', () => {
  it('lists the workflows that passed in #41 under "Passed in #41", each linked to its log there', async () => {
    // #43 reruns `unit`, `test` SHARD=3 and `integration` of #41; the rest passed in #41.
    const original = failedPipeline();
    getPipeline.mockResolvedValue(original);
    const page = mount(PipelinePage, {
      global: {
        plugins: [i18n],
        provide: {
          pipeline: ref(partialRestartPipeline()),
          repo: ref({ id: 7, full_name: 'acme/app' } as Repo),
          'repo-permissions': ref({ pull: true, push: true, admin: false } as RepoPermissions),
          'pipeline-configs': ref([]),
        },
        stubs: { RouterLink: RouterLinkStub, PipelineLog: true },
      },
    });
    await flushPromises();

    expect(getPipeline).toHaveBeenCalledWith(7, 41);

    const links = (test: string) =>
      page.findAllComponents(RouterLinkStub).filter((link) => link.attributes('data-test') === test);
    const headers = links('reused-workflows-header');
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

    const routes = links('reused-workflow').map((row) => row.props('to') as { params: { stepId: number } });
    expect(passed).toHaveLength(10);
    expect(routes.sort(byStep)).toEqual(
      passed
        .map((workflow) => ({ name: 'repo-pipeline', params: { pipelineId: 41, stepId: firstStep(workflow) } }))
        .sort(byStep),
    );
  });
});
