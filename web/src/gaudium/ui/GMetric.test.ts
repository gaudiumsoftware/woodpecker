import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GMetric from './GMetric.vue';
import { testI18n } from './test-i18n';

function mountMetric(props: { label: string; value: string | number | null; support?: string; tone?: 'bad' }) {
  return mount(GMetric, { props, global: { plugins: [testI18n] } });
}

describe('gMetric', () => {
  it('shows the label, the value and the supporting line', () => {
    const wrapper = mountMetric({ label: 'Success rate', value: '92%', support: 'last 50 pipelines' });

    expect(wrapper.find('.g-metric__label').text()).toBe('Success rate');
    expect(wrapper.find('.g-metric__value').text()).toBe('92%');
    expect(wrapper.find('.g-metric__support').text()).toBe('last 50 pipelines');
  });

  it('shows a dash, not zero, when the value is null', () => {
    const wrapper = mountMetric({ label: 'Median duration', value: null });

    expect(wrapper.find('.g-metric__value').text()).toBe('—');
    expect(wrapper.find('.g-metric__support').exists()).toBe(false);
  });

  it('shows a zero value as zero', () => {
    const wrapper = mountMetric({ label: 'Failed', value: 0, tone: 'bad' });

    expect(wrapper.find('.g-metric__value').text()).toBe('0');
    expect(wrapper.find('.g-metric__value').classes()).toContain('g-metric__value--bad');
  });
});
