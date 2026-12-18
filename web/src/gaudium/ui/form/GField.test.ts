import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h, ref } from 'vue';

import { testI18n } from '../test-i18n';
import GField from './GField.vue';
import GNumberInput from './GNumberInput.vue';
import GSelect from './GSelect.vue';
import GTextInput from './GTextInput.vue';

function mountField(
  control: () => ReturnType<typeof h>,
  props: { help?: string; error?: string; docsUrl?: string } = {},
) {
  return mount(defineComponent({ setup: () => () => h(GField, { label: 'Name', ...props }, { default: control }) }), {
    global: { plugins: [testI18n] },
  });
}

describe('gField', () => {
  it.each([
    ['text', () => h(GTextInput, { modelValue: '' })],
    ['number', () => h(GNumberInput, { modelValue: 1 })],
    ['select', () => h(GSelect, { modelValue: '', options: [{ value: 'a', text: 'A' }] })],
  ])('ties the label to the %s control', (_kind, control) => {
    const wrapper = mountField(control);
    const id = wrapper.find('label').attributes('for');

    expect(wrapper.find('label').text()).toBe('Name');
    expect(id).toBeTruthy();
    expect(wrapper.find('input, select').attributes('id')).toBe(id);
  });

  it('describes the control with the help text', () => {
    const wrapper = mountField(() => h(GTextInput, { modelValue: '' }), { help: 'Shown in the pipeline list' });
    const help = wrapper.find('.g-field__help');

    expect(help.text()).toBe('Shown in the pipeline list');
    expect(wrapper.find('input').attributes('aria-describedby')).toBe(help.attributes('id'));
    expect(wrapper.find('input').attributes('aria-invalid')).toBeUndefined();
  });

  it('shows the error next to the control, marks it invalid and describes it with the error', () => {
    const wrapper = mountField(() => h(GTextInput, { modelValue: '' }), {
      help: 'Lowercase letters only',
      error: 'Name is required',
    });
    const help = wrapper.find('.g-field__help');
    const error = wrapper.find('.g-field__error');

    expect(error.text()).toBe('Name is required');
    expect(wrapper.find('input').attributes('aria-invalid')).toBe('true');
    expect(wrapper.find('input').attributes('aria-describedby')).toBe(
      `${help.attributes('id')} ${error.attributes('id')}`,
    );
  });

  it('updates the error state when the error goes away', async () => {
    const error = ref<string | undefined>('Name is required');
    const wrapper = mount(
      defineComponent({
        setup: () => () =>
          h(GField, { label: 'Name', error: error.value }, { default: () => h(GTextInput, { modelValue: 'x' }) }),
      }),
    );

    error.value = undefined;
    await wrapper.vm.$nextTick();

    expect(wrapper.find('.g-field__error').exists()).toBe(false);
    expect(wrapper.find('input').attributes('aria-invalid')).toBeUndefined();
    expect(wrapper.find('input').attributes('aria-describedby')).toBeUndefined();
  });

  it('links to the docs when given a docs url', () => {
    const wrapper = mountField(() => h(GTextInput, { modelValue: '' }), { docsUrl: 'docs/usage/secrets' });

    expect(wrapper.find('a').attributes('href')).toBe('https://woodpecker-ci.org/docs/usage/secrets');
  });
});
