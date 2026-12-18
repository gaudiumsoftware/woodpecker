import { mount, RouterLinkStub } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

import upstreamEn from '~/assets/locales/en.json';
import type { Pipeline } from '~/lib/api/types';

import { failedPipeline, finishedPipeline } from '../lib/fixtures';
import type { HistoryStats } from '../lib/model';
import gaudiumEn from '../locales/en.json';
import DiagnosisCard from './DiagnosisCard.vue';

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { ...upstreamEn, ...gaudiumEn } } });

function entry(failures: number, runs: number) {
  return { durations: [], states: [], failures, runs };
}

// unit failed 9 times in 20, test SHARD=3 4 times in 20.
const stats: HistoryStats = new Map([
  ['unit/unit', entry(9, 20)],
  ['test[SHARD=3]/run', entry(4, 20)],
]);

function mountCard(pipeline: Pipeline, history?: HistoryStats) {
  return mount(DiagnosisCard, {
    props: { pipeline, stats: history },
    global: { plugins: [i18n], stubs: { RouterLink: RouterLinkStub } },
  });
}

const rows = (wrapper: ReturnType<typeof mountCard>) => wrapper.findAll('.g-diagnosis__row').map((r) => r.text());

describe('diagnosisCard', () => {
  it('lists every failed step with how often it failed in the last runs', () => {
    const result = rows(mountCard(failedPipeline(), stats));

    expect(result).toHaveLength(2);
    expect(result[0]).toContain('unit / unit');
    expect(result[0]).toContain('failed in 9 of the last 20 runs');
    expect(result[1]).toContain('test (SHARD=3) / run');
    expect(result[1]).toContain('failed in 4 of the last 20 runs');
  });

  it('labels each failure unstable or probable regression', () => {
    const tags = mountCard(failedPipeline(), stats)
      .findAll('.g-diagnosis__tag')
      .map((tag) => tag.text());

    expect(tags).toEqual(['Unstable', 'Probable regression']);
  });

  it('links each failed step to its drawer', () => {
    const pipeline = failedPipeline();
    const pids = pipeline
      .workflows!.flatMap((w) => w.children!)
      .filter((s) => s.state === 'failure')
      .map((s) => `${s.pid}`);
    const links = mountCard(pipeline, stats).findAllComponents(RouterLinkStub);

    expect(links.map((l) => l.props('to'))).toEqual(
      pids.map((stepId) => ({ name: 'repo-pipeline', params: { stepId } })),
    );
  });

  it('says when a failed step has no history', () => {
    const wrapper = mountCard(failedPipeline(), new Map([['unit/unit', entry(9, 20)]]));

    expect(rows(wrapper)[1]).toContain('No history');
    expect(rows(wrapper)[1]).not.toContain('failed in');
  });

  it('renders nothing without history or without failures', () => {
    expect(mountCard(failedPipeline()).find('section').exists()).toBe(false);
    expect(mountCard(finishedPipeline(), stats).find('section').exists()).toBe(false);
  });
});
