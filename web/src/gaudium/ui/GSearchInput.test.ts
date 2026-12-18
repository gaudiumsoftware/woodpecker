import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GSearchInput from './GSearchInput.vue';

describe('gSearchInput', () => {
  it('is a search field named by its label', () => {
    const wrapper = mount(GSearchInput, { props: { modelValue: 'acme', label: 'Filter repositories' } });
    const input = wrapper.find('input');

    expect(input.attributes('type')).toBe('search');
    expect(input.attributes('aria-label')).toBe('Filter repositories');
    expect(input.attributes('placeholder')).toBe('Filter repositories');
    expect(input.element.value).toBe('acme');
  });

  it('emits what is typed', async () => {
    const wrapper = mount(GSearchInput, { props: { modelValue: '', label: 'Filter', placeholder: 'Filter 108' } });

    await wrapper.find('input').setValue('app');

    expect(wrapper.find('input').attributes('placeholder')).toBe('Filter 108');
    expect(wrapper.emitted('update:modelValue')).toEqual([['app']]);
  });

  it('empties a filled search with Esc and leaves an empty one alone', async () => {
    const filled = mount(GSearchInput, { props: { modelValue: 'app', label: 'Filter' } });
    await filled.find('input').trigger('keydown', { key: 'Escape' });
    expect(filled.emitted('update:modelValue')).toEqual([['']]);

    const empty = mount(GSearchInput, { props: { modelValue: '', label: 'Filter' } });
    await empty.find('input').trigger('keydown', { key: 'Escape' });
    expect(empty.emitted('update:modelValue')).toBeUndefined();
  });
});
