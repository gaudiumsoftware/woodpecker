// Gaudium's tests for the reused workflows on the classic page (G-005, port of upstream #7354).
// They sit beside the PR's own test file, which stays as the PR has it.
import { RouterLinkStub, shallowMount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import PipelineStepList from '~/components/repo/pipeline/PipelineStepList.vue';
import { finishedPipeline } from '~/gaudium/lib/fixtures';
import type { Pipeline, PipelineStep, PipelineWorkflow } from '~/lib/api/types';
import type { ReusedWorkflow } from '~/lib/pipeline';

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: upstreamEn } });

function step(pid: number, ppid: number): PipelineStep {
  return {
    id: pid,
    uuid: `uuid-${pid}`,
    pipeline_id: 1,
    pid,
    ppid,
    name: `step-${pid}`,
    state: 'success',
    exit_code: 0,
  };
}

function workflow(pid: number, stepPids: number[]): PipelineWorkflow {
  return {
    id: pid,
    pipeline_id: 1,
    pid,
    name: `workflow-${pid}`,
    state: 'success',
    started: 1,
    finished: 2,
    children: stepPids.map((stepPid) => step(stepPid, pid)),
  };
}

function mountStepList(reused: ReusedWorkflow[]) {
  const pipeline: Pipeline = {
    ...finishedPipeline(),
    number: 4,
    parent: 3,
    partial_restart: true,
    workflows: [workflow(1, [2])],
  };
  return shallowMount(PipelineStepList, {
    props: { pipeline, reusedWorkflows: reused },
    global: {
      plugins: [i18n],
      provide: { 'pipeline-configs': ref([]) },
      stubs: { RouterLink: RouterLinkStub, 'router-link': RouterLinkStub },
    },
  });
}

describe('pipelineStepList with reused workflows', () => {
  const reused: ReusedWorkflow[] = [
    { workflow: workflow(10, [11, 12]), pipelineNumber: 3 },
    { workflow: workflow(20, [21]), pipelineNumber: 3 },
    { workflow: workflow(30, []), pipelineNumber: 2 },
  ];

  it('heads each group with the pipeline the workflows passed in, linked to it', () => {
    const headers = mountStepList(reused)
      .findAllComponents(RouterLinkStub)
      .filter((link) => link.attributes('data-test') === 'reused-workflows-header');

    expect(headers.map((header) => header.text())).toEqual(['Passed in #3', 'Passed in #2']);
    expect(headers.map((header) => header.props('to'))).toEqual([
      { name: 'repo-pipeline', params: { pipelineId: 3 } },
      { name: 'repo-pipeline', params: { pipelineId: 2 } },
    ]);
  });

  it('opens each reused workflow at its first step in the pipeline it passed in', () => {
    const rows = mountStepList(reused)
      .findAllComponents(RouterLinkStub)
      .filter((link) => link.attributes('data-test') === 'reused-workflow');

    expect(rows.map((row) => row.props('to'))).toEqual([
      { name: 'repo-pipeline', params: { pipelineId: 3, stepId: 11 } },
      { name: 'repo-pipeline', params: { pipelineId: 3, stepId: 21 } },
      // A workflow without steps opens the pipeline.
      { name: 'repo-pipeline', params: { pipelineId: 2 } },
    ]);
    expect(rows.map((row) => row.text())).toEqual(['workflow-10', 'workflow-20', 'workflow-30']);
  });
});
