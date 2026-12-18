import { mount, RouterLinkStub } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import type { Pipeline } from '~/lib/api/types';
import { reusedWorkflows } from '~/lib/pipeline';
import type { ReusedWorkflow } from '~/lib/pipeline';

import { failedPipeline, finishedPipeline, partialRestartPipeline, runningPipeline } from '../lib/fixtures';
import gaudiumEn from '../locales/en.json';
import PipelineSummary from './PipelineSummary.vue';

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

function mountSummary(pipeline: Pipeline, eta?: number, reused?: ReusedWorkflow[]) {
  return mount(PipelineSummary, {
    props: { pipeline, eta, reused },
    global: { plugins: [i18n], stubs: { RouterLink: RouterLinkStub } },
  });
}

type Wrapper = ReturnType<typeof mountSummary>;

const metric = (wrapper: Wrapper, key: string) => wrapper.find(`[data-metric="${key}"] dd`);

describe('pipelineSummary', () => {
  it('shows the duration, queue, workflows, steps and failures of the pipeline', () => {
    const wrapper = mountSummary(finishedPipeline());

    // 390 s, rounded to minutes by the upstream prettyDuration
    expect(metric(wrapper, 'duration').text()).toBe('7 minutes');
    expect(metric(wrapper, 'queue').text()).toBe('10 seconds');
    expect(metric(wrapper, 'workflows').text()).toBe('9');
    expect(metric(wrapper, 'steps').text()).toBe('35');
    expect(metric(wrapper, 'failures').text()).toBe('0');
  });

  it('counts the failed steps and links to the first one in pid order', () => {
    const pipeline = failedPipeline();
    const wrapper = mountSummary(pipeline);
    const unit = pipeline.workflows!.find((w) => w.name === 'unit')!.children!.find((s) => s.name === 'unit')!;

    expect(metric(wrapper, 'failures').text()).toBe('2');
    const link = wrapper.getComponent(RouterLinkStub);
    expect(link.props('to')).toEqual({ name: 'repo-pipeline', params: { stepId: `${unit.pid}` } });
    expect(link.text()).toContain('unit');
  });

  it('has no failure link when nothing failed', () => {
    expect(mountSummary(finishedPipeline()).findComponent(RouterLinkStub).exists()).toBe(false);
  });

  it('shows the estimated finish while running, "no estimate" without one, and nothing once finished', () => {
    const eta = 1_800_000_000;
    const expected = new Date(eta * 1000).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' });

    expect(metric(mountSummary(runningPipeline(), eta), 'eta').text()).toBe(expected);
    expect(metric(mountSummary(runningPipeline()), 'eta').text()).toBe('No estimate');
    expect(metric(mountSummary(finishedPipeline(), eta), 'eta').exists()).toBe(false);
  });

  it('counts the reused workflows apart from the ones that ran', () => {
    const pipeline = partialRestartPipeline();
    const reused = reusedWorkflows(pipeline, [failedPipeline()]).slice(0, 2);
    const plain = mountSummary(pipeline);
    const wrapper = mountSummary(pipeline, undefined, reused);

    expect(wrapper.get('[data-metric="reused"] dt').text()).toBe('Reused');
    expect(metric(wrapper, 'reused').text()).toBe('2');
    for (const key of ['workflows', 'steps', 'failures']) {
      expect(metric(wrapper, key).text()).toBe(metric(plain, key).text());
    }
    expect(metric(wrapper, 'workflows').text()).toBe(`${new Set(pipeline.workflows!.map((w) => w.name)).size}`);
  });

  it('has no reused metric when nothing was reused', () => {
    expect(metric(mountSummary(finishedPipeline()), 'reused').exists()).toBe(false);
    expect(metric(mountSummary(finishedPipeline(), undefined, []), 'reused').exists()).toBe(false);
  });
});
