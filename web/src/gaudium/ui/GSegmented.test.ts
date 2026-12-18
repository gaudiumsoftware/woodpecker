import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GSegmented from './GSegmented.vue';
import type { SegmentOption } from './types';

const options: SegmentOption[] = [
  { value: 'all', label: 'All', count: 108 },
  { value: 'failing', label: 'Failing', count: 4 },
  { value: 'running', label: 'Running', count: 0 },
];

describe('gSegmented', () => {
  it('shows each filter with its count and marks the chosen one', () => {
    const wrapper = mount(GSegmented, { props: { options, modelValue: 'failing', label: 'Filter repositories' } });
    const buttons = wrapper.findAll('button');

    expect(wrapper.attributes('role')).toBe('group');
    expect(wrapper.attributes('aria-label')).toBe('Filter repositories');
    expect(buttons.map((b) => b.text())).toEqual(['All 108', 'Failing 4', 'Running 0']);
    expect(buttons.map((b) => b.attributes('aria-pressed'))).toEqual(['false', 'true', 'false']);
  });

  it('emits the value of the filter that is pressed', async () => {
    const wrapper = mount(GSegmented, { props: { options, modelValue: 'all', label: 'Filter' } });

    await wrapper.findAll('button')[2].trigger('click');

    expect(wrapper.emitted('update:modelValue')).toEqual([['running']]);
  });

  it('shows no count when the option has none', () => {
    const wrapper = mount(GSegmented, {
      props: { options: [{ value: 'a', label: 'A' }], modelValue: 'a', label: 'Filter' },
    });

    expect(wrapper.find('em').exists()).toBe(false);
  });
});
