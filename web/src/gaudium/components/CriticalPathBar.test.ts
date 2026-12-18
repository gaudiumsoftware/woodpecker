import { mount, RouterLinkStub } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';

import { criticalPath } from '../lib/critical-path';
import { finishedPipeline } from '../lib/fixtures';
import type { CriticalPath } from '../lib/model';
import gaudiumEn from '../locales/en.json';
import gaudiumPt from '../locales/pt.json';
import CriticalPathBar from './CriticalPathBar.vue';

function mountBar(path: CriticalPath | undefined, locale = 'en') {
  const i18n = createI18n({
    legacy: false,
    locale,
    messages: { en: { ...upstreamEn, ...gaudiumEn }, pt: { ...upstreamEn, ...gaudiumPt } },
  });
  return mount(CriticalPathBar, {
    props: { path },
    global: { plugins: [i18n], stubs: { RouterLink: RouterLinkStub } },
  });
}

const widths = (wrapper: ReturnType<typeof mountBar>) =>
  wrapper
    .findAll('.g-critical__bar > .g-critical__segment')
    .map((s) => Number.parseFloat((s.element as HTMLElement).style.width));

describe('criticalPathBar', () => {
  it('draws one segment per item, as wide as its share of the pipeline', () => {
    // 400 s: queue 10, clone 5, install 45, compile 40, wait 3, run 157, wait 5, clone 5, install 30, int-13 85, report 15
    const result = widths(mountBar(criticalPath(finishedPipeline())));

    expect(result).toHaveLength(11);
    expect(result[0]).toBeCloseTo(2.5);
    expect(result[5]).toBeCloseTo((157 / 400) * 100);
    expect(result.reduce((sum, w) => sum + w, 0)).toBeCloseTo(100);
  });

  it('labels only the segments wide enough, and lists every one in the legend', () => {
    const wrapper = mountBar(criticalPath(finishedPipeline()));
    const segments = wrapper.findAll('.g-critical__bar > .g-critical__segment');
    const legend = wrapper.findAll('.g-critical__item').map((li) => li.text());

    expect(segments[0].find('.g-critical__label').exists()).toBe(false);
    expect(segments[5].get('.g-critical__label').text()).toBe('test / run 02:37');
    expect(legend).toHaveLength(11);
    expect(legend[0]).toBe('Queue00:10');
    expect(legend[4]).toBe('Waiting for an agent00:03');
    expect(wrapper.findAllComponents(RouterLinkStub).map((l) => l.props('to'))).toContainEqual({
      name: 'repo-pipeline',
      params: { stepId: `${criticalPath(finishedPipeline())!.segments[5].pid}` },
    });
  });

  it('labels a segment from 8% of the bar up', () => {
    // 1000 s: 79 s is 7.9% and 80 s is exactly 8%.
    const path: CriticalPath = {
      start: 0,
      end: 1000,
      segments: [
        { kind: 'step', label: 'lint', workflow: 'app', pid: 2, start: 0, end: 79 },
        { kind: 'step', label: 'build', workflow: 'app', pid: 3, start: 79, end: 159 },
        { kind: 'step', label: 'test', workflow: 'app', pid: 4, start: 159, end: 1000 },
      ],
    };
    const labels = mountBar(path)
      .findAll('.g-critical__bar > .g-critical__segment')
      .map((s) => s.find('.g-critical__label').exists());

    expect(labels).toEqual([false, true, true]);
  });

  it('marks the steps that took more than 1.4 times their median with the ratio', () => {
    const path: CriticalPath = {
      start: 0,
      end: 100,
      segments: [
        { kind: 'queue', label: '', start: 0, end: 10 },
        { kind: 'step', label: 'build', workflow: 'app', pid: 3, start: 10, end: 60, ratio: 1.6 },
        { kind: 'step', label: 'test', workflow: 'app', pid: 4, start: 60, end: 100, ratio: 1.84 },
      ],
    };

    expect(
      mountBar(path)
        .findAll('.g-critical__slow')
        .map((s) => s.text()),
    ).toEqual(['×1.6 the median', '×1.8 the median']);
    expect(mountBar(path, 'pt').get('.g-critical__slow').text()).toBe('×1,6 da mediana');
  });

  it('renders nothing without a path', () => {
    expect(mountBar(undefined).find('section').exists()).toBe(false);
  });
});
