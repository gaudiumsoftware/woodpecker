import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import type { Pipeline } from '~/lib/api/types';

import { finishedPipeline, runningPipeline } from '../lib/fixtures';
import gaudiumEn from '../locales/en.json';
import ListView from './ListView.vue';

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

function mountList(pipeline: Pipeline, selected?: number) {
  return mount(ListView, {
    props: { pipeline, selected },
    global: { plugins: [i18n], stubs: { PipelineStatusIcon: true } },
  });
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
});
