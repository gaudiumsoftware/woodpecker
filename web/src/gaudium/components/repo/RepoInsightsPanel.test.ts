import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import type { RepoInsights } from '../../lib/gaudium-api';
import { testI18n } from '../../ui/test-i18n';
import RepoInsightsPanel from './RepoInsightsPanel.vue';

const INSIGHTS: RepoInsights = {
  sample: 50,
  success_rate: 0.86,
  failed_count: 7,
  median_success_duration: 1083,
  sample_success: 43,
  median_queue_wait: 11,
  failing_steps: [
    { name: 'e2e', failures: 6, runs: 20 },
    { name: 'lint', failures: 2, runs: 20 },
    { name: 'build', failures: 0, runs: 20 },
  ],
  unstable_step: { name: 'e2e', failures: 6, runs: 20 },
};

const EMPTY: RepoInsights = {
  sample: 0,
  success_rate: null,
  failed_count: 0,
  median_success_duration: null,
  sample_success: 0,
  median_queue_wait: null,
  failing_steps: [],
  unstable_step: null,
};

function mountPanel(insights: RepoInsights | null) {
  return mount(RepoInsightsPanel, {
    props: { insights },
    slots: { default: '<p class="list">pipelines</p>' },
    global: { plugins: [testI18n] },
  });
}

type Wrapper = ReturnType<typeof mountPanel>;
const metric = (wrapper: Wrapper, key: string) => {
  const el = wrapper.find(`[data-metric="${key}"]`);
  return {
    label: el.find('.g-metric__label').text(),
    value: el.find('.g-metric__value').text(),
    support: el.find('.g-metric__support').exists() ? el.find('.g-metric__support').text() : undefined,
  };
};

enableAutoUnmount(afterEach);

describe('repoInsightsPanel', () => {
  it('shows the four metrics formatted, each with its supporting line', () => {
    const wrapper = mountPanel(INSIGHTS);

    expect(metric(wrapper, 'success')).toEqual({
      label: 'Success · last 50',
      value: '86%',
      support: '7 pipelines without success',
    });
    expect(metric(wrapper, 'median')).toEqual({
      label: 'Median duration (success)',
      value: '18m 03s',
      support: 'of 43 successful pipelines',
    });
    expect(metric(wrapper, 'unstable')).toEqual({
      label: 'Most unstable step',
      value: 'e2e',
      support: 'failed 6 of the last 20',
    });
    expect(metric(wrapper, 'queue')).toEqual({
      label: 'Queue wait · median',
      value: '11s',
      support: 'from creation to start',
    });
  });

  it('uses the real sample in the success label when there are fewer than 50 pipelines', () => {
    const wrapper = mountPanel({ ...INSIGHTS, sample: 12 });

    expect(metric(wrapper, 'success').label).toBe('Success · last 12');
  });

  it('lists the steps that failed with their count and a bar, leaving out the ones that never failed', () => {
    const wrapper = mountPanel(INSIGHTS);
    const steps = wrapper.findAll('.g-insights__step');

    expect(wrapper.find('.g-insights__failing h2').text()).toBe('Steps that fail the most');
    expect(steps.map((s) => [s.find('.g-insights__step-name').text(), s.find('.g-insights__count').text()])).toEqual([
      ['e2e', '6/20'],
      ['lint', '2/20'],
    ]);
    expect(steps[0].find('.g-insights__bar i').attributes('style')).toContain('width: 30%');
    expect(steps[0].attributes('title')).toBe('Failed 6 of 20 runs');
  });

  it('shows a dash for every metric of a repository without pipelines, never a zero', () => {
    const wrapper = mountPanel(EMPTY);

    for (const key of ['success', 'median', 'unstable', 'queue']) {
      expect(metric(wrapper, key).value).toBe('—');
      expect(metric(wrapper, key).support).toBeUndefined();
    }
    expect(metric(wrapper, 'success').label).toBe('Success · last 50');
  });

  it('shows the empty state of the list when no step failed', () => {
    const wrapper = mountPanel({
      ...INSIGHTS,
      failing_steps: [{ name: 'build', failures: 0, runs: 20 }],
      unstable_step: null,
    });

    expect(wrapper.findAll('.g-insights__step')).toHaveLength(0);
    expect(wrapper.find('.g-insights__empty').text()).toBe('No step failed in the last 20 pipelines.');
    expect(metric(wrapper, 'unstable')).toMatchObject({ value: '—', support: 'no step failed' });
  });

  it('renders only the list without insights', () => {
    const wrapper = mountPanel(null);

    expect(wrapper.find('.list').exists()).toBe(true);
    expect(wrapper.find('.g-insights__metrics').exists()).toBe(false);
    expect(wrapper.find('.g-insights__failing').exists()).toBe(false);
  });
});
