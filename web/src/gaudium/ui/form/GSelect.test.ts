import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GSelect from './GSelect.vue';

const options = [
  { value: 'public', text: 'Public' },
  { value: 'private', text: 'Private' },
];

describe('gSelect', () => {
  it('lists the options and shows the chosen one', () => {
    const wrapper = mount(GSelect, { props: { modelValue: 'private', options } });

    expect(wrapper.findAll('option').map((o) => o.text())).toEqual(['Public', 'Private']);
    expect(wrapper.find('select').element.value).toBe('private');
  });

  it('emits the option chosen', async () => {
    const wrapper = mount(GSelect, { props: { modelValue: 'public', options } });

    await wrapper.find('select').setValue('private');

    expect(wrapper.emitted('update:modelValue')).toEqual([['private']]);
  });

  it('shows the placeholder while nothing is chosen', () => {
    const wrapper = mount(GSelect, { props: { modelValue: '', options, placeholder: 'Pick a visibility' } });

    expect(wrapper.find('select').element.value).toBe('');
    expect(wrapper.find('option').text()).toBe('Pick a visibility');
  });
});
