import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h, ref } from 'vue';

import GTextInput from './GTextInput.vue';

describe('gTextInput', () => {
  it('works with v-model', async () => {
    const value = ref('acme');
    const wrapper = mount(
      defineComponent({
        setup: () => () =>
          h(GTextInput, { modelValue: value.value, 'onUpdate:modelValue': (v: string) => (value.value = v) }),
      }),
    );

    expect(wrapper.find('input').element.value).toBe('acme');
    await wrapper.find('input').setValue('acme/app');
    expect(value.value).toBe('acme/app');

    value.value = 'other';
    await wrapper.vm.$nextTick();
    expect(wrapper.find('input').element.value).toBe('other');
  });

  it('passes type, placeholder, disabled and its own id to the input', () => {
    const wrapper = mount(GTextInput, {
      props: { modelValue: '', type: 'password', placeholder: 'Value', disabled: true, id: 'secret-value' },
    });
    const input = wrapper.find('input');

    expect(input.attributes('type')).toBe('password');
    expect(input.attributes('placeholder')).toBe('Value');
    expect(input.attributes('disabled')).toBeDefined();
    expect(input.attributes('id')).toBe('secret-value');
  });

  it('is a text area with several lines', async () => {
    const wrapper = mount(GTextInput, { props: { modelValue: 'a', lines: 4 } });

    expect(wrapper.find('textarea').attributes('rows')).toBe('4');
    await wrapper.find('textarea').setValue('a\nb');
    expect(wrapper.emitted('update:modelValue')).toEqual([['a\nb']]);
  });
});
