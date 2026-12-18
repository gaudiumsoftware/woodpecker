import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import GCheckboxGroup from './GCheckboxGroup.vue';

const OPTIONS = [
  { value: 'push', text: 'Push', description: 'default' },
  { value: 'tag', text: 'Tag' },
  { value: 'cron', text: 'Cron' },
];

describe('gCheckboxGroup', () => {
  it('names the group and checks the options of the model', () => {
    const wrapper = mount(GCheckboxGroup, {
      props: { modelValue: ['tag'], options: OPTIONS, label: 'Events', help: 'Which events' },
    });

    expect(wrapper.find('fieldset legend').text()).toContain('Events');
    expect(wrapper.find('.g-cgroup__help').text()).toBe('Which events');
    expect(wrapper.findAll('input').map((i) => i.element.checked)).toEqual([false, true, false]);
    expect(wrapper.find('[data-option="push"]').text()).toContain('default');
  });

  it('emits the checked values in the order of the options', async () => {
    const wrapper = mount(GCheckboxGroup, {
      props: { modelValue: ['cron'], options: OPTIONS, label: 'Events' },
    });

    await wrapper.find('[data-option="push"] input').setValue(true);
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([['push', 'cron']]);

    await wrapper.find('[data-option="cron"] input').setValue(false);
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[]]);
  });

  it('locks the options the disabled rule picks', () => {
    const wrapper = mount(GCheckboxGroup, {
      props: {
        modelValue: ['push'],
        options: OPTIONS,
        label: 'Events',
        disabled: (option: { value: string }) => option.value === 'push',
      },
    });

    expect(wrapper.find('[data-option="push"] input').attributes('disabled')).toBeDefined();
    expect(wrapper.find('[data-option="tag"] input').attributes('disabled')).toBeUndefined();
  });
});
