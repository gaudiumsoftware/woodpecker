import { mount, RouterLinkStub } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import type { Pipeline } from '~/lib/api/types';
import { reusedWorkflows } from '~/lib/pipeline';
import type { ReusedWorkflow } from '~/lib/pipeline';

import { failedPipeline, finishedPipeline, partialRestartPipeline, runningPipeline } from '../lib/fixtures';
import gaudiumEn from '../locales/en.json';
import ListView from './ListView.vue';

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

function mountList(pipeline: Pipeline, selected?: number, reused?: ReusedWorkflow[]) {
  return mount(ListView, {
    props: { pipeline, selected, reused },
    global: { plugins: [i18n], stubs: { PipelineStatusIcon: true, RouterLink: RouterLinkStub } },
  });
}

// #43 reruns unit, one test shard and integration; the rest passed in #41.
function partialRestart() {
  const pipeline = partialRestartPipeline();
  return { pipeline, reused: reusedWorkflows(pipeline, [failedPipeline()]) };
}

const pids = (wrapper: ReturnType<typeof mountList>, attribute: string) =>
  wrapper.findAll(`[${attribute}]`).map((el) => Number(el.attributes(attribute)));

describe('listView', () => {
  it('lists every workflow and step in pid order', () => {
    const pipeline = finishedPipeline();
    const wrapper = mountList(pipeline);
    const workflows = pipeline.workflows!;
    const steps = workflows.flatMap((w) => w.children!);

    expect(pids(wrapper, 'data-workflow')).toEqual(workflows.map((w) => w.pid));
    expect(pids(wrapper, 'data-step')).toEqual(steps.map((s) => s.pid));
    expect(pids(wrapper, 'data-step')).toHaveLength(35);
  });

  it('shows each workflow with its status, matrix values and duration', () => {
    const wrapper = mountList(runningPipeline());
    const headers = wrapper.findAll('.g-list__header').map((h) => h.text());

    expect(headers[0]).toBe('lint00:40');
    expect(headers).toContain('testSHARD=5running');
    expect(headers).toContain('testSHARD=101:28');
    const states = wrapper.findAll('.g-list__header [status]').map((icon) => icon.attributes('status'));
    expect(states.filter((s) => s === 'running')).toHaveLength(2);
  });

  it('shows each step with its status and duration', () => {
    const wrapper = mountList(finishedPipeline());
    const compile = wrapper.findAll('[data-step]').find((li) => li.text().includes('compile'));

    expect(compile?.text()).toContain('00:40');
  });

  it('selects a step by its pid and marks the selected one', async () => {
    const pipeline = finishedPipeline();
    const install = pipeline.workflows![1].children![1];
    const wrapper = mountList(pipeline, install.pid);
    const row = wrapper.get(`[data-step="${install.pid}"]`);

    expect(row.get('.g-block').attributes('aria-pressed')).toBe('true');
    await row.get('.g-block').trigger('click');
    expect(wrapper.emitted('select')).toEqual([[install.pid]]);
  });

  it('lists the reused workflows after the ones that ran, under the pipeline they passed in', () => {
    const { pipeline, reused } = partialRestart();
    const wrapper = mountList(pipeline, undefined, reused);

    expect(pids(wrapper, 'data-workflow')).toEqual(pipeline.workflows!.map((w) => w.pid));
    expect(pids(wrapper, 'data-reused')).toEqual([41]);
    expect(wrapper.get('[data-reused="41"] h3').text()).toBe('Passed in #41, not run again');
    expect(wrapper.get('.g-list').element.lastElementChild).toBe(wrapper.get('[data-reused="41"]').element);
    const names = wrapper.findAll('[data-reused="41"] .g-list__name').map((n) => n.text());
    expect(names).toEqual(reused.map((r) => r.workflow.name));
    expect(names).toContain('lint');
  });

  it('links each reused workflow to its first step in the pipeline it passed in', () => {
    const { pipeline, reused } = partialRestart();
    const wrapper = mountList(pipeline, undefined, reused);
    const group = wrapper.get('[data-reused="41"]').element;
    const links = wrapper.findAllComponents(RouterLinkStub).filter((link) => group.contains(link.element as Node));
    const lint = reused.find((r) => r.workflow.name === 'lint')!.workflow;
    const firstStep = Math.min(...lint.children!.map((step) => step.pid));

    expect(links).toHaveLength(reused.length + 1);
    expect(links[0].props('to')).toEqual({ name: 'repo-pipeline', params: { pipelineId: '41', stepId: '' } });
    const lintLink = links.find((link) => link.text().includes('lint'))!;
    expect(lintLink.props('to')).toEqual({
      name: 'repo-pipeline',
      params: { pipelineId: '41', stepId: `${firstStep}` },
    });
    expect(lintLink.text()).toContain('00:40');
  });

  it('makes one group for each pipeline the workflows passed in', () => {
    const { pipeline, reused } = partialRestart();
    const chain = reused.map((r, i) => (i === 0 ? { ...r, pipelineNumber: 40 } : r));
    const wrapper = mountList(pipeline, undefined, chain);

    expect(pids(wrapper, 'data-reused')).toEqual([40, 41]);
    expect(wrapper.findAll('[data-reused="40"] [data-reused-workflow]')).toHaveLength(1);
    expect(wrapper.findAll('[data-reused="41"] [data-reused-workflow]')).toHaveLength(reused.length - 1);
  });

  it('has no reused group when nothing was reused', () => {
    expect(mountList(finishedPipeline()).find('[data-reused]').exists()).toBe(false);
    expect(mountList(finishedPipeline(), undefined, []).find('[data-reused]').exists()).toBe(false);
  });
});
