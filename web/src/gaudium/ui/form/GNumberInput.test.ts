import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GNumberInput from './GNumberInput.vue';

describe('gNumberInput', () => {
  it('shows the value and emits the number typed', async () => {
    const wrapper = mount(GNumberInput, { props: { modelValue: 60, min: 1, max: 600, suffix: 'minutes' } });
    const input = wrapper.find('input');

    expect(input.element.value).toBe('60');
    expect(input.attributes('type')).toBe('number');
    expect(input.attributes('min')).toBe('1');
    expect(input.attributes('max')).toBe('600');
    expect(wrapper.find('.g-number__suffix').text()).toBe('minutes');

    await input.setValue('90');
    expect(wrapper.emitted('update:modelValue')).toEqual([[90]]);
  });

  it('keeps the model when the field is not a number yet', async () => {
    const wrapper = mount(GNumberInput, { props: { modelValue: 60 } });

    await wrapper.find('input').setValue('');

    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });
});
