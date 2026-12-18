import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';

import GRadioCards from './GRadioCards.vue';

const options = [
  { value: 'public', text: 'Public', description: 'Anyone can see it' },
  { value: 'internal', text: 'Internal' },
  { value: 'private', text: 'Private', description: 'Only members' },
];

function mountCards(initial = 'public', disabled = false) {
  const value = ref(initial);
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(GRadioCards, {
          options,
          label: 'Visibility',
          disabled,
          modelValue: value.value,
          'onUpdate:modelValue': (v: string) => (value.value = v),
        }),
    }),
    { attachTo: document.body },
  );
  return { wrapper, value, radios: () => wrapper.findAll('input') };
}

enableAutoUnmount(afterEach);

describe('gRadioCards', () => {
  it('is a named radio group with one card per option and the chosen one marked', () => {
    const { wrapper, radios } = mountCards('internal');

    expect(wrapper.find('[role="radiogroup"]').attributes('aria-label')).toBe('Visibility');
    expect(wrapper.findAll('.g-radios__label').map((l) => l.text())).toEqual(['Public', 'Internal', 'Private']);
    expect(wrapper.findAll('.g-radios__desc').map((l) => l.text())).toEqual(['Anyone can see it', 'Only members']);
    expect(radios().map((r) => r.element.checked)).toEqual([false, true, false]);
    expect(wrapper.findAll('label')[1].classes()).toContain('g-radios__card--on');
    expect(new Set(radios().map((r) => r.attributes('name'))).size).toBe(1);
  });

  it('describes a card with its description', () => {
    const { wrapper, radios } = mountCards();

    expect(wrapper.find(`#${radios()[0].attributes('aria-describedby')}`).text()).toBe('Anyone can see it');
    expect(radios()[1].attributes('aria-describedby')).toBeUndefined();
  });

  it('emits the option clicked', async () => {
    const { value, radios } = mountCards();

    await radios()[2].setValue(true);

    expect(value.value).toBe('private');
  });

  it('moves to the next and previous card with the arrow keys, wrapping, and focuses it', async () => {
    const { value, radios } = mountCards('public');

    await radios()[0].trigger('keydown', { key: 'ArrowDown' });
    await nextTick();
    expect(value.value).toBe('internal');
    expect(document.activeElement).toBe(radios()[1].element);

    await radios()[1].trigger('keydown', { key: 'ArrowRight' });
    await radios()[2].trigger('keydown', { key: 'ArrowDown' });
    await nextTick();
    expect(value.value).toBe('public');

    await radios()[0].trigger('keydown', { key: 'ArrowUp' });
    await nextTick();
    expect(value.value).toBe('private');
    expect(document.activeElement).toBe(radios()[2].element);
  });

  it('disables every card', () => {
    const { wrapper, radios } = mountCards('public', true);

    expect(radios().every((r) => r.attributes('disabled') !== undefined)).toBe(true);
    expect(wrapper.find('[role="radiogroup"]').attributes('aria-disabled')).toBe('true');
  });
});
