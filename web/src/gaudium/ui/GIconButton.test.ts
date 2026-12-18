import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GIconButton from './GIconButton.vue';

describe('gIconButton', () => {
  it('names the button with its label, for screen readers and on hover', () => {
    const wrapper = mount(GIconButton, { props: { icon: 'trash', label: 'Delete secret' } });

    expect(wrapper.attributes('aria-label')).toBe('Delete secret');
    expect(wrapper.attributes('title')).toBe('Delete secret');
    expect(wrapper.attributes('type')).toBe('button');
    expect(wrapper.find('svg').exists()).toBe(true);
  });

  it('emits click when pressed', async () => {
    const wrapper = mount(GIconButton, { props: { icon: 'plus', label: 'Add' } });

    await wrapper.trigger('click');

    expect(wrapper.emitted('click')).toHaveLength(1);
  });

  it('does not emit click when disabled', async () => {
    const wrapper = mount(GIconButton, { props: { icon: 'plus', label: 'Add', disabled: true } });

    await wrapper.trigger('click');

    expect(wrapper.attributes('disabled')).toBeDefined();
    expect(wrapper.emitted('click')).toBeUndefined();
  });

  it('has the danger and bordered variants', () => {
    const wrapper = mount(GIconButton, { props: { icon: 'trash', label: 'Delete', danger: true, bordered: true } });

    expect(wrapper.classes()).toEqual(expect.arrayContaining(['g-ibtn--danger', 'g-ibtn--bordered']));
  });
});
