import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import type { Pipeline } from '~/lib/api/types';

import { failedPipeline, finishedPipeline, RUNNING_NOW, runningPipeline } from '../lib/fixtures';
import gaudiumEn from '../locales/en.json';
import TimelineView from './TimelineView.vue';

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

function mountTimeline(pipeline: Pipeline, name: string) {
  const workflow = pipeline.workflows!.find((w) => w.name === name)!;
  return mount(TimelineView, {
    props: { pipeline, workflow },
    global: { plugins: [i18n], stubs: { PipelineStatusIcon: true } },
  });
}

type Wrapper = ReturnType<typeof mountTimeline>;

function bars(wrapper: Wrapper): Record<string, [number, number] | undefined> {
  return Object.fromEntries(
    wrapper.findAll('.g-timeline__row').map((row) => {
      const name = row.get('.g-block__name').text();
      const bar = row.find('.g-timeline__bar');
      if (!bar.exists()) return [name, undefined];
      const style = (bar.element as HTMLElement).style;
      return [name, [Number.parseFloat(style.left), Number.parseFloat(style.width)]];
    }),
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe('timelineView', () => {
  it('places each bar at its start and sizes it by its duration, on the pipeline scale', () => {
    // pipeline 1010..1400: 390 s
    const result = bars(mountTimeline(finishedPipeline(), 'build'));

    expect(result.clone?.[0]).toBeCloseTo(0);
    expect(result.clone?.[1]).toBeCloseTo((5 / 390) * 100);
    expect(result.install?.[0]).toBeCloseTo((5 / 390) * 100);
    expect(result.install?.[1]).toBeCloseTo((45 / 390) * 100);
    expect(result.compile?.[0]).toBeCloseTo((50 / 390) * 100);
    expect(result.compile?.[1]).toBeCloseTo((40 / 390) * 100);
  });

  it('ends the scale at the pipeline finish when it comes after the last step', () => {
    const result = bars(mountTimeline({ ...finishedPipeline(), finished: 1790 }, 'build'));

    expect(result.clone?.[1]).toBeCloseTo((5 / 780) * 100);
  });

  it('draws no bar for a step that has not started', () => {
    const result = bars(mountTimeline(failedPipeline(), 'integration'));

    expect(Object.keys(result)).toHaveLength(17);
    expect(Object.values(result).every((bar) => bar === undefined)).toBe(true);
  });

  it('grows a running bar up to now', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(RUNNING_NOW * 1000);
    const wrapper = mountTimeline(runningPipeline(), 'unit');

    // 1010..1230: 220 s; unit started at 1150
    expect(bars(wrapper).unit?.[0]).toBeCloseTo((140 / 220) * 100);
    expect(bars(wrapper).unit?.[1]).toBeCloseTo((80 / 220) * 100);

    vi.advanceTimersByTime(10_000);
    await nextTick();
    expect(bars(wrapper).unit?.[1]).toBeCloseTo((90 / 230) * 100);
  });

  it('selects a step by its pid from the block and from the bar', async () => {
    const pipeline = finishedPipeline();
    const wrapper = mountTimeline(pipeline, 'build');
    const install = pipeline.workflows!.find((w) => w.name === 'build')!.children![1];
    const row = wrapper.get(`[data-step="${install.pid}"]`);

    await row.get('.g-block').trigger('click');
    await row.get('.g-timeline__bar').trigger('click');
    expect(wrapper.emitted('select')).toEqual([[install.pid], [install.pid]]);
  });
});
