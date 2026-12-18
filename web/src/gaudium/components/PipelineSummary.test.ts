import { mount, RouterLinkStub } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import type { Pipeline } from '~/lib/api/types';

import { failedPipeline, finishedPipeline, runningPipeline } from '../lib/fixtures';
import gaudiumEn from '../locales/en.json';
import PipelineSummary from './PipelineSummary.vue';

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

function mountSummary(pipeline: Pipeline, eta?: number) {
  return mount(PipelineSummary, {
    props: { pipeline, eta },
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
});
