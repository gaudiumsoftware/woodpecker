import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';

import GCheckbox from './GCheckbox.vue';
import GSwitch from './GSwitch.vue';

describe('gCheckbox', () => {
  it('ties the label and description to the checkbox and emits the new state', async () => {
    const wrapper = mount(GCheckbox, {
      props: { modelValue: false, label: 'Protected', description: 'Every pipeline needs approval' },
    });
    const input = wrapper.find('input');

    expect(input.attributes('type')).toBe('checkbox');
    expect(wrapper.find('label').text()).toContain('Protected');
    expect(input.element.closest('label')).toBe(wrapper.find('label').element);
    expect(wrapper.find(`#${input.attributes('aria-describedby')}`).text()).toBe('Every pipeline needs approval');

    await input.setValue(true);
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]]);
  });

  it('shows the checked state and cannot change when disabled', () => {
    const wrapper = mount(GCheckbox, { props: { modelValue: true, label: 'Trusted', disabled: true } });

    expect(wrapper.find('input').element.checked).toBe(true);
    expect(wrapper.find('input').attributes('disabled')).toBeDefined();
  });

  it('gives each checkbox of a page its own id', () => {
    const wrapper = mount(
      defineComponent({
        setup: () => () => [
          h(GCheckbox, { modelValue: false, label: 'Push' }),
          h(GCheckbox, { modelValue: false, label: 'Tag' }),
        ],
      }),
    );
    const [a, b] = wrapper.findAll('input');

    expect(a.attributes('id')).not.toBe(b.attributes('id'));
  });
});

describe('gSwitch', () => {
  it('is a switch with its state and label, and emits the new state', async () => {
    const wrapper = mount(GSwitch, { props: { modelValue: false, label: 'Show all branches' } });
    const input = wrapper.find('input');

    expect(input.attributes('role')).toBe('switch');
    expect(input.attributes('aria-checked')).toBe('false');
    expect(wrapper.find('label').text()).toBe('Show all branches');

    await input.setValue(true);
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]]);
  });

  it('shows the on state', () => {
    const wrapper = mount(GSwitch, { props: { modelValue: true, label: 'On' } });

    expect(wrapper.find('input').element.checked).toBe(true);
    expect(wrapper.find('input').attributes('aria-checked')).toBe('true');
  });
});
